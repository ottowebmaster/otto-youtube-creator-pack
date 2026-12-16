# The engine

The template makes narrated cartoon videos entirely in code: flat 2D characters standing in real 3D sets. It runs on Remotion 4 (React + TypeScript) and Three.js through `@remotion/three`. This page is for writing and changing shots. Read `STYLE.md` (the committed look) and `references/theme.md` (the theme fields) alongside it.

## The model in one paragraph

Each frame is a pure function of `useCurrentFrame()`. A frame is built in four layers:

1. **Set.** A 3D set (Three.js meshes, lights and fog) is rendered from a camera pose.
2. **Characters.** Characters are SVG "sticks". `placeStick()` projects each character's feet from a 3D point to the screen, so they stand in the world and shrink with distance.
3. **Depth.** `<Cast>` draws the characters far to near. It masks each one with the 3D pieces declared to stand in front of it (occluders).
4. **Overlays.** Captions, the lens (tilt-shift, vignette) and screen overlays go on top.

The look of all of it comes from `theme/theme.json`.

## Rules every shot keeps

- **Determinism.** Everything comes from the frame number. No `Math.random()` (use `rand(i, seed)`), no timers, no CSS animations, no state carried between frames. A frame renders the same every time.
- **Camera.** It never rests: every shot has a slow push, drift or tilt (`camMove` + `drift`).
- **Motion.** Squash and stretch on character moves. Anticipate before a big action, then overshoot and settle after it. Ease everything (`ease.*`, `track`). Linear motion is only for constant-speed travel.
- **Acting.** Characters act with eyebrows, eyelids, head tilt, body lean and hands. No arm crosses a face.
- **Framing.** Characters stand between 20% and 65% of the frame height. Keep feet and props out of the caption zone around `theme.captions.position`.
- **Entrances.** Every character and object is on screen at frame 0, or comes in from an edge, a door, a hole or a hand. Nothing pops into the middle of a room.
- **The world makes sense:**
  - a person behind a desk is hidden by the desk (occluders);
  - flat things on walls and floors never flicker (decals);
  - a door opens onto something (openings);
  - the camera never passes through a solid (clearance).

## Layout

```
theme/theme.json            the committed look (references/theme.md)
theme/presets/*.json        six complete looks
theme/candidates/*.json     looks being compared (npm run previews)
theme/reference/            stills of the committed look; STYLE.md describes it in words
src/theme/                  schema.ts (types, defaults, validator); index.tsx (useTheme, currentTheme, color, shade, mix, ThemeProvider, fonts)
src/engine/                 reusable pieces, all exported from src/engine/index.ts
src/sets/index.tsx          the starter sets: room, street, outdoor, stage
src/preview/Previews.tsx    the Preview-* compositions used by the theme scripts
src/episodes/NNN/           one file per shot, kit.tsx (cast and props), data.ts (generated), Episode.tsx
src/Root.tsx                registers the compositions (E000, Preview-*, Board-Label)
episodes/NNN-slug/          script.md, shots.json, sfx.json, audio/
public/                     voiceover and sound files (paths in code are relative to public/)
scripts/                    previews, commit-theme, doctor, gen-shot-data, the check scripts
out/                        renders; out/work/ for drafts, bundles, sheets
```

Main engine files:

| File | Holds |
|---|---|
| `motion.ts` | `ease`, `clamp`, `lerp`, `prog`, `track`, `track2`, `pop`, `wobble`, `rand`, `noise1`, `sway`. |
| `camera.ts` | `CamPose`, `camMove`, `drift`, `shake`, `orbitPose`, `makeCamera`, `project`, `pixelsPerUnit`. |
| `Stick.tsx` | `StickFigure`, `StickShadow`, `Outfit`, `StickPose`, `placeStick`. |
| `rig.ts` | `rigFor()`: the body measurements for the current theme. |
| `props2d.tsx` | Hand props (`PROP`, `PropType`) and `Layer2D`. |
| `props3d.tsx` | The 3D prop kit (`KIT`, `Prop3D`, `WallProp`, `propWorld`, `propTop`, `propOccluder`, `CHAR_H`). |
| `Stage3D.tsx` | `Stage3D` (canvas, lights, fog, sky) and primitives `RBox`, `Cyl`, `Ball`, `Paint`, `ContactShadow`. |
| `depth.tsx` | `Cast`, `Actor`, `occBox`, `occMinMax`, `occQuad`, `occTransform`, `seat`. |
| `decals.tsx` | `Decal`, `OnWall`. |
| `openings.tsx` | `WallWithOpening`, `wallOccluders`, `DoorLeaf`, `wallPoint`, `wallNormal`. |
| `clearance.ts` | `clearance()`. |
| `scene.tsx` | `Scene` (the standard shot frame), `SfxLayer`, `Voiceover`. |
| `Shot.tsx` | `ShotSequence`, `ShotEntry`, `sequenceLength`, `TiltShift`. |
| `transitions.tsx` | The join library and `parseTransition`. |
| `Captions.tsx` | `Captions`, `CaptionView`, `chunkLine`, `captionY`, `CaptionsOff`. |
| `shotData.ts` | `shotHelpers(SHOTS)`, which gives `wordFrame`, `caps` and more. |
| `acting.tsx` | `blinks`, `walkCycle`, `propScreen`, `PaintDrips`. |
| `fx.tsx` | 2D effects: `Sparkle`, `DustPuff`, `ImpactStar`, `Splash`, `CoinToss`, `ContactFlash`, `Tear`, `MotionArc`, `WobbleTicks`, `BallTrail`, `ScreenClip`. |
| `counters.tsx`, `clock.tsx` | `Odometer` (rolling number) and `ClockFace`. |

## Scale and units

- **World units.** A standing character is `CHAR_H` = 1.0 tall. A desk top is at 0.49, a counter at 0.5, a door is 1.3 high, and a wall about 2.4. The ground is y = 0, +y is up, and the camera usually looks toward -z.
- **Character units (su).** Inside a character, positions are in su: origin at the feet, y down, and the top of the bare head at y = -300. Hand positions in a pose use su.
- `rigFor()` gives the current theme's measurements in su: `headTop`, `headBot`, `headW`, `shoulderX`, `shoulderY`, `hipY`, `hipSu`, `arm` and more. Key hands from these, never from fixed numbers, so poses survive a re-theme. **`arm` is half an arm** (shoulder to elbow): the full straight reach from the shoulder is `2 * arm`; a hand placed further than that is drawn with the arm stretched straight.
- `worldToLocal(placeStick(cam, at), worldPoint)` turns a 3D point into a character's su. This is how a hand reaches exactly to a pot, a door handle or another character.

## Sets

`useSet(name, props)` builds a set from a prop list and the theme. `<SetView set={set}>` draws it.

