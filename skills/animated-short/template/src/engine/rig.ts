import type {Pt} from './placement';
import type {HeadShape, Theme} from '../theme/schema';
import {currentTheme} from '../theme';

/**
 * The parametric character rig: every length of the stick body, computed from theme.character.
 *
 * Contract that never changes, whatever the theme: units are "su", origin at the feet, y down, and the top of
 * the bare head is at y = -STICK_H (-300). placeStick, depth, seat() and every pose keep working because of
 * this. The head shape and size, the torso and the limbs are fitted inside it: a smaller head gives a longer
 * body, a wider torso moves the shoulders out, and so on.
 *
 * Drawings made for the reference body (head 158 x 138, torso box -170..-84, half width 42) are mapped onto
 * the real one with three transforms: `refHead` (hair, facial hair: non-uniform), `hatSpace` (hats: uniform,
 * fitted to the crown) and `torsoSpace` (tops and their details). New hair, hats and tops are drawn in those
 * reference coordinates and fit every head and body automatically.
 */

export const STICK_H = 300;
export const REF = {headW: 158, headH: 138, top: -300, headBot: -162, headCY: -231, torsoTop: -170, torsoBot: -84, torsoHalf: 42} as const;

type ShapeDef = {aspect: number; nTop: number; nBot: number; taper: number; lean: number};
/** Head outlines: superellipses. aspect = width / height, n = squareness (2 = ellipse), taper > 0 = wider jaw, lean = bean tilt. */
export const HEAD_DEFS: Record<HeadShape, ShapeDef> = {
  softSquare: {aspect: 1.145, nTop: 3.6, nBot: 3.3, taper: -0.02, lean: 0},
  round: {aspect: 1.0, nTop: 2.0, nBot: 2.0, taper: 0, lean: 0},
  tallOval: {aspect: 0.8, nTop: 2.15, nBot: 2.05, taper: -0.04, lean: 0},
  bean: {aspect: 0.93, nTop: 2.3, nBot: 2.5, taper: 0.17, lean: 0.07},
  flatTop: {aspect: 1.06, nTop: 7.5, nBot: 2.5, taper: 0.03, lean: 0},
};

const N = 120;

/** Head outline polygon (su) for a shape, width, height and top. */
export const headPolygon = (shape: HeadShape, w: number, h: number, top: number): Pt[] => {
  const d = HEAD_DEFS[shape];
  const a = w / 2;
  const b = h / 2;
  const cy = top + b;
  const pts: Pt[] = [];
  for (let i = 0; i < N; i++) {
    const th = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const n = s < 0 ? d.nTop : d.nBot;
    const xr = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const yr = Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    const x = a * xr * (1 + d.taper * yr) - d.lean * a * yr;
    pts.push({x, y: cy + b * yr});
  }
  return pts;
};

export const polyPath = (pts: Pt[]) => `M ${pts.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')} Z`;

/** Left and right x of a polygon at height y (widest crossing). */
export const edgeAt = (pts: Pt[], y: number): {l: number; r: number} => {
  let l = Infinity;
  let r = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    if ((p.y <= y && q.y >= y) || (q.y <= y && p.y >= y)) {
      const t = Math.abs(q.y - p.y) < 1e-6 ? 0 : (y - p.y) / (q.y - p.y);
      const x = p.x + (q.x - p.x) * t;
      l = Math.min(l, x);
      r = Math.max(r, x);
    }
  }
  if (!Number.isFinite(l)) return {l: 0, r: 0};
  return {l, r};
};

