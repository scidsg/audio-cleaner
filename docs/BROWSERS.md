# Browser compatibility

Core needs HTTPS, WebAssembly, workers, Web Audio, and roughly 70 MiB for offline assets. No SharedArrayBuffer, cross-origin isolation, or WebGPU is required. Browser WebKit/Chromium/Firefox automation is not proof of compatibility with every shipping Safari, Chrome, Edge, Tor, iOS, or Android build.

| Browser | Validation scope | Caveats |
|---|---|---|
| Chromium | Automated local workflow passed | Does not replace branded Chrome/Edge hardware tests |
| WebKit | Automated local workflow passed | Not equivalent to iOS Safari |
| Firefox | Automated Linux CI workflow passed; local Mac test binary could not start its temporary profile | Storage/privacy preferences may restrict features |
| Safari macOS/iOS | Manual real-device testing pending | Memory limits, background tab suspension and download behavior |
| Chrome Android | Manual real-device testing pending | Thermal throttling and memory limits |
| Edge | Manual branded-browser testing pending | Chromium tests cover engine only |
| Tor Browser | Manual testing pending | WASM, workers, canvas, audio and persistence may be restricted; do not instruct users to lower security settings |

Traditional mode avoids ML and may be suitable when the high-quality SIMD model is unavailable, but media decoding still requires WebAssembly. If workers/WASM are blocked, the application reports failure; there is no cloud fallback. OPFS is optional and failures leave the recording in memory. Service worker/storage unavailability prevents offline readiness without blocking online local processing.

Accessibility: semantic HTML, keyboard inputs, labeled numeric region controls, visible focus, no color-only state, dark scheme and reduced-motion rules. Axe checks WCAG 2/2.1/2.2 A/AA tags. Manual screen-reader, magnification, touch target and full WCAG 2.2 AA conformance review remains pending.

WebKit’s isolated local test session rejects OPFS writes; the storage test verifies the explicit error and continued in-memory processing in that case. Chromium validates successful save and deletion. This does not certify real-device Safari storage behavior.
