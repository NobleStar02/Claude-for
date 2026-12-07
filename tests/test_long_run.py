import json, sys; sys.path.insert(0, "pipeline")
import long_run as L


def test_spoken_respells_whole_words_only():
    say = {"al-Amin": "al-Ameen", "Amin": "X", "Jibril": "Jibreel"}
    out = L.spoken("Jibril's call; al-Amin, Aminah.", say)
    assert out == "Jibreel's call; al-Ameen, Aminah."
    assert len(out.split()) == len("Jibril's call; al-Amin, Aminah.".split())  # captions stay aligned


def test_caption_text_keeps_script_spelling():
    words = [{"w": w} for w in ["Khadeejah", "said", "yes"]]
    txt, cur = L.caption_text("Khadijah said: 'Yes.'", words, 0)
    assert txt == "Khadijah said: 'Yes.'" and cur == 3


def test_seerah_script_is_valid():
    L.validate(json.load(open("long/seerah.json")))


def test_life_timeline_steps_to_anchor_years():
    script = {"timeline": {"from": 570, "to": 632, "end_scene": 3, "marks": [[570, "570"]]},
              "scenes": [{"text": "a", "ty": 570}, {"text": "b"}, {"text": "c", "ty": 610}, {"text": "d"}]}
    S = [{"start": 0, "end": 10}, {"start": 10, "end": 20}, {"start": 20, "end": 30}, {"start": 30, "end": 40}]
    ev = L.life_timeline(script, S)
    years = [e.rsplit("}", 2)[-2].split("{")[0] for e in ev if ",TlYear," in e]
    assert years == ["570", "570", "610"]          # counter follows the anchors, not an interpolation
    assert any("\\move(" in e and ",0,3000)" in e for e in ev)  # 3 s glide to the new year


def test_seerah_shorts_are_valid_and_vertical():
    import glob
    files = sorted(glob.glob("long/shorts/seerah-short-*.json"))
    assert len(files) == 4
    for f in files:
        s = json.load(open(f)); L.validate(s)
        assert (s["format"]["w"], s["format"]["h"]) == (1080, 1920) and s["short"]["hook"]
        assert not any(k in sc for sc in s["scenes"] for k in ("chapter", "title"))  # no long-form cards in a Short


def test_short_captions_are_narrow():
    words = [{"w": w, "s": 0, "e": 0} for w in "In the year 630 the Prophet returned to Mecca with about ten thousand believers".split()]
    for ch in L.sentences(" ".join(x["w"] for x in words), words, hard=46):
        assert len(" ".join(x["w"] for x in ch)) <= 60
