# Stage 2: channels like mine

Read by `youtube-kickoff` only after stage 1 is saved and the user said yes (or "add channels like mine"). Read-only, public data only.

## What can be known

For a channel that isn't yours, only public numbers exist: views, likes, comments, publish dates, lengths, titles, descriptions, tags and thumbnails. No one outside the channel can see its click-through rate, impressions, retention or traffic. Say this once, at the start.

Otto reads only the channels a workspace selected. Asking `youtube_list_recent_videos` for another channel returns `youtube_channel_not_selected`; its text suggests adding the channel in Settings, which works only for channels the user owns. Don't suggest it for someone else's channel.

## 1. Propose channels

From stage 1's search terms, tags and title topics, propose 8 to 10 channels, each with one line on why (same topic, same viewer). Ask the user to confirm 5 to 10, drop any, or name their own. Don't invent channel names: propose only channels found by the path below or named by the user. With no path that can search, ask the user to name 5 channels they watch or compete with.

## 2. Get their videos: the first path that works

Say which path was used, in the file's `Source` column.

| Order | Path | How |
| --- | --- | --- |
| 1 | A tool in this session that returns other channels' public videos | Use it as documented and keep only the fields it returns. |
| 2 | The browser, on public YouTube pages | No sign-in. No API key. Read the Videos and Shorts tabs. |
| 3 | The page will not open | The user pastes titles and view counts, or a screenshot. Follow Paste below. |

**Path 2, the browser.** Do not ask the user to create a YouTube Data API key, and do not sign in. `channel_videos.py` is not this path.

1. Open the public YouTube search for the user's topic. Propose 8 to 10 channels only from pages you opened, each with one line on why. Don't invent a channel name.
2. After the user confirms, open each channel's Videos tab and Shorts tab. Read the rows on the page: title, views, date, length. Scroll until recent uploads stop appearing. Public pages only.
3. Write one JSON list per channel, the same shape as a paste, and score it below. `Source` is `browser`.
4. A page that will not load: say so in one line and use Paste for that channel.

**Paste.** Use this when the browser did not return that channel's videos. A worked example is `paste-example.md`.

1. Ask once for each confirmed channel: its recent titles and view counts. Ask for the date and the length as well when they are on the screen. From a screenshot, read only the rows that are visible.
2. Nothing pasted: say "No channel list was pasted, so the card is unchanged." Stop. Leave the three stage 2 sections as "Not added yet" and leave `stage` at 1.
3. Build one JSON list per channel. Each row needs `id` (`paste-1`, `paste-2`, ...) and `title` and `value` (the view count). Add `date` only when the paste shows one. When a length is shown, set `group` to `short` at 60 seconds or under and `long` over 180 seconds. A length of 61 to 180 seconds gets no group: say it may be either and leave it out of both. Read commas and `K` / `M` in code (`12.4K` is 12400). Skip a row whose view count cannot be read, and name that row.
4. When a row has a date, score the dated rows with `py outliers.py --mode youtube --in <that channel's file> --today <today>`. The usual is that channel's own median. Name any row skipped for a missing date.
5. When no row has a date, `outliers.py` would skip them all. Use code (`statistics.median` of that channel's `value`s). Split Shorts and long-form when step 3 set a group; with no lengths, use one median and say lengths were not in the paste. A video at 2x or more is an outlier; over 5x is a standout. Under 5 videos in a group: "too few to tell". Say that the 30-day rule and views-per-day were not applied, because no dates were pasted.
6. No code can run at all: say the scores cannot be worked out in this chat. Leave the stage 2 sections unchanged. Do not choose a median by eye.
7. `Source` for this path is `pasted`. Say once that the numbers are public view counts and may include ads. Leave out descriptions, tags and thumbnails the paste did not show.

## 3. Score and read

1. Score each channel on its own: `py outliers.py --mode youtube --in <that channel's items file> --today <today>`. Its usual is that channel's own median. A paste with no dates follows Paste step 5. A video with `early: true` (3 to 29 days old) is an early read: leave it out of the patterns and out of the next five. No ad views exist for other channels, so say that their numbers may include ads.
2. Keep outliers (2x or more) and standouts (over 5x). Leave early reads out. Under 5 uploads at least 30 days old: "too few to tell" for that channel.
3. For the top 20 to 30 outliers across all channels:
   - title pattern: `py title_patterns.py --in <scored file>`;
   - first 300 characters of the description, and the tags;
   - thumbnail, long-form only, where the client can open images: face or no face, number of words on the image, contrast and colour, layout (subject left or right, before and after, arrow or circle).
   No transcript tool is available, so openings are not read; say so.

## 4. Write it down

Update `brand/youtube-channel.md` (or the card): fill `## Channels like mine` (the table in the template's comment), `## What wins in my niche` (each pattern with "seen in n of n outliers across n channels" and whether the user has done it), and `## My next 5 videos`: topics where these channels have outliers and the user has no video yet, each with its evidence line, up to five. Fewer than five that the outliers support: write those and say the rest are too few to tell. Topics and angles only, written in the user's voice; never another channel's title or thumbnail copied word for word. Set `stage: 2` and add a line to `## Changes`.

Add the outliers to the dashboard as a second `table` block ("Outliers in your niche": channel, title, date, views, score vs that channel's usual, pattern, thumbnail link). Leave a cell blank when the paste had no date or no thumbnail.

## Never

- Score someone else's videos against the user's usual. Each channel uses its own median.
- Download another channel's videos.
- Claim a rival's click-through rate, retention, watch time or traffic.
- Keep a rival's description or caption in full in the file; a pattern and a short phrase are enough.
