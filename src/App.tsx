import { useEffect, useRef, useState } from "react";
import { Media } from "./media";
import { Player } from "./Player";
import { subtract } from "./audio";
import { defaults, VERSION } from "./types";
import type { PCM, Result, Settings } from "./types";
import lock from "../assets.lock.json";
const base = new URL(import.meta.env.BASE_URL, location.origin).href;
function download(data: Uint8Array | string, name: string, type: string) {
  const url = URL.createObjectURL(
    new Blob([typeof data === "string" ? data : new Uint8Array(data)], {
      type,
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
interface Recording {
  file: File;
  pcm: PCM;
  hash: string;
  original: {
    sampleRate: number;
    channels: number;
    duration: number;
    bytes: number;
  };
}
export function App() {
  const [recording, setRecording] = useState<Recording>(),
    [result, setResult] = useState<Result>(),
    [removed, setRemoved] = useState<PCM>(),
    [settings, setSettings] = useState<Settings>({ ...defaults }),
    [busy, setBusy] = useState(""),
    [progress, setProgress] = useState(0),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [format, setFormat] = useState("wav"),
    [rate, setRate] = useState(48000),
    [bits, setBits] = useState(24),
    [report, setReport] = useState(true),
    [reportJSON, setReportJSON] = useState(""),
    [exportRemoved, setExportRemoved] = useState(false),
    [start, setStart] = useState(0),
    [end, setEnd] = useState(5),
    [offline, setOffline] = useState(false);
  const media = useRef(new Media()),
    worker = useRef<Worker | null>(null),
    generation = useRef(0);
  useEffect(() => {
    const timer = setInterval(() => {
      void caches
        .match(new URL("offline-ready", base))
        .then((r) => setOffline(!!r))
        .catch(() => setOffline(false));
    }, 2000);
    return () => {
      clearInterval(timer);
      media.current.cancel();
      worker.current?.terminate();
    };
  }, []);
  const change = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    setSettings((s) => ({ ...s, [k]: v }));
  function cancel() {
    generation.current++;
    worker.current?.terminate();
    worker.current = null;
    media.current.cancel();
    setBusy("");
    setMessage("Cancelled. The original recording is unchanged.");
  }
  async function load(file?: File) {
    if (!file || busy) return;
    const id = ++generation.current;
    setBusy("Importing and checking recording");
    setProgress(0);
    setError("");
    setMessage("");
    setResult(undefined);
    setReportJSON("");
    setRemoved(undefined);
    setRecording(undefined);
    try {
      if (!/\.(wav|mp3|m4a|aac|ogg|flac|mp4|mov|webm)$/i.test(file.name))
        throw Error("Choose WAV, MP3, M4A, AAC, OGG, FLAC, MP4, MOV, or WebM.");
      const r = await media.current.import(file, setProgress);
      if (id !== generation.current) return;
      setRecording({ file, ...r });
      setEnd(Math.min(5, r.original.duration));
      setStart(0);
      setSettings({
        ...defaults,
        noiseEnd: Math.min(0.5, r.original.duration),
      });
      setMessage("Recording ready. Your original file has not been modified.");
    } catch (e) {
      if (id === generation.current)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === generation.current) setBusy("");
    }
  }
  function process(preview = false) {
    if (!recording) return;
    const duration = recording.original.duration;
    if (preview && (!(start >= 0) || !(end > start) || end > duration)) {
      setError("Choose a preview region within the recording.");
      return;
    }
    if (
      settings.engine === "traditional" &&
      (settings.noiseStart < 0 ||
        settings.noiseEnd <= settings.noiseStart ||
        settings.noiseEnd > duration)
    ) {
      setError("Choose a valid representative noise sample.");
      return;
    }
    setError("");
    setMessage("");
    setProgress(0);
    setBusy("Removing background noise");
    const w = new Worker(new URL("./process.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    const snapshot = { ...settings };
    const pcm = preview
      ? {
          ...recording.pcm,
          channels: recording.pcm.channels.map((c) =>
            c.slice(
              0,
              Math.ceil(
                Math.max(
                  end,
                  settings.engine === "traditional" ? settings.noiseEnd : end,
                ) * 48000,
              ),
            ),
          ),
        }
      : recording.pcm;
    w.onmessage = (e) => {
      if (e.data.error) {
        setError(e.data.error);
        setBusy("");
        w.terminate();
        worker.current = null;
      } else if (e.data.done) {
        let output: PCM = e.data.done;
        if (preview) {
          const offset = Math.floor(start * 48000),
            last = Math.ceil(end * 48000);
          output = {
            sampleRate: 48000,
            channels: recording.pcm.channels.map((c, k) => {
              const copy = c.slice();
              for (let i = offset; i < last; i++) {
                const fade = Math.min(1, (i - offset) / 480, (last - i) / 480);
                copy[i] = c[i] * (1 - fade) + output.channels[k][i] * fade;
              }
              return copy;
            }),
          };
        }
        setResult({
          pcm: output,
          settings: snapshot,
          seconds: e.data.seconds,
          date: new Date().toISOString(),
          preview,
        });
        setRemoved(subtract(recording.pcm, output));
        setBusy("");
        setMessage(
          preview
            ? "Preview ready. Only the selected region is changed; process the full recording before export."
            : "Restoration ready. Compare before downloading.",
        );
        w.terminate();
        worker.current = null;
      } else setProgress(e.data.progress);
    };
    w.onerror = () => {
      setBusy("");
      setError(
        "Processing stopped. Try a shorter recording or the Fast engine.",
      );
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ pcm, settings: snapshot, base });
  }
  async function save() {
    if (!recording || !result || result.preview) return;
    setReportJSON("");
    setBusy("Preparing download");
    setError("");
    const id = ++generation.current;
    try {
      const output = await media.current.export(
        exportRemoved ? removed! : result.pcm,
        format,
        rate,
        bits,
        recording.file,
      );
      if (id !== generation.current) return;
      download(
        output.data,
        `audio-${exportRemoved ? "removed" : "cleaned"}.${output.extension}`,
        "application/octet-stream",
      );
      if (report) {
        const asset =
          result.settings.engine === "deepfilter"
            ? "df.wasm"
            : result.settings.engine === "rnnoise"
              ? "rnnoise.js"
              : null;
        setReportJSON(
          JSON.stringify(
            {
              application: {
                name: "audio-cleaner",
                version: VERSION,
                commit: __BUILD_COMMIT__,
              },
              original_sha256: recording.hash,
              exported_sha256: output.hash,
              processing_datetime: result.date,
              engine: result.settings.engine,
              model: asset
                ? {
                    version:
                      asset === "df.wasm"
                        ? "DeepFilterNet3 / @lofcz 0.1.0"
                        : "RNNoise / @shiguredo 2025.1.5",
                    sha256: lock[asset].sha256,
                  }
                : null,
              parameters: result.settings,
              original_audio: recording.original,
              working_audio: {
                sampleRate: 48000,
                channels: recording.pcm.channels.length,
              },
              exported_audio: {
                sampleRate: rate,
                channels: result.pcm.channels.length,
                format: output.extension,
                duration_seconds: result.pcm.channels[0].length / 48000,
                bitrate_bps: ["mp3", "video"].includes(format) ? 192000 : null,
                bitDepth: ["wav", "flac"].includes(format) ? bits : null,
                signal: exportRemoved ? "removed" : "processed",
              },
              processing_duration_seconds: result.seconds,
              metadata_removal: output.metadata,
              notice:
                "An altered derivative, not an authenticated or exact reconstruction of the original acoustic event.",
            },
            null,
            2,
          ),
        );
      }
      setMessage(`Download ready. SHA-256: ${output.hash}`);
    } catch (e) {
      if (id === generation.current)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === generation.current) setBusy("");
    }
  }
  async function persist() {
    if (!recording) return;
    const id = ++generation.current;
    setBusy("Saving original locally");
    setError("");
    try {
      await media.current.rpc("store", {
        bytes: new Uint8Array(await recording.file.arrayBuffer()),
        name: recording.file.name,
        fileType: recording.file.type,
      });
      if (id === generation.current)
        setMessage(
          "Original recording saved on this device with your consent. Clear local data to remove it.",
        );
    } catch {
      if (id === generation.current)
        setError(
          "Saving did not finish. Clear local data to remove any partial copy. Your working recording is still in memory.",
        );
    } finally {
      if (id === generation.current) setBusy("");
    }
  }
  async function restore() {
    try {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("audio-cleaner");
      const info = JSON.parse(
        await (await (await dir.getFileHandle("info.json")).getFile()).text(),
      );
      const file = await (await dir.getFileHandle("recording")).getFile();
      await load(new File([file], info.name, { type: info.type }));
    } catch {
      setError("No saved recording is available in this browser.");
    }
  }
  async function clear() {
    cancel();
    setRecording(undefined);
    setResult(undefined);
    setReportJSON("");
    setRemoved(undefined);
    let incomplete = false;
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry("audio-cleaner", { recursive: true });
    } catch (e) {
      if (
        typeof navigator.storage?.getDirectory === "function" &&
        !(e instanceof DOMException && e.name === "NotFoundError")
      )
        incomplete = true;
    }
    try {
      for (const key of await caches.keys())
        if (
          key.startsWith(
            "audio-cleaner-" + encodeURIComponent(new URL(base).pathname) + "-",
          )
        )
          await caches.delete(key);
      for (const reg of await navigator.serviceWorker.getRegistrations())
        if (reg.scope === base) await reg.unregister();
    } catch {
      incomplete = true;
    }
    setOffline(false);
    if (incomplete) {
      setError(
        "The in-memory recording was released, but browser storage could not be fully cleared. Clear this site’s data in browser settings.",
      );
      return;
    }
    setError("");
    setMessage(
      "Recordings released and local application data cleared. Reload online to restore offline assets.",
    );
  }
  return (
    <>
      <a className="skip" href="#main" tabIndex={0}>
        Skip to main content
      </a>
      <header>
        <a className="brand" href={import.meta.env.BASE_URL}>
          <img
            src={`${import.meta.env.BASE_URL}icon.svg`}
            alt=""
            width="36"
            height="36"
          />
          Hush Line <span>/ Audio Cleaner</span>
        </a>
        <span className="privacy-badge">No uploads. No account.</span>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="hero">
          <p className="eyebrow">PRIVATE BY ARCHITECTURE</p>
          <h1>
            A clearer recording.
            <br />
            <span>A quieter background.</span>
          </h1>
          <p>
            Remove background noise and bring speech forward.
            <br />
            Your recording stays on your device, from import to download.
          </p>
          <div className="hero-meta">
            <span>Free & open source</span>
            <span>Works locally</span>
            <span>
              {offline
                ? "Ready for offline use"
                : "Offline assets acquired on first visit (~70 MB)"}
            </span>
          </div>
        </section>
        <section className="panel">
          <div className="section-heading">
            <span className="step">1</span>
            <h2>Import a recording</h2>
            <span className="subtle">The original stays untouched</span>
          </div>
          <div
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void load(e.dataTransfer.files[0]);
            }}
          >
            <div className="import-symbol" aria-hidden="true">
              ↥
            </div>
            <h3>Drop a recording here</h3>
            <p>Audio or video. Nothing leaves this browser.</p>
            <label className="button file-button">
              Choose a file
              <input
                aria-label="Choose a recording"
                type="file"
                disabled={!!busy}
                accept=".wav,.mp3,.m4a,.aac,.ogg,.flac,.mp4,.mov,.webm"
                onChange={(e) => {
                  void load(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              WAV, MP3, M4A, AAC, OGG, FLAC · MP4, MOV, WebM
              <br />
              Up to 64 MiB, 10 minutes, mono or stereo. Smaller files work best
              on mobile.
            </small>
          </div>
          {recording && (
            <div className="file-info">
              <strong>{recording.file.name}</strong>
              <span>
                {(recording.file.size / 1048576).toFixed(1)} MiB ·{" "}
                {recording.original.duration.toFixed(1)} s ·{" "}
                {recording.original.sampleRate.toLocaleString()} Hz ·{" "}
                {recording.original.channels} channel(s)
              </span>
              <details>
                <summary>Original file fingerprint</summary>
                <code>{recording.hash}</code>
                <p>
                  SHA-256 identifies these file bytes. It does not establish
                  authenticity.
                </p>
              </details>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <span className="step">2</span>
            <h2>Remove background noise</h2>
          </div>
          <fieldset disabled={!!busy}>
            <legend className="sr-only">Restoration settings</legend>
            <div className="engine-grid">
              {(
                [
                  {
                    id: "deepfilter",
                    name: "High quality",
                    description: "DeepFilterNet 3 · for speech",
                  },
                  {
                    id: "rnnoise",
                    name: "Fast",
                    description: "RNNoise · lighter processing",
                  },
                  {
                    id: "traditional",
                    name: "Traditional",
                    description: "Spectral reduction · any sound",
                  },
                ] as const
              ).map((engine) => (
                <label
                  className={`engine ${settings.engine === engine.id ? "selected" : ""}`}
                  key={engine.id}
                >
                  <input
                    type="radio"
                    name="engine"
                    value={engine.id}
                    checked={settings.engine === engine.id}
                    onChange={() => change("engine", engine.id)}
                  />
                  <strong>{engine.name}</strong>
                  <small>{engine.description}</small>
                </label>
              ))}
            </div>
            <p className="hint">
              Speech models can remove music, overlapping voices, and quiet
              events. Always compare with the original.
            </p>
            <label className="strength">
              Noise reduction <strong>{settings.strength}%</strong>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.strength}
                onChange={(e) => change("strength", +e.target.value)}
              />
              <span className="range-labels">
                <small>Gentle</small>
                <small>Stronger</small>
              </span>
            </label>
            {settings.engine === "traditional" && (
              <div className="control-grid">
                <label>
                  Noise sample start (seconds)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={settings.noiseStart}
                    onChange={(e) => change("noiseStart", +e.target.value)}
                  />
                </label>
                <label>
                  Noise sample end (seconds)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={settings.noiseEnd}
                    onChange={(e) => change("noiseEnd", +e.target.value)}
                  />
                </label>
                <p>
                  Select a section containing only the noise you want to reduce.
                </p>
              </div>
            )}
            <details>
              <summary>Advanced controls</summary>
              <div className="control-grid">
                <label>
                  Electrical hum
                  <select
                    value={settings.hum}
                    onChange={(e) => change("hum", +e.target.value)}
                  >
                    <option value="0">Off</option>
                    <option value="50">50 Hz</option>
                    <option value="60">60 Hz</option>
                  </select>
                </label>
                <label>
                  High-pass cutoff (Hz)
                  <input
                    type="number"
                    min="0"
                    max="20000"
                    value={settings.highpass}
                    onChange={(e) =>
                      change(
                        "highpass",
                        Math.max(0, Math.min(20000, +e.target.value)),
                      )
                    }
                  />
                </label>
                <label>
                  Low-pass cutoff (Hz)
                  <input
                    type="number"
                    min="100"
                    max="24000"
                    value={settings.lowpass}
                    onChange={(e) =>
                      change(
                        "lowpass",
                        Math.max(100, Math.min(24000, +e.target.value)),
                      )
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={settings.rumble}
                    onChange={(e) => change("rumble", e.target.checked)}
                  />{" "}
                  Remove rumble below 80 Hz
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={settings.normalize}
                    onChange={(e) => change("normalize", e.target.checked)}
                  />{" "}
                  Normalize level (−18 dBFS RMS)
                </label>
              </div>
              <p>
                Peak protection is always active (−1 dBFS). Level normalization
                uses RMS, not broadcast LUFS.
              </p>
              <button onClick={() => setSettings({ ...defaults })}>
                Reset defaults
              </button>
              <h3>Preview a region</h3>
              <div className="control-grid">
                <label>
                  Region start (seconds)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={start}
                    onChange={(e) => setStart(+e.target.value)}
                  />
                </label>
                <label>
                  Region end (seconds)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={end}
                    onChange={(e) => setEnd(+e.target.value)}
                  />
                </label>
              </div>
              <button disabled={!recording} onClick={() => process(true)}>
                Process preview region
              </button>
            </details>
            <button
              className="primary process"
              disabled={!recording}
              onClick={() => process()}
            >
              Remove background noise <span aria-hidden="true">→</span>
            </button>
          </fieldset>
          {busy && (
            <div role="status">
              <p>{busy}…</p>
              <progress max="1" value={progress} />
              <button onClick={cancel}>Cancel</button>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <span className="step">3</span>
            <h2>Preview & download</h2>
          </div>
          {recording ? (
            <Player
              original={recording.pcm}
              processed={result?.pcm}
              removed={removed}
            />
          ) : (
            <div className="empty">
              <span aria-hidden="true">▁ ▃ ▆ ▄ ▂ ▅ ▇ ▃ ▁</span>
              <p>Your original and processed recordings will appear here.</p>
            </div>
          )}
          {result && (
            <>
              <p>
                {result.preview
                  ? "Region preview — process the full recording to export."
                  : `Processed in ${result.seconds.toFixed(1)} seconds.`}{" "}
                {JSON.stringify(settings) !== JSON.stringify(result.settings) &&
                  "Controls changed. Process again to apply them."}
              </p>
              <fieldset disabled={!!busy || result.preview}>
                <legend>Export settings</legend>
                <div className="control-grid">
                  <label>
                    Format
                    <select
                      value={format}
                      onChange={(e) => {
                        setFormat(e.target.value);
                        if (e.target.value !== "wav" && bits === 32)
                          setBits(24);
                      }}
                    >
                      <option value="wav">WAV · lossless</option>
                      <option value="flac">FLAC · lossless</option>
                      <option value="mp3">MP3 · compressed</option>
                      {/\.(mp4|mov|webm)$/i.test(
                        recording?.file.name || "",
                      ) && (
                        <option value="video">Video · copy visual track</option>
                      )}
                    </select>
                  </label>
                  <label>
                    Sample rate
                    <select
                      value={rate}
                      onChange={(e) => setRate(+e.target.value)}
                    >
                      {[48000, 44100, 32000, 16000].map((x) => (
                        <option key={x} value={x}>
                          {x.toLocaleString()} Hz
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Bit depth
                    <select
                      value={bits}
                      onChange={(e) => setBits(+e.target.value)}
                      disabled={format === "mp3" || format === "video"}
                    >
                      <option value="16">16-bit</option>
                      <option value="24">24-bit</option>
                      {format === "wav" && (
                        <option value="32">32-bit float</option>
                      )}
                    </select>
                  </label>
                </div>
                <label>
                  <input
                    type="checkbox"
                    checked={exportRemoved}
                    onChange={(e) => setExportRemoved(e.target.checked)}
                  />{" "}
                  Export removed signal instead
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={report}
                    onChange={(e) => setReport(e.target.checked)}
                  />{" "}
                  Include a processing report (JSON)
                </label>
                <p className="hint">
                  Nonessential metadata is removed by default. Video bitstreams
                  can retain embedded metadata.
                </p>
                <button className="primary" onClick={() => void save()}>
                  Download result ↓
                </button>
                {reportJSON && (
                  <button
                    onClick={() =>
                      download(
                        reportJSON,
                        "audio-processing-report.json",
                        "application/json",
                      )
                    }
                  >
                    Download processing report
                  </button>
                )}
              </fieldset>
            </>
          )}
        </section>
        <div role="alert" className={error ? "notice error" : ""}>
          {error}
        </div>
        <div
          role="status"
          aria-live="polite"
          className={message ? "notice" : ""}
        >
          {message}
        </div>
        <section className="privacy-section">
          <h2>Your recording is yours.</h2>
          <p>
            Files are kept in memory unless you explicitly save one below. All
            decoding, restoration, and exporting happens on this device. No
            analytics, tracking, or external APIs.
          </p>
          <details>
            <summary>Privacy, offline use & local storage</summary>
            <p>
              GitHub receives normal requests for application assets, including
              your IP address. Recordings are never uploaded. Offline use needs
              a successful initial asset download and available browser storage.
              Browser eviction can remove cached assets.
            </p>
            <p>
              This app cannot protect against a compromised operating system,
              malicious extensions, or device surveillance. Processed audio is
              an altered derivative, not proof of what occurred. Keep the
              original.
            </p>
            <p>
              Tor Browser may restrict WebAssembly, workers, or storage. If
              processing is blocked, use a trusted offline browser rather than
              reducing Tor’s security settings.
            </p>
            <div className="actions">
              <button
                disabled={!recording || !!busy}
                onClick={() => void persist()}
              >
                Save original on this device
              </button>
              <button disabled={!!busy} onClick={() => void restore()}>
                Open saved recording
              </button>
              <button onClick={() => void clear()}>Clear local data</button>
            </div>
          </details>
        </section>
      </main>
      <footer>
        <span>Hush Line Audio Cleaner · v{VERSION} · Preview release</span>
        <a href="https://github.com/scidsg/audio-cleaner" rel="noreferrer">
          Source & documentation ↗
        </a>
        <a href={`${import.meta.env.BASE_URL}LICENSE`}>AGPL-3.0 license</a>
        <span>No warranty. Review results before use.</span>
      </footer>
    </>
  );
}
