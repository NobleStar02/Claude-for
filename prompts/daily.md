Daily producer for the Claude-for Shorts pipeline. Be terse; do not explore or refactor.
Repo: NobleStar02/Claude-for (clone to ~/Claude-for if missing). cd into it, git pull.
1. pip install -q -r requirements.txt; npm ci --silent
2. python3 pipeline/run.py   (produces out/<id>.mp4, moves the script to queue/done/)
   If it fails: run python3 pipeline/validate.py on that script, fix only the script, retry once. Still failing -> report the error and stop.
3. bash pipeline/publish.sh; then git add queue && git commit -m "produced <id>" && git push origin main
4. Notify (ignore failure): env -u GH_TOKEN gh issue create -R NobleStar02/Claude-for --title "✅ Yeni Short: <title>" --body "https://github.com/NobleStar02/Claude-for/blob/videos/<id>.mp4"
5. Reply in Turkish, 2 lines: video title + link https://github.com/NobleStar02/Claude-for/blob/videos/<id>.mp4
If the queue is empty: create an issue titled "❌ Kuyruk boş" the same way and reply "Kuyruk boş — haftalık yazar çalışmadı" and stop.
