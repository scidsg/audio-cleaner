import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const assets = {
  "df.js": "@lofcz/deepfilternet-web/dist/index.js",
  "df.wasm": "@lofcz/deepfilternet-web/dist/df_bg.wasm",
  "rnnoise.js": "@shiguredo/rnnoise-wasm/dist/rnnoise.js",
  "ffmpeg-core.js": "@ffmpeg/core/dist/esm/ffmpeg-core.js",
  "ffmpeg-core.wasm": "@ffmpeg/core/dist/esm/ffmpeg-core.wasm",
};
await mkdir("public/vendor", { recursive: true });
const manifest = {};
for (const [name, source] of Object.entries(assets)) {
  const data = await readFile(`node_modules/${source}`);
  manifest[name] = {
    sha256: createHash("sha256").update(data).digest("hex"),
    bytes: data.length,
    source,
  };
  await copyFile(`node_modules/${source}`, `public/vendor/${name}`);
}
if (process.argv.includes("--pin"))
  await writeFile("assets.lock.json", JSON.stringify(manifest, null, 2) + "\n");
const expected = JSON.parse(await readFile("assets.lock.json", "utf8"));
if (JSON.stringify(expected) !== JSON.stringify(manifest))
  throw Error(
    "Asset integrity mismatch. Review provenance before updating assets.lock.json.",
  );
await writeFile("public/vendor/manifest.json", JSON.stringify(manifest));
await copyFile("LICENSE", "public/LICENSE");
console.log("Verified model and media assets.");

await copyFile("docs/sbom.cdx.json", "public/sbom.cdx.json");
