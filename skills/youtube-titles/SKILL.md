---
name: youtube-titles
description: Writes 10 YouTube titles for a video you are about to publish, each modelled on one of your own outlier videos found through the Otto MCP (your usual, scored with the bundled outliers.py), with its pattern, the model's score, character count and a mobile-cut warning, then ranks the top 3 against your channel's winners and says what the thumbnail should show so it doesn't repeat the title. Use when someone says "title ideas for my next video", "write me 10 YouTube titles", "what should I call this video", "better title for my video about...", or "is this a good YouTube title".
license: MIT
---

# YouTube titles

Gives one finished thing: 10 titles for one video, each built on a title pattern that already worked on the user's own channel and tagged with the video it is modelled on and that video's score. It ranks the 3 best against the channel's winners and pairs each with a thumbnail idea that adds to the title instead of repeating it. It reads only. Otto has no tool to change a video's title: the user pastes the one they pick in YouTube Studio.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md`. In this skill:

1. **Workspace and channel.** `otto_list_workspaces` if available (several: ask which, once, and pass its id on every call). Then `otto_list_connections` and `youtube_list_channels`. More than one channel: ask which, by title. Pass `channelId` on every YouTube call.
2. **Channel file.** Read `brand/youtube-channel.md` (or a pasted channel card) when its `account` is this channel. Use "My best videos", "Title patterns that work", "How people find me", "Formats to stop", "Voice" and "My rules". If `updated` is over 30 days old, say so in one line ("Your channel card is from Oct 2; say *refresh my YouTube card* to update it") and carry on with it. Also read `brand/voice.md` if it exists.
3. **The video.** From the message: the topic, or a script. What you need before writing:
   - **The payoff:** what the viewer sees, learns or gets by the end. A script answers it; a topic alone usually doesn't.
   - **Long-form or Short**, only when the channel has 5 or more scored videos of each kind. Otherwise use the kind the channel makes.
   Ask what's missing in **one** message, with options where they fit. Ask nothing else.

## Pull

**Channel file present and under 30 days old:** its "My best videos" and "Title patterns that work" are the models. Still call:
- `youtube_top_videos` (last 90 days ending yesterday, `rowLimit` 25): the titles people watched lately. Views here are in the window, ads included.
- `youtube_channel_analytics`, dimension `insightTrafficSourceDetail`, filter `insightTrafficSourceType==YT_SEARCH`, metric `views`, sort `-views`, `rowLimit` 25 (more than 25 returns an error), same 90 days: the searches that found the channel.

**No channel file, or it is for another channel:** score the channel yourself.
1. `youtube_list_recent_videos` (`maxResults` 50, the most it gives). Keep `videoId`, `title`, `publishedAt`, `duration`, `viewCount`. `viewCount` is lifetime and includes ad views.
2. `youtube_traffic_sources` (90 days ending yesterday). If `ADVERTISING` is 20% or more of the views, ad views must come out before anything is called an outlier.
3. Run `outliers.py` from this folder, mode `youtube`, on `{id: videoId, date: publishedAt, value: viewCount, duration_s: duration, title}`. It reads ISO durations. Keep the default Short cut of 180 seconds unless the channel file names another.
4. If step 2 found ads: for each video in the new video's group labelled `outlier` or `standout`, call `youtube_channel_analytics`, dimension `insightTrafficSourceType`, filter `video==<id>`, from its publish date to yesterday, and take the `ADVERTISING` views as its `paid_value`. One call per video: a call with several ids adds them together, and a `video` dimension with a traffic filter is refused. Run `outliers.py` again with `paid_value`. A video with `promoted: true` is never a model.
5. `youtube_top_videos` and the search-term call above.

**When something fails:**
- YouTube not connected, or no channel selected: `otto_connect_link` with source `youtube`. Write the 10 titles from the topic and the payoff, tag each "pattern only: no channel data", and rank them on length and payoff only. Say so once: "YouTube isn't connected, so these aren't modelled on your videos yet. Connect it here and ask again: <link>."
- A call returns `ok: false`: say which part didn't load in one line and carry on with the rest. Never fill a gap with a guess.
- Click-through rate and impressions are not available through Otto (the analytics tool refuses them). Never estimate a title's click rate.

## Do

**1. Payoff line.** Write one sentence: what the video delivers. Every title must be true to it. A number, a result or a "before and after" in a title must be in the script or the user's answer.

**2. Tag patterns.** Give every scored video's title its main pattern: the first row of this table that fits.

| Pattern | Fits when the title |
|---|---|
| Series | carries a recurring series name or an episode number |
| Versus | puts two named things against each other |
| How-to | promises the steps to a result ("how to", "the way to") |
| Question | asks something (ends in "?" or opens with why, how, what, can, is, does) |
| Number | leads with a count, amount, time or price |
| Mistake | names an error, a loss or something to stop doing |
| First person | tells what "I" or "we" did or found |
| Curiosity gap | holds back the answer the video gives ("the one setting", "this changed") |
| Plain | none of the above |

**3. Models.** In the video's group (long-form or Shorts), the models are, in this order:
1. videos labelled `outlier` or `standout` at 30 days or older, best score first;
2. outliers under 30 days old (`early: true`), marked "early read": their score compares pace, runs high, and can still fall;
3. fewer than 3 so far: the group's highest-scored other videos, each marked "(not an outlier)".
With a channel file, its "My best videos" in that group take the place of 1 and 2. If the group has a note `too few to tell` or `too quiet to judge single posts`, there are no outliers: use the 3 most-viewed scored videos, marked "most-viewed; too quiet (or too few) to call outliers", and say so in the verdict.

**4. Pattern evidence.** For each pattern: the median score of the group's scored videos with that main pattern, and how many (n). Under 5 videos: "too few to tell". A channel file's "Title patterns that work" replaces this.

**5. Write 10 titles.**
- Each borrows its model's **pattern and shape**, never its words: no run of 4 words in a row from any model or any title in "Channels like mine". Take the model's title from your own channel only; never present another channel's title as a model.
- At least 7 of the 10 follow a pattern that has a model on this channel; the rest may try a pattern the channel hasn't used, tagged "new for you".
- Use at least 4 patterns across the 10. Lean on the patterns with the best evidence.
- Use a search term that found the channel when it fits the topic word for word or nearly ("sour espresso"). Never force one that doesn't match. Ignore terms unrelated to the channel's topic (search terms often include stray searches).
- Count characters, spaces included. Over 60: warn. Over 50: check that the first 50 characters make sense alone, since mobile cuts there.
- Follow "My rules" exactly and avoid "Formats to stop". Voice from the channel file or `brand/voice.md`.

**6. Payoff check.** Drop and replace any title that promises more than the payoff line: a result the video doesn't show, a "never" or "always" it doesn't prove, a shock it doesn't deliver.

**7. Score.** Give every title a fit score from 0 to 100 using `title-score.md` in this folder. Show the total. This score exists on the first run, including when no video is old enough to be an outlier. It is not a prediction of clicks.

**8. Rank the top 3** by that score, highest first. Ties: the model's tier (outlier 30 days or older, then an early read, then most-viewed, then "new for you"), then 50 characters or fewer. Say the rank is the fit score, not predicted clicks.

**9. Thumbnail pairing** for each of the top 3: what the image shows and at most 4 words of text. No word in the thumbnail text may appear in the title (small words like "the", "a", "my" don't count). The thumbnail shows what the title doesn't say: the result, the face, the before and after.

## Output

Visual by default (an artifact in claude.ai or Claude desktop, an HTML page in Claude Code or Cowork, a canvas in ChatGPT); chat if settings say `output: chat` or the user asks. Chat version:

```markdown
**<Verdict, written last: the top title, its fit score out of 100, and the pattern behind it.>**

