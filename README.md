# Hush Line Audio Cleaner

Private audio restoration in a browser. **Preview release — not a production security or forensic tool.**

Import a recording, remove background noise, compare, and download. No account, API key, backend, telemetry, or recording uploads. Static React/TypeScript/Vite application for GitHub Pages. AGPL-3.0-only, following the core Hush Line licensing convention.

## Run and build

Use Node 24+ and npm. From a fresh clone:

```sh
npm ci
npm run assets
npm run dev
```

```sh
npm run check
npx playwright install --with-deps
npm run test:browser
npm run preview
```

Default path: `/audio-cleaner/`. `BASE_PATH=/ npm run build` supports a custom-domain root. Serve `dist/` using any static HTTPS server. No response-header configuration, SharedArrayBuffer, cross-origin isolation, WebGPU, or external runtime APIs are needed. See [deployment](docs/DEPLOYMENT.md).

## Included

- DeepFilterNet 3 and RNNoise, with self-hosted, SHA-256-verified WASM/model assets; spectral noise reduction for non-speech recordings.
- WAV, MP3, M4A, AAC, OGG, FLAC and audio tracks from MP4, MOV, WebM, through single-threaded FFmpeg.wasm.
- Worker processing, cancellation, original checksum, parameter controls, hum/rumble and high/low-pass filtering, RMS normalization and peak protection.
- Original/processed waveforms, A/B and removed-signal listening, seeking, zoom, looping, spectrogram, numeric preview regions.
- WAV, FLAC and MP3 exports; compatible video-track copying. Metadata stripping, output checksum and optional JSON report.
- Installable offline app with integrity-checked asset caching. Recordings stay in memory unless explicitly saved to OPFS. Clear-local-data control.

## Current limits

64 MiB imported files, ten minutes of decoded audio, at most stereo. Processing uses 48 kHz float PCM; original file bytes remain unchanged. The decoder and exports use whole-file buffers; this is **not** an unlimited streaming editor. Model state persists between processing frames and resets per channel/file. Video export copies the visual track only where codecs/containers permit; arbitrary A/V timing/edit-list cases need further validation. There is no quality or throughput guarantee for a particular device.

Speech models may suppress quiet events, music, and other voices. Traditional mode requires a representative noise-only interval. Compare with the original. A clearer-sounding derivative is not necessarily more accurate and is not an authenticated reconstruction.

## Documentation

- [Architecture](docs/ARCHITECTURE.md), [privacy](docs/PRIVACY.md), [threat model](docs/THREAT-MODEL.md)
- [Models and dependency decisions](docs/MODELS.md), [third-party notices](THIRD_PARTY_NOTICES.md)
- [Evaluation methodology](docs/BENCHMARKS.md), [browser compatibility](docs/BROWSERS.md), [release checklist](docs/STATUS.md)
- [Contributing](CONTRIBUTING.md), [security disclosure](SECURITY.md), [reproducible builds](docs/REPRODUCIBILITY.md)

CI gates deployment on lint, types, regression tests, browser/accessibility/offline/network checks, vulnerability scanning, and asset integrity. Automated checks do not substitute for manual accessibility, listening, or real-device security reviews. Remaining production-validation work is tracked explicitly in the release checklist.
