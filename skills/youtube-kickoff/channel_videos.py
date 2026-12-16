"""Read other channels' public videos with the user's own YouTube Data API key (stage 2).

Only public data: titles, dates, durations, views, likes, comments, descriptions, tags and
thumbnail links. No watch time, retention or click-through rate exists for a channel that
isn't yours, so none is returned.

The key is read from the YOUTUBE_API_KEY environment variable (or --key). It is never
written to any file.

    py channel_videos.py search "home espresso" --max 10 [--out channels.json]
        Channels matching a topic, with subscriber and video counts. Costs about 100 quota
        units per search (a free key has 10,000 a day).
    py channel_videos.py videos @somechannel UCxxxxxxxx --max 50 --out social-data/channels/videos.json
        The last --max uploads of each channel (handle, channel id or channel URL).
        About 3 quota units per channel. With --out, writes an index at that path
        and one JSON list per channel next to it (videos-<name>.json). Score each
        list on its own, against that channel's median:
            py outliers.py --mode youtube --in social-data/channels/videos-<name>.json --today YYYY-MM-DD
        Each item has id, date, value (views), duration_s (ISO 8601, as YouTube sends it),
        title, channel, likes, comments, description (first 300 characters), tags, thumbnail.
        Without --out, the printed JSON is a list of channel objects; pass each object's
        items array to outliers.py, not the wrapper.

Standard library only.
"""
# License: MIT

import argparse, json, os, re, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

API = "https://www.googleapis.com/youtube/v3/"


def fetch(endpoint, params, key):
    """GET one Data API endpoint and return the parsed JSON. Raises RuntimeError with the API's message."""
    url = API + endpoint + "?" + urllib.parse.urlencode(dict(params, key=key))
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as err:
        try:
            msg = json.load(err).get("error", {}).get("message", "")
        except Exception:
            msg = ""
        raise RuntimeError(f"YouTube Data API {endpoint}: HTTP {err.code} {msg}".strip()) from None


def channel_ref(ref):
    """Turn a handle, channel id or channel URL into channels.list parameters."""
    ref = ref.strip()
    m = re.search(r"youtube\.com/(?:channel/(UC[\w-]{22})|(@[\w.\-]+))", ref)
    if m:
        ref = m.group(1) or m.group(2)
    if re.fullmatch(r"UC[\w-]{22}", ref):
        return {"id": ref}
    return {"forHandle": ref if ref.startswith("@") else "@" + ref}


def search_channels(query, max_results, key, get=fetch):
    found = get("search", {"part": "snippet", "type": "channel", "q": query,
                           "maxResults": min(max_results, 50)}, key)
    ids = [i["id"]["channelId"] for i in found.get("items", []) if i.get("id", {}).get("channelId")]
    if not ids:
        return []
    info = get("channels", {"part": "snippet,statistics", "id": ",".join(ids)}, key)
    out = []
    for c in info.get("items", []):
        st = c.get("statistics", {})
        out.append({"channel_id": c["id"], "title": c["snippet"].get("title"),
                    "handle": c["snippet"].get("customUrl"),
                    "subscribers": None if st.get("hiddenSubscriberCount") else int(st.get("subscriberCount", 0)),
                    "videos": int(st.get("videoCount", 0)),
                    "url": f"https://www.youtube.com/channel/{c['id']}"})
    return out


