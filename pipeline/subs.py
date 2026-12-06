"""Build ASS subtitles: 1-3 word chunks, current word highlighted, plus a top badge."""
import json, sys
import yaml

HDR = """[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,{font},92,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,7,3,2,60,60,560,1
Style: Cap,{font},84,&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,-1,0,0,0,100,100,4,0,3,24,0,5,60,60,0,1
Style: Badge,{font},46,&H00FFFFFF,&H00FFFFFF,&H00000000,&HB0000000,-1,0,0,0,100,100,2,0,3,18,0,8,60,60,150,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
HL = r"{\c&H0000D4FF&}"  # yellow (BGR)


def ts(s):
    s = max(0, s); h = int(s // 3600); m = int(s % 3600 // 60)
    return f"{h}:{m:02d}:{s % 60:05.2f}"


def chunks(words, size=3, gap=0.3):
    out, cur = [], []
    for w in words:
        if cur and (len(cur) >= size or w["s"] - cur[-1]["e"] > gap):
            out.append(cur); cur = []
        cur.append(w)
    return out + ([cur] if cur else [])


def main(script_path, timeline_path, out):
    cfg = yaml.safe_load(open("config/channel.yaml"))
    script, tl = json.load(open(script_path)), json.load(open(timeline_path))
    lines = [HDR.format(w=cfg["width"], h=cfg["height"], font=cfg["font"])]
    if script.get("badge"):
        lines.append(f"Dialogue: 0,{ts(0)},{ts(tl['duration'])},Badge,,0,0,0,,{script['badge']}")
    for sd, sc in zip(script["scenes"], tl["scenes"]):
        if sd.get("caption"):
            lines.append(f"Dialogue: 2,{ts(sc['start'])},{ts(sc['start'] + 1.8)},Cap,,0,0,0,,{{\\fad(150,250)}}{sd['caption'].upper()}")
        for ch in chunks(sc["words"]):
            for i, w in enumerate(ch):
                end = ch[i + 1]["s"] if i + 1 < len(ch) else w["e"] + 0.15
                txt = " ".join((HL + x["w"].upper() + r"{\c&H00FFFFFF&}") if j == i else x["w"].upper() for j, x in enumerate(ch))
                lines.append(f"Dialogue: 1,{ts(w['s'])},{ts(end)},Sub,,0,0,0,,{{\\fad(40,0)}}{txt}")
    open(out, "w").write("\n".join(lines) + "\n")
    print(f"subs: {len(lines) - 1} events")


if __name__ == "__main__":
    main(*sys.argv[1:4])
