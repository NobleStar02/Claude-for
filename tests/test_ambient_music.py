import sys, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
from ambient_music import generate, write_wav


def test_short_hum_bed(tmp_path):
    x = generate(6, seed=1)
    p = tmp_path / "hum.wav"
    write_wav(p, x)
    with wave.open(str(p)) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getnframes()) == (48000, 2, 2, 6 * 48000)
    assert not np.isnan(x).any()
    assert np.abs(x).max() < 0.71                       # peak below -3 dBFS
    jump = np.abs(x[-1] - x[0]).max()                   # loop seam
    assert jump < 0.01 and jump <= np.abs(np.diff(x, axis=0)).max()
    assert np.array_equal(x, generate(6, seed=1))       # deterministic
