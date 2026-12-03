import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
async function files(dir) {
  const result = [];
  for (const f of await readdir(dir)) {
    const p = `${dir}/${f}`;
    if ((await stat(p)).isDirectory()) result.push(...(await files(p)));
    else result.push(p);
  }
  return result;
}
const list = (await files("dist")).filter(
  (p) => !p.endsWith("sw.js") && !p.endsWith("integrity.json"),
);
const manifest = {};
let total = 0;
for (const p of list) {
  const b = await readFile(p);
  total += b.length;
  manifest[p.slice(5)] = createHash("sha256").update(b).digest("hex");
}
if (total > 950 * 1024 * 1024) throw Error("Pages size budget exceeded");
const id = createHash("sha256")
  .update(JSON.stringify(manifest))
  .digest("hex")
  .slice(0, 16);
await writeFile("dist/integrity.json", JSON.stringify(manifest, null, 2));
await writeFile(
  "dist/sw.js",
  `const PREFIX='audio-cleaner-'+encodeURIComponent(new URL('./',self.location).pathname)+'-';const CACHE=PREFIX+'${id}-ready';const ASSETS=${JSON.stringify(manifest)};const BASE=new URL('./',self.location).href;self.addEventListener('install',e=>e.waitUntil((async()=>{const cache=await caches.open(CACHE);try{for(const [path,hash] of Object.entries(ASSETS)){const url=new URL(path,BASE);const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Asset acquisition failed');const bytes=await r.clone().arrayBuffer();const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(actual!==hash)throw Error('Asset checksum mismatch');await cache.put(url,r);}await cache.put(new URL('offline-ready',BASE),new Response('ready'));}catch(e){await caches.delete(CACHE);throw e;}})()));self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const url=new URL(e.request.url);if(!url.href.startsWith(BASE))return;e.respondWith((async()=>{const cache=await caches.open(CACHE);const key=e.request.mode==='navigate'?new URL('index.html',BASE):url;return await cache.match(key)||fetch(e.request);})());});`,
);
console.log(
  `Static assets: ${(total / 1048576).toFixed(1)} MiB. Offline build ${id}`,
);
