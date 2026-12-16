# YouTube creator pack: prompt pack

Use these with Otto connected in Claude or ChatGPT.

**How to use it**

1. Open Claude (or ChatGPT) with Otto connected. Not connected yet? Go to ottowebmaster.com/mcp and connect it first; it takes about a minute.
2. Start with "Why did my best video work?" when you want one answer now. Paste the kickoff when you want the channel card the other prompts use.
3. Each prompt pulls your numbers through Otto. There is nothing to export.

For people who connected YouTube. The first prompt needs no setup. Stage 1 of the kickoff is your own channel. Other channels wait until you say yes.

## 1. Why did my best video work?
*What you get: whether your best recent video was packaging, the video itself, or both.* Skill: `youtube-deep-dive`

```
Use the youtube-deep-dive skill. If more than one YouTube channel is connected, ask which one before any numbers. Using Otto, take my best video of the last 90 days and my weakest. For each: views against my usual (median of my own uploads at least 30 days old, ads taken out), how much of it people watched, where the views came from, and which searches found it. Say if it was packaging (title and thumbnail) or the video itself (people leaving), and one fix. If no upload is 30 days old, say there is no usual yet. If analytics is missing days, say the window is short and don't call a video with no row the weakest. If no ads source comes back, say so instead of subtracting ads. Click-through rate isn't available: say so. If a number isn't available, say so and carry on. End with one next step.
```

## Kickoff: learn what wins on my channel
*What you get: a channel card of your own outliers, title patterns and thumbnail patterns.* Skill: `youtube-kickoff`

```
Use the youtube-kickoff skill. If more than one YouTube channel is connected, ask which one before any numbers. Using Otto, pull my last 50 videos with views, watch percentage and traffic sources. Split long videos from Shorts. My usual is the median views of uploads at least 30 days old, long-form and Shorts apart. Take ad views out before calling anything an outlier. If no ads source comes back, say so. If no upload is 30 days old, say there is no usual yet. If analytics is missing days, say the window is short. Find videos at 2x that usual. Name the title patterns and what the thumbnails have in common, from my own videos only. Give me a channel card I can paste back: niche, what wins, my best and worst with the numbers, title patterns, thumbnail patterns, formats to copy, formats to stop. Click-through rate isn't available: say so, don't guess. If a number isn't available, say so and carry on. Don't look at other channels yet. Next step: ask if I want channels like mine added.
```

## Kickoff, stage 2: channels like mine
*What you get: the same card, plus public videos from channels you confirm.* Skill: `youtube-kickoff`

```
Use the youtube-kickoff skill. Add channels like mine to the YouTube channel card you already made. Suggest some from my search terms, then use the ones I confirm. Otto can't read another channel's videos. Ask me to paste each channel's recent titles and view counts, or a screenshot. Score those against that channel's own median. Add the patterns, and say only public views were used. Never copy a title. If I don't paste anything, say so and leave the card as it is. End with one next step.
```

## 2. 10 titles for my next video
*What you get: 10 titles modelled on your own winners, and a top 3.* Skill: `youtube-titles`

```
Use the youtube-titles skill. If more than one YouTube channel is connected, ask which one before any numbers. My next video is about [topic]. Write 10 titles from the patterns on my channel card and my own best titles (check them through Otto). For each: the pattern, which of my videos it's modelled on, and the character count. Flag anything over 60 characters. Rank the top 3 and say what the thumbnail should show so it doesn't repeat the title. Don't copy a title. If my channel isn't connected, say so and mark the titles "pattern only". End with one next step: pick one and say "make a thumbnail".
```

## 3. A thumbnail from my own photos
*What you get: 3 thumbnail layouts from your photos, not a generated face.* Skill: `youtube-thumbnail`

```
Use the youtube-thumbnail skill. Build 3 thumbnail options for the title "[title]". Use my own photos [attach them]. Never generate a face or an image. Follow the thumbnail patterns in my channel card. Each one is 1280 by 720, at most 4 words, with nothing important in the bottom-right timestamp corner. Check they can be read at phone size. If you can make files, build them in code. If you can't, give me the layout in words I can build myself. If I attached no photo, say so and offer words and shapes only. End with one next step.
```

## 4. Description, chapters and tags
*What you get: the description, chapters, tags, hashtags and a pinned comment.* Skill: `youtube-metadata`

```
Use the youtube-metadata skill. If more than one YouTube channel is connected, ask which one before any numbers. Write the upload details for "[title]". Script or transcript: [paste]. Description: the first two lines carry the promise and one keyword from the searches that already find my channel (check them in Otto). Then chapters from the timestamps, 10 to 15 tags, 3 hashtags and a pinned comment. No keyword stuffing. If search terms aren't available, say so and use the title's own phrase. Don't change the video on YouTube. End with one next step.
```

## 5. One long video into 3 Shorts
*What you get: three Shorts cut from one long video.* Skill: `repurpose`

```
Use the repurpose skill. If more than one YouTube channel is connected, ask which one before any numbers. Take my latest long video [or paste the transcript] and find the 3 best moments for Shorts. If the latest video is already a Short, say so and use the latest long one. For each: start and end, a new hook for the first 2 seconds, on-screen text, and a title. Check through Otto what my best Shorts have in common and follow that. If I have no Shorts yet, say so and use a 30-second cut. End with one next step.
```

## 6. Script my next video
*What you get: a script sized to how long people keep watching.* Skill: `youtube-script`

```
Use the youtube-script skill. If more than one YouTube channel is connected, ask which one before any numbers. Write a script about [topic], sized to my channel's average view duration (check it in Otto and say the number). Hook in the first 15 seconds, then the promise, a change of pace every 60 to 90 seconds, and the payoff before any call to action. Write it in my voice. Mark the visuals. If almost every upload is a Short, say so and ask whether the next one is a Short or a long video before you pick the length. If watch time isn't available, say so and ask me for a length. End with one next step.
```

## 7. My Monday channel check
*What you get: one screen on this week against your own usual week.* Skill: `weekly-social-review`

```
Use the weekly-social-review skill. If more than one YouTube channel is connected, ask which one before any numbers. Using Otto, give me a Monday check: views and watch time against my usual week, which is the median of the four weeks before, each pulled separately. Compare views, not reach. My best and worst video of the week against my usual video. Any traffic source that moved. Three things to do this week. One screen. If the latest week is missing days, say it is short and don't treat it as a full week. If the four earlier weeks are empty, say there is no usual week. If the biggest of those four is more than 5 times the smallest, give this week and the range instead of a median. If a number isn't available, say so and carry on. End with one next step.
```

**Next step to show at the end of the page:** Run this every Monday from your own assistant. In Claude, open Scheduled in the left sidebar, choose Create with Claude, and have it set a task that uses this check with Otto connected. The prompts themselves only read. Posting or scheduling through Otto, if you ask for it later, is Otto Pro.
