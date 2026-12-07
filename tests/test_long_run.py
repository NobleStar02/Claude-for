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
