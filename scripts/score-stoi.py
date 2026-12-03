"""Local-only intelligibility evaluation of benchmark-generated float PCM."""
import json
from pathlib import Path
import numpy as np
from pystoi import stoi

report = Path("benchmarks/results.json")
data = json.loads(report.read_text())
for record in data["records"]:
    if record["kind"] == "quiet-non-speech":
        record["stoi_input"] = record["stoi_output"] = None
        continue
    stem = record["fixture"].removesuffix(".flac") + "-" + record["kind"] + "-" + record["engine"]
    signals = [np.fromfile(Path(".tmp/benchmark-audio") / f"{stem}-{name}.f32", dtype="<f4").astype(np.float64) for name in ("reference", "noisy", "output")]
    if len({len(x) for x in signals}) != 1 or not all(np.isfinite(x).all() for x in signals):
        raise ValueError("Invalid or unequal benchmark samples")
    record["stoi_input"] = float(stoi(signals[0], signals[1], 48000, extended=False))
    record["stoi_output"] = float(stoi(signals[0], signals[2], 48000, extended=False))
data["stoi_tooling"] = {"implementation": "pystoi 0.4.1", "numpy": "2.3.5", "scipy": "1.16.3", "sample_rate": 48000, "extended": False, "excluded": "quiet-non-speech"}
report.write_text(json.dumps(data, indent=2) + "\n")
for engine in ("traditional", "rnnoise", "deepfilter"):
    rows = [r for r in data["records"] if r["engine"] == engine and r["stoi_input"] is not None]
    print(engine, "mean STOI gain", float(np.mean([r["stoi_output"] - r["stoi_input"] for r in rows])))
