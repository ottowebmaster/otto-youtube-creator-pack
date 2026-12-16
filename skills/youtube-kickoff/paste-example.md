# Paste example (stage 2)

Invented channel, invented view counts. Read by `stage-2.md` (Paste). Score with code. The usual below is Priya Films' own median, from `outliers.py --mode youtube --today 2026-12-15`.

## What the user pastes

```
Priya Films — Videos tab

How I light a windowless room      2,400 views    8:02    Oct 2, 2026
A quieter way to open                800 views    6:15    Oct 9, 2026
Sunday setup, again                  400 views    7:05    Oct 5, 2026
The mic I kept                     1,000 views    7:10    Oct 16, 2026
Three shots, one setup             1,200 views    9:00    Oct 23, 2026
Why the first minute was empty     4,800 views    5:40    Oct 30, 2026
What I cut last week               1,500 views    8:20    Nov 6, 2026
One light, three looks               900 views    6:40    Nov 8, 2026
Editing on a Sunday                  600 views    6:00    Nov 13, 2026
A film I finished this week       20,000 views    8:00    Dec 1, 2026
the blooper reel                    lots of views
```

A screenshot is the same job: type only the rows that are on screen. "the blooper reel" has no readable view count, so it is named and skipped. `12.4K` is 12400 and `1.2M` is 1200000, read in code.

Every length here is over 180 seconds, so `group` is `long`. A length of 61 to 180 seconds would be left out of both groups.

## Items passed to the script

```json
[
  {"id": "paste-1", "title": "How I light a windowless room", "value": 2400, "date": "2026-10-02", "group": "long"},
  {"id": "paste-2", "title": "A quieter way to open", "value": 800, "date": "2026-10-09", "group": "long"},
  {"id": "paste-3", "title": "Sunday setup, again", "value": 400, "date": "2026-10-05", "group": "long"},
  {"id": "paste-4", "title": "The mic I kept", "value": 1000, "date": "2026-10-16", "group": "long"},
  {"id": "paste-5", "title": "Three shots, one setup", "value": 1200, "date": "2026-10-23", "group": "long"},
  {"id": "paste-6", "title": "Why the first minute was empty", "value": 4800, "date": "2026-10-30", "group": "long"},
  {"id": "paste-7", "title": "What I cut last week", "value": 1500, "date": "2026-11-06", "group": "long"},
  {"id": "paste-8", "title": "One light, three looks", "value": 900, "date": "2026-11-08", "group": "long"},
  {"id": "paste-9", "title": "Editing on a Sunday", "value": 600, "date": "2026-11-13", "group": "long"},
  {"id": "paste-10", "title": "A film I finished this week", "value": 20000, "date": "2026-12-01", "group": "long"}
]
```

`py outliers.py --mode youtube --in priya.json --today 2026-12-15`

Long-form usual: **1,000** views, from the last 9 uploads at least 30 days old (Oct 2 to Nov 13). Views per day for that set: 22.6.

| Id | Views | Score | Label | Use it? |
| --- | --- | --- | --- | --- |
| paste-6 | 4,800 | 4.8x | outlier | yes |
| paste-1 | 2,400 | 2.4x | outlier | yes |
| paste-7 | 1,500 | 1.5x | usual | no |
| paste-5 | 1,200 | 1.2x | usual | no |
| paste-4 | 1,000 | 1.0x | usual | no |
| paste-8 | 900 | 0.9x | usual | no |
| paste-2 | 800 | 0.8x | usual | no |
| paste-9 | 600 | 0.6x | usual | no |
| paste-3 | 400 | 0.4x | weak | no |
| paste-10 | 20,000 | 63.1x on views per day | outlier, `early: true` | no: early read, 14 days old on Dec 15 |

Public view counts, and they may include ads. No click-through rate, retention or traffic.

## What gets written

`## Channels like mine`

| Channel | Why it's on the list | Videos read | Usual | Source |
| --- | --- | --- | --- | --- |
| Priya Films | Same viewer: films at home | 10 scored, 1 row skipped | 1,000 long-form | pasted |

`## What wins in my niche`

- How-to: seen in 1 of 2 outliers across 1 channel. Too few to tell.
- Curiosity: seen in 1 of 2 outliers across 1 channel. Too few to tell.

`## My next 5 videos`

Two topics the outliers support. The other three are too few to tell.

- Show the cut you make in the opening minute of a talking video, and what you leave in. Priya Films, 4,800 views, 4.8x that channel's usual of 1,000 (9 uploads, Oct 2 to Nov 13).
- Film a room with no window and show the one light that makes it readable. Priya Films, 2,400 views, 2.4x the same usual.

The user's title is their own. "Why the first minute was empty" is Priya's title, so it is not reused.

`## Changes`

- 2026-12-15: stage 2 added from a paste of Priya Films (10 videos scored, 1 row skipped, usual 1,000).

Set `stage: 2`.

## Titles and view counts only

Same six mature titles, no dates and no lengths: 2,400, 800, 1,000, 1,200, 4,800, 1,500.

`statistics.median` of those six is **1,350**. One group, because no length was pasted. 4,800 is 3.6x (outlier). 2,400 is 1.8x (usual). Under the 2x line, the rest stay off the list. Say that the 30-day rule and views-per-day were not applied, because no dates were pasted.

## Nothing pasted

Say "No channel list was pasted, so the card is unchanged." Leave `## Channels like mine`, `## What wins in my niche` and `## My next 5 videos` as "Not added yet", and leave `stage` at 1.
