# The theme

One JSON file, `theme/theme.json`, sets the whole look of every video the template makes: the characters' bodies and faces, the colours, the 3D sets' shapes, materials and light, and the captions. Shot code never hard-codes a colour or a font. It asks the theme for them, so changing `theme.json` re-skins every shot, including ones already written.

This page covers four things:
- every field, its allowed values and what it changes;
- the presets;
- the candidate format used to show a user several looks side by side;
- the three commands that pick, preview and lock a look.

The validator lives in `src/theme/schema.ts`. It is dependency-free, and the node scripts use it as well as the video code. Whatever this page says, the `RULES` table in that file has the final word.

## How a theme file is read

- A theme file may be **partial**. Any field you leave out takes its value from the defaults (`DEFAULT_THEME` in `schema.ts`).
- `"extends": "<preset>"` starts from a preset in `theme/presets/`, and your fields override it key by key. Chains are allowed: a candidate can extend a preset that extends another. A loop is reported as an error.
- `resolveTheme()` merges the layers and checks every leaf. If something is wrong it throws one error listing every bad field, each with the allowed range or values:
  - a misspelt field name is reported as `unknown field`;
  - an odd width or height is reported, because video encoders need even numbers.
- The video reads the resolved theme through two calls:
  - `useTheme()` inside React components;
  - `currentTheme()` anywhere else, including inside the Three.js canvas, where React context does not reach.
- `npm run commit-theme` writes the resolved theme back in full. A committed `theme.json` is therefore complete and needs no `extends`.

### Colours

- Colour fields take `"#rrggbb"`, or `"#rrggbbaa"` with alpha.
- A few fields also accept a keyword such as `"outline"`, `"skin"` or `"clothes"`. Each field below says which.
- Outfit colours in shot code and in candidates may also be **palette names**, for example `"hero1"`, `"rival2"`, `"extras"` or `"paper"`. They follow the palette, so a re-theme recolours the cast too.

### Units

- Character sizes are in **su** (stick units). A standing character is 300 su from the soles to the top of the bare head. Line widths and limb thicknesses are given in su.
- Caption sizes are pixels at 1080 px wide and scale with the frame width.

## Fields

### Top level

| Field | Type | Meaning |
|---|---|---|
| `name` | string | Short name of the look. Shown in STYLE.md and on the preview boards. |
| `description` | string | One sentence on the idea of the look. |
| `format.width`, `format.height` | 320..3840, even | Frame size. 1080 x 1920 is vertical (Shorts, Reels, TikTok); 1920 x 1080 is wide. |
| `format.fps` | 12..60 | Frame rate. 30 is the norm. |

### `palette`: every colour of the world

| Field | Used for |
|---|---|
| `outline` | Character lines, prop lines and caption strokes, wherever a field says `"outline"`. |
| `skyTop`, `skyBottom` | Backdrop gradient, top and horizon. A flat background uses `skyTop`. |
| `ground` | Every floor: the room's floorboards, the stage, grass, pavement. |
| `wall`, `wallAlt` | Main walls; second walls, house fronts and cupboards. |
| `wood` | Furniture: desks, shelves, frames, fences (tables mix it with `paper`). Never a floor. |
| `trim` | Window and door casings, skirting, lamp shades. |
| `foliage` | Plants, trees, bushes. |
| `metal` | Lamp posts, stove tops, handles. |

Floors, tables, desks and counters are kept apart from the characters' outline colour: where one would come within a small distance of it (a white table with white-outlined people, say), the engine shades it a few steps darker (or lighter, for a dark outline) until it clears, so people never melt into the furniture they stand behind. Walls are not shifted: pick a wall colour that differs from the outline. `commit-theme` warns when the outline is close to `ground`, `wall`, `wallAlt` or `wood`.
| `hero1`, `hero2` | Accents for the leads. Each lead owns one top colour. |
| `rival1`, `rival2` | Accents for the other side of the story. |
| `extras` | One muted tint that every background extra wears. |
| `highlight` | Caption key word, sparkles, stars, gold. |
| `shadow` | Contact shadows and character shading. |
| `paper` | Light neutral: signs, paper, white things. |
| `dark` | What shows through open doors and windows when there is no room behind. |

### `grade` and `fog`

