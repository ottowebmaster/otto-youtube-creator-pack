import React from 'react';
import {AbsoluteFill, Easing} from 'remotion';
import {FrameSize, VERTICAL, useFrameSize} from './frame';
import {clamp, ease, lerp, noise1, rand} from './motion';
import {currentTheme, ink, mix} from '../theme';

/**
 * Transition library (references/engine.md, Transitions). A transition describes how we ARRIVE at a shot: it lives on
 * the incoming shot. The incoming shot always starts on its line's first frame; the outgoing shot keeps
 * running underneath for `joinLength(spec)` frames. `ShotSequence` (Shot.tsx) does the timing and asks
 * this file for per-layer styles (`layerFx`) and the graphics drawn over both shots (`JoinOverlay`).
 *
 * Directions:
 *  - whip / push: the way the CAMERA travels. "whip right" pans right, so the picture slides left and the
 *    new shot enters from the right. "push down" sinks: the new shot comes up from below.
 *  - wipe: the way the SHAPE travels across the lens. "left to right" = right. The new shot is uncovered
 *    behind it.
 * Focus points are fractions of the frame: {x: 0.5, y: 0.45} is just above centre.
 */

export type TransitionType = 'cut' | 'smash' | 'match' | 'whip' | 'push' | 'wipe' | 'zoom' | 'iris' | 'dissolve';
export type Direction = 'left' | 'right' | 'up' | 'down';
export type WipeShape = 'brush' | 'roller' | 'water' | 'soft';
export type Focus = {x: number; y: number};

export type TransitionSpec = {
  type: TransitionType;
  /** whip, push: camera travel. wipe: shape travel. */
  direction?: Direction;
  /** frames; clamped to the allowed range for the type */
  duration?: number;
  /** zoom, iris: point in the frame (0..1, 0..1) */
  focus?: Focus;
  /** wipe only */
  shape?: WipeShape;
  /** wipe only: paint / water colour */
  color?: string;
  /** iris only: 'in' opens the new shot from the focus point; 'out' closes the old shot down to it */
  mode?: 'in' | 'out';
  /** smash only */
  style?: 'shake' | 'flash';
};

/** [min, max, default] frames, references/engine.md, Transitions. */
export const TRANSITION_FRAMES: Record<TransitionType, [number, number, number]> = {
  cut: [0, 0, 0],
  smash: [1, 2, 2],
  match: [0, 4, 3],
  whip: [5, 7, 6],
  push: [6, 8, 7],
  wipe: [6, 10, 8],
  zoom: [6, 8, 7],
  iris: [6, 8, 7],
  dissolve: [8, 12, 10],
};

const DEFAULT_DIR: Record<string, Direction> = {whip: 'right', push: 'left', brush: 'right', soft: 'right', roller: 'down', water: 'down'};
export const DEFAULT_FOCUS: Focus = {x: 0.5, y: 0.45};
/** Theme colours used by the joins: lines are the character outline colour, flashes are the paper colour. */
const pal = () => currentTheme().palette;

/** Frames the effect runs on the incoming shot. */
export const effectLength = (s: TransitionSpec) => {
  const [lo, hi, def] = TRANSITION_FRAMES[s.type];
  return Math.round(clamp(s.duration ?? def, lo, hi));
};
/** Frames the outgoing shot keeps running underneath the incoming one (0 for cuts and smashes). */
export const joinLength = (s: TransitionSpec) => (s.type === 'cut' || s.type === 'smash' ? 0 : effectLength(s));

const dirOf = (s: TransitionSpec): Direction => s.direction ?? DEFAULT_DIR[s.type === 'wipe' ? s.shape ?? 'soft' : s.type] ?? 'right';

// ---------------------------------------------------------------- parsing shots.json phrases

