# Threat model

Assets: source recordings and metadata; processed/removed signals; local reports; integrity of code/models. Adversaries: malicious input files, compromised dependencies or hosting, malicious browser extensions, another user of the browser profile, and device surveillance.

## Controls

- No upload code or external runtime API; same-origin asset-only fetches. Restrictive CSP in HTML works on GitHub Pages without custom headers. `connect-src 'self' blob:` allows local WASM acquisition. `script-src` allows local verified modules/blob imports and WASM execution, not arbitrary inline scripts/eval. Styles allow inline declarations needed by visualization. No fonts/CDNs.
- Inputs are processed in workers, file sizes/durations/channels are limited, PCM is validated, original files are never written back. The media decoder is still complex native code compiled to WASM and remains part of the trusted computing base.
- Lockfiles pin npm package integrity. An independently committed asset lock verifies packaged WASM/model bytes at build and runtime. CI checks vulnerabilities and source changes. Hashes cannot protect against an attacker who replaces both the application and its trusted hash manifest.
- Opt-in OPFS; no automatic recording persistence. Worker termination cancels active jobs. Object URLs are revoked and virtual-filesystem temporary files are deleted. JS garbage collection and OS memory erasure are not controllable.
- Reports do not contain paths, names, device IDs, IPs. Export strips nonessential container metadata, with explicit video-bitstream caveat.

## Residual risk / required review

Same-origin compromise defeats the app. Browser extensions and OS-level adversaries are out of scope. Browser memory pressure may terminate the tab. An attacker-controlled media file may exhaust CPU/memory despite limits; a worker is not a process security boundary. Cryptographic hashes establish byte identity, not provenance or truth. Model hallucination/suppression and altered evidence are significant human risks.

Before production endorsement: independent dependency/code review; malicious-media corpus; browser security settings/Tor testing; device-memory profiling; human screen-reader audit; licensed speech quality evaluation. CI network isolation tests observe the primary workflow but are not a mathematical proof of non-exfiltration under compromised code. Inspect the source and use an offline environment for heightened assurance.
