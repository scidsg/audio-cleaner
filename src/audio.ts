import type { PCM } from "./types";
export function encodeWav(pcm: PCM, bits = 24): Uint8Array {
  const n = pcm.channels[0].length,
    c = pcm.channels.length,
    b = bits / 8;
  const out = new Uint8Array(44 + n * c * b),
    v = new DataView(out.buffer);
  const str = (o: number, s: string) =>
    [...s].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, out.length - 8, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, bits === 32 ? 3 : 1, true);
  v.setUint16(22, c, true);
  v.setUint32(24, pcm.sampleRate, true);
  v.setUint32(28, pcm.sampleRate * c * b, true);
  v.setUint16(32, c * b, true);
  v.setUint16(34, bits, true);
  str(36, "data");
  v.setUint32(40, n * c * b, true);
  let o = 44;
  for (let i = 0; i < n; i++)
    for (const ch of pcm.channels) {
      const x = Math.max(-1, Math.min(1, ch[i]));
      if (bits === 32) v.setFloat32(o, x, true);
      else if (bits === 16)
        v.setInt16(o, Math.round(x * (x < 0 ? 32768 : 32767)), true);
      else {
        const q = Math.round(x * (x < 0 ? 8388608 : 8388607));
        v.setUint8(o, q & 255);
        v.setUint8(o + 1, (q >> 8) & 255);
        v.setUint8(o + 2, (q >> 16) & 255);
      }
      o += b;
    }
  return out;
}
export function decodeWav(bytes: Uint8Array): PCM {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
  if (bytes.length < 44 || str(0) !== "RIFF" || str(8) !== "WAVE")
    throw Error("Invalid WAV header");
  let fmt = 0,
    c = 0,
    sr = 0,
    bits = 0,
    off = 0,
    size = 0;
  for (let p = 12; p + 8 <= bytes.length;) {
    const len = v.getUint32(p + 4, true);
    if (len > bytes.length - p - 8) throw Error("Truncated WAV");
    if (str(p) === "fmt " && len >= 16) {
      fmt = v.getUint16(p + 8, true);
      c = v.getUint16(p + 10, true);
      sr = v.getUint32(p + 12, true);
      bits = v.getUint16(p + 22, true);
      if (fmt === 65534 && len >= 40) fmt = v.getUint16(p + 32, true);
    }
    if (str(p) === "data") {
      off = p + 8;
      size = len;
    }
    p += 8 + len + (len % 2);
  }
  if (
    ![1, 3].includes(fmt) ||
    c < 1 ||
    c > 2 ||
    sr < 8000 ||
    sr > 192000 ||
    ![16, 24, 32].includes(bits) ||
    !size ||
    (fmt === 3 && bits !== 32)
  )
    throw Error("Unsupported WAV encoding");
  const n = Math.floor(size / ((c * bits) / 8));
  if (n * c > 48000 * 2 * 600)
    throw Error(
      "Decoded recording exceeds the 10-minute stereo working limit.",
    );
  const channels = Array.from({ length: c }, () => new Float32Array(n));
  let p = off;
  for (let i = 0; i < n; i++)
    for (const ch of channels) {
      let x =
        fmt === 3
          ? v.getFloat32(p, true)
          : bits === 16
            ? v.getInt16(p, true) / 32768
            : bits === 32
              ? v.getInt32(p, true) / 2147483648
              : (v.getUint8(p) |
                  (v.getUint8(p + 1) << 8) |
                  (v.getInt8(p + 2) << 16)) /
                8388608;
      if (!Number.isFinite(x)) throw Error("Non-finite audio sample");
      x = Math.max(-1, Math.min(1, x));
      ch[i] = x;
      p += bits / 8;
    }
  return { channels, sampleRate: sr };
}
export function rms(p: PCM): number {
  let sum = 0,
    n = 0;
  for (const c of p.channels)
    for (const x of c) {
      sum += x * x;
      n++;
    }
  return Math.sqrt(sum / Math.max(n, 1));
}
export function subtract(a: PCM, b: PCM): PCM {
  return {
    sampleRate: a.sampleRate,
    channels: a.channels.map((c, k) => c.map((v, i) => v - b.channels[k][i])),
  };
}

export function comparisonGains(
  originalRms: number,
  processedRms: number,
): [number, number] {
  const target = Math.min(originalRms, processedRms);
  return [
    originalRms > 0 ? target / originalRms : 1,
    processedRms > 0 ? target / processedRms : 1,
  ];
}
