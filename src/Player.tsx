import { useEffect, useRef, useState, useMemo } from "react";
import WaveSurfer from "wavesurfer.js";
import Spectrogram from "wavesurfer.js/dist/plugins/spectrogram.esm.js";
import { rms, comparisonGains } from "./audio";
import type { PCM } from "./types";
function Wave({
  pcm,
  label,
  onSeek,
  position,
  zoom,
}: {
  pcm: PCM;
  label: string;
  onSeek: (v: number) => void;
  position: number;
  zoom: number;
}) {
  const el = useRef<HTMLDivElement>(null),
    wave = useRef<WaveSurfer | null>(null),
    callback = useRef(onSeek);
  callback.current = onSeek;
  useEffect(() => {
    const w = WaveSurfer.create({
      container: el.current!,
      height: 76,
      waveColor: label === "Original" ? "#8c7c9a" : "#8953af",
      progressColor: "#602d88",
      cursorColor: "#432052",
      peaks: [pcm.channels[0]],
      duration: pcm.channels[0].length / pcm.sampleRate,
      interact: true,
      normalize: false,
    });
    wave.current = w;
    w.on("interaction", (v) => callback.current(v));
    return () => {
      w.destroy();
      wave.current = null;
    };
  }, [pcm, label]);
  useEffect(() => {
    if (wave.current?.getDecodedData()) wave.current.setTime(position);
  }, [position]);
  useEffect(() => {
    if (wave.current?.getDecodedData()) wave.current.zoom(zoom);
  }, [zoom]);
  return (
    <div className="wave">
      <strong>{label}</strong>
      <div ref={el} aria-hidden="true" />
      <small>Use the position control below to seek with a keyboard.</small>
    </div>
  );
}
function Spectrum({ pcm, onSeek }: { pcm: PCM; onSeek: (v: number) => void }) {
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const plugin = Spectrogram.create({
      height: 180,
      labels: true,
      fftSamples: 1024,
    });
    plugin.on("click", (x) =>
      seekRef.current((x * pcm.channels[0].length) / pcm.sampleRate),
    );
    const w = WaveSurfer.create({
      container: el.current!,
      height: 1,
      peaks: [pcm.channels[0]],
      duration: pcm.channels[0].length / pcm.sampleRate,
      plugins: [plugin],
    });
    return () => w.destroy();
  }, [pcm]);
  return <div ref={el} role="img" aria-label="Frequency spectrum over time" />;
}
export function Player({
  original,
  processed,
  removed,
}: {
  original: PCM;
  processed?: PCM;
  removed?: PCM;
}) {
  const [which, setWhich] = useState<"original" | "processed" | "removed">(
      "original",
    ),
    [position, setPosition] = useState(0),
    [playing, setPlaying] = useState(false),
    [loop, setLoop] = useState(false),
    [matched, setMatched] = useState(true),
    [seekTick, setSeekTick] = useState(0),
    [zoom, setZoom] = useState(0),
    [spectrogram, setSpectrogram] = useState(false);
  const ctx = useRef<AudioContext | null>(null),
    source = useRef<AudioBufferSourceNode | null>(null),
    clock = useRef({ offset: 0, start: 0 }),
    duration = original.channels[0].length / original.sampleRate;
  const selected =
    which === "processed" && processed
      ? processed
      : which === "removed" && removed
        ? removed
        : original;
  const comparison = useMemo(
    () => (processed ? comparisonGains(rms(original), rms(processed)) : [1, 1]),
    [original, processed],
  );
  const playbackGain =
    matched && which !== "removed"
      ? comparison[which === "original" ? 0 : 1]
      : 1;
  useEffect(() => {
    setPosition(0);
    setPlaying(false);
    setWhich("original");
  }, [original]);
  useEffect(() => {
    if (!playing) return;
    const a = ctx.current || new AudioContext();
    ctx.current = a;
    void a.resume();
    const buffer = a.createBuffer(
      selected.channels.length,
      selected.channels[0].length,
      selected.sampleRate,
    );
    selected.channels.forEach((c, i) =>
      buffer.copyToChannel(new Float32Array(c), i),
    );
    const node = a.createBufferSource(),
      gain = a.createGain();
    node.buffer = buffer;
    node.loop = loop;
    gain.gain.value = playbackGain;
    node.connect(gain).connect(a.destination);
    clock.current = {
      offset: position >= duration ? 0 : position,
      start: a.currentTime,
    };
    node.start(0, clock.current.offset);
    source.current = node;
    node.onended = () => {
      if (!node.loop) {
        setPlaying(false);
        setPosition(0);
      }
    };
    const timer = setInterval(() => {
      setPosition(
        (clock.current.offset + a.currentTime - clock.current.start) % duration,
      );
    }, 80);
    return () => {
      clearInterval(timer);
      node.onended = null;
      node.stop();
      node.disconnect();
      gain.disconnect();
      source.current = null;
    };
    // Playback position is sampled only on start; seeks restart explicitly.
  }, [
    playing,
    selected,
    loop,
    matched,
    which,
    original,
    duration,
    seekTick,
    playbackGain,
  ]);
  useEffect(
    () => () => {
      void ctx.current?.close();
    },
    [],
  );
  const seek = (v: number) => {
    setPosition(v);
    setSeekTick((t) => t + 1);
  };
  return (
    <>
      <div className="wave-pair">
        <Wave
          pcm={original}
          label="Original"
          onSeek={seek}
          position={position}
          zoom={zoom}
        />
        {processed && (
          <Wave
            pcm={processed}
            label="Processed"
            onSeek={seek}
            position={position}
            zoom={zoom}
          />
        )}
      </div>
      <div className="play-controls">
        <button onClick={() => setPlaying(!playing)}>
          {playing ? "Pause" : "Play"}
        </button>
        <fieldset className="segments">
          <legend>Listen to</legend>
          {(["original", "processed", "removed"] as const).map((k) => (
            <label key={k}>
              <input
                type="radio"
                name="version"
                checked={which === k}
                disabled={k !== "original" && !processed}
                onChange={() => {
                  if (playing && ctx.current)
                    setPosition(
                      (clock.current.offset +
                        ctx.current.currentTime -
                        clock.current.start) %
                        duration,
                    );
                  setWhich(k);
                }}
              />
              {k[0].toUpperCase() + k.slice(1)}
            </label>
          ))}
        </fieldset>
        <label>
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => setLoop(e.target.checked)}
          />{" "}
          Loop
        </label>
        <label>
          <input
            type="checkbox"
            checked={matched}
            onChange={(e) => setMatched(e.target.checked)}
          />{" "}
          Loudness-match A/B
        </label>
      </div>
      <label>
        Playback position · {position.toFixed(1)} / {duration.toFixed(1)} s
        <input
          aria-label="Playback position"
          type="range"
          min="0"
          max={duration}
          step="0.05"
          value={position}
          onChange={(e) => seek(+e.target.value)}
        />
      </label>
      <label>
        Waveform zoom
        <input
          type="range"
          min="0"
          max="160"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        />
      </label>
      <details onToggle={(e) => setSpectrogram(e.currentTarget.open)}>
        <summary>Spectrogram</summary>
        <p>
          Time runs left to right; frequency increases from bottom to top. Use
          playback and numeric region controls as accessible alternatives.
        </p>
        {spectrogram && <Spectrum pcm={selected} onSeek={seek} />}
      </details>
    </>
  );
}
