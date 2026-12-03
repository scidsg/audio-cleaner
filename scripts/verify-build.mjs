import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
const manifest = JSON.parse(await readFile("dist/integrity.json", "utf8"));
for (const [name, hash] of Object.entries(manifest)) {
  if (name.startsWith("/") || name.includes(".."))
    throw Error("Unsafe artifact path");
  const b = await readFile(`dist/${name}`);
  if (createHash("sha256").update(b).digest("hex") !== hash)
    throw Error(`Artifact mismatch: ${name}`);
}
const html = await readFile("dist/index.html", "utf8");
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (match[1].startsWith("http")) throw Error("External entry asset");
  if (match[1].startsWith("/")) {
    const base = process.env.BASE_PATH || "/audio-cleaner/";
    if (!match[1].startsWith(base))
      throw Error("Broken repository-relative asset");
    await stat(`dist/${match[1].slice(base.length)}`);
  }
}
console.log(
  `Verified ${Object.keys(manifest).length} production artifacts and base paths.`,
);