| Field | Range | Meaning |
|---|---|---|
| `grade.saturation` | 0..2 | Colour grade over the 3D layer. 1 leaves it unchanged. |
| `grade.contrast` | 0.5..1.6 | |
| `grade.brightness` | 0.5..1.5 | |
| `fog.color` | hex | Distance fog. Usually close to `skyBottom`. |
| `fog.density` | 0..1 | 0 is none, about 0.35 is soft depth, 1 is thick. |

### `character`: one body shared by every character

Every character shares this body. Who a character is comes from the outfit (see engine.md, Outfits).

| Field | Values | Meaning |
|---|---|---|
| `head.shape` | `softSquare`, `round`, `tallOval`, `bean`, `flatTop` | Head outline. |
| `head.ratio` | 0.28..0.55 | Head height as a share of the body height. Above 0.45 reads as chibi. |
| `head.width` | 0.75..1.3 | Width multiplier. |
| `ears.style` | `round`, `small`, `pointy`, `none` | |
| `eyes.style` | `tallOval`, `dot`, `bigRound`, `halfLid` | `bigRound` has white eyeballs with pupils. `halfLid` looks sleepy and cool. |
| `eyes.size` | 0.6..1.8 | |
| `eyes.spacing` | 0.7..1.4 | |
| `eyes.glint` | bool | A small white highlight in each eye. |
| `eyes.color` | hex or `"outline"` | |
| `brows.style` | `thick`, `thin`, `none` | With `none`, faces act through the eyelids and mouth only. |
| `blush.on` | bool | |
| `blush.style` | `oval`, `circle`, `lines` | |
| `blush.color`, `blush.opacity` | hex, 0..1 | |
| `nose.style` | `none`, `dot`, `button`, `line` | |
| `mouth.style` | `line`, `filled`, `small` | |
| `torso.shape` | `rounded`, `tapered`, `pear`, `barrel`, `box` | |
| `torso.width` | 0.75..1.35 | |
| `torso.length` | 0.38..0.65 | Torso length as a share of the body below the head. The legs get the rest. |
| `limbs.style` | `hose`, `tube`, `tapered` | `hose`: thin rubber-hose lines. `tube`: thick round tubes. `tapered`: thick at the shoulder, thin at the hand. |
| `limbs.thickness` | 5..28 su | |
| `limbs.color` | `"outline"`, `"skin"`, `"clothes"` or hex | `clothes`: sleeves take the top's colour and legs take the trouser colour. |
| `limbs.trousers` | hex | Default trouser colour when limbs are `clothes`. An outfit's `legs` overrides it. |
| `limbs.reach` | 0.8..1.3 | Arm length multiplier. |
| `hands.style` | `ball`, `mitten`, `small` | |
| `hands.size` | 0.6..1.5 | |
| `hands.color` | `"skin"` or hex | A hex gives everyone gloves, for example white cartoon gloves. |
| `shoes.style` | `oval`, `boot`, `pointy`, `round` | |
| `shoes.color` | hex | |
| `outline.width` | 0..12 su | 0 means no outlines: shapes meet edge to edge. |
| `outline.color` | hex or `"outline"` | |
| `shading.style` | `flat`, `strip`, `twoTone` | `strip`: a soft shadow down one side. `twoTone`: a shadow plus a highlight. |
| `shading.strength` | 0..1 | |
| `skin.light`, `skin.medium`, `skin.tan`, `skin.deep` | hex | The four skin tones an outfit can pick by name. |
| `skin.default` | one of the four | Used when an outfit names no skin. |

### `scene`: how the 3D sets are built and lit

