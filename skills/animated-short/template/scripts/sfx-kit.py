#!/usr/bin/env python3
"""sfx-kit.py: a built-in, licence-free cartoon sound kit synthesised in code.

No downloads, no samples, no licence to read: every sound is generated from noise, sine waves and filters by this
script, so the kit works for someone with no sound library. The output is deterministic (seeded): the same seed
gives the same files on every machine.

Usage (run from the project root):
  python3 scripts/sfx-kit.py                  # writes public/sfx/kit/*.wav and public/sfx/kit/kit.json
  python3 scripts/sfx-kit.py --list           # print the kit without writing anything
  python3 scripts/sfx-kit.py --out some/dir --seed 7 --peak -3
  python3 scripts/sfx-kit.py --only whoosh    # only names/categories starting with this

Files: 48 kHz, mono, 16-bit WAV, every file normalised to the same sample peak (default -3 dBFS).
Categories (3 or more takes each): whoosh (short, long, soft), pop, tick, click, thud, tap, chime (chime_*, ding_*),
sparkle, swish, door (latch, creak), paper, pour, drip, splash, squelch, sprinkle, footstep, knock, rustle, zip, switch,
bubble, sizzle. Plus three quiet 10 second loopable ambience beds (category ambience): amb_room_tone,
amb_outdoor_breeze and amb_street_quiet. kit.json lists name, category, duration, description, measured peak and RMS.

IMPORTANT: these sounds are designed from waveforms and checked with spectrograms. Nobody has listened to them.
They are plain, usable foley for cartoons and explainers, not recordings of real objects. A real sound library
will sound richer; build-sfx.py prefers your own files and uses the kit as the fallback.

Python 3.9+, needs numpy. No other dependency, no ffmpeg needed.
"""
import argparse
import json
import sys
import wave
import zlib
from pathlib import Path

try:
    import numpy as np
except ImportError:
    print('sfx-kit: numpy is required. Install with: python3 -m pip install numpy', file=sys.stderr)
    sys.exit(1)

SR = 48000
TAU = 2 * np.pi


# ---------------------------------------------------------------- building blocks
def tt(d):
    return np.arange(int(round(d * SR))) / SR


def white(rng, n):
    return rng.standard_normal(n)


def expdec(t, tau):
    return np.exp(-t / tau)


def attack(n, ms):
    a = max(1, int(SR * ms / 1000.0))
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)[:n]
    return e


def svf(x, fc, q=1.0, mode='bp'):
    """State-variable filter with (optionally time-varying) cutoff. fc scalar or array, kept below 7 kHz for stability."""
    n = len(x)
    fc = np.broadcast_to(np.asarray(fc, dtype=float), (n,))
    f = (2.0 * np.sin(np.pi * np.clip(fc, 20.0, 7000.0) / SR)).tolist()
    damp = 1.0 / q
    xs = x.tolist()
    low = band = 0.0
    out = [0.0] * n
    for i in range(n):
        low += f[i] * band
        high = xs[i] - low - damp * band
        band += f[i] * high
        out[i] = band if mode == 'bp' else low if mode == 'lp' else high
    return np.array(out)


def highpass_diff(x, order=1):
    for _ in range(order):
        x = np.diff(x, prepend=0.0)
    return x


def sweep(f0, f1, n):
    """Log-spaced frequency sweep array."""
    return np.exp(np.linspace(np.log(f0), np.log(f1), n))


def bell_env(n, peak_pos, power=2.0):
    """Smooth rise to peak_pos (fraction of length), smooth fall after."""
    x = np.linspace(0, 1, n)
    up = np.sin(0.5 * np.pi * np.clip(x / peak_pos, 0, 1)) ** power
    down = np.cos(0.5 * np.pi * np.clip((x - peak_pos) / (1 - peak_pos), 0, 1)) ** power
    return np.where(x < peak_pos, up, down)


def norm(x, peak=1.0):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x


def pad_to(x, d):
    n = int(round(d * SR))
    return np.pad(x, (0, max(0, n - len(x))))[:n]


def place(buf, x, at):
    s = int(round(at * SR))
    e = min(len(buf), s + len(x))
    if s < len(buf):
        buf[s:e] += x[:e - s]


# ---------------------------------------------------------------- sound recipes (each returns a float array)
def whoosh(rng, dur, f0, f1, q, peak_pos, body, power=2.0):
    n = int(dur * SR)
    nz = white(rng, n)
    main = svf(nz, sweep(f0, f1, n), q, 'bp')
    low = svf(white(rng, n), sweep(f0 * 0.4, f1 * 0.45, n), 0.8, 'lp') * body
    x = (main * 1.0 + low) * bell_env(n, peak_pos, power)
    return x


