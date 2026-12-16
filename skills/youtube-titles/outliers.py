# Generated from shared/outliers.py by scripts/sync_shared.py. Do not edit this copy.
"""Score posts or videos against the account's usual, and name the outliers.

The usual is the median reach or views of the account's own posts. A score is
an item's value divided by that usual: 2.0 means twice the usual.

Run it:
    py outliers.py --mode instagram --in items.json [--today 2026-12-14] [--out result.json]
    py outliers.py --mode youtube --in videos.json --short-max-s 60
    cat items.json | py outliers.py --mode instagram
Or import it:
    from outliers import score
    result = score(items, "youtube", "2026-12-14")

Input: a JSON list (or {"items": [...]}) of objects with
    id          any string or number
    date        ISO date or datetime ("2026-11-02", "2026-11-02T15:04:05+0000")
    value       reach or views; null or anything not a number skips the item
    group       optional: reel / image / carousel (Instagram), long / short (YouTube)
    duration_s  optional (YouTube uses it when group is missing): seconds as a
                number or numeric string, or ISO 8601 as YouTube sends it
                ("PT2M2S", "PT29S", "PT1H3M"). "duration" is read when
                duration_s is absent. Unreadable, or an ISO zero ("P0D", a live
                stream), puts the video in group "unknown".
    paid_value  optional: the part of value that came from ads. When given, the
                item is scored on organic = value - paid_value (never below 0),
                and organic is what goes into the usual too. null = not given.
    title       optional, passed through
Items with no usable date or value, or a paid_value that is given but not a
number, are skipped and counted in "skipped".

Paid views (both modes): an item with paid_value also gets paid_value,
organic_value, total_score (value against the same usual; never used for a
label) and promoted (true when paid_value is at least half of value). Its score
and label come from organic only, so a boosted post is never an outlier or a
standout on its total. Items without paid_value get none of these fields.

Each group carries "usual_from", a plain line naming what the usual was built from
("last 28 days", "all 15 posts at least 3 days old", "last 50 uploads at least
30 days old"), and "widened" (true when Instagram fell back to all posts).

Instagram and Facebook (--mode instagram):
    Usual: the median value of the group's posts at least 3 days old dated in
    the 28 days up to today. If fewer than 5 qualify, the usual is widened: for
    each post it is the median of every other post at least 3 days old in the
    input, and basis / usual_basis say so. "Too few to tell" applies only when
    that widened set is still under 5. Scored: posts at least 3 days old dated in
    the last --window-days (30) days; a post may be part of its own usual.
    Posts under 3 days old are "too_new" (reach is still climbing). Reels are
    scored apart from images and carousels, which are scored together, unless
    --groups-as-given. Items with no group (Facebook) form one group, "posts".
    "outside_window" counts the valid posts dated before the scoring window
    (--window-days or more days old); they are left out of "items".

YouTube (--mode youtube):
    Groups: long-form and Shorts. With no group, a video of --short-max-s (180)
    seconds or less is a Short. Set it to what the channel's own data shows
    (for example 60 if all its Shorts are under a minute). Usual: the median
    views of the group's most recent --recent (50) uploads that are at least
    30 days old. Scored: the videos in that recent set and every video newer
    than it. Older videos get label "not_scored" (counted in "not_scored"), so
    an old hit is not called an outlier against today's level.
      30 days or older:  views / usual                     basis "views"
      3 to 29 days old:  (views / days since publish)
                         / median over the usual's videos of
                           (views / min(days since publish, 365))
                                                           basis "views_per_day", early true
    New videos get most of their views early, so a new video's pace beats older
    videos' lifetime pace and the early score runs high: an early video can be
    an outlier but never a standout. Treat it as a first read, not a verdict.
    Videos under 3 days old are "too_new" and not scored.

Labels, from the score rounded to one decimal: standout (over 5), outlier
(2 or more), weak (0.5 or less), otherwise usual. Per group, these override:
    under 5 items behind the usual (after any widening): no labels,
        note "too few to tell"
    usual of 0: no scores, note "usual is zero"
    usual under 50: outlier and standout also need a value of 100 or more,
        note "too quiet to judge single posts"
Nothing is estimated or filled in: every number comes from the input.
"""
# License: MIT

import argparse, json, re, statistics, sys
from datetime import date, datetime, timedelta

