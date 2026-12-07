"""Long-form (16:9) producer: tts -> subs -> parallel render -> music mix -> compose -> qc.
A script with "short": {...} is a vertical Short (1080x1920): tight timing and its own overlay layout (subs_short).
Usage:
  python3 pipeline/long_run.py long/seerah.json all            # full video -> out/<id>.mp4
  python3 pipeline/long_run.py long/seerah.json tts|subs|render|mix|compose|qc
  python3 pipeline/long_run.py long/seerah.json preview [frac]  # one still per scene -> out/<id>/preview/sheet_*.jpg
No LLM here. Narration audio is cached per scene (text+voice hash), so edits only re-synthesize changed scenes.
"""
import asyncio, hashlib, json, os, re, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
import tts as short_tts
from subs import punct_marks

if os.environ.get("HTTPS_PROXY") and os.path.exists("/root/.ccr/ca-bundle.crt"):
    os.environ.setdefault("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")

GAP, CHAPTER_LEAD, OPEN_LEAD, TITLE_TAIL, END_TAIL = 0.9, 2.8, 6.0, 4.2, 3.0
JOBS = int(os.environ.get("LONG_JOBS", "4"))
MUSIC_VOL = 0.18  # ambient bed ~13 LU under the narration
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def sh(*cmd):
    print("$", " ".join(str(c) for c in cmd)[:300], flush=True); subprocess.check_call([str(c) for c in cmd])


def dur(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]))


def validate(script):
    sets = json.load(open(os.path.join(ROOT, "render/sets", script.get("setfile", "seerah") + ".json")))

    def shots(name):
        s = sets[name]; base = shots(s["extends"]) if "extends" in s else {}
        return {**base, **s.get("shots", {})}
    errs = []
    for i, sc in enumerate(script["scenes"]):
        if sc["set"] not in sets: errs.append(f"scene {i}: unknown set {sc['set']}"); continue
        if sc.get("cam", {}).get("shot", "wide") not in shots(sc["set"]): errs.append(f"scene {i}: unknown shot {sc['cam'].get('shot')} in {sc['set']}")
        if not sc.get("text", "").strip(): errs.append(f"scene {i}: empty text")
    if errs: sys.exit("invalid script:\n" + "\n".join(errs))


# ---------------- narration ----------------
def spoken(text, say):
    """Apply TTS-only respellings word by word (keeps the token count, so captions stay aligned)."""
    for k, v in say.items(): text = re.sub(rf"(?<![\w-]){re.escape(k)}(?![\w-])", v, text)
    return text


