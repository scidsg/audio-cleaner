export type Engine = "deepfilter" | "rnnoise" | "traditional";
export interface Settings {
  engine: Engine;
  strength: number;
  hum: number;
  rumble: boolean;
  highpass: number;
  lowpass: number;
  normalize: boolean;
  noiseStart: number;
  noiseEnd: number;
}
export const defaults: Settings = {
  engine: "deepfilter",
  strength: 80,
  hum: 0,
  rumble: false,
  highpass: 0,
  lowpass: 24000,
  normalize: false,
  noiseStart: 0,
  noiseEnd: 0.5,
};
export interface PCM {
  channels: Float32Array[];
  sampleRate: number;
}
export interface Result {
  pcm: PCM;
  settings: Settings;
  seconds: number;
  date: string;
  preview: boolean;
}
export const VERSION = "0.1.0";
