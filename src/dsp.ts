import type { Settings } from "./types";
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    for (let i = 0; i < n; i += len)
      for (let j = 0; j < len / 2; j++) {
        const c = Math.cos(angle * j),
          s = Math.sin(angle * j),
          k = i + j,
          l = k + len / 2,
          tr = re[l] * c - im[l] * s,
          ti = re[l] * s + im[l] * c;
        re[l] = re[k] - tr;
        im[l] = im[k] - ti;
        re[k] += tr;
        im[k] += ti;
      }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
export function spectral(
  input: Float32Array,
  sr: number,
  settings: Settings,
  progress: (v: number) => void,
): Float32Array {
  const n = 1024,
    hop = 256,
    window = Float64Array.from({ length: n }, (_, i) =>
      Math.sin((Math.PI * i) / n),
    ),
    profile = new Float64Array(n);
  const start = Math.floor(settings.noiseStart * sr),
    end = Math.min(input.length, Math.floor(settings.noiseEnd * sr));
  if (end - start < n)
    throw Error("Select at least 0.03 seconds of representative noise.");
  let count = 0;
  for (let p = start; p + n <= end; p += hop) {
    const re = Float64Array.from(window, (w, i) => w * input[p + i]),
      im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k < n; k++) profile[k] += re[k] ** 2 + im[k] ** 2;
    count++;
  }
  for (let k = 0; k < n; k++) profile[k] /= count;
  const out = new Float32Array(input.length),
    weights = new Float32Array(input.length);
  for (let p = -n + hop; p < input.length; p += hop) {
    const re = Float64Array.from(window, (w, i) => w * (input[p + i] || 0)),
      im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k < n; k++) {
      const power = re[k] ** 2 + im[k] ** 2,
        gain = Math.max(
          0.08,
          Math.sqrt(Math.max(0, 1 - profile[k] / (power + 1e-15))),
        );
      re[k] *= gain;
      im[k] *= gain;
    }
    fft(re, im, true);
    for (let i = 0; i < n; i++)
      if (p + i >= 0 && p + i < input.length) {
        out[p + i] += re[i] * window[i];
        weights[p + i] += window[i] ** 2;
      }
    if (p % (hop * 32) === 0) progress(Math.max(0, p / input.length));
  }
  for (let i = 0; i < out.length; i++) out[i] /= Math.max(1e-10, weights[i]);
  return out;
}
export function biquad(
  data: Float32Array,
  sr: number,
  freq: number,
  kind: "highpass" | "lowpass" | "notch",
  q = 0.707,
) {
  if (freq <= 0 || freq >= sr / 2) return;
  const w = (2 * Math.PI * freq) / sr,
    c = Math.cos(w),
    a = Math.sin(w) / (2 * q),
    a0 = 1 + a;
  let b0: number, b1: number, b2: number;
  if (kind === "notch") {
    b0 = 1;
    b1 = -2 * c;
    b2 = 1;
  } else {
    const sign = kind === "lowpass" ? 1 : -1;
    b0 = (1 - sign * c) / 2;
    b1 = sign * (1 - sign * c);
    b2 = b0;
  }
  const a1 = (-2 * c) / a0,
    a2 = (1 - a) / a0;
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i],
      y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    data[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
}
export function finish(channels: Float32Array[], sr: number, s: Settings) {
  for (const c of channels) {
    if (s.hum)
      for (let h = 1; h <= 3; h++) biquad(c, sr, s.hum * h, "notch", 30);
    biquad(c, sr, Math.max(s.highpass, s.rumble ? 80 : 0), "highpass");
    biquad(c, sr, s.lowpass, "lowpass");
  }
  let energy = 0,
    peak = 0,
    count = 0;
  for (const c of channels)
    for (const x of c) {
      energy += x * x;
      peak = Math.max(peak, Math.abs(x));
      count++;
    }
  const rms = Math.sqrt(energy / Math.max(count, 1)),
    gain = Math.min(
      s.normalize && rms > 0 ? Math.min(10, 0.1258925 / rms) : 1,
      peak > 0 ? 0.8912509 / peak : 1,
    );
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= gain;
}
