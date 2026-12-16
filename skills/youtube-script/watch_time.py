# Generated from shared/watch_time.py by scripts/sync_shared.py. Do not edit this copy.
"""Watch time without the ad views, and a channel's usual watch percentage.

YouTube ads bring views that watch far less than the people who chose the video,
so a video's average view duration and percentage are only fair once ad views are
taken out. This script does that from the rows YouTube analytics returns.

Run it:
    py watch_time.py organic --in traffic.json
    py watch_time.py usual --in videos.json [--exclude id1,id2] [--min-views 20]
Or import it:
    from watch_time import organic, usual

organic: input is a report by traffic source, one row per source, as returned by
    youtube_channel_analytics with dimensions ["insightTrafficSourceType"] and
    metrics views, averageViewDuration, averageViewPercentage (any filter: one
    video, or creatorContentType==shorts / ==videoOnDemand for the channel).
    Accepts the whole tool result ({"rows": [...]}) or the list of rows. A row is
    {"dimensions": {"insightTrafficSourceType": "YT_SEARCH"}, "metrics": {...}}
    or flat {"source": "YT_SEARCH", "views": 32, ...}.
    Output:
      views, paid_views (ADVERTISING), organic_views, paid_share (whole %)
      organic_avg_view_s     view-weighted mean of averageViewDuration over the
                             non-ad rows, whole seconds; null when unknown
      organic_avg_view_pct   same for averageViewPercentage, each row capped at
                             100 first (looping Shorts can pass 100); whole %
      capped                 true when a row was over 100
      sources                organic sources, most views first, with share_pct
                             of organic views
      note                   "no organic views", or "too few organic views to
                             judge watch time" when organic views are under 50
      promoted               true when ad views are at least half of all views

usual: input is a report by video, as returned by youtube_channel_analytics with
    dimensions ["video"] and metrics views, averageViewDuration,
    averageViewPercentage. Videos with fewer than --min-views views, or listed in
    --exclude (for example videos found to be mostly ad views), are left out.
    Output: usual_view_pct (median, each capped at 100), usual_view_s (median),
    n, ids_used, left_out, and note "too few to tell" when n is under 5 (then
    both medians are null).
Nothing is estimated: every number comes from the input. Standard library only.
"""
# License: MIT

import argparse, json, statistics, sys

PAID = "ADVERTISING"
MIN_ORGANIC_VIEWS, MIN_VIDEOS, DEFAULT_MIN_VIEWS = 50, 5, 20
TOO_FEW_WATCH, TOO_FEW = "too few organic views to judge watch time", "too few to tell"


def _rows(data):
    if isinstance(data, dict):
        data = data.get("rows", [])
    return [r for r in data if isinstance(r, dict)] if isinstance(data, list) else []


def _num(x):
    if isinstance(x, bool):
        return None
    if isinstance(x, str):
        try:
            x = float(x)
        except ValueError:
            return None
    return x if isinstance(x, (int, float)) and x == x and x >= 0 else None


def _field(row, key):
    for box in (row.get("metrics"), row.get("dimensions"), row):
        if isinstance(box, dict) and key in box:
            return box[key]
    return None


def _weighted(pairs):
    pairs = [(v, x) for v, x in pairs if x is not None and v]
    total = sum(v for v, _ in pairs)
    return None if not total else sum(v * x for v, x in pairs) / total


def organic(data):
    """Summarise a by-traffic-source report with ad views taken out."""
    rows, views, paid, capped, org = _rows(data), 0, 0, False, []
    for r in rows:
        src = _field(r, "insightTrafficSourceType") or _field(r, "source")
        v = _num(_field(r, "views")) or 0
        views += v
        if src == PAID:
            paid += v
            continue
        pct = _num(_field(r, "averageViewPercentage"))
        if pct is not None and pct > 100:
            pct, capped = 100.0, True
        org.append((str(src), v, _num(_field(r, "averageViewDuration")), pct))
    organic_views = views - paid
    s = _weighted((v, d) for _, v, d, _ in org)
    p = _weighted((v, pc) for _, v, _, pc in org)
    sources = sorted(({"source": name, "views": int(v)} for name, v, _, _ in org if v), key=lambda x: -x["views"])
    for x in sources:
        x["share_pct"] = round(100 * x["views"] / organic_views) if organic_views else 0
    note = "no organic views" if organic_views <= 0 else TOO_FEW_WATCH if organic_views < MIN_ORGANIC_VIEWS else None
    return {"views": int(views), "paid_views": int(paid), "organic_views": int(organic_views),
            "paid_share": round(100 * paid / views) if views else 0,
            "promoted": bool(paid) and paid * 2 >= views,
            "organic_avg_view_s": None if s is None or note == "no organic views" else round(s),
            "organic_avg_view_pct": None if p is None or note == "no organic views" else round(p),
            "capped": capped, "sources": sources, "note": note}


def usual(data, min_views=DEFAULT_MIN_VIEWS, exclude=()):
    """Median watch percentage and duration of a channel's videos (a by-video report)."""
    exclude, used, left, pcts, secs = set(exclude), [], [], [], []
    for r in _rows(data):
        vid = _field(r, "video")
        v = _num(_field(r, "views")) or 0
        pct, sec = _num(_field(r, "averageViewPercentage")), _num(_field(r, "averageViewDuration"))
        if vid in exclude or v < min_views or pct is None:
            left.append(vid)
            continue
        used.append(vid)
        pcts.append(min(pct, 100.0))
        if sec is not None:
            secs.append(sec)
    few = len(used) < MIN_VIDEOS
    return {"usual_view_pct": None if few else round(statistics.median(pcts)),
            "usual_view_s": None if few or not secs else round(statistics.median(secs)),
            "n": len(used), "ids_used": used, "left_out": left, "min_views": min_views,
            "note": TOO_FEW if few else None}


def main(argv=None):
    p = argparse.ArgumentParser(description="Watch time without ad views, and the usual watch percentage.")
    p.add_argument("command", choices=["organic", "usual"])
    p.add_argument("--in", dest="src", default="-", help="JSON file; '-' or omitted reads stdin")
    p.add_argument("--exclude", default="", help="usual: comma-separated video ids to leave out")
    p.add_argument("--min-views", type=int, default=DEFAULT_MIN_VIEWS, help="usual: fewest views a video needs (20)")
    a = p.parse_args(argv)
    with (open(a.src, encoding="utf8") if a.src != "-" else open(sys.stdin.fileno(), encoding="utf8", closefd=False)) as f:
        try:
            data = json.load(f)
        except json.JSONDecodeError as err:
            print(f"watch_time.py: {err}", file=sys.stderr)
            return 1
    if a.command == "organic":
        result = organic(data)
    else:
        result = usual(data, a.min_views, [x for x in a.exclude.split(",") if x])
    sys.stdout.buffer.write((json.dumps(result, indent=2, ensure_ascii=False) + "\n").encode("utf8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
