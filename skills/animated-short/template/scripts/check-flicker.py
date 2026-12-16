#!/usr/bin/env python3
"""
Flag flicker in a rendered video: small screen regions that jitter from frame to frame (z-fighting,
popping geometry, 2D layers swapping order) while the rest of the picture moves smoothly.

    python3 scripts/check-flicker.py <video.mp4> [--thresh 14] [--min-hits 5] [--window 15] [--captions] [--verbose]

Method (greyscale, half size, 16x16 blocks = 32x32 px at full size):
 1. Spike test per pixel:  acc = |f[n+1] - 2f[n] + f[n-1]|,  vel = |f[n+1] - f[n-1]|,  s = acc - vel.
    Smooth motion and clean steps (a caption swap, a pose snap) give s <= 0; a frame that differs from
    both neighbours while they agree (A/B/A), or per-frame noise like z-fighting, gives s > 0.
    Blocks whose mean s passes --thresh are candidates.
 2. Motion test per candidate: search +-32 px for the best match of the block in frame n-1 and in n+1.
    If either predicts it (mean abs error under --predict), it is something moving fast (a swinging
    arm, a walking man), not flicker. z-fighting makes a new pattern every frame that no shift explains.
 3. Persistence: a block must be hit on at least --min-hits frames, with gaps no longer than --window
    frames, to be reported. Blinks, impact stars and pops are one or two frames and drop out.
Skipped: frames next to a cut or a whole-frame transition (mean change > 18 grey levels), and, unless
--captions, the caption band (60%..80% of the height; 76%..93% for a landscape video).

Prints one line per event (frame range, seconds, screen box in full-size px, hits, peak score).
Exit code 1 when anything is reported.
"""
import argparse
import subprocess
import sys

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

ap = argparse.ArgumentParser()
ap.add_argument('video')
ap.add_argument('--thresh', type=float, default=14.0, help='block mean spike score to be a candidate (grey levels)')
ap.add_argument('--predict', type=float, default=9.0, help='a block a neighbour frame predicts this well (mean abs error) is motion')
ap.add_argument('--recur', type=float, default=6.0, help='mean abs error under which frame n+-2 counts as the same state')
ap.add_argument('--search', type=int, default=16, help='motion search radius in half-size px')
ap.add_argument('--min-hits', type=int, default=5, help='hit frames needed for one region to be reported')
ap.add_argument('--window', type=int, default=15, help='largest frame gap inside one event')
ap.add_argument('--captions', action='store_true', help='also scan the caption band')
ap.add_argument('--verbose', action='store_true', help='also list events that were too short')
args = ap.parse_args()

probe = subprocess.run(
    ['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', args.video],
    capture_output=True, text=True, check=True,
).stdout.strip().split(',')
W0, H0 = int(probe[0]), int(probe[1])
num, den = probe[2].split('/')
FPS = float(num) / float(den)
W, H = W0 // 2, H0 // 2
B = 16
BW, BH = W // B, H // B
SCALE = W0 / W
R = args.search

skip_rows = np.zeros(BH, bool)
if not args.captions:
    # caption band: Shorts (vertical) captions sit at 70% of the height, long-form (landscape) lower thirds at 84%
    lo, hi = (0.60, 0.80) if H0 >= W0 else (0.76, 0.93)
    skip_rows[int(lo * BH): int(hi * BH) + 1] = True


def blocks(a):
    return a[: BH * B, : BW * B].reshape(BH, B, BW, B).mean(axis=(1, 3))


def best_match(block, ref, y, x, r=None):
    """Smallest mean abs error of `block` against `ref` shifted by up to r (default R) px around (y, x)."""
    r = R if r is None else r
    y0, x0 = max(0, y - r), max(0, x - r)
    y1, x1 = min(H, y + B + r), min(W, x + B + r)
    win = sliding_window_view(ref[y0:y1, x0:x1], (B, B))
    return float(np.abs(win - block).mean(axis=(2, 3)).min())