def pop(rng, f_start, f_end, tau_f, decay, dur=0.16):
    t = tt(dur)
    f = f_end + (f_start - f_end) * np.exp(-t / tau_f)
    ph = TAU * np.cumsum(f) / SR
    x = np.sin(ph) * expdec(t, decay) * attack(len(t), 0.8)
    click = white(rng, len(t)) * expdec(t, 0.0012) * 0.15
    return x + click


def tick(rng, f, dur=0.06):
    t = tt(dur)
    n = len(t)
    burst = highpass_diff(white(rng, n)) * expdec(t, 0.0035)
    ring = np.sin(TAU * f * t) * expdec(t, 0.007)
    return norm(burst) * 0.6 + ring * 0.7


def click(rng, f_body, f_noise, gap, dur=0.12):
    t = tt(dur)
    n = len(t)
    x = np.zeros(n)
    for at, amp, fb in ((0.0, 1.0, f_body), (gap, 0.55, f_body * 1.6)):
        k = int(0.06 * SR)
        tk = np.arange(k) / SR
        nz = svf(white(rng, k), f_noise, 3.0, 'bp') * expdec(tk, 0.0025)
        body = np.sin(TAU * fb * tk) * expdec(tk, 0.006)
        place(x, amp * (norm(nz) * 0.8 + body * 0.6), at)
    return x


def thud(rng, f0, f1, tau_f, decay, dur=0.5, noise_amt=0.35):
    t = tt(dur)
    f = f1 + (f0 - f1) * np.exp(-t / tau_f)
    body = np.sin(TAU * np.cumsum(f) / SR) * expdec(t, decay) * attack(len(t), 1.5)
    nz = svf(white(rng, len(t)), 320.0, 0.8, 'lp') * expdec(t, 0.025)
    return body + norm(nz) * noise_amt


def tap(rng, f, dur=0.25, ratios=(1.0, 2.3, 4.1), decays=(0.045, 0.025, 0.012)):
    t = tt(dur)
    x = np.zeros(len(t))
    for r, dcy, a in zip(ratios, decays, (1.0, 0.5, 0.25)):
        x += a * np.sin(TAU * f * r * t + rng.uniform(0, TAU)) * expdec(t, dcy)
    nz = svf(white(rng, len(t)), 1800.0, 2.0, 'bp') * expdec(t, 0.003)
    return x * attack(len(t), 0.4) + norm(nz) * 0.35


def bell(rng, f0, dur, decay_scale, ratios=(1.0, 2.0, 2.76, 4.07, 5.4), amps=(1.0, 0.5, 0.35, 0.2, 0.12), decays=(1.2, 0.8, 0.5, 0.35, 0.25)):
    t = tt(dur)
    x = np.zeros(len(t))
    for r, a, d in zip(ratios, amps, decays):
        x += a * np.sin(TAU * f0 * r * t + rng.uniform(0, 0.5)) * expdec(t, d * decay_scale)
    return x * attack(len(t), 2.0)


def sparkle(rng, dur, count, fmin, fmax, spread):
    buf = np.zeros(int(dur * SR))
    freqs = np.array([1.0, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5, 3.0])  # pentatonic-ish ratios
    for i in range(count):
        at = rng.uniform(0, spread) * (i + 1) / count + rng.uniform(0, 0.03)
        f = fmin * rng.choice(freqs)
        f = min(f, fmax)
        d = rng.uniform(0.07, 0.16)
        t = tt(d)
        blip = np.sin(TAU * f * t) * expdec(t, d / 6.0) * attack(len(t), 0.5)
        blip += 0.3 * np.sin(TAU * f * 2.01 * t) * expdec(t, d / 8.0)
        place(buf, blip * rng.uniform(0.35, 1.0) * (1.0 - 0.5 * i / count), at)
    return buf


def swish(rng, dur, f0, f1, q):
    n = int(dur * SR)
    x = svf(white(rng, n), sweep(f0, f1, n), q, 'bp')
    env = attack(n, 8) * np.exp(-np.linspace(0, 1, n) * 4.5)
    return x * env


def door_latch(rng, f_click, f_clunk, clunk_at, dur=0.35):
    buf = np.zeros(int(dur * SR))
    place(buf, click(rng, f_click, 3200.0, 0.014), 0.0)
    tl = tt(0.3)
    clunk = (np.sin(TAU * f_clunk * tl) * expdec(tl, 0.07) + 0.5 * norm(svf(white(rng, len(tl)), 400.0, 1.0, 'lp')) * expdec(tl, 0.03))
    place(buf, clunk * 0.9, clunk_at)
    return buf


