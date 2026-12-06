"""Produce the next queued Short: tts -> subs -> render -> compose -> qc.
Usage: python pipeline/run.py [queue/xxxx.json]   (default: first file in queue/)
"""
import glob, json, os, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
import qc, subs, tts


def sh(*cmd):
    print("$", " ".join(cmd)); subprocess.check_call(cmd)


def main():
    queue = sorted(glob.glob("queue/*.json"))
    script = sys.argv[1] if len(sys.argv) > 1 else (queue[0] if queue else None)
    if not script:
        print("queue empty"); return 1
    sid = json.load(open(script))["id"]
    work = f"out/{sid}"
    tts.main(script, work)
    subs.main(script, f"{work}/timeline.json", f"{work}/subs.ass")
    sh("node", "render/render.cjs", script, f"{work}/timeline.json", f"{work}/video.mp4")
    final = f"out/{sid}.mp4"
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", f"{work}/video.mp4", "-i", f"{work}/voice.wav",
       "-vf", f"ass={work}/subs.ass", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", final)
    qc.check(final)
    meta = {k: json.load(open(script))[k] for k in ("title", "description", "tags")}
    json.dump(meta, open(f"out/{sid}.meta.json", "w"), indent=1)
    if script.startswith("queue/"):
        shutil.move(script, f"queue/done/{os.path.basename(script)}")
    print("DONE", final)
    return 0


if __name__ == "__main__":
    sys.exit(main())