| Field | Values | Meaning |
|---|---|---|
| `geometry.style` | `chunky`, `sharp`, `clay` | `chunky`: rounded boxes, low-poly. `sharp`: hard edges, faceted. `clay`: very rounded and smooth. |
| `geometry.bevel` | 0..3 | Corner rounding multiplier. |
| `geometry.segments` | 3..48 | Curve segments. Low values give a faceted look, high values a smooth one. |
| `material.style` | `matte`, `satin`, `toon` | `toon` gives flat banded shading. |
| `material.roughness` | 0..1 | Used by `matte` and `satin`. |
| `light.keyColor`, `light.keyIntensity` | hex, 0..6 | The sun or main lamp. |
| `light.keyAngle` | -180..180 | Degrees round the set: 0 lights from the camera side, -90 from screen left, 90 from screen right. |
| `light.keyElevation` | 10..85 | Degrees above the ground. Low values give long shadows. |
| `light.fillColor`, `light.fillIntensity` | hex, 0..4 | Opposite-side fill. |
| `light.ambient` | 0..4 | Sky and ground bounce strength. |
| `light.ambientSky`, `light.ambientGround` | hex | |
| `light.exposure` | 0.3..2.5 | |
| `shadows.softness` | 0..1 | 0 gives hard shadows, 1 very soft ones. |
| `shadows.opacity` | 0..1 | Character contact shadows. |
| `tiltShift` | bool | Blurs the top and bottom of the frame slightly, for a miniature feel. |
| `vignette` | 0..1 | Darkens the frame edges. |
| `background.style` | `gradient`, `flat`, `paper` | The sky behind everything. `paper` adds grain. |
| `background.texture` | 0..1 | Grain strength. |

### `captions`

| Field | Values | Meaning |
|---|---|---|
| `font` | any Google Fonts family | Exact family name as on fonts.google.com, for example `"Nunito"`, `"Bebas Neue"` or `"Alfa Slab One"`. It is fetched at render time: renders need internet, and offline they fall back to Arial. `npm run doctor` checks that the family exists. |
| `weight` | 100..900 | If the family lacks this weight, the nearest one it has is used. |
| `case` | `upper`, `sentence`, `lower` | |
| `size` | 40..200 | Pixels at 1080 wide. |
| `lineHeight`, `letterSpacing` | 0.8..1.6, -10..30 | |
| `fill` | hex | Letter colour. |
| `stroke.color`, `stroke.width` | hex, 0..40 | Outline round the letters. 0 means none. |
| `box.style` | `none`, `pill`, `box`, `bar` | Background behind the words. `bar` is a full-width band. |
| `box.color`, `box.opacity`, `box.padding`, `box.radius` | hex, 0..1, 0..80, 0..200 | |
| `highlight.style` | `color`, `underline`, `box` | How the key word is marked. |
| `highlight.color` | hex | Key word colour (`color`), the underline, or the box behind it. |
| `highlight.text` | hex | Letter colour inside a highlight box. |
| `position` | 0.15..0.9 | Caption centre as a fraction of frame height. 0.7 sits clear of the platforms' buttons. |
| `wordsPerCaption` | 1..3 | Words on screen at once. |
| `entrance` | `pop`, `slide`, `fade`, `none` | |
| `shadow.on`, `shadow.color`, `shadow.offsetY`, `shadow.blur` | bool, hex, 0..40, 0..60 | Drop shadow. Set blur to 0 for a hard print shadow. |
| `numbersHighlight` | bool | Every word containing a digit becomes a key word. |

## Presets

The six presets live in `theme/presets/`. Each is a complete theme, and each is deliberately far from the others.

| Preset | Name | Look |
|---|---|---|
| `clean` | Clean explainer | Small round heads on long bodies, no outlines, tapered limbs in clothes colours. Light rounded sets in cool greys with indigo and teal. Inter captions on a white card. |
| `clay` | Soft clay | Pastel plasticine: round heads, big pupil eyes, rosy cheeks, no outlines, chubby tube limbs. Puffy satin sets under warm light. Nunito captions on a cream pill. |
| `poster` | Bold poster | Square-topped heads with heavy black lines and dot eyes. Sharp faceted sets in red, ink blue and cream under hard light. Anton captions on a black bar, with the key word boxed. |
| `papercut` | Paper cut-out | Bean heads with ink-dot eyes and a cream cut edge round every figure. Faceted sets in terracotta, olive and mustard on a grainy paper backdrop. Kalam handwritten captions on a paper tag. |
| `neon` | Night neon | Tall oval heads with half-lid eyes, glowing white linework and thin tube limbs. Toon-shaded deep-violet sets in magenta and cyan light. Space Grotesk captions with a cyan glow. |
| `retro` | Retro print | Round heads with big pupil eyes, white gloves and thin dark rubber-hose limbs. Warm sepia sets on aged paper. Alfa Slab One captions with a hard drop shadow. |

To add a preset, drop a JSON file into `theme/presets/`. Its file name becomes the preset name, and the video code and scripts pick it up on the next run. `src/theme/index.tsx` imports the six built-in presets by name, so a new preset becomes available to `extends` in the video code only after you import it there as well.

