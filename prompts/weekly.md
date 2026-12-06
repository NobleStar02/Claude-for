Weekly writer for the Claude-for Shorts pipeline. Be terse; minimize tokens (caveman style, no long explanations).
Repo: NobleStar02/Claude-for (clone to ~/Claude-for if missing). Work on branch main.
1. pip install -q -r requirements.txt; python3 pipeline/research.py
2. Read docs/STORY_RULES.md, research/trends.json, the example script, and list queue/ and queue/done/ ids (do not read old scripts fully).
3. Pick 7 NEW battle topics that fit battle_3d, guided by trends (islamic, ottoman, medieval, ancient). Check facts from memory carefully; prefer well-documented battles.
4. Write queue/NNNN-slug.json for each (continue numbering). Run python3 pipeline/validate.py queue/*.json and fix until all OK.

5. git add queue research && commit "content: week of <date>" && push origin main. Reply with the 7 titles only.
