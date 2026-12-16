#!/usr/bin/env bash
# Contact sheets of a whole video, for reading motion at a glance.
#
#   scripts/motion-sheets.sh <video.mp4> <outdir> [fps=6] [shots.json]
#
# <outdir>/sheet_001.png ...  6 columns x 4 rows of 300 px wide tiles (landscape: 4 x 6 of 480 px), sampled at [fps] (default 6),
#                             each tile stamped with its frame number and time.
# <outdir>/cuts_001.png ...   only with a shots.json: one row per shot, the first 3 and last 3 frames
#                             of the shot (startFrame / durationInFrames), labelled with the shot id,
#                             8 shots per sheet. This is where pops, jumps and bad joins show.
set -euo pipefail

if [ $# -lt 2 ]; then
  sed -n '2,12p' "$0"
  exit 2
fi
VIDEO="$1"
OUT="$2"
FPS="${3:-6}"
SHOTS="${4:-}"
mkdir -p "$OUT"
rm -f "$OUT"/sheet_*.png "$OUT"/cuts_*.png

SRC_FPS=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$VIDEO")

python3 - "$VIDEO" "$OUT" "$FPS" "$SRC_FPS" "$SHOTS" <<'PY'
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

video, out, fps, src_fps, shots = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4], sys.argv[5]
num, den = src_fps.strip().strip(',').split('/')
SRC = float(num) / float(den)
probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video],
                       capture_output=True, text=True, check=True).stdout.strip().strip(',').split(',')
W0, H0 = int(probe[0]), int(probe[1])
# vertical Shorts: 6 x 4 tiles 300 px wide; landscape (long-form): 4 x 6 tiles 480 px wide. 24 tiles a sheet either way.
TW, COLS, ROWS = (300, 6, 4) if H0 >= W0 else (480, 4, 6)
TH = round(TW * H0 / W0)


def font(size):
    for p in ['/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Helvetica.ttc', '/Library/Fonts/Arial.ttf']:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


F = font(18)


def stamp(img, text):
    d = ImageDraw.Draw(img)
    w = d.textlength(text, font=F)
    d.rectangle([0, 0, w + 10, 26], fill=(20, 26, 46))
    d.text((5, 3), text, fill=(255, 210, 63), font=F)


def read_frames(want):
    """Stream the video once at tile size; return {frame_no: Image} for the frame numbers in `want`."""
    want = set(want)
    p = subprocess.Popen(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', video, '-vf', f'scale={TW}:{TH}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         stdout=subprocess.PIPE)
    size = TW * TH * 3
    got, n = {}, 0
    while True:
        buf = p.stdout.read(size)
        if len(buf) < size:
            break
        if n in want:
            got[n] = Image.frombytes('RGB', (TW, TH), buf)
        n += 1
    p.wait()
    return got, n


def save_sheet(tiles, path, cols, rows):
    sheet = Image.new('RGB', (cols * TW, rows * TH), (12, 14, 24))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * TW, (i // cols) * TH))
    sheet.save(path)


# --- whole-video sheets: every (SRC/fps)-th frame
step = max(1, round(SRC / fps))
frames_n = int(subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', video],
                              capture_output=True, text=True, check=True).stdout.strip().strip(',') or 0)
got, total = read_frames(range(0, max(frames_n, 1) + step, step))
nums = sorted(got)
per = COLS * ROWS
for k in range(0, len(nums), per):
    tiles = []
    for n in nums[k:k + per]:
        im = got[n]
        stamp(im, f'f{n}  {n / SRC:.2f}s')
        tiles.append(im)
    save_sheet(tiles, os.path.join(out, f'sheet_{k // per + 1:03d}.png'), COLS, ROWS)
print(f'{(len(nums) + per - 1) // per} sheet(s), {len(nums)} tiles every {step} frames of {total} -> {out}/sheet_*.png')
del got

# --- cuts sheets
if shots:
    data = json.load(open(shots))
    lst = data['shots'] if isinstance(data, dict) else data
    rows = []
    for s in lst:
        if 'startFrame' not in s or 'durationInFrames' not in s:
            continue
        a, d = int(s['startFrame']), int(s['durationInFrames'])
        fr = [a, a + 1, a + 2, a + d - 3, a + d - 2, a + d - 1]
        rows.append((s.get('id', '?'), s.get('transition', ''), fr))
    want = sorted({f for _, _, fr in rows for f in fr})
    got, _ = read_frames(want)
    SH = 8
    for k in range(0, len(rows), SH):
        tiles = []
        for sid, tr, fr in rows[k:k + SH]:
            for j, f in enumerate(fr):
                im = got.get(f, Image.new('RGB', (TW, TH), (60, 0, 0))).copy()
                label = f'S{sid} f{f}' + (f'  {tr.split(":")[0]}' if j == 0 and tr else '') + ('  END' if j == 3 else '')
                stamp(im, label)
                tiles.append(im)
        save_sheet(tiles, os.path.join(out, f'cuts_{k // SH + 1:03d}.png'), 6, min(SH, len(rows) - k))
    print(f'{(len(rows) + SH - 1) // SH} cuts sheet(s), {len(rows)} shots -> {out}/cuts_*.png')
PY
