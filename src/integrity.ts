import lock from "../assets.lock.json";
export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verifiedAsset(
  name: keyof typeof lock,
  base: string,
): Promise<Uint8Array> {
  const url = new URL(`vendor/${name}`, base);
  // Read the verified offline store directly: Firefox can reject a no-store
  // fetch while offline before its service worker supplies the cached asset.
  let cached: Response | undefined;
  if (typeof caches !== "undefined") {
    const prefix = `audio-cleaner-${encodeURIComponent(new URL(base).pathname)}-`;
    for (const key of await caches.keys()) {
      if (!key.startsWith(prefix) || !key.endsWith("-ready")) continue;
      const cache = await caches.open(key);
      if (!(await cache.match(new URL("offline-ready", base)))) continue;
      cached = await cache.match(url);
      if (cached) break;
    }
  }
  const r = cached ?? (await fetch(url, { cache: "no-store" }));
  if (!r.ok) throw Error(`Cannot load ${name}. Acquire assets online first.`);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length !== lock[name].bytes || (await sha256(b)) !== lock[name].sha256)
    throw Error(`Integrity check failed for ${name}`);
  return b;
}
export async function assetURL(
  name: keyof typeof lock,
  base: string,
  type: string,
): Promise<string> {
  return URL.createObjectURL(
    new Blob([new Uint8Array(await verifiedAsset(name, base))], { type }),
  );
}
