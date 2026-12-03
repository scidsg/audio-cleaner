import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const fixtures = JSON.parse(
  await readFile("benchmarks/fixtures/manifest.json", "utf8"),
);
const manifest = JSON.parse(await readFile("dist/integrity.json", "utf8"));
const worker = Object.keys(manifest).find((p) => p.includes("process.worker-"));
const base =
  process.env.BENCHMARK_URL || "http://127.0.0.1:4173/audio-cleaner/";
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage();
await page.goto(base);
const records = [];
const capture = process.env.BENCHMARK_AUDIO === "1";
let currentFixture = "";
if (capture) {
  await mkdir(".tmp/benchmark-audio", { recursive: true });
  await page.exposeFunction(
    "saveBenchmarkAudio",
    async ({ kind, engine, reference, noisy, output }) => {
      const stem =
        currentFixture.replace(".flac", "") + "-" + kind + "-" + engine;
      for (const [suffix, data] of Object.entries({ reference, noisy, output }))
        await writeFile(
          `.tmp/benchmark-audio/${stem}-${suffix}.f32`,
          Buffer.from(data, "base64"),
        );
    },
  );
}

try {
  for (const fixture of fixtures) {
    currentFixture = fixture.file;
    const bytes = await readFile(`benchmarks/fixtures/${fixture.file}`);
    if (createHash("sha256").update(bytes).digest("hex") !== fixture.sha256)
      throw Error("Fixture integrity mismatch");
    const result = await page.evaluate(
      async ({ data, base, worker, capture }) => {
        const { default: core } = await import(
          new URL("vendor/ffmpeg-core.js", base).href
        );
        const ff = await core({
          wasmBinary: new Uint8Array(
            await (
              await fetch(new URL("vendor/ffmpeg-core.wasm", base))
            ).arrayBuffer(),
          ),
        });
        ff.FS.writeFile("clean.flac", Uint8Array.from(data));
        ff.exec(
          "-v",
          "error",
          "-i",
          "clean.flac",
          "-t",
          "5",
          "-ar",
          "48000",
          "-ac",
          "1",
          "-f",
          "f32le",
          "clean.pcm",
        );
        const raw = ff.FS.readFile("clean.pcm"),
          samples = new Float32Array(
            raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
          );
        const lead = 24000,
          clean = new Float32Array(samples.length + lead);
        let power = 0;
        for (const x of samples) power += x * x;
        const scale = 0.07 / Math.sqrt(power / samples.length);
        clean.set(
          samples.map((x) => x * scale),
          lead,
        );
        const metric = (reference, signal) => {
          let rm = 0,
            sm = 0;
          const n = reference.length - lead;
          for (let i = lead; i < reference.length; i++) {
            rm += reference[i];
            sm += signal[i];
          }
          rm /= n;
          sm /= n;
          let rr = 0,
            rs = 0,
            error = 0;
          for (let i = lead; i < reference.length; i++) {
            const a = reference[i] - rm,
              b = signal[i] - sm;
            rr += a * a;
            rs += a * b;
            error += (a - b) ** 2;
          }
          const alpha = rs / (rr + 1e-20);
          let residual = 0;
          for (let i = lead; i < reference.length; i++)
            residual += (signal[i] - sm - alpha * (reference[i] - rm)) ** 2;
          return {
            si_sdr_db:
              10 *
              Math.log10((alpha * alpha * rr + 1e-20) / (residual + 1e-20)),
            snr_db: 10 * Math.log10((rr + 1e-20) / (error + 1e-20)),
          };
        };
        const results = [];
        for (const kind of [
          "hum",
          "hiss",
          "fan",
          "air-conditioning",
          "traffic",
          "wind",
          "typing",
          "crowd-proxy",
          "background-music-proxy",
          "overlapping-speech-proxy",
          "reverberation",
          "quiet-non-speech",
        ]) {
          let seed = 42,
            low = 0;
          const noise = new Float32Array(clean.length);
          let target = clean;
          if (kind === "quiet-non-speech") {
            target = Float32Array.from(clean, (_, i) =>
              i < lead ? 0 : 0.04 * Math.sin((2 * Math.PI * 1200 * i) / 48000),
            );
          }
          for (let i = 0; i < noise.length; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            const white = seed / 4294967296 - 0.5,
              t = i / 48000;
            low = low * 0.98 + white * 0.02;
            noise[i] =
              kind === "hum"
                ? Math.sin(2 * Math.PI * 60 * t) +
                  0.2 * Math.sin(2 * Math.PI * 120 * t)
                : kind === "fan"
                  ? low + 0.08 * Math.sin(2 * Math.PI * 180 * t)
                  : kind === "air-conditioning"
                    ? low + 0.1 * white
                    : kind === "traffic"
                      ? low * (0.2 + 0.8 * Math.sin(t) ** 2)
                      : kind === "wind"
                        ? low * (0.05 + Math.sin(2.2 * t) ** 8)
                        : kind === "typing"
                          ? white * Math.exp(-((i % 12000) / 250))
                          : kind === "crowd-proxy"
                            ? samples[(i + 16000) % samples.length] +
                              samples[(i + 55000) % samples.length]
                            : kind === "background-music-proxy"
                              ? Math.sin(2 * Math.PI * 220 * t) * 0.2 +
                                Math.sin(2 * Math.PI * 330 * t) * 0.1
                              : kind === "overlapping-speech-proxy"
                                ? samples[(i + 70000) % samples.length]
                                : kind === "reverberation"
                                  ? 0.6 * (clean[i - 4800] || 0) +
                                    0.3 * (clean[i - 9600] || 0)
                                  : white;
          }
          let tp = 0,
            np = 0;
          for (let i = lead; i < noise.length; i++) {
            tp += target[i] ** 2;
            np += noise[i] ** 2;
          }
          const gain = Math.sqrt(tp / (np * Math.pow(10, 0.5) + 1e-20));
          const noisy = Float32Array.from(
            target,
            (v, i) => v + noise[i] * gain,
          );
          const before = metric(target, noisy);
          for (const engine of ["traditional", "rnnoise", "deepfilter"]) {
            const w = new Worker(new URL(worker, base), { type: "module" });
            const answer = await new Promise((resolve, reject) => {
              const timeout = setTimeout(() => {
                w.terminate();
                reject(Error("Benchmark timeout"));
              }, 120000);
              w.onerror = (e) => {
                clearTimeout(timeout);
                reject(Error(e.message));
              };
              w.onmessage = (e) => {
                if (e.data.error) {
                  clearTimeout(timeout);
                  reject(Error(e.data.error));
                } else if (e.data.done) {
                  clearTimeout(timeout);
                  resolve(e.data);
                }
              };
              w.postMessage({
                pcm: { sampleRate: 48000, channels: [noisy] },
                settings: {
                  engine,
                  strength: 80,
                  hum: 0,
                  rumble: false,
                  highpass: 0,
                  lowpass: 24000,
                  normalize: false,
                  noiseStart: 0,
                  noiseEnd: 0.5,
                },
                base,
              });
            }).finally(() => w.terminate());
            const after = metric(target, answer.done.channels[0]);
            if (capture && kind !== "quiet-non-speech") {
              const encode = (samples) => {
                const bytes = new Uint8Array(samples.slice(lead).buffer);
                let text = "";
                for (let i = 0; i < bytes.length; i += 8192)
                  text += String.fromCharCode(...bytes.subarray(i, i + 8192));
                return btoa(text);
              };
              await globalThis.saveBenchmarkAudio({
                kind,
                engine,
                reference: encode(target),
                noisy: encode(noisy),
                output: encode(answer.done.channels[0]),
              });
            }

            results.push({
              kind,
              engine,
              snr_input_db: before.snr_db,
              snr_output_db: after.snr_db,
              snr_improvement_db: after.snr_db - before.snr_db,
              si_sdr_input_db: before.si_sdr_db,
              si_sdr_output_db: after.si_sdr_db,
              duration_seconds: clean.length / 48000,
              processing_seconds: answer.seconds,
              realtime_multiple: clean.length / 48000 / answer.seconds,
              peak_memory_bytes: null,
            });
          }
        }
        return results;
      },
      { data: Array.from(bytes), base, worker, capture },
    );
    records.push(...result.map((r) => ({ fixture: fixture.file, ...r })));
    console.log(
      `Evaluated ${fixture.file}: ${result.length} engine/case pairs`,
    );
  }
  await writeFile(
    "benchmarks/results.json",
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: browser.version(),
        application_worker_sha256: manifest[worker],
        method:
          "Two excerpts from one LibriSpeech speaker, first 5 seconds, resampled to 48 kHz, 0.5 s noise-only lead-in, deterministic synthetic/proxy interference at 5 dB SNR; strength 80%; metrics exclude lead-in. Not representative quality certification.",
        model_assets: JSON.parse(await readFile("assets.lock.json", "utf8")),
        records,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
