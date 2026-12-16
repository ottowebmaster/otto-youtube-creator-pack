# Pipeline: one video, start to finish

Each video lives in `episodes/NNN-slug/` (data) and `src/episodes/NNN/` (code). Look at what already exists and resume from the first missing step. The finished file is `out/NNN-title-in-words.mp4`, one file per video; drafts and per-shot renders go in `out/work/` and are deleted when the video is final.

| # | Step | Output | Stop and ask the user? |
|---|---|---|---|
| 1 | Pick the topic | folder created, one-line premise | Yes: they approve the topic |
| 2 | Fact check (if `factual`) | `facts.md` | Only if the core claim fails |
| 3 | Script | `script.md` | Yes for the first few videos; later only if they want |
| 4 | Shot list | `shots.json` | No |
| 5 | Voiceover | `audio/vo.mp3` | Yes if it costs anything |
| 6 | Timing | `audio/words.json`, timings in `shots.json` | No |
| 7 | Cast and sets | outfits, `src/sets/*`, stills | No |
| 8 | Animate and review in batches | `src/episodes/NNN/ShotNN.tsx` | No |
| 9 | Sound, full render, final review | `sfx.json`, `sound.md`, `out/NNN-….mp4` | No |
| 10 | Package and hand over | `package.md`, the file | Yes: they watch it |

## 1. Topic

Keep a running list in `docs/content-plan.md`: idea, story format, one-line premise, status. Offer three ideas with a recommendation. A good topic has something to **show**: a person doing a thing to an object in a place. If you cannot name the first image and the last image, pick another topic.

## 2. Fact check

For factual videos, before a word of script: list every claim the video will make, confirm each with two independent sources, and write `facts.md` with three sections: confirmed (with the safe wording), must not claim (popular but unconfirmed versions, invented statistics), and what may be invented (characters, dialogue). If the core claim fails, stop and tell the user. A claim that is not confirmed is not animated, and the same list is used again to check the title and description.

## 3 and 4. Script and shot list

Follow `references/script-rules.md`. Count the words with a command. The shot lines joined together must equal the narration exactly; check it with a script, not by eye.

## 5. Voiceover

Use the source in `studio.json`. For a paid service: quote the cost, wait for a yes, generate once. Use the same voice for every video. Save the raw file as `audio/vo-raw.*`. If there is no voice yet, draft timings with `python3 scripts/align-words.py episodes/NNN-slug --no-audio` and swap the real voice in later; the shots re-time themselves from the data.

## 6. Timing

```bash
python3 scripts/align-words.py episodes/NNN-slug --prepare
```

It also copies the prepared voice to `public/eNNN/vo.mp3`, where the episode picks it up once the shot data is regenerated; a video rendered before that is silent apart from effects. `npm run doctor` says which speech-to-text backend is installed.

Read its report: every substituted, missing or extra word is a possible misread line. Fix by regenerating that line, not by editing the transcript. Check the shortest shots (under 0.8 s is too short to read) and regenerate `src/episodes/NNN/data.ts` with the shot-data script (`references/engine.md`).

## 7. Cast and sets

Design the cast from the committed character style: each lead owns one colour nobody else wears, leads differ in silhouette, extras are muted. Build or reuse three to five sets. Render a cast sheet (`npm run cast -- episodes/NNN-slug`) and one still per set and look at them before any shot is animated: it is far cheaper to fix a set now than in thirty shots.

## 8. Animate and review

Work in batches of six to eight shots. For each batch: build, render the batch as video into `out/work/`, make motion sheets, run the two check scripts, and review against `references/review.md`. Read `references/world-rules.md` before the first shot. Fix and re-review until the batch is clean, then move on. Do not accept a shot from a single still.

Frame two people so they are 35 to 50% of the frame height (`references/engine.md`, "Framing and hands"); the starter sets' default camera is a wide establishing view, too far for acting.

With subagents, up to four animators can work on different shot ranges at once if each owns different files and exactly one of them owns shared files (sets, the character rig). Renders still run one at a time.

## 9. Sound, render, final review

Plan the sound yourself (`references/sound-design.md`) as `sfx-plan.json`, with each cue placed on the frame where the action really happens on screen; read the frame from the shot code or the rendered shot, never guess it from the words. Build it with `python3 scripts/build-sfx.py episodes/NNN-slug` and fix every limit it fails.

Check nothing else is rendering (`npm run busy`, run as its own command), then render once:

```bash
npm run render -- ENNN out/NNN-title-in-words.mp4 --concurrency=1
```

Then the final review in `references/review.md` section 4: file facts, both check scripts, a fresh-eyes sweep, fixes, re-render, and a second look at every fixed shot on the new file.

## 10. Package and hand over

Write `package.md`: five title options (recommend one), a two to three sentence description, hashtags and tags suited to the platform in `studio.json`. Every statement in it must trace to `facts.md`; nothing from the must-not-claim list. If characters or dialogue are invented, the description says so in one sentence.

Hand over the file with:

- the title and description ready to paste,
- what was checked and what each check showed,
- the known weak spots, by shot,
- the plain statement that you have not heard the sound or watched it at speed, and that they should watch it once with sound before posting.

You do not upload or schedule anything unless the user asks you to.

## After a few videos

When the user corrects something twice (pace, a kind of joke, how characters stand), write it into `STYLE.md` or `docs/playbook.md` in the workspace so the next video starts from it. The rules in this skill are the starting point; the workspace's own notes win where they are more specific.
