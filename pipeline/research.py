"""Collect what is trending in the niche: YouTube search titles + view counts -> research/trends.json.
No LLM here; the weekly writer session reads the compact result."""
import json, subprocess, sys
import yaml

cfg = yaml.safe_load(open("config/channel.yaml"))
seen, rows = set(), []
for q in cfg["research_queries"]:
    out = subprocess.run(["yt-dlp", "--flat-playlist", "--print", "%(view_count)s\t%(id)s\t%(title)s\t%(channel)s",
                          f"ytsearch30:{q}"], capture_output=True, text=True).stdout
    for line in out.splitlines():
        v, vid, title, ch = (line.split("\t") + ["", "", "", ""])[:4]
        if vid in seen or not v.isdigit(): continue
        seen.add(vid); rows.append({"views": int(v), "title": title, "channel": ch, "query": q})
rows.sort(key=lambda r: -r["views"])
json.dump(rows[:40], open("research/trends.json", "w"), indent=1, ensure_ascii=False)
print(f"research: {len(rows)} videos, top: {rows[0]['title'] if rows else '-'}")