/** Colour words in a wipe phrase: theme roles first, then a few plain colours. */
const COLOURS: Record<string, () => string> = {
  black: () => pal().dark,
  navy: () => pal().dark,
  dark: () => pal().dark,
  white: () => pal().paper,
  cream: () => pal().paper,
  paper: () => pal().paper,
  yellow: () => pal().highlight,
  gold: () => pal().highlight,
  highlight: () => pal().highlight,
  hero: () => pal().hero1,
  rival: () => pal().rival1,
  sky: () => pal().skyTop,
  ground: () => pal().ground,
  teal: () => '#1fa38a',
  green: () => '#3f9a4a',
  blue: () => '#2f6fe0',
  red: () => '#e04a4a',
  orange: () => '#f29032',
  grey: () => '#8f8f9f',
  gray: () => '#8f8f9f',
};
const DIR_WORD: Record<string, Direction> = {left: 'left', right: 'right', up: 'up', down: 'down', top: 'up', bottom: 'down'};

/**
 * Turns a shots.json `transition` phrase into a spec. The first word is the type ("none" = cut).
 * Picked up from the rest of the phrase: a direction (left/right/up/down, or "X to Y" which means Y),
 * "iris out" / "closing", a wipe shape (brush/stroke, roller, water/wave/splash/waterline, else soft),
 * a colour word or #hex, "N frames", and "flash" for a smash. Focus points cannot be phrased: set
 * `focus` in the episode code. Throws on an unknown type so a typo never silently becomes a cut.
 */
export const parseTransition = (phrase: string | undefined | null): TransitionSpec => {
  const s = (phrase ?? '').trim().toLowerCase();
  if (!s || s === 'none') return {type: 'cut'};
  const head = s.split(/[\s:,.;]+/)[0];
  const type = (head === 'hard' ? 'cut' : head) as TransitionType;
  if (!(type in TRANSITION_FRAMES)) throw new Error(`Unknown transition "${phrase}" (first word must be one of ${Object.keys(TRANSITION_FRAMES).join(', ')})`);
  const spec: TransitionSpec = {type};

  const fromTo = s.match(/\b(left|right|top|bottom|up|down)\s+to\s+(?:the\s+)?(left|right|top|bottom|up|down)\b/);
  const one = s.match(/\b(left|right|up|down)\b/);
  if (fromTo) spec.direction = DIR_WORD[fromTo[2]];
  else if (one) spec.direction = DIR_WORD[one[1]];

  const frames = s.match(/(\d+)\s*-?\s*frames?\b/);
  if (frames) spec.duration = Number(frames[1]);

  if (type === 'iris') spec.mode = /\biris\s+out\b|\bclos/.test(s) ? 'out' : 'in';
  if (type === 'smash' && /flash|white|light/.test(s)) spec.style = 'flash';
  if (type === 'wipe') {
    spec.shape = /roller/.test(s) ? 'roller' : /brush|stroke/.test(s) ? 'brush' : /water|wave|splash|tide|surf/.test(s) ? 'water' : 'soft';
    const hex = s.match(/#[0-9a-f]{6}\b/);
    const word = Object.keys(COLOURS).find((c) => new RegExp(`\\b${c}\\b`).test(s));
    if (hex) spec.color = hex[0];
    else if (word) spec.color = COLOURS[word]();
  }
  return spec;
};

// ---------------------------------------------------------------- per-layer styles

export type LayerFx = {
  style: React.CSSProperties;
  /** svg <defs> this layer's filter needs */
  defs?: React.ReactNode;
  /** the shot's own TiltShift is hidden; ShotSequence draws one lens over both shots instead */
  lensOff?: boolean;
  /** draw this layer above the other shot (iris out) */
  onTop?: boolean;
};

/** Set by ShotSequence while a shot is moving in a join; TiltShift draws nothing when true. */
export const LensOff = React.createContext(false);

/** Transitions whose layers move or scale: one shared lens over the pair so blur and vignette never double. */
export const sharesLens = (s: TransitionSpec) => s.type === 'whip' || s.type === 'push' || s.type === 'zoom';

const inOutQuart = Easing.inOut(Easing.poly(4));

/** unit vector the PICTURE moves in, for a camera travelling in `d` */
const pictureVec = (d: Direction) => ({left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1]})[d] as [number, number];

const motionBlur = (id: string, horizontal: boolean, sigma: number) => (
  <svg width={0} height={0} style={{position: 'absolute'}}>
    <defs>
      {/* region = the frame itself, edges duplicated: no dark fringe at the frame edge */}
      <filter id={id} x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={horizontal ? `${sigma} 0` : `0 ${sigma}`} edgeMode="duplicate" />
      </filter>
    </defs>
  </svg>
);

