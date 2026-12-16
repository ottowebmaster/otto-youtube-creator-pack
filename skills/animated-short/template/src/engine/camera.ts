import {PerspectiveCamera, Vector3} from 'three';
import {EaseFn, ease, lerp, prog, sway} from './motion';
import {FrameSize, frameOf} from './frame';
import {currentTheme} from '../theme';

/** The frame size of the theme being rendered (theme.format). */
export const themeFrame = (): FrameSize => ({w: currentTheme().format.width, h: currentTheme().format.height});

export type V3 = [number, number, number];

export type CamPose = {
  pos: V3;
  look: V3;
  /** vertical field of view in degrees */
  fov: number;
  /** roll in degrees, for small dutch tilts */
  roll?: number;
};

const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Ease a camera from one pose to another over [start, end] frames. */
export const camMove = (
  frame: number,
  from: CamPose,
  to: CamPose,
  start: number,
  end: number,
  e: EaseFn = ease.inOut,
): CamPose => {
  const t = prog(frame, start, end, e);
  return {
    pos: lerp3(from.pos, to.pos, t),
    look: lerp3(from.look, to.look, t),
    fov: lerp(from.fov, to.fov, t),
    roll: lerp(from.roll ?? 0, to.roll ?? 0, t),
  };
};

/** Orbit around `center` on a horizontal circle. angles in degrees, 0 = looking down -Z. */
export const orbitPose = (center: V3, radius: number, angleDeg: number, height: number, fov: number, lookOffset: V3 = [0, 0, 0]): CamPose => {
  const a = (angleDeg * Math.PI) / 180;
  return {
    pos: [center[0] + Math.sin(a) * radius, center[1] + height, center[2] + Math.cos(a) * radius],
    look: [center[0] + lookOffset[0], center[1] + lookOffset[1], center[2] + lookOffset[2]],
    fov,
  };
};

/** Add a slow handheld drift so the camera never rests. amp in world units. */
export const drift = (pose: CamPose, frame: number, seed = 7, amp = 0.01, rollAmp = 0.25): CamPose => ({
  ...pose,
  pos: [
    pose.pos[0] + sway(frame, seed, 45) * amp,
    pose.pos[1] + sway(frame, seed + 3, 52) * amp * 0.7,
    pose.pos[2] + sway(frame, seed + 5, 60) * amp * 0.5,
  ],
  roll: (pose.roll ?? 0) + sway(frame, seed + 9, 70) * rollAmp,
});

/** Shake (impacts). Returns a pose offset by decaying noise starting at `start`. */
export const shake = (pose: CamPose, frame: number, start: number, amp = 0.02, dur = 10, seed = 3): CamPose => {
  const t = frame - start;
  if (t < 0 || t > dur) return pose;
  const k = amp * (1 - t / dur) ** 2;
  return {
    ...pose,
    pos: [pose.pos[0] + sway(frame * 7, seed, 3) * k, pose.pos[1] + sway(frame * 7, seed + 1, 3) * k, pose.pos[2]],
    roll: (pose.roll ?? 0) + sway(frame * 7, seed + 2, 3) * k * 40,
  };
};

/** Apply a pose to a three.js PerspectiveCamera (mutates). */
export const applyPose = (cam: PerspectiveCamera, pose: CamPose, aspect = themeFrame().w / themeFrame().h) => {
  cam.fov = pose.fov;
  cam.aspect = aspect;
  cam.near = 0.02;
  cam.far = 200;
  cam.position.set(...pose.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(...pose.look);
  if (pose.roll) cam.rotateZ((pose.roll * Math.PI) / 180);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
};

/** A standalone camera for 2D projection maths (same result as the one in the canvas). `frame` defaults to the theme's format. */
export const makeCamera = (pose: CamPose, frame: FrameSize = themeFrame()) => {
  const cam = new PerspectiveCamera();
  cam.userData.frame = frame;
  return applyPose(cam, pose, frame.w / frame.h);
};

export type ScreenPt = {x: number; y: number; depth: number};

/** World point to frame pixels. depth = distance along view axis. */
export const project = (cam: PerspectiveCamera, p: V3): ScreenPt => {
  const v = new Vector3(...p);
  const camSpace = v.clone().applyMatrix4(cam.matrixWorldInverse);
  v.project(cam);
  const fr = frameOf(cam);
  return {x: (v.x * 0.5 + 0.5) * fr.w, y: (-v.y * 0.5 + 0.5) * fr.h, depth: -camSpace.z};
};

/** Pixels per world unit at a given view depth. */
export const pixelsPerUnit = (cam: PerspectiveCamera, depth: number) =>
  frameOf(cam).h / 2 / (Math.tan(((cam.fov * Math.PI) / 180) / 2) * Math.max(1e-4, depth));

/** Camera right / up unit vectors in world space. */
export const camAxes = (cam: PerspectiveCamera) => {
  const e = cam.matrixWorld.elements;
  return {right: new Vector3(e[0], e[1], e[2]).normalize(), up: new Vector3(e[4], e[5], e[6]).normalize()};
};