def door_creak(rng, dur, f_res0, f_res1, rate0, rate1):
    n = int(dur * SR)
    rate = np.linspace(rate0, rate1, n) * (1.0 + 0.25 * np.sin(TAU * 3.0 * np.arange(n) / SR))
    phase = np.cumsum(rate) / SR
    pulses = np.zeros(n)
    idx = np.where(np.diff(np.floor(phase)) > 0)[0]
    pulses[idx] = rng.uniform(0.4, 1.0, size=len(idx))  # stick-slip impulses with uneven strength
    x = svf(pulses, sweep(f_res0, f_res1, n), 9.0, 'bp')
    x += 0.15 * svf(white(rng, n), sweep(f_res0, f_res1, n), 3.0, 'bp')
    return x * bell_env(n, 0.45, 1.5)


def paper(rng, dur, density, fc, q, decay):
    n = int(dur * SR)
    t = np.arange(n) / SR
    hits = (rng.random(n) < density / SR) * rng.uniform(0.3, 1.0, size=n)
    crackle = svf(hits, fc, q, 'bp')
    hiss = highpass_diff(white(rng, n)) * 0.04
    env = attack(n, 12) * np.exp(-t / decay)
    mod = 0.6 + 0.4 * np.abs(np.sin(TAU * rng.uniform(5, 9) * t))
    return (crackle + hiss * mod) * env



# ---------------------------------------------------------------- water and everyday actions
def smooth_noise(rng, n, fc):
    return svf(white(rng, n), fc, 0.7, 'lp')


def pour(rng, dur, f0, f1, rate):
    n = int(dur * SR)
    nz = svf(white(rng, n), sweep(f0, f1, n), 1.6, 'bp')
    wob = norm(smooth_noise(rng, n, rate), 1.0)
    x = nz * (0.65 + 0.35 * wob)
    env = attack(n, 60) * np.minimum(1.0, np.linspace(1, 0, n) * 6.0)
    return x * env


def drip(rng, f0, f1, dur=0.3):
    t = tt(dur)
    f = f0 + (f1 - f0) * (1 - np.exp(-t / 0.012))
    x = np.sin(TAU * np.cumsum(f) / SR) * expdec(t, 0.035) * attack(len(t), 0.6)
    echo = np.zeros(len(t))
    place(echo, 0.25 * np.sin(TAU * f1 * 0.8 * tt(0.08)) * expdec(tt(0.08), 0.02), 0.09)
    return x + echo


def splash(rng, dur, fc, bubbles):
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = svf(white(rng, n), fc, 0.9, 'bp') * expdec(t, 0.07) * attack(n, 2)
    body += 0.5 * svf(white(rng, n), fc * 2.2, 1.2, 'bp') * expdec(t, 0.03)
    buf = np.zeros(n)
    for _ in range(bubbles):
        at = rng.uniform(0.02, dur * 0.6)
        f0 = rng.uniform(500, 1200)
        tb = tt(rng.uniform(0.04, 0.09))
        f = f0 * (1 + 2.0 * tb / tb[-1]) if len(tb) else f0
        place(buf, 0.5 * np.sin(TAU * np.cumsum(f) / SR) * expdec(tb, 0.02), at)
    return body + buf


def squelch(rng, dur, f0, f1, wobble):
    n = int(dur * SR)
    t = np.arange(n) / SR
    am = 0.55 + 0.45 * np.sin(TAU * wobble * t + rng.uniform(0, TAU))
    nz = svf(white(rng, n), sweep(f0, f1, n), 5.0, 'bp') * am
    tone = np.sin(TAU * np.cumsum(sweep(f0 * 0.5, f1 * 0.4, n)) / SR) * am * 0.4
    env = attack(n, 5) * np.exp(-t / (dur * 0.5))
    return (nz + tone) * env


def sprinkle(rng, dur, density, fc):
    n = int(dur * SR)
    t = np.arange(n) / SR
    dens = density * np.exp(-t / (dur * 0.55))
    hits = (rng.random(n) < dens / SR) * rng.uniform(0.3, 1.0, size=n)
    x = svf(hits, fc, 2.5, 'bp') * 8.0
    return x * attack(n, 5) + 0.03 * highpass_diff(white(rng, n)) * np.exp(-t / dur)


