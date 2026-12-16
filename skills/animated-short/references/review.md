# Review

Never accept a shot from its code, from an agent's report, or from single stills. A still shows composition. It does not show flicker, things popping in, a set piece sweeping across the frame, or a character drawn in front of someone they should be behind. Those are what a viewer sees first, so shots are reviewed in motion, from frames cut out of the rendered file.

## 1. Composition (stills)

Three stills per shot (start, middle, end) in one strip:

- The action in the narration line is the clearest thing in the frame.
- Characters match the committed style and wear the right outfit.
- The subject sits between 20% and 65% of the frame height; nothing important under the caption.
- The caption is readable and its key word is highlighted.
- Start and end differ: the camera moved, the character moved.
- Numbers and words on props match the script's allowed-text list.
- The three frames tell the shot's story without sound.

## 2. Motion (every shot, no exceptions)

Render the batch as video into `out/work/`, then:

```bash
bash scripts/motion-sheets.sh out/work/eNNN/batch.mp4 out/work/eNNN/sheets 6 episodes/NNN-slug/shots.json
```

```bash
python3 scripts/check-flicker.py out/work/eNNN/batch.mp4
```

```bash
python3 scripts/check-tiled-frames.py out/work/eNNN/batch.mp4
```

Look at every sheet and the cuts sheet. For anything odd, pull every frame of that second and look again. Reject the shot if any of these is seen in any frame:

| | Fault | Looks like |
|---|---|---|
| A | Depth order wrong | Someone farther away drawn over someone nearer; a person behind a desk showing in front of it; a hand or prop over a face |
| B | Not grounded, wrong scale | Feet off the floor or sunk in it; sitting beside the chair; sliding without walking; mismatched sizes at one depth |
| C | Flicker | A sign or surface blinking against what is behind it; an object gone for a frame; strobing shadows |
| D | Rogue geometry | Ground, wall or roof cutting across the frame, floating, or sweeping over the picture as the camera moves; the camera inside an object; the edge of the world showing |
| E | Fake opening | A door or window that opens onto wall colour; a character through a solid wall |
| F | Spawning | Something appearing, vanishing or jumping with no entrance or exit; a leftover from the previous shot |
| G | Passing through, not held | Hand through a table; a held object not in the hand; an arm stretched past its length; a hand with no arm behind it |
| H | Cut off or covered | A character cut by the frame edge by mistake; the subject under the caption; a face behind a prop |
| I | Continuity | The same place or person changes between neighbouring shots for no reason |
| J | Corrupt frame | A tiled or smeared frame |
| K | Action not shown | The thing named in `action` is missing, off-frame or tiny; the verb never happens on screen; the wrong character does it |
| L | Too small | Characters under about 20% of the frame height with most of the frame empty |

Anything fast (a throw, a jump, a hand-over, a set-down) gets a strip of consecutive frames at 540 px wide or larger. A six-frame sample will hide a two-frame pop, and it will also hide an action that never happens: a carrier can squat, stand up, and the crate can be "already loaded" between two samples.

Composition faults no script catches (both test videos made with this engine had them while every script passed):

- People under 40% of the frame height in a two-shot, or a dead band of empty floor filling the bottom third.
- A caption lying across a face, a chest in close-up, or the hands doing the action.
- On-screen text cut by a frame edge or hidden behind a head or a window: move it or remove it.
- Outlines the same colour as the floor, wall or table behind them.
- A prop too small to name at a glance.
- A character at the table in one shot and across the room in the next on a plain cut, or whose held prop changes between shots.

## 3. Fix list

Send fixes as a numbered list: shot, frame range, fault letter, what is seen, what it should look like instead. Re-review fixed shots in motion, plus the shot before and after each.

## 4. The final video

1. `ffprobe`: codec, size, frame rate, length as expected, and an audio stream that actually contains the voice (a video can render with effects and no narration if the voiceover was never copied into `public/`).
2. Both check scripts on the final file. Look at every flicker event on consecutive full-size frames before dismissing it. "It is real motion" is a conclusion you reach by looking, not a reason to skip looking.
3. **Fresh-eyes sweep.** Someone who has not seen the episode (a new agent, or you in a separate deliberate pass) goes through the final file shot by shot against the table above and against each shot's `action`, and returns a list with shot, frame and what is seen. Ask for consecutive frames on every hand-over, pick-up and set-down.
4. Verify each finding in the frames yourself. Some will be wrong; the ones that are right are usually the ones you approved from too few frames.
5. Fix, re-time any sound whose action moved, re-render once, and confirm every fix **on the new file**.
6. Sweep again if the fixes were large. The video goes to the user when the list is empty or every remaining entry is named to them as a known weak spot.

## What the scripts and stills miss

- A clean flicker check is not proof: it can miss speckling between two coplanar faces and a strobing shadow. Look at full-size crops of floors, slab edges and shadows on consecutive frames.
- A single still can be right while the same frame in a full render is wrong. Confirm from the video file.
- The tiled-frame check flags plain flat frames. View them; if there is no grid, say so and move on.
- An agent's "fixed and seen" is a claim. Cut your own strip from the rendered file.
- A report can describe the intended animation instead of the rendered one. When a report says hands grip the crate and lift it, find the frame where the crate is in the air.

## What you cannot judge

You cannot watch at full speed or hear the sound. Say so at every hand-over, and ask the user to watch once with sound before posting.

## The six questions before hand-over

1. Do the first two seconds make sense with the sound off?
2. Can a first-time viewer say what the video is about by second eight?
3. Is every claim confirmed in `facts.md`?
4. Does every shot show what its caption says?
5. Is the last frame the payoff?
6. Does anything resemble a specific existing video, character or brand? If so, redo it.