/**
 * Directional motion blur over BOTH shots of a whip or push, applied by ShotSequence to the layer that
 * holds all shots, so the blur runs across the seam instead of fading each edge to the background.
 */
export const groupFx = (spec: TransitionSpec, t: number): {filter?: string; defs?: React.ReactNode} => {
  if (spec.type !== 'whip' && spec.type !== 'push') return {};
  const d = dirOf(spec);
  const sigma = (spec.type === 'whip' ? 70 : 10) * Math.sin(Math.PI * t);
  if (sigma < 0.5) return {};
  return {filter: 'url(#tx-group-mb)', defs: motionBlur('tx-group-mb', d === 'left' || d === 'right', sigma)};
};

/**
 * Style for one shot layer during a join. `role` is which side of the join this shot is on, `t` runs
 * (0,1) over the join (never exactly 0 or 1, so the first and last frames already show movement).
 */
export const layerFx = (spec: TransitionSpec, role: 'in' | 'out', t: number, uid: string, fr: FrameSize = VERTICAL): LayerFx => {
  const {w: W, h: H} = fr;
  const fx = spec.focus ?? DEFAULT_FOCUS;
  const origin = `${fx.x * W}px ${fx.y * H}px`;
  switch (spec.type) {
    case 'cut':
      return {style: {}};
    case 'smash': {
      if (role === 'out') return {style: {}};
      if ((spec.style ?? 'shake') === 'flash') return {style: {}};
      // frame 1: knocked one way and punched in; frame 2: back the other way, half as far; then rest.
      // The overscale always exceeds the offset, so no frame edge shows.
      const n = effectLength(spec);
      const k = Math.round(t * (n + 1)) - 1;
      const hit = n === 1 || k === 0 ? {x: 18, y: -12, s: 1.03} : {x: -9, y: 6, s: 1.015};
      return {style: {transform: `translate(${hit.x}px, ${hit.y}px) scale(${hit.s})`, transformOrigin: '50% 45%'}};
    }
    case 'match':
    case 'dissolve':
      return {style: role === 'in' ? {opacity: ease.inOut(t)} : {}};
    case 'whip':
    case 'push': {
      const d = dirOf(spec);
      const [vx, vy] = pictureVec(d);
      const L = vx !== 0 ? W : H;
      const whip = spec.type === 'whip';
      const p = whip ? inOutQuart(t) : ease.inOut(t);
      if (role === 'in') {
        const off = -(1 - p) * L;
        return {
          style: {
            transform: `translate(${vx * off}px, ${vy * off}px)`,
            boxShadow: whip ? undefined : `0 0 70px 14px rgba(0,0,0,${0.4 * Math.sin(Math.PI * t)})`,
          },
          lensOff: true,
        };
      }
      // outgoing: a whip keeps pace with the new shot (they abut, and one blur runs across both);
      // a push shoves it out slower and dims it, so the new shot visibly slides over
      const off = whip ? p * L : p * L * 0.45;
      return {
        style: {transform: `translate(${vx * off}px, ${vy * off}px)`, filter: whip ? undefined : `brightness(${1 - 0.3 * p})`},
        lensOff: true,
      };
    }
    case 'zoom': {
      // One picture at a time. First half: the old shot rushes toward the focus point, blurring hard.
      // At the point of greatest blur it is swapped for the new shot, which arrives oversized and just as
      // blurred, then settles to its framing as the blur clears. No crossfade.
      if (t < 0.5) {
        if (role === 'in') return {style: {opacity: 0}, lensOff: true};
        const u = t / 0.5;
        return {style: {transform: `scale(${1 + 2.6 * Math.pow(u, 1.6)})`, transformOrigin: origin, filter: `blur(${ZOOM_BLUR * Math.pow(u, 1.4)}px)`}, lensOff: true};
      }
      if (role === 'out') return {style: {opacity: 0}, lensOff: true};
      const u = (t - 0.5) / 0.5;
      return {
        style: {transform: `scale(${lerp(1.6, 1, ease.out(u))})`, transformOrigin: origin, filter: `blur(${ZOOM_BLUR * Math.pow(1 - u, 1.6)}px)`},
        lensOff: true,
      };
    }
    case 'iris': {
      const mode = spec.mode ?? 'in';
      const r = irisRadius(spec, t, fr);
      const clip = `circle(${r}px at ${fx.x * W}px ${fx.y * H}px)`;
      if (mode === 'in') return role === 'in' ? {style: {clipPath: clip}} : {style: {filter: `brightness(${1 - 0.35 * ease.out(t)})`}};
      return role === 'out' ? {style: {clipPath: clip}, onTop: true} : {style: {filter: `brightness(${0.65 + 0.35 * ease.in(t)})`}};
    }
    case 'wipe': {
      if (role === 'out') return {style: {}};
      const g = wipeGeometry(spec, t, fr);
      if (g.shape === 'soft') {
        const to = {right: 'to right', left: 'to left', down: 'to bottom', up: 'to top'}[g.dir];
        const m = `linear-gradient(${to}, black ${g.pos - SOFT_FEATHER}px, transparent ${g.pos}px)`;
        return {style: {maskImage: m, WebkitMaskImage: m}};
      }
      return {style: {clipPath: `path('${g.revealPath}')`}};
    }
  }
};

