import sys; sys.path.insert(0, "pipeline")
from research_outliers import score, iso_seconds, requests_in

def test_score_uses_channel_median():
    assert score(5000, [100, 1000, 1000]) == (5.0, 1000)
    assert score(10, []) == (10.0, 0)

def test_iso_seconds():
    assert iso_seconds("PT58S") == 58 and iso_seconds("PT1M5S") == 65 and iso_seconds("PT1H") == 3600

def test_requests_in():
    assert requests_in(["Do a video on Manzikert!", "nice", "part 2 please"]) == ["Do a video on Manzikert!", "part 2 please"]
