import { FFmpeg } from "@ffmpeg/ffmpeg";
import { assetURL } from "./integrity";
import type { PCM } from "./types";
export const MAX_BYTES = 64 * 1024 * 1024;
const base = new URL(import.meta.env.BASE_URL, location.origin).href;
export class Media {
  private ff?: FFmpeg;
  private io?: Worker;
  private seq = 0;
  private pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  cancel() {
    this.ff?.terminate();
    this.ff = undefined;
    this.io?.terminate();
    this.io = undefined;
    for (const p of this.pending.values()) p.reject(Error("Cancelled"));
    this.pending.clear();
  }
  async rpc<T>(kind: string, params: Record<string, unknown>): Promise<T> {
    if (!this.io) {
      this.io = new Worker(new URL("./io.worker.ts", import.meta.url), {
        type: "module",
      });
      this.io.onmessage = (e) => {
        const p = this.pending.get(e.data.id);
        this.pending.delete(e.data.id);
        if (e.data.error) p?.reject(Error(e.data.error));
        else p?.resolve(e.data.value);
      };
      this.io.onerror = () => this.cancel();
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: (v) => resolve(v as T), reject });
      this.io!.postMessage({ id, kind, ...params });
    });
  }
  async codec(progress?: (v: number) => void) {
    if (this.ff?.loaded) return this.ff;
    const ff = new FFmpeg();
    this.ff = ff;
    const urls: string[] = [];
    try {
      const coreURL = await assetURL("ffmpeg-core.js", base, "text/javascript"),
        wasmURL = await assetURL("ffmpeg-core.wasm", base, "application/wasm");
      urls.push(coreURL, wasmURL);
      if (this.ff !== ff) throw Error("Cancelled");
      await ff.load({ coreURL, wasmURL });
      if (progress)
        ff.on("progress", (e) =>
          progress(Math.max(0, Math.min(1, e.progress))),
        );
      return ff;
    } catch (e) {
      ff.terminate();
      this.ff = undefined;
      throw e;
    } finally {
      urls.forEach(URL.revokeObjectURL);
    }
  }
  async import(file: File, progress: (v: number) => void) {
    if (file.size > MAX_BYTES)
      throw Error(
        "This version accepts files up to 64 MiB and 10 minutes. Split larger recordings locally first.",
      );
    const bytes = new Uint8Array(await file.arrayBuffer());
    const hash = await this.rpc<string>("hash", { bytes });
    const ff = await this.codec(progress);
    await ff.writeFile("source", bytes);
    try {
      const probe = await ff.ffprobe([
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-select_streams",
        "a:0",
        "-show_entries",
        "stream=sample_rate,channels,duration:format=duration",
        "-of",
        "json",
        "source",
        "-o",
        "probe.json",
      ]);
      // This pinned core leaves ret at -1 after a successful ffprobe.
      // Require a valid, nonempty probe result rather than treating -1 as success alone.
      if (probe !== 0 && probe !== -1)
        throw Error("Unsupported or corrupted media.");
      let info;
      try {
        info = JSON.parse(
          new TextDecoder().decode(
            (await ff.readFile("probe.json")) as Uint8Array,
          ),
        );
      } catch {
        throw Error("Unsupported or corrupted media.");
      }
      const stream = info.streams?.[0];
      if (!stream)
        throw Error("Unsupported or corrupted media, or no audio track found.");
      const duration = Number(info.format?.duration || stream.duration || 0);
      if (duration > 600)
        throw Error("This recording exceeds the 10-minute working limit.");
      if (Number(stream.channels) > 2)
        throw Error("Only mono and stereo recordings are currently supported.");
      const code = await ff.exec([
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
        "source",
        "-map",
        "0:a:0",
        "-vn",
        "-t",
        "601",
        "-ar",
        "48000",
        "-c:a",
        "pcm_f32le",
        "-map_metadata",
        "-1",
        "decoded.wav",
      ]);
      if (code !== 0) throw Error("The recording could not be decoded.");
      const pcm = await this.rpc<PCM>("decode", {
        bytes: await ff.readFile("decoded.wav"),
      });
      if (pcm.channels[0].length / 48000 > 600)
        throw Error("This recording exceeds the 10-minute working limit.");
      return {
        pcm,
        hash,
        original: {
          sampleRate: Number(stream.sample_rate),
          channels: Number(stream.channels),
          duration: pcm.channels[0].length / 48000,
          bytes: file.size,
        },
      };
    } finally {
      for (const f of ["source", "probe.json", "decoded.wav"])
        try {
          await ff.deleteFile(f);
        } catch {
          /* already absent */
        }
    }
  }
  async export(
    pcm: PCM,
    format: string,
    rate: number,
    bits: number,
    original?: File,
  ) {
    const wav = await this.rpc<{ data: Uint8Array; hash: string }>("encode", {
      pcm,
      bits: format === "wav" ? bits : 32,
    });
    if (format === "wav" && rate === 48000)
      return {
        ...wav,
        extension: "wav",
        metadata: "No metadata chunks written",
      };
    const ff = await this.codec();
    await ff.writeFile("clean.wav", wav.data);
    const video = format === "video";
    const extension = video
      ? original?.name.toLowerCase().endsWith(".webm")
        ? "webm"
        : "mp4"
      : format;
    const output = `output.${extension}`;
    try {
      if (video) {
        if (!original) throw Error("Original video required");
        await ff.writeFile(
          "video",
          new Uint8Array(await original.arrayBuffer()),
        );
      }
      const codec =
        format === "flac"
          ? [
              "-c:a",
              "flac",
              "-sample_fmt",
              bits === 16 ? "s16" : "s32",
              "-bits_per_raw_sample",
              String(Math.min(24, bits)),
            ]
          : format === "wav"
            ? [
                "-c:a",
                bits === 16
                  ? "pcm_s16le"
                  : bits === 24
                    ? "pcm_s24le"
                    : "pcm_f32le",
              ]
            : [
                "-c:a",
                video && extension === "mp4"
                  ? "aac"
                  : video
                    ? "libopus"
                    : "libmp3lame",
                "-b:a",
                "192k",
              ];
      const args = video
        ? [
            "-i",
            "video",
            "-i",
            "clean.wav",
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
          ]
        : ["-i", "clean.wav"];
      const code = await ff.exec([
        ...args,
        ...codec,
        "-ar",
        String(rate),
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-fflags",
        "+bitexact",
        "-flags:a",
        "+bitexact",
        output,
      ]);
      if (code !== 0)
        throw Error(
          video
            ? "This video container/codec cannot be copied. Export audio separately."
            : "This export format is unavailable for this recording.",
        );
      const data = (await ff.readFile(output)) as Uint8Array;
      return {
        data,
        hash: await this.rpc<string>("hash", { bytes: data }),
        extension,
        metadata: video
          ? "Container metadata stripped; embedded video bitstream metadata may remain"
          : "Nonessential container metadata stripped; codec structural fields retained",
      };
    } finally {
      for (const f of ["clean.wav", "video", output])
        try {
          await ff.deleteFile(f);
        } catch {
          /* already absent */
        }
    }
  }
}