def footstep(rng, f, dur=0.28, scuff=1.0):
    t = tt(dur)
    thump = svf(white(rng, len(t)), f, 0.9, 'lp') * expdec(t, 0.045) * attack(len(t), 2.0)
    body = np.sin(TAU * f * 0.45 * t) * expdec(t, 0.06) * 0.6
    sc = svf(white(rng, len(t)), 1700.0, 1.0, 'bp') * expdec(t, 0.035) * 0.25 * scuff
    return norm(thump) + body + sc


def knock(rng, f, count, gap, dur=0.7):
    buf = np.zeros(int(dur * SR))
    for i in range(count):
        place(buf, tap(rng, f * rng.uniform(0.95, 1.05), 0.2) * (1.0 - 0.1 * i), i * gap * rng.uniform(0.92, 1.08))
    return buf


def rustle(rng, dur, fc, q, rate):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = svf(white(rng, n), fc, q, 'bp')
    am = np.clip(norm(smooth_noise(rng, n, rate), 1.0), 0, None) ** 1.5
    env = attack(n, 30) * bell_env(n, 0.4, 1.2)
    return x * (0.15 + am) * env


def zip_slide(rng, dur, rate0, rate1, fc):
    n = int(dur * SR)
    phase = np.cumsum(np.linspace(rate0, rate1, n)) / SR
    pulses = np.zeros(n)
    idx = np.where(np.diff(np.floor(phase)) > 0)[0]
    pulses[idx] = rng.uniform(0.6, 1.0, size=len(idx))
    x = svf(pulses, fc, 4.0, 'bp') * 6.0
    x += 0.15 * svf(white(rng, n), fc * 0.7, 1.5, 'bp')
    return x * attack(n, 8) * np.minimum(1.0, np.linspace(1, 0, n) * 8.0)


def switch(rng, f_body, f_noise, clunk):
    buf = np.zeros(int(0.22 * SR))
    place(buf, click(rng, f_body, f_noise, 0.02), 0.0)
    tl = tt(0.12)
    place(buf, np.sin(TAU * clunk * tl) * expdec(tl, 0.03) * 0.7, 0.012)
    return buf


def bubbles(rng, dur, count, fmin, fmax):
    n = int(dur * SR)
    buf = np.zeros(n)
    for _ in range(count):
        at = rng.uniform(0.0, dur - 0.1)
        f0 = rng.uniform(fmin, fmax)
        tb = tt(rng.uniform(0.04, 0.10))
        f = f0 * (1 + 1.6 * tb / tb[-1])
        place(buf, rng.uniform(0.3, 1.0) * np.sin(TAU * np.cumsum(f) / SR) * expdec(tb, 0.025) * attack(len(tb), 1.0), at)
    low = svf(white(rng, n), 180.0, 0.8, 'lp') * 0.25 * (0.6 + 0.4 * np.sin(TAU * rng.uniform(2, 4) * np.arange(n) / SR))
    return buf + norm(low) * 0.15


def sizzle(rng, dur, density, fc):
    n = int(dur * SR)
    t = np.arange(n) / SR
    hits = (rng.random(n) < density / SR) * rng.uniform(0.2, 1.0, size=n)
    crack = svf(hits, fc, 1.5, 'bp') * 6.0
    hiss = highpass_diff(white(rng, n), 2) * 0.05
    env = attack(n, 60) * np.minimum(1.0, np.linspace(1, 0, n) * 5.0)
    return (crack + hiss) * env * (0.7 + 0.3 * np.sin(TAU * 3.0 * t))


# ---------------------------------------------------------------- beds (exactly periodic: built in the frequency domain)
def periodic_noise(rng, d, mag_fn):
    n = int(d * SR)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    mag = mag_fn(np.maximum(freqs, 1e-3))
    mag[0] = 0.0
    spec = mag * np.exp(1j * rng.uniform(0, TAU, size=len(freqs)))
    return np.fft.irfft(spec, n)


def bed_room(rng, d=10.0):
    n = int(d * SR)
    t = np.arange(n) / SR
    x = periodic_noise(rng, d, lambda f: 1.0 / (1.0 + f / 110.0) / (1.0 + (f / 2200.0) ** 2))
    x = norm(x, 1.0)
    hum = 0.05 * np.sin(TAU * 100 * t + 0.3) + 0.025 * np.sin(TAU * 200 * t + 1.1) + 0.012 * np.sin(TAU * 300 * t + 2.0)
    drift = 1.0 + 0.08 * np.sin(TAU * 2 * t / d + 0.7) + 0.05 * np.sin(TAU * 5 * t / d)
    return (x * 0.8 + hum) * drift