MIN_BASELINE, QUIET_USUAL, QUIET_FLOOR, SETTLE_DAYS = 5, 50, 100, 3
IG_BASELINE_DAYS, YT_MATURE_DAYS, PACE_CAP_DAYS = 28, 30, 365
TOO_FEW, ZERO, QUIET = "too few to tell", "usual is zero", "too quiet to judge single posts"
IG_KINDS = {"reel": "reels", "reels": "reels", "video": "reels", "image": "images_and_carousels",
            "photo": "images_and_carousels", "carousel": "images_and_carousels",
            "carousel_album": "images_and_carousels", "album": "images_and_carousels"}
YT_KINDS = {"short": "shorts", "shorts": "shorts", "long": "long-form", "long-form": "long-form",
            "longform": "long-form", "long_form": "long-form", "video": "long-form"}


def parse_date(raw):
    """Return the calendar date of an ISO date or datetime string, or None."""
    if not isinstance(raw, str) or not raw.strip():
        return None
    s = raw.strip()
    if s.endswith(("Z", "z")):
        s = s[:-1] + "+00:00"
    if len(s) > 10 and s[-5] in "+-" and s[-4:].isdigit():  # +0000 -> +00:00
        s = s[:-2] + ":" + s[-2:]
    try:
        return datetime.fromisoformat(s).date()
    except ValueError:
        return None


def parse_value(raw):
    """Return a non-negative number (or a numeric string's number), or None. Never guesses."""
    try:
        x = float(raw.strip()) if isinstance(raw, str) else raw
    except ValueError:
        return None
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x < float("inf"):
        return None
    return int(x) if float(x).is_integer() else x


_NUM = r"(\d+(?:[.,]\d+)?)"
ISO_DURATION = re.compile(rf"P(?:{_NUM}W)?(?:{_NUM}D)?(?:T(?:{_NUM}H)?(?:{_NUM}M)?(?:{_NUM}S)?)?", re.I)


def parse_duration(raw):
    """Return seconds from a number, a numeric string or an ISO 8601 duration ("PT2M2S"), or None.

    Years and months are refused (their length is not fixed). An ISO duration of zero ("P0D",
    what YouTube sends for a live stream) is None, so it is never called a Short.
    """
    if isinstance(raw, str) and raw.strip()[:1] in ("P", "p"):
        s = raw.strip()
        m = ISO_DURATION.fullmatch(s)
        if not m or not any(m.groups()) or s.upper().endswith("T"):
            return None
        w, d, h, mi, sec = (float(g.replace(",", ".")) if g else 0.0 for g in m.groups())
        total = w * 604800 + d * 86400 + h * 3600 + mi * 60 + sec
        return None if total == 0 else int(total) if total.is_integer() else total
    return parse_value(raw)


def classify(s, value, usual, early=False):
    """Label a rounded score. Quiet accounts need a value of 100+ to stand out; early videos top out at outlier."""
    if s < 2:
        return "weak" if s <= 0.5 else "usual"
    return "usual" if usual < QUIET_USUAL and value < QUIET_FLOOR else "standout" if s > 5 and not early else "outlier"


def _round(x):
    return None if x is None else int(round(x, 1)) if float(round(x, 1)).is_integer() else round(x, 1)


def _iso(d):
    return d.isoformat() if d else None


def _finish(meta, plan):
    """Apply notes and labels to one group. plan: (row, basis, value_for_score, usual_for_score)."""
    usual, count = meta["usual"], meta["baseline_count"]
    meta["note"] = TOO_FEW if count < MIN_BASELINE else ZERO if usual == 0 else \
        QUIET if usual is not None and usual < QUIET_USUAL else None
    out = []
    for row, basis, val, ref in plan:
        # row["value"] is organic when paid_value was given; row["total"] is the value as given
        e = {"id": row["id"], "group": meta["group"], "date": _iso(row["date"]), "value": row["total"],
             "score": None, "label": None, "basis": basis, "early": basis == "views_per_day",
             "usual": _round(ref)}
        if row.get("title") is not None:
            e["title"] = row["title"]
        paid = row["paid"] is not None
        if paid:
            e.update(paid_value=row["paid"], organic_value=row["value"], total_score=None,
                     promoted=row["paid"] > 0 and row["paid"] * 2 >= row["total"])
        if basis in ("too_new", "not_scored"):
            e.update(label=basis, basis=None, usual=None)
        elif ref:  # a usual of 0 or None gives no score
            e["score"] = round(val / ref, 1)
            if paid:  # the total, for reporting only: labels never use it
                e["total_score"] = round((row["total"] / row["age"] if e["early"] else row["total"]) / ref, 1)
            if meta["note"] not in (TOO_FEW, ZERO):
                e["label"] = classify(e["score"], row["value"], usual, e["early"])
        out.append(e)
    meta["usual"] = _round(usual)
    return meta, out


