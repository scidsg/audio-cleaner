import { encodeWav } from "../src/audio";
export function fixture(seconds = 2) {
  let seed = 42;
  const sampleRate = 48000;
  const clean = new Float32Array(sampleRate * seconds),
    noisy = new Float32Array(clean.length);
  for (let i = 0; i < clean.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const t = i / sampleRate;
    clean[i] =
      t > 0.5 ? 0.12 * Math.sin(2 * Math.PI * (300 * t + 80 * t * t)) : 0;
    noisy[i] =
      clean[i] +
      (seed / 4294967296 - 0.5) * 0.06 +
      0.02 * Math.sin(2 * Math.PI * 60 * t);
  }
  return {
    clean,
    noisy,
    wav: encodeWav({ channels: [noisy], sampleRate }, 16),
  };
}