def tts(script, work):
    v = script.get("voice", {}); voice, rate = v.get("name", "en-GB-RyanNeural"), v.get("rate", "-10%")
    cache = f"{work}/tts"; os.makedirs(cache, exist_ok=True)

    async def one(i, text):
        key = hashlib.sha1(f"{voice}|{rate}|{text}".encode()).hexdigest()[:16]
        mp3, js = f"{cache}/{key}.mp3", f"{cache}/{key}.json"
        if not os.path.exists(js):
            for attempt in range(4):
                try:
                    words = await short_tts.speak(text, voice, rate, mp3); break
                except Exception as e:  # transient network errors
                    if attempt == 3: raise
                    print(f"tts retry {i}: {e}"); await asyncio.sleep(2 + attempt * 3)
            json.dump(words, open(js, "w"))
        return mp3, json.load(open(js))

    async def all_():
        sem = asyncio.Semaphore(4)
        async def lim(i, t):
            async with sem: return await one(i, t)
        return await asyncio.gather(*(lim(i, spoken(sc["text"], script.get("say", {}))) for i, sc in enumerate(script["scenes"])))

    res = asyncio.run(all_())
    t, scenes, parts = 0.0, [], []
    n = len(script["scenes"])
    for i, (sc, (mp3, words)) in enumerate(zip(script["scenes"], res)):
        if script.get("short"): lead, tail = (0.4 if i == 0 else 0.0), (2.6 if i == n - 1 else 0.6)
        else:
            lead = OPEN_LEAD if i == 0 else CHAPTER_LEAD if sc.get("chapter") else 0.0
            tail = TITLE_TAIL if sc.get("title") else END_TAIL if i == n - 1 else GAP
        d = dur(mp3)
        scenes.append({"start": t, "voice": t + lead, "voice_end": t + lead + d, "end": t + lead + d + tail,
                       "words": [{**w, "s": w["s"] + t + lead, "e": w["e"] + t + lead} for w in words]})
        parts.append((mp3, lead, tail))
        t += lead + d + tail
    inputs, filt = [], ""
    for i, (p, lead, tail) in enumerate(parts):
        inputs += ["-i", p]
        filt += f"[{i}:a]aresample=48000,adelay={int(lead * 1000)}:all=1,apad=pad_dur={tail}[a{i}];"
    filt += "".join(f"[a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1[out]"
    sh("ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", filt, "-map", "[out]", "-ac", "1", "-ar", "48000", f"{work}/voice.wav")
    json.dump({"duration": t, "scenes": scenes}, open(f"{work}/timeline.json", "w"), indent=1)
    print(f"tts: {len(scenes)} scenes, {t / 60:.1f} min")


# ---------------- subtitles / overlays (ASS, 1920x1080) ----------------
HDR = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Inter SemiBold,50,&H00FFFFFF,&H00FFFFFF,&H00141414,&H96000000,0,0,0,0,100,100,0.5,0,1,3,1.5,2,260,260,64,1
Style: ChapNo,Inter SemiBold,34,&H0060C8E8,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,9,0,1,0,0,5,100,100,0,1
Style: ChapTitle,Inter ExtraBold,92,&H00F2F7FF,&H00FFFFFF,&H00101010,&H64000000,0,0,0,0,100,100,1,0,1,2,3,5,100,100,0,1
Style: ChapYear,Inter SemiBold,40,&H00D0E4F0,&H00FFFFFF,&H00101010,&H00000000,0,0,0,0,100,100,4,0,1,1.5,1,5,100,100,0,1
Style: Badge,Inter SemiBold,28,&H00E8F0F4,&H00FFFFFF,&H00000000,&H78000000,0,0,0,0,100,100,3,0,3,10,0,7,48,48,92,1
Style: Ar,Amiri,78,&H00B8E6FF,&H00FFFFFF,&H00101010,&H00000000,-1,0,0,0,100,100,0,0,1,2.5,2,8,160,160,118,1
Style: ArEn,Inter,36,&H00F4F4F4,&H00FFFFFF,&H00101010,&H00000000,0,-1,0,0,100,100,0.3,0,1,2,1.5,8,200,200,238,1
Style: Band,Inter,10,&H00000000,&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Title,Inter ExtraBold,120,&H00F2F7FF,&H00FFFFFF,&H00101010,&H64000000,0,0,0,0,100,100,6,0,1,2,4,5,100,100,0,1
Style: Sub2,Inter SemiBold,44,&H00D9ECF6,&H00FFFFFF,&H00101010,&H00000000,0,0,0,0,100,100,2,0,1,1.5,1.5,5,100,100,0,1
Style: TlYear,Inter ExtraBold,30,&H0062D2F2,&H00FFFFFF,&H00101010,&H00000000,0,0,0,0,100,100,1,0,1,2,1,4,0,0,0,1
Style: TlMark,Inter SemiBold,19,&H00E0E8EC,&H00FFFFFF,&H00101010,&H00000000,0,0,0,0,100,100,2,0,1,1.5,0,8,0,0,0,1
Style: Note,Inter,38,&H00EEEEEE,&H00FFFFFF,&H00101010,&H00000000,0,-1,0,0,100,100,0.5,0,1,1.5,1,5,300,300,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
PBUH = r"{\fnAmiri\fs78}ﷺ{\fn\fs}"


def ts(s):
    s = max(0, s); return f"{int(s // 3600)}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}"


def ev(layer, a, b, style, text):
    return f"Dialogue: {layer},{ts(a)},{ts(b)},{style},,0,0,0,,{text}"


def band(a, b, y0, y1, alpha="70", fade=(400, 500)):  # translucent dark band across the frame
    return ev(0, a, b, "Band", rf"{{\fad({fade[0]},{fade[1]})\pos(0,0)\1c&H000000&\1a&H{alpha}&\bord0\shad0\p1}}m 0 {y0} l 1920 {y0} 1920 {y1} 0 {y1}{{\p0}}")


def sentences(text, words, hard=82):
    """Split a scene's spoken words into caption chunks (sentence or <= 2 lines of ~44 chars)."""
    marks, out, cur = punct_marks(text, words), [], []
    for w, m in zip(words, marks):
        cur.append(w)
        n = len(" ".join(x["w"] for x in cur))
        if (m and n > 22) or n > hard:
            out.append(cur); cur = []
    if cur:
        if out and len(" ".join(x["w"] for x in cur)) < 18 and len(" ".join(x["w"] for x in out[-1] + cur)) < hard + 14: out[-1] += cur
        else: out.append(cur)
    return out


def caption_text(text, chunk, cursor, wrap=44):
    """Use the script's own spelling/punctuation for the words of a chunk (TTS boundaries drop punctuation)."""
    toks = text.split()
    k0 = cursor
    for _ in chunk: cursor = min(cursor + 1, len(toks))
    s = " ".join(toks[k0:cursor]).strip()
    if len(s) > wrap:  # balance into two lines
        mid = len(s) // 2; cut = min((i for i, ch in enumerate(s) if ch == " "), key=lambda i: abs(i - mid))
        s = s[:cut] + r"\N" + s[cut + 1:]
    return s, cursor


TL_X0, TL_X1, TL_Y = 206, 1862, 30
def circle(r):  # ASS drawing of a circle inside the box (0,0)-(2r,2r)
    k = r * 0.552; c = lambda v: f"{v:.1f}"
    return (f"m {c(r)} 0 b {c(r + k)} 0 {c(2 * r)} {c(r - k)} {c(2 * r)} {c(r)} b {c(2 * r)} {c(r + k)} {c(r + k)} {c(2 * r)} {c(r)} {c(2 * r)} "
            f"b {c(r - k)} {c(2 * r)} 0 {c(r + k)} 0 {c(r)} b 0 {c(r - k)} {c(r - k)} 0 {c(r)} 0")


def life_timeline(script, S):
    """Top strip: a dated track of the Prophet's life with chapter ticks, a gold progress fill and a moving dot."""
    cfg = script.get("timeline")
    if not cfg: return []
    y0, y1, end_i = cfg["from"], cfg["to"], cfg.get("end_scene", len(S))
    X = lambda yr: TL_X0 + (yr - y0) / (y1 - y0) * (TL_X1 - TL_X0)
    anc = [(S[i]["start"], sd["ty"]) for i, sd in enumerate(script["scenes"]) if "ty" in sd and i < end_i]
    if not anc: return []
    a, b = anc[0][0] + 0.6, S[end_i - 1]["end"] if end_i <= len(S) else S[-1]["end"]
    anc.append((b, anc[-1][1]))
    ev_ = []
    ev_.append(band(a, b, 0, 66, "86", (800, 800)))
    ev_.append(ev(5, a, b, "Band", rf"{{\fad(800,800)\pos(0,0)\1c&HFFFFFF&\1a&HA0&\bord0\shad0\p1}}m {TL_X0} {TL_Y - 2} l {TL_X1} {TL_Y - 2} {TL_X1} {TL_Y + 2} {TL_X0} {TL_Y + 2}{{\p0}}"))
    ticks = sorted({sd["ty"] for sd in script["scenes"] if "ty" in sd and sd.get("chapter")} | {m[0] for m in cfg.get("marks", [])})
    for yr in ticks:
        x = X(yr); major = any(m[0] == yr for m in cfg.get("marks", []))
        h = 9 if major else 6
        ev_.append(ev(6, a, b, "Band", rf"{{\fad(800,800)\pos(0,0)\1c&HFFFFFF&\1a&H{'30' if major else '80'}&\bord0\shad0\p1}}m {x - 1:.1f} {TL_Y - h} l {x + 1:.1f} {TL_Y - h} {x + 1:.1f} {TL_Y + h} {x - 1:.1f} {TL_Y + h}{{\p0}}"))
    for yr, label in cfg.get("marks", []):
        x = min(max(X(yr), TL_X0 + 40), TL_X1 - 30)
        ev_.append(ev(6, a, b, "TlMark", rf"{{\fad(800,800)\pos({x:.0f},{TL_Y + 12})}}{label}"))
    # progress fill + dot: at each anchor the dot glides (TR s) to that year, then holds -> matches the chapter badge
    TR, segs, prev = 3.0, [], anc[0][1]
    for k in range(len(anc) - 1):
        ta, yk = anc[k]; tb = anc[k + 1][0]; ta = max(ta, a)
        if tb <= ta: prev = yk; continue
        tm = min(ta + TR, tb) if yk != prev else ta
        if tm > ta: segs.append((ta, tm, prev, yk))
        if tb > tm: segs.append((tm, tb, yk, yk))
        prev = yk
    for j, (t0, t1, ya, yb) in enumerate(segs):
        fad = r"\fad(800,0)" if j == 0 else r"\fad(0,800)" if j == len(segs) - 1 else ""
        d = int((t1 - t0) * 1000); wa, wb = max(X(ya) - TL_X0, 0.01), max(X(yb) - TL_X0, 0.01)
        grow = rf"\t(0,{d},\fscx{wb * 100:.0f})" if yb != ya else ""
        ev_.append(ev(7, t0, t1, "Band", rf"{{{fad}\an7\pos({TL_X0},{TL_Y - 2})\1c&H62D2F2&\1a&H00&\bord0\shad0\fscx{wa * 100:.0f}{grow}\p1}}m 0 0 l 1 0 1 4 0 4{{\p0}}"))
        for lay, r, look in ((8, 22, r"\1a&HA0&\bord0\blur8"), (9, 9, r"\1a&H00&\3c&HFFFFFF&\bord2.5")):
            at = rf"\move({X(ya) - r:.1f},{TL_Y - r},{X(yb) - r:.1f},{TL_Y - r},0,{d})" if yb != ya else rf"\pos({X(ya) - r:.1f},{TL_Y - r})"
            ev_.append(ev(lay, t0, t1, "Band", rf"{{{fad}\an7{at}\1c&H62D2F2&{look}\shad0\p1}}{circle(r)}{{\p0}}"))
    # current year at the left end (the latest anchor), per scene
    for i in range(len(S)):
        if S[i]["end"] <= a or S[i]["start"] >= b: continue
        t0 = max(S[i]["start"], a); yr = [y for t, y in anc if t <= t0 + 0.01][-1]
        f = rf"\fad({800 if t0 == a else 0},{800 if S[i]['end'] >= b else 0})"
        ev_.append(ev(9, t0, min(S[i]["end"], b), "TlYear", rf"{{{f}\an4\pos(44,{TL_Y + 1})}}{yr}{{\fs20}} CE"))
    return ev_


def subs(script, work):
    if script.get("short"): return subs_short(script, work)
    tl = json.load(open(f"{work}/timeline.json")); S = tl["scenes"]; T = tl["duration"]
    L = [HDR]
    # opening note + title card
    L.append(ev(3, 0.7, OPEN_LEAD - 0.4, "Note", r"{\fad(600,600)}In keeping with Islamic tradition, the Prophet " + PBUH +
               r",\Nhis family and his companions are not depicted in this video."))
    chap_no, chap_name, chap_year = 0, None, None
    for i, (sd, sc) in enumerate(zip(script["scenes"], S)):
        if sd.get("title"):
            a, b = sc["voice_end"] + 0.2, sc["end"] + 0.1
            L.append(band(a, b, 330, 750, "50", (500, 400)))
            L.append(ev(3, a, b, "Title", rf"{{\fad(700,400)\pos(960,500)}}MUHAMMAD {{\fnAmiri\fs150}}ﷺ"))
            L.append(ev(3, a + 0.3, b, "Sub2", r"{\fad(700,400)\pos(960,640)}THE LIFE OF THE FINAL MESSENGER"))
        if sd.get("chapter"):
            chap_no += 1; chap_name, chap_year = sd["chapter"], sd.get("year")
            a, b = sc["start"] + 0.35, sc["voice"] + 0.9
            L.append(band(a, b, 380, 700, "64"))
            L.append(ev(3, a, b, "ChapNo", rf"{{\fad(500,450)\pos(960,440)}}CHAPTER {chap_no}"))
            L.append(ev(3, a + 0.15, b, "ChapTitle", rf"{{\fad(600,450)\pos(960,535)}}{chap_name}"))
            if chap_year: L.append(ev(3, a + 0.3, b, "ChapYear", rf"{{\fad(600,450)\pos(960,630)}}{chap_year}"))
        elif sd.get("year"): chap_year = sd["year"]
        if chap_name and not sd.get("outro"):  # top-left badge after the card
            a = sc["voice"] + 1.0 if sd.get("chapter") else sc["start"]
            badge = chap_name.upper() + (f"  ·  {chap_year}" if chap_year else "")
            e = sc["voice"] + 0.3 if sd.get("verse") else sc["end"]  # the verse panel takes the top-left space
            if e > a: L.append(ev(1, a, e, "Badge", (r"{\fad(400,0)}" if sd.get("chapter") else "") + badge))
        if sd.get("verse"):
            a, b = sc["voice"] + 0.3, sc["end"] - 0.25
            L.append(band(a, b, 84, 344, "78", (600, 500)))
            L.append(ev(2, a, b, "Ar", r"{\fad(700,500)}" + sd["verse"]["ar"]))
            L.append(ev(2, a + 0.4, b, "ArEn", r"{\fad(700,500)}" + sd["verse"]["en"]))
        cursor = 0
        chunks = sentences(sd["text"], sc["words"])
        for k, ch in enumerate(chunks):
            txt, cursor = caption_text(sd["text"], ch, cursor)
            a = ch[0]["s"]; b = (chunks[k + 1][0]["s"] - 0.05) if k + 1 < len(chunks) else min(ch[-1]["e"] + 0.6, sc["end"])
            L.append(ev(4, a, b, "Sub", txt))
    L += life_timeline(script, S)
    open(f"{work}/subs.ass", "w").write("\n".join(L) + "\n")
    # plain SRT (for YouTube CC upload) + chapter list
    srt, n = [], 0
    for sd, sc in zip(script["scenes"], S):
        cursor = 0; chunks = sentences(sd["text"], sc["words"])
        for k, ch in enumerate(chunks):
            txt, cursor = caption_text(sd["text"], ch, cursor); n += 1
            a = ch[0]["s"]; b = (chunks[k + 1][0]["s"] - 0.05) if k + 1 < len(chunks) else ch[-1]["e"] + 0.6
            f = lambda s: f"{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int((s % 1) * 1000):03d}"
            srt.append(f"{n}\n{f(a)} --> {f(b)}\n{txt.replace(chr(92) + 'N', chr(10))}\n")
    open(f"{work}/captions.srt", "w").write("\n".join(srt))
    chapters = ["0:00 Introduction"] + [f"{int(sc['start'] // 60)}:{int(sc['start'] % 60):02d} {sd['chapter']}" for sd, sc in zip(script["scenes"], S) if sd.get("chapter")]
    open(f"{work}/chapters.txt", "w").write("\n".join(chapters) + "\n")
    print(f"subs: {len(L) - 1} events, {n} captions, {len(chapters)} chapters")


# ---------------- vertical Short overlays (1080x1920) ----------------
# YouTube's Shorts UI covers ~the bottom 420 px and a right column of buttons: keep text in y 180..1480, x 70..930.
HDR_SHORT = (HDR.replace("PlayResX: 1920", "PlayResX: 1080").replace("PlayResY: 1080", "PlayResY: 1920")
             .split("Style: Sub,")[0] + """Style: Sub,Inter ExtraBold,62,&H00FFFFFF,&H00FFFFFF,&H00101010,&H96000000,0,0,0,0,100,100,0.5,0,1,4.5,2,2,80,140,640,1
Style: Hook,Inter ExtraBold,86,&H00F2F7FF,&H00FFFFFF,&H00101010,&H64000000,0,0,0,0,100,100,1,0,1,3,4,5,70,70,0,1
Style: Kicker,Inter SemiBold,34,&H0062D2F2,&H00FFFFFF,&H00101010,&H00000000,0,0,0,0,100,100,6,0,1,2,1,5,70,70,0,1
Style: Note,Inter,30,&H00EEEEEE,&H00FFFFFF,&H00101010,&H00000000,0,-1,0,0,100,100,0.3,0,1,2,1,5,90,90,0,1
Style: Ar,Amiri,118,&H00B8E6FF,&H00FFFFFF,&H00101010,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,70,70,330,1
Style: ArEn,Inter SemiBold,40,&H00F4F4F4,&H00FFFFFF,&H00101010,&H00000000,0,-1,0,0,100,100,0.3,0,1,2.5,1.5,8,80,80,0,1
Style: Band,Inter,10,&H00000000,&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Cta,Inter ExtraBold,54,&H00F2F7FF,&H00FFFFFF,&H00101010,&H64000000,0,0,0,0,100,100,1,0,1,3,3,5,70,70,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""")


def vband(a, b, y0, y1, alpha="70", fade=(400, 500)):
    return ev(0, a, b, "Band", rf"{{\fad({fade[0]},{fade[1]})\pos(0,0)\1c&H000000&\1a&H{alpha}&\bord0\shad0\blur6\p1}}m 0 {y0} l 1080 {y0} 1080 {y1} 0 {y1}{{\p0}}")


def subs_short(script, work):
    """Hook title (0-3.4 s) + depiction note, word-paced big captions, verse panel at the top, end card."""
    tl = json.load(open(f"{work}/timeline.json")); S = tl["scenes"]; T = tl["duration"]; sh_ = script["short"]
    L, caps = [HDR_SHORT], []
    L.append(vband(0, 3.6, 250, 620, "60", (0, 500)))
    L.append(ev(3, 0, 3.6, "Kicker", rf"{{\fad(0,500)\pos(540,320)}}{sh_['kicker']}"))
    L.append(ev(3, 0, 3.6, "Hook", rf"{{\fad(0,500)\pos(540,440)\t(0,3600,\fscx104\fscy104)}}{sh_['hook']}"))
    L.append(ev(3, 0.3, 3.6, "Note", rf"{{\fad(300,500)\pos(540,570)}}The Prophet " + PBUH.replace("fs78", "fs40") + " and his companions are not depicted."))
    for sd, sc in zip(script["scenes"], S):
        if sd.get("verse"):
            a, b = max(sc["voice"] + 0.3, 3.7), sc["end"] - 0.2
            L.append(vband(a, b, 250, 700, "72", (600, 400)))
            L.append(ev(2, a, b, "Ar", r"{\fad(700,400)}" + sd["verse"]["ar"]))
            L.append(ev(2, a + 0.4, b, "ArEn", r"{\fad(700,400)\pos(540,520)\q0}" + sd["verse"]["en"]))
        cursor = 0; chunks = sentences(sd["text"], sc["words"], hard=46)
        for k, ch in enumerate(chunks):
            txt, cursor = caption_text(sd["text"], ch, cursor, wrap=22)
            a = ch[0]["s"]; b = (chunks[k + 1][0]["s"] - 0.05) if k + 1 < len(chunks) else min(ch[-1]["e"] + 0.5, sc["end"])
            L.append(ev(4, a, b, "Sub", r"{\fad(80,0)}" + txt))
            caps.append((a, b, txt.replace("\\N", " ")))
    a = S[-1]["voice_end"] + 0.3
    L.append(vband(a, T, 760, 1120, "55", (400, 0)))
    L.append(ev(3, a, T, "Kicker", r"{\fad(400,0)\pos(540,850)}THE FULL STORY"))
    L.append(ev(3, a + 0.15, T, "Cta", r"{\fad(400,0)\pos(540,960)}" + sh_.get("cta", "Watch the full Seerah\\Non our channel")))
    open(f"{work}/subs.ass", "w").write("\n".join(L) + "\n")
    f = lambda t: f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d},{int((t % 1) * 1000):03d}"
    srt = [f"{n}\n{f(a)} --> {f(b)}\n{txt}\n" for n, (a, b, txt) in enumerate(caps, 1)]
    open(f"{work}/captions.srt", "w").write("\n".join(srt))
    print(f"subs: {len(L) - 1} events, {len(caps)} captions (short)")