def _instagram_group(name, rows, today, window_days):
    scored = [r for r in rows if r["age"] < window_days]
    base = [r for r in rows if SETTLE_DAYS <= r["age"] < IG_BASELINE_DAYS]
    b_from, b_to = today - timedelta(days=IG_BASELINE_DAYS - 1), today - timedelta(days=SETTLE_DAYS)
    window = {"scored_from": _iso(today - timedelta(days=window_days - 1)), "scored_to": _iso(today),
              "baseline_from": _iso(b_from), "baseline_to": _iso(b_to)}
    plan = []
    if len(base) >= MIN_BASELINE:
        usual = statistics.median(r["value"] for r in base)
        count = len(base)
        first, last = _iso(min(r["date"] for r in base)), _iso(max(r["date"] for r in base))
        basis_text = f"median of {count} posts dated {first} to {last}, each at least {SETTLE_DAYS} days old"
        basis, widened = f"last {IG_BASELINE_DAYS} days", False
        for r in scored:
            plan.append((r, "too_new" if r["age"] < SETTLE_DAYS else "value", r["value"], usual))
    else:
        pool = [r for r in rows if r["age"] >= SETTLE_DAYS]
        usual = statistics.median(r["value"] for r in pool) if pool else None
        sizes = []
        for r in scored:
            if r["age"] < SETTLE_DAYS:
                plan.append((r, "too_new", r["value"], None))
                continue
            others = [p["value"] for p in pool if p is not r]
            sizes.append(len(others))
            plan.append((r, "value", r["value"], statistics.median(others) if others else None))
        count = min(sizes) if sizes else len(pool)
        basis_text = (f"only {len(base)} posts at least {SETTLE_DAYS} days old in the last {IG_BASELINE_DAYS} days, so each "
                      f"post is compared with the median of every other post at least {SETTLE_DAYS} days old "
                      f"in the data ({count} or more posts)")
        window.update(baseline_from=None, baseline_to=None)
        basis, widened = f"all {len(pool)} posts at least {SETTLE_DAYS} days old", True
    meta = {"group": name, "usual": usual, "baseline_count": count, "usual_from": basis, "widened": widened,
            "usual_basis": basis_text, "window": window}
    return _finish(meta, plan)


def _youtube_group(name, rows, recent):
    base = sorted((r for r in rows if r["age"] >= YT_MATURE_DAYS), key=lambda r: r["date"], reverse=True)[:recent]
    usual = statistics.median(r["value"] for r in base) if base else None
    pace = statistics.median(r["value"] / min(r["age"], PACE_CAP_DAYS) for r in base) if base else None
    plan = []
    for r in rows:
        if r["age"] >= YT_MATURE_DAYS and not any(r is b for b in base):  # older than the recent set
            plan.append((r, "not_scored", r["value"], None))
        elif r["age"] < SETTLE_DAYS:
            plan.append((r, "too_new", r["value"], None))
        elif r["age"] < YT_MATURE_DAYS:
            plan.append((r, "views_per_day", r["value"] / r["age"], pace))
        else:
            plan.append((r, "views", r["value"], usual))
    dates = [r["date"] for r in base]
    basis_text = (f"median views of the {len(base)} most recent uploads at least {YT_MATURE_DAYS} days old"
                  + (f" (fewer than 30 exist)" if len(base) < 30 else ""))
    meta = {"group": name, "usual": usual, "usual_per_day": _round(pace), "baseline_count": len(base),
            "usual_from": f"last {len(base)} uploads at least {YT_MATURE_DAYS} days old", "widened": False,
            "usual_basis": basis_text,
            "window": {"baseline_from": _iso(min(dates)) if dates else None,
                       "baseline_to": _iso(max(dates)) if dates else None}}
    return _finish(meta, plan)


def _group_of(item, mode, short_max_s, as_given):
    g = item.get("group")
    g = str(g).strip().lower() if g not in (None, "") else None
    if mode == "instagram":
        return "posts" if g is None else g if as_given else IG_KINDS.get(g, g)
    if g is not None:
        return g if as_given else YT_KINDS.get(g, g)
    d = parse_duration(item["duration_s"] if "duration_s" in item else item.get("duration"))
    return "unknown" if d is None else "shorts" if d <= short_max_s else "long-form"


