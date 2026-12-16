---
name: youtube-thumbnail
description: Makes 3 YouTube thumbnail options in code from your own photos and the video's title, as 1280x720 PNGs checked at phone size, laid out from the thumbnail patterns in your channel file and your YouTube data through the Otto MCP. Never generates a face or any image with AI. Use when someone says "make a thumbnail", "thumbnail for my video", "design my YouTube thumbnail", "3 thumbnail options", "turn my photo into a thumbnail", or "how did my new thumbnail do".
license: MIT
---

# YouTube thumbnail

Makes three thumbnail options for one long-form video: the user's own photo (face, product, screenshot) and at most 4 words, laid out in HTML and rendered to a 1280x720 PNG, plus a phone-size preview and a contact sheet that puts each option next to the pattern it follows. Every picture comes from the user. Nothing is generated, and Otto never uploads: the user sets the thumbnail in YouTube Studio. Covers for Shorts and Reels are `cover-designer`'s job.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md` (workspace, channel, one bundled question message). In this skill:

1. **Channel.** `youtube_list_channels`. Several channels: ask which, by title. Pass `channelId` on every call.
2. **Channel file.** Read `brand/youtube-channel.md` as the account-file rule in `otto-rules.md` says. Use "Thumbnail patterns that work", "What wins in my niche" and "Channels like mine"; avoid "Formats to stop"; follow "My rules". Also read the Brand look in `brand/settings.md` (colours, font) and `brand/facts.md` (claims allowed).
3. **Last time.** If an earlier `out/youtube-thumbnail/*/spec.json` exists, reuse its colours, font and logo without asking.
4. **Ask once, only for what's missing**, in one message:
   - the title (from `youtube-titles` or the message);
   - the photos, only when the videos are real footage: their face, the product, the result, a screenshot. Files or uploads only. No photo yet: draw the layout with a labelled slot for each one. Never invent a real person's face. A code-animated channel skips this question;
   - optional: screenshots of the thumbnails they want to learn from (shown on the contact sheet, never copied into the image);
   - colours, if no Brand look ("not sure" is fine: dark background, white words, one yellow accent).
5. **No channel file:** ask only the questions above, use the starting set in Do step 1, and end with "Run the kickoff once (say *set up my YouTube*) and I'll follow your own winning patterns."
6. **Can this session render?** Claude Code or Cowork with Python: run `py -c "import playwright"` (or `python3`). Missing: show `pip install playwright` and `playwright install chromium` and run them only after a yes. No code tools at all (claude.ai chat): use the no-browser path in Do step 7.

## Pull

Read-only. Two calls for a new thumbnail:

- `youtube_list_recent_videos` (`channelId`, `maxResults` 10): finds the video if the user says "my latest video", and tells a Short (`duration` 60 s or under, ISO 8601 such as `PT29S`) from long-form. A Short: hand over to `cover-designer`.
- Otto returns no thumbnail images and no click-through rate: `youtube_channel_analytics` rejects `videoThumbnailImpressions` and `videoThumbnailImpressionsClickRate` with a 400. So patterns come from the channel file and the user's screenshots, never from a guess about which thumbnail "won".

**After upload** ("how did my new thumbnail do"), at least 7 days after publishing:

- `youtube_list_recent_videos` (`maxResults` 15) for the new video and up to 5 earlier long-form uploads at least 7 days old.
- `youtube_channel_analytics`, `dimensions: ["day"]`, `metrics: ["views"]`, `filters: "video==<id>"`, from publish day to 6 days after, once per video (one id per call). Data lags about 2 days: count only days returned.
- `youtube_channel_analytics`, `dimensions: ["insightTrafficSourceType"]`, `metrics: ["views"]`, `filters: "video==<id>"`, for the new video. Combining `video` with `insightTrafficSourceType` in one call fails with a 400.
- A call fails (`ok: false`): say which number didn't load and carry on with the rest. YouTube not connected: give the `otto_connect_link` link for `youtube` and still make the thumbnails from the title and photos.

## Do

**1. Pick 3 different layouts**, not one layout in three colours. Map each pattern to a layout in `template.html`:

| Pattern (channel file or screenshot) | Layout |
|---|---|
| Face with words beside it | `photo-left` or `photo-right` (the face looks toward the words) |
| The result or product fills the frame | `full-bleed` (words on a band across the top) |
| Before and after, this versus that | `split` (two photos, one word over each) |
| A screenshot or object shown whole | `photo-left` with `framed: true` |
| No usable photo, real footage | `type-only` (words and one drawn ring), and label it a stand-in |

Source order: "Thumbnail patterns that work" with its evidence, then "What wins in my niche", then the user's screenshots. With none of these, use the starting set `photo-left`, `full-bleed`, `split` (or `type-only` without two photos) and label it "starting set, not from your data".

**2. Code still, or a photo slot.** Decide from the channel, before asking for photos.
- Videos made in code (an `animated-short` style, or the user says the pictures are drawn in code): draw the thumbnail in that style, as code, at 1280×720. Use that style's palette, outlines and character shapes. A character is built from shapes. Do not ask for a photo first. When the video project is open, a still from it is the picture; otherwise draw the same shapes and render the page to PNG.
- Real footage: use the photo layouts. Until the files arrive, draw the layout and label each box with what replaces it (your face, the product, the before, the after). That labelled picture is the mockup. The final PNG uses files the user supplies, or assets they tell their agent to download when they have the rights.
- A face of a real person is their photo, never drawn to look like them. An image model is never used.

**3. Words.** At most 4. They add to the title, never repeat it: the title says what the video is; the thumbnail shows the result, the stake or the feeling ("3 hours → 10 min"). One word in the accent colour. A number or claim only if the user gave it and `brand/facts.md` allows it.

**4. Photos.** The user's file as it is: crop and position (`focus`, e.g. `"40% 30%"`) only. Background removal (`cutout: true`) only when the `rembg` package is already installed; otherwise a clean crop, and say so. A photo under 640 px wide will look soft: say so. A face never sits in the bottom-right corner.

**5. Render.** Write `spec.json` (format at the top of `make_thumbnails.py`) in `out/youtube-thumbnail/<YYYY-MM-DD>-<title-slug>/` and run `py make_thumbnails.py <spec.json> --out <that folder>` from this skill's folder. It writes each `thumb-N.png`, a 168x94 `thumb-N-small.png`, `contact-sheet.png` and `report.json`, and checks: at most 4 words, words not repeating the title, word size 96 px or more at 1280 wide (about 12.6 px at phone size), nothing in the bottom-right 200x100 px where YouTube shows the length, contrast 4.5:1 or more, 1280x720 and under 2 MB (a JPEG is added when the PNG is over).

**6. Fix.** Exit code 2 lists the failed checks in `report.json`. Shorten the words, change layout or swap colours, and run again, at most twice. Anything still failing is named in the output.

**7. Look at every picture yourself.** Open each `thumb-N-small.png` and `contact-sheet.png`. The words must read at phone size, the face or product must be clear and outside the dashed corner, and nothing may be cut off. Fix and re-run if not.

**8. No browser** (a chat without code tools): fill `template.html` by hand for each option and show the three in one artifact at 1280x720, with the photo area as a labelled box when the photo can't be embedded. Give the exact layout (positions, sizes, colours, words) so it can be rebuilt in any image editor, and the steps to save it: open the page in a browser, set the window to 1280x720, screenshot.

**9. After upload.** Compare the new video's first 7 days of views with the median first 7 days of the earlier uploads, and its share of views from the places a thumbnail is seen (`BROWSE`, `RELATED_VIDEO`, `YT_SEARCH`, `SUBSCRIBER`). Under 3 earlier videos: counts only, "too few to tell". Over half its views from `ADVERTISING`: promoted, don't judge it. Say plainly that this is a signal, not a click rate: the title, topic and timing move it too. For a real head-to-head, point to the thumbnail test in YouTube Studio where the channel has it.

## Output

```markdown
**<Verdict: which option to use first and why, in one or two sentences, from the checks and patterns below.>**

| Option | Layout | Words | Follows | Checks |
|---|---|---|---|---|
| 1 | <layout> | "<words>" | <pattern + evidence, or "starting set"> | <all pass / what failed> |
| 2 | ... |
| 3 | ... |

Files: `out/youtube-thumbnail/<date>-<slug>/` thumb-1.png, thumb-2.png, thumb-3.png, contact-sheet.png
Photo: <clean crop | background removed on this computer>. <Any warning, e.g. soft photo.>
Upload it yourself: YouTube Studio > Content > the video > Details > Thumbnail > Upload file. Otto can't upload thumbnails.

Next: say *write my description and tags* and I'll do the upload details for this title (`youtube-metadata`).
Saved: spec.json in that folder; next time I'll reuse your colours, font and logo.
```

After upload:

```markdown
**<Verdict>**
| | First 7 days | Seen where thumbnails show |
|---|---|---|
| <new video> | <n> views | <n>% (browse, suggested, search, subscriptions) |
| Your usual (median of <n> uploads) | <n> views | |
This compares views, not clicks: Otto can't read click-through rate. Title, topic and timing move these numbers too.
```

## Never

- Generate, AI-edit or "enhance" an image, or invent a real person's face. A code-animated channel is drawn from shapes in its style. Real footage uses the user's files, or a labelled slot until those files exist.
- Put a competitor's thumbnail, face or logo into the user's image, or copy one outright.
- Claim a click-through rate, impressions or "winning thumbnail" figure: Otto can't read them.
- Upload, publish or change anything on YouTube or in Otto. The user uploads the file.
- Install a package without a yes, or put a claim on the image that `brand/facts.md` doesn't allow.
