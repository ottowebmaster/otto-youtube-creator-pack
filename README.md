<p align="center">
  <img src="assets/banner.png" alt="Otto YouTube creator pack: see why a video worked, then write the title, thumbnail and script" width="100%">
</p>

<h3 align="center">See why a video worked, then write the title, thumbnail, description and script.<br><sub>Free: the prompts and skills are MIT licensed, and connecting Otto costs nothing.<br>Built and tested on Claude. The prompts also work in ChatGPT with Otto connected.</sub></h3>

<p align="center">
  <a href="https://ottowebmaster.com/mcp"><img src="https://img.shields.io/badge/Connect%20Otto%20to%20Claude-1E9CF3?style=for-the-badge" alt="Connect Otto to Claude"></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0b0b0b" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/skills-20-0b0b0b" alt="20 skills">
  <img src="https://img.shields.io/badge/prompts-9-0b0b0b" alt="9 prompts">
  <img src="https://img.shields.io/badge/version-0.1.11-0b0b0b" alt="version 0.1.11">
</p>

---

**TL;DR**

- **What:** 9 prompts and 20 skills from a channel card to a title, a thumbnail, the upload details and a script.
- **Why it's different:** Outliers are your own videos, with ad views taken out. Another channel is added only if you paste its public titles and views.
- **What you get:** A reason the last video worked, 10 titles, and a thumbnail built from a photo you attach. No generated face.
- **Start:** Connect YouTube, then paste the kickoff in [PROMPTS.md](PROMPTS.md).
- **Cost:** free. The prompts and skills are MIT licensed, and connecting Otto to Claude or ChatGPT costs nothing. The few steps that need Otto Pro are named under [Good to know](#good-to-know).

## See it

Ask why your best recent video worked.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/result-dark.webp">
  <img src="assets/result-light.webp" alt="Demo deep dive for Dev's home coffee: a pour-over video at 184,300 views from search, a grinder tour at 18,700 where people left early, usual video 59,300 views">
</picture>

The next step is a title, then a thumbnail from your own photo.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/next-dark.webp">
  <img src="assets/next-light.webp" alt="Demo next steps for Dev's channel: pick a title, build a thumbnail from his own kettle photo, then write the description">
</picture>

The business in these pictures is invented. The numbers are demo data, not a customer.

## Quick start

1. [Connect Otto](https://ottowebmaster.com/mcp). It takes about a minute.
2. Paste the first prompt. You don't need the skills installed for that.
3. Say the next thing when you want it:

1. *"learn what wins on my channel"*
2. *"10 titles for my next video"*
3. *"a thumbnail from my own photos"*

## Install the skills

**Claude Code**

```
/plugin marketplace add ottowebmaster/otto-youtube-creator-pack
/plugin install otto-youtube-creator-pack@otto-youtube-creator-pack
```

**Claude.ai or the Claude desktop app:** download the skill zips from the [latest release](https://github.com/ottowebmaster/otto-youtube-creator-pack/releases/latest), then go to Settings → Capabilities → Skills → Upload, one zip per skill.

## The skills

| Skill | What it does | Ask Claude |
| --- | --- | --- |
| `youtube-deep-dive` | Explains why one YouTube video did well or badly from the channel's own Otto data. Compares its views (ad views taken out) and how much of it people watched with the channel's usual, shows where viewers came from and which searches found it, says whether it was a packaging or a content problem, and names one fix. Also gives the same view of the whole channel for the last 28 days, long-form and Shorts apart. Read-only. | *"why did my best video work"* |
| `youtube-kickoff` | Learns a YouTube channel once and saves what works. Pulls your last 50 uploads, search terms, traffic sources and watch percentage through the Otto MCP, takes ad views out, scores every video against your own usual (Shorts and long-form apart), names your outliers and what they share, and saves it all to brand/youtube-channel.md for the other YouTube skills. Then, if you want, studies channels like yours. Read-only. | *"set up my YouTube"* |
| `youtube-titles` | Writes 10 YouTube titles for a video you are about to publish, each modelled on one of your own outlier videos found through the Otto MCP (your usual, scored with the bundled outliers.py), with its pattern, the model's score, character count and a mobile-cut warning, then ranks the top 3 against your channel's winners and says what the thumbnail should show so it doesn't repeat the title. | *"title ideas for my next video"* |
| `youtube-thumbnail` | Makes 3 YouTube thumbnail options in code from your own photos and the video's title, as 1280x720 PNGs checked at phone size, laid out from the thumbnail patterns in your channel file and your YouTube data through the Otto MCP. Never generates a face or any image with AI. | *"make a thumbnail"* |
| `youtube-metadata` | Writes the YouTube upload details for one video from its title and script. The description's first two lines carry the promise and the keyword, then chapters from the script's timestamps, 10 to 15 tags drawn from the channel's own search terms, the 3 hashtags YouTube shows, a pinned-comment draft and a tracked link. | *"write my YouTube description"* |
| `youtube-script` | Writes one long-form YouTube script in the channel's voice, sized to how long people actually keep watching. The hook is under 15 seconds, the promise comes next, the pace changes every 60 to 90 seconds, and the payoff lands before the call to action. | *"script my next video"* |
| `repurpose` | Takes one proven piece (your top YouTube video, a breakout reel, or a blog post that ranks, chosen from your Otto data) and turns it into reels, a carousel, a LinkedIn post, a Facebook post and a blog outline, each fitted to its platform, plus the order to release them. | *"repurpose this"* |
| `weekly-social-review` | Weekly social media performance review across the platforms you choose (Instagram, Facebook, LinkedIn, YouTube), measured against your own baseline, ending in a short keep/change/test/stop plan for next week. | *"the weekly review"* |

## Also in the box

| Skill | What it does | Ask Claude |
| --- | --- | --- |
| `brand-brain` | Build and keep a plain `brand/` folder (settings, voice, audience, offer, facts, winners) that every Otto content skill reads, seeded from your real Instagram numbers, comments and website copy pulled through the Otto MCP, and updated when you wrap up a session. Works with a folder (Claude Code, Cowork, desktop) or without one (claude.ai, ChatGPT) via downloadable files and a short brand card. | *"set up my brand"* |
| `content-scorecard` | Audit your recent posts (by default the last 30 days, or a longer range or post count you choose) on the Otto-connected platforms in scope (Instagram, Facebook, LinkedIn, YouTube), judged against your own median, to find which traits earn their keep and which are dead weight, ending in stop/keep/test lists, the next five posts, and an updated brand/winners.md. | *"audit my content"* |
| `best-time-to-post` | Work out when to post from your own history, comparing your posting times (converted to your timezone) with reach and views on the posts Otto pulls from Instagram, Facebook and YouTube, plus website visits by hour from GA4, and give an honest hypothesis to hold for 4 weeks. | *"what time do my posts do best"* |
| `audience-map` | Describe who your audience really is, as personas backed line by line by your real data through the Otto MCP (comments, Google reviews, YouTube age/gender and country, GA4 location and device, Search Console queries), where every claim cites its source and nothing is made up. | *"who is my audience"* |
| `search-and-social` | Connect what people search with what you post. Uses Search Console queries and pages, Google Business Profile search keywords, YouTube search terms and GA4 social traffic through Otto to find topics people search that your social content hasn't covered, the exact words to put in captions, titles and alt text, and which platforms and pages actually send visitors to your site. | *"what are people searching for"* |
| `topic-finder` | Research what to make next by combining four kinds of evidence through the Otto MCP (what people search for in Google, what gets watched on YouTube (yours through Otto; other channels from what you paste), what people complain about online, and your own breakout posts) into a ranked topic list where every topic shows its proof. | *"research my niche"* |
| `trend-radar` | Find rising topics for your business from real signals Otto can pull (Search Console queries compared across two windows, YouTube traffic and top videos, your own breakout posts, recent comments, Reddit when reachable) plus peer accounts you name, and give each trend a take / adapt / skip verdict with the reason it fits or doesn't. | *"what's trending for businesses like mine"* |
| `hook-writer` | Write 10 short-video hooks (spoken line, first frame and on-screen text for each) across different patterns, ranked against the hooks that actually worked on your account, pulled through the Otto MCP or read from brand/winners.md. | *"write me a hook"* |
| `reel-script` | Write a full short-video script beat by beat (spoken line, on-screen text for sound-off viewers, visual and timing for each beat, plus the caption handoff), sized to how long your viewers actually watch, using average watch time pulled through the Otto MCP. | *"script this reel"* |
| `cover-designer` | Design covers for Instagram Reels and YouTube Shorts in code, over a clean frame of your real footage, matched to your brand colours and fonts and checked for the 4:5, 3:4 and 1:1 crops, using your own reels pulled through the Otto MCP. | *"make a cover for this reel"* |
| `utm-builder` | Build tracked links for your posts and campaigns with one lowercase naming scheme, one link per platform and post, a running log file, and a check in GA4 through Otto (sessionSource / sessionCampaignName) that the tags actually arrive. | *"make UTM links"* |
| `animated-short` | Makes a narrated 2.5D cartoon video in code, flat characters on 3D sets, with captions, transitions and sound, after an interview that locks the look. No image or video generation. Reads the account file and brand/video-style.md when they exist. | *"set up my video studio"* |



## The prompts

9 prompts. The full text is in [PROMPTS.md](PROMPTS.md). Paste the first one before the rest.

| Prompt | What you get |
| --- | --- |
| Kickoff: learn what wins on my channel | a channel card of your own outliers, title patterns and thumbnail patterns. |
| Kickoff, stage 2: channels like mine | the same card, plus public videos from channels you confirm. |
| 1. Why did my best video work? | whether your best recent video was packaging, the video itself, or both. |
| 2. 10 titles for my next video | 10 titles modelled on your own winners, and a top 3. |
| 3. A thumbnail from my own photos | 3 thumbnail layouts from your photos, not a generated face. |
| 4. Description, chapters and tags | the description, chapters, tags, hashtags and a pinned comment. |
| 5. One long video into 3 Shorts | three Shorts cut from one long video. |
| 6. Script my next video | a script sized to how long people keep watching. |
| 7. My Monday channel check | one screen on this week against your own usual week. |

### More examples

The kickoff ranks your own videos against your usual video, with ad views taken out (`youtube-kickoff`).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/outliers-dark.webp">
  <img src="assets/outliers-light.webp" alt="Demo outlier list for Dev's home coffee: one video at 184,300 views, 3.1 times a usual of 59,300, and a grinder tour at 0.3 times">
</picture>

Prompt 2 gives ten titles, each with a fit score against your own winners. Fit is not a click prediction (`youtube-titles`).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/titles-dark.webp">
  <img src="assets/titles-light.webp" alt="Demo title list for Dev's home coffee: five of ten titles with a fit score, none copied from a past title">
</picture>

Prompt 3 lays out three thumbnails around a slot for your own photo. No generated face (`youtube-thumbnail`).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/thumbs-dark.webp">
  <img src="assets/thumbs-light.webp" alt="Demo thumbnail sheet for Dev's home coffee: three layouts with an empty slot for a kettle photo and no face">
</picture>

Demo data again: Dev's channel is invented.

## Good to know

- **Read-only by default.** A post, a reply, a schedule or an ad change is shown first and waits for a yes.
- **What needs Otto Pro:** Only posting or scheduling through Otto. The prompts only read. To get the Monday channel check every week, set it up as a scheduled task in Claude: open Scheduled in the left sidebar, choose Create with Claude, and have it run the check with Otto connected.
- **Your numbers.** Comparisons use your own posts and your own recent weeks. A thin account is described as thin.
- **Visuals are made in code** from your photos and posts. No generated faces.

## FAQ

<details>
<summary><b>Do I need an Otto account?</b></summary>

Yes. Views, watch time and search terms come from the channel you connected. A missing number is named, not filled in. With two channels, it asks which one first. Connecting Otto and reading your accounts is free on every plan.
</details>

<details>
<summary><b>Can it see my click-through rate?</b></summary>

No. Otto doesn't return impressions or click-through rate. The prompt says so and uses views and watch time.
</details>

<details>
<summary><b>Will the thumbnail use a generated face?</b></summary>

No. It uses the photo you attach, or words and shapes if you don't attach one.
</details>

<details>
<summary><b>What can Otto see on my YouTube channel?</b></summary>

Views, watch time, average view duration, traffic sources and the searches that found your videos, from the channel you connected. Ad views are taken out before a video is called a standout. What a kickoff learns is saved in a `brand/` folder in your own working folder, or, in claude.ai and ChatGPT, given to you as a card to paste back.
</details>

<details>
<summary><b>My channel is new. Will it work?</b></summary>

Your usual is the median views of your own uploads at least 30 days old, long videos and Shorts apart. If no upload is that old, it says there is no usual yet instead of borrowing one from other channels.
</details>

<details>
<summary><b>Can it compare my channel with other channels?</b></summary>

Yes, in stage 2 of the kickoff, after you say yes. Otto can't read another channel's analytics, so the skill reads public YouTube pages in the browser, or you paste titles and view counts. Only public views are used, and no title is copied.
</details>

<details>
<summary><b>Will it upload or change my videos?</b></summary>

No. Titles, descriptions, chapters, tags and thumbnails come back for you to add in YouTube Studio. The prompts only read the channel.
</details>

<details>
<summary><b>Can I get the Monday channel check every week?</b></summary>

Yes, as a scheduled task in your own Claude: open Scheduled in the left sidebar, choose Create with Claude, and have it run the check with Otto connected. It is not an Otto setting.
</details>

<details>
<summary><b>Is the YouTube creator pack free?</b></summary>

Yes. The prompts and skills are free and MIT licensed, and connecting Otto and reading your accounts is free on every plan. Posting, scheduling, comment auto-replies, the Otto app, and changing an ad, a budget or an audience through Otto are Otto Pro.
</details>

<details>
<summary><b>Is there a limit on Otto's free plan?</b></summary>

Yes. Without a paid Otto plan, Otto answers up to 25 data reads per workspace in any 24 hours. Checking what's connected doesn't count, and one prompt can use several reads. When they're used up, Otto says so, and reads come back as the 24 hours pass. Paid Otto plans raise or remove the limit.
</details>

<details>
<summary><b>Which Claude plan do I need?</b></summary>

Any plan, including Free. Claude lets Free, Pro, Max, Team and Enterprise accounts upload skills and add a custom connector such as Otto. Skills need code execution switched on in Claude's settings. The Free plan allows one custom connector, and Otto can be that one. On Team and Enterprise, an owner adds the connector for the organization first.
</details>

<details>
<summary><b>Does it work in ChatGPT, and do I need Claude Code?</b></summary>

The prompts work in Claude or ChatGPT with Otto connected, with nothing to install. The skills are for Claude, and you don't need Claude Code: in claude.ai or the desktop app, download the skill zips from the latest release and upload each one in Settings, Capabilities, Skills. In Claude Code, the two install commands above add the whole pack.
</details>

## License

MIT. Made by [Otto Webmaster](https://ottowebmaster.com). More packs and skills: every public Otto repo is at [github.com/ottowebmaster](https://github.com/ottowebmaster).
