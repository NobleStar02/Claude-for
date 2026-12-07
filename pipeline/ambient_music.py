#!/usr/bin/env python3
"""Deterministic a-cappella humming bed (nasheed style) for documentary narration.

RULE (Islamic etiquette): NO musical instruments. Every tonal sound in this file is a
synthesized human voice humming "mmm"/"ooo" without words (glottal pulses shaped by
vocal-tract formants). The only other layer is a very quiet natural desert wind.
Never add synth pads, strings, drums/percussion, bells, flutes, oud or any instrument.

Everything lives on a circular timeline (notes, wind, reverb tail all wrap around), so
the file loops seamlessly with no crossfade seam.
Usage: python3 pipeline/ambient_music.py out.wav [--seconds 240] [--seed 1]
"""
import argparse
import time
import wave
from pathlib import Path

import numpy as np

SR = 48000
REF = 146.83                                  # D3 = tonic of the drone
BAYATI = [0, 150, 300, 500, 700, 800, 1000]   # maqam Bayati on D (E half-flat), cents
HIJAZ = [0, 100, 400, 500, 700, 800, 1000]    # maqam Hijaz on D
PHRASES = [  # (scale, [(degree, seconds)]); degree 7 = D4, -3 = A2
    (BAYATI, [(0, 3), (1, 2), (2, 4), (1, 2.5), (0, 5)]),
    (BAYATI, [(2, 3), (3, 2), (4, 5), (3, 2), (2, 3), (1, 2), (0, 5)]),
    (BAYATI, [(4, 3), (5, 2), (4, 2.5), (3, 3), (2, 2), (1, 2), (2, 5)]),
    (BAYATI, [(2, 2.5), (1, 2), (0, 3), (-1, 2.5), (0, 6)]),
    (BAYATI, [(4, 2.5), (6, 3), (7, 5), (6, 2), (5, 2.5), (4, 5)]),
    (HIJAZ, [(4, 3), (3, 2), (2, 4), (1, 3), (0, 6)]),
    (BAYATI, [(3, 3), (2, 2), (1, 2.5), (0, 3), (-3, 2.5), (0, 6)]),
]
ORDER = [0, 1, 2, 3, 4, 5, 6, 3]
HUM_M = dict(poles=[(260, 70), (1050, 200), (2300, 300)], zeros=[(1350, 250)])  # "mmm"
HUM_U = dict(poles=[(310, 80), (720, 110), (2400, 250)], zeros=[])              # "ooo"


def smooth(x):
    """Raised-cosine 0->1 step (clicks-free ramps and glides)."""
    return 0.5 - 0.5 * np.cos(np.pi * np.clip(x, 0.0, 1.0))


def wander(rng, n, rate):
    """Slow random curve ~N(0,1) with `rate` control points per second."""
    x = np.arange(n) * (rate / SR)
    return np.interp(x, np.arange(int(x[-1]) + 2), rng.standard_normal(int(x[-1]) + 2))


def glottal(ph, op=0.42, cl=0.14):
    """Rosenberg glottal-flow pulse (smooth, -12 dB/oct) from phase in [0, 1)."""
    return np.where(ph < op, 0.5 - 0.5 * np.cos(np.pi * ph / op),
                    np.where(ph < op + cl, np.cos(0.5 * np.pi * (ph - op) / cl), 0.0))