def bed_outdoor(rng, d=10.0):
    """Soft breeze. No chirps and no single prominent event, so the 10 s loop has nothing to recognise."""
    n = int(d * SR)
    t = np.arange(n) / SR
    x = periodic_noise(rng, d, lambda f: (1.0 / np.sqrt(1.0 + f / 400.0)) / (1.0 + (f / 3500.0) ** 2) * (f / (f + 120.0)))
    x = norm(x, 1.0)
    gust = 1.0
    for cycles, amp in ((2, 0.18), (3, 0.16), (5, 0.14), (8, 0.10), (11, 0.08), (17, 0.05)):
        gust = gust + amp * np.sin(TAU * cycles * t / d + rng.uniform(0, TAU))
    return x * gust


def bed_street(rng, d=10.0):
    """Quiet street: distant traffic rumble, faint hiss, a few soft vehicle swells at different strengths."""
    n = int(d * SR)
    t = np.arange(n) / SR
    rumble = norm(periodic_noise(rng, d, lambda f: 1.0 / (1.0 + (f / 180.0) ** 2) / (1.0 + f / 60.0) ** 0.3), 1.0)
    hiss = norm(periodic_noise(rng, d, lambda f: (f / (f + 800.0)) / (1.0 + (f / 5000.0) ** 3)), 1.0) * 0.12
    x = rumble * 0.8 + hiss
    for at, amp, wid in ((1.8, 0.35, 1.1), (4.9, 0.55, 1.6), (8.0, 0.25, 0.9)):  # pass-by swells, wrapped around the loop
        sw = norm(periodic_noise(rng, d, lambda f: 1.0 / (1.0 + (f / 400.0) ** 2) * (f / (f + 80.0))), 1.0)
        env = np.exp(-0.5 * (((t - at + d / 2) % d - d / 2) / (wid / 2.0)) ** 2)
        x = x + sw * env * amp
    drift = 1.0 + 0.10 * np.sin(TAU * 3 * t / d + 0.5) + 0.06 * np.sin(TAU * 7 * t / d + 1.5)
    return x * drift


