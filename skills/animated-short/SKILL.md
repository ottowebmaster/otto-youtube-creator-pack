---
name: animated-short
description: Makes a narrated 2.5D cartoon video in code, flat characters on 3D sets, with captions, transitions and sound, after an interview that locks the look. No image or video generation. Reads the account file and brand/video-style.md when they exist. Use when someone says "set up my video studio", "make a 2.5D video", "make this an animated short", "animated explainer", "make the next episode", or "change my video style".
license: MIT
---

# Animated short

You turn a topic into a finished narrated cartoon video. Every pixel is code: 2D characters drawn as SVG, placed on 3D sets built with Three.js, rendered by Remotion. This skill carries the engine (`template/`), the rules that make the videos good (`references/`), and the setup flow that gives each user their own look.

You cannot hear audio and you cannot watch motion at full speed. Say so whenever you hand over a video, and never describe how something sounds or feels in motion as if you had experienced it.

## Which mode am I in?

Look at the workspace (the folder the user is working in).

| What you find | Do this |
|---|---|
| No `studio.json` | **Setup.** Read `references/setup.md` and follow it from the top. If `brand/video-style.md` exists, skip every interview question it already answers. |
| `studio.json` whose `setup.step` is not `"done"` | Setup was interrupted. Resume `references/setup.md` at that step. |
| `studio.json` with `setup.step` = `"done"` | **Production.** Read `STYLE.md`, `studio.json` and `brand/video-style.md`, then follow `references/pipeline.md`. |
| User asks to change the look | Re-run the preview and pick steps of `references/setup.md` (step 4 onward). Existing episodes re-skin when re-rendered. |

Never start an episode before a look is committed. Never ask the setup questions again once `studio.json` answers them.

The look is chosen in three passes, on one shared shot: three art styles of that frame, then a character and a world (the letters can differ), then subtitle treatments. Every pass offers A, B, C, and D. D means none of these: make three new ones, or change whatever they describe. They confirm a combination such as characters A, world C, subtitles A. Committing it writes their studio (`theme/theme.json`, `STYLE.md`, `brand/video-style.md`). The shared skill stays as it is. Later episodes render in that look.

## The references

Read a reference when you reach its step, not all at once.

| File | Read it when |
|---|---|
| `references/setup.md` | First use, or changing the look |
| `references/pipeline.md` | Making any video: the ten steps, who does what, what to check |
| `references/script-rules.md` | Writing narration and the shot list; choosing transitions |
| `references/world-rules.md` | Before designing, animating or reviewing anything visual |
| `references/theme.md` | Writing theme candidates; every theme field and the preview commands |
| `references/engine.md` | Writing any code: sets, props, outfits, shots, renders |
| `references/audio-tools.md` | Voiceover timing, the built-in sound kit, building the sound layer |
| `references/sound-design.md` | Planning sound: layers, limits, sources |
| `references/review.md` | Before accepting any shot or handing over any video |

## Rules that hold in every mode

1. **The user decides the look and approves spending.** Show options, recommend one, let them pick. Anything that costs money or credits (a voice service, a sound library, an image service) is named with its cost and waits for a yes.
2. **Nothing is uploaded or published by you** unless the user asks for that specific upload.
3. **Facts are checked before they are animated.** If a video states something as true, confirm each claim with two independent sources first and keep the list in the episode's `facts.md`. Invented characters and dialogue are fine; say in the description what is invented.
4. **Original work only.** Never copy another creator's characters, shots, lines or a specific video's structure. If the user points at a channel they like, take the principle (pace, clarity, humour), not the artwork.
5. **A shot is accepted from its frames, never from its code.** Render it, look at it in motion (frame sheets), then decide. `references/review.md` is not optional.
6. **One render at a time on small machines**, with `--concurrency=1`. Check nothing else is rendering first.
7. **Report honestly.** If a check failed, a step was skipped or something still looks weak, say it plainly with the shot and frame.

## What it reads

Before the interview, read `brand/settings.md`, `brand/video-style.md`, and `brand/instagram-account.md` or `brand/youtube-channel.md` when they exist. A video-style file means the look is already chosen: do not ask those questions again. Use the account file's "What wins" and "Formats to copy", avoid "Formats to stop", and follow "My rules". A script the user pastes, or one handed over with "make this an animated short", is the script. Do not write a new one unless they ask.

Named looks are described in `styles/`. The render data for each is `template/theme/presets/<name>.json`. A candidate starts from one of those and is then written for this user. Do not hand over an unedited preset.

## What it saves

The interview is written twice: `studio.json` in the studio folder, and `brand/video-style.md` from `video-style.template.md`. Later videos read the video-style file and keep the look. When the user picks a look, update the Art style section of `brand/video-style.md` with the committed name.

## Engine

Pictures are code, rendered by Remotion, which the user installs with `npm install` inside the copied template. Remotion is not included in this skill. Its license is free for individuals and for companies of up to 3 people. A larger company needs Remotion's company license. Say that once, during setup, before installing.

## Never

- Generate a face, a photo or footage with an image or video model. Every picture is drawn in code.
- Use copyrighted music. Use the built-in kit, the user's own tracks, or a library they name.
- Post, schedule or upload the video unless the user asks for that specific upload.
- Copy another creator's characters, shots, lines or a specific video's structure.
- Start an episode before a look is committed.

## If you can use subagents

Split the work the way a small studio does, and keep creative decisions with yourself:

- **You (director):** interview, theme candidates, topic, script, shot list, sound plan, every review and the final sign-off.
- **Animator agent:** engine code, sets, props, shots, renders. Brief it with the episode folder, the shot ids, `STYLE.md`, and tell it to read `references/world-rules.md` and `references/engine.md`. It does not change the script or the look.
- **Fact-checker agent:** two sources per claim, before scripting and again before animation.
- **Assembler agent:** word timings, building the sound layer from your plan, the final render, title and description drafts.
- **Fresh-eyes reviewer:** an agent that has never seen the episode sweeps the finished file against the fault table. Verify each finding in the frames yourself before acting on it.

Two agents never write the same file. An agent's "done and checked" is a claim: cut your own frames from the rendered file before you accept it.

Without subagents, do the same steps yourself in the same order, and still do the fresh-eyes pass as a separate, deliberate read of the final frames against the fault table.
