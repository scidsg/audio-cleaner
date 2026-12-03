import { describe, it, expect } from "vitest";
import { encodeWav, decodeWav, subtract, comparisonGains } from "../src/audio";
import { spectral, finish, fft } from "../src/dsp";
import { defaults } from "../src/types";
import { fixture } from "./fixtures";
describe("non-destructive audio processing", () => {
  it.each([16, 24, 32])("round-trips %i-bit WAV with bounded error", (bits) => {
    const channels = [
      Float32Array.from([0, -1, 0.5, 0.999]),
      Float32Array.from([0.4, -0.2, 0, 0.1]),
    ];
    const decoded = decodeWav(encodeWav({ channels, sampleRate: 48000 }, bits));
    expect(decoded.sampleRate).toBe(48000);
    channels.forEach((c, k) =>
      c.forEach((v, i) =>
        expect(Math.abs(v - decoded.channels[k][i])).toBeLessThan(
          bits === 16 ? 0.00004 : 0.000001,
        ),
      ),
    );
  });
  it("rejects truncated and non-finite input", () => {
    expect(() => decodeWav(new Uint8Array(44))).toThrow();
    const wav = encodeWav(
      { channels: [Float32Array.from([1, 2])], sampleRate: 48000 },
      32,
    );
    new DataView(wav.buffer).setFloat32(44, NaN, true);
    expect(() => decodeWav(wav)).toThrow("Non-finite");
  });
  it("FFT reconstructs input", () => {
    const a = Float64Array.from({ length: 1024 }, (_, i) => Math.sin(i)),
      b = a.slice(),
      im = new Float64Array(1024);
    fft(b, im);
    fft(b, im, true);
    expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThan(
      1e-10,
    );
  });
  it("reduces stationary noise without modifying source", () => {
    const { noisy } = fixture(),
      copy = noisy.slice();
    const out = spectral(
      noisy,
      48000,
      { ...defaults, engine: "traditional", noiseEnd: 0.5 },
      () => {},
    );
    const energy = (a: Float32Array) =>
      a.slice(1024, 20000).reduce((s, v) => s + v * v, 0);
    expect(10 * Math.log10(energy(noisy) / energy(out))).toBeGreaterThan(3);
    expect(noisy).toEqual(copy);
  });
  it("removed signal reconstructs working original", () => {
    const a = { sampleRate: 48000, channels: [Float32Array.from([0.3, -0.2])] },
      b = { sampleRate: 48000, channels: [Float32Array.from([0.1, -0.1])] };
    const removed = subtract(a, b);
    expect(removed.channels[0][0] + b.channels[0][0]).toBeCloseTo(
      a.channels[0][0],
    );
  });
  it("protects peaks after normalization", () => {
    const ch = [Float32Array.from([0, 4, -3, 0.1])];
    finish(ch, 48000, { ...defaults, normalize: true });
    expect(Math.max(...ch[0].map(Math.abs))).toBeLessThanOrEqual(0.891251);
  });
});

it("loudness matching only attenuates and cannot add clipping", () => {
  const [a, b] = comparisonGains(0.3, 0.1);
  expect(a * 0.3).toBeCloseTo(b * 0.1);
  expect(a).toBeLessThanOrEqual(1);
  expect(b).toBeLessThanOrEqual(1);
});
