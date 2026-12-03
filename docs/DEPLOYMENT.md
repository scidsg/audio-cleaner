# GitHub Pages deployment

The `Validate and deploy` workflow installs the committed lockfile, runs lint/format/type checks, unit/audio regression tests, real-browser accessibility/network/offline tests, npm vulnerability scanning and credential-pattern scanning, verifies models and production hashes, then uploads `dist/` and deploys. Failed validation prevents deployment. Only the deploy job receives `pages:write` and `id-token:write`; builds have read-only repository permissions and checkout does not persist credentials. Actions are commit-pinned.

In repository Settings → Pages choose **GitHub Actions**. The default deployment is https://scidsg.github.io/audio-cleaner/. This is a public static site with no backend, database or paid infrastructure.

For a custom-domain root set `BASE_PATH=/` in the build and test environment, configure the GitHub Pages domain and DNS, (Playwright uses the same BASE_PATH). Other subpaths use `BASE_PATH=/your/path/`. Workers, media binaries, manifest and service worker are relative to the application base. Do not set `BASE_PATH` to an unrelated origin. No custom headers are necessary: single-threaded WASM is used, and CSP is embedded in HTML. HTTPS is required for crypto, workers, OPFS and PWA functionality.

Build output is ~68 MiB, well below Pages' published-site limit. GitHub's current bandwidth/build limits still apply; see https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits. No claim of unlimited free hosting is made.

Self-hosting: `npm ci && BASE_PATH=/ npm run build`; copy all of `dist/` to an HTTPS static server. Verify `dist/integrity.json` before distribution. No runtime environment variables or secrets exist. The model binaries are produced from the lockfile during the build, not downloaded by the browser from npm/CDNs.
