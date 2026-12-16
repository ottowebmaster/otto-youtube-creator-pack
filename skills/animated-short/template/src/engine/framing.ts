import {currentTheme, Theme} from '../theme';
import {CamPose, V3, makeCamera, project} from './camera';
import {captionBlock} from './Captions';
import {CHAR_H} from './props3d';
import {rigFor, STICK_H} from './rig';

/**
 * Framing recipes: camera poses worked out from where people stand, the committed character (head size from
 * the rig) and the caption block (theme.captions), so every theme gets the same composition:
 *
 *   - two-shot: the people's feet, or the front edge of the table they stand behind, sit just above the top of
 *     the caption block; the people fill `fill` of the frame height; heads never overlap.
 *   - close-up: the hands' working height (or the chin) sits just above the caption block, so captions run
 *     below the chin and never over the face or the hands' action; the head top sits near `headAt`.
 *
 * Each returns {from, to} for camMove(), plus `fill` (what it really achieved) and `notes` (why it differs from
 * what was asked, and anything to fix such as heads too close). Notes are also printed once, as warnings.
 * See references/engine.md, "Framing and hands".
 */

export type Framing = {from: CamPose; to: CamPose; fill: number; notes: string[]};

const rad = (deg: number) => (deg * Math.PI) / 180;
const warned = new Set<string>();
const warnOnce = (notes: string[]) => {
  for (const n of notes) {
    if (warned.has(n)) continue;
    warned.add(n);
    console.warn(`[framing] ${n}`);
  }
};
const cache = new Map<string, Framing>();

/** A typical caption for the theme (wordsPerCaption six-letter words), for finding the caption block's top. */
const sampleCaption = (t: Theme) => Array(Math.max(1, t.captions.wordsPerCaption)).fill('wwwwww').join(' ');

/** Head size of the committed character, world units. */
export const headSize = (t: Theme = currentTheme()) => {
  const r = rigFor(t);
  return {w: r.headW / STICK_H, h: (r.headBot - r.headTop) / STICK_H, chin: -r.headBot / STICK_H};
};

/**
 * The widest gap (centre to centre, world units) two people can have in a two-shot at `fill`, and the narrowest
 * before their heads overlap. Use it to place people before framing them.
 */
export const twoShotSpacing = (fill = 0.45, o: {fov?: number; margin?: number} = {}, t: Theme = currentTheme()) => {
  const fov = o.fov ?? 40;
  const tn = Math.tan(rad(fov / 2));
  const aspect = t.format.width / t.format.height;
  const head = headSize(t);
  const d = CHAR_H / (fill * 2 * tn);
  const halfW = d * tn * aspect;
  const margin = o.margin ?? 0.06;
  return {max: +(2 * (halfW - head.w / 2 - margin)).toFixed(3), min: +(head.w * 1.08).toFixed(3)};
};

const frameOfTheme = (t: Theme) => ({w: t.format.width, h: t.format.height});

/**
 * Solve a camera: from (x, eye, z0 + d) looking at (x, lookY, z0), find d and lookY so that world point `low`
 * lands at screen y `lowY` and world point `high` at `highY` (frame px). Returns the pose.
 */
const solve = (t: Theme, x: number, z0: number, eye: number, fov: number, low: V3, high: V3, lowY: number, highY: number, side = 0) => {
  const fr = frameOfTheme(t);
  const at = (d: number, ly: number): CamPose => ({pos: [x + side, eye, z0 + d], look: [x, ly, z0], fov});
  const fitLook = (d: number) => {
    // raising the look point moves the world down the frame
    let lo = -4;
    let hi = 4;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (project(makeCamera(at(d, m), fr), low).y > lowY) hi = m;
      else lo = m;
    }
    return lo;
  };
  // further away = smaller: bisect d so the high point lands at highY
  let dn = 0.4;
  let df = 30;
  for (let i = 0; i < 40; i++) {
    const m = (dn + df) / 2;
    const ly = fitLook(m);
    if (project(makeCamera(at(m, ly), fr), high).y < highY) dn = m; // too big: move back
    else df = m;
  }
  const d = (dn + df) / 2;
  return at(d, fitLook(d));
};

