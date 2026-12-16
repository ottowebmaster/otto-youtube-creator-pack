# Setup: from an empty folder to a committed look

Setup happens once per workspace. It ends when `theme/theme.json`, `STYLE.md` and `studio.json` exist and the user has seen and chosen their look. Record progress in `studio.json` → `setup.step` after each step (`1` installed, `2` interviewed, `3` candidates written, `4` previews shown, then `"done"` after step 5) so an interrupted setup resumes where it stopped.

## Step 1. Install the studio

1. Confirm the workspace is the folder the user wants (it should be empty or already theirs). Do not copy over existing files without asking.
2. Copy everything inside this skill's `template/` folder into the workspace root.
3. Before `npm install`, say once that Remotion is free for individuals and for companies of up to 3 people, and that a larger company needs Remotion's company license. Then run `npm install` and `npm run doctor`. (npm may warn that a package's install scripts are not allowed; renders work regardless.) Fix what it reports: it needs Node 18 or newer, `ffmpeg`, and `python3`. If something cannot be installed by you, give the user the exact command and wait.
4. Render the example to prove the machine works: `npm run render -- E000 out/work/000-example.mp4 --concurrency=1`. Look at three frames from it. If it fails, fix that before interviewing anyone.

## Step 2. Interview

Ask in two short rounds, in plain language. Offer choices where you can; accept "you decide" and then decide. If the user already told you something, do not ask it again.

Before asking, read `brand/video-style.md`, `brand/settings.md`, and `brand/instagram-account.md` or `brand/youtube-channel.md` if they exist. A video-style file already answers the interview: do not ask those questions again. An account file's "What wins", "Formats to stop" and "My rules" guide the look. A script the user pasted, or one handed over with "make this an animated short", is the script source: do not offer to write a new one unless they ask.

**Round 1: what the videos are**

1. What are your videos about? (topic, niche, or a few example video ideas)
2. Who watches them, and what should a viewer get: learn something, laugh, be persuaded, buy something?
3. What kind of telling fits?
   - *Tiny story:* a true fact told as a story with a character and a doubter
   - *Explainer:* how or why something works, step by step
   - *List or ranking:* three to seven items with a through-line
   - *Tip or how-to:* one problem, one fix, shown
   - *Brand or product story*
4. Where do they go and how long? (Shorts / Reels / TikTok vertical, about 30 to 60 seconds, is the default)
5. Language of the narration and captions.

**Round 2: how they should feel**

6. Three words for the mood (for example: playful, calm, premium, punchy, cosy, deadpan).
7. Anything about the look you already know: brand colours, a font, a logo, things you dislike? If they have brand files, read them.
8. Who are the characters? Everyday people, a recurring host or mascot, professionals in a field, animals or objects with faces?
9. Voice: do you have a text-to-speech service connected, will you record it yourself, or should drafts use the computer's built-in voice for now? (Tell them a paid voice service costs credits per video and that you will quote it each time.)
10. Sound effects: a sound library connected, their own folder of sounds, or the built-in kit (free, synthesised, plain)?

Write the answers to `studio.json`:

```json
{
  "name": "…",
  "about": "…",
  "audience": "…",
  "goal": "…",
  "storyFormat": "tiny-story | explainer | list | tip | brand-story",
  "format": {"width": 1080, "height": 1920, "fps": 30, "seconds": [30, 60]},
  "language": "en",
  "mood": ["…", "…", "…"],
  "brand": {"colours": [], "font": null, "avoid": []},
  "characters": "…",
  "voice": {"source": "service | recorded | system", "detail": "…"},
  "sound": {"source": "library | folder | kit", "detail": "…"},
  "factual": true,
  "setup": {"step": 2}
}
```

`factual` is true whenever the videos state things as true. It switches on the fact-check step of the pipeline.

Write the same answers to `brand/video-style.md`, using the headings in this skill's `video-style.template.md`. Create `brand/` if it is not there. Leave `## My rules` empty unless the user stated a rule. This file is what later skills read. `studio.json` stays the studio's own copy.

## Step 3. Write three candidates for one picture

Read `references/theme.md` first. Write `theme/candidates/A.json`, `B.json` and `C.json`.

The `preview` block is the same in all three, copied byte for byte: one set, the same props, the same cast and outfits, the same caption line. Style is the only thing that changes. A cooking channel sees a kitchen and a cook, not a generic office, and all three styles see that same kitchen.

The themes are three different answers, not three shades of one answer:

- **A, the expected one:** what this topic and mood most naturally look like, done well.
- **B, the bolder one:** pushes one of the mood words hard (more graphic, more colour, bigger type).
- **C, the unexpected one:** a direction the user would not have asked for but that fits the audience (for example a paper cut-out look for a finance channel).

Each theme still carries a character style, a world (scene, materials, light, palette) and a subtitle treatment, because those are picked separately later. They must differ at a glance in the character (head, outline, limbs), in the world (geometry, material, light, palette) and in the subtitles (font, box, highlight). If the user gave brand colours or a font, all three respect them and differ elsewhere.

