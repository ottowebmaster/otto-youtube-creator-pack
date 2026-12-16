import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {
  CHAR_H,
  CamPose,
  CaptionView,
  captionBlock,
  makeCamera,
  project,
  KIT,
  KitEntry,
  V3,
  Layer2D,
  Outfit,
  PropType,
  PROP,
  Scene,
  StickExpr,
  StickFigure,
  StickHand,
  StickPose,
  blinks,
  camMove,
  drift,
  ease,
  prog,
  rigFor,
  sway,
  track,
  useFrameSize,
} from '../engine';
import {SetView, useSet} from '../sets';
import {Candidate, DEFAULT_PREVIEW, PRESETS, PreviewBrief, PreviewProp, THEME, Theme, ThemeProvider, mix, resolveTheme, useTheme} from '../theme';

/**
 * The look previews. Each candidate (theme/candidates/<id>.json = {theme, preview}) renders four stills so
 * the user can choose a look by eye: the characters, a dressed scene, the captions, and everything together.
 * scripts/render-previews.mjs renders them for every candidate and puts them side by side.
 */

export type PreviewProps = {candidate?: Candidate | null};

/** The candidate's theme (resolved, validated) and brief; defaults to the committed theme. */
export const resolveCandidate = (c: Candidate | null | undefined): {theme: Theme; brief: PreviewBrief} => {
  if (!c) return {theme: THEME, brief: DEFAULT_PREVIEW};
  return {theme: resolveTheme(c.theme, PRESETS, 'candidate'), brief: {...DEFAULT_PREVIEW, ...c.preview}};
};

const asOutfit = (o: unknown) => o as Outfit;

// ---------------------------------------------------------------- poses

/** Hand positions for a few readable gestures, from the theme's rig (so they fit every body). */
const gesture = (name: 'wave' | 'point' | 'shrug' | 'hold' | 'rest' | 'think', side: 1 | -1 = 1, holds?: string): [StickHand | null, StickHand | null] => {
  const r = rigFor();
  const sx = r.shoulderX;
  const sy = r.shoulderY;
  const a = r.arm;
  const H = (x: number, y: number, extra: Partial<StickHand> = {}): StickHand => ({x, y, ...extra});
  const prop = holds && holds in PROP ? (holds as PropType) : undefined;
  let main: StickHand | null = null;
  let other: StickHand | null = null;
  switch (name) {
    case 'wave':
      main = H(sx + a * 0.9, r.headCY - 4, {angle: -20});
      break;
    case 'point':
      main = H(sx + a * 1.15, sy - a * 0.35, {angle: -25});
      break;
    case 'shrug':
      main = H(sx + a * 1.0, sy - 8);
      other = H(-(sx + a * 1.0), sy - 8);
      break;
    case 'think':
      main = H(sx * 0.6 + 8, r.headBot + 26);
      other = H(-sx * 0.5, sy + a * 1.0);
      break;
    case 'hold':
      main = H(sx + a * 0.55, sy + a * 0.95, {holds: prop, angle: -10});
      break;
    default:
      return [null, null];
  }
  const flip = (h: StickHand | null) => (h ? {...h, x: -h.x, flip: !h.flip, angle: h.angle !== undefined ? 180 - h.angle : undefined} : null);
  // side 1: main hand is the screen-right hand
  return side === 1 ? [other, main] : [flip(main), flip(other)];
};

// ---------------------------------------------------------------- Preview-Character