## Candidates: showing the user looks side by side

To find a user's look, write three **candidates**, `theme/candidates/A.json`, `B.json` and `C.json`. Each is a theme plus one brief. The `preview` block is identical in all three, so every board is the same shot in three styles. Only `theme` changes: the character, the world and the subtitle treatment, which the user picks separately.

```json
{
  "theme": {
    "extends": "papercut",
    "name": "Recipe card paper",
    "description": "Cut-paper cooks on a cream recipe-card world.",
    "palette": {"hero1": "#2a9d8f", "hero2": "#e9c46a", "highlight": "#e76f51"}
  },
  "preview": {
    "set": "room",
    "props": ["counter", "stove", "fridge", "window", {"kind": "board", "label": "WHY IT BOILS"}, "shelf", "plant", "lamp"],
    "cast": [
      {"name": "Cook", "outfit": {"top": {"style": "smock", "color": "hero1"}, "hat": {"style": "beret", "color": "rival2"}, "hair": {"style": "long", "color": "#3b2620"}}, "holds": "whisk"},
      {"name": "Helper", "outfit": {"top": {"style": "stripes", "color": "hero2", "accent": "paper"}, "skin": "medium"}, "holds": "egg"}
    ],
    "captionLine": "Cold eggs crack in hot water",
    "highlightWord": "crack",
    "numberLine": "Rest them 10 minutes"
  }
}
```

### `preview` fields

| Field | Meaning |
|---|---|
| `set` | `room`, `street`, `outdoor` or `stage`. |
| `props` | 6 to 10 kit props. Each is a name, or `{kind, x?, z?, y?, rotY?, color?, label?, scale?}`. `label` writes text on a `board`, `poster`, `screen` or `sign`; a `\|` in the label breaks the line; `y` sets a wall piece's centre height. The kit list is in engine.md, Props. In the previews you do not need positions: the layout places them (below). |
| `cast` | 1 to 3 characters, `{name?, outfit, holds?}`. The first is the lead. `holds` is a hand prop name (engine.md, Hand props). |
| `captionLine` | A plausible caption from the user's first video. |
| `highlightWord` | The word to paint as the key word. |
| `numberLine` | A caption containing a number, to show number highlighting. |

### How the previews lay out the brief

