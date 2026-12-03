import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
];
for (const file of files) {
  if (file === "scripts/scan-secrets.mjs") continue;
  const data = await readFile(file, "utf8");
  if (patterns.some((p) => p.test(data)))
    throw Error(`Possible credential in ${file}`);
}
console.log(
  "Credential-pattern scan passed. GitHub secret scanning provides additional coverage.",
);
