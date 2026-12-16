# Audio tools: voiceover timing, the built-in sound kit, and the sound builder

Three standalone Python scripts live in `scripts/` of the project template. They need Python 3.9+, `ffmpeg` and `ffprobe` on PATH, and `numpy` (only `sfx-kit.py` and the mix simulation in `build-sfx.py` use it). Run everything from the project root. No script needs the internet except the optional first download of a speech-to-text model.

Check which speech-to-text backend is installed (prints the list; empty means none):

```
python3 -c "import importlib.util as u; print([n for n,m in (('mlx','mlx_whisper'),('faster','faster_whisper'),('openai','whisper')) if u.find_spec(m)])"
```

`npm run doctor` also reports which backend is installed.

### From nothing to a voiced, timed episode (run from the project root, replace `episodes/NNN-slug`)

0. `python3 scripts/check-script.py episodes/NNN-slug --seconds 20` (optional; a short test video needs `--seconds` on the script checker, otherwise it checks against the default length in `studio.json`)
1. `python3 -c "import json; print(' '.join(s['line'] for s in json.load(open('episodes/NNN-slug/shots.json'))['shots']))" > episodes/NNN-slug/script.txt`
2. `say -v Samantha -r 190 -f episodes/NNN-slug/script.txt -o episodes/NNN-slug/audio/vo-raw.aiff` (macOS system voice; Windows and Linux lines are in section 2; or put your own recording at `audio/vo-raw.m4a`)
3. `python3 scripts/align-words.py episodes/NNN-slug --prepare` (clean up the audio, normalise the voice, time every word and shot, copy the voice to `public/eNNN/vo.mp3`)
4. `python3 scripts/gen-shot-data.py episodes/NNN-slug` (regenerate the engine's shot data; the engine reads the voice from `public/eNNN/vo.mp3`)
5. Write `episodes/NNN-slug/sfx-plan.json` (format in section 4).
6. `python3 scripts/build-sfx.py episodes/NNN-slug` (builds `sfx.json` and `sound.md`; fix any FAIL and run it again)

Pipeline order for one episode (folder `episodes/NNN-slug/`):

1. Write `shots.json`: each shot has an `id` and a `line` (the narration for that shot). The `line`s joined in order are THE SCRIPT and are the truth for spelling.
2. Get a voiceover into `audio/` (see "No voiceover tool" below).
3. `python3 scripts/align-words.py episodes/NNN-slug` fills the timings.
4. Write `sfx-plan.json`, run `python3 scripts/build-sfx.py episodes/NNN-slug`, read `sound.md`, fix any FAIL, repeat.

Nobody has listened to the kit sounds or to any mix these scripts produce. They check counts, timings and levels, not taste. Say so to the user and ask them to listen.

---

## 1. `align-words.py`: voiceover + script to word timings and shot timings

```
python3 scripts/align-words.py episodes/NNN-slug [options]
```

Reads `shots.json` and `audio/vo.mp3` (or `.wav` or `.m4a`). Writes:

- `audio/words.json`: `[{"word": "doors,", "start": 2.52, "end": 3.1}, ...]` in seconds, spelled exactly as in the script.
- `shots.json` (updated in place, other fields untouched): per shot `start` and `end` (seconds), `startFrame`, `durationInFrames`, and `words` (`word`, `start`, `end`, with times local to the shot, so 0 is the shot's first frame). A top-level `timing` key records `aligned` or `estimated`.
- `audio/align-report.md`: totals, short and long shots, every substituted, missing or extra word, and (in a separate quiet section) close spelling variants.
- `public/eNNN/vo.mp3` (under `--root`, default the current folder): a copy of the prepared voiceover, made after every successful alignment, and the script prints that it did. `eNNN` is the letter e plus the leading digits of the episode folder name (`010-lunchbox` gives `e010`), the same convention `build-sfx.py` uses for `public/eNNN/sfx/`. A non-mp3 voice is encoded to mp3. The engine picks the voice up from there once you re-run `python3 scripts/gen-shot-data.py episodes/NNN-slug`.

The shots tile the whole voiceover with no gaps: shot 1 starts at frame 0, every shot starts where the previous one ends, the last one ends with the audio, and `sum(durationInFrames)` equals the audio length in frames. A cut falls in the pause before the next shot's first word (`--lead`, default 0.06 s before that word, never inside the previous word).

### Options

| Option | Meaning |
|---|---|
| `--fps N` | frames per second, default 30 |
| `--prepare` | first build `audio/vo.mp3` from `audio/vo-raw.*` (any audio format): cuts leading silence, shortens every pause longer than `--max-pause` (default 0.5 s, shortened to 0.25 s, the tail included), optional tempo, mono 48 kHz mp3. Prints duration and words per minute |
| `--tempo X` | with `--prepare`: speed-up, 0.5 to 1.35 (refuses more: it sounds hurried and timing breaks) |
| `--max-pause S` | with `--prepare`: pause length above which silence is shortened |
| `--loudnorm LUFS` | with `--prepare`: normalise the voice to this integrated loudness. Default is the loudness target of the finished mix: `-16` LUFS, or `sound.targetLufs` from `studio.json`. Two passes, so the result lands within about half a LUFS |
| `--no-loudnorm` | with `--prepare`: leave the loudness alone |
| `--root DIR` | project root holding `public/` and `studio.json` (default: current folder) |
| `--backend mlx\|faster\|openai` | force a speech-to-text engine; default is the first installed of mlx-whisper, faster-whisper, openai-whisper |
| `--model NAME` | whisper model. Default `small.en` (English) or `small`. `large-v3-turbo` is the most accurate (about 1.6 GB first download). Other choices: `tiny`, `base`, `medium` |
| `--language CODE` | spoken language, default `en` |
| `--words-json FILE` | skip speech-to-text and use your own timings: a list of `{word, start, end}` or whisper's JSON |
| `--prompt` | give the script to whisper as a spelling hint. Off by default because it can make whisper loop and hallucinate |
| `--no-audio --wpm 200` | no voiceover yet: estimate timings from word counts (commas and full stops add pauses), so a draft video can be built first. `--tail S` sets trailing silence (default 0.3 s) |

### How the alignment works and what to check

Script and transcript are both reduced to lowercase tokens with punctuation removed. Numbers are spelled out on both sides (`5,000` and `five thousand` are the same tokens; years such as `1999` read as `nineteen ninety nine`; `50%` is `fifty percent`; ordinals and `$5` work too). The two token lists are aligned by edit distance. Every script word takes its time from the transcript words it matched; words whisper missed get interpolated times between their neighbours. Nothing is ever taken from the transcript's spelling.

Read the printout and `audio/align-report.md`:

- **substituted**: whisper heard something else (`pedals` vs `petals`). Usually whisper is wrong; but listen if it is a name or number, because the narrator may have misread the line.
- **missing**: the script word was not heard (the narrator skipped it, or whisper dropped it). The time is interpolated.
- **close spelling variants** (British/American pairs such as neighbour/neighbor, colour/color, -ise/-ize, centre/center, and singular/plural near-misses such as box/boxes) are not counted as substitutions. They are listed in their own section at the end of `align-report.md`; the script spelling is kept and the timing is used normally. Everything in the main table is a real difference.
- **extra**: heard but not in the script (the narrator added a word, or a compound was split: `note books` for `notebooks`).
- A loud warning appears if fewer than 60% of words match or whisper heard far more words than the script has. That means a wrong script, a different recording, or whisper looping. Do not trust the timings then.
- Shots shorter than 0.8 s or longer than 3.5 s are listed. Fix by editing the script or splitting or merging shots, then run again.

The script output was compared with a real 31-shot, 240-word, 65-second episode timed with whisper `large-v3-turbo`: 0 frames difference on words, at most 1 frame on shot starts (2-decimal rounding in the older file). With the default `small.en` the same episode came out within 8 frames on shot starts and 10 frames on single words (the cuts move slightly inside the pause between lines). For tight timing use `--model large-v3-turbo`.

### Install a speech-to-text backend (one of)

| Platform | Command |
|---|---|
| macOS, Apple silicon (M1 to M4) | `python3 -m pip install mlx-whisper` |
| macOS, Intel | `python3 -m pip install faster-whisper` |
| Linux | `python3 -m pip install faster-whisper` (GPU: also install the CUDA libraries it documents; CPU works) |
| Windows | `py -m pip install faster-whisper` |
| Any, alternative | `python3 -m pip install openai-whisper` (needs PyTorch, bigger) |

After installing, run the check command at the top of this file.

If nothing is installed the script prints the line for your platform and exits with code 2. It never guesses timings. Without any backend you can still pass `--words-json` or use `--no-audio`.

Install ffmpeg if missing: macOS `brew install ffmpeg`, Windows `winget install Gyan.FFmpeg`, Linux `sudo apt install ffmpeg`.

---

## 2. No voiceover tool: record your own, or use the computer's text-to-speech for a draft

Best: record yourself (phone voice memo or any recorder) reading the script, save it as `episodes/NNN-slug/audio/vo-raw.m4a` (or `.wav`, `.mp3`), and run:

```
python3 scripts/align-words.py episodes/NNN-slug --prepare --tempo 1.1
```

For a draft with a synthetic voice (quality is robotic; fine to check timing and pictures, replace before publishing). First write the script to a text file from `shots.json`:

```
python3 -c "import json,sys; print(' '.join(s['line'] for s in json.load(open('episodes/NNN-slug/shots.json'))['shots']))" > episodes/NNN-slug/script.txt
```

then one of these (each writes `audio/vo-raw.*`):

macOS:
```
say -v Samantha -r 190 -f episodes/NNN-slug/script.txt -o episodes/NNN-slug/audio/vo-raw.aiff
```
(`say -v '?'` lists voices; `-r` is words per minute.)

Windows PowerShell:
```
Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile("episodes\NNN-slug\audio\vo-raw.wav"); $s.Speak((Get-Content "episodes\NNN-slug\script.txt" -Raw)); $s.Dispose()
```

Linux (install `espeak-ng` or `espeak` first; the command name is the same with either):
```
espeak-ng -v en-us -s 175 -f episodes/NNN-slug/script.txt -w episodes/NNN-slug/audio/vo-raw.wav
```

Then run `align-words.py episodes/NNN-slug --prepare` (it also normalises the voice to -16 LUFS). The macOS line was tested end to end (240 words, 58 s, aligned with no mismatch except two whisper spelling variants); the Windows and Linux lines were not run on this machine.

If the user has a paid voice service, they generate `audio/vo-raw.mp3` there; the pipeline is identical. If there is no voiceover at all yet, run `--no-audio --wpm 200` to draft, and run again with `--prepare` once the audio exists (the script overwrites the estimated timings).

---

## 3. `sfx-kit.py`: the built-in sound kit (no downloads, no licence)

```
python3 scripts/sfx-kit.py                 # writes public/sfx/kit/*.wav and kit.json
python3 scripts/sfx-kit.py --list          # print without writing
python3 scripts/sfx-kit.py --out DIR --seed 7 --peak -3 --only whoosh
```

Every sound is computed from noise, sine waves and filters, seeded and deterministic: same seed, same bytes. Output: 48 kHz mono 16-bit WAV, every file with the same sample peak (default -3 dBFS), plus `kit.json` with `name`, `file`, `category`, `duration`, `loopable`, measured `peakDb` and `rmsDb`, and a `description`. 92 sounds, 3 or 4 takes of each:

| Category | Names | Use |
|---|---|---|
| whoosh | `whoosh_short_a..c` (0.3 to 0.4 s), `whoosh_long_a..c` (0.9 to 1.1 s), `whoosh_soft_a..c` (0.55 to 0.7 s) | moving transitions: whip, push, zoom |
| pop | `pop_a..d` | things appearing or vanishing |
| tick | `tick_a..d` | counters, list items |
| click | `click_a..d` | switches, latches, buttons |
| thud | `thud_a..d` | landings, heavy impacts; `thud_d` is the deepest, good for the one big hit |
| tap | `tap_a..d` | knocks, light impacts |
| chime | `chime_a..c` (1.8 s), `ding_a..c` (0.7 s) | reveals, correct answers |
| sparkle | `sparkle_a..d` | magic, a glint |
| swish | `swish_a..d` | arm or tool movement |
| door | `door_latch_a..c`, `door_creak_a..c` | doors |
| paper | `paper_a..d` | pages, notes |
| pour | `pour_a..c` | liquid filling a container |
| drip | `drip_a..c` | a single drop |
| splash | `splash_small_a..c` | a drop or hand in water |
| squelch | `squelch_a..c` | mud, jelly, something squeezed |
| sprinkle | `sprinkle_a..c` | salt, sand, a shake |
| footstep | `footstep_soft_a..c` | soft steps (rotate the takes) |
| knock | `knock_a..c` | knocking on wood |
| rustle | `rustle_a..c` | leaves, fabric, bags |
| zip | `zip_a..c` | zips, drawers, sliders |
| switch | `switch_a..c` | button or light switch |
| bubble | `bubble_a..c` | boiling, bubbling pots |
| sizzle | `sizzle_a..c` | frying |
| ambience | `amb_room_tone`, `amb_outdoor_breeze`, `amb_street_quiet` (10 s, seamless loops) | beds under a set |

Honest limits: these were designed from waveforms and checked on spectrograms (none is silent, none clips, all land at the stated peak). Nobody has heard them. They are plain synthetic foley, thinner than recordings. The outdoor bed has no chirps or single events, so its 10 s loop is hard to spot; the quiet street bed has three soft vehicle swells that do repeat every 10 s, so keep beds at 0.06 to 0.09 and change beds between sets (or use your own long recording). The water and action sounds are the most toy-like part of the kit. Real sound files always take priority over the kit (see resolution order below).

`build-sfx.py` generates the kit by itself if `public/sfx/kit/kit.json` is missing.

---

## 4. `build-sfx.py`: plan to sfx.json, processed audio and a limits report

```
python3 scripts/build-sfx.py episodes/NNN-slug [--vo-volume 0.93] [--target-lufs -16] [--no-sim] [--no-process] [--root DIR] [--fps N] [--kit-dir DIR]
```

Needs `shots.json` with timings (step 3 above) and `sfx-plan.json`. It exits with code 1 if any limit fails (outputs are still written).

### `sfx-plan.json`

A JSON list of cues (or `{"cues": [...]}`):

```json
[
  {"shot": "1-3", "layer": "ambience", "sound": "amb_outdoor_breeze", "volume": 0.09, "note": "morning street"},
  {"shot": 1, "at": 38, "layer": "spot", "sound": "tap", "volume": 0.3, "note": "last box hooks on"},
  {"shot": 4, "at": "transition", "layer": "transition", "sound": "whoosh_short", "volume": 0.3, "note": "zoom into the map"},
  {"shot": 18, "at": "transition", "layer": "transition", "sound": null, "note": "quiet on purpose, beat before the turn"},
  {"shot": 20, "at": 24, "layer": "hit", "sound": "thud_d", "volume": 0.9, "note": "the cart hits the kerb"},
  {"shot": 7, "at": 12, "layer": "spot", "sound": "my-own-click.wav", "hit": 0.06, "volume": 0.3, "note": "button press"}
]
```

| Field | Meaning |
|---|---|
| `shot` | shot id; for ambience beds a range `"4-7"` (the bed runs from 4 frames before shot 4 to 8 frames after shot 7, so beds crossfade; a bed that includes the last shot runs to the end and fades out) |
| `at` | local frame inside the shot (integer, may be negative). `"transition"` = 2 frames before the shot starts (the action frame is the shot start). `"start"` (default) or `"end"` |
| `layer` | `ambience` (one quiet bed per set), `spot` (a visible action), `transition` (a moving transition), `hit` (the one big sound on the turn) |
| `sound` | a file path; or a file name looked up in `episodes/NNN-slug/audio/sfx/` then `public/sfx/`; or a kit name (`whoosh_short_a`), kit name prefix (`whoosh_short`) or kit category (`whoosh`). A prefix or category picks the least-used take, so repeats rotate through different files. `null` on a `transition` cue means "deliberately no sound" and needs a `note` |
| `volume` | 0 to 1. Defaults: ambience 0.08, spot 0.3, transition 0.3, hit 0.9 |
| `note` | what the viewer sees (appears as `purpose` in sfx.json and `Action` in sound.md) |
| optional | `trim` seconds to skip at the file start; `hit` seconds into the file where the sound's transient is, so it lands on the `at` frame; `dur` seconds to play; `fadeIn`, `fadeOut` seconds; `norm` `"peak"` or `"rms"` (use `rms` for continuous spot sounds such as footsteps); `group` a name for the repeated action, used by the repeat rule |

User files take priority: a name that exists in `audio/sfx/` or `public/sfx/` is used before any kit sound. Files are processed once per source: converted to stereo 48 kHz (mp3, or wav if the ffmpeg build has no mp3 encoder), spots peak-normalised to -3 dBFS, beds levelled to -26 dBFS RMS (`norm: rms` spots to -18), peak-limited at 0.89. A bed longer than its file is looped. Cut your own long files first: normalisation looks at the whole file.

### `sfx.json` (what the Remotion `SfxLayer` component reads)

```json
{
  "episode": "NNN-slug",
  "fps": 30,
  "srcDir": "eNNN/sfx",
  "note": "...",
  "effects": [
    {"id": 2, "file": "tap_a.mp3", "startSeconds": 1.27, "startFrame": 38, "actionFrame": 38, "volume": 0.3,
     "layer": "spot", "shot": 1, "purpose": "last box hooks on",
     "trimStartSeconds": 0.0, "durationSeconds": 0.25, "fadeInSeconds": 0.0, "fadeOutSeconds": 0.05}
  ]
}
```

`startFrame` is an absolute frame in the episode; `actionFrame` is the on-screen action the sound marks; `file` is relative to `public/<srcDir>/`. The component plays `staticFile(srcDir + '/' + file)` in a `Sequence` from `startFrame`, with `trimBefore = trimStartSeconds * fps`, the volume ramps from the fade fields and `volume` as the gain. `eNNN` is the letter e plus the leading digits of the folder name. The voiceover is not in this file; mount it separately.

### Limits (defaults, set in the config block at the top of `build-sfx.py`)

The whoosh cap and the ambience-only count scale with the number of shots (`auto` in the config): a 6-shot video needs 1 ambience-only shot and allows 2 whooshes; a 31-shot video needs 5 and allows 6. `sound.md` shows the computed numbers above the limits table. Set either key to a number to fix it. Every rule has an id, printed as `[id]` in the console and in the first column of the `sound.md` table: `plays_per_file`, `whooshes`, `spot_gap`, `overlap`, `ambience_only_shots`, `hit`, `other_max_volume`, `ambience_volume`, `spot_volume`, `repeated_action`, `final_sound`, `quiet_shots`, `transition_sound`, `mix_peak` (only when a voiceover exists and the simulation runs). On failure the script exits 1 and prints the ids of the failed rules.

| Rule | Key | Default |
|---|---|---|
| Plays of any one file | `max_plays_per_file` | 3 |
| Whooshes (transition layer, or any file named whoosh or swoosh) | `max_whooshes`, `min_whoosh_files` | at most `min(6, max(2, round(shots/5)))`, from at least 3 files (the file rule only applies once there are 3 or more whooshes) |
| Gap between spots (and the hit), measured on the action frame | `min_spot_gap_frames` | 12 (0.4 s at 30 fps) |
| Non-ambience sounds playing at once | `max_overlap` | 2 |
| Number of hits and their ceiling | `hit_count`, `hit_max_volume` | exactly 1, up to 0.9 |
| Everything else | `other_max_volume` | 0.5 |
| Ambience volume | `ambience_min`, `ambience_max` | 0.06 to 0.12 |
| Spot volume | `spot_min` | 0.15 to `other_max_volume` (use 0.15 to 0.2 for a spot that lands on a spoken word) |
| Shots with ambience only | `min_ambience_only_shots` | at least `max(1, round(shots/6))` |
| A repeated action inside one shot (same `group`, or same file name without its trailing letter or number) | `repeat_max_same`, `repeat_min_takes` | at most 2 sounds, or at least 3 different files |
| Shots that must stay silent but for ambience (the shot before the turn) | `quiet_shots` | `[]` |
| Every shot whose `transition` is not none or cut has a transition cue, or a `sound: null` cue with a note | `require_transition_sound` | true |
| Final sound ends before the last frame | always checked | |
| Mixed peak (simulation, needs a voiceover) | `mix_true_peak_max_db` | sample peak under 1.0 and true peak at most -1.0 dBTP; null switches the rule off |
| Masking (a warning, not a pass/fail rule): spots near the voice level | `masking_margin_db`, `masking_max_pct`, `masking_accept_pct`, `masking_long_run_windows` | within 6 dB of the voice; up to 5% of voiced windows is fine, up to 20% with no run of 0.4 s or more is acceptable |

To override for one project, add to `studio.json` at the project root:

```json
{ "sound": { "targetLufs": -16, "limits": { "max_whooshes": 8, "min_ambience_only_shots": 3, "hit_count": null } } }
```

(`"sound.limits": {...}` as a flat key also works.) A key set to `null` switches that rule off. Unknown keys print a warning.

### `sound.md`

Header, a limits table (PASS or FAIL with the numbers), every cue (absolute frame, time, shot, layer, file, source `kit: name` or `user: path`, volume, action), the transitions left silent on purpose, plays per file, effects per shot, and the mix estimate.

### Mix simulation and `--target-lufs`

If `audio/vo.*` exists, the script mixes voice and effects offline in stereo (numpy, with every trim, fade and volume, summed with no limiter) and measures the result: integrated LUFS and loudness range (ffmpeg `loudnorm`), sample peak and a 4x-oversampled true peak (computed in numpy; loudnorm's own peak figure under-reads and is not used). `--vo-volume` must equal the volume on the voiceover `<Audio>` in the episode component; a mismatch is the first thing to check if the simulation disagrees with a render.

**Why the simulation includes a -3 dB mono upmix.** Remotion converts every sound to stereo with ffmpeg. A mono file (the voice made by `--prepare` is mono) goes into both channels at -3 dB each; stereo files (all processed effects) are unchanged. The simulation does the same. Without it a mono voice looks 3 dB hotter than it renders (a clean-folder test saw a simulated true peak of -0.5 against -3.5 dBTP in the render). A reference 31-shot episode now simulates at -19.2 LUFS and -3.8 dBTP against -19.1 LUFS and -3.8 dBTP measured on its render. Loudness of a mono voice normalised to -16 LUFS by `--prepare` stays -16 LUFS in the render, because two channels at -3 dB add back up.

**`mix_peak` rule (fails the run).** Sample peak must be below 1.0 and the true peak at most -1.0 dBTP. On failure the message names the moment, the shot, the voice level there and the cues playing (id, file, volume, layer) with the dB to remove. Fix: lower those cues or the voiceover volume, or move the cue off the loud word. Note the voice itself can be close to full scale (a voice normalised for loudness often peaks near 0.9), so effects that overlap a loud word may need to sit at 0.15 to 0.25.

**Masking warning.** Only spots and transitions count (beds sit under everything on purpose; the single hit is meant to be loud). In each 100 ms window where the voice speaks, a spot counts when it is within 6 dB of the voice level. Three outcomes, printed in the console and `sound.md`:

- MASKING OK: at most 5% of voiced windows. Nothing to do.
- MASKING ACCEPTABLE: more than 5% but at most 20%, and no run of near-voice spots lasts 0.4 s or more. These are short spots under continuous speech (fast, pause-free narration makes this unavoidable). Ears separate a short click from a voice, so leave it unless a word sounds swallowed when you listen. To make it cleaner anyway, set the listed spots to 0.15 to 0.2 or move them to a pause.
- MASKING: ACT: a spot or transition stays near the voice level for 0.4 s or more, or more than 20% of windows. The cues involved (id, shot, frame, file, volume) are listed. Lower them (spots may go down to 0.15) or move them to a pause between words (the `words` in `shots.json` show the pauses).

One loudness target is used everywhere: **-16 LUFS integrated for the finished mix**. It is the default of `align-words.py --prepare` (which normalises the voice to it), of `build-sfx.py --target-lufs`, and it can be changed in `studio.json` as `sound.targetLufs` (the command-line options override it). `build-sfx.py` measures the simulated mix and prints one of these, in the console and in `sound.md`: the mix is within 1 LU of the target (nothing to change); or the voice alone is already within 1 LU of the target but the effects move the mix further away (do not touch the voice: lower the loudest effects or normalise the finished render); or the voice is off target and a volume at or below 1.0 fixes it (set it); or the voice is off target and would need a volume above 1.0 (re-run `python3 scripts/align-words.py episodes/NNN-slug --prepare`, which needs `audio/vo-raw.*`, and keep the volume at 1.0). It never recommends a volume above 1.0, and never says to re-prepare a voice that is already on target. To fix the loudness of a finished render: `ffmpeg -i in.mp4 -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:v copy out.mp4`. Measure the rendered file before delivery. `--no-sim` skips the simulation.

### Stale files

Every run deletes the audio files in `public/eNNN/sfx/` that the current plan no longer uses (and prints their names), so the folder always matches `sfx.json`. Do not keep hand-made files there; put your own sounds in `episodes/NNN-slug/audio/sfx/` or `public/sfx/`.

### Test results on record

Plan of 16 cues on a 31-shot, 1964-frame episode (all rules passed), and a 6-shot plan with one ambience-only shot and one whoosh (all rules passed): all files created, `sfx.json` keys and types identical to the reference episode format, every referenced file present. A deliberately broken plan (one file 8 times, two hits, a spot at 0.8, a bed at 0.2, spots 4 frames apart, three sounds at once, three identical ticks in one shot) failed exactly the matching rules: plays per file, whooshes, spot gap, overlap, hit count, loudest other, ambience range, spot range and repeated action.
