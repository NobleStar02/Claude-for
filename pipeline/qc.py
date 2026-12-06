"""Automatic quality gate. Raises SystemExit on failure so nothing gets uploaded."""
import json, subprocess, sys
import yaml


def check(path):
    cfg = yaml.safe_load(open("config/channel.yaml"))
    info = json.loads(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", path]))
    v = [s for s in info["streams"] if s["codec_type"] == "video"]
    a = [s for s in info["streams"] if s["codec_type"] == "audio"]
    dur = float(info["format"]["duration"])
    errs = []
    if not v or (v[0]["width"], v[0]["height"]) != (cfg["width"], cfg["height"]): errs.append("bad resolution")
    if not a: errs.append("no audio")
    if not 10 <= dur <= cfg["max_seconds"]: errs.append(f"duration {dur:.1f}s out of range")
    # black frames > 1s
    bd = subprocess.run(["ffmpeg", "-i", path, "-vf", "blackdetect=d=1:pix_th=0.05", "-an", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    if "black_start" in bd: errs.append("black segment")
    # silence > 2s
    sd = subprocess.run(["ffmpeg", "-i", path, "-af", "silencedetect=n=-45dB:d=2", "-vn", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    if "silence_start" in sd: errs.append("long silence")
    if errs:
        sys.exit("QC FAILED: " + ", ".join(errs))
    print(f"qc: ok ({dur:.1f}s)")


if __name__ == "__main__":
    check(sys.argv[1])
