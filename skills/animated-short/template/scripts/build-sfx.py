#!/usr/bin/env python3
"""build-sfx.py: turn an episode's sound plan into a playable sfx.json, processed audio files and a limits report.

You (the director/assembler) write <episode>/sfx-plan.json: a list of cues. This script resolves every cue to a
real audio file, converts / levels / trims it, places it on the right frame using shots.json, writes sfx.json
in the format the Remotion SfxLayer component reads, and writes sound.md with every cue plus a pass/fail check of
the sound limits. It exits with code 1 if any limit fails (files are still written so you can look).

Usage (run from the project root):
  python3 scripts/build-sfx.py episodes/001-my-episode
  python3 scripts/build-sfx.py episodes/001-my-episode --vo-volume 0.93 --target-lufs -14
  python3 scripts/build-sfx.py episodes/001-my-episode --no-sim        # skip the offline loudness simulation
  python3 scripts/build-sfx.py episodes/001-my-episode --no-process    # reuse already processed files

Inputs : <episode>/sfx-plan.json, <episode>/shots.json (needs startFrame/durationInFrames: run align-words.py first),
         optional <episode>/audio/vo.(mp3|wav|m4a), optional <root>/studio.json (key "sound.limits")
Sources: a cue's "sound" is a file path, or a file name looked up in <episode>/audio/sfx/ then public/sfx/, or a
         kit sound name (whoosh_short_a), a name prefix (whoosh_short) or a category (whoosh) from public/sfx/kit/
         (made by sfx-kit.py; generated automatically if missing). A prefix or category picks the least-used take.
Writes : public/eNNN/sfx/*.(mp3|wav)   processed copies (spots peak-normalised to -3 dBFS, beds to -26 dBFS RMS,
                                       peak-limited at 0.89, stereo 48 kHz)
         <episode>/sfx.json            cues in absolute frames
         <episode>/sound.md            every cue, source, volume, limits check, plays per file, mix simulation
         (eNNN is "e" plus the leading digits of the episode folder name)

Plan cue fields:
  shot    shot id (int), or "a-b" for an ambience bed that spans shots a to b
  at      local frame inside the shot (int, may be negative), or "transition" (just before the shot starts),
          "start" or "end". Default: ambience "start", others "start".
  layer   ambience | spot | transition | hit
  sound   file path / file name / kit name / kit prefix / kit category. null = deliberately no sound (give a note).
  volume  0..1 (default 0.08 ambience, 0.3 spot and transition, 0.9 hit)
  note    what the viewer sees or why (becomes "purpose" in sfx.json and "action" in sound.md)
  optional: trim (seconds into the file to start from), hit (seconds into the file where the transient is, so it lands
  exactly on the "at" frame), dur (seconds to play), fadeIn, fadeOut (seconds), norm ("peak" or "rms"), group (name
  of the repeated action, for the repeat-take rule)

Limits (defaults below; override any key in studio.json under "sound.limits", set a key to null to switch it off).
Python 3.9+, numpy only for the mix simulation, ffmpeg/ffprobe on PATH.
"""
import argparse
import collections
import json
import math
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

# ================================================================ CONFIG: sound limits (defaults)
LIMITS = {
    'max_plays_per_file': 3,          # no file more than this many plays
    'max_whooshes': 'auto',           # auto = min(6, max(2, round(shots/5))): transition cues (and files named whoosh/swoosh) at most this many ...
    'min_whoosh_files': 3,            # ... from at least this many different files (only applies once there are 3 or more whooshes)
    'min_spot_gap_frames': 12,        # spots (and the hit) at least this far apart (12 frames = 0.4 s at 30 fps)
    'max_overlap': 2,                 # at most this many non-ambience sounds playing at once
    'hit_count': 1,                   # exactly this many cues on layer "hit" (null to skip)
    'hit_max_volume': 0.9,            # the hit may go up to this
    'other_max_volume': 0.5,          # nothing else above this
    'ambience_min': 0.06,             # ambience volume range
    'ambience_max': 0.12,
    'spot_min': 0.15,                 # spot volume range (upper bound is other_max_volume); 0.15 to 0.2 suits a spot that lands on a spoken word
    'min_ambience_only_shots': 'auto',  # auto = max(1, round(shots/6)): shots that carry ambience only
    'repeat_max_same': 2,             # a repeated action in one shot: at most this many sounds ...
    'repeat_min_takes': 3,            # ... or at least this many different files
    'quiet_shots': [],                # shot ids that must have no spot/transition/hit (the shot before the turn)
    'require_transition_sound': True, # every moving transition has a cue, or a cue with sound null and a note
    'mix_true_peak_max_db': -1.0,     # simulated mix: sample peak under 1.0 and true peak at most this (null switches the mix_peak rule off)
    'masking_margin_db': 6,           # a spot or transition counts as masking when it is within this many dB of the voice in a 100 ms window
    'masking_max_pct': 5,             # up to this % of voiced windows: fine
    'masking_accept_pct': 20,         # up to this %, and no run longer than masking_long_run_windows: acceptable (short spots under continuous speech)
    'masking_long_run_windows': 4,    # a run of this many windows (0.4 s) near the voice level means act
}
BED_RMS_DB = -26.0       # ambience beds are levelled to this RMS before the plan volume applies
SPOT_PEAK_DB = -3.0      # other sounds are levelled to this peak
CONT_RMS_DB = -18.0      # sounds with norm "rms" (continuous sounds such as footsteps or a rattle)
LIMITER = 0.89
DEFAULT_VOLUME = {'ambience': 0.08, 'spot': 0.3, 'transition': 0.3, 'hit': 0.9}
TRANSITION_LEAD_FRAMES = 2
AMBIENCE_PAD_IN, AMBIENCE_PAD_OUT = 4, 8      # frames a bed starts before / ends after its shots (crossfade)
STILL_TRANSITIONS = ('none', 'cut', '', None)
AUDIO_EXT = ('.wav', '.mp3', '.m4a', '.aac', '.ogg', '.flac', '.aif', '.aiff')


def die(msg, code=1):
    print('build-sfx: ' + msg, file=sys.stderr)
    sys.exit(code)


