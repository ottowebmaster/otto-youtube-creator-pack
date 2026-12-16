# Sound design

You cannot hear. Sound is therefore designed by rule and checked by count, and the user is always told that nobody has listened to the mix. The tools are in `references/audio-tools.md`; this file is what to ask of them.

## The mix

- **The narrator is always the loudest thing.** One voice, the same in every video.
- **No music bed** by default. Add one only if the user asks, quiet enough that the voice sits well above it, and only from a source they are licensed to use.
- **Three layers:**
  1. *Ambience:* one quiet bed per set (room tone, street, outdoors), volume 0.06 to 0.12, crossfaded when the set changes.
  2. *Spot effects:* only on an action the viewer can see, on the frame it happens. Volume 0.25 to 0.5.
  3. *Transition sounds:* only on transitions that move. A plain cut has none.
- **One big hit** per video, on the turn, up to 0.9. Nothing else above 0.5.
- **Space:** about one shot in six carries ambience only (at least five in a 30-shot video, at least one in a short one). The shot before the turn is nearly silent.
- A final sound finishes before the video ends.

## Variety limits

These exist because the same few effects repeated is the first thing a listener notices.

- No single file more than 3 times in a video.
- A repeated action (hammering, footsteps, items being dealt) uses at least three different takes at varied volume, or sounds only its first and last beat.
- At most 6 whooshes (fewer in a short video: about one per five shots), from at least 3 different files once there are three, each matched to what moves.
- Spot effects at least 0.4 seconds apart, never more than 2 at once over the ambience.

`build-sfx.py` scales these to the number of shots, checks all of them and fails the build when one is broken. Fix the plan, do not raise the limit, unless the user has asked for a denser mix (then set it in `studio.json` → `sound.limits`).

## Loudness

The finished mix targets about -16 LUFS integrated unless `studio.json` → `sound.targetLufs` says otherwise. The voice is normalised to that target when it is prepared; effects sit under it. Never push the voiceover volume above 1.0 to reach the target: re-prepare the voice. Measure the rendered file, not only the estimate. If the builder flags masking, lower or move the cues it names.

## Sources, in the order to try

1. **The user's sound library connector**, if `studio.json` names one. Search by what the action is ("wooden crate set down on metal floor"), not by mood. Never put the user's name, project name or file paths in a search. If a download asks for payment, credits or a licence purchase, stop and ask with the cost.
2. **The user's own folder** of sounds (`episodes/NNN-slug/audio/sfx/` or `public/sfx/`).
3. **The built-in kit** (`python3 scripts/sfx-kit.py`): about ninety synthesised sounds: whooshes, pops, ticks, thuds, chimes, water and everyday actions (pour, drip, knock, footsteps, sizzle), and three ambience beds. Free and licence-free, plain-sounding. Good enough for drafts and for simple videos; tell the user when a video uses it.

Record where every file came from in `sound.md`, so a platform claim can be answered.

## Planning cues (`sfx-plan.json`)

1. Go through the shot list and mark the actions that would make a sound if this were real: a door, a set-down, a hook, a hit, a pour. Skip anything the picture does not show.
2. Find the frame. Read it from the shot's code (the keyframe where contact happens) or from the rendered shot. A cue placed from the words alone is usually early.
3. Give each moving transition its own sound, matched to its direction and length.
4. Choose the one big hit: the turn.
5. Choose the silent stretch: the shot before it.
6. If shots are re-animated later, re-read their frames and move the cues. A sound that fires where the action used to be is worse than none.

## What to tell the user

Every hand-over says: the mix was built by rule and measured (integrated loudness, peak), nobody has listened to it, and which two or three sounds are most likely to be wrong (a chime that may be too deep, an effect cut by waveform only). Whether it feels right is theirs to judge.
