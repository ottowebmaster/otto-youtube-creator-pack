"""Build YouTube thumbnails in code from the user's own photos, render them to 1280x720 PNGs and check them.

Run it:
    py make_thumbnails.py spec.json --out out/youtube-thumbnail/<date>-<slug>

spec.json (paths are relative to the spec file):
{
  "title": "The video's title (shown on the contact sheet, never on the thumbnail)",
  "brand": {"bg": "#101820", "ink": "#FFFFFF", "accent": "#FFC93C", "band": "#101820",
            "font_file": null, "font_name": null, "logo": null},
  "variants": [
    {"layout": "photo-left", "words": "Three words here", "accent_word": 2,
     "photo": "me.jpg", "photo2": null, "focus": "50% 30%", "fit": "cover", "framed": false, "cutout": false,
     "pattern": "Which pattern this follows, with its evidence",
     "reference": "a screenshot the user gave of the video this learned from, or null"}
  ]
}
Layouts: photo-left, photo-right, full-bleed, split (needs photo and photo2; words = one word per side),
type-only (no photo). "accent_word" is the 1-based word shown in the accent colour (0 or absent: none).

For each variant it writes thumb-N.html, thumb-N.png (1280x720), thumb-N-small.png (168x94, the size of a
phone search result), and at the end contact-sheet.png and report.json. It prints one JSON summary line.

Checks per variant, all in report.json:
    words        at most 4 words of text on the image
    title_echo   the words don't repeat the title (over half the words shared is flagged)
    fits         the words fit their box at 96 px or larger (96 px at 1280 wide is about 12.6 px in the
                 168 px preview, the smallest that stays readable there)
    timestamp    no text or logo inside the bottom-right 200x100 px, where YouTube shows the length
    contrast     text and accent colour against the solid colour behind them: 4.5:1 or more
    size         1280x720 and under 2 MB; when the PNG is over, a JPEG is written as well and checked
    photo        whether a photo was used, and whether its background was removed or it is a clean crop
Exit codes: 0 all checks pass, 2 rendered but a check failed (read report.json), 1 bad spec,
3 Playwright missing (see render_png.py). Background removal uses the rembg package only if it is
already installed; this script never installs anything and never calls an image generator.
"""
# License: MIT

import argparse, html, json, pathlib, re, string, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import render_png  # noqa: E402  (the copy in this folder)

W, H = 1280, 720
SMALL_W, SMALL_H = 168, 94
MAX_BYTES = 2 * 1024 * 1024          # YouTube's limit for a custom thumbnail
MIN_PX, MAX_PX = 96, 190             # word sizes tried, largest first
STAMP = (W - 200, H - 100, W, H)     # bottom-right box the video length covers
LAYOUTS = {"photo-left", "photo-right", "full-bleed", "split", "type-only"}
FONT_STACK = '"Arial Black", "Segoe UI Black", "Helvetica Neue", Arial, "Liberation Sans", "DejaVu Sans", sans-serif'
STOP = {"a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "my", "your", "i", "is", "it", "this", "with", "how", "why"}
DEFAULT_BRAND = {"bg": "#101820", "ink": "#FFFFFF", "accent": "#FFC93C", "band": None}

CHECK_JS = """() => {
  const out = {boxes: [], fit: []};
  document.querySelectorAll('[data-check]').forEach(el => {
    const r = el.getBoundingClientRect();
    out.boxes.push({what: el.dataset.check, text: (el.innerText || '').trim().replace(/\\s+/g, ' '),
                    left: r.left, top: r.top, right: r.right, bottom: r.bottom});
  });
  document.querySelectorAll('[data-fit]').forEach(el => out.fit.push({
    text: (el.innerText || '').trim().replace(/\\s+/g, ' '), px: +el.dataset.fitPx, overflow: !!el.dataset.overflow}));
  return out;
}"""


# ---------- colour ----------

def hex_rgb(value):
    v = value.strip().lstrip("#")
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", v):
        raise ValueError(f"not a hex colour: {value}")
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))