const ZOOM_BLUR = 34;

const irisMax = (f: Focus, {w: W, h: H}: FrameSize) => Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - f.x * W, y - f.y * H))) + 30;
const irisRadius = (spec: TransitionSpec, t: number, fr: FrameSize = VERTICAL) => {
  const R = irisMax(spec.focus ?? DEFAULT_FOCUS, fr);
  return (spec.mode ?? 'in') === 'in' ? R * Math.pow(t, 1.45) : R * Math.pow(1 - t, 1.45);
};

// ---------------------------------------------------------------- wipe shapes

const SOFT_FEATHER = 50;
/** sample spacing along the edge, px */
const STEP = 8;

type WipeGeo = {
  shape: WipeShape;
  dir: Direction;
  /** travel-axis length and cross-axis length */
  L: number;
  C: number;
  /** soft only: gradient end position along travel */
  pos: number;
  /** edge between new shot and the shape, u as a function of v samples */
  trail: number[];
  /** leading edge of the shape */
  lead: number[];
  vs: number[];
  /** spacing of the vs samples (the roller samples finer, for its rounded drips) */
  step: number;
  revealPath: string;
  /** SVG transform that maps (u, v) to screen */
  matrix: string;
  p: number;
};

/** (u along travel, v across) to screen px */
const toScreen = (dir: Direction, u: number, v: number, {w: W, h: H}: FrameSize): [number, number] => {
  switch (dir) {
    case 'right':
      return [u, v];
    case 'left':
      return [W - u, v];
    case 'down':
      return [v, u];
    case 'up':
      return [v, H - u];
  }
};
const matrixFor = (dir: Direction, {w: W, h: H}: FrameSize): string =>
  ({right: 'matrix(1,0,0,1,0,0)', left: `matrix(-1,0,0,1,${W},0)`, down: 'matrix(0,1,1,0,0,0)', up: `matrix(0,-1,1,0,0,${H})`})[dir];

const BAND = {brush: 0.44, roller: 0, water: 0.36, soft: 0};
const ROLLER_R = 150;
/** wet paint left behind the roller before the next shot shows through */
const ROLLER_PAINT = 230;
/** where the roller's visible end sits, from the far side of the cross axis */
const ROLLER_END_INSET = 200;
const ROLLER_STEP = 3;

/** The roller's streaks and drips: centre (fraction of the cross axis), half width, length behind the edge. */
const ROLLER_DRIPS: {at: number; hw: number; len: number}[] = [
  {at: 0.08, hw: 30, len: 85},
  {at: 0.26, hw: 24, len: 230},
  {at: 0.42, hw: 36, len: 60},
  {at: 0.59, hw: 26, len: 170},
  {at: 0.75, hw: 32, len: 110},
  {at: 0.92, hw: 22, len: 250},
];
const DRIP_FILLET = 18;

