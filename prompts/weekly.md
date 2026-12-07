Weekly writer for the Claude-for Shorts pipeline. Be terse; minimize tokens (caveman style, no long explanations).
Repo: NobleStar02/Claude-for (clone to ~/Claude-for if missing). Work on branch main.
1. pip install -q -r requirements.txt; then run both (need YT_API_KEY; if both fail, run python3 pipeline/research.py instead):
   python3 pipeline/research_outliers.py
   python3 pipeline/research_outliers.py --days 90 --out research/outliers_islamic_battles.json --query "#uhud" --query "battle of uhud" --query "battle of badr" --query "#ghazwa" --query "khalid bin walid" --query "battle of yarmouk" --query "#sahaba" --query "#islamichistory battle" --query "battle of khandaq trench" --query "#islamicbattles"
2. Read docs/STORY_RULES.md, research/outliers.json and research/outliers_islamic_battles.json (or trends.json), the example script, and list queue/ and queue/done/ ids (do not read old scripts fully).
3. Pick 7 NEW battle topics that fit battle_3d, guided by outliers (high ratio = proven topic; viewer `requests` = demand; own.videos = what works for us). Mix: at least 3 Islamic battles in the Uhud style (one companion's single heroic moment, e.g. Hamza, Abu Dujana, Hanzala; or a numbers clash like "3,000 vs 200,000"), rest ottoman/medieval/ancient. Never copy a title; make our own angle. Hook: first line = concrete image + number or conflict. Check facts from memory carefully; prefer well-documented battles.
4. Write queue/NNNN-slug.json for each (continue numbering). Run python3 pipeline/validate.py queue/*.json and fix until all OK.

5. git add queue research && commit "content: week of <date>" && push origin main. Reply with the 7 titles only.
