"""Summarize six native, all-on runs. See art/reports/cinematic-qa/README.md."""
import argparse
import json
from pathlib import Path
from statistics import median

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("results", type=Path)
parser.add_argument("before", help="expected unmodified baseline commit")
parser.add_argument("after", help="expected unmodified candidate commit")
args = parser.parse_args()
order = ("A1", "B1", "B2", "A2", "A3", "B3")
rows = {}
control = None
for label in order:
    run = json.loads((args.results / label / "results.json").read_text())
    assert run["status"] == "complete" and not run["trackedDirty"], label
    assert run["revision"] == (args.before if label[0] == "A" else args.after), label
    assert run["flags"]["allOn"] and run["flags"]["throughLap"] and run["flags"]["repeats"] == 1
    trial, = run["trials"]
    raw = trial["raw"]
    assert not trial["off"] and not raw["errors"] and raw["valid"] and raw["adaptiveDisabled"], label
    assert all(raw["features"].values()) and raw["buffers"] == [[1920,1080]] and raw["dpr"] == 1
    assert raw["canvas"] == raw["css"] == raw["drawingBuffer"] == [1920,1080]
    assert raw["endingMetres"] >= 240
    assert len(raw["samples"]) == run["flags"]["frames"]
    identity = (run["rendererKind"], raw["renderer"], run["browser"], run["flags"], raw["replayFingerprint"], raw["endingMetres"], run["availableCores"])
    if control is not None:
        assert identity == control, f"{label}: renderer, scheduling, replay or flags do not match"
    control = identity
    stats = trial["stats"]
    rows[label] = {**stats, "over1000ms": sum(s["frameMs"] > 1000 for s in raw["samples"]),
                   "textureCount": raw["textureCount"], "geometryCount": raw["geometryCount"],
                   "gpuStatus": raw["gpuStatus"], "timestamp": run["date"]}
    if label != order[0]:
        assert rows[label]["timestamp"] > rows[order[order.index(label)-1]]["timestamp"], "trial order mismatch"

changes = {}
for i in (1,2,3):
    a, b = rows[f"A{i}"], rows[f"B{i}"]
    changes[str(i)] = {k:100*(b[k]/a[k]-1) for k in ("meanMs","p50","p95","p99","maxMs","calls","triangles") if a[k]}
out = {"baseline":args.before,"candidate":args.after,"order":order,
       "rendererKind":control[0],"renderer":control[1],"browser":control[2],"flags":control[3],
       "fingerprint":control[4],"endingMetres":control[5],"availableCores":control[6],
       "rows":rows,"pairChangesPct":changes,
       "medianOfPairMeanChangesPct":median(c["meanMs"] for c in changes.values())}
(args.results / "paired.json").write_text(json.dumps(out,indent=2)+"\n")
print(json.dumps({k:out[k] for k in ("rendererKind","fingerprint","endingMetres","pairChangesPct","medianOfPairMeanChangesPct")},indent=2))
