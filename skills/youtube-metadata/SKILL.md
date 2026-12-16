---
name: youtube-metadata
description: Writes the YouTube upload details for one video from its title and script. The description's first two lines carry the promise and the keyword, then chapters from the script's timestamps, 10 to 15 tags drawn from the channel's own search terms, the 3 hashtags YouTube shows, a pinned-comment draft and a tracked link. Use when someone says "write my YouTube description", "chapters and tags for this video", "description, chapters and tags", "pinned comment for my video", or "upload details for my YouTube video".
license: MIT
---

# YouTube metadata

Produces the text that goes with one video at upload: description, chapters, tags, three hashtags, a pinned comment and, when the user has a link, a tracked URL. Keywords come from this channel's own searches, not from another channel. It reads only. Otto has no tool that edits a video's description: the user pastes the result in YouTube Studio.

## Setup

Follow "How every skill talks to the user" in this folder's `otto-rules.md`.

1. **Workspace and channel.** `otto_list_workspaces` if available. Several: ask which, once, and pass its id on every call. Then `otto_list_connections` and `youtube_list_channels`. Several channels: ask which, by title. Pass `channelId` on every YouTube call.
2. **Channel file.** Read `brand/youtube-channel.md` when its `account` is this channel. Use "How people find me", "Voice" and "My rules". If `updated` is over 30 days old, say so in one line and carry on.
3. **Title and script.** The title is the one in the message, or the `Chosen:` line in `out/youtube-titles/<date>-<slug>/titles.md`. The script is a paste, or `out/youtube-script/<date>-<slug>/script.md` (its `promise`, `search_terms` and beat timestamps). Missing either: ask once, in that same message. No script: still write the description and tags, and say chapters need timestamps.
4. **Link.** A destination URL only if the user gave one or `brand/settings.md` has the site. Never invent a URL.

## Pull

Today is the date the client gives. The window is the 90 days ending yesterday.

1. **Searches that found the channel.** `youtube_channel_analytics`, `dimensions: ["insightTrafficSourceDetail"]`, `filters: "insightTrafficSourceType==YT_SEARCH"`, `metrics: ["views"]`, `sort: "-views"`, `rowLimit` 25. More than 25 is refused.
2. **This channel's own tags.** `youtube_list_recent_videos`, `maxResults` 15. Keep `tags` that already appear on this channel's videos. Drop `description` after the first line.
3. **Site search, when Search Console is connected.** `gsc_search_analytics`, `dimensions: ["query"]`, the 28 days ending yesterday, `rowLimit` 25. Use a query only when it matches this video's topic.

**When something fails:**
- YouTube not connected, or no channel picked: `otto_connect_link` source `youtube`. Write from the title and script only, and say once that the tags are not from the channel's searches yet.
- Search Console not connected: skip step 3. No link, no error.
- Any other `ok: false`: one line on what didn't load, then carry on. Never fill a gap with a guessed search term.
- Click-through rate and impressions are not available. Don't request them and don't estimate them.

## Do

1. **Promise.** One sentence from the script's `promise`, or from what the video actually delivers. The first line of the description is this sentence. A result, a number or a "never" has to be in the script or the user's words.
2. **Keyword.** The search term from Pull 1 with the most views that fits this video. No fit: the `search_terms` in the script, then the main phrase of the title. The second description line uses that keyword once, in a sentence.
3. **Chapters.** From each `## [BEAT] m:ss` in the script. First chapter is `0:00`. Turn the beat name into plain words (`HOOK` becomes the hook line's idea, `SECTION 1: The bitter cup` stays "The bitter cup"). Under three timestamps: say so and skip chapters rather than inventing times.
4. **Tags.** 10 to 15. Start with the keyword, then this channel's search terms and its own existing tags that match the video. A term that doesn't match the video is left out, even if it gets views. No tag is taken from another channel.
5. **Hashtags.** Three, at the end of the description. The keyword, plus two tags. No spaces. They are not repeated as a block earlier in the description.
6. **Pinned comment.** One or two sentences from the script's `cta`: the next video, or one question. Not a second description.
7. **Link.** When a destination exists, build it the way `utm-builder` does: `utm_source=youtube`, `utm_medium=social`, `utm_campaign=<topic>-<yyyy-mm>`, `utm_content=description-<slug>-<mmdd>`. Put it once, after the chapters. No destination: leave the link out.

The keyword appears in line 2, in one tag and in one hashtag. It does not appear again. That is the stuffing line: the same phrase more than twice in the description is too many.

## Output

Visual by default; chat if settings say `output: chat` or the user asks.

```markdown
**<Verdict, written last: the keyword, where its views came from, and that the chapters match the script.>**

**Description**
<promise>
<one sentence with the keyword>
<chapters, or "No timestamps in the script, so no chapters.">

<link or nothing>

#<tag> #<tag> #<tag>

**Chapters**
0:00 <name>
...

**Tags** (<n>)
<tag>, ...

**Pinned comment**
<text>

<One line per part that didn't load.>
Next: paste this in YouTube Studio. Otto doesn't change the video from here.
Saved: <file>.
```

**Save** to `out/youtube-metadata/<YYYY-MM-DD>-<slug>/metadata.md`. With no folder, the block above is the copy.

## Never

- Repeat a keyword to fill the description, or add tags that don't match this video.
- Take a tag, a title or a search term from another channel.
- Invent a timestamp, a view count, a click rate or a URL.
- Call a tool that edits, uploads or publishes the video.
