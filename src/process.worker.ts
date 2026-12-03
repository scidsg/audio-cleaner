import { assetURL } from "./integrity";
import { spectral, finish } from "./dsp";
import type { PCM, Settings } from "./types";
self.onmessage = async (
  e: MessageEvent<{ pcm: PCM; settings: Settings; base: string }>,
) => {
  const { pcm, settings: s, base } = e.data;
  const urls: string[] = [];
  try {
    const started = performance.now(),
      channels: Float32Array[] = [];
    let df: typeof import("@lofcz/deepfilternet-web") | undefined,
      rn: typeof import("@shiguredo/rnnoise-wasm") | undefined,
      wasm = "";
    if (s.engine === "deepfilter") {
      const js = await assetURL("df.js", base, "text/javascript");
      wasm = await assetURL("df.wasm", base, "application/wasm");
      urls.push(js, wasm);
      df = await import(/* @vite-ignore */ js);
    } else if (s.engine === "rnnoise") {
      const js = await assetURL("rnnoise.js", base, "text/javascript");
      urls.push(js);
      rn = await import(/* @vite-ignore */ js);
    }
    const rnModule = rn ? await rn.Rnnoise.load() : undefined;
    for (let k = 0; k < pcm.channels.length; k++) {
      const input = pcm.channels[k],
        progress = (v: number) =>
          self.postMessage({ progress: (k + v) / pcm.channels.length });
      let clean: Float32Array;
      if (s.engine === "traditional")
        clean = spectral(input, pcm.sampleRate, s, progress);
      else {
        if (pcm.sampleRate !== 48000)
          throw Error("AI engines require 48 kHz input.");
        const model = df
            ? await df.DeepFilter.create({ wasmUrl: wasm })
            : undefined,
          state = rnModule?.createDenoiseState(),
          frameSize = model?.frameLength || rnModule!.frameSize;
        // This RNNoise build has a two-frame (20 ms) algorithmic delay.
        const delay = model ? 1440 : 960;
        clean = new Float32Array(input.length);
        try {
          for (let p = 0; p < input.length + delay; p += frameSize) {
            let frame = new Float32Array(frameSize);
            frame.set(input.subarray(p, Math.min(input.length, p + frameSize)));
            if (model) frame = new Float32Array(model.process(frame));
            else {
              for (let i = 0; i < frame.length; i++) frame[i] *= 32768;
              state!.processFrame(frame);
              for (let i = 0; i < frame.length; i++) frame[i] /= 32768;
            }
            for (let i = 0; i < frame.length; i++)
              if (p + i >= delay && p + i - delay < input.length)
                clean[p + i - delay] = frame[i];
            if (p % (frameSize * 25) === 0)
              progress(Math.min(1, p / input.length));
          }
        } finally {
          model?.destroy();
          state?.destroy();
        }
      }
      const mix = s.strength / 100;
      for (let i = 0; i < input.length; i++)
        clean[i] = input[i] * (1 - mix) + clean[i] * mix;
      channels.push(clean);
    }
    finish(channels, pcm.sampleRate, s);
    self.postMessage(
      {
        done: { channels, sampleRate: pcm.sampleRate },
        seconds: (performance.now() - started) / 1000,
      },
      { transfer: channels.map((c) => c.buffer) },
    );
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "Processing failed. Try a shorter file or the Fast engine.",
    });
  } finally {
    urls.forEach(URL.revokeObjectURL);
  }
};