export type TwoShotOptions = {
  /** share of the frame height each standing person fills (feet to head top) at the end of the push; default 0.45 (0.4..0.5 reads well) */
  fill?: number;
  /** how much smaller they start (the push), as a share of fill; default 0.06 */
  push?: number;
  /** vertical field of view; default 40 (34..48) */
  fov?: number;
  /** camera height, a character being 1.0 tall; default 0.62 (low, about chest height) */
  eye?: number;
  /** sideways camera drift over the push, world units; default 0.12 */
  drift?: number;
  /** space kept between a head and the frame side, world units; default 0.06 */
  margin?: number;
  /**
   * the table, desk or counter they stand behind: its front edge z (world). Its front bottom edge then sits on
   * the caption top instead of the feet; default none (feet on the caption top)
   */
  tableFront?: number;
  /** gap between the feet (or table front) and the caption top, share of frame height; default 0.02 */
  gap?: number;
  theme?: Theme;
};

/**
 * Two or three people, square on. Fill comes from the committed character; their lowest point (feet, or the
 * table's front edge on the floor) sits just above the caption block, so the frame is not a band of people with
 * empty floor below. If the people do not fit across the frame at `fill`, the camera backs off and `fill` in
 * the result says what it achieved; `notes` says why and what to change (move them closer, or ask for less).
 */
export const twoShot = (people: V3[], o: TwoShotOptions = {}): Framing => {
  const t = o.theme ?? currentTheme();
  const key = JSON.stringify(['two', people, o, t.name, t.format, t.character.head, t.captions]);
  const hit = cache.get(key);
  if (hit) return hit;
  const fr = frameOfTheme(t);
  const fov = o.fov ?? 40;
  const tn = Math.tan(rad(fov / 2));
  const aspect = fr.w / fr.h;
  const head = headSize(t);
  const margin = o.margin ?? 0.06;
  const xs = people.map((p) => p[0]);
  const zs = people.map((p) => p[2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = zs.reduce((a, b) => a + b, 0) / zs.length;
  const notes: string[] = [];
  let fill = o.fill ?? 0.45;
  // the widest fill at which the outer heads (plus margin and drift) fit across the frame
  const halfSpan = (Math.max(...xs) - Math.min(...xs)) / 2 + head.w / 2 + margin + (o.drift ?? 0.12) / 2;
  const fitFill = CHAR_H / (2 * tn * (halfSpan / (tn * aspect)));
  if (fitFill < fill) {
    notes.push(
      `twoShot: asked for fill ${fill}, achieved ${fitFill.toFixed(2)}: people ${(2 * (halfSpan - head.w / 2 - margin - (o.drift ?? 0.12) / 2)).toFixed(2)} apart do not fit across the frame at ${fill}. Move them to at most ${twoShotSpacing(fill, {fov, margin: margin + (o.drift ?? 0.12) / 2}, t).max} apart.`,
    );
    fill = fitFill;
  }
  // heads overlapping?
  const sorted = [...people].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i][2] - sorted[i - 1][2]) < 0.3 && sorted[i][0] - sorted[i - 1][0] < head.w * 1.08)
      notes.push(`twoShot: heads overlap: people at x ${sorted[i - 1][0]} and ${sorted[i][0]} are closer than the head width ${head.w.toFixed(2)} (keep them at least ${(head.w * 1.08).toFixed(2)} apart).`);
  }
  const capTop = captionBlock(sampleCaption(t), t).top;
  const lowY = capTop - (o.gap ?? 0.02) * fr.h;
  const nearZ = Math.max(...zs);
  const low: V3 = o.tableFront !== undefined ? [cx, 0, o.tableFront] : [cx, 0, nearZ];
  const pose = (f: number, dx: number) => {
    // the subject spans fill of the frame: its head top sits fill * h above where its feet would be. With a table,
    // the table front sits on lowY and the feet (hidden) are lower, so aim the head top from the feet's place.
    const feetY = lowY; // first pass: feet at lowY
    let p = solve(t, cx, cz, o.eye ?? 0.62, fov, [cx, 0, cz], [cx, CHAR_H, cz], feetY, feetY - f * fr.h, dx);
    if (o.tableFront !== undefined) {
      // move the whole picture so the table front edge is the lowest thing above the captions
      const cam = makeCamera(p, fr);
      const shiftPx = lowY - project(cam, low).y;
      p = solve(t, cx, cz, o.eye ?? 0.62, fov, [cx, 0, cz], [cx, CHAR_H, cz], feetY + shiftPx, feetY + shiftPx - f * fr.h, dx);
    }
    return p;
  };
  const dr = o.drift ?? 0.12;
  const to = pose(fill, dr / 2);
  const from = pose(fill * (1 - (o.push ?? 0.06)), -dr / 2);
  // the head tops must stay inside the frame
  const top = Math.min(...[from, to].map((c) => project(makeCamera(c, fr), [cx, CHAR_H * 1.15, cz]).y));
  if (top < 0) notes.push(`twoShot: hats or buns may touch the top of the frame (caption at ${t.captions.position}); ask for a smaller fill.`);
  const out = {from, to, fill: +fill.toFixed(3), notes};
  warnOnce(notes);
  cache.set(key, out);
  return out;
};

