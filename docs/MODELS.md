# Models and dependency assessment

All exact versions and registry tarball integrity values live in package-lock.json. All deployed model/codec checksums live in assets.lock.json. Neither file is updated automatically by the build.

| Dependency | Decision and provenance | License / limitations |
|---|---|---|
| DeepFilterNet 3, @lofcz/deepfilternet-web 0.1.0 | libDF Rust/tract WASM, model embedded. Fork commit `773cf0ca65da1f82bc63ee5d8fd15d9314190231`; https://github.com/lofcz/DeepFilterNet; official upstream https://github.com/Rikorose/DeepFilterNet | MIT OR Apache-2.0. New browser wrapper; maintenance concentrated in a fork. Requires compatible WASM SIMD. CPU inference, full-band 48 kHz. Not guaranteed to preserve non-speech. |
| RNNoise, @shiguredo/rnnoise-wasm 2025.1.5 | https://github.com/shiguredo/rnnoise-wasm commit `318dfdecdc2ddf3b33fe01a89ed8273ba0374ddc`; default embedded model, 480-sample float frames scaled as 16-bit PCM | Wrapper Apache-2.0; RNNoise upstream BSD-3-Clause. Lightweight speech suppression, may suppress music/other voices. |
| @ffmpeg/ffmpeg 0.12.15 / @ffmpeg/core 0.12.10 | https://github.com/ffmpegwasm/ffmpeg.wasm at `71aa99d37c02a7b4c435275ca9ef50e612f6efa1` (v12.15 contains core 0.12.10); single-thread core explicitly loaded locally | Wrapper MIT, distributed core GPL-2.0-or-later; use GPLv3 terms compatible with this project's AGPLv3. Large (~32 MiB) decoder/export dependency. No SAB requirement. Build/source licensing needs continuing review on updates. |
| React / TypeScript / Vite | UI and static compilation; no server runtime | MIT / Apache-2.0 / MIT. Versions pinned; no SSR. |
| WaveSurfer.js | Waveforms/spectrogram only, playback managed by Web Audio | BSD-3-Clause. Adds visualization complexity; keyboard alternatives do not depend on canvas. |

Model use is inference-only. No microphone capture, transcription, speaker identification, training, voice cloning, or synthetic speech generation is implemented. No WebGPU backend was adopted: these packaged CPU WASM implementations do not need it, and adding another execution backend before equivalence validation would increase risk.

Model training datasets, demographic/generalization limitations and quality evidence are upstream model-card responsibilities; no independent fairness or speech-fidelity certification is asserted here. DeepFilterNet paper/model information: https://github.com/Rikorose/DeepFilterNet. RNNoise algorithm/training: https://github.com/xiph/rnnoise. Human listening validation remains required for this integration.

The first dependency audit reported zero known npm advisories. An npm audit does not cover every embedded Rust/C codec or model artifact. Security reviews must include upstream native dependencies and the generated SBOM, not only JavaScript advisories.
