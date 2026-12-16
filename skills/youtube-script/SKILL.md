---
name: youtube-script
description: Writes one long-form YouTube script in the channel's voice, sized to how long people actually keep watching. The hook is under 15 seconds, the promise comes next, the pace changes every 60 to 90 seconds, and the payoff lands before the call to action. Use when someone says "script my next video", "write a YouTube script about...", "retention script for my video", or "script this in my voice".
license: MIT
---

# YouTube script

Writes one long-form script and saves it in the format other skills already read. The length follows this channel's average view duration with ad views taken out, not a generic eight-minute video. It reads only. Nothing is posted.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md`.

1. **Workspace and channel.** `otto_list_workspaces` if available. Several: ask which, once. Then `otto_list_connections` and `youtube_list_channels`. Several channels: ask which, by title. Pass `channelId` on every YouTube call.
2. **Files.** Read `brand/youtube-channel.md` for this channel ("What wins", "Formats to copy", "Formats to stop", "Voice", "My rules") and `brand/voice.md` and `brand/video-style.md` when they exist. A channel card over 30 days old: say so in one line and carry on.
3. **The video.** Topic from the message. The payoff (what the viewer has by the end) when the topic doesn't already say it. Ask what's missing in one message. A title already chosen is used as the script title; don't ask for a new one.

## Pull

The window is the 90 days ending yesterday. YouTube lags about two days: if the last days are empty, say "through <last day with data>".

1. **How long people watch.** `youtube_channel_analytics`, `dimensions: ["video"]`, `metrics: ["views","averageViewDuration","averageViewPercentage"]`, `sort: "-views"`, `rowLimit` 200, `filters: "creatorContentType==videoOnDemand"`, from 90 days ago to yesterday. YouTube decides what is long-form.
2. **Ads.** `youtube_traffic_sources` over the same dates. If `ADVERTISING` is 5% or more of views, the watch line cannot use those videos raw.
3. **Usual watch.** Save the step 1 result and run `py watch_time.py usual --in <file>`. When step 2 found ads, first drop the promoted videos the way `youtube-deep-dive` does (one `video==<id>` traffic call each, then `--exclude` those ids). `usual_view_s` is the length target's watch line.

**When something fails:**
- YouTube not connected, or no channel picked: `otto_connect_link` source `youtube`. Ask the user how long the video should be, set `watch_line_s` to null, and say the length is theirs, not the channel's.
- Step 1 fails: use `youtube_top_videos` for 90 days (`averageViewDuration` includes ad views) and say the ad views could not be taken out.
- Too few long-form videos to form a usual (the script says so): ask for a target length, once, and mark `watch_basis` "too few long-form videos".
- Click-through rate, impressions, the retention curve and transcripts are not available. Don't request them.

## Do

1. **Target.** `target_length_s` is `usual_view_s` when that number exists: the script is as long as people usually keep watching. No usual: the length the user gave. `wpm` is 150 unless `brand/voice.md` names another pace.
2. **Draft** `script.md` in the format of `script-template.md` in this folder. Spoken lines are the voice from `brand/voice.md` or the channel file. Directions start with `[` and are not spoken: `[SHOW:]`, `[B-ROLL:]`, `[ON SCREEN:]`, `[CHANGE:]`. Beats, in order: `HOOK`, `PROMISE`, one or more `SECTION`, `PAYOFF`, `CTA`, `END`. A `CHANGE` at least every 90 seconds from the end of the promise to the call to action. The hook's spoken words take 15 seconds or less. The payoff starts before the call to action, and before `watch_line_s` when that exists.
3. **Check.** `py check_script.py --in script.md --write` (`python3` where `py` isn't there). It writes the start times. Any check that fails: rewrite that beat and run it again. Don't ship a script with a fail.
4. **Shorts.** Put one to three section labels in `short_candidate` when a section can stand alone in under 45 seconds. `repurpose` cuts those.

Follow "My rules" and avoid "Formats to stop". A fact stated as true has to be in the user's words or marked for a check; don't invent a result.

## Output

Visual by default; chat if settings say `output: chat`.

```markdown
**<Verdict, written last: the length, the watch line it was sized to, and that the checks passed.>**

Watch line: <n> seconds (<basis>). Script: <n> seconds, <n> words.
| Check | Result |
|---|---|
| hook under 15s | pass |
| promise by 0:30 | pass |
| a change at least every 90s | pass |
| payoff before the call to action | pass |
| payoff before the watch line | pass |
| length within 10% of the target | pass |

<the script>

Next: say *make this an animated short*, *turn this into Shorts*, or *write the description*.
Saved: <file>.
```

**Save** to `out/youtube-script/<YYYY-MM-DD>-<slug>/script.md`. With no folder, the fenced script is the hand-off. `animated-short` films it, `repurpose` cuts the `short_candidate` sections, and `youtube-metadata` turns the beat times into chapters.

## Never

- Write the hook longer than 15 seconds, put the payoff after the call to action, or skip the check script and time the beats by hand.
- Size the video to a generic length when this channel's watch line is available.
- Use ad views as if people watched them.
- Copy another channel's script, or invent a number the user didn't give.
- Post, schedule or upload the video.