# ---------------- render (parallel chunks) ----------------
def render(script_path, script, work):
    tl = json.load(open(f"{work}/timeline.json")); fps = script["format"]["fps"]
    total = int(-(-tl["duration"] * fps // 1)); step = -(-total // JOBS)
    os.makedirs(f"{work}/chunks", exist_ok=True)
    procs, outs = [], []
    for k in range(JOBS):
        f0, f1 = k * step, min(total, (k + 1) * step); out = f"{work}/chunks/c{k:02d}.mp4"; outs.append(out)
        if os.path.exists(out + ".done"): continue
        log = open(f"{work}/chunks/c{k:02d}.log", "w")
        procs.append((subprocess.Popen(["node", "render/render.cjs", script_path, f"{work}/timeline.json", out, "--range", f"{f0},{f1}"], stdout=log, stderr=subprocess.STDOUT), out))
    for p, out in procs:
        if p.wait(): sys.exit(f"render chunk failed: {out} (see .log)")
        open(out + ".done", "w").close()
    open(f"{work}/chunks/list.txt", "w").write("".join(f"file '{os.path.abspath(o)}'\n" for o in outs))
    sh("ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{work}/chunks/list.txt", "-c", "copy", f"{work}/video.mp4")


def preview(script_path, script, work, frac=0.55):
    tl = json.load(open(f"{work}/timeline.json")); S = tl["scenes"]
    os.makedirs(f"{work}/preview", exist_ok=True)
    only = [int(x) for x in os.environ["SCENES"].split(",")] if os.environ.get("SCENES") else range(len(S))  # SCENES=9,12 -> subset
    idx = list(only); times = ",".join(f"{S[i]['voice'] + (S[i]['end'] - S[i]['voice']) * frac:.2f}" for i in idx)
    sh("node", "render/render.cjs", script_path, f"{work}/timeline.json", f"{work}/preview/p", "--preview", times)
    files = [f"{work}/preview/p_{float(t):g}.jpg" for t in times.split(",")]
    tag = "sel_" if os.environ.get("SCENES") else "sheet_"
    tw, th = (640, 360) if script["format"]["w"] > script["format"]["h"] else (360, 640)
    for b in range(0, len(files), 12):  # 4x3 contact sheets with scene numbers
        grp = files[b:b + 12]; ins = []
        for j, f in enumerate(grp): ins += ["-i", f]
        flt = "".join(f"[{j}]scale={tw}:{th},drawtext=text='{idx[b + j]}':x=12:y=10:fontsize=34:fontcolor=white:box=1:boxcolor=black@0.6[v{j}];" for j in range(len(grp)))
        lay = "|".join(f"{(j % 4) * tw}_{(j // 4) * th}" for j in range(len(grp)))
        if len(grp) > 1: flt += "".join(f"[v{j}]" for j in range(len(grp))) + f"xstack=inputs={len(grp)}:layout={lay}:fill=black"
        else: flt = flt[:-len("[v0];")]
        sh("ffmpeg", "-y", "-loglevel", "error", *ins, "-filter_complex", flt, f"{work}/preview/{tag}{b // 12:02d}.jpg")


# ---------------- music + mix ----------------
def mix(work):
    hum = os.path.join(ROOT, "assets/audio/ambient_hum.wav")
    if not os.path.exists(hum):
        sh("python3", os.path.join(ROOT, "pipeline/ambient_music.py"), hum)
    T = json.load(open(f"{work}/timeline.json"))["duration"]
    flt = (f"[1:a]atrim=0:{T:.2f},volume={MUSIC_VOL},afade=t=in:d=4,afade=t=out:st={T - 7:.2f}:d=7[m];"
           f"[0:a]aformat=channel_layouts=stereo,asplit[v][sc];"
           f"[m][sc]sidechaincompress=threshold=0.02:ratio=3:attack=250:release=1500[md];"
           f"[v][md]amix=inputs=2:normalize=0[out]")
    pre = f"{work}/premix.wav"
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", f"{work}/voice.wav", "-stream_loop", "-1", "-i", hum,
       "-filter_complex", flt, "-map", "[out]", "-ar", "48000", "-t", f"{T:.2f}", pre)
    # linear gain to -14 LUFS (dynamic loudnorm would lift the music-only gaps above the speech), then a peak limiter
    lufs = integrated_lufs(pre)
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", pre, "-af", f"volume={-14 - lufs:.2f}dB,alimiter=limit=0.84:level=false",
       "-ar", "48000", f"{work}/mix.wav")
    os.remove(pre)