export type CloseUpOptions = {
  /** vertical field of view; default 36 */
  fov?: number;
  /** where the top of the head sits, share of frame height from the top; default 0.14 */
  headAt?: number;
  /**
   * what sits just above the caption block: 'hands' (the working height at the chest, so a held prop or a gesture
   * is never under the caption; default) or 'chin' (a tighter face shot)
   */
  keep?: 'hands' | 'chin';
  /** camera height; default 0.7 */
  eye?: number;
  /** look from this side, world units off the person's line; default 0.18 (a 3/4 view), negative = from the left */
  side?: number;
  /** how much closer the camera ends, share of the distance; default 0.08 */
  push?: number;
  /** gap between the kept line and the caption top, share of frame height; default 0.02 */
  gap?: number;
  theme?: Theme;
};

/**
 * One person, close: head top at `headAt`, the hands' working height (or the chin) just above the caption
 * block, so the caption runs over the belly or chest below the action, never across the face or the hands.
 */
export const closeUp = (at: V3, o: CloseUpOptions = {}): Framing => {
  const t = o.theme ?? currentTheme();
  const key = JSON.stringify(['close', at, o, t.name, t.format, t.character, t.captions]);
  const hit = cache.get(key);
  if (hit) return hit;
  const fr = frameOfTheme(t);
  const r = rigFor(t);
  const fov = o.fov ?? 36;
  const keep = o.keep ?? 'hands';
  // hands at work: a little below the shoulders (gesture() and held props sit here)
  const keepY = keep === 'chin' ? -r.headBot / STICK_H : -(r.shoulderY + r.arm * 0.9) / STICK_H;
  const capTop = captionBlock(sampleCaption(t), t).top;
  const lowY = capTop - (o.gap ?? 0.02) * fr.h;
  const headY = (o.headAt ?? 0.14) * fr.h;
  const side = o.side ?? 0.18;
  const to = solve(t, at[0], at[2], o.eye ?? 0.7, fov, [at[0], keepY, at[2]], [at[0], CHAR_H, at[2]], lowY, headY, side);
  const d = to.pos[2] - at[2];
  const k = 1 + (o.push ?? 0.08);
  const from: CamPose = {...to, pos: [at[0] + side * k, to.pos[1], at[2] + d * k]};
  const cam = makeCamera(to, fr);
  const fill = (project(cam, [at[0], 0, at[2]]).y - project(cam, [at[0], CHAR_H, at[2]]).y) / fr.h;
  const out = {from, to, fill: +fill.toFixed(3), notes: [] as string[]};
  cache.set(key, out);
  return out;
};