/**
 * How far the paint reaches back past the wavy edge at v: tongues that taper to a soft round end
 * (profile (1 - (dv/hw)^2)^0.38) with small concave fillets where they leave the edge.
 */
const rollerDrips = (v: number, C: number) => {
  let d = 0;
  for (const k of ROLLER_DRIPS) {
    const dv = Math.abs(v - k.at * C);
    let e = 0;
    if (dv < k.hw) e = k.len * Math.pow(1 - (dv / k.hw) * (dv / k.hw), 0.38);
    if (dv < k.hw + DRIP_FILLET) {
      const x = Math.max(0, dv - k.hw + DRIP_FILLET * 0.5);
      const f = DRIP_FILLET - Math.sqrt(Math.max(0, DRIP_FILLET * DRIP_FILLET - (DRIP_FILLET - Math.min(DRIP_FILLET, x * 0.66)) ** 2));
      e = Math.max(e, Math.min(k.len, f));
    }
    d = Math.max(d, e);
  }
  return d;
};

export const wipeGeometry = (spec: TransitionSpec, t: number, fr: FrameSize = VERTICAL): WipeGeo => {
  const {w: W, h: H} = fr;
  const shape = spec.shape ?? 'soft';
  const dir = dirOf(spec);
  const horizontal = dir === 'left' || dir === 'right';
  const L = horizontal ? W : H;
  const C = horizontal ? H : W;
  // sine in-out: eased, but not so flat that the first and last frames of the join stand still
  const p = ease.inOutSine(t);
  if (shape === 'soft') {
    return {shape, dir, L, C, pos: lerp(0.12 * L, L + SOFT_FEATHER, p), trail: [], lead: [], vs: [], step: STEP, revealPath: '', matrix: matrixFor(dir, fr), p};
  }
  const B = BAND[shape] * Math.min(L, 1300);
  const slant = shape === 'brush' ? 0.16 * C : 0;
  const A = 90; // max edge roughness either side
  // the shape is already on screen on the first frame of the join, and clear of it by the last
  // (roller: P is the cylinder's axis; it ends far enough past the frame that the handle leaves with it)
  const P = shape === 'roller' ? lerp(0.12 * L, L + ROLLER_PAINT + 420, p) : lerp(0.22 * L, L + B + slant / 2 + A + 60, p);
  const step = shape === 'roller' ? ROLLER_STEP : STEP;
  const vs: number[] = [];
  for (let v = -step; v <= C + step; v += step) vs.push(v);
  const seed = shape === 'brush' ? 11 : shape === 'water' ? 23 : 37;
  const phase = t * 260;
  const lead = vs.map((v) => {
    const s = slant * (v / C - 0.5);
    if (shape === 'brush') return P + s + 26 * noise1(v, seed, 150) + 9 * noise1(v, seed + 1, 34);
    if (shape === 'water') return P + 38 * Math.sin((v + phase) / 62) + 16 * Math.sin((v - phase * 0.6) / 23 + 1.3) + 12 * noise1(v, seed, 90);
    return P;
  });
  const trail = vs.map((v, i) => {
    const s = slant * (v / C - 0.5);
    if (shape === 'brush') {
      // dry-brush tail: some bristles drag paint back into the new shot
      const bristle = Math.pow(rand(Math.floor(v / 10), seed + 5), 5) * 120;
      return P - B + s + 34 * noise1(v, seed + 2, 110) - bristle;
    }
    if (shape === 'water') return P - B + 26 * Math.sin((v - phase * 0.8) / 80 + 2.1) + 10 * Math.sin(v / 27) + 8 * noise1(v, seed + 3, 60);
    // roller: wet paint runs out along a slow wavy edge, with a few long streaks and drips that have
    // soft rounded ends and fillet into the edge
    return P - ROLLER_PAINT - 34 - 26 * noise1(v, seed + 4, 300) - rollerDrips(v, C);
  });
  // reveal polygon: everything behind the trailing edge
  const pts: string[] = [];
  const [x0, y0] = toScreen(dir, -3000, vs[0], fr);
  pts.push(`M${x0.toFixed(1)} ${y0.toFixed(1)}`);
  vs.forEach((v, i) => {
    const [x, y] = toScreen(dir, trail[i], v, fr);
    pts.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
  });
  const [x1, y1] = toScreen(dir, -3000, vs[vs.length - 1], fr);
  pts.push(`L${x1.toFixed(1)} ${y1.toFixed(1)}Z`);
  return {shape, dir, L, C, pos: 0, trail, lead, vs, step, revealPath: pts.join(' '), matrix: matrixFor(dir, fr), p};
};

