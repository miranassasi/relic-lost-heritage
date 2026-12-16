"""Synthesize RELIC's original sound effects and cozy background loop.

Every sound is generated from scratch here (no samples), so the team owns them outright.
Requires numpy and ffmpeg on PATH. Writes .ogg (gapless loop in Chrome/Firefox) and .mp3
(Safari fallback) into public/assets/audio/.

    python tools/build_audio.py
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "audio")
rng = np.random.default_rng(20261216)


# ---------------------------------------------------------------- helpers
def secs(n):
    return np.arange(n) / SR


def n_of(s):
    return int(round(s * SR))


def band(x, lo=None, hi=None, order=2):
    """Zero-phase Butterworth-shaped band filter applied in the frequency domain."""
    n = len(x)
    size = 1 << (n - 1).bit_length()
    spec = np.fft.rfft(x, size)
    f = np.fft.rfftfreq(size, 1 / SR)
    gain = np.ones_like(f)
    if hi:
        gain /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        with np.errstate(divide="ignore"):
            gain /= np.sqrt(1 + (lo / np.maximum(f, 1e-6)) ** (2 * order))
    return np.fft.irfft(spec * gain, size)[:n]


def noise(n):
    return rng.standard_normal(n)


def decay(n, tau, attack=0.002):
    t = secs(n)
    return np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack) / tau)


def place(buf, start, sig, gain=1.0):
    i = n_of(start)
    if i >= len(buf):
        return
    end = min(len(buf), i + len(sig))
    buf[i:end] += sig[: end - i] * gain


def normalize(x, peak_db=-3.0):
    peak = np.max(np.abs(x)) or 1
    return x / peak * 10 ** (peak_db / 20)


def fade(x, fin=0.002, fout=0.02):
    x = x.copy()
    a, b = n_of(fin), n_of(fout)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def write(name, data, loop=False):
    """data: mono (n,) or stereo (n, 2) float array in [-1, 1]."""
    if data.ndim == 1:
        data = data[:, None]
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, name + ".wav")
        with wave.open(wav, "wb") as w:
            w.setnchannels(pcm.shape[1])
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        q_ogg, q_mp3 = (["-q:a", "5"], ["-b:a", "160k"]) if loop else (["-q:a", "4"], ["-b:a", "96k"])
        for ext, codec in (("ogg", ["-c:a", "libvorbis", *q_ogg]), ("mp3", ["-c:a", "libmp3lame", *q_mp3])):
            dst = os.path.join(OUT, f"{name}.{ext}")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, *codec, dst], check=True)
    print(f"  {name}: {len(data) / SR:.2f}s")


# ---------------------------------------------------------------- sound effects
def sfx_shovel():
    n = n_of(0.42)
    out = np.zeros(n)
    # spade bites into soil: low thump + gritty scrape
    t = secs(n_of(0.12))
    out[: len(t)] += np.sin(2 * np.pi * (95 - 180 * t) * t) * decay(len(t), 0.05) * 0.8
    scrape = band(noise(n_of(0.3)), 250, 2200) * decay(n_of(0.3), 0.09, 0.012)
    place(out, 0.0, scrape, 0.9)
    place(out, 0.09, band(noise(n_of(0.25)), 400, 3000) * decay(n_of(0.25), 0.07, 0.02), 0.5)
    for k in range(10):  # loose dirt falling
        g = band(noise(n_of(0.02)), 1500, 6000) * decay(n_of(0.02), 0.004)
        place(out, 0.12 + rng.random() * 0.25, g, 0.25 * rng.random())
    return fade(normalize(out))


def sfx_pickaxe():
    n = n_of(0.5)
    out = np.zeros(n)
    t = secs(n)
    ring = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / tau) for f, a, tau in
               ((1870, 0.5, 0.11), (2960, 0.35, 0.07), (4410, 0.22, 0.05), (6230, 0.1, 0.03)))
    out += ring * 0.7
    out += band(noise(n), 700, 5000) * decay(n, 0.035, 0.001) * 0.9  # crunch
    for k in range(8):  # rock chips
        c = band(noise(n_of(0.015)), 2000, 8000) * decay(n_of(0.015), 0.003)
        place(out, 0.03 + rng.random() * 0.2, c, 0.35 * rng.random())
    return fade(normalize(out))


def sfx_brush():
    n = n_of(0.45)
    out = np.zeros(n)
    for start, length, g in ((0.0, 0.2, 1.0), (0.17, 0.24, 0.8)):
        m = n_of(length)
        sw = np.sin(np.pi * np.linspace(0, 1, m)) ** 1.5
        bristle = band(noise(m), 2500, 9000) * sw * (1 + 0.4 * np.sin(2 * np.pi * 38 * secs(m)))
        place(out, start, bristle, g)
    return fade(normalize(out, -6))


def sfx_drill():
    n = n_of(0.4)
    t = secs(n)
    f = 120 + 25 * np.sin(2 * np.pi * 7 * t) + 40 * np.minimum(1, t / 0.05)
    phase = 2 * np.pi * np.cumsum(f) / SR
    motor = sum(np.sin(k * phase) / k for k in range(1, 18))
    motor = band(motor, 80, 2500)
    grind = band(noise(n), 600, 4000) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t))
    env = np.minimum(1, t / 0.02) * np.minimum(1, (t[-1] - t) / 0.08)
    return fade(normalize((motor * 0.6 + grind * 0.5) * env))


def sfx_break():
    n = n_of(0.7)
    out = np.zeros(n)
    t = secs(n_of(0.2))
    out[: len(t)] += np.sin(2 * np.pi * (70 - 60 * t) * t) * decay(len(t), 0.09) * 0.9
    place(out, 0, band(noise(n_of(0.3)), 150, 1800) * decay(n_of(0.3), 0.08), 0.8)
    for k in range(22):  # crumbling grains, thinning out
        start = (rng.random() ** 1.7) * 0.5
        m = n_of(0.03 + rng.random() * 0.04)
        lo = 400 + rng.random() * 1500
        g = band(noise(m), lo, lo * 4) * decay(m, 0.012)
        place(out, start, g, (0.5 + rng.random() * 0.5) * (1 - start * 1.4))
    return fade(normalize(out), 0.001, 0.08)


def bell(freq, length, tau=0.5, bright=1.0):
    t = secs(n_of(length))
    parts = ((1, 1.0, tau), (2.0, 0.45 * bright, tau * 0.5), (2.76, 0.25 * bright, tau * 0.35),
             (5.4, 0.12 * bright, tau * 0.15))
    return sum(a * np.sin(2 * np.pi * freq * r * t) * np.exp(-t / tt) for r, a, tt in parts) * np.minimum(1, t / 0.003)


def sfx_find():
    n = n_of(1.3)
    out = np.zeros(n)
    for start, midi in ((0.0, 84), (0.09, 88), (0.18, 91), (0.3, 96)):
        place(out, start, bell(440 * 2 ** ((midi - 69) / 12), 1.0, 0.35), 0.6)
    sparkle = band(noise(n_of(0.6)), 6000, 12000) * decay(n_of(0.6), 0.15, 0.05)
    place(out, 0.15, sparkle, 0.06)
    return fade(normalize(out), 0.001, 0.2)


def sfx_wrong():
    n = n_of(0.3)
    t = secs(n)
    thud = np.sin(2 * np.pi * (150 - 120 * t) * t) * decay(n, 0.06)
    dull = band(noise(n), 100, 700) * decay(n, 0.04)
    return fade(normalize(thud * 0.9 + dull * 0.5, -6))


def sfx_map_open():
    n = n_of(0.9)
    out = np.zeros(n)
    t = secs(n)
    # unfolding swell: rustle bed shaped like a long breath
    swell = np.sin(np.pi * np.clip(t / 0.75, 0, 1)) ** 2
    out += band(noise(n), 900, 7000) * swell * 0.35
    # crinkles: sparse sharp paper creases
    for k in range(70):
        start = rng.random() * 0.7
        m = n_of(0.004 + rng.random() * 0.012)
        lo = 1500 + rng.random() * 3000
        c = band(noise(m), lo, lo * 3) * decay(m, 0.003, 0.0005)
        place(out, start, c, rng.random() * (0.4 + 0.6 * np.sin(np.pi * start / 0.75)))
    # final flap as the sheet settles
    flap = band(noise(n_of(0.12)), 150, 1200) * decay(n_of(0.12), 0.03)
    place(out, 0.68, flap, 0.9)
    return fade(normalize(out, -4), 0.01, 0.1)


# ---------------------------------------------------------------- cozy loop
BPM = 74
BEAT = 60 / BPM


def mtof(m):
    return 440 * 2 ** ((m - 69) / 12)


def epiano(freq, dur, vel):
    """Soft electric-piano tone with a little tine and tremolo."""
    length = dur + 1.2
    t = secs(n_of(length))
    body = np.sin(2 * np.pi * freq * t) + 0.28 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / 0.4) \
        + 0.06 * np.sin(2 * np.pi * 3 * freq * t) * np.exp(-t / 0.2)
    tine = 0.12 * np.sin(2 * np.pi * 7.02 * freq * t) * np.exp(-t / 0.05)
    env = np.minimum(1, t / 0.006) * np.exp(-t / 1.6)
    rel = np.clip(1 - (t - dur) / 0.35, 0, 1)
    trem = 1 + 0.08 * np.sin(2 * np.pi * 4.2 * t)
    return (body + tine) * env * rel * trem * vel


def bass(freq, dur, vel):
    t = secs(n_of(dur + 0.3))
    s = np.sin(2 * np.pi * freq * t) + 0.22 * np.sin(2 * np.pi * 2 * freq * t) + 0.05 * np.sin(2 * np.pi * 3 * freq * t)
    env = np.minimum(1, t / 0.012) * np.exp(-t / 1.1) * np.clip(1 - (t - dur) / 0.12, 0, 1)
    return s * env * vel


def musicbox(freq, dur, vel):
    length = max(dur, 0.4) + 1.0
    t = secs(n_of(length))
    s = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / 0.25) \
        + 0.12 * np.sin(2 * np.pi * 3.01 * freq * t) * np.exp(-t / 0.12)
    env = np.minimum(1, t / 0.003) * np.exp(-t / 0.75)
    return s * env * vel


def kick(vel):
    t = secs(n_of(0.35))
    f = 48 + 70 * np.exp(-t / 0.03)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.14) * vel


def brushsnare(vel):
    m = n_of(0.25)
    return band(noise(m), 1200, 6000) * decay(m, 0.06, 0.004) * vel


def shaker(vel):
    m = n_of(0.08)
    return band(noise(m), 5000, 11000) * decay(m, 0.02, 0.008) * vel


# chord voicings (MIDI) and bass roots
CH = {
    "Fmaj7": ([53, 57, 60, 64], 41), "Am7": ([55, 60, 64, 67], 45), "Dm7": ([53, 57, 60, 62], 38),
    "Bbmaj7": ([53, 57, 58, 62], 46), "Gm7": ([53, 55, 58, 62], 43), "Csus": ([53, 55, 58, 60], 36),
    "C7": ([52, 55, 58, 60], 36),
}
PROG = ["Fmaj7", "Am7", "Dm7", "Bbmaj7", "Gm7", "Csus", "Fmaj7", "C7",
        "Bbmaj7", "Am7", "Gm7", "Fmaj7", "Dm7", "Gm7", "Csus", "C7"]
# melody per bar: (beat, beats, midi)
MEL = [
    [(0, 1.5, 81), (1.5, 0.5, 79), (2, 2, 77)],
    [(0.5, 0.5, 76), (1, 1, 79), (2, 1.5, 81), (3.5, 0.5, 84)],
    [(0, 1.5, 86), (1.5, 0.5, 84), (2, 2, 81)],
    [(1, 0.5, 82), (1.5, 0.5, 81), (2, 2, 77)],
    [(0, 1, 79), (1, 1, 82), (2, 1, 86), (3, 1, 84)],
    [(0, 2.5, 84), (3, 0.5, 82), (3.5, 0.5, 81)],
    [(0, 1, 79), (1, 1, 77), (2, 2, 81)],
    [(0.5, 0.5, 79), (1, 1, 76), (2, 2, 79)],
    [(0, 1.5, 86), (1.5, 0.5, 84), (2, 1, 82), (3, 1, 81)],
    [(0, 2, 84), (2.5, 0.5, 81), (3, 1, 79)],
    [(0, 1, 82), (1, 1, 81), (2, 2, 79)],
    [(0, 1.5, 77), (1.5, 0.5, 79), (2, 2, 81)],
    [(0, 1, 86), (1, 0.5, 84), (1.5, 0.5, 81), (2, 2, 84)],
    [(0, 1, 82), (1, 1, 86), (2, 1.5, 89)],
    [(0, 2, 88), (2, 1, 86), (3, 1, 84)],
    [(0, 3, 79), (3, 0.5, 81)],
]
SWING = 0.07  # beats added to off-beat eighths


def reverb_ir(seed, length=2.2, tau=0.55):
    r = np.random.default_rng(seed)
    n = n_of(length)
    ir = band(r.standard_normal(n), 200, 5000) * np.exp(-secs(n) / tau)
    ir[: n_of(0.012)] = 0  # pre-delay
    return ir / np.sqrt(np.sum(ir ** 2))


def convolve(x, ir):
    size = 1 << (len(x) + len(ir) - 2).bit_length()
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]


def music_cozy():
    bars = len(PROG)
    loop = bars * 4 * BEAT
    tail = 3.5
    n = n_of(loop + tail)
    keys, low, lead, drums = (np.zeros(n) for _ in range(4))

    def at(bar, beat):
        sw = SWING if (beat % 1) == 0.5 else 0
        return (bar * 4 + beat + sw) * BEAT

    for b, name in enumerate(PROG):
        notes, root = CH[name]
        for beat, beats, vel in ((0, 1.5, 0.55), (1.5, 0.45, 0.28), (2.5, 1.5, 0.42)):
            for i, m in enumerate(notes):
                place(keys, at(b, beat) + i * 0.012, epiano(mtof(m), beats * BEAT, vel))
        place(low, at(b, 0), bass(mtof(root), 1.8 * BEAT, 0.75))
        place(low, at(b, 2.5), bass(mtof(root + 7 if root < 43 else root - 5), 1.2 * BEAT, 0.55))
        for beat, beats, m in MEL[b]:
            place(lead, at(b, beat), musicbox(mtof(m), beats * BEAT, 0.33))
        place(drums, at(b, 0), kick(0.55))
        place(drums, at(b, 2.5), kick(0.35))
        place(drums, at(b, 1), brushsnare(0.11))
        place(drums, at(b, 3), brushsnare(0.12))
        for e in range(8):
            place(drums, at(b, e / 2), shaker(0.03 if e % 2 else 0.018))

    # vinyl-ish crackle, very quiet
    crackle = np.zeros(n)
    for k in range(int(loop * 6)):
        place(crackle, rng.random() * loop, band(noise(40), 2000, 9000) * decay(40, 0.0003), rng.random() * 0.012)

    dry_l = keys * 0.9 + low + lead * 0.75 + drums + crackle
    dry_r = keys * 0.75 + low + lead * 0.95 + drums * 0.9 + crackle
    dry_l += np.concatenate([np.zeros(n_of(0.008)), lead[: -n_of(0.008)]]) * 0.15  # tiny width on the lead
    wet_src = keys * 0.8 + lead
    wet_l = convolve(wet_src, reverb_ir(1)) * 0.32
    wet_r = convolve(wet_src, reverb_ir(2)) * 0.32
    mix = np.stack([dry_l + wet_l, dry_r + wet_r], axis=1)
    mix[:, :] = np.stack([band(mix[:, 0], 35, 7000, 1), band(mix[:, 1], 35, 7000, 1)], axis=1)  # warm, lo-fi top

    # wrap the reverb/release tail onto the start so the loop is seamless
    L = n_of(loop)
    out = mix[:L].copy()
    out[: n - L] += mix[L:]
    return normalize(out, -2.0)


def footstep(seed):
    """Soft boot on packed dirt/gravel: a muffled heel thud, then a small crunch as the sole rolls."""
    r = np.random.default_rng(seed)
    n = n_of(0.26)
    out = np.zeros(n)
    t = secs(n_of(0.09))
    out[: len(t)] += np.sin(2 * np.pi * (85 - 150 * t) * t) * decay(len(t), 0.025, 0.003) * 0.7
    place(out, 0.0, band(r.standard_normal(n_of(0.08)), 150, 900) * decay(n_of(0.08), 0.022, 0.004), 0.6)
    place(out, 0.035, band(r.standard_normal(n_of(0.14)), 700, 3500) * decay(n_of(0.14), 0.035, 0.01), 0.35)
    for k in range(7):  # gravel grains
        m = n_of(0.006 + r.random() * 0.01)
        lo = 1200 + r.random() * 2500
        place(out, 0.03 + r.random() * 0.12, band(r.standard_normal(m), lo, lo * 2.5) * decay(m, 0.003), 0.25 * r.random())
    return fade(normalize(out, -6), 0.001, 0.05)


SOUNDS = {
    "dig_shovel": sfx_shovel, "dig_pickaxe": sfx_pickaxe, "dig_brush": sfx_brush, "dig_drill": sfx_drill,
    "tile_break": sfx_break, "find": sfx_find, "wrong_tool": sfx_wrong, "map_open": sfx_map_open,
    "music_cozy": music_cozy, "footstep_a": lambda: footstep(101), "footstep_b": lambda: footstep(202),
}


def main():
    """Build every sound, or only the names given: python tools/build_audio.py footstep_a footstep_b"""
    names = sys.argv[1:] or list(SOUNDS)
    unknown = [n for n in names if n not in SOUNDS]
    if unknown:
        print("Unknown sound(s):", ", ".join(unknown), "| choose from:", ", ".join(SOUNDS))
        return 1
    print("Building audio into", os.path.abspath(OUT))
    for name in names:
        write(name, SOUNDS[name](), loop=name.startswith("music"))


if __name__ == "__main__":
    sys.exit(main())