# ---------------------------------------------------------------- the kit
def build_kit(seed):
    """Returns list of dicts: name, category, description, samples, loopable."""
    kit = []

    def add(name, category, desc, fn, loopable=False):
        rng = np.random.default_rng((seed * 1000003 + zlib.crc32(name.encode())) & 0xFFFFFFFF)
        kit.append(dict(name=name, category=category, description=desc, samples=fn(rng), loopable=loopable))

    # whooshes: short / long / soft, three takes each
    for k, (d, f0, f1, q, pp) in zip('abc', [(0.34, 350, 4200, 1.6, 0.45), (0.42, 4200, 500, 1.4, 0.35), (0.30, 600, 3200, 2.2, 0.5)]):
        add('whoosh_short_' + k, 'whoosh', 'Short airy whoosh, %.2f s, %s. For a quick whip or push.' % (d, 'rising' if f1 > f0 else 'falling'),
            lambda rng, d=d, f0=f0, f1=f1, q=q, pp=pp: whoosh(rng, d, f0, f1, q, pp, 0.6))
    for k, (d, f0, f1, q, pp) in zip('abc', [(1.00, 250, 2600, 1.3, 0.55), (0.90, 2800, 260, 1.2, 0.4), (1.10, 300, 2000, 1.8, 0.6)]):
        add('whoosh_long_' + k, 'whoosh', 'Long sweeping whoosh, %.1f s, %s. For a big move or scene change.' % (d, 'rising' if f1 > f0 else 'falling'),
            lambda rng, d=d, f0=f0, f1=f1, q=q, pp=pp: whoosh(rng, d, f0, f1, q, pp, 0.9, 1.5))
    for k, (d, f0, f1) in zip('abc', [(0.6, 500, 1100), (0.7, 900, 420), (0.55, 400, 800)]):
        add('whoosh_soft_' + k, 'whoosh', 'Soft low whoosh, %.2f s, gentle. For slow drifts and fades.' % d,
            lambda rng, d=d, f0=f0, f1=f1: svf(whoosh(rng, d, f0, f1, 0.7, 0.5, 0.8, 1.2), 1300.0, 0.7, 'lp'))
    # pops
    for k, (fs, fe, tf, dc, label) in zip('abcd', [(900, 280, 0.05, 0.045, 'dropping'), (1500, 520, 0.035, 0.035, 'dropping, brighter'),
                                                    (320, 760, 0.04, 0.05, 'rising'), (500, 1200, 0.03, 0.04, 'rising, bright')]):
        add('pop_' + k, 'pop', 'Bubble pop, %s pitch, 0.16 s. For things appearing or vanishing.' % label,
            lambda rng, fs=fs, fe=fe, tf=tf, dc=dc: pop(rng, fs, fe, tf, dc))
    # ticks
    for k, f in zip('abcd', [2400, 3200, 4200, 5200]):
        add('tick_' + k, 'tick', 'Tiny dry tick around %d Hz, 0.06 s. For counters, list items and small taps.' % f,
            lambda rng, f=f: tick(rng, f))
    # clicks
    for k, (fb, fn, gap) in zip('abcd', [(900, 2600, 0.012), (1300, 3400, 0.016), (700, 2200, 0.010), (1100, 4200, 0.020)]):
        add('click_' + k, 'click', 'Double-edged mechanical click, 0.12 s. For switches, latches and buttons.',
            lambda rng, fb=fb, fn=fn, gap=gap: click(rng, fb, fn, gap))
    # thuds
    for k, (f0, f1, tf, dc) in zip('abcd', [(130, 48, 0.05, 0.13), (95, 55, 0.04, 0.10), (160, 60, 0.06, 0.16), (80, 40, 0.07, 0.20)]):
        add('thud_' + k, 'thud', 'Low thud, %d Hz falling to %d Hz, 0.5 s. For landings and heavy objects.' % (f0, f1),
            lambda rng, f0=f0, f1=f1, tf=tf, dc=dc: thud(rng, f0, f1, tf, dc))
    # taps
    for k, f in zip('abcd', [450, 620, 880, 1180]):
        add('tap_' + k, 'tap', 'Wooden tap, body around %d Hz, 0.25 s. For knocks and light impacts.' % f,
            lambda rng, f=f: tap(rng, f))
    # chimes and dings
    for k, f in zip('abc', [880.0, 1174.7, 1568.0]):
        add('chime_' + k, 'chime', 'Soft bell chime at %.0f Hz, 1.8 s. For a reveal or an answer.' % f,
            lambda rng, f=f: bell(rng, f, 1.8, 1.0))
    for k, f in zip('abc', [1318.5, 1760.0, 2093.0]):
        add('ding_' + k, 'chime', 'Short bright ding at %.0f Hz, 0.7 s. For a correct answer or a notification.' % f,
            lambda rng, f=f: bell(rng, f, 0.7, 0.45))
    # sparkles
    for k, (cnt, fmin, spread) in zip('abcd', [(14, 2400, 0.55), (10, 3000, 0.4), (18, 2000, 0.7), (8, 3600, 0.3)]):
        add('sparkle_' + k, 'sparkle', 'Glittering run of %d high blips, about 0.9 s. For magic, a glint, a solved puzzle.' % cnt,
            lambda rng, cnt=cnt, fmin=fmin, spread=spread: sparkle(rng, 0.9, cnt, fmin, 9000, spread))
    # swishes
    for k, (d, f0, f1, q) in zip('abcd', [(0.20, 1500, 5200, 2.5), (0.24, 5200, 1400, 2.0), (0.18, 2200, 6000, 3.0), (0.26, 3000, 1000, 1.6)]):
        add('swish_' + k, 'swish', 'Quick cloth-like swish, %.2f s. For an arm, a tool or a small object moving fast.' % d,
            lambda rng, d=d, f0=f0, f1=f1, q=q: swish(rng, d, f0, f1, q))
    # doors
    for k, (fc, fk, at) in zip('abc', [(1000, 130, 0.045), (800, 110, 0.060), (1300, 150, 0.038)]):
        add('door_latch_' + k, 'door', 'Door latch click followed by a low clunk, 0.35 s. For a door opening or closing.',
            lambda rng, fc=fc, fk=fk, at=at: door_latch(rng, fc, fk, at))
    for k, (d, r0, r1, a, b) in zip('abc', [(0.8, 650, 950, 70, 150), (0.6, 900, 600, 120, 60), (1.0, 500, 1100, 55, 110)]):
        add('door_creak_' + k, 'door', 'Door creak, %.1f s, stick-slip pulses through a wooden resonance. For a slow door swing.' % d,
            lambda rng, d=d, r0=r0, r1=r1, a=a, b=b: door_creak(rng, d, r0, r1, a, b))
    # paper
    for k, (d, dens, fc, q, dc) in zip('abcd', [(0.40, 900, 4800, 1.5, 0.15), (0.55, 700, 3800, 1.2, 0.22), (0.30, 1300, 5600, 1.8, 0.10), (0.65, 500, 3000, 1.0, 0.30)]):
        add('paper_' + k, 'paper', 'Paper rustle / page flip, %.2f s, crackly. For pages, notes and sheets.' % d,
            lambda rng, d=d, dens=dens, fc=fc, q=q, dc=dc: paper(rng, d, dens, fc, q, dc))
    # water and everyday actions
    for k, (d, f0, f1, r) in zip('abc', [(1.2, 1200, 2600, 40), (1.0, 900, 1800, 30), (1.4, 1500, 3000, 55)]):
        add('pour_' + k, 'pour', 'Liquid pouring and filling, %.1f s, rising pitch. For water or a drink into a container.' % d,
            lambda rng, d=d, f0=f0, f1=f1, r=r: pour(rng, d, f0, f1, r))
    for k, (f0, f1) in zip('abc', [(800, 1900), (1100, 2400), (600, 1500)]):
        add('drip_' + k, 'drip', 'Single water drip, 0.3 s, rising plink. For a tap or a leak.', lambda rng, f0=f0, f1=f1: drip(rng, f0, f1))
    for k, (d, fc, nb) in zip('abc', [(0.5, 2200, 5), (0.6, 1500, 7), (0.45, 3000, 4)]):
        add('splash_small_' + k, 'splash', 'Small splash with a few bubbles, %.2f s. For a drop or a hand in water.' % d,
            lambda rng, d=d, fc=fc, nb=nb: splash(rng, d, fc, nb))
    for k, (d, f0, f1, wb) in zip('abc', [(0.35, 300, 900, 45), (0.45, 450, 250, 38), (0.30, 250, 700, 60)]):
        add('squelch_' + k, 'squelch', 'Wet squelch / squish, %.2f s. For mud, jelly or something soft squeezed.' % d,
            lambda rng, d=d, f0=f0, f1=f1, wb=wb: squelch(rng, d, f0, f1, wb))
    for k, (d, dens, fc) in zip('abc', [(0.8, 700, 4200), (0.6, 1000, 5200), (1.0, 500, 3500)]):
        add('sprinkle_' + k, 'sprinkle', 'Grains sprinkled or a quick shake, %.1f s, many tiny ticks. For salt, sand or a rattle.' % d,
            lambda rng, d=d, dens=dens, fc=fc: sprinkle(rng, d, dens, fc))
    for k, (f, sc) in zip('abc', [(220, 1.0), (170, 0.7), (280, 1.3)]):
        add('footstep_soft_' + k, 'footstep', 'Soft footstep, 0.28 s, muffled thump with a little scuff. Use different takes for steps.',
            lambda rng, f=f, sc=sc: footstep(rng, f, 0.28, sc))
    for k, (f, c, g) in zip('abc', [(380, 3, 0.16), (520, 2, 0.20), (320, 4, 0.14)]):
        add('knock_' + k, 'knock', 'Knock on wood, %d knocks, 0.7 s. For a door or a table.' % c,
            lambda rng, f=f, c=c, g=g: knock(rng, f, c, g))
    for k, (d, fc, q, r) in zip('abc', [(0.7, 2200, 1.0, 25), (0.9, 3500, 0.8, 18), (0.6, 1500, 1.2, 35)]):
        add('rustle_' + k, 'rustle', 'Soft rustle of leaves or fabric, %.1f s. For clothes, bushes and bags.' % d,
            lambda rng, d=d, fc=fc, q=q, r=r: rustle(rng, d, fc, q, r))
    for k, (d, r0, r1, fc) in zip('abc', [(0.5, 60, 160, 3500), (0.7, 120, 60, 3000), (0.35, 80, 220, 4200)]):
        add('zip_' + k, 'zip', 'Zip or slide, %.2f s, a run of fine ratchet clicks. For a zip, a drawer or a slider.' % d,
            lambda rng, d=d, r0=r0, r1=r1, fc=fc: zip_slide(rng, d, r0, r1, fc))
    for k, (fb, fn, cl) in zip('abc', [(600, 2200, 140), (800, 2800, 180), (500, 1800, 110)]):
        add('switch_' + k, 'switch', 'Button or switch: click plus a soft body thock, 0.22 s. For a light switch or a button.',
            lambda rng, fb=fb, fn=fn, cl=cl: switch(rng, fb, fn, cl))
    for k, (d, cnt, f0, f1) in zip('abc', [(1.2, 14, 350, 900), (1.0, 18, 250, 700), (1.4, 11, 450, 1100)]):
        add('bubble_' + k, 'bubble', 'Bubbling / boiling, %.1f s, many small bubbles over a low burble. For a pot or a potion.' % d,
            lambda rng, d=d, cnt=cnt, f0=f0, f1=f1: bubbles(rng, d, cnt, f0, f1))
    for k, (d, dens, fc) in zip('abc', [(1.2, 1800, 6000), (1.0, 2600, 5200), (1.4, 1200, 6500)]):
        add('sizzle_' + k, 'sizzle', 'Frying sizzle, %.1f s, dense crackle and hiss. For a pan, a hot surface.' % d,
            lambda rng, d=d, dens=dens, fc=fc: sizzle(rng, d, dens, fc))
    # ambience beds
    add('amb_room_tone', 'ambience', 'Quiet indoor room tone, 10 s, seamless loop: low air rumble and a faint mains hum. Meant to sit at volume 0.06 to 0.12.',
        bed_room, True)
    add('amb_outdoor_breeze', 'ambience', 'Quiet outdoor bed, 10 s, seamless loop: soft breeze with slow gusts, no chirps or single events, so the loop is hard to notice. Meant to sit at volume 0.06 to 0.12.',
        bed_outdoor, True)
    add('amb_street_quiet', 'ambience', 'Quiet street bed, 10 s, seamless loop: distant traffic rumble, faint hiss and three soft vehicle swells (they do repeat every 10 s). Meant to sit at volume 0.06 to 0.12.',
        bed_street, True)
    return kit


