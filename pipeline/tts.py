"""Voiceover per scene with edge-tts; writes voice.mp3 and timeline.json (scene + word timings)."""
import asyncio, json, os, subprocess, sys
import edge_tts
import yaml

GAP = 0.25  # pause between scenes (s)


async def speak(text, voice, rate, mp3):
    kw = {"proxy": os.environ.get("HTTPS_PROXY")} if os.environ.get("HTTPS_PROXY") else {}
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary", **kw)
    words = []
    with open(mp3, "wb") as f:
        async for c in com.stream():
            if c["type"] == "audio":
                f.write(c["data"])
            elif c["type"] == "WordBoundary":
                words.append({"w": c["text"], "s": c["offset"] / 1e7, "e": (c["offset"] + c["duration"]) / 1e7})
    return words


def duration(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(out)


def main(script_path, work):
    cfg = yaml.safe_load(open("config/channel.yaml"))
    script = json.load(open(script_path))
    os.makedirs(work, exist_ok=True)
    t, scenes, parts = 0.0, [], []
    for i, sc in enumerate(script["scenes"]):
        mp3 = f"{work}/s{i:02d}.mp3"
        words = asyncio.run(speak(sc["text"], cfg["voice"], cfg["voice_rate"], mp3))
        d = duration(mp3)
        scenes.append({"start": t, "end": t + d + GAP, "words": [{**w, "s": w["s"] + t, "e": w["e"] + t} for w in words]})
        parts.append(mp3)
        t += d + GAP
    # concat with silence gaps
    inputs, filt = [], ""
    for i, p in enumerate(parts):
        inputs += ["-i", p]
        filt += f"[{i}:a]apad=pad_dur={GAP}[a{i}];"
    filt += "".join(f"[a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1[out]"
    subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", filt,
                           "-map", "[out]", "-ar", "48000", f"{work}/voice.wav"])
    json.dump({"duration": t, "scenes": scenes}, open(f"{work}/timeline.json", "w"), indent=1)
    print(f"tts: {len(scenes)} scenes, {t:.1f}s")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
