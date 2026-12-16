"""Group a channel's scored videos by title pattern and give each pattern's median score.

Reads the JSON that outliers.py writes (--mode youtube) and tags each scored title with
the patterns below. A title can carry several. Only videos with a score are counted
(not "too_new", not "not_scored") and only on lifetime views: early videos (3 to 29 days
old, scored on views per day) run high and are left out. Groups (Shorts, long-form) are
kept apart.

    py title_patterns.py --in scored.json [--out patterns.json]

Patterns: number, question, how-to, I tried, versus, negative, curiosity, series
(an episode marker such as "Ep 12", "Part 3", "Day 2", or the same name after "|").
A pattern with under 5 videos is "too few to tell". Standard library only.
"""
# License: MIT

import argparse, json, re, statistics, sys

MIN_N = 5
EPISODE = re.compile(r"\b(?:ep|episode|part|day|week|no\.?)\s*#?\d+\b|#\d+\b", re.I)
PATTERNS = [
    ("number", lambda t: bool(re.search(r"\d", EPISODE.sub("", t)))),
    ("question", lambda t: "?" in t),
    ("how-to", lambda t: bool(re.search(r"\bhow (?:to|i|we|do|can)\b", t, re.I))),
    ("I tried", lambda t: bool(re.search(r"\b(?:i|we) (?:tried|tested|spent|made|bought|quit|switched)\b", t, re.I))),
    ("versus", lambda t: bool(re.search(r"\bvs\.?\b|\bversus\b", t, re.I))),
    ("negative", lambda t: bool(re.search(r"\b(?:never|stop|don'?t|worst|mistakes?|wrong|flops?|fail\w*|avoid|bad|ruin\w*)\b", t, re.I))),
    ("curiosity", lambda t: bool(re.search(r"\b(?:why|secret|nobody|no one|truth|what happens|the reason|this is)\b", t, re.I))),
]


def series_name(title):
    """Name of the series a title belongs to, or None."""
    if "|" in title:
        tail = EPISODE.sub("", title.split("|", 1)[1].split("·")[0])
        tail = re.sub(r"[\s·\-:]+", " ", tail).strip()
        if tail:
            return tail
    m = EPISODE.search(title)
    if m:
        head = re.sub(r"[\s·\-:|]+$", "", title[:m.start()]).strip()
        return head or m.group(0).split()[0].title()
    return None


def tag(title):
    tags = [name for name, test in PATTERNS if test(title)]
    s = series_name(title)
    if s:
        tags.append(f"series: {s}")
    return tags or ["none of these"]


def summarise(result):
    groups = {}
    for it in result.get("items", []):
        if it.get("score") is None or it.get("early") or not it.get("title"):
            continue
        for t in tag(it["title"]):
            groups.setdefault((it["group"], t), []).append(it)
    out = []
    for (group, pattern), items in sorted(groups.items(), key=lambda kv: (kv[0][0], -len(kv[1]))):
        scores = [i["score"] for i in items]
        row = {"group": group, "pattern": pattern, "n": len(items),
               "median_score": round(statistics.median(scores), 1),
               "outliers": sum(i.get("label") in ("outlier", "standout") for i in items),
               "ids": [i["id"] for i in items]}
        if len(items) < MIN_N:
            row["note"] = "too few to tell"
        out.append(row)
    return {"patterns": out, "min_n": MIN_N}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--in", dest="src", required=True)
    p.add_argument("--out")
    a = p.parse_args(argv)
    with open(a.src, encoding="utf8") as f:
        result = summarise(json.load(f))
    body = json.dumps(result, indent=2, ensure_ascii=False)
    if a.out:
        with open(a.out, "w", encoding="utf8", newline="\n") as f:
            f.write(body + "\n")
        print(a.out)
    else:
        sys.stdout.buffer.write((body + "\n").encode("utf8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