def hum(rng, notes, att=0.5, rel=1.2, vib=16.0):
    """One singer humming `notes` [(cents vs REF, seconds)] legato -> mono signal."""
    durs = np.array([d for _, d in notes], float)
    on = np.concatenate([[0.0], np.cumsum(durs)])
    n = int(on[-1] * SR)
    t = np.arange(n) / SR
    c = np.full(n, float(notes[0][0]))
    c[:SR] -= 30 * np.exp(-t[:SR] / 0.15)                              # soft onset scoop
    for k in range(1, len(notes)):                                    # portamento
        g = rng.uniform(0.25, 0.45)
        a, b = int((on[k] - 0.6 * g) * SR), int((on[k] + 0.4 * g) * SR) + 1
        c[a:b] += (notes[k][0] - notes[k - 1][0]) * smooth((t[a:b] - on[k] + 0.6 * g) / g)
        c[b:] += notes[k][0] - notes[k - 1][0]
    idx = np.clip(np.searchsorted(on, t, "right") - 1, 0, len(notes) - 1)
    since = t - on[idx]
    rate = rng.uniform(4.7, 5.3) * (1 + 0.05 * wander(rng, n, 0.5))
    vph = 2 * np.pi * np.cumsum(rate) / SR + rng.uniform(0, 2 * np.pi)
    c += vib * smooth((since - 0.6) / 1.4) * np.sin(vph)             # vibrato fades in
    c += 4 * wander(rng, n, 0.6) + 2.5 * wander(rng, n, 45)           # drift + jitter
    ph = (np.cumsum(REF * 2 ** (c / 1200)) / SR + rng.random()) % 1.0
    src = glottal(ph)
    src += 0.04 * src * rng.standard_normal(n)                        # faint breathiness
    amp = smooth(t / att) * smooth((on[-1] - t) / rel)
    amp *= 0.86 + 0.14 * np.sin(np.pi * np.clip(since / durs[idx], 0, 1))  # note swell
    amp *= 1 + 0.03 * wander(rng, n, 30) + 0.06 * wander(rng, n, 0.3)       # shimmer
    return (src - src.mean()) * amp


def place(bus, seg, t0, pan):
    """Add mono `seg` at time t0 to the circular stereo bus with constant-power pan."""
    g = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)])
    i = int(t0 * SR) % len(bus)
    while len(seg):
        k = min(len(seg), len(bus) - i)
        bus[i:i + k] += seg[:k, None] * g
        seg, i = seg[k:], 0


def tract(f, poles, zeros=()):
    """Cascade formant magnitude (analog 2-pole resonators / anti-resonances, DC gain 1)."""
    h = np.ones_like(f)
    for F, B in poles:
        h *= F * F / np.sqrt((F * F - f * f) ** 2 + (B * f) ** 2)
    for F, B in zeros:
        h *= np.sqrt((F * F - f * f) ** 2 + (B * f) ** 2) / (F * F)
    return h


def voice_filter(f, vowel):
    """Hum spectrum: formants + radiation/presence, highpass 70 Hz, steep lowpass 2.6 kHz."""
    h = tract(f, **vowel) * (f / 300) / np.sqrt(1 + (70 / np.maximum(f, 1)) ** 4)
    h *= np.sqrt(1 + (f / 700) ** 2) / np.sqrt(1 + (f / 2600) ** 8)
    return h / h.max()


def room_ir(rng, sec=4.0):
    """Stereo diffuse reverb IR (stone hall): darker bands decay slower."""
    n = int(sec * SR)
    t = np.arange(n) / SR
    fr = np.fft.rfftfreq(n, 1 / SR)
    ir = np.zeros((n, 2))
    for lo, hi, rt in [(0, 500, 3.2), (500, 1500, 2.6), (1500, 4000, 1.6), (4000, SR, 0.8)]:
        spec = np.fft.rfft(rng.standard_normal((n, 2)), axis=0) * ((fr >= lo) & (fr < hi))[:, None]
        ir += np.fft.irfft(spec, n, axis=0) * np.exp(-6.91 * t / rt)[:, None]
    ir *= smooth((t - 0.025) / 0.08)[:, None]                         # pre-delay, soft onset
    return ir / np.sqrt((ir ** 2).sum(0))


def wind(rng, N):
    """Quiet, dark desert wind: two noise bands with slow periodic gusts."""
    f = np.fft.rfftfreq(N, 1 / SR)
    x = np.arange(N) / N
    lfo = lambda: 0.5 + 0.5 * np.sin(2 * np.pi * max(1, round(N / SR / rng.uniform(9, 25))) * x
                                      + rng.uniform(0, 2 * np.pi))
    gust = 0.25 + 0.75 * (lfo() * lfo()) ** 1.5
    out = 0
    for fc, bw, e in [(220, 300, 0.6 + 0.4 * gust), (650, 500, gust ** 2)]:
        spec = rng.standard_normal((len(f), 2)) + 1j * rng.standard_normal((len(f), 2))
        h = tract(f, [(fc, bw)]) / np.sqrt(1 + (60 / np.maximum(f, 1)) ** 4) / np.sqrt(1 + (f / 1500) ** 8)
        out = out + np.fft.irfft(spec * h[:, None], N, axis=0) * e[:, None]
    return out


