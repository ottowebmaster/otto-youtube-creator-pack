import React, {createContext, useContext, useId} from 'react';
import {PerspectiveCamera, Vector3} from 'three';
import {V3, project} from './camera';
import {frameOf} from './frame';
import {Pt} from './placement';
import {rigFor} from './rig';

/**
 * Depth for the 2D layer.
 *
 * Characters and 2D props are SVG drawn over the 3D canvas, so nothing in the set can hide them and
 * their order is the order they are written in. This file fixes both:
 *
 *  - <Cast> sorts its <Actor>s far to near by distance from the camera (whatever order they are written in).
 *  - Occluders are 3D boxes / quads (desk, counter, fence, wall piece, door leaf, train side). Each Actor is
 *    masked wherever an occluder that is NEARER than the actor covers the screen. The test is exact for a
 *    flat cut-out standing at the actor's anchor: the occluder is clipped to the part in front of the
 *    actor's depth plane, projected, and its convex hull cut out of the actor.
 *
 * Everything is pure maths on the shot camera (makeCamera(pose)), so it is deterministic and per frame.
 */

// ---------------------------------------------------------------- occluders

/** A convex solid (or a flat convex polygon) given by its faces in world space. */
export type Occluder = {faces: V3[][]; name?: string};

const rotYv = (p: V3, a: number): V3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Box occluder: centre, full size [w, h, d], turned rotY radians about the vertical (same as RBox rot[1]). */
export const occBox = (center: V3, size: V3, rotY = 0, name?: string): Occluder => {
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const c = (sx: number, sy: number, sz: number): V3 => add(center, rotYv([sx * hx, sy * hy, sz * hz], rotY));
  const v = [c(-1, -1, -1), c(1, -1, -1), c(1, 1, -1), c(-1, 1, -1), c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)];
  const f = (...i: number[]) => i.map((k) => v[k]);
  return {name, faces: [f(0, 1, 2, 3), f(4, 5, 6, 7), f(0, 1, 5, 4), f(3, 2, 6, 7), f(0, 3, 7, 4), f(1, 2, 6, 5)]};
};

/** Box occluder from its world min / max corners (axis-aligned). */
export const occMinMax = (min: V3, max: V3, name?: string): Occluder =>
  occBox([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], [max[0] - min[0], max[1] - min[1], max[2] - min[2]], 0, name);

/** Flat convex polygon occluder (a sign, a window sill face, a train side): corners in order. */
export const occQuad = (pts: V3[], name?: string): Occluder => ({name, faces: [pts]});

/** Move / turn an occluder (for things that animate: a door leaf, a cart). */
export const occTransform = (o: Occluder, offset: V3, rotY = 0, pivot: V3 = [0, 0, 0]): Occluder => ({
  name: o.name,
  faces: o.faces.map((f) => f.map((p) => add(add(rotYv([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], rotY), pivot), offset))),
});

// ---------------------------------------------------------------- projection

const NEAR = 0.03;

/** Clip a camera-space polygon to keep depth (= -z) between lo and hi. */
const clipDepth = (poly: Vector3[], lo: number, hi: number): Vector3[] => {
  const pass = (pts: Vector3[], inside: (p: Vector3) => boolean, at: (a: Vector3, b: Vector3) => number) => {
    const out: Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ia = inside(a);
      const ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(a.clone().lerp(b, at(a, b)));
    }
    return out;
  };
  let p = pass(poly, (v) => -v.z <= hi, (a, b) => (hi + a.z) / (a.z - b.z));
  if (p.length) p = pass(p, (v) => -v.z >= lo, (a, b) => (lo + a.z) / (a.z - b.z));
  return p;
};

const hull = (pts: Pt[]): Pt[] => {
  if (pts.length < 3) return pts;
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const p of s) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
};

/**
 * Screen shape (frame px, convex) of the part of an occluder that lies nearer to the camera than `depth`.
 * Null when none of it is nearer. `depth` is view depth (project(cam, p).depth).
 */
export const occluderShape = (cam: PerspectiveCamera, o: Occluder, depth: number): Pt[] | null => {
  const inv = cam.matrixWorldInverse;
  const fr = frameOf(cam);
  const pts: Pt[] = [];
  for (const face of o.faces) {
    const cs = face.map((p) => new Vector3(p[0], p[1], p[2]).applyMatrix4(inv));
    for (const v of clipDepth(cs, NEAR, depth)) {
      const q = v.clone().applyMatrix4(cam.projectionMatrix);
      pts.push({x: (q.x * 0.5 + 0.5) * fr.w, y: (-q.y * 0.5 + 0.5) * fr.h});
    }
  }
  const h = hull(pts);
  return h.length >= 3 ? h : null;
};

/** All occluder shapes that can hide something standing at view depth `depth`. */
export const occluderShapes = (cam: PerspectiveCamera, occluders: Occluder[], depth: number): Pt[][] =>
  occluders.map((o) => occluderShape(cam, o, depth)).filter((p): p is Pt[] => p !== null);

const polyPoints = (p: Pt[]) => p.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(' ');

/** An SVG <mask> that is white everywhere except the given polygons. Coordinates in the user space where it is used. */
export const HoleMask: React.FC<{id: string; polys: Pt[][]}> = ({id, polys}) => (
  <mask id={id} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x={-20000} y={-20000} width={40000} height={40000}>
    <rect x={-20000} y={-20000} width={40000} height={40000} fill="#fff" />
    {polys.map((p, i) => (
      <polygon key={i} points={polyPoints(p)} fill="#000" />
    ))}
  </mask>
);

