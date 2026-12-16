import React from 'react';
import {V3} from './camera';
import {RBox} from './Stage3D';
import {Occluder, occBox, occTransform} from './depth';
import {currentTheme, shade} from '../theme';

/**
 * Walls with real holes in them, and doors that swing on their hinges.
 *
 * A door or window painted on a wall shows wall colour when it "opens". Here the wall is built from
 * pieces around a real hole, with a dark room (or whatever you put there) behind it, and the door leaf
 * is its own box turning about its hinge edge.
 *
 * Wall local frame: x along the wall (centre 0), y up from the floor, z through it, front face at +t/2.
 * The wall is placed with `pos` (centre of its base, middle of its thickness) and turned `rotY` radians.
 * "in" = away from the front face (into the room behind), "out" = toward the front.
 */

export type DoorSpec = {
  /** 0 shut .. 1 fully open (maxAngle) */
  open: number;
  color?: string;
  /** hinge on the screen-left (from the front) or right edge */
  hinge?: 'left' | 'right';
  swing?: 'in' | 'out';
  /** degrees at open = 1 */
  maxAngle?: number;
  knob?: string;
  /** leaf thickness */
  t?: number;
};

export type Opening = {
  /** centre of the opening along the wall (local x) */
  x: number;
  w: number;
  h: number;
  /** bottom of the opening above the floor: 0 for a door, ~0.9 for a window */
  sill?: number;
  door?: DoorSpec;
  /** casing colour round the hole on the front face (omit for none) */
  frame?: string;
};

export type WallSpec = {
  pos: V3;
  rotY?: number;
  w: number;
  h: number;
  /** thickness */
  t?: number;
  color: string;
  openings: Opening[];
  /** what shows through the holes: a dark recess (default) or nothing (you build the next room yourself) */
  behind?: 'dark' | 'none';
  /** depth of the dark recess behind each hole */
  roomDepth?: number;
  darkColor?: string;
};

type LBox = {c: V3; s: V3; color: string; name: string};

/** casing pieces stand this far into the hole, so their inner faces never share a plane with the wall's reveal (that shimmers) */
const FRAME_IN = 0.004;
const FRAME_W = 0.07;
const FRAME_D = 0.04;

/** The wall pieces around the openings, in wall-local coordinates. */
const wallPieces = (spec: WallSpec): LBox[] => {
  const t = spec.t ?? 0.12;
  const W = spec.w;
  const H = spec.h;
  const ops = [...spec.openings].sort((a, b) => a.x - b.x);
  const out: LBox[] = [];
  let x0 = -W / 2;
  ops.forEach((o, i) => {
    const l = o.x - o.w / 2;
    const r = o.x + o.w / 2;
    const sill = o.sill ?? 0;
    if (l - x0 > 1e-4) out.push({c: [(x0 + l) / 2, H / 2, 0], s: [l - x0, H, t], color: spec.color, name: `wall-${i}`});
    const top = sill + o.h;
    if (H - top > 1e-4) out.push({c: [o.x, (top + H) / 2, 0], s: [o.w, H - top, t], color: spec.color, name: `header-${i}`});
    if (sill > 1e-4) out.push({c: [o.x, sill / 2, 0], s: [o.w, sill, t], color: spec.color, name: `sill-${i}`});
    x0 = r;
  });
  if (W / 2 - x0 > 1e-4) out.push({c: [(x0 + W / 2) / 2, H / 2, 0], s: [W / 2 - x0, H, t], color: spec.color, name: 'wall-end'});
  return out;
};

/** Leaf box in hinge-local coordinates (origin at the hinge, bottom) and its turn. */
const leaf = (o: Opening, wallT: number) => {
  const d = o.door!;
  const dt = d.t ?? 0.05;
  const lw = o.w - 0.012;
  const lh = o.h - 0.01;
  const dir = (d.hinge ?? 'left') === 'left' ? 1 : -1;
  const ang = ((d.maxAngle ?? 100) * Math.PI) / 180 * Math.max(0, Math.min(1, d.open)) * dir * ((d.swing ?? 'in') === 'in' ? 1 : -1);
  // hinge line: the opening edge, set back so the shut leaf sits flush with the back face
  const hinge: V3 = [o.x - (dir * o.w) / 2 + dir * 0.006, (o.sill ?? 0) + 0.005, -wallT / 2 + dt / 2];
  return {dt, lw, lh, dir, ang, hinge, centre: [(dir * lw) / 2, lh / 2, 0] as V3};
};

const toWorld = (spec: WallSpec, o: Occluder) => occTransform(o, spec.pos, spec.rotY ?? 0);

/**
 * Occluders for a wall: every piece around the holes, the open-door leaves, and (for 'dark') the recess
 * walls. Pass them to <Cast occluders>: someone in the room behind shows only through the hole, and
 * someone behind a door leaf is hidden by it.
 */
export const wallOccluders = (spec: WallSpec): Occluder[] => {
  const t = spec.t ?? 0.12;
  const occ: Occluder[] = wallPieces(spec).map((p) => toWorld(spec, occBox(p.c, p.s, 0, p.name)));
  for (const o of spec.openings) {
    if (!o.door) continue;
    const L = leaf(o, t);
    const local = occTransform(occBox(L.centre, [L.lw, L.lh, L.dt], 0, 'door'), L.hinge, L.ang);
    occ.push(toWorld(spec, local));
  }
  return occ;
};

