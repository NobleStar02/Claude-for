"""Build a HyperFrames composition (index.html) that dresses the Three.js render:
kinetic captions, chapter card, badge, cold-open grade, punch-in on impact.
Usage: python pipeline/hf_compose.py <script.json> <work_dir> <hf_project_dir>
"""
import html, json, os, re, shutil, sys

sys.path.insert(0, os.path.dirname(__file__))
from subs import chunks, punct_marks

W, H = 1080, 1920


def main(script_path, work, proj):
    d, tl = json.load(open(script_path)), json.load(open(f"{work}/timeline.json"))
    dur = round(tl["duration"], 2)
    os.makedirs(f"{proj}/assets", exist_ok=True)
    for f in ("video.mp4", "voice.wav"):
        shutil.copy(f"{work}/{f}", f"{proj}/assets/{f}")

    groups, el, js = [], [], []
    for sd, sc in zip(d["scenes"], tl["scenes"]):
        marks = punct_marks(sd["text"], sc["words"])
        first = True
        for w, m in zip(sc["words"], marks):   # proper nouns / numbers get the key colour (not sentence starts)
            w["key"] = bool(re.search(r"\d", w["w"])) or (w["w"][:1].isupper() and not first)
            first = m and w["w"] not in ("ibn",)
        for g in chunks(sc["words"], marks):
            groups.append(g)
    # merge short neighbours so each line stays on screen long enough to read
    merged = []
    for g in groups:
        if merged and len(merged[-1]) + len(g) <= 5 and len(' '.join(x['w'] for x in merged[-1] + g)) <= 24 and g[0]['s'] - merged[-1][-1]['e'] < 0.15:
            merged[-1] = merged[-1] + g
        else:
            merged.append(g)
    groups = merged
    for gi, g in enumerate(groups):
        start = max(0.1, g[0]["s"] - 0.05)
        nxt = groups[gi + 1][0]["s"] - 0.02 if gi + 1 < len(groups) else dur - 0.05
        end = min(nxt, g[-1]["e"] + 0.45)
        words = []
        for wi, w in enumerate(g):
            t = html.escape(w["w"].upper())
            key = w["key"]
            words.append(f'<span class="w{" key" if key else ""}" id="g{gi}w{wi}">{t}</span>')
            js.append(f'tl.to("#g{gi}w{wi}", {{scale: 1.1, color: "#ffd400", duration: 0.08, ease: "power2.out"}}, {w["s"]:.3f});')
            js.append(f'tl.to("#g{gi}w{wi}", {{scale: 1, color: {"\"#ffd400\"" if key else "\"#ffffff\""}, duration: 0.12, ease: "power1.inOut"}}, {max(w["e"], w["s"] + 0.1):.3f});')
        el.append(f'<div class="cap" id="g{gi}">{" ".join(words)}</div>')
        js.append(f'tl.fromTo("#g{gi}", {{opacity: 0, scale: 0.72, y: 26}}, {{opacity: 1, scale: 1, y: 0, duration: 0.16, ease: "back.out(2.2)"}}, {start:.3f});')
        js.append(f'tl.to("#g{gi}", {{opacity: 0, duration: 0.1, ease: "power2.in"}}, {end - 0.1:.3f});')
        js.append(f'tl.set("#g{gi}", {{opacity: 0, visibility: "hidden"}}, {end:.3f});')

    # cold open grade + chapter card + impact punch-in
    fx = []
    for i, (sd, sc) in enumerate(zip(d["scenes"], tl["scenes"])):
        if sd.get("flash") is not None:
            fx.append(f'tl.set("#mono", {{opacity: 0.85}}, 0); tl.to("#mono", {{opacity: 0, duration: 0.35}}, {sc["end"] - 0.2:.3f});')
            fx.append(f'tl.fromTo("#flash", {{opacity: 0}}, {{opacity: 0.9, duration: 0.08}}, {sc["end"] - 0.1:.3f}); tl.to("#flash", {{opacity: 0, duration: 0.4}}, {sc["end"]:.3f});')
            imp = tl["scenes"][sd["flash"]]["start"]
        if sd.get("caption"):
            t0 = sc["start"]
            fx.append(f'tl.fromTo("#chap", {{opacity: 0, scale: 1.35, filter: "blur(14px)"}}, {{opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.45, ease: "expo.out"}}, {t0 + 0.05:.3f});')
            fx.append(f'tl.fromTo("#chapline", {{scaleX: 0}}, {{scaleX: 1, duration: 0.5, ease: "expo.out"}}, {t0 + 0.15:.3f});')
            fx.append(f'tl.to(["#chap", "#chapline"], {{opacity: 0, y: -30, duration: 0.3, ease: "power2.in"}}, {t0 + 1.9:.3f});')
            chap = html.escape(sd["caption"].upper())
    for i, sd in enumerate(d["scenes"]):
        if i > 0 and any(s.get("flash") == i for s in d["scenes"]):
            t = tl["scenes"][i]["start"] + 1.2
            fx.append(f'tl.to("#cam", {{scale: 1.07, duration: 0.25, ease: "power3.out"}}, {t:.3f}); tl.to("#cam", {{scale: 1, duration: 1.2, ease: "power2.inOut"}}, {t + 0.6:.3f});')

    badge = html.escape(d.get("badge", ""))
    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width={W}, height={H}" />
