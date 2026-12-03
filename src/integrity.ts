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
  const r = await fetch(new URL(`vendor/${name}`, base), { cache: "no-store" });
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
