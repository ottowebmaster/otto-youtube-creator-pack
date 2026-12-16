#!/usr/bin/env python3
"""Check an episode's script and shot list before anything is voiced or animated.

Usage: python3 scripts/check-script.py episodes/NNN-slug [--seconds N | --seconds A-B]

Checks, and exits 1 with the offending shots listed when any fails:
  1. Word count: the narration's words against the range for the target length, 3.5 to 4.0 spoken words a
     second (30 s: 105 to 120). The target length is --seconds, else studio.json format.seconds ([min, max]
     or a number), else the timed length of shots.json (sum of durationInFrames / fps), else it is skipped.
  2. Lines: the shot lines joined equal the narration (case, spacing and punctuation ignored).
  3. Transitions (the `transition` of each shot = how we arrive at it):
     - the first shot has none ("none" or missing);
     - at least half of the joins (shots 2..N) are plain cuts ("cut" or "none");
     - no moving transition (whip, push, wipe, zoom, iris, dissolve, match, smash) twice in a row;
     - no moving transition type more than 5 times;
     - the last shot arrives on a cut, a wipe or a dissolve.

The narration in script.md is the fenced block marked `narration`:

    ```narration
    The words the narrator says, exactly.
    ```

If there is no such block, the text under the first heading that starts with "## Narration", up to the next
heading, is used.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WPS = (3.5, 4.0)
CUTS = {'cut', 'none', 'hard', ''}
END_OK = {'cut', 'none', 'hard', 'wipe', 'dissolve', ''}


def words(text):
    return re.findall(r"[a-z0-9]+(?:['’][a-z0-9]+)*", text.lower())


def narration(script):
    m = re.search(r'```narration\s*\n(.*?)\n```', script, re.S)
    if m:
        return m.group(1).strip()
    m = re.search(r'^##\s*Narration[^\n]*\n(.*?)(?=^#|\Z)', script, re.S | re.M)
    if m:
        return re.sub(r'```.*?```', '', m.group(1), flags=re.S).strip()
    return None


def parse_seconds(v):
    if isinstance(v, (int, float)):
        return float(v), float(v)
    if isinstance(v, list) and len(v) == 2:
        return float(v[0]), float(v[1])
    if isinstance(v, str):
        a, _, b = v.partition('-')
        return float(a), float(b or a)
    return None


def main():
    args = sys.argv[1:]
    if not args or args[0].startswith('-'):
        print(__doc__)
        sys.exit(2)
    ep = Path(args[0].rstrip('/'))
    if not ep.exists():
        ep = ROOT / ep
    seconds = None
    if '--seconds' in args:
        seconds = parse_seconds(args[args.index('--seconds') + 1])

    failures = []
    shots = json.loads((ep / 'shots.json').read_text())['shots']
    script_path = ep / 'script.md'
    text = narration(script_path.read_text()) if script_path.exists() else None
    if text is None:
        failures.append(f'{script_path.name}: no narration found (a ```narration fenced block, or a "## Narration" section)')
        text = ' '.join(s.get('line', '') for s in shots)
    n = len(words(text))

    # 1. word count
    source = '--seconds'
    if seconds is None:
        studio = ROOT / 'studio.json'
        if studio.exists():
            fmt = json.loads(studio.read_text()).get('format', {})
            if 'seconds' in fmt:
                seconds, source = parse_seconds(fmt['seconds']), 'studio.json format.seconds'
    if seconds is None and all('durationInFrames' in s for s in shots):
        fps = 30
        studio = ROOT / 'studio.json'
        if studio.exists():
            fps = json.loads(studio.read_text()).get('format', {}).get('fps', 30)
        total = sum(s['durationInFrames'] for s in shots) / fps
        seconds, source = (total, total), f'timed shots.json ({total:.1f} s)'
    if seconds is None:
        print(f'words: {n} (no target length: pass --seconds or set studio.json format.seconds)')
    else:
        lo, hi = round(seconds[0] * WPS[0]), round(seconds[1] * WPS[1])
        ok = lo <= n <= hi
        print(f'words: {n}, range {lo} to {hi} for {seconds[0]:g} to {seconds[1]:g} s ({source})  {"ok" if ok else "FAIL"}')
        if not ok:
            failures.append(f'word count {n} is outside {lo} to {hi}: {"cut" if n > hi else "add"} {abs(n - (hi if n > hi else lo))} words')

    # 2. shot lines joined == narration
    joined = words(' '.join(s.get('line', '') for s in shots))
    want = words(text)
    if joined == want:
        print('lines: the shot lines equal the narration  ok')
    else:
        i = next((k for k in range(min(len(joined), len(want))) if joined[k] != want[k]), min(len(joined), len(want)))
        # which shot holds word i
        acc, where = 0, shots[-1]['id']
        for s in shots:
            acc += len(words(s.get('line', '')))
            if acc > i:
                where = s['id']
                break
        failures.append(
            f'shot {where}: lines differ from the narration at word {i + 1}: lines say "{" ".join(joined[i:i + 6])}", narration says "{" ".join(want[i:i + 6])}"'
        )
        print('lines: FAIL')

    # 3. transitions
    def kind(s):
        return (s.get('transition') or 'none').strip().lower().split()[0] if (s.get('transition') or '').strip() else 'none'

    kinds = [kind(s) for s in shots]
    bad = []
    if kinds and kinds[0] != 'none':
        bad.append(f'shot {shots[0]["id"]}: the first shot has no transition (got "{shots[0].get("transition")}")')
    joins = kinds[1:]
    cuts = sum(1 for k in joins if k in CUTS)
    if joins and cuts * 2 < len(joins):
        moving_ids = [str(s['id']) for s, k in zip(shots[1:], joins) if k not in CUTS]
        bad.append(f'only {cuts} of {len(joins)} joins are cuts (at least half must be); moving joins on shots {", ".join(moving_ids)}')
    for prev, cur, s in zip(kinds[1:], kinds[2:], shots[2:]):
        if prev == cur and cur not in CUTS:
            bad.append(f'shot {s["id"]}: "{cur}" twice in a row')
    counts = {}
    for k in joins:
        if k not in CUTS:
            counts[k] = counts.get(k, 0) + 1
    for k, c in counts.items():
        if c > 5:
            ids = [str(s['id']) for s, kk in zip(shots[1:], joins) if kk == k]
            bad.append(f'"{k}" used {c} times (at most 5): shots {", ".join(ids)}')
    if len(kinds) > 1 and kinds[-1] not in END_OK:
        bad.append(f'shot {shots[-1]["id"]}: the last shot must arrive on a cut, wipe or dissolve (got "{shots[-1].get("transition")}")')
    print(f'transitions: {cuts} of {len(joins)} joins are cuts, moving: {counts or "none"}  {"ok" if not bad else "FAIL"}')
    failures += bad

    if failures:
        print('\nFAIL')
        for f in failures:
            print(f'  - {f}')
        sys.exit(1)
    print('\nAll checks pass.')


if __name__ == '__main__':
    main()
