# Audio quality and performance evaluation

## Reproducible checks included

`npm test` generates a deterministic (seed 42) clean chirp, white noise and 60 Hz hum in memory. The fixture generator is project-authored, AGPL-3.0-only, with no recording rights or personal data. Tests check FFT reconstruction, PCM round trips, finite samples, unchanged source buffers, removed-signal arithmetic and peak protection. Traditional mode must reduce stationary noise power by at least 3 dB on the synthetic fixture. This is not evidence of speech quality.

Playwright executes the real packaged DeepFilterNet and RNNoise engines (not mocks), imports/exports WAV, exercises playback, verifies offline operation and detects external requests. Real throughput is displayed per processing run; no advertised target is treated as achieved based on a short synthetic test.

## Required evaluation protocol

Use clean speech and environmental recordings whose redistribution licenses have been checked per file. Keep a fixture manifest with source URL, author, exact license text, checksum, sample rate, trimming/mixing recipe and seed. Do not download vaguely licensed samples or publish sensitive recordings. Record machine/software details only in voluntarily collected benchmark results, never in user processing reports.

Mix known noise at -5, 0, 5, 10 and 20 dB SNR. Include electrical hum, fans, air conditioning, traffic, wind, hiss, typing, crowds, background music, overlapping speech, room reverberation and quiet non-speech events. Reserve clean-only and noise-only controls. Test mono/stereo, leading/trailing silence, short and long files, boundary continuity, near-clipping peaks and model state reset.

Calculate SI-SDR (zero-mean projection onto clean reference), input/output SNR improvement and STOI with exact pinned tooling. Compare identical resampling and latency alignment. Report cases with near-zero clean energy separately. DNSMOS is optional only after its code/model/data licenses and local execution are verified; no cloud scoring. Store metric implementations, dependencies, confidence intervals and per-file values, not just aggregates.

Blind randomized loudness-matched listening should score intelligibility, vocal naturalness, musical-noise artifacts, missing words and preservation of non-speech. Include source owners where safe; never imply that higher objective or subjective scores authenticate an acoustic event.

Measure wall-clock engine-only and end-to-end time, real-time factor, peak browser memory, warm/cold acquisition and cancellation latency. Use representative macOS/Windows/Linux desktop, iOS Safari and Android Chrome hardware; repeat at least five times. Record thermal state and power mode. Target real-time high-quality desktop, 5x fast desktop and real-time fast mobile; **targets are not yet validated capabilities**.

## Exploratory measured results

See [`benchmarks/results.json`](../benchmarks/results.json), [`scripts/benchmark.mjs`](../scripts/benchmark.mjs), and the attributed, SHA-256-pinned [fixture manifest](../benchmarks/fixtures/manifest.json). Two unmodified CC BY 4.0 LibriSpeech clips from one speaker are included, with the license text. The benchmark uses their first five seconds, resampled to 48 kHz, normalized to 0.07 RMS and preceded by 0.5 seconds of noise-only audio. Deterministic interference is mixed at 5 dB SNR with seed 42; strength is 80%. Metrics exclude the lead-in. No test recording or derived sample is sent to an external service.

Twelve cases cover hum, hiss, fan, air-conditioning, traffic, wind, typing, crowd/music/overlapping-speech proxies, reverberation and a quiet non-speech tone. These are **procedural simulations/proxies**, not a representative collection of environmental field recordings. Crowd and overlapping speech reuse delayed samples from the same speaker. This deliberately limited corpus cannot establish general speech intelligibility or performance across voices/languages.

Measured on this development machine (Apple M6, macOS, Chromium 159.0.8154.6), with single-thread CPU WASM and no cross-origin isolation:

| Engine | Mean SNR improvement | Mean SI-SDR improvement | Observed processing speed range |
|---|---:|---:|---:|
| Traditional | 2.52 dB | 2.39 dB | 27.8–29.3× real-time |
| RNNoise | 5.65 dB | 5.17 dB | 15.5–26.3× real-time |
| DeepFilterNet 3 | 5.77 dB | 5.62 dB | 6.2–14.7× real-time |

Means exclude the non-speech preservation case; individual values, including regressions, are published. Speeds include per-worker model acquisition/initialization from the local server and inference, but exclude original media decode/export. Short clips, repeated runs and warm browser caches strongly affect these observations; do not generalize them to mobile devices or advertise targets as universally met.

Both speech models degraded the quiet non-speech case (roughly -3.1 dB SNR improvement), while traditional processing improved it. This is why the UI warns users to compare original audio and choose traditional mode for environmental recordings. The suite also caught an integration defect: this RNNoise build needs 960 samples of delay compensation, not 480. Results above are after that correction.

To reproduce: `npm ci && npm run build`, start `npm run preview -- --port 4173`, install Playwright Chromium, then run `node scripts/benchmark.mjs`. Set `PLAYWRIGHT_BROWSERS_PATH` if using a nondefault browser cache. This regenerates the measured JSON; timing values vary.

A broader licensed environmental/voice corpus, STOI/DNSMOS, blind listening, mobile performance, confidence intervals and peak-memory measurements remain pending. Do not label this release production-ready based on these data or CI alone.
