#!/usr/bin/env bash
# Put finished videos on the orphan branch `videos` (keeps the newest 10) so they can be downloaded from GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
W=$(mktemp -d)
if git ls-remote --exit-code origin videos >/dev/null 2>&1; then
  git fetch -q --depth 1 origin videos && git worktree add -q "$W" FETCH_HEAD
else
  git worktree add -q --detach "$W" && (cd "$W" && git checkout -q --orphan videos && git rm -rqf .)
fi
cp out/*.mp4 out/*.meta.json "$W"/ 2>/dev/null || true
cd "$W"
ls -t *.mp4 2>/dev/null | tail -n +11 | while read f; do rm -f "$f" "${f%.mp4}.meta.json"; done
{ echo "# Hazır videolar"; echo; for f in $(ls -t *.mp4); do echo "- [$f]($f) — $(python3 -c "import json;print(json.load(open('${f%.mp4}.meta.json'))['title'])")"; done; } > README.md
git add -A
git -c user.name=shorts-bot -c user.email=shorts-bot@users.noreply.github.com commit -q -m "videos: $(date +%F)" --allow-empty
git push -q -f origin HEAD:videos
cd - >/dev/null && git worktree remove --force "$W"
echo "published to branch videos"
