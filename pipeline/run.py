"""Produce the next queued Short: tts -> subs -> render -> compose -> qc.
Usage: python pipeline/run.py [queue/xxxx.json]   (default: first file in queue/)
"""
import glob, json, os, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
import qc, subs, tts, validate

if os.environ.get("HTTPS_PROXY") and os.path.exists("/root/.ccr/ca-bundle.crt"):
    os.environ.setdefault("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")  # cloud sandbox proxy


def sh(*cmd):
    print("$", " ".join(cmd)); subprocess.check_call(cmd)


def main():
    queue = sorted(glob.glob("queue/*.json"))
    script = sys.argv[1] if len(sys.argv) > 1 else (queue[0] if queue else None)
    if not script:
        print("queue empty"); return 1
    validate.check(script)
    data = json.load(open(script))
    sid = data["id"]
    work = f"out/{sid}"
    tts.main(script, work)
    subs.main(script, f"{work}/timeline.json", f"{work}/subs.ass")
    sh("node", "render/render.cjs", script, f"{work}/timeline.json", f"{work}/video.mp4")
    final = f"out/{sid}.mp4"
    tl = json.load(open(f"{work}/timeline.json"))
    vf = f"eq=saturation=1.12:contrast=1.05,vignette=PI/6,ass={work}/subs.ass"
    for sd, sc in zip(data["scenes"], tl["scenes"]):  # cold open: desaturated + vignette
        if sd.get("flash") is not None:
            en = f"between(t,{sc['start']:.2f},{sc['end']:.2f})"
            vf = f"hue=s=0.15:enable='{en}',vignette=PI/4:enable='{en}'," + vf
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", f"{work}/video.mp4", "-i", f"{work}/voice.wav",
       "-vf", vf, "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", final)
    qc.check(final)
    meta = {k: data[k] for k in ("title", "description", "tags")}
    json.dump(meta, open(f"out/{sid}.meta.json", "w"), indent=1)
    if script.startswith("queue/"):
        shutil.move(script, f"queue/done/{os.path.basename(script)}")
    print("DONE", final)
    return 0


if __name__ == "__main__":
    sys.exit(main())
