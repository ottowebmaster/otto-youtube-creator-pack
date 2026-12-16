import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Actor, CamPose, DustPuff, Scene, V3, blinks, camMove, drift, ease, makeCamera, placeStick, prog, project} from '../../engine';
import {SetView, useSet} from '../../sets';
import {wordFrame} from './data';
import {BIN, BIN_H, CAST, FlyingPlane, LEAD_AT, ROOM, binSolid, heading, shotCaps} from './kit';

/** Where the plane is (world), u = 0 high above and to the right of the bin .. 1 stuck nose-down in it. */
const planeAt = (u: number): V3 => [BIN[0] + 0.5 * (1 - u) * (1 - u) + 0.08 * Math.sin(u * Math.PI), 2.4 - (2.4 - (BIN_H + 0.03)) * u, BIN[2] - 0.03];

/**
 * 2. "It nosedives straight into the bin."
 * Closer on the lead and the bin. The plane drops in from the top and sticks nose-down in the bin: it is a 2D
 * <Actor> standing just behind the bin's centre, so the bin (an occluder) hides the part that went in.
 * The lead follows it down with her eyes and flinches when it lands.
 */
export const Shot02: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet(ROOM.set, ROOM.props);
  const look: V3 = [-0.42, 0.5, (BIN[2] + LEAD_AT[2]) / 2];
  const from: CamPose = {pos: [look[0] - 0.15, 0.62, look[2] + 3.6], look, fov: 44, roll: -1};
  const to: CamPose = {pos: [look[0] + 0.05, 0.6, look[2] + 3.3], look: [look[0] + 0.03, look[1], look[2]], fov: 44, roll: 0.6};
  const pose = drift(camMove(frame, from, to, -4, d + 4, ease.inOut), frame, 9, 0.008);
  const cam = makeCamera(pose);

  const land = wordFrame(2, 'bin');
  const u = prog(frame, 0, land, ease.in);
  const p = planeAt(u);
  const sp = project(cam, p);
  const ahead = project(cam, planeAt(Math.min(1, u + 0.04)));
  const angle = u >= 1 ? 72 : heading(sp, ahead);
  const k = placeStick(cam, [p[0], 0, p[2]]).k;
  const rim = project(cam, [BIN[0], BIN_H, BIN[2]]);

  // the lead: eyes follow it down, a flinch on landing (squash, lean back), then a flat stare
  const hit = prog(frame, land, land + 5, ease.out);
  const settle = prog(frame, land + 5, land + 14, ease.inOut);
  const flinch = hit * (1 - settle);
  return (
    <Scene
      id="s02"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={[...set.occluders, binSolid]}
      people={[
        {
          id: 'lead',
          outfit: CAST.lead,
          at: LEAD_AT,
          pose: {
            facing: 0.35,
            expr: frame < land ? 'worried' : frame < land + 10 ? 'shocked' : 'deadpan',
            lean: -7 * flinch,
            stretch: 1 - 0.06 * flinch,
            headX: -8 * flinch,
            gaze: {x: 3, y: -5 + 9 * u},
            browL: 7 * hit,
            browR: 7 * hit,
            blink: blinks(frame, [land + 2]),
          },
        },
        {id: 'friend', outfit: CAST.friend, at: set.spots[2], pose: {facing: -0.3, expr: frame < land ? 'calm' : 'smug', headTilt: 5, blink: blinks(frame, [20])}},
      ]}
      actors2d={() => [
        <Actor key="plane" at={[BIN[0], 0, BIN[2] - 0.03]}>
          <FlyingPlane x={sp.x} y={sp.y} angle={angle} k={k} />
        </Actor>,
      ]}
      extra2d={() => <DustPuff x={rim.x} y={rim.y} size={60} t={prog(frame, land - 1, land + 16, ease.out)} color="#cfc6b8" />}
      captions={shotCaps(2)}
    />
  );
};

/** Exported for Shot03, which starts where this one ends. */
export const PLANE_IN_BIN = planeAt(1);