Payoff: <one sentence>
Search phrases: <n> came back. <"none fit this topic" or the one phrase used, with its views>. These are phrases people already typed on YouTube. They are not the fit score.
Your models (<group>, <usual_from from outliers.py, or "channel card, Dec 1">):
| Video | Views | Against usual | Pattern |
|---|---|---|---|
| <your title> | <n> | <x>x outlier, or "most-viewed, too new to score"> | <pattern> |

| # | Title | Fit | Chars | Pattern | Modelled on |
|---|---|---|---|---|---|
| 1 | <title> | <0-100> | <n><, over 60 / cut on mobile> | <pattern> | <model title> |
...10 rows

**Top 3**
1. <title>: fit <n>/100. Thumbnail: <what it shows>, text "<up to 4 words>".
2. ...
3. ...
<One line per part that didn't load, if any.>

Next: pick one and say *make a thumbnail for this title*.
Saved: <file>.
```

**Save** in a working folder to `out/youtube-titles/<YYYY-MM-DD>-<topic-slug>/titles.md` (the payoff, the models, the 10 titles, the top 3). When the user picks a title, add a line `Chosen: <title>` to that file; `youtube-metadata` reads it. With no folder, say "Copy the title you pick; the description step asks for it." With no channel file, add: "Run *set up my YouTube* once and I'll stop asking these."

## Never

- Write a title the video doesn't pay off, or put a number in a title that didn't come from the script or the user.
- Copy a title, yours or another channel's, or present a competitor's title as your model.
- Call a promoted video, or one from a channel too quiet to judge, an outlier.
- Claim a click-through rate, impressions, or that the 0–100 fit score predicts clicks or views.
- Change a title on YouTube or call any tool that writes. The user pastes the title in YouTube Studio.
