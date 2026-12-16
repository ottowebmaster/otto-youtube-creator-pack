"""Time a youtube-script script and check its retention beats.

Reads a script saved in the format of script-template.md: frontmatter, then one
"## [BEAT] m:ss" heading per beat. Spoken lines are plain text; lines that start
with "[" (ON SCREEN, B-ROLL, CHANGE, ...) are directions and are not spoken.

    py check_script.py --in script.md [--wpm 150] [--write]

Timing: each beat starts when the spoken words before it end, at --wpm words a
minute (default: the frontmatter's wpm, else 150). A [CHANGE: ...] line marks a
pattern interrupt at the point it appears.

Checks (each "pass", "fail" or "skip"):
    hook_under_15s       the HOOK beat is spoken in 15 seconds or less
    promise_by_30s       a PROMISE beat starts by 0:30
    interrupt_every_90s  from the end of the PROMISE to the CTA, no stretch of
                         over 90 seconds without a CHANGE line or a new beat
                         with a CHANGE line
    payoff_before_cta    a PAYOFF beat exists and starts before the CTA beat
    payoff_before_watch  the PAYOFF starts before watch_line_s (the channel's
                         average view duration without ads), or before half
                         of target_length_s when watch_line_s is null
    length_on_target     total spoken time within 10% of target_length_s
--write puts the computed start time in each heading and the word count and
length in the frontmatter (words, length_s). Standard library only.
"""
# License: MIT

import argparse, json, re, sys

HEAD = re.compile(r"^##\s*\[([A-Z]+)([^\]]*)\]\s*(\d+:\d{2})?\s*$")
WORD = re.compile(r"[A-Za-z0-9'’]+")


def fmt(s):
    s = int(round(s))
    return f"{s // 60}:{s % 60:02d}"


def parse(text):
    """Return (frontmatter dict, body lines)."""
    lines = text.splitlines()
    meta, body = {}, lines
    if lines and lines[0].strip() == "---":
        end = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
        if end:
            for ln in lines[1:end]:
                if ":" in ln and not ln.lstrip().startswith("#"):
                    k, v = ln.split(":", 1)
                    v = v.split(" #", 1)[0].strip().strip('"')
                    meta[k.strip()] = v
            body = lines[end + 1:]
    return meta, body


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def time_script(body, wpm):
    beats, t, changes = [], 0.0, []
    for i, ln in enumerate(body):
        m = HEAD.match(ln.strip())
        if m:
            beats.append({"beat": m.group(1), "label": (m.group(1) + m.group(2)).strip(), "line": i,
                          "start_s": t, "words": 0, "change": False})
            continue
        s = ln.strip()
        if not s or not beats:
            continue
        if s.startswith("["):
            if s.upper().startswith("[CHANGE"):
                beats[-1]["change"] = True
                changes.append(t)
            continue
        n = len(WORD.findall(s))
        beats[-1]["words"] += n
        t += n * 60.0 / wpm
    for b in beats:
        b["length_s"] = b["words"] * 60.0 / wpm
    return beats, t, changes


def check(meta, beats, total, changes):
    by = {}
    for b in beats:
        by.setdefault(b["beat"], b)
    res = {}
    hook = by.get("HOOK")
    res["hook_under_15s"] = "skip" if not hook else "pass" if hook["length_s"] <= 15 else "fail"
    prom = by.get("PROMISE")
    res["promise_by_30s"] = "fail" if not prom else "pass" if prom["start_s"] <= 30 else "fail"
    cta, pay = by.get("CTA"), by.get("PAYOFF")
    if prom and cta:
        start = prom["start_s"] + prom["length_s"]
        marks = sorted(x for x in changes if start <= x <= cta["start_s"])
        points = [start] + marks + [cta["start_s"]]
        gap = max(b - a for a, b in zip(points, points[1:]))
        res["interrupt_every_90s"] = "pass" if gap <= 90 else "fail"
        res["longest_stretch_s"] = round(gap)
    else:
        res["interrupt_every_90s"] = "skip"
    res["payoff_before_cta"] = "pass" if pay and cta and pay["start_s"] < cta["start_s"] else "fail"
    watch, target = num(meta.get("watch_line_s")), num(meta.get("target_length_s"))
    line = watch if watch else target / 2 if target else None
    res["payoff_line_s"] = round(line) if line else None
    res["payoff_before_watch"] = "skip" if not (pay and line) else "pass" if pay["start_s"] < line else "fail"
    res["length_on_target"] = "skip" if not target else "pass" if abs(total - target) <= 0.1 * target else "fail"
    return res


def write_back(text, meta_lines_end, body, beats, total, meta):
    body = list(body)
    for b in beats:
        m = HEAD.match(body[b["line"]].strip())
        body[b["line"]] = f"## [{m.group(1)}{m.group(2)}] {fmt(b['start_s'])}"
    lines = text.splitlines()
    head = lines[:meta_lines_end]
    words = sum(b["words"] for b in beats)
    out = []
    for ln in head:
        k = ln.split(":", 1)[0].strip()
        if k == "words":
            ln = f"words: {words}"
        elif k == "length_s":
            ln = f"length_s: {round(total)}"
        out.append(ln)
    return "\n".join(out + body) + "\n"


def main(argv=None):
    p = argparse.ArgumentParser(description="Time a script and check its retention beats.")
    p.add_argument("--in", dest="src", required=True)
    p.add_argument("--wpm", type=float)
    p.add_argument("--write", action="store_true", help="write start times and counts back into the file")
    a = p.parse_args(argv)
    with open(a.src, encoding="utf8") as f:
        text = f.read()
    meta, body = parse(text)
    wpm = a.wpm or num(meta.get("wpm")) or 150.0
    beats, total, changes = time_script(body, wpm)
    if not beats:
        print("check_script.py: no '## [BEAT] m:ss' headings found", file=sys.stderr)
        return 1
    result = {"wpm": wpm, "words": sum(b["words"] for b in beats), "length_s": round(total),
              "length": fmt(total),
              "beats": [{"beat": b["label"], "start": fmt(b["start_s"]), "start_s": round(b["start_s"]),
                         "length_s": round(b["length_s"]), "words": b["words"], "change": b["change"]} for b in beats],
              "checks": check(meta, beats, total, changes)}
    if a.write:
        n_meta = len(text.splitlines()) - len(body)
        with open(a.src, "w", encoding="utf8", newline="\n") as f:
            f.write(write_back(text, n_meta, body, beats, total, meta))
    sys.stdout.buffer.write((json.dumps(result, indent=2, ensure_ascii=False) + "\n").encode("utf8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