def score(items, mode, today=None, window_days=30, short_max_s=180, recent=50, groups_as_given=False):
    """Score items (a list of dicts) in mode "instagram" or "youtube". Returns a dict ready for JSON."""
    if mode not in ("instagram", "youtube"):
        raise ValueError("mode must be 'instagram' or 'youtube'")
    if isinstance(items, dict):
        items = items.get("items", [])
    today = parse_date(today) if isinstance(today, str) else today or date.today()
    if today is None:
        raise ValueError("today must be an ISO date like 2026-12-14")
    rows, skipped, groups = [], [], {}
    for it in items:
        it = it if isinstance(it, dict) else {}
        d, v = parse_date(it.get("date")), parse_value(it.get("value"))
        paid_raw = it.get("paid_value")
        paid = None if paid_raw is None else parse_value(paid_raw)
        reason = "no id" if it.get("id") in (None, "") else "bad date" if d is None else \
            "date after today" if d > today else "no value" if v is None else \
            "bad paid_value" if paid_raw is not None and paid is None else None
        if reason:
            skipped.append({"id": it.get("id"), "reason": reason})
            continue
        organic = v if paid is None else max(v - paid, 0)
        organic = int(organic) if float(organic).is_integer() else organic
        row = {"id": it["id"], "date": d, "value": organic, "total": v, "paid": paid,
               "title": it.get("title"), "age": (today - d).days}
        groups.setdefault(_group_of(it, mode, short_max_s, groups_as_given), []).append(row)
    out_groups, out_items = [], []
    for name in sorted(groups):
        if mode == "instagram":
            meta, entries = _instagram_group(name, groups[name], today, window_days)
        else:
            meta, entries = _youtube_group(name, groups[name], recent)
        out_groups.append(meta)
        out_items.extend(entries)
    out_items.sort(key=lambda e: (e["score"] is None, -(e["score"] or 0)))
    pick = lambda e: {k: e[k] for k in ("id", "group", "value", "score", "label")}
    weakest = []
    for meta in out_groups:
        if meta["note"] in (TOO_FEW, ZERO):
            continue
        g_scored = [e for e in out_items if e["group"] == meta["group"] and e["score"] is not None]
        if len(g_scored) >= 10:
            weakest.extend(pick(e) for e in sorted(g_scored, key=lambda e: e["score"])[:5])
    result = {"mode": mode, "today": today.isoformat(), "groups": out_groups, "items": out_items,
              "outliers": [pick(e) for e in out_items if e["label"] in ("standout", "outlier")],
              "weakest": weakest, "skipped": len(skipped), "skipped_items": skipped}
    if mode == "instagram":
        result["window_days"] = window_days
        result["outside_window"] = sum(r["age"] >= window_days for g in groups.values() for r in g)
    else:
        result["not_scored"] = sum(e["label"] == "not_scored" for e in out_items)
    return result


def main(argv=None):
    p = argparse.ArgumentParser(description="Score posts or videos against the account's usual.")
    p.add_argument("--mode", required=True, choices=["instagram", "youtube"])
    p.add_argument("--in", dest="src", default="-", help="JSON file of items; '-' or omitted reads stdin")
    p.add_argument("--today", help="YYYY-MM-DD; defaults to today's date")
    p.add_argument("--out", help="write the result here instead of printing it")
    p.add_argument("--window-days", type=int, default=30, help="Instagram scoring window in days (30)")
    p.add_argument("--short-max-s", type=float, default=180, help="YouTube: longest Short in seconds (180)")
    p.add_argument("--recent", type=int, default=50, help="YouTube: uploads behind the usual (50)")
    p.add_argument("--groups-as-given", action="store_true", help="score each given group on its own")
    a = p.parse_args(argv)
    with (open(a.src, encoding="utf8") if a.src != "-" else open(sys.stdin.fileno(), encoding="utf8", closefd=False)) as f:
        text = f.read()
    try:
        result = score(json.loads(text), a.mode, a.today, a.window_days, a.short_max_s, a.recent, a.groups_as_given)
    except (ValueError, json.JSONDecodeError) as err:
        print(f"outliers.py: {err}", file=sys.stderr)
        return 1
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
