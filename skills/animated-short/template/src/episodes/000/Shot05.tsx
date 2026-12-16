import React from 'react';
import {useCurrentFrame} from 'remotion';
import {CHAR_H, Scene, StickHand, StickPose, blinks, camMove, drift, ease, localToScreen, makeCamera, placeStick, prog, rigFor, sway, track} from '../../engine';
import {SetView, useSet} from '../../sets';
import {wordFrame} from './data';
import {CAST, FlyingPlane, OUTDOOR, PLANE_SCALE, heading, shotCaps} from './kit';
import {OUT_AT} from './Shot04';

/**
 * 5. "where the wind carries it away."
 * She winds down and throws; the wind takes the plane up and to the right in a wobbling climb, out of the top of
 * frame. She hops and cheers. The camera pushes in and tilts up a little after the plane.
 */
export const Shot05: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet(OUTDOOR.set, OUTDOOR.props);
  const r = rigFor();
  const go = wordFrame(5, 'wind');
  const tilt = prog(frame, go, d, ease.inOut);
  const base = set.cam.to;
  const from = {...base, pos: [base.pos[0], 0.66, base.pos[2] + 0.2] as typeof base.pos};
  const to = {...base, pos: [base.pos[0] + 0.05, 0.64, base.pos[2] - 0.15] as typeof base.pos, look: [base.look[0] + 0.1, base.look[1] + 0.25 * tilt, base.look[2]] as typeof base.look};
  const pose = drift(camMove(frame, from, to, -4, d + 4, ease.inOut), frame, 6, 0.01);
  const cam = makeCamera(pose);
  const pl = placeStick(cam, OUT_AT, CHAR_H);

  // the throw: chest -> low (anticipation) -> high and out (overshoot), as in shot 1
  const chest = {x: r.shoulderX + 26, y: r.shoulderY + 62};
  const low = {x: r.shoulderX + 4, y: r.hipY - 10};
  const high = {x: r.shoulderX + r.arm * 1.35, y: r.headTop + 10};
  const a = track(frame, [[go - 10, 0], [go - 3, 1, ease.inOut]]);
  const b = track(frame, [[go - 3, 0], [go + 3, 1.08, ease.out], [go + 9, 1, ease.inOut]]);
  const released = frame >= go + 2;
  const cheer = track(frame, [[go + 10, 0], [go + 18, 1, ease.out]]);
  const throwHand: StickHand = {
    x: chest.x + (low.x - chest.x) * a + (high.x - low.x) * b,
    y: chest.y + (low.y - chest.y) * a + (high.y - low.y) * b,
    angle: -12 - 40 * b,
    ...(released ? {} : {holds: 'paperplane' as const, propScale: PLANE_SCALE}),
  };
  const hands: StickPose['hands'] =
    cheer > 0
      ? [
          {x: -(r.shoulderX + 40 * cheer), y: r.shoulderY + 70 - 130 * cheer},
          {x: r.shoulderX + 40 * cheer, y: r.shoulderY + 70 - 130 * cheer},
        ]
      : [null, throwHand];
  const hop = Math.sin(Math.min(1, Math.max(0, (frame - go - 12) / 12)) * Math.PI);

  // the plane: a wobbling climb up and right, out of the top of frame
  const start = localToScreen(pl, high);
  const t = prog(frame, go + 2, d - 4, ease.inOut);
  const path = (u: number) => ({x: start.x + 520 * u + 40 * Math.sin(u * 9), y: start.y - 1500 * u + 60 * Math.sin(u * 6)});
  const now = path(t);
  const next = path(Math.min(1, t + 0.02));
  return (
    <Scene
      id="s05"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={set.occluders}
      people={[
        {
          id: 'lead',
          outfit: CAST.lead,
          at: OUT_AT,
          pose: {
            facing: 0.3,
            expr: frame < go ? 'smug' : cheer > 0.2 ? 'laughing' : 'happy',
            lean: track(frame, [[go - 10, 0], [go - 3, -6, ease.out], [go + 4, 8, ease.out], [go + 12, 2, ease.inOut]]),
            stretch: 1 + 0.06 * hop,
            lift: 16 * hop,
            headTilt: -8 * prog(frame, go, go + 10, ease.out) + sway(frame, 3, 40) * 2,
            gaze: released ? {x: 3, y: -5} : {x: 3, y: 0},
            blink: blinks(frame, [10]),
            hands,
          },
        },
      ]}
      extra2d={() => (released ? <FlyingPlane x={now.x} y={now.y} angle={heading(now, next)} k={pl.k * (1 - 0.45 * t)} /> : null)}
      captions={shotCaps(5)}
    />
  );
};
