# Third-party notices

Application code: Copyright 2026 Hush Line contributors, AGPL-3.0-only; see LICENSE. Dependencies retain their original copyrights and licenses.

The generated `public/notices/` directory (included in deployments) preserves license files from each installed production package. `docs/sbom.cdx.json` inventories npm dependencies; it does not enumerate every statically linked C/Rust crate inside vendor binaries.

- DeepFilterNet / its browser fork: Hendrik Schröter and contributors; MIT OR Apache-2.0. https://github.com/Rikorose/DeepFilterNet and https://github.com/lofcz/DeepFilterNet . Exact fork commit in docs/MODELS.md.
- RNNoise wrapper: Shiguredo Inc., Apache-2.0. RNNoise algorithm/native code: Jean-Marc Valin, Mozilla/Xiph.Org and contributors, BSD-3-Clause. https://github.com/shiguredo/rnnoise-wasm and https://github.com/xiph/rnnoise . Preserve native notices on rebuild.
- FFmpeg.wasm wrapper: Jerome Wu and contributors, MIT. Bundled core: GPL-2.0-or-later (distributed here under GPLv3-compatible terms). FFmpeg and linked libraries retain their individual notices. Source and build recipes: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/71aa99d37c02a7b4c435275ca9ef50e612f6efa1 and https://github.com/FFmpeg/FFmpeg . Users can obtain corresponding source/build recipes from those upstream repositories; complete native license/source review remains a stable-release prerequisite.
- React / React DOM: Meta Platforms, Inc. and affiliates, MIT.
- WaveSurfer.js: its contributors, BSD-3-Clause.
- TypeScript: Microsoft, Apache-2.0. Vite, Vitest and Playwright tooling retain package licenses recorded in the SBOM.

Two CC BY 4.0 LibriSpeech fixtures are bundled for evaluation only (not in the deployed application). Attribution, unchanged source hashes, and license text are in benchmarks/fixtures/. Deterministic synthetic noise fixtures are authored in this project. Browser builds contain no third-party fonts or remote CDN references.
