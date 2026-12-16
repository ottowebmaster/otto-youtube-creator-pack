---
name: youtube-deep-dive
description: Explains why one YouTube video did well or badly from the channel's own Otto data. Compares its views (ad views taken out) and how much of it people watched with the channel's usual, shows where viewers came from and which searches found it, says whether it was a packaging or a content problem, and names one fix. Also gives the same view of the whole channel for the last 28 days, long-form and Shorts apart. Read-only. Use when someone says "why did my best video work", "why did this video flop", "deep dive on my video", "is it my title or my content", "analyse my YouTube video", or "how is my YouTube channel doing".
license: MIT
---

# YouTube deep dive

Takes one video (the one the user names, or their best recent one) and answers "why did this work, or not?" from their own numbers: organic views against the channel's usual, the share of the video people watched against the usual, where the viewers came from and the searches that found it. It ends with a verdict (packaging, content, or both worked), one fix and the skill that makes it. It also shows the last 28 days of the channel, long-form and Shorts apart. It reads only.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md`.

1. **Settings.** Read `brand/settings.md` (or memory, or a pasted card). Don't ask what it answers.
2. **Workspace.** `otto_list_workspaces` if available. Several: ask which business, once, and pass its id on every call.
3. **Channel.** `otto_list_connections`, then `youtube_list_channels`. Several channels: ask which, by title. YouTube not connected or no channel picked (`ok: false`, or `channels: []`): call `otto_connect_link` with source `youtube`, give the link with one line ("Connect YouTube and pick your channel, then say done and I'll run this"), and stop. Don't show the tool's error text.
4. **Channel file.** If `brand/youtube-channel.md` exists for this channel, read it first (rules in `otto-rules.md`, Brand brain). Use "What wins" and "Formats to copy" only for the "likely why" line, and follow "My rules". Never edit it: `youtube-kickoff` owns it.
5. **Which video.** A title, link or id in the message: that video. "Best", "worked" or nothing named: the best (Do step 3). "Worst" or "flopped": the weakest. Both asked: both. Ask nothing else.

## Pull

Pass `channelId` on every call. The last day is yesterday; YouTube data lags about 2 days, so if the last days are empty say "through <last day with data>". If the client saves a big result to a file, read the file with code.

1. **Uploads.** `youtube_list_recent_videos`, `maxResults` 50: `videoId, title, publishedAt, duration, viewCount`. `viewCount` is lifetime and includes ad views.
2. **Long-form or Short, and watch numbers.** `youtube_channel_analytics`, `dimensions ["video"]`, metrics `views, averageViewDuration, averageViewPercentage`, `sort -views`, `rowLimit` 200, from the oldest `publishedAt` to yesterday: once with `filters "creatorContentType==shorts"`, once with `"creatorContentType==videoOnDemand"`. YouTube decides what is a Short (a 40-second horizontal video can be long-form), so these lists win over duration. A video in neither list: Short if 180 s or less.
3. **Ads on the channel.** `youtube_traffic_sources` over the same dates. `ADVERTISING` share of views = ad share.
4. **One video's traffic.** `youtube_channel_analytics`, `dimensions ["insightTrafficSourceType"]`, metrics `views, averageViewDuration, averageViewPercentage`, `filters "video==<id>"`, from its publish date to yesterday. Called for the chosen video and for the ad check in Do step 1. Save each result and run `py watch_time.py organic --in <file>`: `paid_views` are its ad views, `organic_avg_view_pct` and `organic_avg_view_s` its watch numbers without ads. One id per call: `video==a,b` adds the videos together, and a video-by-source report is refused.
5. **Searches for the video.** `dimensions ["insightTrafficSourceDetail"]`, metrics `["views"]`, `filters "video==<id>;insightTrafficSourceType==YT_SEARCH"`, `sort -views`, `rowLimit` 25.
6. **Channel, last 28 days.** `dimensions ["insightTrafficSourceType"]`, the step 4 metrics, once with each `creatorContentType` filter; run `watch_time.py organic` on each. Then the channel's searches: `dimensions ["insightTrafficSourceDetail"]`, `filters "insightTrafficSourceType==YT_SEARCH"`, `sort -views`, `rowLimit` 25.

**Not available through Otto; don't request them:** click-through rate and impressions (refused), the audience retention curve (refused), transcripts, other channels' videos. Say once: "Otto can't read click-through rate; YouTube Studio shows it under Analytics, Reach."

**When a call fails** (`ok: false` other than the refusals above): if step 2 or 4 fails, use `youtube_top_videos` for the last 90 days (views and `averageViewDuration` per video, ad views included), group by duration, and say in one line that ad views couldn't be taken out, so the verdict rests on views only. If step 1 fails, say the uploads didn't load and use `youtube_top_videos`. Never fill a gap with a guess.

## Do

