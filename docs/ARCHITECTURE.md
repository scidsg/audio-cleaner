# Architecture

React presents a three-step flow. Advanced controls are collapsed. The application has no HTTP write endpoints or runtime service integrations. All URLs for workers, models, and codec binaries resolve under the configured Vite base path.

`Media` controls a single-thread FFmpeg worker and a separate IO worker. Inputs are hashed before processing, probed, bounded by file size/duration/channel limits, and decoded into 48 kHz float PCM. The IO worker validates WAV headers and finite samples, encodes WAV, and computes SHA-256. FFmpeg converts other formats. Treat all inputs as hostile; worker isolation is a responsiveness boundary, not an OS sandbox guarantee.

A disposable restoration worker loads verified self-hosted model bytes. DeepFilterNet's package contains its model in WASM; RNNoise's package embeds WASM/model bytes in JavaScript. JavaScript assets are verified before importing a local blob URL. Models run sequential 480-sample frames with independent channel states. Tail zero-padding and fixed latency compensation preserve sample count (DeepFilterNet 1,440 samples, RNNoise 960); the version pins make these assumptions explicit. Wet/dry mixing follows alignment. Changing a model requires revalidating latency.

Traditional mode uses 1,024-point STFT, 256-sample hops, sine windows, a noise-power estimate, spectral gain flooring, overlap-add, and window normalization. It uses no speech classifier. Post-processing uses biquad filters and linked-channel RMS gain with -1 dBFS sample-peak protection. This is not true-peak limiting or EBU R128 loudness normalization.

Web Audio handles playback; both variants use one playback clock. WaveSurfer displays samples, zoom, and frequency visualization; numeric/time controls provide alternatives. Preview processing includes audio before the region to warm recurrent state, then blends the selected region with 10 ms edge fades. Preview results cannot be exported as full restorations.

Reports describe the actual parameter snapshot used to process the result, not later UI edits. Reports omit names, paths, IP addresses and device identifiers. Export names are generic.

Service worker installation verifies every built asset before marking offline readiness. No recording is placed in Cache Storage. OPFS stores an original only when explicitly requested. Models/codecs are lazy-loaded for execution, although the initial offline acquisition downloads all assets (~68 MiB). No SIMD-free DeepFilterNet guarantee or WebGPU path is provided; RNNoise/traditional are alternatives on devices without compatible SIMD.

Memory is bounded conservatively by a 64 MiB input and 10-minute stereo ceiling; browser allocations can still fail below these limits. Full decoding/output buffers remain in memory. Incremental disk-backed decoding, seamless very-long-file support, cancellation watchdogs for unresponsive browsers, and real-hardware memory profiling remain release work.
