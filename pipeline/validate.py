"""Deterministic script checks (structure + story continuity). Exit non-zero with reasons on failure.
Usage: python pipeline/validate.py queue/*.json
"""
import json, os, re, sys

TEMPLATES = {os.path.splitext(f)[0] for f in os.listdir(os.path.join(os.path.dirname(__file__), "../render/templates"))}
WPS = 2.75          # spoken words per second (Ryan, +8%)
MAX_SEC = 58


def errors(d):
    e = []
    for k in ("id", "template", "title", "description", "tags", "scenes"):
        if k not in d: e.append(f"missing '{k}'")
    if e: return e
    if d["template"] not in TEMPLATES: e.append(f"unknown template {d['template']}")
    sc = d["scenes"]
    if not 5 <= len(sc) <= 12: e.append(f"{len(sc)} scenes (want 5-12)")
    words = sum(len(s.get("text", "").split()) for s in sc)
    est = words / WPS + 0.25 * len(sc)
    if est > MAX_SEC: e.append(f"too long: ~{est:.0f}s ({words} words)")
    if len(d["title"]) > 90: e.append("title > 90 chars")

    # story structure: cold open replays the climax, the next scene carries a time caption
    if sc[0].get("flash") is None: e.append("scene 0 must be a cold open (flash: <climax index>)")
    else:
        f = sc[0]["flash"]
        if not (isinstance(f, int) and 2 <= f < len(sc)): e.append("flash must point to a later scene")
        elif not sc[f].get("moves"): e.append("flash target scene has no moves (nothing to replay)")
        if not sc[1].get("caption"): e.append("scene 1 needs a caption (e.g. 'Three hours earlier')")
    # loop: last line echoes a key word of the opening line
    first = set(re.findall(r"[a-z]{4,}", sc[0]["text"].lower())); last = set(re.findall(r"[a-z]{4,}", sc[-1]["text"].lower()))
    if not first & last: e.append("last scene should echo the opening (loop)")

    if d["template"] == "battle_3d":
        units = {u["id"]: list(u["pos"]) for u in d["world"]["units"]}
        for i, s in enumerate(sc):
            for k in ("target", "dist", "pitch", "yaw"):
                if k not in s.get("camera", {}): e.append(f"scene {i}: camera.{k} missing")
            if s.get("flash") is not None and s.get("moves"): e.append(f"scene {i}: flash scene must not move units")
            for m in s.get("moves", []):
                u = m.get("unit")
                if u not in units: e.append(f"scene {i}: unknown unit {u}"); continue
                p0 = m["path"][0]
                if max(abs(p0[0] - units[u][0]), abs(p0[1] - units[u][1])) > 1.5:
                    e.append(f"scene {i}: {u} path starts at {p0} but unit is at {units[u]} (continuity)")
                units[u] = list(m["path"][-1])
    return e


def check(path):
    e = errors(json.load(open(path)))
    if e: sys.exit(f"INVALID {path}:\n  - " + "\n  - ".join(e))
    print(f"valid: {path}")


if __name__ == "__main__":
    bad = 0
    for p in sys.argv[1:]:
        e = errors(json.load(open(p)))
        print(("OK   " if not e else "FAIL ") + p + "".join(f"\n  - {x}" for x in e)); bad += bool(e)
    sys.exit(1 if bad else 0)