| Set | What it is |
|---|---|
| `room` | Back wall (windows and doors become real holes, with a garden behind), floor, skirting. |
| `street` | Three house fronts, each with a real door and window, pavement, kerb and roofs. |
| `outdoor` | Ground, sky, distant trees and bushes. Boards, posters and screens become standing signs; clocks and windows are skipped. |
| `stage` | Back wall, curtains and a raised floor. |

A `SetLayout` gives you:
- `props`: the placed props, each `{kind, pos, rotY, scale, label?, color?}`.
- `walls`.
- `occluders`: every prop that people can stand behind, plus the walls. Pass them to `Cast` or `Scene`.
- `spots`: `[lead, second, third]` standing points. The third stands behind the first occluding mid prop (desk, counter, sofa, car).
- `cam`: `{from, to}`, a low, wide, slow push framed for the theme's format.

### Placing props

Props fill slots by kind, in the order you list them:
- `wall` pieces are hung on the wall;
- `back` pieces stand against it;
- `mid` pieces stand in the middle ground;
- `far` pieces go outdoors in the distance;
- `sky` pieces go overhead;
- `floor` pieces lie on the floor.

`{kind, x, z}` puts a prop at an exact spot. Use `propTop(p)` for the top centre of a desk or counter (to put something on it, or to `seat()` someone), and `propWorld(p, local)` for any point of a prop.

### Adding a set

Copy a builder in `src/sets/index.tsx`, give it slots, a ground and a look-at point, and register it in `SETS`. Then run through the **set check** before keying a camera on it: at the first frame, the last frame and the widest point in between, the set must fill the view. No void at the edges, no sky under the floor.

## Props

### The 3D kit (`KIT` in `props3d.tsx`)

| Kind | Slot | Notes |
|---|---|---|
| `desk`, `table`, `counter`, `sofa`, `car` | mid | Occluders: people stand behind them. |
| `chair`, `stool`, `bench` | mid | Seat people with `seat(propTop(p), CHAR_H)`. |
| `stove`, `fridge`, `shelf`, `crate` | back | Occluders. |
| `plant`, `lamp`, `bin`, `sign`, `fence`, `lamppost` | back | `sign` takes a `label`. |
| `board`, `screen`, `poster`, `clock` | wall | Decals, so they never flicker. `board`, `screen` and `poster` take a `label`, with `\|` as a line break. A `y` in the prop sets the centre height. |
| `window`, `door` | opening | Real holes in the wall. |
| `rug` | floor | A decal on the floor. |
| `tree`, `bush`, `rock` | far | `bush` occludes. |
| `cloud` | sky | |

Each entry's box is `[w, h, d]` in world units (a character is 1.0 tall). Use these sizes to build an occluder for a prop you place yourself (`occBox([x, h/2, z], [w, h, d])`), and to judge what a person hides behind:

| Prop | Box w, h, d | | Prop | Box w, h, d | |
|---|---|---|---|---|---|
| desk | 1.18, 0.49, 0.6 | occludes | board | 1.08, 0.78, 0.08 | hung at y 1.45 |
| table | 1.06, 0.48, 0.66 | occludes | screen | 1.0, 0.62, 0.06 | hung at y 1.4 |
| counter | 1.38, 0.5, 0.62 | occludes | poster | 0.42, 0.58, 0.01 | hung at y 1.5 |
| stove | 0.62, 0.5, 0.58 | occludes | clock | 0.34, 0.34, 0.05 | hung at y 1.85 |
| sofa | 1.4, 0.58, 0.6 | occludes | window | 0.8, 0.7, 0.12 | sill at y 0.85 |
| chair | 0.4, 0.78, 0.4 | | door | 0.66, 1.3, 0.12 | |
| stool | 0.32, 0.35, 0.32 | | rug | 1.6, 0.01, 1.0 | |
| fridge | 0.55, 1.25, 0.52 | occludes | tree | 1.0, 1.9, 1.0 | |
| shelf | 0.94, 1.32, 0.3 | occludes | bush | 0.9, 0.45, 0.6 | occludes |
| plant | 0.4, 0.75, 0.35 | | rock | 0.4, 0.25, 0.3 | |
| lamp | 0.4, 1.26, 0.4 | | cloud | 2.4, 0.8, 0.6 | |
| bin | 0.34, 0.44, 0.34 | not an occluder by default | bench | 1.2, 0.62, 0.4 | |
| crate | 0.47, 0.4, 0.47 | occludes | sign | 0.65, 1.35, 0.1 | |
| car | 1.6, 0.75, 0.72 | occludes | fence | 2.3, 0.5, 0.1 | |
| lamppost | 0.3, 2.1, 0.3 | | | | |

`KIT[kind].box`, `.mountY` and `.occludes` give the same numbers in code. Props drawn on a white or pale palette colour are pushed a few shades away from the characters' outline colour (`clearOf` in `src/theme`), so a white table never melts into white-outlined people. Floors are `palette.ground`; furniture is `palette.wood`.

### Standing behind a table or counter

The kit table top is at 0.48 and the counter at 0.5: right for a standard body, but with a big head (head ratio 0.42 and up) the chin sits near 0.58 and a 0.48 top leaves only a sliver of torso, and anything standing on the table covers the chin. Size the furniture to the body instead:

```ts
tableHeightFor(theme?)          // top height for the committed rig: max(0.28, min(0.5, hips + 0.05, chin - 0.22))
useSet('room', [{kind: 'table', x: 0, z: -0.95, height: 'fit'}, ...])   // 'fit' = tableHeightFor(theme); or a number
```

`height` (on `desk`, `table`, `counter`, or any `mid` prop) scales only the height; the occluder, `propTop()` and `propWorld()` follow, so things put on the table and `seat()` still land on it. With the default rig `tableHeightFor()` is 0.48 (no change); with a 0.42 bean head it is 0.36, which shows the chest and the hands' action above the table. Keep anything placed on the top lower than `chin - top - 0.05` (so a jar never covers a chin), or put it to the side of the person rather than in front.

People stand behind it with `z < tableZ - depth / 2 - 0.1`. For the camera use `twoShot(people, {tableFront: tableZ + depth / 2})` (below): it puts the table's front edge, not the hidden feet, just above the captions.

Text on a prop (`label`) is on-screen text: it must be in `screenText` at the top of `shots.json`.

### Adding a 3D prop

The primitives, from `src/engine` (all in world units, colours from the palette; the theme sets rounding, segments and material):

