---
name: youtube-kickoff
description: Learns a YouTube channel once and saves what works. Pulls your last 50 uploads, search terms, traffic sources and watch percentage through the Otto MCP, takes ad views out, scores every video against your own usual (Shorts and long-form apart), names your outliers and what they share, and saves it all to brand/youtube-channel.md for the other YouTube skills. Then, if you want, studies channels like yours. Read-only. Use when someone says "set up my YouTube", "study my YouTube channel", "what works on my channel", "kickoff", "study my niche", "find my competitors" or "what works in my niche".
license: MIT
---

# YouTube kickoff

Run once per channel. Stage 1 reads only your own channel: which videos beat your usual, which fell short, what the winners share, and how people find you. It saves the result as an account file (or a card to keep) that titles, thumbnails, scripts and repurposing read before they ask you anything. Stage 2, only if you say yes, adds channels like yours from public data. It reads only and never changes the channel.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md`. In this skill:

1. **Memory.** Read `brand/settings.md` and `brand/youtube-channel.md` (or a card the user pasted). A file for the same channel means this is a refresh (Output, last paragraph). A file for another channel is ignored.
2. **Workspace.** `otto_list_workspaces` if available; one: use it; several: ask which business once, and pass it on every call.
3. **Channel.** `otto_list_connections` and `youtube_list_channels`. Use the provider `youtube` entry:
   - `selectedChannelIds` has ids: usable. One channel: use it with no question. Several: list their titles and ask which.
   - a `connectionId` but no selected channel, or `youtube_list_channels` returns `ok: false`: the sign-in was started but no channel is picked (or it expired). Say so in one line, give `otto_connect_link` with source `youtube`, and say "Open the link, sign in, choose your channel before you save, then say done." Don't show the error text. Stop there: no empty tables.
   - no `youtube` entry: same, worded "YouTube isn't connected yet".
4. Nothing else is asked before the result. Pass `workspace` and `channelId` on every later call.

## Pull

Dates: `endDate` is yesterday. YouTube data lags about 2 days; say "through <last day with data>" and never read missing days as zero.

1. `youtube_list_recent_videos`, `maxResults: 50`. Per video keep `videoId, title, publishedAt, duration, viewCount, tags` and the first 300 characters of `description`. `viewCount` is a lifetime public count that includes ad views. The result is large: if the client saves it to a file, read the file with code.
2. `youtube_traffic_sources` from the oldest upload's date to yesterday, `rowLimit: 30`. Rows are `insightTrafficSourceType` with `views`. `ADVERTISING` is ad views; `SHORTS` is the Shorts feed.
3. `youtube_channel_analytics`, same dates, `dimensions: ["video"]`, `metrics: ["views","averageViewPercentage","averageViewDuration","subscribersGained"]`, `sort: "-views"`, `rowLimit: 200`. Use it for watched % and subscribers per video only (its views are in-window). Cap `averageViewPercentage` at 100 (Shorts loop).
4. Search terms: `youtube_channel_analytics`, last 90 days, `dimensions: ["insightTrafficSourceDetail"]`, `filters: "insightTrafficSourceType==YT_SEARCH"`, `metrics: ["views"]`, `sort: "-views"`, `rowLimit: 25`.
5. Per video, only where Do steps 1 and 2 call for it, at most 10 calls in all: `youtube_channel_analytics`, `dimensions: ["insightTrafficSourceType"]`, `metrics: ["views"]`, `filters: "video==<videoId>"`, from the publish date to yesterday. One id per call: several ids are summed together.

Not available, so never request or estimate: click-through rate and impressions (the tool rejects them), transcripts, and any channel the workspace didn't select (`youtube_channel_not_selected`).

**When a call fails** (`ok: false` or empty): calls 2 to 5 failing cost only their section; say which in one line. If call 1 fails, use `youtube_top_videos` for the last 90 days to list what was watched, say the videos can't be scored without their dates and lengths, and stop short of labels. Never fill a gap with a guess.

## Do

All counting is done with code, never by eye.

1. **Shorts or long-form.** Convert `duration` to seconds. Up to 60 s: `group: "short"`. Over 180 s: `group: "long"`. 61 to 180 s can be either: with a call from Pull 5, `SHORTS` views mean short, none mean long. Unchecked ones get no group (the script counts them as Shorts); say so.
2. **Ads.** Ad share = `ADVERTISING` views / all views from Pull 2.
   - Under 5%: don't check videos. Say "Ads: <n>% of views, not taken out."
   - 5% or more: run step 3 on totals first. Then check the videos labelled `outlier` or `standout` one by one, **most-viewed first** (ads pile views on a few videos). Keep a running "ad views not yet found" = the channel's `ADVERTISING` views minus the ad views found so far. Stop when it is under 5% of the channel's ad views (the rest have next to none: say so), or at 10 calls in all (with step 1). Set `paid_value` on each checked video (0 when it has no `ADVERTISING` row) and run step 3 again.
   - An outlier still unchecked when the calls run out is shown as "ads not checked" and isn't called a winner.
   - Ad views come from analytics, which lags and counts a little differently from `viewCount`: call the result "views without ad views", not exact organic views.
3. **Score.** Items `{id: videoId, date: publishedAt, value: viewCount, duration_s: duration, title, group, paid_value}` into `py outliers.py --mode youtube --in items.json --today <today>`. Use its usual, `usual_from`, scores, labels and notes as they are. Never compute a usual by hand. If no code can run, say the scores can't be worked out here, list the videos by views with no labels, and carry on.
4. **Read the labels.** `standout` (over 5x), `outlier` (2x or more), `weak` (0.5x or less).
   - **Winners** are outliers and standouts with `early` false. `early: true` videos (3 to 29 days old) are scored on views per day, which runs high: list them apart as "early reads, check again once they are 30 days old", never as winners or in What wins.
   - `promoted: true` (half or more of the views were ads): show the score without ads and the word "promoted"; leave it out of What wins, since ads also bring views through other sources.
   - Group notes win over labels. "too few to tell" (under 5 uploads at least 30 days old): no winners or weakest for that group. "too quiet to judge single posts" (usual under 50): show counts, not ratios ("most Shorts get 10 to 25 views"). Name a video only when its label is `outlier` or `standout` (the script already required 100 views); name no weakest.
5. **What winners share.** `py title_patterns.py --in scored.json`: median score per title pattern and series, per group. A trait goes in "What wins" only with 5 or more videos behind it; under 5 it is "too few to tell". Also compare the outliers' median watched % (Pull 3) with the group's. Keep what was measured apart from your guess at why; mark guesses "likely".
6. **Thumbnails, long-form only** (Shorts are seen as the video itself). Image link: `https://i.ytimg.com/vi/<videoId>/hqdefault.jpg`. Only if this client can open images (in Claude Code, save them under `out/youtube-kickoff/<date>/thumbs/` and view them): for the outliers and the weakest, note face or no face, words on the image, contrast and colour, and layout. Fewer than 5 long-form videos, or no way to view them: "not judged yet".
7. **Small channels get a real answer.** With "too few to tell" or "too quiet" in every group, the verdict says so plainly and gives the one thing worth doing now, from what was measured (for example the format with the most views so far, or "post 5 more Shorts in the same series, then run this again").

