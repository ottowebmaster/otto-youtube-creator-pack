# Generated from shared/render_png.py by scripts/sync_shared.py. Do not edit this copy.
"""Render a local HTML file to a PNG at an exact size, then check the result.

Run it:
    py render_png.py page.html out.png --width 1200 --height 630 [--scale 1] [--max-kb 200]
                     [--selector "#card"] [--dark]

It opens the page in headless Chromium with a viewport of width x height, takes
a screenshot (of the whole viewport, or of one element with --selector) and then
checks it:
    - pixel size, read from the PNG header: must be width x scale by height x scale;
    - file size: must be --max-kb or less (200 by default);
    - cut-off text: any element that reaches past the edge of the picture, or
      whose content is wider or taller than its box, is listed as a warning.
Only file: and data: addresses load. Anything else (web fonts, remote images)
is blocked and listed as a warning, so a page must carry its own fonts and images.

It prints one JSON line: {"out", "width", "height", "kb", "warnings"}.
Exit codes:
    0  rendered and checked (read the warnings)
    1  bad arguments, or the page could not be rendered
    2  rendered, but the pixel size is wrong or the file is over --max-kb;
       simplify the page (fewer photos, flatter colours) or lower --scale
    3  Playwright or its Chromium is missing

Needs Playwright for Python and its browser:
    pip install playwright
    playwright install chromium
Where no browser can run (a chat with no code tools), the HTML page itself is the
deliverable: open it in a browser and save a screenshot at the size above.
"""
# License: MIT

import argparse, json, pathlib, struct, sys

MISSING = ("render_png.py needs Playwright for Python and its Chromium browser. Install them with:\n"
           "    pip install playwright\n"
           "    playwright install chromium\n"
           "In a chat without a browser, the HTML page itself is the deliverable.")

CUT_OFF_JS = """(sel) => {
  const frame = sel ? document.querySelector(sel).getBoundingClientRect()
                    : {left: 0, top: 0, right: innerWidth, bottom: innerHeight};
  const found = [];
  const snippet = (el) => (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const text = snippet(el);
    if (r.left < frame.left - 0.5 || r.top < frame.top - 0.5 || r.right > frame.right + 0.5 || r.bottom > frame.bottom + 0.5)
      found.push({kind: 'past the edge', tag: el.tagName.toLowerCase(), text});
    else if (el.clientWidth > 0 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) && text)
      found.push({kind: 'content larger than its box', tag: el.tagName.toLowerCase(), text});
  }
  return found;
}"""


def png_size(path):
    """Return (width, height) from a PNG file's header, or None if it is not a PNG."""
    with open(path, "rb") as f:
        head = f.read(24)
    if len(head) < 24 or head[:8] != b"\x89PNG\r\n\x1a\n" or head[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", head[16:24])


def emit(info):
    print(json.dumps(info))  # ASCII-safe: a Windows console can't print every character


def render(page_path, out_path, width, height, scale=1.0, selector=None, dark=False):
    """Render and screenshot. Returns a list of warnings. Raises ImportError if Playwright is missing."""
    from playwright.sync_api import sync_playwright, Error as PlaywrightError
    warnings, blocked = [], []

    def route(r):
        url = r.request.url
        if url.startswith(("file:", "data:", "blob:", "about:")):
            r.continue_()
        else:
            blocked.append(url)
            r.abort()

    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(headless=True)
        except PlaywrightError as err:
            raise ImportError(str(err).splitlines()[0]) from err
        try:
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=scale,
                                    color_scheme="dark" if dark else "light")
            page.route("**/*", route)
            page.goto(pathlib.Path(page_path).resolve().as_uri(), wait_until="load")
            page.evaluate("document.fonts.ready.then(() => true)")
            if selector:
                el = page.query_selector(selector)
                if el is None:
                    raise ValueError(f"no element matches {selector}")
                el.screenshot(path=str(out_path))
            else:
                page.screenshot(path=str(out_path))
            for f in page.evaluate(CUT_OFF_JS, selector):
                warnings.append(f"possible cut-off text ({f['kind']}, <{f['tag']}>): {f['text'] or '(no text)'}")
        finally:
            browser.close()
    warnings.extend(f"blocked remote request: {u}" for u in dict.fromkeys(blocked))
    return warnings


def main(argv=None):
    p = argparse.ArgumentParser(description="Render a local HTML file to a PNG and check it.")
    p.add_argument("page")
    p.add_argument("out")
    p.add_argument("--width", type=int, required=True)
    p.add_argument("--height", type=int, required=True)
    p.add_argument("--scale", type=float, default=1.0, help="device pixel ratio (1)")
    p.add_argument("--max-kb", type=float, default=200, help="largest allowed file size in KB (200)")
    p.add_argument("--selector", help="screenshot only this element")
    p.add_argument("--dark", action="store_true", help="render with a dark colour scheme")
    a = p.parse_args(argv)
    if not pathlib.Path(a.page).is_file():
        print(f"render_png.py: no such file: {a.page}", file=sys.stderr)
        return 1
    try:
        warnings = render(a.page, a.out, a.width, a.height, a.scale, a.selector, a.dark)
    except ImportError as err:
        print(MISSING + f"\n({err})", file=sys.stderr)
        return 3
    except Exception as err:  # the page failed to load or render
        print(f"render_png.py: could not render {a.page}: {err}", file=sys.stderr)
        return 1
    size = png_size(a.out)
    kb = round(pathlib.Path(a.out).stat().st_size / 1024, 1)
    info = {"out": a.out, "width": size and size[0], "height": size and size[1], "kb": kb, "warnings": warnings}
    want = (round(a.width * a.scale), round(a.height * a.scale))
    code = 0
    if size != want:
        info["error"] = f"picture is {size and size[0]}x{size and size[1]} px, expected {want[0]}x{want[1]}"
        code = 2
    if kb > a.max_kb:
        info["error"] = (info.get("error", "") + "; " if "error" in info else "") + \
            f"file is {kb} KB, over the {a.max_kb:g} KB limit: simplify the page or lower --scale"
        code = 2
    emit(info)
    return code


if __name__ == "__main__":
    sys.exit(main())