def need_ffmpeg():
    missing = [t for t in ('ffmpeg', 'ffprobe') if not shutil.which(t)]
    if missing:
        hint = {'Darwin': 'brew install ffmpeg', 'Windows': 'winget install Gyan.FFmpeg  (or: choco install ffmpeg)'}.get(
            platform.system(), 'sudo apt install ffmpeg  (or your distribution\'s package manager)')
        die('%s not found on PATH. Install it with: %s' % (' and '.join(missing), hint))


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def probe_duration(p):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(p)])
    try:
        return float(r.stdout.strip())
    except ValueError:
        die('ffprobe could not read %s: %s' % (p, r.stderr.strip()))


def vol_stats(p, t=None):
    """(max_volume dB, mean_volume dB) from ffmpeg volumedetect."""
    cmd = ['ffmpeg', '-nostats', '-i', str(p)] + (['-t', str(t)] if t else []) + ['-af', 'volumedetect', '-f', 'null', '-']
    err = run(cmd).stderr
    mx = re.search(r'max_volume:\s*(-?[\d.]+|-inf) dB', err)
    mn = re.search(r'mean_volume:\s*(-?[\d.]+|-inf) dB', err)
    if not mx or not mn:
        die('could not measure %s' % p)
    f = lambda m: -90.0 if m.group(1) == '-inf' else float(m.group(1))
    return f(mx), f(mn)


def rel(p, root):
    try:
        return Path(p).resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return Path(p).name


# ================================================================ sound resolution
class Resolver:
    def __init__(self, root, ep, kit_dir):
        self.root, self.ep, self.kit_dir = root, ep, kit_dir
        self.user_dirs = [ep / 'audio' / 'sfx', root / 'public' / 'sfx']
        self.kit = None
        self.plays = collections.Counter()

    def load_kit(self):
        if self.kit is not None:
            return self.kit
        idx = self.kit_dir / 'kit.json'
        if not idx.exists():
            script = Path(__file__).resolve().parent / 'sfx-kit.py'
            if not script.exists():
                die('the sound kit is missing (%s) and sfx-kit.py was not found next to this script' % idx)
            print('kit not found: generating it with sfx-kit.py (offline, deterministic)')
            r = run([sys.executable, str(script), '--out', str(self.kit_dir)])
            if r.returncode != 0:
                die('sfx-kit.py failed: ' + r.stderr.strip())
        self.kit = json.loads(idx.read_text(encoding='utf-8'))['sounds']
        return self.kit

    def find_user(self, s):
        cands = []
        p = Path(s)
        if p.is_absolute():
            cands.append(p)
        else:
            cands += [Path.cwd() / p, self.root / p, self.ep / p]
        for c in cands:
            if c.is_file():
                return c
        for d in self.user_dirs:
            if not d.is_dir():
                continue
            if (d / s).is_file():
                return d / s
            for ext in AUDIO_EXT:
                if (d / (s + ext)).is_file():
                    return d / (s + ext)
        return None

    def resolve(self, s):
        """Returns (path, source_label, key) for a sound string; kit categories rotate by least use."""
        if not isinstance(s, str) or not s.strip():
            die('a cue has an empty "sound"')
        s = s.strip()
        u = self.find_user(s)
        if u is not None:
            return u, 'user: ' + rel(u, self.root), str(u.resolve())
        kit = self.load_kit()
        exact = [k for k in kit if k['name'] == s]
        cands = exact or [k for k in kit if k['name'].startswith(s)] or [k for k in kit if k['category'] == s]
        if not cands:
            names = sorted(set(k['category'] for k in kit))
            die('cannot resolve sound "%s": not a file in %s, not a kit name, prefix or category (categories: %s)' % (
                s, ' or '.join(rel(d, self.root) for d in self.user_dirs), ', '.join(names)))
        pick = min(cands, key=lambda k: (self.plays[k['name']], k['name']))
        self.plays[pick['name']] += 1
        return self.kit_dir / pick['file'], 'kit: ' + pick['name'], 'kit:' + pick['name']


# ================================================================ plan parsing and placement
def parse_shot_ref(ref, shots_by_id):
    if isinstance(ref, int):
        ids = [ref]
    else:
        m = re.fullmatch(r'\s*(\d+)\s*(?:-\s*(\d+))?\s*', str(ref))
        if not m:
            die('bad "shot" value %r (use an id like 7 or a range like "4-6")' % (ref,))
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        ids = [i for i in shots_by_id if a <= i <= b]
        if not ids:
            die('shot range %r matches no shots' % (ref,))
    for i in ids:
        if i not in shots_by_id:
            die('plan refers to shot %s which is not in shots.json' % i)
    return ids


