#!/usr/bin/env python3
"""Generate an episode's src/episodes/NNN/data.ts from episodes/NNN-slug/shots.json.

Usage: python3 scripts/gen-shot-data.py episodes/NNN-slug [src/episodes/NNN/data.ts]

The output path defaults to src/episodes/NNN/data.ts (NNN = the first three characters of the folder name).
It exports SHOTS (the shots, with word timings) and EPISODE (the top level: title, cast, sets, paletteRoles,
screenText, and vo). Unknown top-level keys are ignored; missing ones get empty defaults.

vo: "eNNN/vo.mp3" when public/eNNN/vo.mp3 exists when this runs, else null. Episode.tsx plays EPISODE.vo, so
once the voiceover file is in place, re-running this script is all it takes for the voice to play.

If the episode has no sfx.json yet, an empty one is written (Episode.tsx imports it).

Re-run whenever shots.json changes (timings, transitions) or the voiceover arrives. Do not edit the output.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1].rstrip('/'))
if not src.is_absolute() and not src.exists():
    src = ROOT / src
nnn = src.name[:3]
out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'src' / 'episodes' / nnn / 'data.ts'
out.parent.mkdir(parents=True, exist_ok=True)
data = json.loads((src / 'shots.json').read_text())

shots = []
for s in data['shots']:
    shots.append({
        'id': s['id'],
        'set': s.get('set', ''),
        'line': s.get('line', ''),
        'camera': s.get('camera', ''),
        'action': s.get('action', ''),
        'transition': s.get('transition', 'none'),
        'startFrame': s['startFrame'],
        'durationInFrames': s['durationInFrames'],
        'words': [[w['word'], w['start'], w['end']] for w in s.get('words', [])],
    })

vo_rel = f'e{nnn}/vo.mp3'
episode = {
    'episode': data.get('episode', src.name),
    'title': data.get('title', ''),
    'cast': data.get('cast', {}),
    'sets': data.get('sets', {}),
    'paletteRoles': data.get('paletteRoles', {}),
    'screenText': data.get('screenText', []),
    'vo': vo_rel if (ROOT / 'public' / vo_rel).exists() else None,
}

# Episode.tsx imports episodes/NNN-slug/sfx.json; until the sound step fills it, write an empty one so a new
# episode typechecks and renders silent.
sfx = src / 'sfx.json'
made_sfx = False
if not sfx.exists():
    fps = 30
    studio = ROOT / 'studio.json'
    if studio.exists():
        fps = json.loads(studio.read_text()).get('format', {}).get('fps', 30)
    sfx.write_text(json.dumps({'episode': src.name, 'fps': fps, 'srcDir': f'e{nnn}/sfx', 'note': 'Empty until the sound step places effects (references/engine.md, sfx.json).', 'effects': []}, indent=2) + '\n')
    made_sfx = True

rel_src = src.resolve().relative_to(ROOT).as_posix() if src.resolve().is_relative_to(ROOT) else src.name
ts = f"""// GENERATED from {rel_src}/shots.json by scripts/gen-shot-data.py. Do not edit by hand.
import {{EpisodeMeta, ShotData, shotHelpers}} from '../../engine';

export const SHOTS: ShotData[] = {json.dumps(shots, indent=1, ensure_ascii=False)} as ShotData[];

export const EPISODE: EpisodeMeta = {json.dumps(episode, indent=1, ensure_ascii=False)} as unknown as EpisodeMeta;

export const {{shot, wordFrame, caps}} = shotHelpers(SHOTS);
"""
out.write_text(ts)
print(f'wrote {out.relative_to(ROOT) if out.resolve().is_relative_to(ROOT) else out} '
      f'({len(shots)} shots, {sum(s["durationInFrames"] for s in shots)} frames, voiceover: {episode["vo"] or "none (public/" + vo_rel + " not found)"})')
if made_sfx:
    print(f'wrote an empty {sfx.name} (no sound effects yet)')