def generate(seconds=240.0, seed=1):
    """Return float stereo array (N, 2) at SR, loop-seamless, ~-22 dBFS RMS."""
    rng = np.random.default_rng(seed)
    N = int(round(seconds * SR))
    drone, melody = np.zeros((N, 2)), np.zeros((N, 2))
    k = max(1, round(seconds / 11))                                    # drone notes per voice
    for j, (c0, gain, pan) in enumerate([(0, 0.5, -0.4), (-4, 0.5, 0.45), (-500, 0.4, 0.05)]):
        st = (np.arange(k) + j / 3 + rng.uniform(-0.04, 0.04, k)) * (seconds / k)  # staggered
        for a, b in zip(st, np.append(st[1:], st[0] + seconds)):       # breaths
            d = b - a - rng.uniform(0.5, 0.8)
            seg = hum(rng, [(c0 + rng.normal(0, 2), d)], att=min(1.0, d / 3), rel=min(1.2, d / 3), vib=7)
            place(drone, gain * seg, a, pan + rng.uniform(-0.1, 0.1))
    phrases = [(PHRASES[i][0], [(d, s * rng.uniform(0.92, 1.08)) for d, s in PHRASES[i][1]]) for i in ORDER]
    total = lambda ps: sum(s for _, notes in ps for _, s in notes)
    while phrases and seconds - total(phrases) < 5 * len(phrases):   # short file: drone only
        phrases.pop()
    rest = (seconds - total(phrases)) / max(1, len(phrases))
    t0 = 0.6 * rest
    for scale, notes in phrases:
        for det, gain, pan, lag in [(0, 0.35, -0.2, 0.0), (5, 0.32, 0.3, 0.06), (-4, 0.26, 0.0, -0.04)]:
            cn = [(scale[d % 7] + 1200 * (d // 7) + det + rng.normal(0, 2), s) for d, s in notes]
            place(melody, gain * hum(rng, cn), t0 + lag + rng.uniform(0, 0.05), pan)
        t0 += total([(scale, notes)]) + rest
    f = np.fft.rfftfreq(N, 1 / SR)
    S = np.fft.rfft(drone, axis=0) * voice_filter(f, HUM_M)[:, None]
    S += np.fft.rfft(melody, axis=0) * voice_filter(f, HUM_U)[:, None]
    ir = room_ir(rng)
    ir = np.pad(ir, ((0, -len(ir) % N), (0, 0))).reshape(-1, N, 2).sum(0)  # fold onto loop
    y = np.fft.irfft(S + 0.6 * S.mean(1, keepdims=True) * np.fft.rfft(ir, axis=0), N, axis=0)
    env = np.fft.irfft(np.fft.rfft((y ** 2).mean(1)) * np.exp(-0.5 * (2 * np.pi * f * 1.5) ** 2), N)
    env = np.sqrt(np.maximum(env, 1e-12))
    y *= ((env / np.median(env)) ** -0.33)[:, None]                    # gentle 1.5:1 level rider
    w = wind(rng, N)
    y += w * (np.sqrt((y ** 2).mean()) / np.sqrt((w ** 2).mean()) * 10 ** (-24 / 20))
    y -= y.mean(0)
    gain = min(10 ** (-22 / 20) / np.sqrt((y ** 2).mean()), 10 ** (-3.5 / 20) / np.abs(y).max())
    return y * gain


def write_wav(path, x):
    """Write float stereo (N, 2) as 16-bit PCM WAV at SR."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("out")
    ap.add_argument("--seconds", type=float, default=240.0)
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    t = time.time()
    write_wav(a.out, generate(a.seconds, a.seed))
    print(f"wrote {a.out} ({a.seconds:.0f}s) in {time.time() - t:.1f}s")
