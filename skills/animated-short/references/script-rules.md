# Script and shot list

The numbers below are for a vertical short of 30 to 60 seconds. For other lengths keep the ratios: about 3.7 spoken words a second for a brisk narrator, one shot per clause.

## Size

| Length | Words | Shots |
|---|---|---|
| 30 s | 105 to 120 | 15 to 20 |
| 45 s | 160 to 180 | 22 to 28 |
| 60 s | 220 to 240 | 30 to 38 |

One shot is one clause of narration, 1.2 to 2.5 seconds. Count the words with a command before showing a script: `python3 scripts/check-script.py episodes/NNN-slug` (add `--seconds 15` for a video shorter than the studio's usual length) checks the word count, that the shot lines equal the narration, and the transition rules.

## Rules for every format

- **Hook first.** The first sentence is a statement, not a question, and names something the viewer can see doing something odd, with one specific number where there is one. It never starts with How, What, Why, Did you, Imagine or Ever. The first two seconds must make sense with the sound off.
- **Every sentence names something visible:** a person, an object, a place, a number on a prop. If a sentence cannot be drawn, rewrite it.
- **Present tense** after the hook.
- **Short sentences**, 10 to 20 words, with a 3 to 6 word punch line now and then.
- **Specific odd numbers** beat round ones, and the viewer must know what each one counts.
- **No intro, no channel name, no moral, no question to the viewer.** A call to action only if `studio.json` → `goal` needs one, and then one short line at the end.
- **Truth line.** Above the narration, write what is true, what is invented, and what must not be claimed (from `facts.md`).
- **The last image is the payoff.** Write the final shot first if it helps.
- Connectors (So, But, Then, Meanwhile) only where the link is real.

## Formats

**Tiny story** (a true fact told as a story)

| Beat | Share | What happens |
|---|---|---|
| Hook | 1 sentence | The strange action |
| Setup | 2 | Who is against whom, where, what is at stake |
| Doubt | 2 to 3 | A doubter laughs. One mocking quote of 14 words or fewer. The hero does not explain. |
| Escalate | 4 to 6 | Two or three steps. The doubter seems right. One small visible clue. |
| Turn | 1 to 2 | The test arrives |
| Reveal | 2 to 3 | The narrator gives the real mechanism in plain words, with one everyday comparison |
| Button | 1 | The doubter gets exactly what they laughed at. 25 words or fewer. |

Doubters and dialogue may be invented; the fact and the mechanism may not. Jokes belong to the doubters, quoted with no "he said".

**Explainer:** hook (the surprising result), the question in one line, three steps each shown on one object or diagram, the one comparison that makes it click, the result again as the final image.

**List or ranking:** hook (the strangest item, shown), a one-line rule for what is on the list, items in rising order of surprise with one image each, the last item is the payoff. Three to seven items; never number them on screen unless the number matters.

**Tip or how-to:** hook (the problem happening to a person), why the usual way fails, the fix shown step by step on the real object, the result, one line on when not to use it.

**Brand or product story:** hook (a person with a real problem), what they tried, the product doing one thing on screen, the changed situation as the final image, one line of where to get it. No claims the brand cannot support.

## Shot list (`shots.json`)

One entry per shot:

```json
{
  "id": 7,
  "set": "KITCHEN",
  "line": "She drops one pinch of salt into the pot.",
  "camera": "low push in on the pot",
  "action": "The cook's hand opens over the pot and salt grains fall into the water",
  "transition": "cut",
  "sound": "soft sprinkle as the grains land"
}
```

- `line`: the exact words spoken during the shot. All lines joined equal the narration.
- `action`: what the picture shows, as one visible verb on a visible thing. This is checked against the render.
- `camera`: every shot moves: a slow push, drift or tilt.
- Three to five sets, reused. A new set for one shot is rarely worth it.
- At the top level of `shots.json`, beside `shots`, list `cast` (who wears what), `sets`, `paletteRoles` (which lead owns which colour) and `screenText` (every piece of on-screen text that is allowed: numbers on props, signs). Nothing else may be written on screen. The exact shapes are in `references/engine.md`.

## Transitions

Each shot's `transition` says how we arrive at it. Pick it from the link between the two lines, never at random.

| Transition | Use it when | Length |
|---|---|---|
| `cut` | Same place and moment: a new angle, a reaction, a punch line. The default. | 0 |
| `smash` | The turn, or a joke that contradicts the line before. Two frames of shake or flash. | 0 to 2 frames |
| `match` | An object carries over at the same position and size | 0 to 4 |
| `whip` | Another place at the same moment, or following a look or a pointing arm | 5 to 7 |
| `push` | The story moves on to a new place or next step; the new shot slides the old one out | 6 to 8 |
| `wipe` | Something in the scene crosses the lens and uncovers the next shot | 6 to 10 |
| `zoom` | Going inside something: a lens, a plan, a diagram | 6 to 8 |
| `iris` | Entering or leaving a view through a hole | 6 to 8 |
| `dissolve` | Time passes. Nothing else. | 8 to 12 |

Rules, checked with a script:

- At least half are plain cuts.
- Never the same moving transition twice in a row; none more than 5 times.
- The first shot has none. The final image arrives on a `cut` or a `wipe`, or on a `dissolve` when it shows the result some time later.
- A transition sits in the gap between two lines and never covers a word.
- A `match` needs the two shots to agree on where the object is: give both animators the pixel position.

## Before the script leaves your hands

1. to 3. `python3 scripts/check-script.py episodes/NNN-slug` passes: word count in range, joined shot lines equal the narration, transition rules hold.
4. Every `action` can be drawn with the cast and sets listed.
5. Every claim is in `facts.md` as confirmed; nothing from must-not-claim.
6. Read the first sentence and the last `action` alone: do they make a video?