def luminance(rgb):
    def chan(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (chan(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((luminance(hex_rgb(a)), luminance(hex_rgb(b))), reverse=True)
    return round((la + 0.05) / (lb + 0.05), 1)


# ---------- building the page ----------

def uri(path):
    return pathlib.Path(path).resolve().as_uri()


def words_of(text):
    return [w for w in re.split(r"\s+", text.strip()) if w]


def remove_background(photo, out_dir, n):
    """Return (path, note). Uses rembg only if it is already installed."""
    try:
        from rembg import remove  # optional, local
    except ImportError:
        return photo, "clean crop (background removal needs the rembg package, not installed)"
    target = out_dir / f"photo-{n}-cutout.png"
    target.write_bytes(remove(pathlib.Path(photo).read_bytes()))
    return target, "background removed on this computer (rembg)"


def build_body(v, brand, photo, photo2):
    words = words_of(v["words"])
    hl = int(v.get("accent_word") or 0)
    spans = "".join(f'<span class="{"hl" if i + 1 == hl else ""}">{html.escape(w)}</span>' for i, w in enumerate(words))
    img = lambda p, extra="": (f'<div class="photo {extra}{" framed" if v.get("framed") else ""}" data-photo>'
                               f'<img src="{uri(p)}" alt=""></div>') if p else ""
    logo = f'<img class="logo" data-check="logo" src="{uri(brand["logo"])}" alt="">' if brand.get("logo") else ""
    layout = v["layout"]
    if layout == "split":
        left, right = (words + [""])[:2] if len(words) <= 2 else (" ".join(words[:len(words) // 2]), " ".join(words[len(words) // 2:]))
        tag = lambda w, side, on: (f'<div class="tag {side}{" hl" if on else ""}" data-check="text" data-fit>{html.escape(w)}</div>' if w else "")
        return (img(photo, "one ") + img(photo2, "two ") + '<div class="bar"></div>'
                + tag(left, "one", hl == 1) + tag(right, "two", hl == 2))
    parts = []
    if layout in ("photo-left", "photo-right", "full-bleed"):
        parts.append(img(photo))
    if layout == "full-bleed":
        parts.append('<div class="band"></div>')
    if layout == "type-only":
        parts.append('<div class="shape"></div>')
    parts.append(f'<div class="words" data-check="text" data-fit>{spans}</div>')
    parts.append('<div class="bar"></div>')
    parts.append(logo)
    return "\n".join(p for p in parts if p)


def page(v, brand, photo, photo2):
    font_face, stack = "", FONT_STACK
    if brand.get("font_file"):
        font_face = (f'@font-face {{ font-family: "UserFont"; src: url("{uri(brand["font_file"])}"); font-weight: 100 900; }}')
        stack = '"UserFont", ' + FONT_STACK
    elif brand.get("font_name"):
        stack = f'"{brand["font_name"]}", ' + FONT_STACK
    tpl = string.Template((HERE / "template.html").read_text(encoding="utf8"))
    return tpl.substitute(font_face=font_face, font_stack=stack, bg=brand["bg"], ink=brand["ink"], accent=brand["accent"],
                          band=brand["band"], fit=v.get("fit", "cover"), focus=v.get("focus", "50% 35%"),
                          layout=v["layout"], body=build_body(v, brand, photo, photo2), max_px=MAX_PX, min_px=MIN_PX)


# ---------- checks ----------

def overlaps(box, zone):
    return not (box["right"] <= zone[0] or box["left"] >= zone[2] or box["bottom"] <= zone[1] or box["top"] >= zone[3])


def title_echo(words, title):
    norm = lambda s: {re.sub(r"[^a-z0-9]", "", w.lower()) for w in s} - STOP - {""}
    mine, theirs = norm(words), norm(words_of(title))
    return (len(mine & theirs) / len(mine)) if mine else 0.0


def inspect(pw_page, html_path, out_png):
    """Load the page once more for the geometry checks; write a JPEG too when the PNG is over 2 MB."""
    pw_page.goto(uri(html_path), wait_until="load")
    pw_page.evaluate("document.fonts.ready.then(() => true)")
    geo = pw_page.evaluate(CHECK_JS)
    jpeg = None
    if out_png.stat().st_size > MAX_BYTES:
        jpeg = out_png.with_suffix(".jpg")
        pw_page.screenshot(path=str(jpeg), type="jpeg", quality=88)
    return geo, jpeg


def small_preview(png, out_dir, n):
    src = out_dir / f"thumb-{n}-small.html"
    src.write_text(f'<!DOCTYPE html><html><body style="margin:0;width:{SMALL_W}px;height:{SMALL_H}px;overflow:hidden">'
                   f'<img src="{uri(png)}" style="width:{SMALL_W}px;height:{SMALL_H}px;display:block"></body></html>',
                   encoding="utf8")
    target = out_dir / f"thumb-{n}-small.png"
    render_png.render(src, target, SMALL_W, SMALL_H)
    return target


# ---------- contact sheet ----------

def contact_sheet(spec, results, out_dir):
    rows = []
    for r in results:
        ref = r.get("reference")
        ref_html = (f'<img src="{uri(ref)}" style="width:290px;height:163px;object-fit:cover;border-radius:8px">' if ref
                    else '<div class="note">No picture given</div>')
        checks = "".join(f'<li class="{"ok" if c["pass"] else "bad"}">{html.escape(c["name"])}: {html.escape(c["detail"])}</li>'
                         for c in r["checks"])
        rows.append(f"""
<div class="row">
  <div class="big"><img src="{uri(r['png'])}"><div class="stamp"></div></div>
  <div class="col">
    <div class="tile"><img src="{uri(r['small'])}"><div class="t">{html.escape(spec.get('title', ''))}</div></div>
    <div class="lbl">Option {r['n']}: {html.escape(r['layout'])}, phone size</div>
  </div>
  <div class="col ref">
    <div class="lbl">Learned from</div>{ref_html}
    <div class="note">{html.escape(r.get('pattern') or 'No pattern given')}</div>
  </div>
  <div class="col checks"><ul>{checks}</ul></div>
</div>""")
    height = 110 + 400 * len(results) + 50
    doc = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}} body{{width:1600px;height:{height}px;background:#F4F6F8;font-family:Arial,sans-serif;color:#1A2230;padding:32px 40px;overflow:hidden}}
h1{{font-size:26px;margin-bottom:6px}} .sub{{font-size:15px;color:#556070;margin-bottom:18px}}
.row{{display:flex;gap:24px;height:380px;margin-bottom:20px;background:#fff;border-radius:12px;padding:20px;align-items:flex-start}}
.big{{position:relative;width:600px;height:338px;flex:none}} .big img{{width:600px;height:338px;display:block;border-radius:8px}}
.stamp{{position:absolute;right:0;bottom:0;width:94px;height:47px;border:2px dashed #E0245E;border-radius:0 0 8px 0}}
.col{{width:190px;flex:none;font-size:14px}} .col.ref{{width:290px}} .col.checks{{width:328px;overflow-wrap:anywhere}}
.tile img{{width:168px;height:94px;display:block;border-radius:6px}} .t{{width:168px;font-size:11px;margin-top:5px;line-height:1.25;max-height:28px;overflow:hidden}}
.lbl{{font-weight:bold;margin:8px 0}} .note{{color:#556070;margin-top:8px;line-height:1.35;max-height:120px;overflow:hidden}}
ul{{list-style:none}} li{{margin-bottom:7px;line-height:1.3}} li.ok::before{{content:"OK  ";color:#1C7C3C;font-weight:bold}} li.bad::before{{content:"FIX  ";color:#C0262D;font-weight:bold}}
.foot{{font-size:12px;color:#7A8594}}
</style></head><body>
<h1>Thumbnails for: {html.escape(spec.get('title', ''))}</h1>
<div class="sub">Dashed box: where YouTube shows the video length. Middle column: the phone-size preview with your title under it.</div>
{''.join(rows)}
<div class="foot">Made with Otto Content Skills</div>
</body></html>"""
    src = out_dir / "contact-sheet.html"
    src.write_text(doc, encoding="utf8")
    target = out_dir / "contact-sheet.png"
    warnings = render_png.render(src, target, 1600, height)
    return target, warnings


# ---------- main ----------

def load_spec(path):
    spec = json.loads(pathlib.Path(path).read_text(encoding="utf8"))
    base = pathlib.Path(path).resolve().parent
    brand = {**DEFAULT_BRAND, **(spec.get("brand") or {})}
    brand["band"] = brand.get("band") or brand["bg"]
    for key in ("bg", "ink", "accent", "band"):
        hex_rgb(brand[key])
    for key in ("font_file", "logo"):
        if brand.get(key):
            brand[key] = str((base / brand[key]).resolve())
            if not pathlib.Path(brand[key]).is_file():
                raise ValueError(f"brand {key} not found: {brand[key]}")
    variants = spec.get("variants") or []
    if not variants:
        raise ValueError("spec has no variants")
    for v in variants:
        if v.get("layout") not in LAYOUTS:
            raise ValueError(f"unknown layout {v.get('layout')!r}; use one of {sorted(LAYOUTS)}")
        if not words_of(v.get("words", "")):
            raise ValueError("every variant needs words")
        for key in ("photo", "photo2", "reference"):
            if v.get(key):
                v[key] = str((base / v[key]).resolve())
                if not pathlib.Path(v[key]).is_file():
                    raise ValueError(f"{key} not found: {v[key]}")
        if v["layout"] in ("photo-left", "photo-right", "full-bleed") and not v.get("photo"):
            raise ValueError(f"layout {v['layout']} needs a photo; with no photo use type-only")
        if v["layout"] == "split" and not (v.get("photo") and v.get("photo2")):
            raise ValueError("layout split needs photo and photo2")
    return spec, brand, variants


def main(argv=None):
    p = argparse.ArgumentParser(description="Make YouTube thumbnails from a spec and check them.")
    p.add_argument("spec")
    p.add_argument("--out", required=True)
    a = p.parse_args(argv)
    try:
        spec, brand, variants = load_spec(a.spec)
    except (ValueError, json.JSONDecodeError, OSError) as err:
        print(f"make_thumbnails.py: {err}", file=sys.stderr)
        return 1
    out_dir = pathlib.Path(a.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print(render_png.MISSING, file=sys.stderr)
        return 3

    results, staged = [], []
    try:
        # 1. pages and pictures (render_png opens its own browser for each, so this runs first)
        for n, v in enumerate(variants, 1):
            photo, photo_note = v.get("photo"), "no photo: type-only design"
            if photo:
                photo_note = "clean crop"
                if v.get("cutout"):
                    photo, photo_note = remove_background(photo, out_dir, n)
            html_path = out_dir / f"thumb-{n}.html"
            html_path.write_text(page(v, brand, photo, v.get("photo2")), encoding="utf8")
            png = out_dir / f"thumb-{n}.png"
            warnings = render_png.render(html_path, png, W, H)
            small = small_preview(png, out_dir, n)
            staged.append((n, v, photo_note, html_path, png, warnings, small))
        # 2. geometry checks, in one browser
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            pw_page = browser.new_page(viewport={"width": W, "height": H})
            for n, v, photo_note, html_path, png, warnings, small in staged:
                geo, jpeg = inspect(pw_page, html_path, png)
                words = words_of(v["words"])
                echo = title_echo(words, spec.get("title", ""))
                in_stamp = [b["text"] or b["what"] for b in geo["boxes"] if overlaps(b, STAMP)]
                min_px = min((f["px"] for f in geo["fit"]), default=0)
                overflow = [f["text"] for f in geo["fit"] if f["overflow"]]
                c_ink, c_acc = contrast(brand["ink"], brand["band"]), contrast(brand["accent"], brand["band"])
                size = render_png.png_size(png)
                final = jpeg or png
                over = final.stat().st_size > MAX_BYTES
                cut = [w for w in warnings if "cut-off" in w]
                checks = [
                    {"name": "words", "pass": len(words) <= 4, "detail": f"{len(words)} of 4"},
                    {"name": "title_echo", "pass": echo <= 0.5,
                     "detail": f"{round(echo * 100)}% of the words are in the title" if echo else "no title words repeated"},
                    {"name": "fits", "pass": not overflow and not cut and min_px >= MIN_PX,
                     "detail": (f"too long at {MIN_PX} px: {', '.join(overflow)}" if overflow else
                                f"smallest word size {min_px} px (about {round(min_px * SMALL_W / W, 1)} px on a phone)")},
                    {"name": "timestamp", "pass": not in_stamp,
                     "detail": ("clear" if not in_stamp else "in the length corner: " + ", ".join(in_stamp))},
                    {"name": "contrast", "pass": c_ink >= 4.5 and (not v.get("accent_word") or c_acc >= 4.5),
                     "detail": f"text {c_ink}:1" + (f", accent {c_acc}:1" if v.get("accent_word") else "")},
                    {"name": "size", "pass": size == (W, H) and not over,
                     "detail": f"{size and size[0]}x{size and size[1]}, {final.name} {round(final.stat().st_size / 1024)} KB"
                               + (" (PNG over 2 MB, so a JPEG was made)" if jpeg else "")},
                    {"name": "photo", "pass": True, "detail": photo_note},
                ]
                results.append({"n": n, "layout": v["layout"], "words": v["words"], "png": str(png),
                                "upload": str(final), "small": str(small), "pattern": v.get("pattern"),
                                "reference": v.get("reference"), "checks": checks,
                                "warnings": [w for w in warnings if w not in cut]})
            browser.close()
        sheet, sheet_warnings = contact_sheet(spec, results, out_dir)
    except ImportError as err:  # Chromium missing
        print(render_png.MISSING + f"\n({err})", file=sys.stderr)
        return 3

    report = {"title": spec.get("title"), "contact_sheet": str(sheet), "contact_sheet_warnings": sheet_warnings,
              "variants": results}
    (out_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    failed = [f"{r['n']}:{c['name']}" for r in results for c in r["checks"] if not c["pass"]]
    print(json.dumps({"out": str(out_dir), "files": [r["upload"] for r in results], "contact_sheet": str(sheet),
                      "failed": failed}))
    return 2 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
