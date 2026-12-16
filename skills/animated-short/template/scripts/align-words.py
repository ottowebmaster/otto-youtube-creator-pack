#!/usr/bin/env python3
"""align-words.py: voiceover + script -> word timings and shot timings.

The text of every shot's "line" in shots.json, joined in order, is THE SCRIPT and is the truth for spelling.
A speech-to-text pass supplies only the times; every transcribed word is aligned to a script word, so the
output words are always spelled as scripted. Misreads are listed in a report so you can catch them.

Usage (run from the project root):
  python3 scripts/align-words.py episodes/001-my-episode                  # align audio/vo.(mp3|wav|m4a)
  python3 scripts/align-words.py episodes/001-my-episode --prepare        # first make audio/vo.mp3 from audio/vo-raw.*
  python3 scripts/align-words.py episodes/001-my-episode --prepare --tempo 1.15
  python3 scripts/align-words.py episodes/001-my-episode --words-json my-words.json
  python3 scripts/align-words.py episodes/001-my-episode --no-audio --wpm 200   # estimate, no voiceover yet

Reads : <episode>/shots.json  (shots[].line is the narration of each shot)
        <episode>/audio/vo.(mp3|wav|m4a)  (or vo-raw.* with --prepare)
Writes: <episode>/audio/words.json        [{word, start, end}] in seconds, spelled as scripted
        <episode>/shots.json              start, end (seconds), startFrame, durationInFrames, words (times local to the shot)
        <episode>/audio/align-report.md   totals, short/long shots, every substitution / missing / extra word

Shots tile the whole voiceover: shot 1 starts at frame 0, each shot starts where the previous one ends, and the
last shot ends with the audio. A cut falls in the pause before the next shot's first word (--lead seconds before
it, never inside the previous word).

Speech-to-text backends, first one found wins (force one with --backend): mlx-whisper (Apple silicon),
faster-whisper, openai-whisper; or give your own timings with --words-json. If none is installed the script
prints the install line for this platform and exits with code 2. It never guesses.

Exit codes: 0 ok, 1 error, 2 no speech-to-text backend installed.
Also copies the voiceover to <root>/public/eNNN/vo.mp3 (eNNN = e + leading digits of the folder name).
Python 3.9+, standard library only (ffmpeg and ffprobe must be on PATH).
"""
import argparse
import difflib
import glob
import json
import math
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

MAX_TEMPO = 1.35
SHORT_SHOT_S = 0.8
LONG_SHOT_S = 3.5


# ---------------------------------------------------------------- helpers
def die(msg, code=1):
    print('align-words: ' + msg, file=sys.stderr)
    sys.exit(code)


def need_ffmpeg():
    missing = [t for t in ('ffmpeg', 'ffprobe') if not shutil.which(t)]
    if missing:
        hint = {'Darwin': 'brew install ffmpeg', 'Windows': 'winget install Gyan.FFmpeg  (or: choco install ffmpeg)'}.get(
            platform.system(), 'sudo apt install ffmpeg  (or your distribution\'s package manager)')
        die('%s not found on PATH. Install it with: %s' % (' and '.join(missing), hint))


def audio_duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        die('ffprobe could not read the duration of %s: %s' % (path, r.stderr.strip()))


def find_audio(audio_dir, stem):
    for ext in ('mp3', 'wav', 'm4a'):
        p = audio_dir / ('%s.%s' % (stem, ext))
        if p.exists():
            return p
    return None


def target_lufs(root):
    """Loudness target of the finished mix: studio.json sound.targetLufs, else -16."""
    try:
        d = json.loads((root / 'studio.json').read_text(encoding='utf-8'))
        v = d.get('sound.targetLufs', (d.get('sound') or {}).get('targetLufs'))
        if v is not None:
            return float(v)
    except (OSError, ValueError):
        pass
    return -16.0


def episode_key(ep):
    num = re.match(r'\d+', ep.resolve().name)
    return 'e' + (num.group(0) if num else re.sub(r'\W+', '', ep.resolve().name)[:12])


def publish_voiceover(ep, audio, root):
    """Copy (or encode) the voiceover to public/eNNN/vo.mp3 where the video engine reads it."""
    dest_dir = root / 'public' / episode_key(ep)
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / 'vo.mp3'
    if audio.suffix.lower() == '.mp3':
        shutil.copyfile(str(audio), str(dest))
    else:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(audio), '-ac', '1', '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '192k', str(dest)],
                           capture_output=True, text=True)
        if r.returncode != 0:
            dest = dest_dir / ('vo' + audio.suffix.lower())
            shutil.copyfile(str(audio), str(dest))
    try:
        shown = dest.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        shown = str(dest)
    print('voiceover copied to %s (the engine reads it from there after you re-run scripts/gen-shot-data.py)' % shown)