## Output

Visual by default: fill `dashboard.html` in this folder (format in `dashboard-data.md`, example in `dashboard-sample.json`): `stats` for the usual per group and the ad share, a `table` of outliers and weakest with scores, `bars` for title patterns, a `table` of thumbnail links with their notes, a `list` of search terms, and `notes` for every gap. Save it as `social-data/reports/youtube-kickoff-<date>.html`, or show it as an artifact. Chat if settings say `output: chat`. In chat it fits one screen:

```markdown
**<Verdict, written last: every claim matches a number below.>**

**Your usual** (<usual_from per group>; ads <n>% of views, <taken out of n videos | not taken out>)
| Video | Date | Type | Views | Score | Label |
|---|---|---|---|---|---|
<at most 7 rows: outliers first, then the weakest; promoted and early videos say so>

**What your winners share:** <one or two traits with n, or "too few to tell yet" and why>
**How people find you:** <top 3 search terms with views; top 2 traffic sources with %>
<One line per gap: "Click-through rate isn't available through Otto; YouTube Studio shows it.">

Next: say *write titles for my next video* and I'll use this file. To compare with channels like yours, say *add channels like mine*.
Saved: brand/youtube-channel.md (<n> uploads read, <Mon D> to <Mon D>).
```

**The account file.** In a working folder, write `brand/youtube-channel.md` from `youtube-channel.template.md` in this folder: every heading in order, stage 2 sections left "Not added yet", under 120 lines, each finding with its number, count and dates. Also save the workspace and channel to `brand/settings.md`. With no folder, give the same headings as one fenced card under 2,500 characters, then: "Save this: paste it into a Claude Project's knowledge, or paste it back at the start of a chat."

**Refresh** ("refresh my channel file", or a file over 30 days old and a yes): pull again, and only once the pull worked, rewrite the file in place. Keep `## My rules` and the stage 2 sections as they are, and add one line to `## Changes` saying what moved ("Dec 14: Shorts usual up from 60 to 85; how-to titles dropped out of What wins").

**Stage 2**, only when the user says yes or "add channels like mine": follow `stage-2.md` in this folder. It never runs inside stage 1. Otto cannot read a channel this workspace did not select. Study other channels in the browser, on public YouTube pages, with no sign-in and no API key. Read the titles, view counts, dates and lengths on the page. If a page will not open, ask for a paste (`paste-example.md`). Score each channel against its own median, with code, Shorts and long-form apart when a length is visible. Patterns and the next five videos are topics in the user's voice. Never copy a title or thumbnail wording. If nothing can be read, say so in one line and leave `## Channels like mine`, `## What wins in my niche` and `## My next 5 videos` as they are.

## Never

- Call a tool that posts, uploads, schedules, replies, deletes or changes ads or settings. This skill only reads.
- Call a video a winner, outlier or standout on views that were mostly ads, or show a number that didn't come from a tool result or the scripts.
- Claim to know click-through rate, impressions or retention for any channel, or any number but public views for someone else's channel.
- Copy another channel's title or thumbnail word for word, or download another channel's videos.
- Rewrite `## My rules`, or delete the account file before a new pull has worked.