/** polygon in (u,v) space between two edges */
const bandPath = (vs: number[], a: number[], b: number[]) =>
  'M' + vs.map((v, i) => `${a[i].toFixed(1)} ${v}`).join(' L') + ' L' + vs.map((v, i) => `${b[i].toFixed(1)} ${v}`).reverse().join(' L') + 'Z';
const linePath = (vs: number[], a: number[]) => 'M' + vs.map((v, i) => `${a[i].toFixed(1)} ${v}`).join(' L');

/** k < 0 darkens toward the palette's dark colour, k > 0 lightens toward white. */
const shade = (c: string, k: number) => mix(c, k < 0 ? currentTheme().palette.dark : '#ffffff', Math.abs(k));

const BrushBand: React.FC<{g: WipeGeo; color: string}> = ({g, color}) => {
  const {vs, trail, lead} = g;
  // a few lighter and darker streaks running along the stroke
  const streaks = Array.from({length: 9}, (_, k) => {
    const v0 = rand(k, 41) * g.C;
    const i = Math.max(0, Math.min(vs.length - 1, Math.round((v0 + STEP) / STEP)));
    const u0 = lerp(trail[i], lead[i], 0.08 + rand(k, 42) * 0.2);
    const u1 = lerp(trail[i], lead[i], 0.6 + rand(k, 43) * 0.32);
    return {v0, u0, u1, w: 4 + rand(k, 44) * 10, light: k % 3 !== 0};
  });
  return (
    <g>
      <path d={bandPath(vs, trail, lead)} fill={color} />
      {streaks.map((s, k) => (
        <line key={k} x1={s.u0} x2={s.u1} y1={s.v0} y2={s.v0 + 6} stroke={s.light ? shade(color, 0.22) : shade(color, -0.35)} strokeWidth={s.w} strokeLinecap="round" opacity={0.55} />
      ))}
      {/* wet sheen along the leading edge */}
      <path d={linePath(vs, lead.map((u) => u - 14))} fill="none" stroke={shade(color, 0.3)} strokeWidth={6} strokeLinecap="round" opacity={0.5} />
    </g>
  );
};

