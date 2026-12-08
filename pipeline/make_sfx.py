"""Synthesize the original news sting played under the opening photo montage.

Writes public/intro_sfx.wav (48 kHz stereo). Pure synthesis, no samples, so no licensing issues.
Timing matches Duniya.tsx: montage cuts every 0.2 s for 3 s, logo slam at 3.0 s.
Usage: python3 make_sfx.py [montage_seconds] [cut_seconds]
"""
import os, sys, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
MONT = float(sys.argv[1]) if len(sys.argv) > 1 else 3.0
CUT = float(sys.argv[2]) if len(sys.argv) > 2 else 0.2
TAIL = 0.9
N = int((MONT + TAIL) * SR)
rng = np.random.default_rng(7)
out = np.zeros((N, 2))


def add(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    out[i:i + len(sig), 0] += sig * (1 - max(0, pan))
    out[i:i + len(sig), 1] += sig * (1 + min(0, pan))


def env(n, a=0.002, d=0.3):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def lowpass(x, cutoff):
    # one-pole low-pass, cutoff may be an array (sweep)
    c = np.broadcast_to(np.asarray(cutoff, float), x.shape)
    a = 1 - np.exp(-2 * np.pi * c / SR)
    y = np.zeros_like(x); s = 0.0
    for i in range(len(x)):
        s += a[i] * (x[i] - s); y[i] = s
    return y


def saw(freq, dur):
    t = np.arange(int(dur * SR)) / SR
    return 2 * ((t * freq) % 1) - 1


def kick(dur=0.35, f0=120, f1=42):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.04)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.12)


def tick(dur=0.05):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    x = x - lowpass(x, 6000)           # high-pass: bright click
    return x * env(n, 0.0005, 0.012)


def stab(freqs, dur=0.9, d=0.35, bright=2500):
    x = sum(saw(f, dur) + 0.5 * saw(f * 1.006, dur) for f in freqs) / len(freqs)
    return lowpass(x, bright) * env(len(x), 0.004, d)


# 1. ticks on every photo cut, accent every second cut
t = 0.0; k = 0
while t < MONT - 1e-6:
    add(tick(), t, pan=0.3 if k % 2 else -0.3, gain=0.55 if k % 2 else 0.8)
    t += CUT; k += 1

# 2. driving pulse: kick every 0.4 s, getting denser in the last second
t = 0.0
while t < MONT - 0.05:
    add(kick(), t, gain=0.9)
    t += 0.4 if t < MONT - 1.0 else 0.2

# 3. minor-chord news stabs (D minor) on the downbeats
Dm = [146.83, 174.61, 220.0, 293.66]
for at in (0.0, 1.2, 2.4):
    add(stab(Dm, 0.8, 0.28), at, gain=0.55)
add(stab([110.0, 130.81, 164.81, 220.0], 0.5, 0.2), 1.8, gain=0.4)   # A minor passing hit

# 4. noise riser into the logo slam
rd = 1.4
n = int(rd * SR)
x = rng.standard_normal(n)
sweep = np.geomspace(300, 9000, n)
riser = lowpass(x, sweep) * np.linspace(0, 1, n) ** 2
add(riser, MONT - rd, gain=0.5)

# 5. impact on the logo slam: sub boom + noise burst + chord, short so the voice is clear
add(kick(1.0, 90, 32) * np.exp(-np.arange(int(1.0 * SR)) / SR / 0.35), MONT, gain=1.3)
nb = int(0.5 * SR)
add(lowpass(rng.standard_normal(nb), 3500) * env(nb, 0.001, 0.09), MONT, gain=0.7)
add(stab(Dm + [73.42], 0.9, 0.3, 1800), MONT, gain=0.6)

# fade the tail out before the presenter is far into the first sentence
fade = np.ones(N)
f0 = int((MONT + 0.35) * SR)
fade[f0:] = np.linspace(1, 0, N - f0) ** 2
out *= fade[:, None]
out /= np.max(np.abs(out)) / 0.7      # peak about -3 dBFS

pcm = (np.clip(out, -1, 1) * 32767).astype("<i2")
path = os.path.join(HERE, "public", "intro_sfx.wav")
with wave.open(path, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("wrote", path, f"{N / SR:.2f}s")