1. **Score.** Write `items.json`, one row per upload: `id`, `date` (`publishedAt`), `value` (`viewCount`), `group` (`short` or `long` from Pull 2), `title`. Run `py outliers.py --mode youtube --in items.json --today <today>`. Never compute a usual by hand.
   - **Ads.** Ad share under 5%: done. 5% or more: check the videos labelled `outlier` or `standout`, most-viewed first, with Pull 4, keeping "ad views not yet found" = the channel's `ADVERTISING` views minus those found. Stop when that is under 5% of the channel's ad views, or at 10 calls with the chosen video's. Set `paid_value` on each checked video (0 with no `ADVERTISING` row) and run the script again: it scores on views without ads, so a promoted video is never an outlier on its total. An outlier left unchecked is shown "ads not checked" and isn't picked as the best.
2. **Usual watch.** Per group, run `py watch_time.py usual --in <that group's Pull 2 result> --exclude <ids found promoted in Pull 4>`: `usual_view_pct` and `usual_view_s` are the medians of videos with 20+ views.
3. **Best and weakest.** Among scored videos published in the last 90 days: best is the highest score, weakest the lowest (same group as the best where possible). Ties: more organic views.
4. **The video's two reads.** *Reach*: its label from step 1 (`standout` or `outlier` = high, `weak` = low, `usual` = middle). *Hold*: its organic watch % divided by the group's usual watch %, to one decimal: 1.2 or more high, 0.8 or less low, otherwise middle. A video with no ad views uses its Pull 2 watch %.
5. **Verdict and fix.**

| Reach | Hold | Verdict | Fix (long-form) | Fix (Short) |
| --- | --- | --- | --- | --- |
| high | high or middle | Both worked: it got the views and kept them | Make the next one on the same idea: `youtube-titles` | Same opening, new topic: `hook-writer` |
| high | low | Content: the title and thumbnail got people in, the video lost them | Rebuild the first 30 s around the title's promise: `youtube-script` | `reel-script` |
| middle or low | high | Packaging: the people who came stayed, too few came | Search 30%+ of organic views: new thumbnail, `youtube-thumbnail`; otherwise new titles, `youtube-titles` | First second: `hook-writer` |
| middle | middle | Nothing stands out | Test packaging first, it's the cheapest change: `youtube-titles` | `hook-writer` |
| low | low or middle | Content first: few came and they left early | `youtube-script` | `reel-script` |

   Shorts appear in the feed without a title click, so for a Short "packaging" means the first second.
6. **Small numbers.** If the group's note is "too few to tell" or "too quiet to judge single posts", reach is "can't judge yet": show counts, no ratios. If `watch_time.py` says "too few organic views to judge watch time", hold is "can't judge yet". With neither read, the verdict is "too early to judge this video", and the fix is the one thing worth doing now: publish 5 more in the same group so there is a usual, using `youtube-script` or `hook-writer`.
7. **Likely why.** One line, marked as a guess: what the video shares with the channel file's "What wins", or its title pattern, length and top source. One video never proves a cause.
8. **Channel, last 28 days**, per group: views, ad views, organic watch % and seconds against the group's usual, top 3 organic sources with shares, uploads in the window with how many outliers and weak, and the top 5 channel searches. A group with no uploads and no views gets one line.
9. Write the verdict last; every claim in it matches a number shown.

## Output

Visual by default: fill `dashboard.html` (format: `dashboard-data.md`; example: `dashboard-sample.json`) and save it as `social-data/reports/youtube-deep-dive-<date>.html`. In chat, one screen:

```markdown
**<Verdict, written last.>**

**<Title>** (<long-form | Short>, published <Mon D>, <n> days old)
| | This video | Your usual | |
|---|---|---|---|
| Views without ads | <n> | <usual> | <x>x, <label> (<"views per day, early read" if under 30 days>) |
| Ad views | <n, or 0> | | |
| Watched, without ads | <pct>% (<m:ss>) | <pct>% (<m:ss>) | <x>x |
| Click-through rate | not available through Otto | | YouTube Studio > Analytics > Reach |
Came from: <source> <pct>%, <source> <pct>%, <source> <pct>%. Searches: "<term>" (<n>), ...
Likely why (a guess): <one line>.

**Your channel, last 28 days** (<Mon D> to <Mon D>)
| | Long-form | Shorts |
|---|---|---|
| Views (ad views) | <n> (<n>) | <n> (<n>) |
| Watched, without ads | <pct>% vs usual <pct>% | <pct>% vs usual <pct>% |
| Uploads: outliers / weak | <n>: <n> / <n> | <n>: <n> / <n> |
| Top sources | <source> <pct>%, ... | ... |
Searches that found you: "<term>", ...
<One line per number that didn't load.>

**Fix:** <one fix>. Next: say *<phrase>* and I'll start from this video.
Saved: <report path, or "nothing saved in chat">.<No channel file: " To keep your usual and what wins for every skill, say *set up my YouTube*.">
```

Phrases: `youtube-titles` "write titles for my next video", `youtube-thumbnail` "make a thumbnail", `youtube-script` "script my next video", `hook-writer` "write me hooks", `reel-script` "write a Short script".

## Never

- Call a tool that posts, uploads, replies, schedules, deletes or changes ads or settings.
- Call a promoted video the best, or an outlier, on views that include ads; or compare ad viewers' watch time with the usual.
- State a click-through rate, an impression count or a retention-curve point, or a number that didn't come from a tool result or the two scripts.
- Edit `brand/youtube-channel.md`.
