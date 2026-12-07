"""Outlier research via YouTube Data API v3 -> research/outliers.json. No LLM.

Finds history Shorts from the last DAYS days whose views are >= MIN_RATIO x their channel's
median, collects viewer requests from their comments, and reads our own channel's stats.
Key: env YT_API_KEY. Quota per run ~ len(queries)*100 + ~2 per channel (< 1500 of 10k/day).
Usage: python3 pipeline/research_outliers.py [--days 30] [--min-ratio 5] [--query Q ...] [--out F]
"""
import argparse, json, os, re, ssl, statistics, sys, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

API = "https://www.googleapis.com/youtube/v3/"
REQUEST_RE = re.compile(r"\b(part ?2|next|do (one|a video) (on|about)|cover|make one|what about|you should)\b", re.I)


def _ctx():
    ca = os.environ.get("SSL_CERT_FILE") or ("/root/.ccr/ca-bundle.crt" if os.path.exists("/root/.ccr/ca-bundle.crt") else None)
    return ssl.create_default_context(cafile=ca) if ca else None


def api(endpoint, **params):
    key = os.environ.get("YT_API_KEY")
    if key:
        params["key"] = key
    url = API + endpoint + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(url, context=_ctx(), timeout=30) as r:
        return json.load(r)


def chunks(xs, n=50):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def iso_seconds(d):
    m = re.fullmatch(r"P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d or "")
    return 0 if not m else sum(int(x or 0) * k for x, k in zip(m.groups(), (3600, 60, 1)))


def video_stats(ids):
    out = {}
    for c in chunks(ids):
        for it in api("videos", part="snippet,statistics,contentDetails", id=",".join(c), maxResults=50).get("items", []):
            st = it.get("statistics", {})
            out[it["id"]] = {
                "id": it["id"], "title": it["snippet"]["title"], "channel_id": it["snippet"]["channelId"],
                "channel": it["snippet"]["channelTitle"], "published": it["snippet"]["publishedAt"][:10],
                "seconds": iso_seconds(it["contentDetails"].get("duration")),
                "views": int(st.get("viewCount", 0)), "likes": int(st.get("likeCount", 0)),
                "comments": int(st.get("commentCount", 0)),
            }
    return out


def channel_info(ids):
    out = {}
    for c in chunks(ids):
        for it in api("channels", part="statistics,contentDetails", id=",".join(c), maxResults=50).get("items", []):
            out[it["id"]] = {"subs": int(it["statistics"].get("subscriberCount", 0)),
                             "uploads": it["contentDetails"]["relatedPlaylists"]["uploads"]}
    return out


def recent_uploads(playlist, n=20):
    try:
        items = api("playlistItems", part="contentDetails", playlistId=playlist, maxResults=n).get("items", [])
    except Exception:
        return []
    return [i["contentDetails"]["videoId"] for i in items]


def score(views, channel_views):
    """views / channel median (median floored at 1)."""
    med = statistics.median(channel_views) if channel_views else 0
    return round(views / max(med, 1), 1), int(med)


def requests_in(comments):
    return [c for c in comments if REQUEST_RE.search(c)]


def top_comments(vid, n=50):
    try:
        items = api("commentThreads", part="snippet", videoId=vid, maxResults=n, order="relevance",
                    textFormat="plainText").get("items", [])
    except Exception:
        return []
    return [i["snippet"]["topLevelComment"]["snippet"]["textDisplay"][:200] for i in items]


def own_channel(handle):
    items = api("channels", part="statistics,contentDetails", forHandle=handle).get("items", [])
    if not items:
        return {}
    ids = recent_uploads(items[0]["contentDetails"]["relatedPlaylists"]["uploads"], 20)
    vids = sorted(video_stats(ids).values(), key=lambda v: v["published"], reverse=True)
    return {"subs": int(items[0]["statistics"].get("subscriberCount", 0)),
            "videos": [{k: v[k] for k in ("title", "published", "views", "likes", "comments")} for v in vids]}


def main():
    import yaml
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--min-ratio", type=float, default=5)
    ap.add_argument("--out", default="research/outliers.json")
    ap.add_argument("--query", action="append", help="override config research_queries (repeatable)")
    a = ap.parse_args()
    cfg = yaml.safe_load(open("config/channel.yaml"))
    after = (datetime.now(timezone.utc) - timedelta(days=a.days)).strftime("%Y-%m-%dT%H:%M:%SZ")

    found = {}
    for q in a.query or cfg["research_queries"]:
        res = api("search", part="id", q=q, type="video", videoDuration="short", order="viewCount",
                  publishedAfter=after, relevanceLanguage=cfg.get("language", "en"), maxResults=50)
        for it in res.get("items", []):
            found.setdefault(it["id"]["videoId"], q)
    vids = {k: v for k, v in video_stats(list(found)).items() if v["seconds"] <= 180}
    chans = channel_info(sorted({v["channel_id"] for v in vids.values()}))

    base_cache, rows = {}, []
    for v in vids.values():
        ch = chans.get(v["channel_id"])
        if not ch:
            continue
        if v["channel_id"] not in base_cache:
            ids = [i for i in recent_uploads(ch["uploads"]) if i not in vids]
            base_cache[v["channel_id"]] = [s["views"] for s in video_stats(ids).values()] if ids else []
        ratio, med = score(v["views"], base_cache[v["channel_id"]])
        rows.append({**v, "query": found[v["id"]], "subs": ch["subs"], "channel_median": med, "ratio": ratio})

    rows.sort(key=lambda r: (r["ratio"] >= a.min_ratio, r["subs"] < 50000, r["ratio"]), reverse=True)
    outliers = [r for r in rows if r["ratio"] >= a.min_ratio][:25]
    for r in outliers[:8]:
        r["requests"] = requests_in(top_comments(r["id"]))[:8]

    data = {"generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "days": a.days,
            "min_ratio": a.min_ratio, "scanned": len(rows), "outliers": outliers,
            "top_by_views": sorted(rows, key=lambda r: -r["views"])[:10],
            "own": own_channel(cfg["channel"].lstrip("@"))}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(data, open(a.out, "w"), indent=1, ensure_ascii=False)
    print(f"outliers: scanned {len(rows)}, {len(outliers)} >= {a.min_ratio}x"
          + (f", top: {outliers[0]['ratio']}x {outliers[0]['title']}" if outliers else ""))


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        sys.exit(f"YouTube API error {e.code}: {e.read()[:300].decode(errors='replace')}")
