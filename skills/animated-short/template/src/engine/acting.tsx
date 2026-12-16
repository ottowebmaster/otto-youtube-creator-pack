import React from 'react';
import {ink} from '../theme';
import {Placement, Pt, localToScreen} from './placement';
import {PROP_SCALE, StickHand, StickPose} from './Stick';
import {clamp, rand, track} from './motion';

/**
 * Small acting helpers shared by shots: where a held prop's tip is, blinks, a walk cycle, falling paint.
 */

/** A point on a held prop (prop units, +x along the prop) in the stick's local units (su). */
export const propPoint = (h: StickHand, p: Pt): Pt => {
  const s = (h.propScale ?? PROP_SCALE) * (h.flip ? -1 : 1);
  const a = ((h.angle ?? 0) * Math.PI) / 180;
  const x = p.x * s;
  const y = p.y * (h.propScale ?? PROP_SCALE);
  return {x: h.x + x * Math.cos(a) - y * Math.sin(a), y: h.y + x * Math.sin(a) + y * Math.cos(a)};
};

/** The wet tip of the flat brush, in prop units. */
export const FLATBRUSH_TIP: Pt = {x: 110, y: 30};

/** Blink value (0 open .. 1 shut) with a 2-frame close and 3-frame open at each frame listed. */
export const blinks = (frame: number, at: number[]) => Math.max(0, ...at.map((f) => track(frame, [[f - 2, 0], [f, 1], [f + 3, 0]])));

/**
 * Cartoon walk: one step every `period` frames. Returns the pose parts for a stick walking toward
 * screen right (dir 1) or left (-1): feet lifts and offsets, a body bob (lift), a forward lean and a
 * squash on each foot plant.
 */
export const walkCycle = (frame: number, period = 8, stride = 26, dir: 1 | -1 = 1, amount = 1): Pick<StickPose, 'feet' | 'lift' | 'lean' | 'stretch'> & {swing: number} => {
  const ph = (frame / period) % 2; // 0..2: two steps per cycle
  const step = ph % 1;
  const lead = ph < 1 ? 0 : 1;
  const up = Math.sin(step * Math.PI) * 18 * amount;
  const reach = Math.cos(step * Math.PI) * stride * dir * amount;
  const feet: [{dx?: number; up?: number}, {dx?: number; up?: number}] = lead === 0 ? [{dx: -reach, up}, {dx: reach * 0.6, up: 0}] : [{dx: reach * 0.6, up: 0}, {dx: -reach, up}];
  // body rises mid-step, squashes as the foot lands
  const plant = Math.max(0, 1 - Math.abs(step - 0.95) / 0.18);
  return {
    feet,
    lift: Math.abs(Math.sin(step * Math.PI)) * 8 * amount,
    lean: 5 * dir * amount,
    stretch: 1 + 0.03 * Math.sin(step * Math.PI) * amount - 0.05 * plant * amount,
    swing: Math.sin(ph * Math.PI) * amount,
  };
};

/**
 * Drops of paint falling from a moving tip and splatting on a floor line, in frame pixels.
 * `tip(f)` gives the tip's screen position at frame f; a drop leaves every `every` frames.
 */
export const PaintDrips: React.FC<{frame: number; tip: (f: number) => Pt; floorY: number; every?: number; size?: number; color?: string; seed?: number; from?: number}> = ({
  frame,
  tip,
  floorY,
  every = 11,
  size = 12,
  color = '#1b1d26',
  seed = 3,
  from = 0,
}) => {
  const drops: React.ReactNode[] = [];
  const first = Math.max(from, Math.floor((frame - 40) / every) * every);
  for (let f0 = first; f0 <= frame; f0 += every) {
    const k = Math.round(f0 / every);
    const born = f0 + rand(k, seed) * every * 0.5;
    const age = frame - born;
    if (age < 0) continue;
    const p = tip(born);
    const r = size * (0.7 + rand(k, seed + 1) * 0.5);
    // a drop swells on the tip for a few frames, then falls
    const swell = clamp(age / 5);
    const fall = Math.max(0, age - 5);
    const y = p.y + r + 2.2 * fall * fall;
    if (y < floorY) {
      const stretchY = 1 + Math.min(0.8, fall * 0.08);
      drops.push(
        <ellipse key={k} cx={p.x} cy={y} rx={r * swell / Math.sqrt(stretchY)} ry={r * swell * stretchY} fill={color} stroke={ink()} strokeWidth={3} />,
      );
    } else {
      // splat: a flat spot that spreads and stays a moment
      const t = fall - Math.sqrt((floorY - p.y - r) / 2.2);
      const s = clamp(t / 4);
      const o = 1 - clamp((t - 14) / 10);
      if (o > 0)
        drops.push(
          <g key={k} opacity={o}>
            <ellipse cx={p.x} cy={floorY} rx={r * (1 + 1.4 * s)} ry={r * 0.35 * (1 + 0.6 * s)} fill={color} />
            {[-1, 1].map((sd) => (
              <circle key={sd} cx={p.x + sd * r * (1.2 + 1.8 * s)} cy={floorY - r * 0.6 * Math.sin(Math.PI * clamp(t / 7))} r={r * 0.28} fill={color} />
            ))}
          </g>,
        );
    }
  }
  return <g>{drops}</g>;
};

/** Screen position of a held prop point (for fx anchored on a prop). */
export const propScreen = (pl: Placement, h: StickHand, p: Pt) => localToScreen(pl, propPoint(h, p));