proc = subprocess.Popen(
    ['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', args.video, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    stdout=subprocess.PIPE,
)

frames = []
hits = {}  # (by, bx) -> list of (frame, score)
n = 0
n_cand = 0
while True:
    buf = proc.stdout.read(W * H)
    if len(buf) < W * H:
        break
    frames.append(np.frombuffer(buf, np.uint8).reshape(H, W).astype(np.float32))
    if len(frames) > 5:
        frames.pop(0)
    if len(frames) == 5:
        a2, a, b, c, c2 = frames
        centre = n - 2
        # a cut or a whole-frame transition: most blocks change at zero shift
        if max(np.median(blocks(np.abs(b - a))), np.median(blocks(np.abs(c - b)))) < 10:
            s = blocks(np.abs(c - 2 * b + a) - np.abs(c - a))
            s[skip_rows] = -1e9
            for by, bx in zip(*np.nonzero(s > args.thresh)):
                n_cand += 1
                y, x = int(by) * B, int(bx) * B
                blk = b[y: y + B, x: x + B]
                e1 = min(best_match(blk, a, y, x), best_match(blk, c, y, x))
                if e1 < args.predict:
                    continue  # explained by motion
                # flicker comes back: the block matches frame n-2 or n+2 (A/B/A/B) far better than n-1 / n+1
                e2 = min(best_match(blk, a2, y, x, 2), best_match(blk, c2, y, x, 2))
                if e2 > max(args.recur, 0.45 * e1):
                    continue  # new content each frame (tumbling things, rolling digits): motion, not flicker
                hits.setdefault((int(by), int(bx)), []).append((centre, float(s[by, bx])))
    n += 1
proc.wait()

# group hits: per block, runs of frames with gaps <= window; then join touching blocks whose runs overlap
runs = []  # [by, bx, f0, f1, nframes, peak]
for (by, bx), lst in hits.items():
    lst.sort()
    cur = None
    for fr, sc in lst:
        if cur and fr - cur[3] <= args.window:
            cur[3] = fr
            cur[4] += 1
            cur[5] = max(cur[5], sc)
        else:
            cur = [by, bx, fr, fr, 1, sc]
            runs.append(cur)

parent = list(range(len(runs)))


def find(i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]
        i = parent[i]
    return i


for i in range(len(runs)):
    for j in range(i + 1, len(runs)):
        p, q = runs[i], runs[j]
        if abs(p[0] - q[0]) <= 1 and abs(p[1] - q[1]) <= 1 and p[2] <= q[3] + args.window and q[2] <= p[3] + args.window:
            parent[find(i)] = find(j)

groups = {}
for i, r in enumerate(runs):
    groups.setdefault(find(i), []).append(r)

events = []
for rs in groups.values():
    best = max(r[4] for r in rs)  # the most persistent block decides
    events.append({
        'f0': min(r[2] for r in rs), 'f1': max(r[3] for r in rs),
        'y0': min(r[0] for r in rs), 'y1': max(r[0] for r in rs), 'x0': min(r[1] for r in rs), 'x1': max(r[1] for r in rs),
        'hits': best, 'blocks': len(rs), 'peak': max(r[5] for r in rs),
    })
events.sort(key=lambda e: e['f0'])
report = [e for e in events if e['hits'] >= args.min_hits]


def line(e):
    px = lambda v: int(round(v * B * SCALE))
    x0, x1, y0, y1 = px(e['x0']), px(e['x1'] + 1), px(e['y0']), px(e['y1'] + 1)
    return (
        f"frames {e['f0']}-{e['f1']} ({e['f0'] / FPS:.2f}-{(e['f1'] + 1) / FPS:.2f}s)  "
        f"box x {x0}-{x1} y {y0}-{y1} ({y0 * 100 // H0}-{y1 * 100 // H0}% of height)  "
        f"hit frames {e['hits']}  blocks {e['blocks']}  peak {e['peak']:.0f}"
    )


print(f'{args.video}: {n} frames, {n_cand} candidate blocks, {sum(len(v) for v in hits.values())} unexplained, {len(report)} flicker event(s)')
for e in report:
    print('  FLICKER ' + line(e))
if args.verbose:
    for e in events:
        if e['hits'] < args.min_hits:
            print('  (short) ' + line(e))
sys.exit(1 if report else 0)
