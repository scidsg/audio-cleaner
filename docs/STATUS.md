# Release acceptance tracking

This initial implementation is a preview, not completion of all four production milestones.

Implemented: standalone static React/TypeScript architecture; three engines; 48 kHz inference; file import/validation/checksums; audio extraction; controls; worker cancellation/progress; original/processed visualization and A/B; removed signal; exports/reports; optional OPFS; offline asset verification; dependency pins; no runtime CDN or account; test and deployment workflows.

Release blockers for a production-quality endorsement:

- Broader licensed speech/environmental corpus; STOI scoring, permitted DNSMOS, human listening, non-speech preservation and artifact analysis. A two-clip licensed speech benchmark with SI-SDR/SNR and procedural noise is included.
- Real-hardware timing, memory benchmarks and throughput targets. Current whole-file memory strategy needs incremental decode/export for larger files.
- Independent security review, malicious-media regression corpus and complete embedded-native dependency audit.
- Manual WCAG 2.2 AA and screen-reader review; actual Safari/iOS, Chrome/Android, Edge and Tor Browser testing.
- Comprehensive video A/V offset/edit-list/remux tests, export codec interoperability, long-file stereo model-state tests and numerical alignment characterization across engine updates.
- Distribution-level review of third-party corresponding source and model provenance before a stable release.

Do not turn pending requirements into checked acceptance criteria based on unit tests or desktop emulation alone. Record exact results and failures in this repository as validation proceeds.