# ---------------------------------------------------------------- prepare: trim silences, tempo, mono 48 kHz
def prepare(ep, tempo, max_pause, loudnorm, script_words):
    audio_dir = ep / 'audio'
    raw = None
    for p in sorted(glob.glob(str(audio_dir / 'vo-raw.*'))):
        raw = Path(p)
        break
    if raw is None:
        die('--prepare needs %s/vo-raw.(mp3|wav|m4a|...)' % audio_dir)
    if tempo < 0.5 or tempo > MAX_TEMPO:
        die('--tempo must be between 0.5 and %.2f (faster than that sounds hurried and breaks word timing)' % MAX_TEMPO)
    keep = min(0.25, max_pause / 2.0)
    filters = [
        # cut leading silence, and every pause longer than max_pause (including the tail) down to `keep` seconds
        'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05'
        ':stop_periods=-1:stop_threshold=-45dB:stop_duration=%.3f:stop_silence=%.3f' % (max_pause, keep)]
    if abs(tempo - 1.0) > 1e-6:
        filters.append('atempo=%.4f' % tempo)
    if loudnorm is not None:
        # two passes: measure, then apply a linear gain so the result lands on the target
        m = subprocess.run(['ffmpeg', '-nostats', '-i', str(raw), '-af', ','.join(filters + ['loudnorm=I=%s:TP=-1.5:LRA=11:print_format=json' % loudnorm]),
                            '-f', 'null', '-'], capture_output=True, text=True).stderr
        try:
            j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
            filters.append('loudnorm=I=%s:TP=-1.5:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true' % (
                loudnorm, j['input_i'], j['input_tp'], j['input_lra'], j['input_thresh'], j['target_offset']))
        except (ValueError, KeyError):
            filters.append('loudnorm=I=%s:TP=-1.5:LRA=11' % loudnorm)
    out = audio_dir / 'vo.mp3'
    have_lame = 'libmp3lame' in subprocess.run(['ffmpeg', '-hide_banner', '-encoders'], capture_output=True, text=True).stdout
    if not have_lame:
        out = audio_dir / 'vo.wav'
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', ','.join(filters), '-ac', '1', '-ar', '48000']
    cmd += ['-c:a', 'libmp3lame', '-b:a', '192k'] if have_lame else ['-c:a', 'pcm_s16le']
    cmd.append(str(out))
    subprocess.run(cmd, check=True)
    dur = audio_duration(out)
    raw_dur = audio_duration(raw)
    print('prepare: %s (%.2fs) -> %s (%.2fs), tempo %.2f, pauses over %.2fs shortened to %.2fs, mono 48 kHz%s' % (
        raw.name, raw_dur, out.name, dur, tempo, max_pause, keep, '' if have_lame else ' (no libmp3lame: wrote wav)'))
    if loudnorm is not None:
        print('prepare: voice normalised to %s LUFS integrated (--no-loudnorm to skip)' % loudnorm)
    wpm = len(script_words) / (dur / 60.0)
    print('prepare: %d script words in %.2fs = %.0f words per minute' % (len(script_words), dur, wpm))
    return out


# ---------------------------------------------------------------- number and text normalisation
ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
        'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
SCALES = [(10 ** 12, 'trillion'), (10 ** 9, 'billion'), (10 ** 6, 'million'), (1000, 'thousand')]
ORD = {'one': 'first', 'two': 'second', 'three': 'third', 'five': 'fifth', 'eight': 'eighth', 'nine': 'ninth', 'twelve': 'twelfth'}
CURRENCY = {'$': 'dollars', '£': 'pounds', '€': 'euros'}


