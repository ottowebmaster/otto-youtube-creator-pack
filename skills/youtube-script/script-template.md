# Script file format

`youtube-script` saves every script as one plain Markdown file, `out/youtube-script/<YYYY-MM-DD>-<slug>/script.md`. Other skills read this file, so keep the format exactly:

- **`animated-short`** turns each `##` beat into a scene: the plain lines are the voiceover, the `[ON SCREEN: ...]`, `[B-ROLL: ...]` and `[SHOW: ...]` lines are what the scene shows, `format` sets the frame (16:9 for long-form).
- **`repurpose`** cuts Shorts from the beats marked `short_candidate` in the frontmatter.
- **`youtube-metadata`** turns the beat headings and their start times into chapters, and uses `title`, `promise` and `search_terms` for the description.

Rules for the file:

- Frontmatter keys as below, one per line. `null` when a value isn't known. Comments after ` #` are allowed.
- One `## [BEAT] m:ss` heading per beat. Beat names: `HOOK`, `PROMISE`, `SECTION <n>: <name>`, `PAYOFF`, `CTA`, `END`. In that order; `SECTION`s may come after `PAYOFF` (bonus parts), never after `CTA`.
- Spoken words are plain lines. Every line that starts with `[` is a direction and is never spoken: `[ON SCREEN: <words shown>]`, `[B-ROLL: <what we see>]`, `[SHOW: <a demo or the result>]`, `[CHANGE: <type>]` (a pattern interrupt), `[PAUSE]`.
- Start times are written by `check_script.py --write`, never by hand.

## Example (demo channel: Dev's home coffee)

```markdown
---
skill: youtube-script
title: "Moka pot vs French press: which one for one cup?"
channel: "Dev's home coffee (demo)"
format: long-form 16:9
target_length_s: 420
words: 0
length_s: 0
wpm: 150
watch_line_s: 190  # average view duration without ad views, long-form, last 90 days
watch_basis: "6 long-form videos, Sep 16 to Dec 14, 1,840 views without ads"
promise: "By the end you'll know which one fits your morning, and the one setting that fixes a bitter cup."
cta: "Watch the grind-size video next"
search_terms: ["moka pot vs french press", "french press ratio"]
short_candidate: ["SECTION 2: The bitter cup fix"]
voice_source: brand/voice.md
created: 2026-12-15
---

# Moka pot vs French press: which one for one cup?

## [HOOK] 0:00
[SHOW: two cups side by side, one dark and syrupy, one light]
Moka pot or French press? I made both every morning for two weeks, and only one of them still lives on my counter.
[ON SCREEN: 14 mornings, 2 pots, 1 winner]

## [PROMISE] 0:00
By the end you'll know which one fits your morning, and the one setting that fixes a bitter cup on either.

## [SECTION 1: What each one actually makes] 0:00
[CHANGE: cut to close-up of both pots on the stove]
...
```

The `...` stands for the rest of the script. A full script has every beat down to `END`.