def finish(x, peak_db, loopable):
    x = x - x.mean()
    if not loopable:  # remove any click at the very end
        k = int(0.025 * SR)
        x[-k:] *= np.linspace(1, 0, k)
        x[:8] *= np.linspace(0, 1, 8)
    return norm(x, 10 ** (peak_db / 20.0))


def write_wav(path, x):
    pcm = np.clip(np.round(x * 32767.0), -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    ap = argparse.ArgumentParser(
        description='Generate a built-in, licence-free cartoon sound kit (48 kHz mono WAV) from code. Deterministic. '
                    'Nobody has listened to these sounds: they are designed from waveforms.',
        epilog='Example: python3 scripts/sfx-kit.py --out public/sfx/kit')
    ap.add_argument('--out', default='public/sfx/kit', help='output folder (default public/sfx/kit)')
    ap.add_argument('--seed', type=int, default=1, help='random seed (default 1); same seed, same files')
    ap.add_argument('--peak', type=float, default=-3.0, help='sample peak of every file in dBFS (default -3.0)')
    ap.add_argument('--only', default=None, help='only generate names or categories starting with this text')
    ap.add_argument('--list', action='store_true', help='print the kit and exit without writing files')
    args = ap.parse_args()
    if args.peak > 0:
        ap.error('--peak must be 0 or negative')

    kit = build_kit(args.seed)
    if args.only:
        kit = [k for k in kit if k['name'].startswith(args.only) or k['category'].startswith(args.only)]
        if not kit:
            ap.error('nothing matches --only %s' % args.only)
    out = Path(args.out)
    if not args.list:
        out.mkdir(parents=True, exist_ok=True)
    index = []
    print('%-22s %-9s %7s %9s %9s' % ('name', 'category', 'seconds', 'peak dBFS', 'rms dBFS'))
    for k in kit:
        x = finish(k['samples'], args.peak, k['loopable'])
        dur = len(x) / SR
        pk = 20 * np.log10(np.abs(x).max() + 1e-12)
        rms = 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
        print('%-22s %-9s %7.2f %9.1f %9.1f' % (k['name'], k['category'], dur, pk, rms))
        if not args.list:
            write_wav(out / (k['name'] + '.wav'), x)
        index.append({'name': k['name'], 'file': k['name'] + '.wav', 'category': k['category'], 'duration': round(dur, 3),
                      'loopable': k['loopable'], 'peakDb': round(float(pk), 1), 'rmsDb': round(float(rms), 1), 'description': k['description']})
    if not args.list:
        (out / 'kit.json').write_text(json.dumps({'version': 1, 'sampleRate': SR, 'channels': 1, 'peakDb': args.peak, 'seed': args.seed,
                                                    'note': 'Synthesised in code by sfx-kit.py; no samples, no licence. Not auditioned by a person.',
                                                    'sounds': index}, indent=1) + '\n', encoding='utf-8')
        print('\nwrote %d files and kit.json to %s' % (len(index), out))


if __name__ == '__main__':
    main()