def integrated_lufs(path):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128=framelog=quiet", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])


def compose(script, work):
    out = f"out/{script['id']}.mp4"
    vf = f"ass={work}/subs.ass:fontsdir={os.path.join(ROOT, 'assets/fonts')}"
    sh("ffmpeg", "-y", "-loglevel", "error", "-stats", "-i", f"{work}/video.mp4", "-i", f"{work}/mix.wav", "-vf", vf,
       "-c:v", "libx264", "-preset", "medium", "-crf", os.environ.get("LONG_CRF", "21"), "-pix_fmt", "yuv420p", "-g", "48",
       "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out)
    tl = json.load(open(f"{work}/timeline.json"))
    chapters = "" if script.get("short") else "\n\nChapters:\n" + open(f"{work}/chapters.txt").read()
    meta = {"title": script["title"], "description": script["description"] + chapters, "tags": script["tags"]}
    json.dump(meta, open(f"out/{script['id']}.meta.json", "w"), indent=1, ensure_ascii=False)
    shutil.copy(f"{work}/captions.srt", f"out/{script['id']}.en.srt")
    print("DONE", out, f"{tl['duration'] / 60:.1f} min")


def qc(script):
    path = f"out/{script['id']}.mp4"
    info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", path]))
    v = [s for s in info["streams"] if s["codec_type"] == "video"]; a = [s for s in info["streams"] if s["codec_type"] == "audio"]
    errs = []
    if not v or (v[0]["width"], v[0]["height"]) != (script["format"]["w"], script["format"]["h"]): errs.append("bad resolution")
    if not a: errs.append("no audio")
    bd = subprocess.run(["ffmpeg", "-i", path, "-vf", "blackdetect=d=2.5:pix_th=0.05", "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    if script.get("short") and float(info["format"]["duration"]) > 60: errs.append("Short longer than 60 s")
    if "black_start" in bd: errs.append("black segment > 2.5s: " + re.findall(r"black_start:\S+", bd)[0])
    if errs: sys.exit("QC FAILED: " + ", ".join(errs))
    print(f"qc: ok ({float(info['format']['duration']):.1f} s, {os.path.getsize(path) / 1e6:.0f} MB)")


def main():
    script_path, step = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "all"
    script = json.load(open(script_path)); validate(script)
    work = f"out/{script['id']}"; os.makedirs(work, exist_ok=True)
    if step in ("tts", "all"): tts(script, work)
    if step in ("subs", "all"): subs(script, work)
    if step == "preview": preview(script_path, script, work, float(sys.argv[3]) if len(sys.argv) > 3 else 0.55)
    if step in ("render", "all"): render(script_path, script, work)
    if step in ("mix", "all"): mix(work)
    if step in ("compose", "all"): compose(script, work)
    if step in ("qc", "all"): qc(script)


if __name__ == "__main__":
    main()