The Preview-Scene and Preview-Frame stills place the brief's props themselves, so the dressed set reads:
- the camera tilts so the soles of the front characters sit just above the top of the caption block, worked out from `captions.position`, `size`, `lineHeight`, `box` and the chunk shown, so it holds for any caption placement (both Preview-Scene and Preview-Frame use this framing);
- it then backs off until the characters are 35 to 50% of the frame height with hats inside the frame; with a caption placed high (about 0.6 or above) they can come out smaller;
- wall pieces (`board`, `poster`, `screen`, `clock`, `window`, `door`) hang above head height, the largest in the middle, lowered if needed so their top stays inside the frame. They never overlap: each keeps at least 0.12 world units of wall to the next, and a smaller piece that has no room is left out (as is one that would not fit fully in frame) rather than hung half behind another;
- the two leads stand far enough apart for their heads (from the rig's head width) and close enough that the lead's gesturing arm and the second's held prop stay inside the frame;
- the first occluding mid prop (a counter, desk or table) goes in the middle, with the third character behind it;
- the other props, tallest first, go to the back corners and the sides, never straight behind a head; what does not fit is left out.

So list the props that matter most first, and keep labels short enough to read on a board. Preview-Frame shows the caption chunk that contains `highlightWord`, cut to `captions.wordsPerCaption` words, as the video will. The character sheet and the cast sheet (`npm run cast`) fit each cell to the widest held prop, so a watering can or a frying pan is never cut at the cell edge.

### Making candidates differ

Make the themes genuinely different, not three tints of one idea. Do not change the `preview` block between them.
- change the head shape, the eye style and the outline width (the character board);
- change `scene.geometry.style`, the materials and the background (the scene board, and the frame);
- change the caption font and `box.style` (the subtitle board, shown only after the character and the world are chosen).

Starting each candidate from a different preset is the quickest way to get there. The frame board is the first thing the user sees: three art styles of that one shot. The scene board is a second framing of the same shot. Subtitles are a later pass.

## Commands

| Command | What it does |
|---|---|
| `npm run doctor` | Checks the tools the template needs: Node 18 or newer, npm packages, ffmpeg and ffprobe, python3 with Pillow and numpy, a browser, theme validity, every candidate, every candidate's caption font, the speech-to-text backend (information only) and whether a render is already running. It prints a fix for anything missing and exits with code 1 if something must be fixed. |
| `npm run previews` | Validates every candidate, then renders 4 stills per candidate to `out/previews/`:<br>• `<id>-character.png`: the cast lined up, plus the lead in 4 expressions;<br>• `<id>-scene.png`: the set with the cast acting;<br>• `<id>-captions.png`: plain, key-word and number captions;<br>• `<id>-frame.png`: one finished frame.<br>It also builds 4 labelled comparison boards, `board-character.png`, `board-scene.png`, `board-captions.png` and `board-frame.png`, with the candidates side by side. About 5 s per candidate. |
| `npm run previews -- A C` | Re-renders only candidates A and C. The boards are still built from **every** candidate that has stills in `out/previews/`, so the comparison is never lost; a candidate with no stills yet is named in a warning. |
| `npm run previews -- --motion` | Also renders a 3-second clip per candidate, `<id>-motion.mp4`, showing the camera drift, a gesture and a caption pop. |
| `npm run commit-theme -- B` | Makes candidate B the project's look. |
| `npm run commit-theme -- --preset retro` | Makes a built-in preset the project's look. |
| `npm run commit-theme -- --character A --scene B --captions C [--palette B]` | Mixes candidates. `character` takes `theme.character`. `scene` takes `theme.scene` and `theme.format`. `captions` takes `theme.captions`. `palette` takes `theme.palette`, `grade` and `fog`, and defaults to the scene pick so sets keep their colours. A pick can be a candidate id or a preset name. See the colour rule below. |
| `npm run commit-theme -- A --captions C` | Candidate A, with C's captions. |
| `... --no-render` | Skips rendering `theme/reference/frame.png`. |
| `npm run busy` | Lists running renders; exits 0 when nothing is rendering. Run it before any render. |

**Mixing keeps the character as it was on its board.** Without `--palette`, the colours follow the scene pick, but the character part keeps its own line colours: where the character candidate's outline, eye or limb colour is the palette keyword `outline`, it is written into the committed `character` as that candidate's hex, so the outline, limbs, hands, shoes and eyes look exactly as on the board the user chose from. Skin tones and shoe and hand colours already live in `character` and come with it. Clothes use palette roles (`hero1`, `rival1`...), so outfits take the colours of the palette pick, which is what the user saw on the scene board. Give `--palette` explicitly to override this and take every colour from that pick (keywords are then left as keywords).

`commit-theme` prints where each part came from, for example:

```
Where each part came from:
  characters (theme.character: body, face, outline, limbs, hands, shoes, skin)
      <- candidate B ("Recipe card paper")
  sets (theme.scene: shapes, materials, light) and format
      <- candidate A ("Warm kitchen clay")
  captions (theme.captions)
      <- candidate A ("Warm kitchen clay")
  colours (theme.palette, grade, fog: walls, props, outfit roles hero1/rival1...)
      <- candidate A ("Warm kitchen clay") (follows the sets)
  character line, eye and limb colours
      <- candidate B ("Recipe card paper"): pinned to #fffaf0 so the characters match their board
```

Read it back to the user before moving on. If it prints a `WARNING: the characters' outline ... is close to the ...` line, the mix puts white-outlined people on a white wall (or similar): floors and furniture are shifted automatically, but a wall is not; pick another `--palette`, or change that colour.

`commit-theme` writes four things:
1. `theme/theme.json`, complete and resolved.
2. `theme/reference/character.png`, `scene.png` and `captions.png`, copied from the chosen candidates' previews. Run `npm run previews` first so they exist.
3. `theme/reference/frame.png`, a fresh render of the committed look all together, and `theme/reference/preview.json`, the brief it used.
4. `STYLE.md` at the project root: the look in plain words, with colours as hex and sizes in su (a character is 300 su tall) with their share of the body height. Read STYLE.md before animating anything, and keep it in step with the theme by running `commit-theme` again rather than by editing STYLE.md.

Any edit to `theme.json`, whether by hand or by commit, applies to every composition the next time it renders. Re-bundle if you render from a bundle.
