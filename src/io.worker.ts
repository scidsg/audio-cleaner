import { encodeWav, decodeWav } from "./audio";
import { sha256 } from "./integrity";
import type { PCM } from "./types";
self.onmessage = async (
  e: MessageEvent<{
    id: number;
    kind: string;
    bytes?: Uint8Array;
    pcm?: PCM;
    bits?: number;
    name?: string;
    fileType?: string;
  }>,
) => {
  const { id, kind, bytes, pcm, bits } = e.data;
  try {
    let value: unknown;
    if (kind === "store") {
      const directory = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("audio-cleaner", { create: true });
      for (const [name, data] of [
        ["recording", bytes!],
        [
          "info.json",
          new TextEncoder().encode(
            JSON.stringify({ name: e.data.name, type: e.data.fileType }),
          ),
        ],
      ] as const) {
        const handle = await directory.getFileHandle(name, { create: true });
        const sync = await (
          handle as FileSystemFileHandle & {
            createSyncAccessHandle(): Promise<{
              write(b: Uint8Array): number;
              truncate(n: number): void;
              flush(): void;
              close(): void;
            }>;
          }
        ).createSyncAccessHandle();
        try {
          sync.truncate(0);
          const written = sync.write(new Uint8Array(data));
          if (written !== data.length) throw Error("Incomplete storage write");
          sync.flush();
        } finally {
          sync.close();
        }
      }
      value = true;
    } else if (kind === "hash") value = await sha256(bytes!);
    else if (kind === "decode") value = decodeWav(bytes!);
    else {
      const data = encodeWav(pcm!, bits);
      value = { data, hash: await sha256(data) };
    }
    self.postMessage({ id, value });
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
