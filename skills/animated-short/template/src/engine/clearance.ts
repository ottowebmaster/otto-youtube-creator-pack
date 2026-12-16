import {PerspectiveCamera, Vector3} from 'three';
import {V3, project} from './camera';
import {FrameSize, frameOf} from './frame';
import {Occluder, occluderShape} from './depth';
import {Pt} from './placement';

/**
 * Catch set geometry that cuts across or sweeps over the frame during a camera move: a bank, a wall,
 * the ground rising into the lens. Declare the solids near the camera path (as Occluders, the same
 * boxes you give <Cast>) and the points the shot is about (faces, the prop), and check every frame.
 *
 *   const issues = clearance(cam, SOLIDS, [heroHead, desk]);
 *   if (issues.length) console.warn(`S12 f${frame}`, issues);   // shows in the render log
 *
 * Reports:
 *  - 'lens'  : a solid comes within `margin` of the camera inside the view (it fills the frame / slides past the lens);
 *  - 'blocks': a solid lies between the camera and a subject point;
 *  - 'below' : the camera itself has dropped below the ground plane y = groundY (pass groundY to check).
 */
export type ClearanceIssue = {kind: 'lens' | 'blocks' | 'below'; solid?: string; subject?: number};

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

const onScreen = (poly: Pt[], fr: FrameSize) => poly.some((p) => p.x > -50 && p.x < fr.w + 50 && p.y > -50 && p.y < fr.h + 50);

export const clearance = (cam: PerspectiveCamera, solids: Occluder[], subjects: V3[] = [], margin = 0.25, groundY?: number): ClearanceIssue[] => {
  const out: ClearanceIssue[] = [];
  for (const s of solids) {
    const near = occluderShape(cam, s, margin);
    if (near && onScreen(near, frameOf(cam))) out.push({kind: 'lens', solid: s.name});
    subjects.forEach((p, i) => {
      const sp = project(cam, p);
      const shape = occluderShape(cam, s, sp.depth - 0.02);
      if (shape && inside(sp, shape)) out.push({kind: 'blocks', solid: s.name, subject: i});
    });
  }
  if (groundY !== undefined) {
    const camPos = new Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (camPos.y < groundY + 0.02) out.push({kind: 'below'});
  }
  return out;
};