/** The cast lined up, then the lead in four expressions and poses. Plain backdrop, no set. */
export const PreviewCharacterInner: React.FC<{brief: PreviewBrief}> = ({brief}) => {
  const t = useTheme();
  const fr = useFrameSize();
  const p = t.palette;
  const wide = fr.w > fr.h;
  const cast = brief.cast.slice(0, 3);
  const lead = cast[0];
  // row 1: the cast; row 2: the lead acting
  const k1 = wide ? 1.15 : 1.4;
  const k2 = wide ? 0.88 : 0.86;
  const y1 = wide ? fr.h * 0.48 : fr.h * 0.5;
  const y2 = wide ? fr.h * 0.93 : fr.h * 0.86;
  const castX = (i: number) => (wide ? fr.w * (0.1 + i * 0.13) : fr.w * (0.2 + i * 0.3));
  const acts: {expr: StickExpr; g: Parameters<typeof gesture>[0]; facing: number; tilt: number}[] = [
    // the held prop and the point reach to screen right, into the gap before the next figure; the shrug (both
    // hands, symmetric) goes last so nothing leaves the frame on the right
    {expr: 'worried', g: 'hold', facing: 0.2, tilt: 5},
    {expr: 'happy', g: 'wave', facing: 0.2, tilt: -4},
    {expr: 'smug', g: 'point', facing: 0.4, tilt: -6},
    {expr: 'shocked', g: 'shrug', facing: 0, tilt: 3},
  ];
  const actX = (i: number) => (wide ? fr.w * (0.56 + (i % 2) * 0.22) : fr.w * (0.11 + i * 0.25));
  const actY = (i: number) => (wide ? (i < 2 ? fr.h * 0.48 : fr.h * 0.93) : y2);
  return (
    <AbsoluteFill style={{background: `linear-gradient(${p.skyTop}, ${mix(p.skyBottom, p.paper, 0.3)})`}}>
      <Layer2D>
        <rect x={0} y={y1} width={wide ? fr.w * 0.46 : fr.w} height={fr.h - y1} fill={mix(p.ground, p.paper, 0.35)} />
        {!wide ? <rect x={0} y={y2} width={fr.w} height={fr.h - y2} fill={mix(p.ground, p.paper, 0.2)} /> : null}
        {wide ? <rect x={fr.w * 0.46} y={0} width={fr.w * 0.54} height={fr.h} fill={mix(p.skyBottom, p.paper, 0.55)} /> : null}
        {cast.map((c, i) => (
          <g key={i}>
            <ellipse cx={castX(i)} cy={y1 + 4} rx={70 * k1} ry={12 * k1} fill={p.shadow} opacity={0.22} />
            <StickFigure
              id={`pc-cast-${i}`}
              outfit={asOutfit(c.outfit)}
              placement={{x: castX(i), y: y1, k: k1}}
              pose={{facing: i === 0 ? 0.15 : i === 1 ? -0.2 : 0.3, expr: i === 0 ? 'happy' : i === 1 ? 'calm' : 'neutral', hands: i === 1 && c.holds ? gesture('hold', -1, c.holds) : undefined}}
            />
          </g>
        ))}
        {acts.map((a, i) => (
          <g key={`a${i}`}>
            <ellipse cx={actX(i)} cy={actY(i) + 3} rx={60 * k2} ry={10 * k2} fill={p.shadow} opacity={0.22} />
            <StickFigure
              id={`pc-act-${i}`}
              outfit={asOutfit(lead.outfit)}
              placement={{x: actX(i), y: actY(i), k: k2}}
              pose={{expr: a.expr, facing: a.facing, headTilt: a.tilt, lean: a.g === 'point' ? 4 : 0, browL: a.expr === 'smug' ? 6 : 0, hands: gesture(a.g, 1, lead.holds ?? 'mug'), talk: a.expr === 'happy' ? 0 : undefined}}
            />
          </g>
        ))}
      </Layer2D>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Preview-Scene / Preview-Frame

const HOLD_DEFAULT = 'mug';

/**
 * Where things go in a preview, so the dressed set reads at a glance: the camera is a little higher than in a
 * shot and looks down, people stand 35 to 50% of the frame tall, wall pieces hang above their heads and fully in
 * frame, standing props go to the left and right edges (never straight behind a head), the first table-like
 * prop stands between the two leads with the third person behind it, and
 * whatever does not fit is left out. Screen positions are fractions of the half-width seen at each depth.
 */
type PreviewLayout = {props: PreviewProp[]; spots: V3[]; cam: {from: CamPose; to: CamPose}; armsOk?: boolean};

const layoutAt = (brief: PreviewBrief, t: Theme, camZ: number): PreviewLayout => {
  const wide = t.format.width > t.format.height;
  const aspect = t.format.width / t.format.height;
  const fov = wide ? 30 : 48;
  const camY = wide ? 1.0 : 1.05;
  const tanH = Math.tan(((fov / 2) * Math.PI) / 180) * aspect;
  const half = (z: number) => (camZ - z) * tanH; // world half-width seen at depth z
  const atFrac = (f: number, z: number) => +(f * half(z)).toFixed(3);
  const items = brief.props.map((p) => (typeof p === 'string' ? {kind: p} : {...p})) as {kind: string; x?: number; z?: number; label?: string; color?: string; scale?: number; rotY?: number}[];
  const slotOf = (k: string) => (KIT as Record<string, KitEntry>)[k]?.slot;
  const out: PreviewProp[] = [];
  const WALL_Z = brief.set === 'street' ? -2.0 : brief.set === 'stage' ? -1.7 : -1.9;
  // wall pieces and openings: above heads, wholly inside the frame (largest first gets the centre-most slot)
  const wallFr = wide ? [0, -0.5, 0.5, -0.8, 0.8] : [0, -0.55, 0.55];
  const wallItems = items.filter((i) => slotOf(i.kind) === 'wall' || slotOf(i.kind) === 'opening');
  const byWidth = [...wallItems].sort((a, b) => ((KIT as Record<string, KitEntry>)[b.kind].box[0] - (KIT as Record<string, KitEntry>)[a.kind].box[0]));
  const usedWall: {f: number; w: number}[] = [];
  for (const it of byWidth) {
    // the stage hangs boards and screens 1.25 x bigger
    const grow = brief.set === 'stage' && (it.kind === 'board' || it.kind === 'screen') ? 1.25 : 1;
    const w = (KIT as Record<string, KitEntry>)[it.kind].box[0] * (it.scale ?? 1) * grow;
    const lim = half(WALL_Z) * 0.94 - w / 2;
    // never overlapping another wall piece: edge to edge at least 0.12 apart (they may hang at different heights
    // once fitted to the frame, so overlap is judged across, not by height); no room: the smaller one is left out
    const f = wallFr.find(
      (fr) => !usedWall.some((u) => u.f === fr) && Math.abs(fr * half(WALL_Z)) <= lim && usedWall.every((u) => Math.abs((u.f - fr) * half(WALL_Z)) >= (w + u.w) / 2 + 0.12),
    );
    if (f === undefined) continue; // no room: leave it out rather than crop it
    usedWall.push({f, w});
    // hang it with its bottom above the tallest head (and hat) so it never sits behind a face
    const h = (KIT as Record<string, KitEntry>)[it.kind].box[1] * (it.scale ?? 1) * grow;
    out.push({...it, x: atFrac(f, WALL_Z), z: WALL_Z, ...(slotOf(it.kind) === 'wall' ? {y: +(1.34 + h / 2).toFixed(3)} : {})});
  }
  // the first table-like prop between the leads; the third person stands behind it
  const mids = items.filter((i) => slotOf(i.kind) === 'mid');
  const big = mids.find((i) => (KIT as Record<string, KitEntry>)[i.kind].occludes);
  const midZ = wide ? -0.6 : -0.75;
  let third: V3 = [0, 0, -1.0];
  if (big) {
    out.push({...big, x: 0, z: midZ});
    third = [0, 0, midZ - (KIT as Record<string, KitEntry>)[big.kind].box[2] / 2 - 0.28];
  }
  // standing props: the left and right edges, two depths each
  const backZ = WALL_Z + 0.42;
  const edges: [number, number][] = [[-0.86, backZ], [0.86, backZ], [-0.92, midZ - 0.15], [0.92, midZ - 0.15]];
  // tall ones to the back edges, shorter ones beside the table (props in front of people would hide their feet)
  const rest = [...items.filter((i) => slotOf(i.kind) === 'back'), ...mids.filter((i) => i !== big)].sort(
    (a, b) => (KIT as Record<string, KitEntry>)[b.kind].box[1] - (KIT as Record<string, KitEntry>)[a.kind].box[1],
  );
  for (const it of rest) {
    const k = (KIT as Record<string, KitEntry>)[it.kind];
    const small = k.box[1] <= 0.5 && k.box[0] <= 0.5;
    const spot = edges.shift();
    if (!spot) continue;
    const [f, z] = spot;
    // keep the whole prop on screen: pull it in by half its width
    const x = Math.sign(f) * Math.max(0, Math.abs(f) * half(z) - (k.box[0] * (it.scale ?? 1)) / 2 + 0.06);
    out.push({...it, x: +x.toFixed(3), z, rotY: it.rotY ?? (small ? 0 : -Math.sign(f) * 0.25)});
  }
  // floor, far and sky pieces keep their set slots
  out.push(...items.filter((i) => ['floor', 'far', 'sky'].includes(slotOf(i.kind) ?? '')));
  // the two leads: apart enough for their heads, close enough that the lead's pointing hand and the second's
  // held prop stay inside the frame (reach from the rig, in world units)
  const rg = rigFor(t);
  const reach = Math.max(rg.shoulderX + rg.arm * 1.15 + 30, rg.shoulderX + rg.arm * 0.55 + 110) / 300;
  const room = half(0.15) * 0.95 - reach;
  const minS = (rg.headW / 300) * 0.64; // heads at least a quarter head apart
  const s = Math.max(minS, Math.min(wide ? 0.62 : 0.38, room));
  const armsOk = room >= minS;
  const spots: V3[] = [[-s, 0, 0.15], [s, 0, 0.05], third];
  const look: V3 = [0, wide ? 0.62 : 0.52, -0.6];
  return {
    props: out,
    spots,
    armsOk,
    cam: {
      from: {pos: [-0.08, camY, camZ], look, fov, roll: -0.8},
      to: {pos: [0.08, camY - 0.03, camZ - 0.3], look: [0.04, look[1] + 0.02, look[2]], fov, roll: 0.6},
    },
  };
};

/**
 * The preview layout, framed so the soles of the front characters sit clearly above the top of the caption
 * block (from theme.captions: position, size, box, line height, the actual chunk shown), at every point of the
 * push. The camera tilts to put the feet there; if that would push a wall piece out of the top of the frame,
 * the camera backs off a step (characters stay 35 to 50% of the frame height) and tries again.
 */
const previewLayout = (brief: PreviewBrief, t: Theme, captionText: string): PreviewLayout => {
  const wide = t.format.width > t.format.height;
  const frame = {w: t.format.width, h: t.format.height};
  const capTop = captionBlock(captionText, t).top;
  const feetMax = capTop - 0.025 * frame.h; // lowest allowed sole, frame px
  const topMin = 0.02 * frame.h; // highest allowed top of a wall piece
  const base = wide ? 4.6 : 3.4;
  const stage = brief.set === 'stage';
  // wall pieces: as high as they hang by default, lowered until their top is inside the frame at every point of
  // the push; one that would have to hang lower than 1.0 (or below the stage's fixed height) is left out
  const fitWall = (lay: PreviewLayout, cams: CamPose[]): {props: PreviewProp[]; dropped: number} => {
    const topAt = (p: Exclude<PreviewProp, string>, cy: number) => {
      const kb = (KIT as Record<string, KitEntry>)[p.kind].box;
      const grow = stage && (p.kind === 'board' || p.kind === 'screen') ? 1.25 : 1;
      return Math.min(...cams.map((c) => project(makeCamera(c, frame), [p.x ?? 0, cy + (kb[1] * (p.scale ?? 1) * grow) / 2 + 0.04, p.z ?? 0]).y));
    };
    const props: PreviewProp[] = [];
    let dropped = 0;
    for (const p of lay.props) {
      if (typeof p === 'string' || !((p.y ?? 0) > 0)) {
        props.push(p);
        continue;
      }
      const staged = stage && (p.kind === 'board' || p.kind === 'screen');
      const h = (KIT as Record<string, KitEntry>)[p.kind].box[1] * (p.scale ?? 1) * (staged ? 1.25 : 1);
      const minY = staged ? Math.max(1.55, p.y!) : 1.0 + h / 2;
      let y = p.y!;
      if (topAt(p, y) < topMin) {
        let lo = minY;
        let hi = y;
        if (topAt(p, lo) < topMin) {
          dropped++;
          continue; // cannot fit: leave it out rather than crop it
        }
        for (let i = 0; i < 30; i++) {
          const m = (lo + hi) / 2;
          if (topAt(p, m) < topMin) hi = m;
          else lo = m;
        }
        y = +lo.toFixed(3);
      }
      props.push({...p, y});
    }
    return {props, dropped};
  };
  type Try = {out: PreviewLayout; sizeOk: boolean; headOk: boolean; bigEnough: boolean; dropped: number; armsOk: boolean};
  const tries: Try[] = [];
  for (const k of [1, 1.06, 1.12, 1.19, 1.27, 1.36, 1.46, 1.58]) {
    const lay = layoutAt(brief, t, base * k);
    const front = lay.spots.slice(0, Math.min(2, brief.cast.length));
    const poses = [lay.cam.from, lay.cam.to];
    const shift = (dy: number) => poses.map((p) => ({...p, look: [p.look[0], p.look[1] + dy, p.look[2]] as V3}));
    // lowest sole on screen over the push (hops and squash are covered by the gap)
    const lowest = (dy: number) => Math.max(...shift(dy).flatMap((p) => front.map((f) => project(makeCamera(p, frame), f).y)));
    // raising the look point moves the world down the frame: bisect for the tilt that puts the soles at feetMax
    let lo = -2;
    let hi = 2;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (lowest(mid) > feetMax) hi = mid;
      else lo = mid;
    }
    const cams = shift(lo);
    const scr = (c: CamPose, p: V3) => project(makeCamera(c, frame), p).y;
    const sizes = cams.flatMap((c) => front.map((f) => (scr(c, f) - scr(c, [f[0], CHAR_H, f[2]])) / frame.h));
    // a hat or bun reaches about 1.3 character heights: keep it inside the frame
    const hatTop = Math.min(...cams.flatMap((c) => lay.spots.map((f) => scr(c, [f[0], CHAR_H * 1.3, f[2]]))));
    const wall = fitWall(lay, cams);
    tries.push({
      out: {...lay, props: wall.props, cam: {from: cams[0], to: cams[1]}},
      sizeOk: Math.max(...sizes) <= 0.5,
      headOk: hatTop >= topMin,
      bigEnough: Math.min(...sizes) >= 0.35,
      dropped: wall.dropped,
      armsOk: lay.armsOk !== false,
    });
  }
  // best: 35..50% tall, heads in frame, every wall piece fits; then the same allowing smaller people (a caption
  // placed high leaves less room); then the first with heads in frame
  const pick =
    tries.find((x) => x.sizeOk && x.headOk && x.bigEnough && x.armsOk && x.dropped === 0) ??
    tries.find((x) => x.sizeOk && x.headOk && x.bigEnough && x.armsOk) ??
    tries.find((x) => x.sizeOk && x.headOk && x.bigEnough) ??
    tries.find((x) => x.sizeOk && x.headOk && x.dropped === 0) ??
    tries.find((x) => x.headOk) ??
    tries[tries.length - 1];
  return pick.out;
};

/** The caption chunk (theme.captions.wordsPerCaption words) of `line` that contains `key`. */
export const chunkWith = (line: string, key: string | undefined, per: number): string => {
  const words = line.split(' ').filter(Boolean);
  const n = Math.max(1, per);
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  const ki = key ? words.findIndex((w) => norm(w) === norm(key)) : -1;
  const at = ki < 0 ? 0 : ki;
  const from = Math.max(0, Math.min(at - Math.floor((n - 1) / 2), words.length - n));
  return words.slice(from, from + n).join(' ');
};

/** The dressed set with the cast acting: a push in, the lead gestures, the second reacts. */
export const PreviewSceneInner: React.FC<{brief: PreviewBrief; captions: boolean}> = ({brief, captions}) => {
  const frame = useCurrentFrame();
  const t = useTheme();
  // the caption chunk a real video would show, the one holding the key word (the scene board frames for it too, so
  // Preview-Scene and Preview-Frame match)
  const text = chunkWith(brief.captionLine, brief.highlightWord, t.captions.wordsPerCaption);
  const lay = useMemo(() => previewLayout(brief, t, text), [brief, t, text]);
  const set = useSet(brief.set, lay.props, t);
  const d = 90;
  const pose = drift(camMove(frame, lay.cam.from, lay.cam.to, -4, d + 4, ease.inOut), frame, 5, 0.006);
  const cast = brief.cast.slice(0, 3);
  // lead: anticipation (dip), then a point that overshoots and settles
  const up = track(frame, [[8, 0], [16, -0.15, ease.out], [30, 1.08, ease.out], [38, 1, ease.inOut]]);
  const stretch = 1 + track(frame, [[8, 0], [16, -0.06], [26, 0.06], [36, 0]]);
  const r = rigFor(t);
  const rest = gesture('rest');
  // the lead points up and out to screen left, away from the second person's face
  const pt = gesture('point', -1);
  const leadHands: StickPose['hands'] =
    up <= 0
      ? rest
      : [
          {
            x: -(r.shoulderX + 26) + (pt[0]!.x + r.shoulderX + 26) * up,
            y: r.shoulderY + 92 * (1 - up) + (pt[0]!.y - 40 - r.shoulderY) * up,
            angle: 180 + 18 * up,
            flip: true,
          },
          null,
        ];
  const react = prog(frame, 30, 40, ease.out);
  const people = cast.map((c, i) => {
    const at = lay.spots[i];
    if (i === 0)
      return {
        id: 'lead',
        outfit: asOutfit(c.outfit),
        at,
        pose: {facing: 0.3, expr: (frame < 30 ? 'neutral' : 'happy') as StickExpr, stretch, lean: -up * 3, headTilt: 4 * up, talk: frame > 34 ? Math.abs(Math.sin(frame * 0.6)) * 0.7 : 0, blink: blinks(frame, [22, 70]), hands: leadHands},
      };
    if (i === 1)
      return {
        id: 'second',
        outfit: asOutfit(c.outfit),
        at,
        pose: {
          facing: -0.35,
          expr: (frame < 32 ? 'calm' : 'shocked') as StickExpr,
          lift: 14 * Math.sin(Math.min(1, react) * Math.PI),
          stretch: 1 + 0.07 * Math.sin(Math.min(1, react) * Math.PI),
          headTilt: 6 * react,
          browL: 6 * react,
          browR: 6 * react,
          blink: blinks(frame, [12, 64]),
          // holds the prop out on the far (screen-right) side, clear of the lead
          hands: gesture('hold', 1, c.holds ?? HOLD_DEFAULT),
        },
      };
    return {id: 'third', outfit: asOutfit(c.outfit), at, occlude: 'body' as const, pose: {facing: -0.1, expr: 'smug' as StickExpr, headTilt: sway(frame, 4, 50) * 4, blink: blinks(frame, [40])}};
  });
  const caps = captions ? [{text, startFrame: 12, endFrame: 999, highlight: brief.highlightWord ? [brief.highlightWord] : []}] : undefined;
  return (
    <Scene
      id="pv"
      pose={pose}
      set={(shadows) => (
        <SetView set={set}>
          {shadows}
        </SetView>
      )}
      people={people}
      occluders={set.occluders}
      captions={caps}
    />
  );
};

// ---------------------------------------------------------------- Preview-Captions

/** The three caption cases over a mid-tone background: plain, with a key word, with a number. */
export const PreviewCaptionsInner: React.FC<{brief: PreviewBrief}> = ({brief}) => {
  const t = useTheme();
  const fr = useFrameSize();
  const p = t.palette;
  const words = brief.captionLine.split(' ').filter(Boolean);
  const n = Math.max(2, t.captions.wordsPerCaption);
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  const key = brief.highlightWord ?? words[words.length - 1];
  const ki = Math.max(0, words.findIndex((w) => norm(w) === norm(key)));
  // the key-word sample: a caption-sized window of the line that contains the key word
  const keyLine = chunkWith(brief.captionLine, key, n);
  // the plain sample: a window without the key word when the line is long enough
  const plain = (ki >= n ? words.slice(0, n) : words.slice(Math.min(ki + 1, Math.max(0, words.length - n)), Math.min(ki + 1, Math.max(0, words.length - n)) + n)).join(' ') || words.slice(0, n).join(' ');
  const numberLine = brief.numberLine ?? 'Only 3 steps';
  const num = numberLine.split(' ').filter((w) => /\d/.test(w));
  return (
    <AbsoluteFill style={{background: `linear-gradient(160deg, ${mix(p.skyBottom, p.ground, 0.5)}, ${mix(p.ground, p.metal, 0.5)} 60%, ${mix(p.wall, p.dark, 0.35)})`}}>
      <Layer2D>
        {/* soft shapes so contrast is judged against detail, not a flat colour */}
        <circle cx={fr.w * 0.2} cy={fr.h * 0.3} r={fr.w * 0.25} fill={p.paper} opacity={0.25} />
        <circle cx={fr.w * 0.85} cy={fr.h * 0.62} r={fr.w * 0.3} fill={p.dark} opacity={0.2} />
        <rect x={0} y={fr.h * 0.78} width={fr.w} height={fr.h * 0.22} fill={p.ground} opacity={0.5} />
      </Layer2D>
      <CaptionView text={plain} age={30} y={fr.h * 0.25} />
      <CaptionView text={keyLine} highlight={[key]} age={30} y={fr.h * 0.5} />
      <CaptionView text={numberLine} highlight={t.captions.numbersHighlight ? num : []} age={30} y={fr.h * 0.75} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- compositions (each takes {candidate})

const withTheme = (Inner: React.FC<{brief: PreviewBrief}>): React.FC<PreviewProps> => {
  const C: React.FC<PreviewProps> = ({candidate}) => {
    const {theme, brief} = resolveCandidate(candidate);
    return (
      <ThemeProvider theme={theme}>
        <Inner brief={brief} />
      </ThemeProvider>
    );
  };
  return C;
};

export const PreviewCharacter = withTheme(PreviewCharacterInner);
export const PreviewScene = withTheme(({brief}) => <PreviewSceneInner brief={brief} captions={false} />);
export const PreviewCaptions = withTheme(PreviewCaptionsInner);
export const PreviewFrame = withTheme(({brief}) => <PreviewSceneInner brief={brief} captions />);

/** A neutral label strip for the comparison boards (no theme). */
export const BoardLabel: React.FC<{text: string; sub?: string}> = ({text, sub}) => (
  <AbsoluteFill style={{background: '#26272b', color: '#f4f4f4', fontFamily: 'Helvetica, Arial, sans-serif', alignItems: 'center', justifyContent: 'center', flexDirection: 'column'}}>
    <div style={{fontSize: 64, fontWeight: 700, letterSpacing: 2}}>{text}</div>
    {sub ? <div style={{fontSize: 30, opacity: 0.7, marginTop: 6}}>{sub}</div> : null}
  </AbsoluteFill>
);