def main():
    ap = argparse.ArgumentParser(
        description='Resolve a sound plan (sfx-plan.json) into processed audio, sfx.json (for the Remotion SfxLayer) and sound.md '
                    '(every cue plus a pass/fail check of the sound limits). Exits 1 if a limit fails.',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog='Run from the project root. Limits default to the block at the top of this script; override with studio.json "sound.limits".')
    ap.add_argument('episode', help='episode folder (contains shots.json and sfx-plan.json)')
    ap.add_argument('--root', default='.', help='project root holding public/ and studio.json (default: current folder)')
    ap.add_argument('--fps', type=int, default=None, help='frames per second (default: studio.json "fps", else 30)')
    ap.add_argument('--vo-volume', type=float, default=1.0, help='voiceover volume used in the mix simulation (default 1.0)')
    ap.add_argument('--target-lufs', type=float, default=None, help='integrated loudness of the finished mix (default: studio.json sound.targetLufs, else -16)')
    ap.add_argument('--no-sim', action='store_true', help='skip the offline mix and loudness simulation')
    ap.add_argument('--no-process', action='store_true', help='do not re-encode sounds; reuse files already in public/eNNN/sfx/')
    ap.add_argument('--kit-dir', default=None, help='kit folder (default <root>/public/sfx/kit)')
    args = ap.parse_args()

    need_ffmpeg()
    root = Path(args.root)
    ep = Path(args.episode)
    if not ep.is_dir():
        die('episode folder %s not found' % ep)
    studio = {}
    if (root / 'studio.json').exists():
        studio = json.loads((root / 'studio.json').read_text(encoding='utf-8'))
    limits = dict(LIMITS)
    over = studio.get('sound.limits') or (studio.get('sound') or {}).get('limits') or {}
    for k, v in over.items():
        if k not in limits:
            print('build-sfx: warning: unknown limit "%s" in studio.json sound.limits (known: %s)' % (k, ', '.join(sorted(limits))), file=sys.stderr)
        limits[k] = v
    fps = args.fps or studio.get('fps') or 30
    target_lufs = args.target_lufs if args.target_lufs is not None else float(studio.get('sound.targetLufs', (studio.get('sound') or {}).get('targetLufs', -16.0)))

    shots_doc = json.loads((ep / 'shots.json').read_text(encoding='utf-8'))
    shots_list = shots_doc['shots'] if isinstance(shots_doc, dict) else shots_doc
    shots = {}
    for i, s in enumerate(shots_list):
        if 'startFrame' not in s or 'durationInFrames' not in s:
            die('shots.json has no startFrame/durationInFrames for shot %s: run scripts/align-words.py first' % s.get('id', i + 1))
        shots[int(s.get('id', i + 1))] = s
    total = max(s['startFrame'] + s['durationInFrames'] for s in shots.values())
    rnd = lambda x: int(x + 0.5)
    if limits.get('min_ambience_only_shots') == 'auto':
        limits['min_ambience_only_shots'] = max(1, rnd(len(shots) / 6.0))
    if limits.get('max_whooshes') == 'auto':
        limits['max_whooshes'] = min(6, max(2, rnd(len(shots) / 5.0)))
    plan_path = ep / 'sfx-plan.json'
    if not plan_path.exists():
        die('%s not found. Write a list of cues; see the docstring of this script or references/audio-tools.md' % plan_path)
    plan = json.loads(plan_path.read_text(encoding='utf-8'))
    cues_in = plan['cues'] if isinstance(plan, dict) else plan
    if not isinstance(cues_in, list) or not cues_in:
        die('sfx-plan.json must be a non-empty list of cues')

    num = re.match(r'\d+', ep.resolve().name)
    ep_key = 'e' + (num.group(0) if num else re.sub(r'\W+', '', ep.resolve().name)[:12])
    out_dir = root / 'public' / ep_key / 'sfx'
    kit_dir = Path(args.kit_dir) if args.kit_dir else root / 'public' / 'sfx' / 'kit'
    res = Resolver(root, ep, kit_dir)
    have_lame = 'libmp3lame' in run(['ffmpeg', '-hide_banner', '-encoders']).stdout
    ext = '.mp3' if have_lame else '.wav'

    # ---------------------------------------------------------- resolve and place cues
    cues, silent_transitions = [], []
    for ci, c in enumerate(cues_in):
        layer = c.get('layer')
        if layer not in DEFAULT_VOLUME:
            die('cue %d: "layer" must be one of ambience, spot, transition, hit (got %r)' % (ci + 1, layer))
        ids = parse_shot_ref(c.get('shot'), shots)
        first, last = shots[ids[0]], shots[ids[-1]]
        if layer != 'ambience' and len(ids) != 1:
            die('cue %d: only ambience cues may span several shots' % (ci + 1))
        note = c.get('note', '')
        if c.get('sound') is None:
            if layer == 'transition':
                silent_transitions.append((ids[0], note))
                continue
            die('cue %d: "sound" is null (only allowed on a transition cue, to state why there is no sound)' % (ci + 1))
        path, label, key = res.resolve(c['sound'])
        at = c.get('at', 'start')
        s0 = first['startFrame']
        if layer == 'ambience':
            if isinstance(at, int):
                a = s0 + at
            elif s0 == 0:
                a = 0
            else:
                a = max(0, s0 - AMBIENCE_PAD_IN)
            b = total if ids[-1] == max(shots) else min(total, last['startFrame'] + last['durationInFrames'] + AMBIENCE_PAD_OUT)
            action, startf = a, a
            span_frames = max(2, b - a)
        else:
            if at == 'transition':
                action, lead = s0, TRANSITION_LEAD_FRAMES
            elif at == 'start':
                action, lead = s0, 0
            elif at == 'end':
                action, lead = s0 + first['durationInFrames'] - 1, 0
            elif isinstance(at, int):
                action, lead = s0 + at, 0
            else:
                die('cue %d: bad "at" value %r' % (ci + 1, at))
            startf = action - lead
            span_frames = None
        trim = float(c.get('trim', 0.0))
        hit = c.get('hit')
        if hit is not None:
            startf = action - int(round((float(hit) - trim) * fps))
        if startf < 0:  # would start before the video: skip into the file instead
            trim += -startf / fps
            startf = 0
        vol = float(c.get('volume', DEFAULT_VOLUME[layer]))
        cues.append(dict(idx=ci, shot=c.get('shot'), shot_ids=ids, layer=layer, path=path, label=label, key=key, vol=vol, note=note,
                         startFrame=startf, action=action, trim=trim, dur=c.get('dur'), span_frames=span_frames,
                         fi=c.get('fadeIn'), fo=c.get('fadeOut'), norm=c.get('norm'), group=c.get('group'), sound=c['sound']))

    # ---------------------------------------------------------- process files (level, limit, convert)
    out_dir.mkdir(parents=True, exist_ok=True)
    src_dur = {}
    for c in cues:
        if c['key'] not in src_dur:
            src_dur[c['key']] = probe_duration(c['path'])
    groups = collections.OrderedDict()  # (key, mode, loop) -> dict
    for c in cues:
        d = src_dur[c['key']]
        if c['layer'] == 'ambience':
            want = c['span_frames'] / fps
            loop = c['trim'] + want > d + 0.05
        else:
            want = c['dur'] if c['dur'] is not None else min(max(0.05, d - c['trim']), 8.0)
            loop = False
        mode = c['norm'] or ('rms' if c['layer'] == 'ambience' else 'peak')
        if mode not in ('peak', 'rms'):
            die('"norm" must be peak or rms')
        c['mode'], c['loop'], c['want'] = mode, loop, want
        g = groups.setdefault((c['key'], mode, loop), dict(path=c['path'], need=0.0, name=None,
                                                           target=BED_RMS_DB if c['layer'] == 'ambience' else CONT_RMS_DB))
        g['need'] = max(g['need'], c['trim'] + want)
    used_names = set()
    for (key, mode, loop), g in groups.items():
        stem = re.sub(r'[^A-Za-z0-9_-]+', '_', g['path'].stem).strip('_') or 'sound'
        name, n = stem, 1
        while name in used_names:
            n += 1
            name = '%s_%d' % (stem, n)
        if loop and not name.endswith('_loop'):
            name += '_loop'
        used_names.add(name)
        g['name'] = name + ext
        g['gain'] = None
        if not args.no_process:
            mx, mean = vol_stats(g['path'])
            gain = (g['target'] - mean) if mode == 'rms' else (SPOT_PEAK_DB - mx)
            gain = max(-20.0, min(30.0, gain))
            g['gain'] = round(gain, 1)
            cmd = ['ffmpeg', '-v', 'error', '-y']
            if loop:
                cmd += ['-stream_loop', '-1']
            cmd += ['-i', str(g['path']), '-t', '%.3f' % (g['need'] + 0.2 if not loop else g['need'] + 0.05),
                    '-af', 'volume=%.1fdB,alimiter=limit=%s:attack=3:release=60:level=disabled' % (gain, LIMITER),
                    '-ac', '2', '-ar', '48000']
            cmd += ['-c:a', 'libmp3lame', '-b:a', '160k'] if have_lame else ['-c:a', 'pcm_s16le']
            cmd.append(str(out_dir / g['name']))
            r = run(cmd)
            if r.returncode != 0:
                die('ffmpeg failed on %s: %s' % (g['path'], r.stderr.strip()))
        elif not (out_dir / g['name']).exists():
            die('--no-process but %s does not exist' % (out_dir / g['name']))

    keep = set(g['name'] for g in groups.values())
    for f in sorted(out_dir.iterdir()):
        if f.is_file() and f.suffix.lower() in AUDIO_EXT and f.name not in keep:
            f.unlink()
            print('removed stale file %s (not used by the current plan)' % f.name)

    # ---------------------------------------------------------- final cue records (sfx.json)
    effects = []
    for c in sorted(cues, key=lambda c: (c['startFrame'], c['idx'])):
        g = groups[(c['key'], c['mode'], c['loop'])]
        fdur = probe_duration(out_dir / g['name']) if not args.no_process else g['need']
        avail = max(0.05, fdur - c['trim'])
        dur = min(c['want'], avail)
        notes = []
        end_frame_cap = (total - c['startFrame']) / fps
        if dur > end_frame_cap:
            dur = max(2 / fps, end_frame_cap)
            notes.append('cut at the end of the video')
        if c['layer'] == 'ambience':
            fi = c['fi'] if c['fi'] is not None else (0.1 if c['startFrame'] == 0 else 0.3)
            fo = c['fo'] if c['fo'] is not None else (0.5 if c['startFrame'] / fps + dur >= total / fps - 0.1 else 0.3)
        else:
            fi = c['fi'] if c['fi'] is not None else 0.0
            fo = c['fo'] if c['fo'] is not None else 0.05
        c['dur_s'], c['fi_s'], c['fo_s'], c['file'] = round(dur, 3), fi, fo, g['name']
        effects.append(dict(id=len(effects) + 1, file=g['name'], startSeconds=round(c['startFrame'] / fps, 2), startFrame=c['startFrame'],
                            actionFrame=c['action'], volume=round(c['vol'], 3), layer=c['layer'], shot=c['shot'],
                            purpose=c['note'] or c['sound'], trimStartSeconds=round(c['trim'], 3), durationSeconds=round(dur, 3),
                            fadeInSeconds=fi, fadeOutSeconds=fo))
        c['id'] = effects[-1]['id']
    ordered = sorted(cues, key=lambda c: c['id'])
    sfx = {'episode': ep.resolve().name, 'fps': fps, 'srcDir': '%s/sfx' % ep_key,
           'note': 'start frames are absolute episode frames; voiceover is separate; actionFrame is the on-screen action the sound marks',
           'effects': effects}
    (ep / 'sfx.json').write_text(json.dumps(sfx, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')

    # ---------------------------------------------------------- limits check
    L = limits
    res_checks = []

    def check(rid, name, ok, detail):
        res_checks.append((rid, name, ok, detail))

    def on(key):
        return L.get(key) is not None

    end_of = lambda c: c['startFrame'] + int(round(c['dur_s'] * fps))
    plays = collections.Counter()
    for c in cues:
        plays[c['key']] += 1
    fname = {c['key']: (c['label'].split(': ', 1)[1] if c['label'].startswith('kit') else Path(c['path']).name) for c in cues}
    if on('max_plays_per_file'):
        top = [(fname[k], n) for k, n in plays.most_common() if n > L['max_plays_per_file']]
        check('plays_per_file', 'No file more than %d plays' % L['max_plays_per_file'], not top,
              ('over: ' + ', '.join('%s x%d' % t for t in top)) if top else 'max %d (%s)' % (plays.most_common(1)[0][1], fname[plays.most_common(1)[0][0]]))
    if on('max_whooshes'):
        wh = [c for c in cues if c['layer'] == 'transition' or re.search(r'whoosh|swoosh', fname[c['key']], re.I)]
        wf = set(c['key'] for c in wh)
        need_files = (L['min_whoosh_files'] or 0) if len(wh) >= 3 else 0
        check('whooshes', 'Whooshes at most %d, from at least %d files (once there are 3 or more)' % (L['max_whooshes'], L['min_whoosh_files'] or 0),
              len(wh) <= L['max_whooshes'] and len(wf) >= need_files, '%d whooshes from %d files' % (len(wh), len(wf)))
    if on('min_spot_gap_frames'):
        sp = sorted([c for c in cues if c['layer'] in ('spot', 'hit')], key=lambda c: c['action'])
        bad = [(a['id'], b['id'], b['action'] - a['action']) for a, b in zip(sp, sp[1:]) if b['action'] - a['action'] < L['min_spot_gap_frames']]
        check('spot_gap', 'Spots at least %d frames apart' % L['min_spot_gap_frames'], not bad,
              ('too close (cue ids, gap in frames): ' + ', '.join('%d/%d: %d' % t for t in bad)) if bad else 'closest gap %s frames' % (
                  min([b['action'] - a['action'] for a, b in zip(sp, sp[1:])] or ['n/a'])))
    if on('max_overlap'):
        ev = []
        for c in cues:
            if c['layer'] != 'ambience':
                ev += [(c['startFrame'], 1), (end_of(c), -1)]
        cur = peak = at_f = 0
        for f, d in sorted(ev, key=lambda e: (e[0], e[1])):
            cur += d
            if cur > peak:
                peak, at_f = cur, f
        check('overlap', 'At most %d sounds at once over the ambience' % L['max_overlap'], peak <= L['max_overlap'],
              'max %d at once (frame %d)' % (peak, at_f))
    shot_of = lambda f: next((i for i, s in sorted(shots.items()) if s['startFrame'] <= f < s['startFrame'] + s['durationInFrames']), None)
    if on('min_ambience_only_shots'):
        busy = set(shot_of(c['action']) for c in cues if c['layer'] != 'ambience')
        quiet = [i for i in sorted(shots) if i not in busy]
        check('ambience_only_shots', 'At least %d shots carry ambience only' % L['min_ambience_only_shots'], len(quiet) >= L['min_ambience_only_shots'],
              '%d shots: %s' % (len(quiet), quiet))
    if on('hit_count'):
        hits = [c for c in cues if c['layer'] == 'hit']
        check('hit', 'Exactly %d big hit, up to %s' % (L['hit_count'], L['hit_max_volume']),
              len(hits) == L['hit_count'] and all(c['vol'] <= L['hit_max_volume'] + 1e-9 for c in hits),
              '%d hit(s): %s' % (len(hits), ', '.join('%s at %.2f (shot %s)' % (fname[c['key']], c['vol'], c['shot']) for c in hits) or 'none'))
    if on('other_max_volume'):
        oth = [c for c in cues if c['layer'] != 'hit']
        mx = max(oth, key=lambda c: c['vol']) if oth else None
        check('other_max_volume', 'Nothing else above %s' % L['other_max_volume'], not mx or mx['vol'] <= L['other_max_volume'] + 1e-9,
              'loudest other: %.2f (%s)' % (mx['vol'], fname[mx['key']]) if mx else 'none')
    if on('ambience_min'):
        am = [c for c in cues if c['layer'] == 'ambience']
        bad = [c for c in am if not (L['ambience_min'] - 1e-9 <= c['vol'] <= L['ambience_max'] + 1e-9)]
        check('ambience_volume', 'Ambience volume %s to %s' % (L['ambience_min'], L['ambience_max']), not bad,
              ('out of range: ' + ', '.join('cue %d at %.2f' % (c['id'], c['vol']) for c in bad)) if bad else
              ('beds %.2f to %.2f' % (min(c['vol'] for c in am), max(c['vol'] for c in am)) if am else 'no beds'))
    if on('spot_min'):
        sp = [c for c in cues if c['layer'] == 'spot']
        bad = [c for c in sp if not (L['spot_min'] - 1e-9 <= c['vol'] <= (L.get('other_max_volume') or 1.0) + 1e-9)]
        check('spot_volume', 'Spot volume %s to %s' % (L['spot_min'], L.get('other_max_volume')), not bad,
              ('out of range: ' + ', '.join('cue %d at %.2f' % (c['id'], c['vol']) for c in bad)) if bad else
              ('spots %.2f to %.2f' % (min(c['vol'] for c in sp), max(c['vol'] for c in sp)) if sp else 'no spots'))
    if on('repeat_max_same'):
        grp = collections.defaultdict(list)
        for c in cues:
            if c['layer'] == 'spot':
                stem = re.sub(r'([_-]?[a-z]|[_-]?\d+)$', '', Path(fname[c['key']]).stem) or fname[c['key']]
                grp[(shot_of(c['action']), c['group'] or stem)].append(c)
        bad = []
        for (sh, g), cs in grp.items():
            nfiles = len(set(c['key'] for c in cs))
            if len(cs) > L['repeat_max_same'] and nfiles < L['repeat_min_takes']:
                bad.append('shot %s "%s": %d sounds, %d files' % (sh, g, len(cs), nfiles))
        check('repeated_action', 'Repeated action: at most %d sounds or at least %d takes' % (L['repeat_max_same'], L['repeat_min_takes']), not bad,
              '; '.join(bad) if bad else 'no repeated action breaks the rule')
    last_end = max(end_of(c) for c in cues)
    check('final_sound', 'Final sound finishes before the cut', last_end <= total, 'last effect ends frame %d, episode ends %d' % (last_end, total))
    if L.get('quiet_shots'):
        loud = [i for i in L['quiet_shots'] if any(shot_of(c['action']) == i for c in cues if c['layer'] != 'ambience')]
        check('quiet_shots', 'Quiet shots %s have only ambience' % L['quiet_shots'], not loud, ('sounds in shots %s' % loud) if loud else 'ok')
    if on('require_transition_sound') and L['require_transition_sound']:
        moving = [i for i, s in sorted(shots.items()) if s.get('transition') not in STILL_TRANSITIONS]
        have = set(c['shot_ids'][0] for c in cues if c['layer'] == 'transition')
        stated = {i: n for i, n in silent_transitions}
        missing = [i for i in moving if i not in have and i not in stated]
        unexplained = [i for i, n in stated.items() if not n]
        check('transition_sound', 'Every moving transition has a sound or a stated reason', not missing and not unexplained,
              'sound on %s; deliberately none on %s; unexplained: %s' % (sorted(have), sorted(stated), missing + unexplained))

    # ---------------------------------------------------------- mix simulation
    args.target_lufs = target_lufs
    sim_md, sim_console, sim_info = simulate(args, ep, out_dir, effects, ordered, shots, fps, total, L, root) if not args.no_sim else (['Skipped (--no-sim).'], '', {})
    if sim_info and L.get('mix_true_peak_max_db') is not None:
        tpmax = L['mix_true_peak_max_db']
        ok = sim_info['peak'] < 1.0 and sim_info['tp'] <= tpmax
        who = ', '.join('cue %d (%s, vol %.2f, %s)' % (c[0], c[3], c[4], c[5]) for c in sim_info['cues'][:4]) or 'no effects'
        need = max(0.0, sim_info['tp'] - tpmax)
        detail = 'sample peak %.3f, true peak %.1f dBTP (limit: sample peak under 1.0 and true peak at most %s dBTP)' % (sim_info['peak'], sim_info['tp'], tpmax)
        if not ok:
            detail += '; peak at %.2f s in shot %s, voice %.2f plus %s. Fix: lower those cues (or the voiceover volume) by about %.1f dB, or move them off the loud word' % (
                sim_info['time'], sim_info['shot'], sim_info['voice_at_peak'], who, need + 0.1)
        res_checks.append(('mix_peak', 'Mixed peak under 1.0 and true peak at most %s dBTP' % tpmax, ok, detail))

    # ---------------------------------------------------------- sound.md
    md = ['# Sound report: %s' % ep.resolve().name, '',
          'Plan: `%s`. Built by `build-sfx.py`: %d cues, %d frames at %d fps. Processed files are in `public/%s/sfx/`; the plan data is `sfx.json`. No music. '
          '**Nobody has listened to this mix.** Counts, timings and levels are checked by script and by an offline simulation, not by ear. '
          'Beds are levelled to about %d dBFS RMS before the volume setting, other sounds are peak-normalised to %d dBFS, everything goes through a peak limiter at %s.' % (
              rel(plan_path, root), len(cues), total, fps, ep_key, BED_RMS_DB, SPOT_PEAK_DB, LIMITER), '',
          '## Limit checks', '', 'Limits scale with length: %d shots give at least %s ambience-only shots and at most %s whooshes.' % (len(shots), limits['min_ambience_only_shots'], limits['max_whooshes']), '',
          '| Rule id | Limit | Result | Detail |', '|---|---|---|---|']
    for rid, name, ok, detail in res_checks:
        md.append('| %s | %s | %s | %s |' % (rid, name, 'PASS' if ok else 'FAIL', detail.replace('|', '/')))
    md += ['', '## Cues', '', '| # | Frame | Time (s) | Shot | Layer | File | Source | Volume | Action |', '|---|---|---|---|---|---|---|---|---|']
    for c in ordered:
        md.append('| %d | %d (action %d) | %.2f | %s | %s | %s | %s | %.2f | %s |' % (
            c['id'], c['startFrame'], c['action'], c['startFrame'] / fps, c['shot'], c['layer'], c['file'], c['label'], c['vol'], (c['note'] or '').replace('|', '/')))
    if silent_transitions:
        md += ['', 'Transitions deliberately without a sound: ' + '; '.join('shot %s (%s)' % (i, n or 'NO REASON GIVEN') for i, n in silent_transitions)]
    md += ['', '## Plays per file', '', '| File | Plays | Loudest volume | Source |', '|---|---|---|---|']
    by_file = collections.defaultdict(list)
    for c in cues:
        by_file[c['key']].append(c)
    for k, cs in sorted(by_file.items(), key=lambda kv: (-len(kv[1]), fname[kv[0]])):
        md.append('| %s | %d | %.2f | %s |' % (fname[k], len(cs), max(c['vol'] for c in cs), cs[0]['label']))
    md += ['', '## Effects per shot', '']
    per = collections.Counter(shot_of(c['action']) for c in cues if c['layer'] != 'ambience')
    md.append(', '.join('shot %s: %d' % (i, per.get(i, 0)) for i in sorted(shots)))
    md += ['', '## Mix estimate (offline simulation, not a render)', ''] + sim_md
    md.append('')
    (ep / 'sound.md').write_text('\n'.join(md) + '\n', encoding='utf-8')

    # ---------------------------------------------------------- console
    print('cues: %d (%d ambience, %d spot, %d transition, %d hit); total %d frames' % (
        len(cues), *[sum(1 for c in cues if c['layer'] == l) for l in ('ambience', 'spot', 'transition', 'hit')], total))
    for rid, name, ok, detail in res_checks:
        print('%s  [%s] %s | %s' % ('PASS' if ok else 'FAIL', rid, name, detail))
    if sim_console:
        print(sim_console)
    print('outputs: %s (cues), %s (report), %s/ (%d processed files)' % (ep / 'sfx.json', ep / 'sound.md', out_dir, len(used_names)))
    fails = [(rid, n) for rid, n, ok, _ in res_checks if not ok]
    if fails:
        print('\n%d limit(s) FAILED. Rule ids: %s' % (len(fails), ', '.join(r for r, _ in fails)), file=sys.stderr)
        for rid, n in fails:
            print('  [%s] %s' % (rid, n), file=sys.stderr)
        print('Fix the plan (%s) and run again; details are in %s' % (plan_path, ep / 'sound.md'), file=sys.stderr)
        sys.exit(1)


# ================================================================ offline mix simulation
def simulate(args, ep, out_dir, effects, ordered, shots, fps, total, L, root):
    """Offline stereo mix of voice + effects. Returns (markdown lines, console text, info dict for the mix_peak rule)."""
    try:
        import numpy as np
    except ImportError:
        return ['Skipped: numpy is not installed (python3 -m pip install numpy).'], '', {}
    vo_path = next((ep / 'audio' / ('vo' + e) for e in ('.mp3', '.wav', '.m4a') if (ep / 'audio' / ('vo' + e)).exists()), None)
    SR = 48000

    def decode(p, ch):
        r = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', str(p), '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-'], capture_output=True)
        x = np.frombuffer(r.stdout, dtype=np.float32)
        return x.reshape(-1, ch)

    def loud(x):
        """loudnorm measurement of a stereo float array: (integrated LUFS, LRA)."""
        r = subprocess.run(['ffmpeg', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af',
                            'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                           input=np.ascontiguousarray(x, dtype=np.float32).tobytes(), capture_output=True)
        err = r.stderr.decode('utf-8', 'replace')
        try:
            j = json.loads(err[err.rindex('{'):err.rindex('}') + 1])
            return float(j['input_i']), float(j['input_lra'])
        except (ValueError, KeyError):
            return None, None

    def true_peak_db(x):
        """4x-oversampled peak (dBTP), computed in numpy around the largest samples (loudnorm's own figure is not used: it under-reads)."""
        best = 0.0
        for c in range(x.shape[1]):
            a = np.abs(x[:, c])
            if len(a) == 0:
                continue
            top = np.argpartition(a, -min(40, len(a)))[-min(40, len(a)):]
            for t in top:
                lo = max(0, int(t) - 128)
                seg = x[lo:lo + 256, c].astype(np.float64)
                sp = np.fft.rfft(seg)
                up = np.fft.irfft(np.pad(sp, (0, 3 * (len(sp) - 1))), 4 * len(seg)) * 4
                best = max(best, float(np.abs(up[16:-16]).max()), float(a[t]))
        return 20 * np.log10(best + 1e-12)

    n = total * SR // fps + SR
    vo = decode(vo_path, 2) if vo_path else None  # ffmpeg upmix of a mono voice: -3 dB in each channel, exactly what the render does
    if vo is not None:
        n = max(n, len(vo))
    amb = np.zeros((n, 2), dtype=np.float32)
    spot = np.zeros((n, 2), dtype=np.float32)
    hitbus = np.zeros((n, 2), dtype=np.float32)
    placed = []
    cache = {}
    for e in effects:
        if e['file'] not in cache:
            cache[e['file']] = decode(out_dir / e['file'], 2)
        x = cache[e['file']]
        a = int(e['trimStartSeconds'] * SR)
        k = int(e['durationSeconds'] * SR)
        y = x[a:a + k].copy()
        k = len(y)
        if k == 0:
            continue
        env = np.ones(k, dtype=np.float32)
        fi, fo = int(e['fadeInSeconds'] * SR), int(e['fadeOutSeconds'] * SR)
        if fi > 0:
            m = min(fi, k)
            env[:m] *= np.linspace(0, 1, m)
        if fo > 0:
            m = min(fo, k)
            env[k - m:] *= np.linspace(1, 0, m)
        y *= (env * e['volume'])[:, None]
        s0 = int(e['startFrame'] / fps * SR)
        seg = y[:max(0, n - s0)]
        bus = amb if e['layer'] == 'ambience' else hitbus if e['layer'] == 'hit' else spot
        bus[s0:s0 + len(seg)] += seg
        placed.append((e, s0, seg))
    fx = amb + spot + hitbus
    lines = []
    fx_pk = 20 * np.log10(np.abs(fx).max() + 1e-9)
    if vo is None:
        mi, mlra = loud(fx)
        lines.append('No voiceover (`audio/vo.*`) found, so this is the effects bus alone: %s LUFS integrated, sample peak %.1f dBFS. '
                     'Add a voiceover and rebuild to check peaks, masking and loudness.' % ('%.1f' % mi if mi is not None else 'n/a', fx_pk))
        return lines, 'mix: effects alone, peak %.1f dBFS (no voiceover found: peak, masking and loudness not checked)' % fx_pk, {}
    vol = args.vo_volume
    vo_full = np.zeros((n, 2), dtype=np.float32)
    vo_full[:len(vo)] = vo * vol
    mix = vo_full + fx
    vi, vlra = loud(vo_full)
    mi, mlra = loud(mix)
    peak = float(np.abs(mix).max())
    mtp = true_peak_db(mix)
    vtp = true_peak_db(vo_full)
    # which moment and cues set the peak
    pk_idx = int(np.abs(mix).max(axis=1).argmax())
    pk_t = pk_idx / SR
    at_peak = [(e, abs(float(seg[pk_idx - s0].max()))) for e, s0, seg in placed if s0 <= pk_idx < s0 + len(seg)]
    at_peak.sort(key=lambda t: -t[1])
    shot_at = lambda t: next((i for i, s in sorted(shots.items()) if s['startFrame'] <= t * fps < s['startFrame'] + s['durationInFrames']), '?')
    info = {'peak': peak, 'tp': mtp, 'time': pk_t, 'shot': shot_at(pk_t), 'voice_at_peak': abs(float(vo_full[pk_idx].max())),
            'cues': [(e['id'], e['shot'], e['startFrame'], e['file'], e['volume'], e['layer'], amp) for e, amp in at_peak]}
    lines.append('Simulated offline in stereo with numpy (voiceover at volume %.2f, every effect with its trim, volume and fades; voice and effects summed with no limiter, as Remotion does; a mono voice is upmixed by ffmpeg to both channels at -3 dB each, as in the render). '
                 'Result: **%.1f LUFS integrated (ffmpeg loudnorm), true peak %.1f dBTP (4x oversampled), sample peak %.3f (%.1f dBFS), loudness range %.1f LU.** '
                 'The voiceover alone is %.1f LUFS (true peak %.1f dBTP); the effects bus alone peaks at %.1f dBFS. Clipping check: %s.' % (
                     vol, mi, mtp, peak, 20 * np.log10(peak + 1e-12), mlra, vi, vtp, fx_pk, 'no sample over 1.0' if peak < 1.0 else 'SAMPLES OVER 1.0'))
    lines.append('')
    lines.append('The peak falls at %.2f s (shot %s): voice %.2f plus %s. The simulation matches a real render only if `--vo-volume` equals the volume on the voiceover `<Audio>` in the episode component '
                 '(a mismatch there is the usual reason for a simulated peak that differs from the render); with the mono upmix modelled, a reference 31-shot episode simulates within about 0.1 dB of its render.' % (
                     pk_t, info['shot'], info['voice_at_peak'], ', '.join('cue %d (%s, %.2f)' % (c[0], c[3], c[4]) for c in info['cues'][:4]) or 'no effects'))

    # masking: only spots and transitions count (beds sit under everything by design, the single hit is meant to be loud)
    w = SR // 10
    nw = n // w
    vr = np.sqrt(np.mean(vo_full[:nw * w, 0].astype(np.float64).reshape(nw, w) ** 2, axis=1) + 1e-12)
    sr_ = np.sqrt(np.mean(spot[:nw * w].astype(np.float64).reshape(nw, w, 2) ** 2, axis=(1, 2)) + 1e-12)
    vdb, sdb = 20 * np.log10(vr), 20 * np.log10(sr_)
    voiced = vdb > -45
    margin = L.get('masking_margin_db') if L.get('masking_margin_db') is not None else 6
    mask = voiced & (sdb > vdb - margin)
    pct = 100.0 * mask.sum() / max(1, voiced.sum())
    long_n = L.get('masking_long_run_windows') or 4
    runs, cur = [], 0
    for m_ in mask:
        if m_:
            cur += 1
        elif cur:
            runs.append(cur)
            cur = 0
    if cur:
        runs.append(cur)
    longest = max(runs) if runs else 0
    limit_pct = L.get('masking_max_pct') if L.get('masking_max_pct') is not None else 5
    accept_pct = L.get('masking_accept_pct') if L.get('masking_accept_pct') is not None else 20
    if pct <= limit_pct:
        status = 'ok'
    elif longest < long_n and pct <= accept_pct:
        status = 'acceptable'
    else:
        status = 'act'
    lines.append('')
    lines.append('Masking check (spots and transitions only; beds and the hit are excluded): in %.1f%% of the %d windows (100 ms) where the voice speaks, a spot or transition is within %s dB of the voice level; the longest run is %.1f s.' % (
        pct, int(voiced.sum()), margin, longest / 10.0))
    culprits = []
    if status != 'ok':
        blame = collections.Counter()
        for wi in np.nonzero(mask)[0]:
            a, b = wi * w, (wi + 1) * w
            best, best_r = None, 0.0
            for e, s0, seg in placed:
                if e['layer'] in ('ambience', 'hit'):
                    continue
                lo, hi = max(a, s0), min(b, s0 + len(seg))
                if hi <= lo:
                    continue
                r = float(np.sqrt(np.mean(seg[lo - s0:hi - s0].astype(np.float64) ** 2)))
                if r > best_r:
                    best, best_r = e['id'], r
            if best is not None:
                blame[best] += 1
        by_id = {e['id']: e for e, _, _ in placed}
        lines += ['', 'Cues involved (windows within %s dB of the voice, most first):' % margin, '', '| Cue | Shot | Frame | File | Volume | Layer | Windows |', '|---|---|---|---|---|---|---|']
        for cid, cnt in blame.most_common(8):
            e = by_id[cid]
            lines.append('| %d | %s | %d | %s | %.2f | %s | %d |' % (cid, e['shot'], e['startFrame'], e['file'], e['volume'], e['layer'], cnt))
            culprits.append(cid)
    if status == 'ok':
        mask_msg = 'MASKING OK: under the %s%% line.' % limit_pct
    elif status == 'acceptable':
        mask_msg = ('MASKING ACCEPTABLE: %.1f%% of voiced windows is above the %s%% line, but every run is shorter than %.1f s, so these are short spots under continuous speech. '
                    'Ears separate a short click or pop from a voice; this is fine unless a word sounds swallowed when you listen. If you want it cleaner, give the listed spots a volume of 0.15 to 0.2 (the spot minimum is 0.15) or move them (`at`) to a pause.' % (
                        pct, limit_pct, long_n / 10.0))
    else:
        mask_msg = ('MASKING: ACT. %s Lower the listed cues (spots may go down to 0.15) or move them (`at`) to a pause between words (the `words` in shots.json show the pauses).' % (
            'A spot or transition stays near the voice level for %.1f s.' % (longest / 10.0) if longest >= long_n else '%.1f%% of voiced windows is above the %s%% and %s%% lines.' % (pct, limit_pct, accept_pct)))
    lines += ['', mask_msg]

    # loudness advice for the target; the voice volume is never advised above 1.0 and never "re-prepare" when the voice is already on target
    T = args.target_lufs
    g, got = vol, mi
    for _ in range(3):
        if got is None or abs(got - T) < 0.3:
            break
        g = g * 10 ** ((T - got) / 20.0)
        got, _l = loud(vo_full * (g / vol) + fx)
    if mi is None:
        advice = 'Loudness advice unavailable (loudnorm measurement failed).'
    elif abs(mi - T) <= 1.0:
        advice = 'Loudness: the mix measures %.1f LUFS, within 1 LU of the %.1f LUFS target. Nothing to change.' % (mi, T)
    elif vi is not None and abs(vi - T) <= 1.0:
        advice = ('Loudness: the voice alone is already at target (%.1f LUFS against %.1f), and the mix measures %.1f LUFS because of the effects. Do not change the voice. '
                  'If the mix must hit %.1f, lower the loudest effects, or normalise the finished render: `ffmpeg -i in.mp4 -af loudnorm=I=%.0f:TP=-1.5:LRA=11 -c:v copy out.mp4`.' % (vi, T, mi, T, T))
    elif g <= 1.0:
        advice = 'Loudness: target %.1f LUFS. Set the voiceover volume to about %.2f (the mix then measures %.1f LUFS).' % (T, g, got)
    else:
        advice = ('Loudness: target %.1f LUFS, but the voice alone is %.1f LUFS and the mix %.1f. Keep the voiceover volume at 1.0 and make the voice file louder: '
                  'run `python3 scripts/align-words.py %s --prepare` (it normalises the voice to %.1f LUFS; needs audio/vo-raw.*), then build-sfx.py again.' % (T, vi, mi, ep.as_posix(), T))
    lines += ['', advice]
    console = 'mix: %.1f LUFS, true peak %.1f dBTP, sample peak %.3f at %.2f s (shot %s) | voice alone %.1f LUFS\n%s' % (mi, mtp, peak, pk_t, info['shot'], vi, mask_msg)
    if culprits:
        console += '\n  cues involved (id: shot, frame, file, volume): ' + '; '.join(
            '%d: shot %s, frame %d, %s, %.2f' % (e['id'], e['shot'], e['startFrame'], e['file'], e['volume']) for e, _, _ in placed if e['id'] in culprits)
    console += '\n' + advice
    return lines, console, info


if __name__ == '__main__':
    main()
