"""Vertical Shorts (1080x1920, 30-45 s) cut from the Seerah long video: same sets/cameras/actors, re-rendered portrait.
Run: python3 long/build_seerah_shorts.py  -> long/shorts/seerah-short-0N.json
Then: python3 pipeline/long_run.py long/shorts/seerah-short-0N.json all
Text overrides only add context the cut removes (who "he" is); facts match long/seerah.json.
"""
import copy, json, os

SRC = json.load(open("long/seerah.json"))
DROP = ("chapter", "year", "title", "ty", "outro")
TAGS = ["seerah", "prophet muhammad", "islamic history", "islam", "shorts", "3d animation", "history"]
HASH = "#Seerah #ProphetMuhammad #IslamicHistory #Islam #Shorts"

SHORTS = [
    {"id": "seerah-short-01", "kicker": "570 CE · MECCA", "hook": r"THE ARMY\NOF THE ELEPHANT",
     "title": "The Army That Came to Destroy the Kaaba | Year of the Elephant",
     "scenes": [(10, None), (12, None, {"dist": 42, "pitch": 14}), (13, None, {"dist": 70}),
                (14, "That same year, a baby was born in Mecca. His name was Muhammad.")]},
    {"id": "seerah-short-02", "kicker": "610 CE · CAVE OF HIRA", "hook": r"THE NIGHT\NTHE QURAN BEGAN",
     "title": "The Night the Quran Began | Cave of Hira, 610 CE",
     "scenes": [(26, "Nearly forty years old, Muhammad would often withdraw to a small cave called Hira, on a mountain outside Mecca."),
                (28, None), (29, None, {"pitch": 20, "yaw": 70, "orbit": 0.3}, True),  # a higher angle: no rock stack silhouetted on the skyline
                (31, "These were the first words of the Quran. His mission had begun.")]},
    {"id": "seerah-short-03", "kicker": "622 CE · CAVE OF THAWR", "hook": r"A HUNDRED CAMELS\NFOR HIS CAPTURE",
     "title": "Three Nights in the Cave of Thawr | The Hijrah",
     "scenes": [(54, "Quraysh decided to kill the Prophet. Young men from every clan would surround his house and strike together, "
                     "so that no single clan could be blamed. That night, Ali lay down in the Prophet's bed — and the Prophet left the house unseen."),
                (55, None), (56, None, {"target": [26, 1.6, 90], "dist": 20, "pitch": 10, "yaw": 20, "orbit": 0})]},
    {"id": "seerah-short-04", "kicker": "630 CE · MECCA", "hook": r"HE RETURNED.\NNO REVENGE.",
     "title": "'Go, You Are Free' | The Conquest of Mecca",
     "scenes": [(81, "In the year 630, the Prophet returned to Mecca with about ten thousand believers. The city surrendered almost without a fight.", {"target": [12, 2, 400], "dist": 45, "pitch": 12, "yaw": 190}),
                (82, None), (83, None)]},
]


def build(sh):
    scenes = []
    for i, text, *cam in sh["scenes"]:  # (source scene, text override, camera override for the narrower portrait frame)
        sc = {k: v for k, v in copy.deepcopy(SRC["scenes"][i]).items() if k not in DROP}
        if text: sc["text"] = text
        if cam: sc["cam"] = {**sc.get("cam", {}), **cam[0]}
        if len(cam) > 1: sc["cut"] = True  # hard cut (no glide from the previous shot)
        scenes.append(sc)
    desc = (f"{sh['title']} — from our full 3D Seerah: The Life of Prophet Muhammad ﷺ.\n\n"
            "In keeping with Islamic tradition, the Prophet ﷺ, his family and his companions are never depicted.\n"
            "Sources: the Quran; Sahih al-Bukhari and Sahih Muslim; Ibn Ishaq / Ibn Hisham's Sirah; al-Mubarakpuri, The Sealed Nectar.\n"
            "Narration: synthetic voice. Background: instrument-free vocal humming.\n\n" + HASH)
    return {"id": sh["id"], "template": SRC["template"], "setfile": SRC["setfile"], "format": {"w": 1080, "h": 1920, "fps": 24},
            "voice": SRC["voice"], "say": SRC["say"], "short": {"kicker": sh["kicker"], "hook": sh["hook"]},
            "title": sh["title"] + " #Shorts", "description": desc, "tags": TAGS, "scenes": scenes}


if __name__ == "__main__":
    os.makedirs("long/shorts", exist_ok=True)
    for sh in SHORTS:
        json.dump(build(sh), open(f"long/shorts/{sh['id']}.json", "w"), indent=1, ensure_ascii=False)
        print("wrote", sh["id"], len(sh["scenes"]), "scenes")
