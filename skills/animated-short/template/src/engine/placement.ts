import {PerspectiveCamera} from 'three';
import {V3, camAxes, pixelsPerUnit, project} from './camera';

/** Default design height in figure units, used when placePeg is called without `unit` (characters use STICK_H = 300). */
export const PEG_H = 210;

export type Placement = {
  /** screen px of the feet anchor */
  x: number;
  y: number;
  /** screen px per stick unit */
  k: number;
  depth: number;
  anchor: V3;
  /** world height of the capsule */
  height: number;
  /** design units from the ground to the top of the figure */
  unit: number;
  cam: PerspectiveCamera;
};

/** Stand a 2D figure on a 3D ground point. `height` is its world height, `unit` its design height in figure units. */
export const placePeg = (cam: PerspectiveCamera, anchor: V3, height = 1, unit = PEG_H): Placement => {
  const s = project(cam, anchor);
  return {x: s.x, y: s.y, k: (pixelsPerUnit(cam, s.depth) * height) / unit, depth: s.depth, anchor, height, unit, cam};
};

export type Pt = {x: number; y: number};

/** Figure-local units (y down, origin at the feet) to frame pixels. */
export const localToScreen = (pl: Placement, p: Pt): Pt => ({x: pl.x + p.x * pl.k, y: pl.y + p.y * pl.k});
export const screenToLocal = (pl: Placement, p: Pt): Pt => ({x: (p.x - pl.x) / pl.k, y: (p.y - pl.y) / pl.k});

/**
 * Figure-local point to a 3D world point on the camera-facing plane through the anchor.
 * Use it to put a real 3D prop exactly where a hand is drawn.
 */
export const localToWorld = (pl: Placement, p: Pt): V3 => {
  const {right, up} = camAxes(pl.cam);
  const s = pl.height / pl.unit;
  return [
    pl.anchor[0] + right.x * p.x * s - up.x * p.y * s,
    pl.anchor[1] + right.y * p.x * s - up.y * p.y * s,
    pl.anchor[2] + right.z * p.x * s - up.z * p.y * s,
  ];
};

/** World point to figure-local units (only exact on the anchor's depth plane; fine for aiming hands). */
export const worldToLocal = (pl: Placement, p: V3): Pt => screenToLocal(pl, project(pl.cam, p));