| Primitive | Props | Notes |
|---|---|---|
| `RBox` | `size: [w, h, d]`, `pos: [x, y, z]` (centre), `rot?: [x, y, z]` radians, `r?` corner radius (0.03), `color`, `rough?`, `metal?`, `flat?`, `emissive?`, `cast?`, `receive?` | The workhorse. `pos` is the **centre**: a box on the floor has `y = h / 2`. |
| `Cyl` | `pos` (centre of the **base**), `r` (top radius), `r0?` (bottom radius: a cone or a pot), `h`, `rot?`, `color`, ... | Stands on `pos`. |
| `Ball` | `pos` (centre), `r`, `scale?: [x, y, z]` (squash to a blob), `color`, ... | Low-poly when the theme is `sharp`. |
| `ContactShadow` | `pos` (on the ground), `w`, `d`, `opacity?` | A soft shadow under a prop or a person. |
| `Paint` | `color`, `rough?`, `metal?`, `flat?`, `emissive?` | The house material, for your own `<mesh>`. |

To add one to the kit: write a component `({p}: {p: Placed}) => ...` from these, add a `KIT` entry `{slot, box: [w, h, d], occludes?, mountY?, draw}`. Chunky low-poly shapes and matte colours; every colour from `pal()` / `shade()` / `mix()`, so the prop re-themes with everything else.

**A one-off 3D prop in one episode** lives in that episode's `kit.tsx` and is mounted in the set as a child of `SetView`. If anyone stands behind it or a hand goes behind it, it needs its own occluder box too: the occluder is what hides legs and arms, the mesh alone hides nothing drawn in 2D.

```tsx
// src/episodes/NNN/kit.tsx
import React from 'react';
import {Cyl, RBox, V3, occBox} from '../../engine';
import {currentTheme, shade} from '../../theme';
export const POT_AT: V3 = [0.35, 0, -0.9];
export const Pot: React.FC = () => {
  const p = currentTheme().palette;
  return (
    <group position={POT_AT}>
      <Cyl pos={[0, 0, 0]} r={0.2} r0={0.16} h={0.32} color={shade(p.wallAlt, -0.2)} />
      <RBox size={[0.46, 0.04, 0.46]} pos={[0, 0.34, 0]} color={p.metal} />
    </group>
  );
};
// the pot's solid body up to the rim: legs behind it are hidden, and a hand marked `into` goes in
export const potSolid = occBox([POT_AT[0], 0.16, POT_AT[2]], [0.4, 0.32, 0.4]);

// the shot
<Scene
  set={(s) => <SetView set={set}>{s}<Pot /></SetView>}
  occluders={[...set.occluders, potSolid]}
  people={[{id: 'cook', at: [0.35, 0, -1.25], handsBehind: [potSolid], pose: {hands: [null, {x, y, into: true}]}}]}
  ...
/>
```

A 2D prop that leaves the hand is the other kind of one-off: see `FlyingPlane` in `src/episodes/000/kit.tsx`.

### Hand props (`holds` in a hand, `PROP` in `props2d.tsx`)

**See them:** `npm run props` renders every hand prop at rest to `out/work/props.png` (hand dot = handle, red dot = tip, dashed line = +x) and writes the measurements to `out/work/props.json`. Look at the sheet before you pick a prop or aim one.

Every prop is drawn with its handle at the hand and its business end along **+x** (angle 0, screen right); `angle` turns it (clockwise, -90 points up), `flip` mirrors it. Sizes are in su at the default `propScale` 1.25 (a character is 300 su tall); "along" is x from the hand, "across" is y (negative is up). The tip is in prop units, for `propPoint(hand, tip)` / `propScreen(pl, hand, tip)`:

| Prop | Along (su) | Across (su) | `propPoint` tip | At angle 0 |
|---|---|---|---|---|
| `paperplane` | -26..60 | -20..17 | `{x: 48, y: 0}` | along +x |
| `hammer` | -12..118 | -32..34 | `{x: 94, y: 0}` | along +x |
| `teacup` | -48..68 | -76..4 | `{x: 54, y: 0}` | stands up from the hand |
| `cloth` | -6..55 | -20..38 | `{x: 44, y: 0}` | along +x |
| `ball` | -2..42 | -30..15 | `{x: 34, y: 0}` | along +x |
| `banknote` | -8..102 | -35..38 | `{x: 82, y: 0}` | along +x |
| `coin` | 6..49 | -34..9 | `{x: 39, y: 0}` | along +x |
| `flatbrush` | -36..144 | -32..42 | `{x: 115, y: 0}` | along +x |
| `finebrush` | -30..145 | -8..8 | `{x: 116, y: 0}` | along +x |
| `magnifier` | -25..144 | -51..51 | `{x: 115, y: 0}` | along +x |
| `spanner` | -30..140 | -30..30 | `{x: 112, y: 0}` | along +x |
| `whistle` | -5..55 | -16..20 | `{x: 44, y: 0}` | along +x |
| `clipboard` | -8..90 | -140..5 | `{x: 72, y: 0}` | stands up from the hand |
| `cane` | -25..100 | -18..18 | `{x: 80, y: 0}` | along +x |
| `ledger` | -10..110 | -50..25 | `{x: 88, y: 0}` | along +x |
| `rolledplan` | -38..150 | -20..20 | `{x: 120, y: 0}` | along +x |
| `briefcase` | -55..55 | -8..88 | `{x: 44, y: 0}` | hangs below the hand |
| `newspaper` | -5..145 | -92..80 | `{x: 116, y: 0}` | along +x |
| `stopwatch` | -4..64 | -55..24 | `{x: 51, y: 0}` | along +x |
| `pencil` | -22..115 | -9..9 | `{x: 92, y: 0}` | along +x |
| `stamp` | -25..80 | -38..38 | `{x: 64, y: 0}` | along +x |
| `shovel` | -25..278 | -38..38 | `{x: 222, y: 0}` | long, along +x |
| `trowel` | -22..140 | -10..32 | `{x: 112, y: 0}` | along +x |
| `scissors` | -9..108 | -29..29 | `{x: 86, y: 0}` | along +x |
| `handmirror` | -22..132 | -38..38 | `{x: 106, y: 0}` | along +x |
| `lantern` | -42..42 | -14..98 | `{x: 34, y: 0}` | hangs below the hand |
| `egg` | -5..50 | -50..18 | `{x: 40, y: 0}` | along +x |
| `fryingpan` | -22..218 | -68..68 | `{x: 174, y: 0}` | long, along +x |
| `medal` | -8..72 | -22..22 | `{x: 58, y: 0}` | along +x |
| `brick` | -12..108 | -30..25 | `{x: 86, y: 0}` | along +x |
| `chalk` | -8..62 | -9..9 | `{x: 50, y: 0}` | along +x |
| `paperfan` | 0..115 | -78..12 | `{x: 92, y: 0}` | stands up from the hand |
| `dandelion` | 0..108 | -30..10 | `{x: 86, y: 0}` | along +x |
| `wateringcan` | -26..143 | -72..13 | `{x: 115, y: 0}` | stands up from the hand |
| `paperbag` | -38..38 | -24..95 | `{x: 30, y: 0}` | hangs below the hand |
| `spoon` | -15..90 | -12..12 | `{x: 72, y: 0}` | along +x |
| `whisk` | -15..91 | -16..16 | `{x: 73, y: 0}` | along +x |
| `mug` | -7..45 | -36..17 | `{x: 36, y: 0}` | along +x |
| `thermometer` | -17..96 | -17..17 | `{x: 77, y: 0}` | along +x |
| `phone` | -6..29 | -51..14 | `{x: 24, y: 0}` | along +x |
| `book` | -5..50 | -26..14 | `{x: 40, y: 0}` | along +x |
| `jar` | -8..39 | -51..12 | `{x: 31, y: 0}` | along +x |
| `flask` | -15..46 | -31..42 | `{x: 37, y: 0}` | along +x |

