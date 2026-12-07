"""Build ASS subtitles: 1-3 word chunks, current word highlighted, plus a top badge."""
import json, re, sys
import yaml

HDR = """[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,{font},98,&H00FFFFFF,&H00FFFFFF,&H00101010,&H90000000,-1,0,0,0,100,100,1,0,1,8,4,2,90,170,640,1
Style: Cap,{font},84,&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,-1,0,0,0,100,100,4,0,3,24,0,5,60,60,0,1
Style: Badge,{font},46,&H00FFFFFF,&H00FFFFFF,&H00000000,&HB0000000,-1,0,0,0,100,100,2,0,3,18,0,8,60,60,150,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
FIT_CHARS = 15  # chars that fit 820 px at size 98 (uppercase Inter ExtraBold)
HL = r"{\c&H0000D4FF&}"  # yellow (BGR)


def ts(s):
    s = max(0, s); h = int(s // 3600); m = int(s % 3600 // 60)
    return f"{h}:{m:02d}:{s % 60:05.2f}"


def punct_marks(text, words):
    """For each spoken word, does the script put punctuation after it? (boundary words carry none)"""
    toks, j, out = text.split(), 0, []
    for w in words:
        key = re.sub(r"\W", "", w["w"].lower())
        while j < len(toks) and not re.sub(r"\W", "", toks[j].lower()).startswith(key[:3]):
            j += 1
        out.append(j < len(toks) and toks[j][-1] in ".,!?;:")
        j += 1 if j < len(toks) else 0
    return out


STOP = {"a", "an", "the", "in", "of", "to", "and", "from", "on", "at", "by", "for", "with", "his", "her", "their", "its"}


def chunks(words, marks, max_words=3, max_chars=20):
    out, cur = [], []  # items: [words, closed_by_punctuation]
    for w, m in zip(words, marks):
        if cur and (len(cur) >= max_words or len(" ".join(x["w"] for x in cur + [w])) > max_chars or w["s"] - cur[-1]["e"] > 0.35):
            out.append([cur, False]); cur = []
        cur.append(w)
        if m: out.append([cur, True]); cur = []
    if cur: out.append([cur, True])
    for i in range(len(out) - 1):  # never end a line on a function word
        while len(out[i][0]) > 1 and out[i][0][-1]["w"].lower() in STOP and len(out[i + 1][0]) < 4:
            out[i + 1][0].insert(0, out[i][0].pop())
    res = []
    for c, closed in out:  # glue a lone word back onto an unfinished previous line
        if res and len(c) == 1 and not res[-1][1] and len(res[-1][0]) < 4 and len(" ".join(x["w"] for x in res[-1][0] + c)) <= 24:
            res[-1] = [res[-1][0] + c, closed]
        elif c:
            res.append([c, closed])
    return [c for c, _ in res]


def main(script_path, timeline_path, out):
    cfg = yaml.safe_load(open("config/channel.yaml"))
    script, tl = json.load(open(script_path)), json.load(open(timeline_path))
    lines = [HDR.format(w=cfg["width"], h=cfg["height"], font=cfg["font"])]
    if script.get("badge"):
        lines.append(f"Dialogue: 0,{ts(0)},{ts(tl['duration'])},Badge,,0,0,0,,{script['badge']}")
    for sd, sc in zip(script["scenes"], tl["scenes"]):
        if sd.get("caption"):
            lines.append(f"Dialogue: 2,{ts(sc['start'])},{ts(sc['start'] + 1.8)},Cap,,0,0,0,,{{\\fad(150,250)}}{sd['caption'].upper()}")
        groups = chunks(sc["words"], punct_marks(sd["text"], sc["words"]))
        for gi, ch in enumerate(groups):
            nxt = groups[gi + 1][0]["s"] if gi + 1 < len(groups) else ch[-1]["e"] + 0.3
            for i, w in enumerate(ch):
                end = ch[i + 1]["s"] if i + 1 < len(ch) else min(nxt, ch[-1]["e"] + 0.35)
                txt = " ".join((HL + x["w"].upper() + r"{\c&H00FFFFFF&}") if j == i else x["w"].upper() for j, x in enumerate(ch))
                n = len(" ".join(x["w"] for x in ch))
                sc_ = min(100, int(100 * FIT_CHARS / max(n, 1)))   # shrink long lines to fit the safe width
                pop = (rf"{{\fscx{int(sc_ * .82)}\fscy{int(sc_ * .82)}\t(0,90,\fscx{sc_}\fscy{sc_})}}" if i == 0
                       else rf"{{\fscx{sc_}\fscy{sc_}}}")
                lines.append(f"Dialogue: 1,{ts(w['s'])},{ts(end)},Sub,,0,0,0,,{pop}{txt}")
    open(out, "w").write("\n".join(lines) + "\n")
    print(f"subs: {len(lines) - 1} events")


if __name__ == "__main__":
    main(*sys.argv[1:4])
