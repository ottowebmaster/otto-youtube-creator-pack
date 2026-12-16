import {Easing, interpolate, spring} from 'remotion';

export {Easing};

export type EaseFn = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inOut: Easing.inOut(Easing.cubic),
  out: Easing.out(Easing.cubic),
  in: Easing.in(Easing.cubic),
  outBack: Easing.out(Easing.back(1.8)),
  inBack: Easing.in(Easing.back(1.6)),
  inQuint: Easing.in(Easing.poly(5)),
  outQuint: Easing.out(Easing.poly(5)),
  inOutSine: Easing.inOut(Easing.sin),
} satisfies Record<string, EaseFn>;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0..1 progress of `frame` between start and end, eased. */
export const prog = (frame: number, start: number, end: number, e: EaseFn = ease.inOut) =>
  e(clamp((frame - start) / Math.max(1e-6, end - start)));

/**
 * Keyframe track. keys: [frame, value, easeIntoThisKey?]. Holds before the first and after the last key.
 * e.g. track(f, [[0, 0], [10, -60, ease.out], [14, 0, ease.inQuint]])
 */
export type Key = [number, number, EaseFn?];
export const track = (frame: number, keys: Key[]): number => {
  if (frame <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1, e] = keys[i];
    const [f0, v0] = keys[i - 1];
    if (frame <= f1) return lerp(v0, v1, (e ?? ease.inOut)(clamp((frame - f0) / Math.max(1e-6, f1 - f0))));
  }
  return keys[keys.length - 1][1];
};

/** Tracks for 2D points: keys [frame, x, y, ease?] */
export type Key2 = [number, number, number, EaseFn?];
export const track2 = (frame: number, keys: Key2[]) => ({
  x: track(frame, keys.map(([f, x, , e]) => [f, x, e] as Key)),
  y: track(frame, keys.map(([f, , y, e]) => [f, y, e] as Key)),
});

/** Remotion spring from 0 to 1 starting at `start`. Overshoots by default (bouncy). */
export const pop = (frame: number, start: number, fps = 30, damping = 9, stiffness = 180) =>
  spring({frame: frame - start, fps, config: {damping, stiffness, mass: 0.6}});

/** Damped wobble that kicks in at `start`: returns 0 before, then decaying sine. */
export const wobble = (frame: number, start: number, amp = 1, freq = 0.9, decay = 0.18) => {
  const t = frame - start;
  if (t < 0) return 0;
  return amp * Math.sin(t * freq) * Math.exp(-t * decay);
};

export {interpolate};

// ---------- seeded noise ----------

const hash = (n: number, seed: number) => {
  let x = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
};

/** Deterministic random in [0,1) for (index, seed). */
export const rand = (i: number, seed = 1) => hash(i * 7919 + 13, seed);

/** Smooth 1D value noise in [-1, 1]. `t` in frames, `period` frames per lattice step. */
export const noise1 = (t: number, seed = 1, period = 30) => {
  const x = t / period;
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i, seed), hash(i + 1, seed), u) * 2 - 1;
};

/** Two-octave idle sway. */
export const sway = (t: number, seed = 1, period = 40) =>
  noise1(t, seed, period) * 0.75 + noise1(t, seed + 101, period / 2.7) * 0.25;