def channel_videos(ref, max_results, key, get=fetch):
    ch = get("channels", dict(channel_ref(ref), part="snippet,contentDetails"), key).get("items", [])
    if not ch:
        raise RuntimeError(f"no channel found for {ref!r}")
    ch = ch[0]
    uploads = ch["contentDetails"]["relatedPlaylists"]["uploads"]
    ids, token = [], None
    while len(ids) < max_results:
        params = {"part": "contentDetails", "playlistId": uploads, "maxResults": min(50, max_results - len(ids))}
        if token:
            params["pageToken"] = token
        page = get("playlistItems", params, key)
        ids += [i["contentDetails"]["videoId"] for i in page.get("items", [])]
        token = page.get("nextPageToken")
        if not token:
            break
    items = []
    for start in range(0, len(ids), 50):
        batch = get("videos", {"part": "snippet,contentDetails,statistics", "id": ",".join(ids[start:start + 50])}, key)
        for v in batch.get("items", []):
            sn, st = v.get("snippet", {}), v.get("statistics", {})
            thumbs = sn.get("thumbnails", {})
            best = next((thumbs[k]["url"] for k in ("maxres", "high", "medium", "default") if k in thumbs), None)
            items.append({"id": v["id"], "date": sn.get("publishedAt"),
                          "value": int(st["viewCount"]) if "viewCount" in st else None,
                          "duration_s": v.get("contentDetails", {}).get("duration"),
                          "title": sn.get("title"), "channel": ch["snippet"].get("title"),
                          "likes": int(st["likeCount"]) if "likeCount" in st else None,
                          "comments": int(st["commentCount"]) if "commentCount" in st else None,
                          "description": (sn.get("description") or "")[:300], "tags": sn.get("tags", []),
                          "thumbnail": best, "url": f"https://www.youtube.com/watch?v={v['id']}"})
    return {"channel_id": ch["id"], "channel": ch["snippet"].get("title"), "items": items}


def _slug(text):
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return (s[:40] or "channel")


def _write_json(path, obj):
    with open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")


def export_videos(channels, out_path):
    """Write an index at out_path and one outliers.py item list per channel.

    Returns the item-file paths in channel order. The index is not scorable:
    outliers.py reads each item file, one channel at a time.
    """
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    ext = out.suffix or ".json"
    used, paths, index = set(), [], []
    for ch in channels:
        base = _slug(ch.get("channel") or ch.get("channel_id"))
        name = base
        n = 2
        while name in used:
            name = f"{base}-{n}"
            n += 1
        used.add(name)
        item_path = out.with_name(f"{out.stem}-{name}{ext}")
        items = ch.get("items") or []
        _write_json(item_path, items)
        paths.append(str(item_path))
        index.append({"channel": ch.get("channel"), "channel_id": ch.get("channel_id"),
                      "items_file": item_path.resolve().as_posix(), "videos": len(items)})
    _write_json(out, {"channels": index})
    return paths


def main(argv=None):
    p = argparse.ArgumentParser(description="Other channels' public videos, with your own YouTube Data API key.")
    p.add_argument("--key", default=os.environ.get("YOUTUBE_API_KEY"), help="defaults to $YOUTUBE_API_KEY")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search"); s.add_argument("query"); s.add_argument("--max", type=int, default=10); s.add_argument("--out")
    v = sub.add_parser("videos"); v.add_argument("channels", nargs="+"); v.add_argument("--max", type=int, default=50); v.add_argument("--out")
    a = p.parse_args(argv)
    if not a.key:
        print("channel_videos.py: no API key. Set YOUTUBE_API_KEY (a free key from Google Cloud, "
              "YouTube Data API v3) and run again.", file=sys.stderr)
        return 2
    try:
        if a.cmd == "search":
            result = search_channels(a.query, a.max, a.key)
        else:
            result = [channel_videos(c, a.max, a.key) for c in a.channels]
    except (RuntimeError, urllib.error.URLError) as err:
        print(f"channel_videos.py: {err}", file=sys.stderr)
        return 1
    if a.cmd == "videos" and a.out:
        paths = export_videos(result, a.out)
        print("index: " + Path(a.out).resolve().as_posix())
        for path in paths:
            print("items: " + Path(path).resolve().as_posix())
        return 0
    body = json.dumps(result, indent=2, ensure_ascii=False)
    if a.out:
        _write_json(a.out, result)
        print(Path(a.out).resolve().as_posix())
    else:
        sys.stdout.buffer.write((body + "\n").encode("utf8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