def int_words(n):
    if n < 20:
        return [ONES[n]]
    if n < 100:
        return [TENS[n // 10]] + ([ONES[n % 10]] if n % 10 else [])
    if n < 1000:
        return [ONES[n // 100], 'hundred'] + (int_words(n % 100) if n % 100 else [])
    for size, name in SCALES:
        if n >= size:
            return int_words(n // size) + [name] + (int_words(n % size) if n % size else [])
    return [str(n)]


def year_words(n):
    hi, lo = divmod(n, 100)
    if n % 1000 == 0:
        return int_words(n)
    if 2000 <= n <= 2009:
        return int_words(n)
    if lo == 0:
        return int_words(hi) + ['hundred']
    if lo < 10:
        return int_words(hi) + ['oh', ONES[lo]]
    return int_words(hi) + int_words(lo)


def ordinal(words):
    last = words[-1]
    if last in ORD:
        last = ORD[last]
    elif last.endswith('y'):
        last = last[:-1] + 'ieth'
    else:
        last += 'th'
    return words[:-1] + [last]


def pluralise_year(words):
    last = words[-1]
    words[-1] = last[:-1] + 'ies' if last.endswith('y') else last + 's'
    return words


NUM_RE = re.compile(r'^([$£€]?)(\d[\d,]*)(\.\d+)?(%|st|nd|rd|th|s)?$')


def piece_tokens(p):
    m = NUM_RE.match(p)
    if m:
        cur, digits, frac, suf = m.groups()
        has_comma = ',' in digits
        d = digits.replace(',', '')
        n = int(d)
        if not has_comma and not frac and len(d) == 4 and 1100 <= n <= 2099 and not cur and suf != '%':
            w = year_words(n)
        else:
            w = int_words(n)
        if frac:
            w = w + ['point'] + [ONES[int(c)] for c in frac[1:]]
        if suf in ('st', 'nd', 'rd', 'th'):
            w = ordinal(w)
        elif suf == 's':
            w = pluralise_year(w)
        elif suf == '%':
            w = w + ['percent']
        if cur:
            w = w + [CURRENCY[cur]]
        return w
    p = re.sub(r"[^\w]", '', p, flags=re.UNICODE).replace('_', '')
    return [p] if p else []


def norm_tokens(raw):
    """One written word -> list of lowercase comparison tokens (a number becomes several)."""
    s = raw.lower().replace('’', "'").replace('‘', "'").replace("'", '')
    s = s.replace('&', ' and ')
    s = re.sub(r'(?<=\d)[-–](?=\d)', ' ', s)
    s = re.sub(r'[-–—/]', ' ', s)
    out = []
    for piece in s.split():
        piece = piece.strip('.,;:!?"()[]{}*“”«»…')
        if not piece:
            continue
        out.extend(piece_tokens(piece))
    return out


# ---------------------------------------------------------------- script and transcript
def load_script(shots):
    words = []  # (shot_index, text)
    for si, s in enumerate(shots):
        line = (s.get('line') or '').strip()
        if not line:
            die('shot %s has an empty "line"; every shot needs its narration' % s.get('id', si + 1))
        for w in line.split():
            words.append((si, w))
    return words


def words_from_json(obj):
    if isinstance(obj, dict):
        if 'words' in obj:
            obj = obj['words']
        elif 'segments' in obj:
            obj = [w for seg in obj['segments'] for w in seg.get('words', [])]
        else:
            die('--words-json: expected a list of {word,start,end} (or {"words":[...]} or whisper segments)')
    out = []
    for w in obj:
        text = w.get('word', w.get('text'))
        if text is None or 'start' not in w or 'end' not in w:
            die('--words-json: every entry needs word, start, end')
        text = str(text).strip()
        if text:
            out.append((text, float(w['start']), float(w['end'])))
    return out


INSTALL = {
    ('Darwin', 'arm64'): 'python3 -m pip install mlx-whisper',
    ('Darwin', 'x86_64'): 'python3 -m pip install faster-whisper',
    ('Windows',): 'py -m pip install faster-whisper',
    ('Linux',): 'python3 -m pip install faster-whisper',
}


def install_line():
    sysname, mach = platform.system(), platform.machine().lower()
    if (sysname, mach) in INSTALL:
        return INSTALL[(sysname, mach)]
    return INSTALL.get((sysname,), 'python3 -m pip install faster-whisper')


def detect_backends():
    import importlib.util as iu
    found = []
    for name, mod in (('mlx', 'mlx_whisper'), ('faster', 'faster_whisper'), ('openai', 'whisper')):
        try:
            if iu.find_spec(mod) is not None:
                found.append(name)
        except (ImportError, ValueError):
            pass
    return found


def merge_number_pieces(heard):
    """Whisper sometimes writes '5,000' as '5' and ',000': glue those back together."""
    out = []
    for text, st, en in heard:
        if out and re.match(r'^[,.]\d', text) and re.search(r'\d$', out[-1][0]):
            pt, ps, _ = out[-1]
            out[-1] = (pt + text, ps, en)
        else:
            out.append((text, st, en))
    return out


def transcribe(audio, backend, model, language, prompt):
    """Returns [(word, start, end)]."""
    out = []
    if backend == 'mlx':
        import mlx_whisper
        repo = model
        if '/' not in repo:
            repo = 'mlx-community/whisper-large-v3-turbo' if repo in ('turbo', 'large-v3-turbo') else 'mlx-community/whisper-%s-mlx' % repo
        kw = dict(path_or_hf_repo=repo, word_timestamps=True, language=language, condition_on_previous_text=False)
        if prompt:
            kw['initial_prompt'] = prompt
        res = mlx_whisper.transcribe(str(audio), **kw)
        for seg in res['segments']:
            for w in seg.get('words', []):
                out.append((w['word'].strip(), float(w['start']), float(w['end'])))
    elif backend == 'faster':
        from faster_whisper import WhisperModel
        m = WhisperModel(model, device='auto', compute_type='auto')
        segs, _ = m.transcribe(str(audio), word_timestamps=True, language=language, initial_prompt=prompt or None,
                               condition_on_previous_text=False)
        for seg in segs:
            for w in seg.words or []:
                out.append((w.word.strip(), float(w.start), float(w.end)))
    elif backend == 'openai':
        import whisper
        m = whisper.load_model('turbo' if model == 'large-v3-turbo' else model)
        res = m.transcribe(str(audio), word_timestamps=True, language=language, initial_prompt=prompt or None,
                           condition_on_previous_text=False, fp16=False)
        for seg in res['segments']:
            for w in seg.get('words', []):
                out.append((w['word'].strip(), float(w['start']), float(w['end'])))
    return merge_number_pieces([w for w in out if w[0]])


# ---------------------------------------------------------------- alignment (edit distance over normalised tokens)
def canon_variant(w):
    """Canonical form for British/American spellings and singular/plural, so close pairs compare equal."""
    for a, b in (('isations', 'izations'), ('isation', 'ization'), ('ising', 'izing'), ('ised', 'ized'), ('ises', 'izes'), ('ise', 'ize'),
                 ('yses', 'yzes'), ('yse', 'yze'), ('ours', 'ors'), ('our', 'or'), ('tres', 'ters'), ('tre', 'ter'), ('ogue', 'og')):
        if w.endswith(a) and len(w) > len(a) + 2:
            w = w[:-len(a)] + b
            break
    if w.endswith('ies') and len(w) > 4:
        w = w[:-3] + 'y'
    elif w.endswith('es') and len(w) > 4:
        w = w[:-2]
    elif w.endswith('s') and len(w) > 3:
        w = w[:-1]
    return w


def is_variant(a, b):
    return a != b and canon_variant(a) == canon_variant(b)


def tok_cost(a, b, cache):
    if a == b:
        return 0.0
    if is_variant(a, b):
        return 0.1
    k = (a, b)
    c = cache.get(k)
    if c is None:
        r = difflib.SequenceMatcher(None, a, b).ratio()
        if r >= 0.6 or (min(len(a), len(b)) >= 3 and (a.startswith(b) or b.startswith(a))):
            c = 0.4
        else:
            c = 1.3
        cache[k] = c
    return c


def align_tokens(S, T):
    """Banded Levenshtein. Returns list of (op, si, tj): op in match, sub, missing (script token not heard), extra."""
    n, m = len(S), len(T)
    band = max(80, int(0.2 * max(n, m)))
    INF = 1e18
    cache = {}
    rows = []  # (lo, costs, ptrs)
    for i in range(n + 1):
        c = i * m / n if n else 0
        lo, hi = max(0, int(c - band)), min(m, int(c + band) + 1)
        if i == n:
            hi = m
        costs = [INF] * (hi - lo + 1)
        ptrs = bytearray(hi - lo + 1)
        prev = rows[-1] if rows else None
        for j in range(lo, hi + 1):
            k = j - lo
            best, b = INF, 0
            if i == 0 and j == 0:
                best = 0.0
            if prev is not None:
                plo, pcosts, _ = prev
                if j > 0 and plo <= j - 1 < plo + len(pcosts):
                    v = pcosts[j - 1 - plo] + tok_cost(S[i - 1], T[j - 1], cache)
                    if v < best:
                        best, b = v, 1
                if plo <= j < plo + len(pcosts):
                    v = pcosts[j - plo] + 1.0
                    if v < best:
                        best, b = v, 2
            if j > lo and k > 0:
                v = costs[k - 1] + 1.0
                if v < best:
                    best, b = v, 3
            costs[k], ptrs[k] = best, b
        rows.append((lo, costs, ptrs))
    ops = []
    i, j = n, m
    while i > 0 or j > 0:
        lo, _, ptrs = rows[i]
        b = ptrs[j - lo]
        if b == 1:
            ops.append(('match' if S[i - 1] == T[j - 1] else 'sub', i - 1, j - 1))
            i, j = i - 1, j - 1
        elif b == 2:
            ops.append(('missing', i - 1, None))
            i -= 1
        elif b == 3:
            ops.append(('extra', None, j - 1))
            j -= 1
        else:
            break
    ops.reverse()
    return ops


def align_script(script, heard, duration):
    """script: [(shot_idx, text)], heard: [(word,start,end)].
    Returns (words[{word,start,end,shot}], report dict)."""
    S, Sown = [], []
    for wi, (_, text) in enumerate(script):
        for t in norm_tokens(text):
            S.append(t)
            Sown.append(wi)
    T, Town, Tt = [], [], []
    for hi, (text, st, en) in enumerate(heard):
        toks = norm_tokens(text)
        if not toks:
            continue
        wts = [len(t) + 1.0 for t in toks]
        tot = sum(wts)
        a = st
        for t, w in zip(toks, wts):
            b = a + (en - st) * w / tot
            T.append(t)
            Town.append(hi)
            Tt.append((a, b))
            a = b
    # glue heard fragments that together spell one script word ("sun" + "flower" -> "sunflower")
    sset = set(S)
    k = 0
    while k < len(T) - 1:
        if T[k] + T[k + 1] in sset and not (T[k] in sset and T[k + 1] in sset):
            T[k:k + 2] = [T[k] + T[k + 1]]
            Tt[k:k + 2] = [(Tt[k][0], Tt[k + 1][1])]
            Town[k:k + 2] = [Town[k]]
        k += 1
    if not S:
        die('the script has no words')
    if not T:
        die('speech-to-text returned no words; is the audio silent?')
    ops = align_tokens(S, T)
    stime = [None] * len(S)
    sstat = [None] * len(S)
    sheard = [None] * len(S)
    extra_heard = []
    for op, si, tj in ops:
        if op in ('match', 'sub'):
            stime[si] = Tt[tj]
            sstat[si] = op
            sheard[si] = T[tj]
        elif op == 'missing':
            sstat[si] = 'missing'
        else:
            extra_heard.append(tj)
    # interpolate times of unheard tokens between their timed neighbours, weighted by length
    i = 0
    while i < len(S):
        if stime[i] is not None:
            i += 1
            continue
        j = i
        while j < len(S) and stime[j] is None:
            j += 1
        left = stime[i - 1][1] if i > 0 else 0.0
        right = stime[j][0] if j < len(S) else duration
        if right < left:
            right = left
        wts = [len(S[k]) + 2.0 for k in range(i, j)]
        tot = sum(wts)
        a = left
        for k, w in zip(range(i, j), wts):
            b = a + (right - left) * w / tot
            stime[k] = (a, b)
            a = b
        i = j
    # script token -> script word
    nwords = len(script)
    first, last = [None] * nwords, [None] * nwords
    for ti, wi in enumerate(Sown):
        if first[wi] is None:
            first[wi] = ti
        last[wi] = ti
    words = []
    pend = 0.0
    for wi, (shot_i, text) in enumerate(script):
        if first[wi] is None:  # a word with no letters or digits (a dash): zero length at the previous end
            st = en = pend
        else:
            st, en = stime[first[wi]][0], stime[last[wi]][1]
        st = max(st, words[-1]['start'] if words else 0.0)
        en = max(en, st)
        if words and words[-1]['end'] > st:  # never let words overlap
            words[-1]['end'] = max(words[-1]['start'], st)
        words.append({'word': text, 'start': st, 'end': en, 'shot': shot_i})
        pend = en
    # report
    issues = []
    close = []
    for wi, (shot_i, text) in enumerate(script):
        if first[wi] is None:
            continue
        toks = range(first[wi], last[wi] + 1)
        st = [sstat[t] for t in toks]
        if all(s == 'match' for s in st):
            continue
        if all(s == 'match' or (s == 'sub' and is_variant(S[t], sheard[t])) for s, t in zip(st, toks)):
            close.append((wi, text, ' '.join(sheard[t] for t in toks)))
            continue
        if all(s == 'missing' for s in st):
            issues.append(('missing', wi, text, ''))
        else:
            heard_txt = ' '.join(sheard[t] for t in toks if sheard[t])
            kind = 'substituted' if any(s in ('sub', 'match') for s in st) else 'missing'
            if any(s == 'missing' for s in st):
                kind = 'partly missing'
            issues.append((kind, wi, text, heard_txt))
    extras = []
    seen = set()
    for tj in extra_heard:
        hi = Town[tj]
        if hi in seen:
            continue
        seen.add(hi)
        extras.append((heard[hi][0], heard[hi][1]))
    stats = {'script_words': nwords, 'heard_words': len(heard), 'issues': issues, 'extras': extras, 'close': close,
             'clean': nwords - len(issues)}
    return words, stats


# ---------------------------------------------------------------- estimated timings (no audio)
def estimate(script, wpm, tail):
    """Words spread over the time wpm implies; commas and full stops add a pause. Returns (words, duration)."""
    total_speech = len(script) * 60.0 / wpm
    pauses = []
    for _, t in script:
        t = t.rstrip('"\'”’)')
        pauses.append(0.35 if t[-1:] in '.!?' else 0.15 if t[-1:] in ',;:' else 0.0)
    pause_total = sum(pauses)
    speech = max(total_speech - pause_total, total_speech * 0.5)
    scale = total_speech / (speech + pause_total) if (speech + pause_total) else 1.0
    lens = [max(1, len(re.sub(r'\W', '', t))) + 2.0 for _, t in script]
    sumlen = sum(lens)
    out, t = [], 0.0
    for (shot_i, text), ln, p in zip(script, lens, pauses):
        d = speech * ln / sumlen * scale
        out.append({'word': text, 'start': t, 'end': t + d, 'shot': shot_i})
        t += d + p * scale
    return out, (out[-1]['end'] + tail)


# ---------------------------------------------------------------- shots
def fill_shots(shots, words, duration, fps, lead):
    nshots = len(shots)
    by_shot = [[] for _ in range(nshots)]
    for w in words:
        by_shot[w['shot']].append(w)
    for i, ws in enumerate(by_shot):
        if not ws:
            die('shot %s has no words' % shots[i].get('id', i + 1))
    starts = [0.0]
    for i in range(1, nshots):
        prev_end = by_shot[i - 1][-1]['end']
        nxt = by_shot[i][0]['start']
        b = max(prev_end, nxt - lead)
        if nxt > starts[-1]:
            b = min(b, nxt)
        starts.append(max(b, starts[-1] + 0.02))
    ends = starts[1:] + [duration]
    total_frames = int(round(duration * fps))
    sf = [min(int(round(s * fps)), total_frames) for s in starts]
    for i in range(1, nshots):
        sf[i] = max(sf[i], sf[i - 1] + 1)
    dfs = [sf[i + 1] - sf[i] for i in range(nshots - 1)] + [max(1, total_frames - sf[-1])]
    for i, s in enumerate(shots):
        st, en = starts[i], ends[i]
        s['start'] = round(st, 3)
        s['end'] = round(en, 3)
        s['startFrame'] = sf[i]
        s['durationInFrames'] = dfs[i]
        s['words'] = [{'word': w['word'], 'start': round(max(0.0, w['start'] - st), 3), 'end': round(max(0.0, w['end'] - st), 3)}
                      for w in by_shot[i]]
    return sum(dfs)


def write_report(path, stats, shots, fps, total_frames, duration, mode, backend, issues_text):
    L = ['# Alignment report', '',
         '- Mode: %s' % mode,
         '- Script words: %d, transcribed words: %s' % (stats['script_words'], stats['heard_words'] if stats['heard_words'] is not None else 'n/a'),
         '- Duration: %.2fs, %d frames at %d fps, %d shots' % (duration, total_frames, fps, len(shots)), '']
    short = [s for s in shots if s['durationInFrames'] / fps < SHORT_SHOT_S]
    long_ = [s for s in shots if s['durationInFrames'] / fps > LONG_SHOT_S]
    L.append('## Shot lengths')
    L.append('')
    L.append('- Shorter than %.1fs: %s' % (SHORT_SHOT_S, ', '.join('%s (%.2fs)' % (s.get('id'), s['durationInFrames'] / fps) for s in short) or 'none'))
    L.append('- Longer than %.1fs: %s' % (LONG_SHOT_S, ', '.join('%s (%.2fs)' % (s.get('id'), s['durationInFrames'] / fps) for s in long_) or 'none'))
    L.append('')
    L.append('## Transcript versus script')
    L.append('')
    if stats['heard_words'] is None:
        L.append('Not applicable: timings were estimated from word counts.')
    else:
        L.append('%d of %d script words matched (%d of them as a close spelling variant, listed at the end). Listed below: real differences. Check each one by ear or in the audio.' % (
            stats['clean'], stats['script_words'], len(stats['close'])))
        L.append('')
        if stats['issues']:
            L.append('| Kind | Script word | Heard | At (s) | Shot |')
            L.append('|---|---|---|---|---|')
            for kind, wi, text, heard in stats['issues']:
                w = stats['words'][wi]
                L.append('| %s | %s | %s | %.2f | %s |' % (kind, text, heard or '-', w['start'], stats['shot_ids'][w['shot']]))
        else:
            L.append('No substitutions or missing words.')
        L.append('')
        if stats['extras']:
            L.append('Extra words heard that are not in the script: ' + ', '.join('"%s" (%.2fs)' % (t, s) for t, s in stats['extras']))
        else:
            L.append('No extra words heard.')
        if stats['close']:
            L.append('')
            L.append('### Close spelling variants (probably fine)')
            L.append('')
            L.append('Heard as a British/American spelling or singular/plural variant of the script word; timing is used as normal. The script spelling is kept.')
            L.append('')
            L.append(', '.join('%s (heard %s)' % (t, h) for _, t, h in stats['close']))
    Path(path).write_text('\n'.join(L) + '\n', encoding='utf-8')
    return short, long_


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(
        description='Voiceover + script -> word timings (audio/words.json) and shot timings (shots.json). '
                    'The shot "line"s joined are the script and are the truth for spelling.',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog='Example: python3 scripts/align-words.py episodes/001-my-episode --prepare --tempo 1.1')
    ap.add_argument('episode', help='episode folder containing shots.json and audio/')
    ap.add_argument('--fps', type=int, default=30, help='frames per second of the video (default 30)')
    ap.add_argument('--prepare', action='store_true', help='first make audio/vo.mp3 from audio/vo-raw.* (trim silences, tempo, mono 48 kHz)')
    ap.add_argument('--tempo', type=float, default=1.0, help='with --prepare: speed-up factor, 0.5 to %.2f (default 1.0)' % MAX_TEMPO)
    ap.add_argument('--max-pause', type=float, default=0.5, help='with --prepare: pauses longer than this many seconds are shortened (default 0.5)')
    ap.add_argument('--loudnorm', type=float, default=None, metavar='LUFS', help='with --prepare: normalise the voice to this integrated LUFS (default: studio.json sound.targetLufs, else -16)')
    ap.add_argument('--no-loudnorm', action='store_true', help='with --prepare: do not normalise loudness')
    ap.add_argument('--root', default='.', help='project root holding public/ and studio.json (default: current folder)')
    ap.add_argument('--backend', choices=['mlx', 'faster', 'openai'], help='force a speech-to-text backend (default: first one installed)')
    ap.add_argument('--model', default=None, help='whisper model: tiny, base, small, medium, large-v3-turbo (most accurate, ~1.6 GB download), a .en variant, or a Hugging Face repo for mlx (default small.en for English, small otherwise)')
    ap.add_argument('--language', default='en', help='spoken language code (default en)')
    ap.add_argument('--prompt', action='store_true', help='give the script text to whisper as a spelling hint (off by default: it can make whisper loop or hallucinate)')
    ap.add_argument('--words-json', metavar='FILE', help='use these timings instead of running speech-to-text: [{word,start,end}] or whisper JSON')
    ap.add_argument('--no-audio', action='store_true', help='no voiceover yet: estimate timings from word counts (needs --wpm)')
    ap.add_argument('--wpm', type=float, default=None, help='with --no-audio: speaking speed in words per minute (default 200)')
    ap.add_argument('--lead', type=float, default=0.06, help='seconds before a shot\'s first word at which the cut falls (default 0.06)')
    ap.add_argument('--tail', type=float, default=0.3, help='with --no-audio: seconds of silence after the last word (default 0.3)')
    args = ap.parse_args()

    ep = Path(args.episode)
    shots_path = ep / 'shots.json'
    if not shots_path.exists():
        die('%s not found' % shots_path)
    data = json.loads(shots_path.read_text(encoding='utf-8'))
    shots = data['shots'] if isinstance(data, dict) else data
    script = load_script(shots)
    audio_dir = ep / 'audio'
    audio_dir.mkdir(exist_ok=True)

    stats = {'script_words': len(script), 'heard_words': None, 'issues': [], 'extras': [], 'clean': len(script)}
    backend_used = None
    if args.no_audio:
        wpm = args.wpm or 200.0
        words, duration = estimate(script, wpm, args.tail)
        mode = 'ESTIMATED from word counts at %.0f wpm (no voiceover)' % wpm
        if isinstance(data, dict):
            data['timing'] = {'mode': 'estimated', 'wpm': wpm}
    else:
        need_ffmpeg()
        if args.prepare:
            ln = None if args.no_loudnorm else (args.loudnorm if args.loudnorm is not None else target_lufs(Path(args.root)))
            audio = prepare(ep, args.tempo, args.max_pause, ln, script)
        else:
            audio = find_audio(audio_dir, 'vo')
            if audio is None:
                die('no %s/vo.(mp3|wav|m4a). Put the voiceover there, or use --prepare with audio/vo-raw.*, or --no-audio --wpm 200 for estimated timings. '
                    'No voiceover tool? See references/audio-tools.md for recording or text-to-speech one-liners.' % audio_dir)
        duration = audio_duration(audio)
        if args.words_json:
            heard = merge_number_pieces(words_from_json(json.loads(Path(args.words_json).read_text(encoding='utf-8'))))
            backend_used = 'words-json'
        else:
            found = detect_backends()
            if args.backend:
                if args.backend not in found:
                    die('backend %s is not installed. Install with: %s' % (args.backend, {'mlx': 'python3 -m pip install mlx-whisper', 'faster': 'python3 -m pip install faster-whisper', 'openai': 'python3 -m pip install openai-whisper'}[args.backend]), 2)
                backend = args.backend
            elif found:
                backend = found[0]
            else:
                print('align-words: no speech-to-text backend is installed (looked for mlx-whisper, faster-whisper, openai-whisper).\n'
                      '  Install one with:  %s\n'
                      '  or supply your own timings with  --words-json FILE  or use  --no-audio --wpm 200  for estimates.' % install_line(),
                      file=sys.stderr)
                sys.exit(2)
            model = args.model or ('small.en' if args.language == 'en' else 'small')
            prompt = ' '.join(t for _, t in script)[:900] if args.prompt else None
            print('transcribing %s with %s (%s) ...' % (audio, backend, model))
            heard = transcribe(audio, backend, model, args.language, prompt)
            backend_used = '%s %s' % (backend, model)
        words, stats = align_script(script, heard, duration)
        stats['heard_words'] = len(heard)
        if len(heard) > 1.3 * len(script) or stats['clean'] < 0.6 * len(script):
            print('\nWARNING: only %d of %d script words matched and %d words were heard (script has %d). The transcript looks wrong '
                  '(whisper looping, wrong script, or a different recording). Check audio/align-report.md before trusting these timings; '
                  'try --model small or --backend with another engine.\n' % (stats['clean'], len(script), len(heard), len(script)), file=sys.stderr)
        mode = 'ALIGNED to %s via %s' % (audio.name, backend_used)
        if isinstance(data, dict):
            data['timing'] = {'mode': 'aligned', 'source': audio.name}

    total_frames = fill_shots(shots, words, duration, args.fps, args.lead)
    stats['words'] = words
    stats['shot_ids'] = [s.get('id', i + 1) for i, s in enumerate(shots)]
    (audio_dir / 'words.json').write_text(
        json.dumps([{'word': w['word'], 'start': round(w['start'], 3), 'end': round(w['end'], 3)} for w in words], indent=1, ensure_ascii=False) + '\n',
        encoding='utf-8')
    shots_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    short, long_ = write_report(audio_dir / 'align-report.md', stats, shots, args.fps, total_frames, duration, mode, backend_used, None)

    print('\n%s' % mode)
    print('words: %d script words, %s heard; shots: %d; duration %.2fs; total frames %d at %d fps' % (
        len(script), stats['heard_words'] if stats['heard_words'] is not None else 'n/a', len(shots), duration, total_frames, args.fps))
    print('shots shorter than %.1fs: %s' % (SHORT_SHOT_S, ', '.join('%s (%.2fs)' % (s.get('id'), s['durationInFrames'] / args.fps) for s in short) or 'none'))
    print('shots longer than %.1fs:  %s' % (LONG_SHOT_S, ', '.join('%s (%.2fs)' % (s.get('id'), s['durationInFrames'] / args.fps) for s in long_) or 'none'))
    if stats['heard_words'] is not None:
        print('transcript mismatches: %d substituted/missing, %d extra (of %d words); %d close spelling variants (see report)' % (len(stats['issues']), len(stats['extras']), len(script), len(stats['close'])))
        for kind, wi, text, heard_txt in stats['issues'][:40]:
            print('  %-14s "%s"  heard "%s"  at %.2fs (shot %s)' % (kind, text, heard_txt, words[wi]['start'], stats['shot_ids'][words[wi]['shot']]))
        for t, s in stats['extras'][:20]:
            print('  extra          "%s" at %.2fs' % (t, s))
    print('wrote %s, %s, %s' % (audio_dir / 'words.json', shots_path, audio_dir / 'align-report.md'))
    if not args.no_audio:
        publish_voiceover(ep, audio, Path(args.root))


if __name__ == '__main__':
    main()