<script src="assets/gsap.min.js"></script>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  html, body {{ width: {W}px; height: {H}px; overflow: hidden; background: #000; }}
  #root {{ position: relative; width: 100%; height: 100%; font-family: Inter, sans-serif; }}
  #cam {{ position: absolute; inset: 0; transform-origin: 50% 45%; }}
  #bg {{ position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }}
  #mono {{ position: absolute; inset: 0; background: #888; mix-blend-mode: saturation; opacity: 0; }}
  #vig {{ position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(20,8,0,.55) 100%); }}
  #flash {{ position: absolute; inset: 0; background: #fff; opacity: 0; }}
  #badge {{ position: absolute; top: 300px; left: 0; right: 0; text-align: center; }}
  #badge span {{ display: inline-block; padding: 14px 28px; border-radius: 40px; background: rgba(15,10,8,.72);
    color: #fff; font-weight: 900; font-size: 34px; letter-spacing: .12em; border: 2px solid rgba(255,212,0,.6); }}
  #chap {{ position: absolute; top: 770px; left: 130px; right: 200px; text-align: center; color: #fff; font-weight: 900; font-size: 76px;
    text-shadow: 0 6px 30px rgba(0,0,0,.6); opacity: 0; }}
  #chapline {{ position: absolute; top: 880px; left: 270px; width: 480px; height: 8px; background: #ffd400; transform-origin: 50% 50%; transform: scaleX(0); }}
  .cap {{ position: absolute; left: 130px; right: 200px; bottom: 700px; text-align: center; opacity: 0; color: #fff;
    font-weight: 900; font-size: 92px; line-height: 1.05; overflow: visible;
    -webkit-text-stroke: 14px #0d0d0d; paint-order: stroke fill; text-shadow: 0 8px 0 rgba(0,0,0,.35); }}
  .w {{ display: inline-block; transform-origin: 50% 70%; margin: 0 0.24em; }}
  .w.key {{ color: #ffd400; }}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="{W}" data-height="{H}">
  <div id="cam"><video id="bg" class="clip" src="assets/video.mp4" muted playsinline data-start="0" data-duration="{dur}" data-track-index="0"></video></div>
  <audio id="voice" class="clip" src="assets/voice.wav" data-start="0" data-duration="{dur}" data-volume="1" data-track-index="1"></audio>
  <div id="mono"></div><div id="vig"></div><div id="flash"></div>
  <div id="badge"><span>{badge}</span></div>
  <div id="chap">{chap}</div><div id="chapline"></div>
  {chr(10).join("  " + e for e in el)}
</div>
<script>
  const tl = gsap.timeline({{ paused: true }});
  tl.from("#badge span", {{ y: -40, opacity: 0, duration: 0.5, ease: "back.out(1.8)" }}, 0.3);
  document.querySelectorAll(".cap").forEach((c) => {{
    const fit = window.__hyperframes && window.__hyperframes.fitTextFontSize
      ? window.__hyperframes.fitTextFontSize(c.textContent, {{ fontFamily: "Inter", fontWeight: 900, maxWidth: 700 }}) : null;
    c.style.fontSize = Math.min(92, fit ? fit.fontSize : 92) + "px";
  }});
  {chr(10).join("  " + j for j in fx + js)}
  window.__timelines["main"] = tl;
  tl.seek(0);
</script>
</body>
</html>
"""
    open(f"{proj}/index.html", "w").write(page)
    print(f"hf: {len(groups)} caption groups, {dur}s -> {proj}/index.html")


if __name__ == "__main__":
    main(*sys.argv[1:4])
