import React from 'react';
import {CamPose, Caption, Occluder, PROP, V3, castOf, occBox, setOf} from '../../engine';
import {EPISODE, caps} from './data';

/**
 * Episode 000: everything the shots share. Outfits and set dressings come from shots.json (through data.ts),
 * so the cast sheet (`npm run cast -- episodes/000-example`) and the video always agree.
 */

export const CAST = {lead: castOf(EPISODE, 'LEAD').outfit, friend: castOf(EPISODE, 'FRIEND').outfit};
export const ROOM = setOf(EPISODE, 'ROOM');
export const OUTDOOR = setOf(EPISODE, 'OUTDOOR');

/** The key word of each shot's captions (numbers are added automatically when the theme says so). */
export const KEY: Record<number, string[]> = {1: ['might'], 2: ['bin'], 3: ['fishes'], 4: ['outside'], 5: ['wind']};
export const shotCaps = (id: number): Caption[] => caps(id, KEY[id] ?? []);

/** In the room the lead stands just left of the desk; the bin stands in front of her, to her right. */
export const LEAD_AT: V3 = [-0.88, 0, -0.95];

/** The bin: where shots.json puts it, its solid (people and the plane go behind it) and a point inside it. */
const binProp = ROOM.props.find((p) => typeof p !== 'string' && p.kind === 'bin') as {x: number; z: number};
export const BIN: V3 = [binProp.x, 0, binProp.z];
export const BIN_H = 0.44;
export const binSolid: Occluder = occBox([BIN[0], BIN_H / 2, BIN[2]], [0.34, BIN_H, 0.34], 0, 'bin');
/** A point inside the bin, below the rim: where the plane lands and where the lead's hand reaches. */
export const BIN_INSIDE: V3 = [BIN[0], 0.2, BIN[2] - 0.03];

/** The room camera: the set's push, aimed between the friend (behind the desk) and the lead. */
export const roomCam = (cam: {from: CamPose; to: CamPose}, dx = -0.4): {from: CamPose; to: CamPose} => {
  const sh = (p: CamPose): CamPose => ({...p, pos: [p.pos[0] + dx, p.pos[1], p.pos[2]], look: [p.look[0] + dx, p.look[1], p.look[2]]});
  return {from: sh(cam.from), to: sh(cam.to)};
};

/** Size of the held plane relative to the body (the same in the hand and in flight). */
export const PLANE_SCALE = 0.8;

/**
 * A plane in flight, in frame pixels: at (x, y), nose along `angle` degrees, `k` = screen px per stick unit at
 * its depth (placeStick(cam, point).k), so it is exactly the size it was in the hand.
 */
export const FlyingPlane: React.FC<{x: number; y: number; angle: number; k: number}> = ({x, y, angle, k}) => {
  const P = PROP.paperplane;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${k * PLANE_SCALE})`}>
      <P />
    </g>
  );
};

/** Angle in degrees of travel from screen point a to b (for pointing a plane's nose along its path). */
export const heading = (a: {x: number; y: number}, b: {x: number; y: number}) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