Start from the presets in `theme/presets/` only as raw material (a candidate can `extends` one and override it). The same six looks are described in this skill's `styles/` folder. Do not hand the user an unedited preset. `theme/examples/` holds three finished candidates for a kitchen-science channel, on one shared picture: read them for the format, do not reuse them.

Rules for every candidate:

- Captions readable at phone size on the scene behind them: strong contrast, 1 to 3 words, nothing thinner than a medium weight.
- Characters readable as silhouettes: leads differ by hat, hair or shape, not only by colour.
- The lower third of a vertical frame stays calm (app buttons and captions live there).
- Nothing that imitates a known channel, studio, brand mascot or artist's characters.

## Step 4. Show the same picture in three passes

```bash
npm run previews
```

This renders, for each candidate, a character sheet, the world, a subtitle sample and one finished frame, and builds four boards in `out/previews/` with A, B and C side by side. Because the preview block is shared, each board is one shot in three styles, not three different shots.

Before the user sees anything, look at every board yourself. Fix and re-render if a candidate has a broken character (a detached feature, a hat off the head), unreadable captions, a scene where the characters do not stand on the ground, or two candidates that look alike. Also fix it if the three frames are not the same shot.

Show one pass at a time. Send the image, do not describe it instead. Do not show the subtitle board in the first pass.

**Pass 1, the frame.** Send `board-frame.png`. These are three art styles of the exact same frame. One line per letter on the idea. Recommend one for their audience. The scene board (`board-scene.png`) is the same styles on a second framing of that shot: send it in this pass if they want to see the style hold on more than one picture. Ask which frame style they lean toward. Do not ask them to lock it yet.

**Pass 2, characters and the world.** Send `board-character.png` and `board-scene.png` (skip the scene board if you already sent it). Character A, B and C are the body and the face. Scene A, B and C are the world: shapes, materials, light and colours. They pick a letter for the character and a letter for the world. The letters do not have to match.

**Pass 3, subtitles.** Only after the character and the world are chosen, send `board-captions.png`. Three subtitle treatments on that same picture: font, box and the key word. They pick a letter for subtitles alone.

On every pass, the choices are A, B, C, and **D**. Say D out loud every time: if none of these is right, you will throw them out and make three new ones, and if they already know what they want, they can say it and you will change that part. D is not a fourth style on the board.

- **Nothing fits.** Replace the candidates they rejected with three new themes. Keep the same `preview` block, so it is still one shot. Re-render and show that board again.
- **They name it.** "Rounder heads", "B but warmer", "a caption I can read on a phone": edit that part, re-render (`npm run previews -- B` re-renders only B and rebuilds the boards), and show the board they were choosing from.

Then repeat the combination in one line, for example "characters A, world C, subtitles A", and ask them to confirm. Offer D again there. Offer `npm run previews -- --motion` (a three-second moving sample of each) if they want movement before confirming. Say you cannot judge the motion yourself. Another round is normal. Never commit a look the user has not confirmed.

## Step 5. Commit the mix. That is their studio

```bash
npm run commit-theme -- --character A --scene C --captions A
```

Use the letters they confirmed. Add `--palette B` only when they asked for another candidate's colours; otherwise the world's colours stay with the scene pick. The character keeps the line, limb and skin colours it had on its own board.

The command prints where each part came from: read it, and look at `theme/reference/frame.png` (written for you) before telling them it is locked. That file is the same shot with their combination, not a new scene.

This is their version of the studio. The shared skill does not change. Their look lives in `theme/theme.json`, `STYLE.md` and `brand/video-style.md`, and every later episode renders in it. To change one part later, re-show that board and commit again. Do not start the interview over.

This writes `theme/theme.json`, saves the chosen preview stills in `theme/reference/`, and writes `STYLE.md`, the plain-language description of the look that every later session reads first.

Then:

1. Add what the engine cannot know to `STYLE.md` under a heading "Decided with the user": the mood words, who the characters are, things to avoid, and the date.
2. Create or update `CLAUDE.md` in the workspace root with: what this studio makes (two lines from `studio.json`), "Read `STYLE.md` before anything visual", "The look is locked: change it only when the user asks, through the setup preview steps", the voice and sound sources, and the commands (`npm run studio`, `npm run render -- <CompositionId> out/<file>.mp4 --concurrency=1`).
3. If the workspace is a git repository, offer to commit the setup. Commit only on a yes.
4. Re-render the example in the committed look (`npm run render -- E000 out/work/000-example.mp4 --concurrency=1`) and send it: it is the first moving proof of their style.
5. Update the Art style section of `brand/video-style.md` with the committed look, and set `setup.step` to `"done"`.

## Step 6. Offer the first video

Propose three first-video ideas that fit `studio.json` (title plus one line each), recommend one, and on a yes continue with `references/pipeline.md`. If the videos are factual, say that you will check the facts before writing.