Props that hang (`lantern`, `paperbag`, `briefcase`) or stand up (`teacup`, `clipboard`, `newspaper`, `paperfan`) are meant to be carried at angle 0; turning them makes them lie on their side. Long props (`shovel`, `fryingpan`, `rolledplan`) need room: keep the tip inside the frame and off faces.

To add one, write an SVG component in hand-local units (the handle at the origin, pointing along +x) and register it in `PROP` and `PropType`. A one-off drawing can go straight into a hand as `draw`.

## Characters

### Outfits

Every character is the same themed body. Identity comes from the outfit:

```ts
const CAST = {
  lead:   {top: {style: 'shirt', color: 'hero1'}, hair: {style: 'bun', color: '#4a2f22'}},
  friend: {top: {style: 'stripes', color: 'rival1', accent: 'paper'}, hat: {style: 'ballcap', color: 'rival2'}},
} satisfies Record<string, Outfit>;
```

| Field | Values |
|---|---|
| `top.style` | `tee`, `stripes`, `suit`, `vest`, `overalls`, `apron`, `dress`, `robe`, `uniform`, `smock`, `dresscoat`, `singlet`, `tracksuit`, `waistcoat`, `coat`, `shirt`, `tunic`, `check`, `labcoat`, `jersey`, `pinstripe`, `whites` |
| `top.color`, `top.accent` | `accent` is the second layer (overalls, waistcoat, coat front, stripes, trim). |
| `top.number`, `top.spots` | Shirt number (`jersey`, `singlet`, `pinstripe`); paint spots. |
| `hat` | `{style, color, band?}`. Styles: `flatcap`, `tophat`, `bowler`, `visor`, `hardhat`, `crown`, `beanie`, `cowboy`, `chef`, `officer`, `beret`, `bicorne`, `sailorcap`, `ballcap`, `shako`, `shakosmall`, `pith`, `conical`, `stovepipe`, `helmet`, `crickethelmet`, `catcher`, `sunhat`, `boater`, `headband`, `sidecap`. |
| `hair` | `{style, color}`. Styles: `tuft`, `side`, `bun`, `long`, `curly`, `slick`, `parted`. |
| `skin` | `light`, `medium`, `tan`, `deep` (the theme's tones) or a hex. |
| `glasses`, `monocle`, `earPencil`, `soot` | Booleans. |
| `moustache` (+ `moustacheStyle`: `bushy`, `thin`, `waxed`), `beard`, `whiskers` | Colours. |
| `neck` | `{style, color}`. Styles: `tie`, `bowtie`, `scarf`, `whistle`, `medal`, `lanyard`, `binoculars`, `napkin`. |
| `medal`, `sash`, `armband`, `cuffs`, `gloves`, `shorts`, `legs`, `pads`, `shoes` | Colours (`medal` is `{ribbon, tilt?}`). |

Colours may be palette names (`hero1`, `rival2`, `extras`, `paper`...), and they should be wherever the colour is a role rather than a fact. Background extras wear `extras`. Leads own `hero1` or `hero2`, and the other side owns `rival1` or `rival2`.

### Poses (`StickPose`)

| Field | Meaning |
|---|---|
| `facing` | -1 (screen left) .. 0 (camera) .. 1 (screen right). |
| `expr` | `neutral`, `happy`, `smug`, `shocked`, `laughing`, `deadpan`, `sad`, `angry`, `worried`, `calm`. |
| `lean` | Degrees round the feet. |
| `stretch` | 1 is rest, above 1 stretches, below 1 squashes. |
| `lift` | su off the ground (hops). |
| `headTilt`, `headX`, `headY` | Head tilt in degrees, head offset in su. |
| `browL`, `browR`, `blink`, `eyeScale`, `gaze`, `talk` | `blink` is 0 open to 1 shut. Use `blinks(frame, [f1, f2])` for natural blinks. |
| `hands` | `[screen-left, screen-right]`. `null` rests the hand at the side. A hand is `{x, y, angle?, holds?, draw?, behind?, flip?, propScale?, bend?}`. |
| `feet` | `[{dx, up}, {dx, up}]` for steps. `walkCycle(frame, period, stride, dir)` returns `feet`, `lift`, `lean` and `stretch` for a walk. |

Key everything with `track(frame, [[f, value, ease?], ...])` and anchor the keys to the narration with `wordFrame(shotId, 'word')`. That way, actions land on their words even when the voiceover timing changes.

## Framing and hands

### Framing recipes (`src/engine/framing.ts`)

Both read the committed theme: the rig (head size, so heads never overlap and hats stay in frame) and the caption block (its real top, from `captions.position`, size and box). Both return `{from, to, fill, notes}`: `from`/`to` for `camMove`, `fill` the fraction of frame height a standing person really fills, and `notes`, why the result differs from what you asked (also printed once to the render log as `[framing] ...`). Read the notes: they tell you to move people, not the camera.

**The vertical composition rule.** On a vertical frame the caption block sits in the lower third. Subjects are placed so the lowest thing that matters (feet, or the front edge of the table they stand behind) sits just above the caption top (`gap`, default 2% of frame height). The frame above them fills with the set, and the strip below the captions is floor. Never put the subject's feet down at the bottom with the caption across their body, and never leave the band between the caption and the subject empty. In a close-up the caption sits below the chin and below the hands' action: never over the face, never over what the hands are doing.

```ts
// two (or three) people, optionally behind a table (tableFront = the table's front z)
const cam = twoShot([A, B], {fill: 0.45, tableFront: TZ + depth / 2});
// one person: head near the top, the chin and hands above the captions
const cam = closeUp(A, {keep: 'hands'});
const pose = drift(camMove(frame, cam.from, cam.to, -4, d + 4, ease.inOut), frame, 3, 0.008);
```

| `twoShot` option | Default | Meaning |
|---|---|---|
| `fill` | 0.45 | Height of a standing person as a fraction of frame height (hat to feet). |
| `push` | 0.06 | How much closer `to` is than `from` (the camera never rests). |
| `drift` | 0.12 | Sideways travel from `from` to `to`, in world units. |
| `eye` | 0.62 | Camera height. Low and wide: keep it 0.5 to 0.75. |
| `fov` | 40 | Vertical field of view, degrees. |
| `margin` | 0.06 | Clear space from each head to the frame edge, as a fraction of frame width. |
| `tableFront` | none | z of the front edge of the table or counter they stand behind: it, not the hidden feet, sits on the caption. |
| `gap` | 0.02 | Space between the lowest point and the caption top, as a fraction of frame height. |
| `theme` | committed | Frame for another theme (previews). |

| `closeUp` option | Default | Meaning |
|---|---|---|
| `keep` | `'hands'` | `'hands'`: the caption top is below the hands at chest height; `'chin'`: just below the chin (tighter, a face shot). |
| `headAt` | 0.14 | Where the head top lands, as a fraction of frame height. |
| `side` | 0.18 | Sideways offset of the camera for a 3/4 view. |
| `eye` | 0.7 | Camera height. |
| `push`, `fov`, `gap`, `theme` | 0.08, 36, 0.02 | As above. |

**Spacing.** `twoShotSpacing(fill, {fov, margin})` returns `{min, max}`: the closest two people can stand without their heads touching (head width + 8%) and the furthest apart they can stand at that fill with their heads inside the frame. Stand them between the two; if they are further apart, `twoShot` pulls back and `fill` comes out smaller, and the note says how far apart they may be. With the default rig, vertical 1080 x 1920, fov 40, margin 0.06:

| fill | max apart (world units) |
|---|---|
| 0.40 | 0.90 |
| 0.45 | 0.74 |
| 0.50 | 0.61 |

`min` depends on the head: 0.42 for a 0.42 bean head (`headSize(theme)` gives `{w, h, chin}` in world units). A third person stands behind and between the two, not in the same row.

What it computes, if you would rather key it by hand: a camera at height `eye`, square on and centred between the people; the distance where a 1.0-tall person fills `fill` of the frame (`1 / (2 * fill * tan(fov / 2))`), then the look height that puts the lowest point (feet, or `tableFront` at the table top) on the caption top. If the hats would then leave the frame, it says so in `notes`: ask for a smaller fill.

The example's shot 2 is a hand-keyed two-shot (fov 44, 3.3 to 3.6 world units, eye 0.6); shot 3 a closer one on one person and a prop.

### Hands (`StickHand`)

A hand is `{x, y, angle?, flip?, holds?, draw?, propScale?, behind?, bend?, into?}` in **su**: the stick's own units, origin at the feet, y down, a character 300 su tall. `rigFor()` gives the body's landmarks in su: `shoulderX`, `shoulderY`, `hipY`, `headTop`, `headBot`, `headW`, and `arm`, which is **half** the arm (shoulder to elbow). The right shoulder is at `(shoulderX, shoulderY)`, the left at `(-shoulderX, shoulderY)`; hands are `[screen-left, screen-right]`. A hand can be anywhere within `2 * arm` of its shoulder (a straight arm); a relaxed bent arm reaches about `1.4 * arm`.

- `angle`: degrees, clockwise (y is down). A held prop is drawn with its handle at the hand and its business end along **+x** (screen right), then turned by `angle`: 0 points right, -90 up, 90 down, 180 left.
- `flip: true` mirrors the prop (it points along -x at angle 0). Use it for a prop in the screen-left hand, so it points away from the body.
- `behind: true` draws that arm behind the body (a hand on the far hip, reaching behind the back).
- `into: true` makes the hand and arm go behind the solids listed in the person's `handsBehind` (next section).
- `propScale`: the prop's size relative to the body (default 1.25).

`propPoint(hand, {x, y})` and `propScreen(placement, hand, {x, y})` give where a point of a held prop is (its tip, in prop units), for effects that come off it.

No arm crosses a face. In rig terms: the face is the box `|x| < headW / 2`, `headTop < y < headBot`. A hand on the far side of the body from its shoulder (`x < 0` for the screen-right hand) stays below `headBot + 20`, and a hand raised above `headBot` stays out to the side, `|x| > headW / 2 + 20` (a wave: `x = shoulderX + 0.9 * arm`, `y = headCY`). For a big head (`headW / 2` close to `shoulderX + arm`) that rules out raising a hand straight up beside the head: wave higher and wider, or keep it at the shoulder.

### Hands into or behind objects (`handsBehind` + `into`)

A 2D character is drawn in one piece at its depth, so without help a hand reaching into a pot, a bin or a drawer on the near side of the person is drawn in front of it. To put a hand behind or into an object:

```tsx
people={[{
  id: 'lead', at: LEAD_AT, outfit: CAST.lead,
  handsBehind: [binSolid],                                   // occluders the marked hands go behind
  pose: {hands: [null, {x: h.x, y: h.y, into: true}]},       // this hand (and its arm) goes in
}]}
```

`binSolid` is an occluder (`occBox`) of the object's solid part: for a pot or a bin, its body up to the rim, so the hand shows over the rim and disappears below it. Only hands marked `into` are cut, and only by the listed solids; the rest of the person keeps the normal depth rules. On a bare `<Actor>`, pass `handsBehind` to the Actor. The example's shot 3 reaches into the bin this way and lifts the plane out.

### `localToScreen`, `worldToLocal` and `Placement`

`placeStick(cam, at, CHAR_H)` returns a `Placement`: `{x, y, k, depth, anchor, height, unit, cam}`, where `x, y` is the feet in frame pixels and `k` is frame pixels per su at that depth.

- `localToScreen(pl, {x, y})`: su to frame pixels (`pl.x + x * pl.k`, `pl.y + y * pl.k`). Use it to start an effect or a thrown prop where a hand is.
- `worldToLocal(pl, [x, y, z])`: a world point to su, exact on the person's depth plane. Use it to aim a hand at a 3D thing (`const tip = worldToLocal(pl, potRim)`).
- `localToWorld(pl, {x, y})`: su to a world point on the person's depth plane, to put a real 3D prop where a hand is drawn.

### `extra2d`, `actors2d` and `overlay`

All three draw in **frame pixels** (0..width, 0..height) inside the shot's SVG layer, above the 3D set.

- `extra2d(cam)` returns SVG (`<g>`, shapes, fx components) drawn **over the whole cast**, never hidden by anything. Use it for effects in the air (dust, sparkles, a plane flying in front of everything). Place on 3D points with `project(cam, [x, y, z])`, which returns `{x, y, depth}` in frame pixels.
- `actors2d(cam)` returns an array of `<Actor key at={[x, 0, z]}>...SVG in frame px...</Actor>`: 2D things that live in the world. They are depth-sorted with the people and hidden by occluders, like a person standing at `at`. Use it for a 2D prop that lands in or behind something (the example's plane in the bin).
- `overlay` is screen-fixed React (chips, counters, labels): above the lens, never blurred.

### Effects (`src/engine/fx.tsx`)

All in frame pixels, for `extra2d`. `t` is 0..1 over the effect's life: drive it with `prog(frame, start, end, ease.out)` and draw nothing outside it.

| Component | Props | Example |
|---|---|---|
| `ImpactStar` | `x, y, size, t, rotate?` | `<ImpactStar x={p.x} y={p.y} size={120} t={prog(frame, hit, hit + 8)} />` |
| `Sparkle` | `x, y, size, t, color?` | `<Sparkle x={p.x} y={p.y - 40} size={50} t={prog(frame, 30, 45)} />` |
| `MotionArc` | `cx, cy, r, from, to, opacity, width?` (degrees) | `<MotionArc cx={hand.x} cy={hand.y} r={90} from={-120} to={-40} opacity={0.6} />` |
| `BallTrail` | `points, width, opacity?, color?, lines?` | `<BallTrail points={last8} width={24} opacity={0.5} />` |
| `Coin` | `x, y, size, spin?` | `<Coin x={p.x} y={p.y} size={40} spin={frame * 0.4} />` |
| `CoinToss` | `from, to, t, size, count?, seed?, arc?` | `<CoinToss from={a} to={b} t={prog(frame, 20, 40)} size={30} count={5} />` |
| `Splash` | `x, y, angle, size, t, color?, count?, spread?, seed?` (angle 0 right, -90 up) | `<Splash x={rim.x} y={rim.y} angle={-90} size={80} t={prog(frame, 50, 64)} color="#7fc4e8" />` |
| `DustPuff` | `x, y, size, t, color?, seed?` | `<DustPuff x={feet.x} y={feet.y} size={70} t={prog(frame, land, land + 16, ease.out)} />` |
| `ContactFlash` | `x, y, size, t, screen?, w?, h?` | `<ContactFlash x={p.x} y={p.y} size={140} t={prog(frame, hit, hit + 5)} screen={false} />` |
| `Tear` | `x, y, size, t` | `<Tear x={eye.x} y={eye.y} size={18} t={prog(frame, 40, 70)} />` |
| `WobbleTicks` | `x, y, r, amp, t` (amp 0..1) | `<WobbleTicks x={p.x} y={p.y} r={60} amp={0.8} t={prog(frame, 10, 30)} />` |
| `ScreenClip` | `id, points, children` | Clip 2D children to a projected window opening. |

## A shot

A shot is one file exporting `React.FC<{durationInFrames: number}>`. Most shots are `<Scene>` plus keyed poses and a camera move:

```tsx
export const Shot01: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet('room', ROOM_PROPS);
  const pose = drift(camMove(frame, set.cam.from, set.cam.to, -4, d + 4, ease.inOut), frame, 3, 0.008);
  const sad = wordFrame(1, 'sad');
  const lean = track(frame, [[sad - 10, 0], [sad - 4, -2, ease.out], [sad + 6, 7, ease.out], [sad + 14, 5, ease.inOut]]);
  return (
    <Scene
      id="s01"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={set.occluders}
      people={[
        {id: 'lead', outfit: CAST.lead, at: set.spots[0], pose: {facing: 0.45, expr: frame < sad ? 'neutral' : 'worried', lean, blink: blinks(frame, [14, 50])}},
        {id: 'friend', outfit: CAST.friend, at: set.spots[2], pose: {facing: -0.3, expr: 'calm'}},
      ]}
      captions={shotCaps(1)}
    />
  );
};
```

`Scene` props:
- `pose`, `set` and `people`, as in the example above.
- `occluders`.
- `extra2d(cam)`: effects over the cast. Use `project(cam, point)` to place them on a 3D point.
- `actors2d(cam)`: depth-sorted 2D props in the world, returned as `<Actor at>` elements.
- `overlay`: screen-fixed chips and counters.
- `captions`.
- `guide`: draws the caption line, for checking stills.

A person may carry `occlude` (`'all'`, `'body'` or `'none'`), `shadow: false` and `h`.

The five example shots in `src/episodes/000/` show:
- a person behind a desk (an occluder), a poster with text (a decal), a held prop thrown out of frame with anticipation and overshoot;
- a 2D prop falling into a bin that hides part of it (`actors2d` + an occluder), a dust puff, a push join;
- a hand reaching into the bin (`handsBehind` + `into`) and lifting the prop out;
- a walk-in entrance from the frame edge with a held prop, after a whip join;
- a throw, a prop leaving the frame on a path, a cheer with a hop.

Copy their patterns.

## Depth: Cast, occluders, seats

- Put **every** character and 2D prop inside `<Cast cam occluders>` as an `<Actor at={feet}>`. `Scene` does this for you. Cast draws far to near whatever order you write them in. Never order characters by hand.
- Declare **every** desk, counter, fence, sill, hedge and vehicle side that someone stands or sits behind as an occluder. The kit props in a set already are (`set.occluders`). For your own pieces, use:
  - `occBox(center, size, rotY?)`;
  - `occMinMax(min, max)`;
  - `occQuad([4 points])` for a thin panel such as a car side;
  - `occTransform` to move one.
- `occlude` on a person or Actor:
  - `'all'` (default): occluders nearer than the person hide everything it draws;
  - `'body'`: hide the body but keep the arms and hands, for someone seated with hands on the desk;
  - `'none'`: never hidden (speech bubbles, effects).
- **The standing-behind-a-table trap.** A person whose anchor (`at`, their feet) is in front of the table's back edge is "in front of" the table, so the table never hides them and their legs are drawn over it. Someone at a table stands with z less than `tableZ - depth / 2` (for the kit table, 0.33 behind its centre). The opposite mistake, a person standing inside the box, makes the table cut them off at the waist from the front and the back at once. Check with a still: feet hidden, hands free above the top.
- To make a hand go behind or into one object while the rest of the person keeps normal depth, use `handsBehind` and `into` ("Framing and hands").
- `seat(seatTop, CHAR_H)` gives the anchor that puts a character's hips on a seat. Pass it as `at`, with `shadow: false`.
- `bias` nudges an actor's depth. `clipDepth` overrides only the masking depth.

## Decals, walls with openings, clearance

- **Decals.** Anything flat on a surface (posters, signs, pictures, rugs, floor markings, stains) goes on with `<Decal pos normal size map|color layer?>`, or inside `<OnWall pos normal>`. Two surfaces at exactly the same depth flicker; a decal sits a fixed gap off its surface and never does. Stack decals on decals with `layer`.
- **Openings.** Doors and windows are real holes: `<WallWithOpening pos rotY w h color openings={[{x, w, h, sill?, door?: {open, hinge, swing}, frame?}]}>`. Declare `wallOccluders(spec)` as occluders so people behind the wall are hidden except through the hole. What shows through is a dark recess (`behind: 'dark'`, coloured `palette.dark`) or your own next room (`behind: 'none'`). A door must open onto something.
- **Clearance.** For any shot where the camera travels, call `clearance(cam, solids, subjects)` per frame while you work. It returns:
  - `lens` issues: a solid comes within `margin` of the camera inside the view, so it fills the frame or slides past the lens;
  - `blocks` issues: a solid lies between the camera and a subject point (pass faces and the key prop as subjects);
  - `below` issues: the camera has dropped under the ground (only when you pass `groundY`).

  Log the issues and fix them before rendering.

## Transitions (joins between shots)

Each shot in `shots.json` names how we arrive at it in `transition`. `parseTransition(phrase)` reads it:
- the first word is the type;
- the rest may add a direction (`left`/`right`/`up`/`down`, or `X to Y`, which means Y), `N frames`, a wipe shape and colour, `iris out`, or `flash`.

An unknown type throws an error, so a typo never silently becomes a cut. The episode code may add `focus: {x, y}` (fractions of the frame) for zoom, iris and push.

| Type | Frames (min-max, default) | Use |
|---|---|---|
| `none` / `cut` | 0 | The default join. |
| `smash` | 1-2 (2) | A hard cut with a 1-frame shake, or `flash`, on an impact. |
| `match` | 0-4 (3) | Shape or position match across a cut. |
| `whip` | 5-7 (6) | Fast blurred pan to a new place or time. |
| `push` | 6-8 (7) | The camera pushes into the new shot from a direction. |
| `wipe` | 6-10 (8) | A shape crosses the frame: `brush`, `roller`, `water` or `soft`, with an optional colour word or `#hex`. |
| `zoom` | 6-8 (7) | Zoom through a focus point. |
| `iris` | 6-8 (7) | Circle opens from (`in`) or closes to (`out`) a focus point. |
| `dissolve` | 8-12 (10) | Soft time passing. Use sparingly. |

`ShotSequence` overlaps the outgoing shot under the incoming one for the join length, so shot durations add up exactly: `sequenceLength(shots)` is the sum of `durationInFrames`. Captions are drawn once over the whole episode (`CaptionsOff` + one `Captions` track; see `Episode.tsx`), so they never stutter through a join.

## Data formats

### `episodes/NNN-slug/shots.json`

```json
{
  "episode": "000-example",
  "title": "The paper plane that would not fly",
  "cast": {
    "LEAD":   {"name": "Lead", "outfit": {"top": {"style": "shirt", "color": "hero1"}, "hair": {"style": "bun", "color": "#4a2f22"}}, "holds": "paperplane", "note": "..."},
    "FRIEND": {"name": "Friend", "outfit": {"top": {"style": "stripes", "color": "rival1", "accent": "paper"}}}
  },
  "sets": {
    "ROOM":    {"set": "room", "props": ["desk", {"kind": "poster", "label": "FLY!"}, "window", {"kind": "bin", "x": -0.45, "z": -0.4}]},
    "OUTDOOR": {"set": "outdoor", "props": ["fence", "tree", "bush", "cloud"]}
  },
  "paletteRoles": {"hero1": "LEAD", "rival1": "FRIEND", "paper": "the paper plane"},
  "screenText": ["FLY!"],
  "shots": [
    {"id": 1, "set": "ROOM", "line": "She folds a paper plane...", "camera": "...", "action": "...", "transition": "none",
     "sound": "...", "start": 0.0, "end": 2.8, "startFrame": 0, "durationInFrames": 84,
     "words": [{"word": "She", "start": 0.1, "end": 0.25}, ...]}
  ]
}
```

Top-level keys:
- `cast`: one entry per character, keyed by the id the shots and `action` lines use. `outfit` is an `Outfit` (palette names allowed); `holds` is a hand prop shown on the cast sheet; `name` and `note` are for people. A plain string (a description) is accepted while the script is a draft; code that needs the outfit (`castOf`) then stops with a clear error.
- `sets`: one entry per set label used in `shots[].set`: the starter set (`room`, `street`, `outdoor`, `stage`) and its props, in the same form as a theme's preview props (`"desk"` or `{"kind", "x"?, "z"?, "y"?, "rotY"?, "label"?, "color"?, "scale"?}`). A string is accepted as a draft.
- `paletteRoles`: which palette colour belongs to whom (`"hero1": "LEAD"`), so outfits stay consistent across episodes.
- `screenText`: every piece of on-screen text allowed besides captions (signs, labels, numbers on props). Anything else written on screen is a fault.

Any other top-level key is ignored. In shots, word times are seconds from the shot's start. The pipeline fills `start`, `end`, `startFrame`, `durationInFrames` and `words` from the voiceover; the example's are hand-made.

After any change to `shots.json`, run `python3 scripts/gen-shot-data.py episodes/NNN-slug`. It regenerates `src/episodes/NNN/data.ts`, which exports `SHOTS`, `EPISODE` (`{episode, title, cast, sets, paletteRoles, screenText, vo}`) and the helpers from `shotHelpers(SHOTS)`:
- `wordFrame(id, word | index)`: the frame within the shot where a word starts;
- `caps(id, keyWords)`: the shot's captions, chunked by `theme.captions.wordsPerCaption`.

Do not edit `data.ts` by hand. In code, `castOf(EPISODE, 'LEAD').outfit` and `setOf(EPISODE, 'ROOM')` (`{set, props}`, for `useSet(s.set, s.props)`) read the top level, so the cast sheet and the video always agree.

### Checking a script: `check-script.py`

```
python3 scripts/check-script.py episodes/NNN-slug [--seconds 30 | --seconds 25-35]
```

It exits 1 and lists the offending shots when any check fails:
1. **Word count**: the narration's words against 3.5 to 4.0 words a second of the target length (`--seconds`, else `studio.json` `format.seconds`, else the timed length of `shots.json`).
2. **Lines**: all `line`s joined equal the narration (case, spacing and punctuation ignored); it names the first shot that differs.
3. **Transitions**: first shot `none`; at least half the joins are cuts; no moving transition twice in a row; none more than 5 times; the last shot arrives on a cut, wipe or dissolve.

The narration is the fenced block marked `narration` in `script.md`:

````
```narration
The words the narrator says, exactly.
```
````

Without one, the text under the first `## Narration` heading is used.

### The cast sheet: `npm run cast`

```
npm run cast -- episodes/NNN-slug        # -> out/work/eNNN/cast.png
```

Renders the `cast` at the top of `shots.json` in the committed theme (the `CastSheet` composition): each member facing the camera and turned with their `holds` prop, with their name. Show it to the user before animating.

### Captions

A caption is `{text, startFrame, endFrame, highlight?: string[]}`. `highlight` lists the key words, matched without case or punctuation; with `numbersHighlight` on, words with digits are added automatically. Captions take every bit of their styling from `theme.captions`. `chunkLine(line, duration, highlight)` splits free text when there are no word times.

### `episodes/NNN-slug/sfx.json`

```json
{"episode": "000-example", "fps": 30, "srcDir": "e000/sfx", "effects": [
  {"id": 1, "file": "pop.mp3", "startFrame": 52, "volume": 0.6, "trimStartSeconds": 0, "durationSeconds": 0.8,
   "fadeInSeconds": 0, "fadeOutSeconds": 0.1, "layer": "accent", "shot": 1, "purpose": "plane lands in the bin"}
]}
```

- `startFrame` is the absolute frame in the episode.
- Files live in `public/<srcDir>/`.
- `<SfxLayer sfx={sfx}>` plays them.
- `<Voiceover src="e000/vo.mp3">` plays the narration from `public/`.
- Until the sound step, `gen-shot-data.py` writes an empty one (`"effects": []`) when the episode has none, because `Episode.tsx` imports it: a new episode typechecks and renders silent from the start. The sound step overwrites it.

## Episodes

1. Write `episodes/NNN-slug/shots.json` and run `gen-shot-data.py` (it writes `src/episodes/NNN/data.ts`, and an empty `sfx.json` if there is none yet).
   - **Voiceover.** Episode.tsx plays `EPISODE.vo`. `gen-shot-data.py` sets it to `"eNNN/vo.mp3"` when `public/eNNN/vo.mp3` exists and to `null` otherwise (a silent episode). So once the voiceover file is in place (the timing step copies it there), re-running `gen-shot-data.py` is all it takes: no code edit. Its last line says which it found.
2. Write `src/episodes/NNN/kit.tsx` (cast, prop lists, key words, one-off props), one `ShotNN.tsx` per shot, and `Episode.tsx`. Copy `src/episodes/000/Episode.tsx`, which builds `ShotEntry[]` from `SHOTS` and `parseTransition`.
3. Register a composition in `src/Root.tsx`, inside `ThemeProvider`, sized from `THEME.format`. `ThemeProvider` waits for the caption font, so canvas text uses it too.

## Rendering

Run `npm run doctor` once first. It checks Node, the packages, ffmpeg, Python, the theme and every candidate's caption font, reports which speech-to-text backend is installed (information only), and whether a render is already running.

**One render at a time.** Before any render or still, run `npm run busy`: it lists running Remotion render, still, studio and bundle processes and this kit's preview, cast, set-still, props and commit scripts, on macOS, Linux and Windows, and exits 0 only when nothing is running. It counts only the node processes doing the work: shells, npm wrappers and its own parent chain are ignored, so `npm run busy && npm run render -- ...` on one line works.

| Command | What it does |
|---|---|
| `npm run studio` | Live preview in the browser. |
| `npx remotion still src/index.ts E000 out/work/s.png --frame=40` | One still. Render start, middle and end stills of every shot and look at them. |
| `npm run render -- E000 out/work/e000/e000.mp4 --concurrency=1` | Whole video. |
| `npm run cast -- episodes/NNN-slug` | The episode's cast sheet. |
| `npm run setstill -- room` | One empty set in the committed theme, from its own camera, to `out/work/sets/room.png`. Add prop kinds to dress it (`-- room desk poster window`). `-- episodes/NNN-slug` renders every set in that episode's `sets` to `out/work/sets/eNNN-<LABEL>.png`: the one still per set the pipeline asks for. |
| `npm run props` | Every hand prop at rest, to `out/work/props.png` and `out/work/props.json`. |
| `npm run frames -- out/work/e000/e000.mp4 3` | Pull 3 evenly spaced frames from a video to `out/work/frames/` (prints their frame numbers). With plain ffmpeg, one frame at second S: `ffmpeg -ss S -i video.mp4 -frames:v 1 out.png`. |
| `npm run busy` | Is anything rendering? |
| `npx remotion bundle src/index.ts --out-dir out/work/bundle` | Bundle once, then pass `out/work/bundle` instead of `src/index.ts` to `still` and `render`. A still takes about 3 s from a bundle. Re-bundle after every code or theme edit, or you render old code. |
| `--frames=a-b` | Render part of a video. Long videos go in chunks, so a crash costs one chunk. |

After every video render:

```
python3 scripts/check-tiled-frames.py out/video.mp4          # prints "<frames> [<bad frames>]": re-render if the list is not empty
python3 scripts/check-flicker.py out/video.mp4               # "0 flicker event(s)" is the goal; it names frames and screen boxes otherwise
bash scripts/motion-sheets.sh out/video.mp4 out/work/sheets 6 episodes/NNN-slug/shots.json
```

`motion-sheets.sh` writes two kinds of sheet:
- `sheet_*.png`: contact sheets, 6 frames a second, each tile stamped with its frame number;
- `cuts_*.png`: the first and last 3 frames of every shot, one row per shot, labelled with the join.

Look at every sheet. You cannot judge motion from code or from one still. Pops, slides, things appearing from nowhere, faces covered and bad joins show on the sheets and nowhere else.

### Throughput

On an 8 GB laptop a 1080 x 1920 test shot renders at about 12 fps at concurrency 1. Allow roughly 0.07 s a frame plus a few seconds of start-up, and two to three times that for busy sets.

## Known quirks

- **Concurrency 1.** Always pass `--concurrency=1` and run one render at a time. Higher values were slower on an 8 GB machine and started swapping. `--gl=angle-egl` was about 9 times slower. Hardware acceleration was no faster and tripled the file size. Keep the defaults.
- **Tiled frames.** Now and then the headless renderer captures a frame as a grid of repeated tiles. `check-tiled-frames.py` finds them; re-render the video, or just those frames.
- **Chrome fails to launch.** "Failed to launch the browser process" (often SIGTRAP) happens about one call in ten on some machines. Run it again. The theme scripts share one browser and retry by themselves. To use a particular Chrome, set `REMOTION_BROWSER=/path/to/chrome`.
- **No SVG filters on characters.** `filter`, `feGaussianBlur` and drop-shadow filters on the stick layers make the renderer slow and unstable, and they blur differently from frame to frame. Shade characters with shapes (the theme's `shading`) and give them shadows with `StickShadow`.
- **Coplanar flicker.** Two surfaces at the same depth fight (z-fighting) and shimmer in motion even when a still looks fine. Anything flat on a wall or floor is a `Decal`, never a thin box placed on the surface.
- **Setup steps.** `studio.json` `setup.step` belongs to the setup flow (`references/setup.md`); the engine never reads it.
- **Fonts need the network.** Caption fonts are fetched from Google Fonts at render time; offline they fall back to Arial. Text on 3D boards and signs uses the same font once it has loaded.
- **Wide frames.** The starter sets frame for both vertical and 16:9 (`camFor` in `src/sets/index.tsx` uses a narrower lens, more distance and wider spots when the frame is wide). The example episode and the motion rules were tuned on vertical, so check 16:9 shots on stills before trusting them.
