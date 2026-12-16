import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Scene, V3, blinks, camMove, drift, ease, lerp, prog, rigFor, walkCycle} from '../../engine';
import {SetView, useSet} from '../../sets';
import {CAST, OUTDOOR, PLANE_SCALE, shotCaps} from './kit';

/** Where the lead stops outdoors (Shot05 starts here). */
export const OUT_AT: V3 = [-0.15, 0, 0.05];

/** 4. "and tries again outside," Outdoors: the lead walks in from the left with the plane and stops, determined. */
export const Shot04: React.FC<{durationInFrames: number}> = ({durationInFrames: d}) => {
  const frame = useCurrentFrame();
  const set = useSet(OUTDOOR.set, OUTDOOR.props);
  const pose = drift(camMove(frame, {...set.cam.from, pos: [set.cam.from.pos[0] - 0.2, 0.66, set.cam.from.pos[2]]}, set.cam.to, -4, d + 4, ease.inOut), frame, 4, 0.01);
  const r = rigFor();
  // walk in from beyond the left edge (her entrance), then stop with a small settle
  const stop = 32;
  const t = prog(frame, 0, stop, ease.out);
  const at: V3 = [lerp(-1.45, OUT_AT[0], t), 0, OUT_AT[2]];
  const walking = frame < stop;
  const w = walkCycle(frame, 7, 24, 1, walking ? 1 - prog(frame, stop - 8, stop) * 0.7 : 0);
  const settle = prog(frame, stop, stop + 8, ease.out);
  return (
    <Scene
      id="s04"
      pose={pose}
      set={(shadows) => <SetView set={set}>{shadows}</SetView>}
      occluders={set.occluders}
      people={[
        {
          id: 'lead',
          outfit: CAST.lead,
          at,
          pose: {
            ...w,
            facing: walking ? 0.6 : 0.6 - 0.3 * settle,
            stretch: walking ? w.stretch : 1 - 0.05 * Math.sin(settle * Math.PI),
            expr: walking ? 'calm' : 'smug',
            headTilt: walking ? 0 : -5 * settle,
            browL: 5 * settle,
            blink: blinks(frame, [40]),
            hands: [null, {x: r.shoulderX + 26, y: r.shoulderY + 62 + 6 * w.swing, holds: 'paperplane', angle: -12, propScale: PLANE_SCALE}],
          },
        },
      ]}
      captions={shotCaps(4)}
    />
  );
};