/** A door leaf: hinge-local (origin at the bottom of the hinge edge, leaf extending toward +x * dir). */
export const DoorLeaf: React.FC<{w: number; h: number; t?: number; dir?: 1 | -1; color?: string; knob?: string}> = ({w, h, t = 0.05, dir = 1, color = currentTheme().palette.wood, knob = currentTheme().palette.highlight}) => {
  const cx = (dir * w) / 2;
  return (
    <group>
      <RBox size={[w, h, t]} pos={[cx, h / 2, 0]} r={0.015} color={color} />
      {/* two raised panels each side */}
      {[1, -1].map((side) => (
        <group key={side}>
          <RBox size={[w * 0.62, h * 0.36, 0.02]} pos={[cx, h * 0.7, (side * t) / 2]} r={0.01} color={color} rough={0.7} cast={false} />
          <RBox size={[w * 0.62, h * 0.3, 0.02]} pos={[cx, h * 0.27, (side * t) / 2]} r={0.01} color={color} rough={0.7} cast={false} />
          <mesh position={[dir * w * 0.84, h * 0.48, side * (t / 2 + 0.03)]} castShadow>
            <sphereGeometry args={[0.035, 14, 10]} />
            <meshStandardMaterial color={knob} roughness={0.35} metalness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** The wall, its holes, casings, dark recesses and door leaves. Inside Stage3D. */
export const WallWithOpening: React.FC<WallSpec & {children?: React.ReactNode}> = (spec) => {
  const t = spec.t ?? 0.12;
  const pieces = wallPieces(spec);
  const dark = spec.darkColor ?? currentTheme().palette.dark;
  const depth = spec.roomDepth ?? 1.2;
  return (
    <group position={spec.pos} rotation={[0, spec.rotY ?? 0, 0]}>
      {pieces.map((p) => (
        <RBox key={p.name} size={p.s} pos={p.c} r={0.01} color={p.color} />
      ))}
      {spec.openings.map((o, i) => {
        const sill = o.sill ?? 0;
        const cy = sill + o.h / 2;
        const back = -t / 2;
        return (
          <group key={i}>
            {(spec.behind ?? 'dark') === 'dark' ? (
              // an open-fronted dark box behind the hole, a little bigger than it so no edge shows
              <group>
                <RBox size={[o.w + 0.3, o.h + 0.3, 0.04]} pos={[o.x, cy, back - depth]} r={0.005} color={dark} rough={1} cast={false} />
                <RBox size={[0.04, o.h + 0.3, depth]} pos={[o.x - o.w / 2 - 0.15, cy, back - depth / 2]} r={0.005} color={dark} rough={1} cast={false} />
                <RBox size={[0.04, o.h + 0.3, depth]} pos={[o.x + o.w / 2 + 0.15, cy, back - depth / 2]} r={0.005} color={dark} rough={1} cast={false} />
                <RBox size={[o.w + 0.3, 0.04, depth]} pos={[o.x, sill + o.h + 0.15, back - depth / 2]} r={0.005} color={dark} rough={1} cast={false} />
                <RBox size={[o.w + 0.3, 0.04, depth]} pos={[o.x, sill - 0.02, back - depth / 2]} r={0.005} color={shade(dark, 0.12)} rough={1} cast={false} />
              </group>
            ) : null}
            {o.frame ? (
              <group>
                <RBox size={[FRAME_W, o.h + FRAME_W, t + FRAME_D * 2]} pos={[o.x - o.w / 2 - FRAME_W / 2 + FRAME_IN, sill + (o.h + FRAME_W) / 2 - (sill > 0 ? FRAME_W / 2 : 0), 0]} r={0.012} color={o.frame} />
                <RBox size={[FRAME_W, o.h + FRAME_W, t + FRAME_D * 2]} pos={[o.x + o.w / 2 + FRAME_W / 2 - FRAME_IN, sill + (o.h + FRAME_W) / 2 - (sill > 0 ? FRAME_W / 2 : 0), 0]} r={0.012} color={o.frame} />
                <RBox size={[o.w + FRAME_W * 2, FRAME_W, t + FRAME_D * 2]} pos={[o.x, sill + o.h + FRAME_W / 2 - FRAME_IN, 0]} r={0.012} color={o.frame} />
                {sill > 0 ? <RBox size={[o.w + FRAME_W * 2.6, FRAME_W, t + FRAME_D * 4]} pos={[o.x, sill - FRAME_W / 2 + FRAME_IN, FRAME_D]} r={0.012} color={o.frame} /> : null}
              </group>
            ) : null}
            {o.door
              ? (() => {
                  const L = leaf(o, t);
                  return (
                    <group position={L.hinge} rotation={[0, L.ang, 0]}>
                      <DoorLeaf w={L.lw} h={L.lh} t={L.dt} dir={L.dir as 1 | -1} color={o.door.color} knob={o.door.knob} />
                    </group>
                  );
                })()
              : null}
          </group>
        );
      })}
      {spec.children}
    </group>
  );
};

/** World point on the wall's front face at local (x, y): for posters (<Decal pos normal={wallNormal(spec)}>) and anchors. */
export const wallPoint = (spec: Pick<WallSpec, 'pos' | 'rotY' | 't'>, x: number, y: number, out = 0): V3 => {
  const a = spec.rotY ?? 0;
  const z = (spec.t ?? 0.12) / 2 + out;
  return [spec.pos[0] + x * Math.cos(a) + z * Math.sin(a), spec.pos[1] + y, spec.pos[2] - x * Math.sin(a) + z * Math.cos(a)];
};

/** Outward normal of the wall's front face. */
export const wallNormal = (spec: Pick<WallSpec, 'rotY'>): V3 => [Math.sin(spec.rotY ?? 0), 0, Math.cos(spec.rotY ?? 0)];
