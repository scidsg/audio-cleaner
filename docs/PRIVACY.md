# Privacy policy

The application does not upload recordings, derived audio, checksums, reports, names, or processing parameters. It has no analytics, advertising, accounts, cookies, or telemetry. All model inference and audio/video conversion takes place locally.

GitHub Pages receives normal HTTPS requests for the application and assets. Hosting access records may include IP addresses and browser request headers. Asset acquisition requires internet access; after the offline-ready indicator appears, the application can operate offline. A service worker may check for updates on a later visit. There are no runtime third-party CDNs.

Recordings are held in RAM until replaced, cleared, or the tab closes. The operating system may swap RAM to disk. Explicitly saving an original stores its bytes and filename in this origin's OPFS; other users of the same browser profile may access it. Downloads and browser history are outside the application's control. Deleting browser data cannot guarantee forensic erasure of storage media, OS caches, backups, or downloaded files.

“Clear local data” releases in-memory recordings and removes the app's OPFS directory, asset caches, and service-worker registration. It cannot delete downloaded exports. Clearing offline assets requires acquiring them again online.

Default exports omit nonessential container metadata. Structural codec fields remain; copied video bitstreams can contain identifying information, and visual/audio content can identify a source. Review exports before sharing. JSON reports contain hashes and time information that may link related files; they are optional and stay local.

Browser-level processing cannot protect against malicious extensions, a compromised browser/OS, or device-level surveillance. Hush Line Audio Cleaner provides no forensic authenticity claim.