const RollerBand: React.FC<{g: WipeGeo; color: string}> = ({g, color}) => {
  const {vs, trail, lead, C} = g;
  const P = lead[0];
  const R = ROLLER_R;
  const r = R / 2;
  const v0 = -140; // far end: off frame
  const vEnd = C - ROLLER_END_INSET; // centre of the rounded near end
  // fuzzy outline: nap along both long edges, tufts around the rounded end
  const fuzz = (i: number, seed: number) => (rand(i, seed) - 0.5) * 5 + 2 * Math.sin(i * 2.3);
  const top: string[] = [];
  const bottom: string[] = [];
  for (let v = v0, i = 0; v <= vEnd; v += 14, i++) {
    top.push(`${(P - r + fuzz(i, 81)).toFixed(1)} ${v}`);
    bottom.push(`${(P + r + fuzz(i, 82)).toFixed(1)} ${v}`);
  }
  const cap: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 24;
    const rr = r + 5 * Math.sin(i * 2.7) + (rand(i, 83) - 0.5) * 7;
    cap.push(`${(P + rr * Math.sin(a)).toFixed(1)} ${(vEnd + rr * Math.cos(a)).toFixed(1)}`);
  }
  const outline = `M${top.join(' L')} L${cap.join(' L')} L${bottom.reverse().join(' L')}Z`;
  // paint texture: long streaks in the travel direction, lighter and darker
  const streaks = Array.from({length: 22}, (_, k) => {
    const v = rand(k, 91) * C;
    const i = Math.max(0, Math.min(vs.length - 1, Math.round((v + g.step) / g.step)));
    return {v, u0: trail[i] + 10 + rand(k, 92) * 40, u1: P - r * 0.3, w: 3 + rand(k, 93) * 7, light: k % 3 !== 0};
  });
  const nap = Array.from({length: 60}, (_, k) => ({u: P - r * 0.7 + rand(k, 51) * r * 1.4, v: v0 + rand(k, 52) * (vEnd - v0), r: 2.5 + rand(k, 53) * 4}));
  const hub = vEnd + r - 10;
  const wire = `M${P} ${hub} L${P} ${hub + 46} L${P - 190} ${hub + 120} L${P - 560} ${hub + 230}`;
  return (
    <g>
      {/* wet paint the roller leaves behind; its streaky trailing edge uncovers the next shot */}
      <path d={bandPath(vs, trail, lead)} fill={color} />
      {streaks.map((st, k) => (
        <line key={k} x1={st.u0} x2={st.u1} y1={st.v} y2={st.v} stroke={st.light ? shade(color, 0.25) : shade(color, -0.25)} strokeWidth={st.w} strokeLinecap="round" opacity={0.5} />
      ))}
      <path d={linePath(vs, trail.map((u) => u + 8))} fill="none" stroke={shade(color, -0.3)} strokeWidth={5} opacity={0.45} />
      {/* handle: comes off the near END of the cylinder, bends back over the paint and out of frame */}
      <path d={wire} fill="none" stroke={ink()} strokeWidth={24} strokeLinejoin="round" strokeLinecap="round" />
      <path d={wire} fill="none" stroke="#c9cbd6" strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" />
      {/* cylinder */}
      <path d={outline} fill={color} />
      <rect x={P + r * 0.18} y={v0} width={r * 0.62} height={vEnd - v0 + r * 0.4} rx={r * 0.3} fill={shade(color, -0.22)} />
      {nap.map((n, k) => (
        <circle key={k} cx={n.u} cy={n.v} r={n.r} fill={shade(color, k % 2 ? 0.2 : -0.18)} opacity={0.55} />
      ))}
      <line x1={P - r * 0.45} x2={P - r * 0.45} y1={v0} y2={vEnd - 6} stroke={shade(color, 0.55)} strokeWidth={13} strokeLinecap="round" opacity={0.9} />
      <path d={outline} fill="none" stroke={ink()} strokeWidth={7} strokeLinejoin="round" />
      <circle cx={P} cy={hub} r={14} fill="#c9cbd6" stroke={ink()} strokeWidth={6} />
    </g>
  );
};

const WaterBand: React.FC<{g: WipeGeo; color: string; t: number}> = ({g, color, t}) => {
  const {vs, trail, lead} = g;
  const drops = Array.from({length: 26}, (_, k) => {
    const v = rand(k, 61) * g.C;
    const i = Math.max(0, Math.min(vs.length - 1, Math.round((v + STEP) / STEP)));
    const ahead = 30 + rand(k, 62) * 190 * (0.5 + t);
    return {u: lead[i] + ahead, v, r: 6 + rand(k, 63) * 16};
  });
  const bubbles = Array.from({length: 30}, (_, k) => {
    const v = rand(k, 71) * g.C;
    const i = Math.max(0, Math.min(vs.length - 1, Math.round((v + STEP) / STEP)));
    return {u: lead[i] - 20 - rand(k, 72) * 70, v, r: 5 + rand(k, 73) * 13};
  });
  const mid1 = trail.map((a, i) => lerp(a, lead[i], 0.35) + 14 * Math.sin(vs[i] / 50 + t * 6));
  const mid2 = trail.map((a, i) => lerp(a, lead[i], 0.62) + 12 * Math.sin(vs[i] / 37 - t * 5));
  return (
    <g>
      <path d={bandPath(vs, trail, lead)} fill={color} opacity={0.9} />
      {/* deeper water toward the trailing edge */}
      <path d={bandPath(vs, trail, mid1)} fill={shade(color, -0.2)} opacity={0.55} />
      <path d={linePath(vs, mid1)} fill="none" stroke={shade(color, 0.45)} strokeWidth={7} strokeLinecap="round" opacity={0.6} />
      <path d={linePath(vs, mid2)} fill="none" stroke={shade(color, 0.55)} strokeWidth={5} strokeLinecap="round" opacity={0.5} />
      {/* surface line where the new shot appears */}
      <path d={linePath(vs, trail)} fill="none" stroke={shade(color, 0.6)} strokeWidth={12} strokeLinecap="round" />
      {/* foam crest */}
      <path d={linePath(vs, lead.map((u) => u - 8))} fill="none" stroke="#ffffff" strokeWidth={20} strokeLinecap="round" />
      <path d={linePath(vs, lead)} fill="none" stroke={ink()} strokeWidth={6} strokeLinecap="round" opacity={0.85} />
      {bubbles.map((b, k) => (
        <circle key={`b${k}`} cx={b.u} cy={b.v} r={b.r} fill="#ffffff" opacity={0.85} />
      ))}
      {drops.map((d, k) => (
        <g key={`d${k}`}>
          <circle cx={d.u} cy={d.v} r={d.r} fill={shade(color, 0.35)} stroke={ink()} strokeWidth={4} />
          <circle cx={d.u - d.r * 0.3} cy={d.v - d.r * 0.3} r={d.r * 0.3} fill="#ffffff" />
        </g>
      ))}
    </g>
  );
};

