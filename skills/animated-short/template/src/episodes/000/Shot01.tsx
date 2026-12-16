import React from 'react';
import {useCurrentFrame} from 'remotion';
import {CHAR_H, Scene, StickHand, blinks, camMove, drift, ease, localToScreen, makeCamera, placeStick, prog, rigFor, sway, track} from '../../engine';
import {SetView, useSet} from '../../sets';
import {wordFrame} from './data';
import {CAST, FlyingPlane, LEAD_AT, PLANE_SCALE, ROOM, binSolid, heading, roomCam, shotCaps} from './kit';

/**
 * 1. "She folds a paper plane and throws it with all her might."
 * The lead folds the plane at her chest, winds down and back (anticipation), then throws it up and out of the
 * top of frame (overshoot and settle). The friend behind the desk (an occluder) follows it with his eyes. The bin
 * in front of the lead is an occluder too: it hides her foot.
 */
export const Shot01: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet(ROOM.set, ROOM.props);
  const cam0 = roomCam(set.cam);
  const pose = drift(camMove(frame, cam0.from, cam0.to, -4, d + 4, ease.inOut), frame, 3, 0.008);
  const cam = makeCamera(pose);
  const r = rigFor();
  const fold = wordFrame(1, 'folds');
  const wind = wordFrame(1, 'throws');
  const go = wordFrame(1, 'might');

  // right hand (screen right, she faces right): at the chest while folding, down and back on the wind-up,
  // then up and out past her head on the throw. It never crosses her face.
  const chest = {x: r.shoulderX + 18, y: r.shoulderY + 64};
  const low = {x: r.shoulderX + 4, y: r.hipY - 10};
  const high = {x: r.shoulderX + r.arm * 1.35, y: r.headTop + 10};
  const a = track(frame, [[wind - 2, 0], [go - 4, 1, ease.inOut]]); // chest -> low
  const b = track(frame, [[go - 4, 0], [go + 2, 1.08, ease.out], [go + 8, 1, ease.inOut]]); // low -> high
  const hx = chest.x + (low.x - chest.x) * a + (high.x - low.x) * b;
  const hy = chest.y + (low.y - chest.y) * a + (high.y - low.y) * b;
  const released = frame >= go + 1;
  const foldNudge = Math.sin(prog(frame, fold, fold + 14) * Math.PI) * 10;
  const right: StickHand = {x: hx, y: hy - foldNudge, angle: -15 - 40 * b, ...(released ? {} : {holds: 'paperplane' as const, propScale: PLANE_SCALE})};
  // left hand helps fold until "and", then rests
  const helping = frame < wordFrame(1, 'and');
  const left: StickHand | null = helping ? {x: r.shoulderX * 0.3, y: r.shoulderY + 70 + foldNudge * 0.6} : null;

  const lean = track(frame, [[wind - 2, 0], [go - 4, -7, ease.out], [go + 3, 9, ease.out], [go + 12, 4, ease.inOut]]);
  const stretch = 1 + track(frame, [[wind, 0], [go - 4, -0.06], [go + 2, 0.06], [go + 10, 0]]);

  // the plane after release: from the hand, up and right, out of the top of frame in 10 frames
  const pl = placeStick(cam, LEAD_AT, CHAR_H);
  const start = localToScreen(pl, high);
  const t = prog(frame, go + 1, go + 11, ease.in);
  const pos = (u: number) => ({x: start.x + 260 * u, y: start.y - 1100 * u * u - 120 * u});
  const now = pos(t);
  const next = pos(Math.min(1, t + 0.05));

  return (
    <Scene
      id="s01"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={[...set.occluders, binSolid]}
      people={[
        {
          id: 'lead',
          outfit: CAST.lead,
          at: LEAD_AT,
          pose: {
            facing: 0.45,
            expr: frame < wind ? 'calm' : frame < go ? 'smug' : 'happy',
            lean,
            stretch,
            headTilt: frame < wind ? 6 + sway(frame, 2, 40) * 3 : -6 * b,
            gaze: frame < go ? {x: 4, y: 2} : {x: 3, y: -5},
            browL: frame < wind ? 0 : 4,
            browR: frame < wind ? 0 : 4,
            blink: blinks(frame, [14, 70]),
            hands: [left, right],
          },
        },
        {
          id: 'friend',
          outfit: CAST.friend,
          at: set.spots[2],
          pose: {facing: -0.3, expr: frame < go ? 'calm' : 'shocked', headTilt: frame < go ? 4 : -8 * prog(frame, go, go + 8, ease.out), gaze: frame < go ? {x: -4, y: 1} : {x: -2, y: -5}, blink: blinks(frame, [30])},
        },
      ]}
      extra2d={() => (released && t < 1 ? <FlyingPlane x={now.x} y={now.y} angle={heading(now, next)} k={pl.k} /> : null)}
      captions={shotCaps(1)}
    />
  );
};