// ---------------------------------------------------------------- body-only occlusion (read by StickFigure)

/**
 * Set by an <Actor occlude="body">: the occluder shapes (frame px) that should hide this actor's body
 * but not its arms and hands. StickFigure reads it; other drawings ignore it.
 */
export const BodyOcclusion = createContext<Pt[][] | null>(null);
export const useBodyOcclusion = () => useContext(BodyOcclusion);

/**
 * Set by an <Actor handsBehind={[...]}>: the screen shapes (frame px) of solids that this actor's hands go
 * behind or into (a pot on the table, a box being rummaged, a sink). StickFigure masks every hand marked
 * `into: true` (and its arm) with them, whatever the depth order. Other drawings ignore it.
 */
export const HandOcclusion = createContext<Pt[][] | null>(null);
export const useHandOcclusion = () => useContext(HandOcclusion);

// ---------------------------------------------------------------- the cast

export type ActorProps = {
  /** 3D anchor (feet) used for depth. Or pass `pl` (a placeStick result). */
  at?: V3;
  pl?: {anchor: V3};
  /** world units added to the depth: + draws it as if farther (sorting and occlusion) */
  bias?: number;
  /**
   * 'all' (default): occluders nearer than the actor hide everything it draws.
   * 'body': hide the body but keep the arms and hands (a seated man with his hands on the desk). Stick only.
   * 'none': never hidden (speech bubbles, effects).
   */
  occlude?: 'all' | 'body' | 'none';
  /** override the depth plane used for occlusion only (sorting still uses `at`) */
  clipDepth?: number;
  /**
   * Solids this actor's hands reach behind or into. 2D hands are drawn over the 3D set, so a hand
   * reaching to the far side of a pot would show in front of it; list the pot here (occBox round it) and set
   * `into: true` on that hand in the pose. Only marked hands and their arms are hidden, by the whole solid.
   */
  handsBehind?: Occluder[];
  children?: React.ReactNode;
};

/** One character or 2D prop in a <Cast>. Renders its children; the Cast decides order and masking. */
export const Actor: React.FC<ActorProps> = ({children}) => <>{children}</>;

/**
 * Draws its <Actor> children far to near from `cam`, each masked by the `occluders` in front of it.
 * Non-Actor children are drawn last, on top, untouched. Put it inside a Layer2D.
 * `id` must be unique in the frame (it names the SVG masks).
 */
export const Cast: React.FC<{cam: PerspectiveCamera; occluders?: Occluder[]; id?: string; children: React.ReactNode}> = ({cam, occluders = [], id, children}) => {
  const auto = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const base = id ?? `cast${auto}`;
  const items = React.Children.toArray(children);
  const actors: {el: React.ReactElement<ActorProps>; depth: number; i: number}[] = [];
  const rest: React.ReactNode[] = [];
  items.forEach((el, i) => {
    if (React.isValidElement(el) && el.type === Actor) {
      const p = el.props as ActorProps;
      const anchor = p.at ?? p.pl?.anchor;
      const depth = anchor ? project(cam, anchor).depth + (p.bias ?? 0) : 0;
      actors.push({el: el as React.ReactElement<ActorProps>, depth, i});
    } else rest.push(el);
  });
  // far to near; ties keep written order
  actors.sort((a, b) => b.depth - a.depth || a.i - b.i);
  return (
    <g>
      {actors.map(({el, depth, i}) => {
        const p = el.props;
        const mode = p.occlude ?? 'all';
        const polys = mode === 'none' ? [] : occluderShapes(cam, occluders, p.clipDepth ?? depth);
        const key = el.key ?? i;
        const handPolys = p.handsBehind?.length ? occluderShapes(cam, p.handsBehind, 1e6) : [];
        const inner = handPolys.length ? <HandOcclusion.Provider value={handPolys}>{p.children}</HandOcclusion.Provider> : p.children;
        if (!polys.length) return <g key={key}>{inner}</g>;
        if (mode === 'body') {
          return (
            <BodyOcclusion.Provider key={key} value={polys}>
              <g>{inner}</g>
            </BodyOcclusion.Provider>
          );
        }
        const mid = `${base}-m${i}`;
        return (
          <g key={key}>
            <defs>
              <HoleMask id={mid} polys={polys} />
            </defs>
            <g mask={`url(#${mid})`}>{inner}</g>
          </g>
        );
      })}
      {rest}
    </g>
  );
};

/** Far-to-near order for anything with an anchor (when you need the order without <Cast>). */
export const sortByDepth = <T,>(cam: PerspectiveCamera, items: T[], anchor: (t: T) => V3): T[] =>
  items
    .map((t, i) => ({t, i, d: project(cam, anchor(t)).depth}))
    .sort((a, b) => b.d - a.d || a.i - b.i)
    .map((x) => x.t);

// ---------------------------------------------------------------- sitting

const STICK_H_SU = 300;

/**
 * Sit a stick on a chair: give the top-centre of the chair seat and the character height (CHAR_H).
 * The hip height comes from the theme's rig (a long-legged theme sits lower).
 * Returns the anchor to pass to placeStick / Actor: the feet hang below the hips (the legs are not bent,
 * so they must be hidden by the desk in front, a declared occluder). Do not draw a StickShadow at this
 * anchor; the chair casts the shadow.
 */
export const seat = (seatTop: V3, charH: number): V3 => [seatTop[0], seatTop[1] - (rigFor().hipSu / STICK_H_SU) * charH, seatTop[2]];
