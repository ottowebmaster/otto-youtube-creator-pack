import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Actor, CHAR_H, CamPose, Scene, StickHand, V3, blinks, camMove, drift, ease, makeCamera, placeStick, project, rigFor, track, worldToLocal} from '../../engine';
import {SetView, useSet} from '../../sets';
import {wordFrame} from './data';
import {BIN, BIN_H, BIN_INSIDE, CAST, FlyingPlane, LEAD_AT, PLANE_SCALE, ROOM, binSolid, shotCaps} from './kit';
import {PLANE_IN_BIN} from './Shot02';

/**
 * 3. "So she fishes it out"
 * Low on the bin. The lead leans over and reaches INTO the bin: her hand goes over the rim and down behind it
 * (the hand is marked `into` and the person lists the bin in `handsBehind`, so the bin hides the hand and the
 * lower arm, whatever the depth order), takes the plane and lifts it out.
 */
export const Shot03: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet(ROOM.set, ROOM.props);
  const look: V3 = [(BIN[0] * 2 + LEAD_AT[0]) / 3, 0.42, (BIN[2] * 2 + LEAD_AT[2]) / 3];
  const from: CamPose = {pos: [look[0] + 0.25, 0.45, look[2] + 2.3], look, fov: 44, roll: 0.8};
  const to: CamPose = {pos: [look[0] + 0.15, 0.47, look[2] + 2.1], look: [look[0], look[1] + 0.03, look[2]], fov: 44, roll: -0.4};
  const pose = drift(camMove(frame, from, to, -4, d + 4, ease.inOut), frame, 11, 0.008);
  const cam = makeCamera(pose);
  const r = rigFor();
  const pl = placeStick(cam, LEAD_AT, CHAR_H);

  const fish = wordFrame(3, 'fishes');
  const out = wordFrame(3, 'out');
  const grab = fish + 6;
  // the hand's path in world space: rest -> over the rim -> inside -> over the rim -> held up
  const over = worldToLocal(pl, [BIN[0], BIN_H + 0.1, BIN[2]]);
  const inside = worldToLocal(pl, BIN_INSIDE);
  const up = worldToLocal(pl, [BIN[0] + 0.02, BIN_H + 0.22, BIN[2] + 0.1]);
  const rest = {x: r.shoulderX + 30, y: r.shoulderY + 95};
  const keys: [number, {x: number; y: number}][] = [[fish - 8, rest], [fish, over], [grab, inside], [out - 2, inside], [out + 4, over], [out + 10, up]];
  const at = (f: number) => {
    if (f <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (f <= keys[i][0]) {
        const [f0, a] = keys[i - 1];
        const [f1, b] = keys[i];
        const t = ease.inOut((f - f0) / Math.max(1, f1 - f0));
        return {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t};
      }
    }
    return keys[keys.length - 1][1];
  };
  const h = at(frame);
  const holding = frame >= grab;
  const hand: StickHand = {x: h.x, y: h.y, angle: holding ? -30 : 60, into: true, ...(holding ? {holds: 'paperplane' as const, propScale: PLANE_SCALE} : {})};

  const reach = track(frame, [[fish - 8, 0], [grab, 1, ease.inOut], [out + 2, 1], [out + 10, 0.2, ease.out]]);
  const sp = project(cam, PLANE_IN_BIN);
  const k = placeStick(cam, [PLANE_IN_BIN[0], 0, PLANE_IN_BIN[2]]).k;
  return (
    <Scene
      id="s03"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={[...set.occluders, binSolid]}
      people={[
        {
          id: 'lead',
          outfit: CAST.lead,
          at: LEAD_AT,
          handsBehind: [binSolid],
          pose: {
            facing: 0.4,
            expr: frame < out ? 'worried' : 'smug',
            lean: 16 * reach,
            stretch: 1 - 0.04 * reach,
            headTilt: 8 * reach,
            gaze: {x: 4, y: 4 - 8 * (frame >= out ? 1 : 0)},
            browL: frame < out ? 5 : -2,
            browR: frame < out ? 5 : 6,
            blink: blinks(frame, [4]),
            hands: [null, hand],
          },
        },
      ]}
      actors2d={() => (holding ? [] : [
        <Actor key="plane" at={[BIN[0], 0, BIN[2] - 0.03]}>
          <FlyingPlane x={sp.x} y={sp.y} angle={72} k={k} />
        </Actor>,
      ])}
      captions={shotCaps(3)}
    />
  );
};