export type Rig = {
  ch: Theme['character'];
  // head
  headW: number;
  headH: number;
  headTop: number;
  headBot: number;
  headCY: number;
  headPoly: Pt[];
  headPath: string;
  /** head-space (reference) versions of the head outline: for clipping hair and hats */
  headPathRef: string;
  headPathHat: string;
  /** x scale, y scale of the head against the reference head; fs = uniform feature scale */
  sx: number;
  sy: number;
  fs: number;
  /** hat fit: uniform scale */
  hs: number;
  /** reference head y -> real y */
  Y: (yRef: number) => number;
  /** half width of the head at real y (max of both sides) */
  halfAt: (y: number) => number;
  // body
  torsoTop: number;
  torsoBot: number;
  torsoLen: number;
  torsoHalf: number;
  tsx: number;
  tsy: number;
  shoulderX: number;
  shoulderY: number;
  hipX: number;
  hipY: number;
  footX: number;
  footY: number;
  legLen: number;
  /** half arm length (the rubber-hose bend is computed from it) */
  arm: number;
  limb: number;
  /** hip height above the feet, su (seat() uses it) */
  hipSu: number;
  /** transforms (SVG) from reference spaces to real su */
  refHead: string;
  hatSpace: string;
  torsoSpace: string;
};

const cache = new Map<string, Rig>();

/** Hat fit reference: the reference head's width at 22% down from its top. */
const REF_CROWN = (() => {
  const p = headPolygon('softSquare', REF.headW, REF.headH, REF.top);
  const e = edgeAt(p, REF.top + REF.headH * 0.22);
  return (e.r - e.l) / 2;
})();

/** The rig for a theme's character settings (cached). */
export const rigFor = (t: Theme = currentTheme()): Rig => {
  const ch = t.character;
  const key = JSON.stringify(ch);
  const hit = cache.get(key);
  if (hit) return hit;
  const def = HEAD_DEFS[ch.head.shape];
  const headH = ch.head.ratio * STICK_H;
  const headW = headH * def.aspect * ch.head.width;
  const headTop = -STICK_H;
  const headBot = headTop + headH;
  const headCY = headTop + headH / 2;
  const headPoly = headPolygon(ch.head.shape, headW, headH, headTop);
  const sx = headW / REF.headW;
  const sy = headH / REF.headH;
  const crown = edgeAt(headPoly, headTop + headH * 0.22);
  const hs = (crown.r - crown.l) / 2 / REF_CROWN;
  const Y = (yRef: number) => headTop + (yRef - REF.top) * sy;
  const toRef = (p: Pt): Pt => ({x: p.x / sx, y: (p.y - headTop) / sy + REF.top});
  const toHat = (p: Pt): Pt => ({x: p.x / hs, y: (p.y - headTop) / hs + REF.top});

  const footY = -9;
  const torsoTop = headBot - 6;
  const avail = footY - torsoTop;
  const torsoLen = avail * ch.torso.length;
  const torsoBot = torsoTop + torsoLen;
  const torsoHalf = REF.torsoHalf * ch.torso.width;
  const tsx = torsoHalf / REF.torsoHalf;
  const tsy = torsoLen / (REF.torsoBot - REF.torsoTop);
  const hipY = torsoBot - 4;
  const legLen = footY - hipY;
  const arm = 60 * ch.limbs.reach * Math.pow((torsoLen + legLen) / 165, 0.85);
  const rig: Rig = {
    ch,
    headW,
    headH,
    headTop,
    headBot,
    headCY,
    headPoly,
    headPath: polyPath(headPoly),
    headPathRef: polyPath(headPoly.map(toRef)),
    headPathHat: polyPath(headPoly.map(toHat)),
    sx,
    sy,
    fs: Math.sqrt(sx * sy),
    hs,
    Y,
    halfAt: (y) => {
      const e = edgeAt(headPoly, y);
      return Math.max(-e.l, e.r);
    },
    torsoTop,
    torsoBot,
    torsoLen,
    torsoHalf,
    tsx,
    tsy,
    shoulderX: 34 * tsx,
    shoulderY: torsoTop + 18 * tsy,
    hipX: 19 * tsx,
    hipY,
    footX: 25 * Math.sqrt(tsx),
    footY,
    legLen,
    arm,
    limb: ch.limbs.thickness,
    hipSu: -hipY,
    refHead: `translate(0 ${headTop}) scale(${sx} ${sy}) translate(0 ${-REF.top})`,
    hatSpace: `translate(0 ${headTop}) scale(${hs}) translate(0 ${-REF.top})`,
    torsoSpace: `translate(0 ${torsoTop}) scale(${tsx} ${tsy}) translate(0 ${-REF.torsoTop})`,
  };
  cache.set(key, rig);
  return rig;
};