/** Graphics drawn over both shots during a join (wipe shapes, iris rim, smash flash). Captions sit above this. */
export const JoinOverlay: React.FC<{spec: TransitionSpec; t: number}> = ({spec, t}) => {
  const fr = useFrameSize();
  const {w: W, h: H} = fr;
  if (spec.type === 'smash' && spec.style === 'flash') {
    return <AbsoluteFill style={{backgroundColor: pal().paper, opacity: 0.9 * (1 - t) + 0.05, pointerEvents: 'none'}} />;
  }
  if (spec.type === 'iris') {
    const f = spec.focus ?? DEFAULT_FOCUS;
    const r = irisRadius(spec, t, fr);
    return (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <circle cx={f.x * W} cy={f.y * H} r={r + 16} fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth={34} />
          <circle cx={f.x * W} cy={f.y * H} r={r + 4} fill="none" stroke={ink()} strokeWidth={14} />
        </svg>
      </AbsoluteFill>
    );
  }
  if (spec.type === 'wipe' && (spec.shape ?? 'soft') === 'soft') {
    // a thin light line on the leading edge so the soft wipe reads as deliberate
    const g = wipeGeometry(spec, t, fr);
    return (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <g transform={g.matrix}>
            <rect x={g.pos - SOFT_FEATHER / 2 - 14} y={-20} width={22} height={g.C + 40} fill={pal().paper} opacity={0.18} />
            <rect x={g.pos - SOFT_FEATHER / 2 - 6} y={-20} width={6} height={g.C + 40} fill={pal().paper} opacity={0.85} />
          </g>
        </svg>
      </AbsoluteFill>
    );
  }
  if (spec.type === 'wipe' && spec.shape && spec.shape !== 'soft') {
    const g = wipeGeometry(spec, t, fr);
    const color = spec.color ?? (spec.shape === 'water' ? '#3a8fe0' : spec.shape === 'roller' ? pal().hero2 : pal().dark);
    return (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <g transform={g.matrix}>
            {g.shape === 'brush' && <BrushBand g={g} color={color} />}
            {g.shape === 'roller' && <RollerBand g={g} color={color} />}
            {g.shape === 'water' && <WaterBand g={g} color={color} t={t} />}
          </g>
        </svg>
      </AbsoluteFill>
    );
  }
  return null;
};

/** Short human label, e.g. "WIPE / brush right". */
export const describeTransition = (s: TransitionSpec) => {
  const bits: string[] = [s.type.toUpperCase()];
  if (s.type === 'wipe') bits.push(`${s.shape ?? 'soft'} ${dirOf(s)}`);
  else if (s.type === 'whip' || s.type === 'push') bits.push(dirOf(s));
  else if (s.type === 'iris') bits.push(s.mode ?? 'in');
  else if (s.type === 'smash') bits.push(s.style ?? 'shake');
  const n = effectLength(s);
  if (n > 0) bits.push(`${n}f`);
  return bits.join('  ');
};
