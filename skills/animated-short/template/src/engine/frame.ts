import {createContext, useContext} from 'react';
import type {PerspectiveCamera} from 'three';

/**
 * Frame size. It comes from theme.format: <ThemeProvider> sets FrameSizeContext and makeCamera(pose) builds
 * cameras for it. Pure maths (project, pixelsPerUnit, occluders, clearance) read the size the camera was
 * made with (frameOf); React pieces (Stage3D, Layer2D, ShotSequence joins) read the context.
 */
export type FrameSize = {w: number; h: number};

export const VERTICAL: FrameSize = {w: 1080, h: 1920};
export const LANDSCAPE: FrameSize = {w: 1920, h: 1080};

export const FrameSizeContext = createContext<FrameSize>(VERTICAL);
export const useFrameSize = () => useContext(FrameSizeContext);

/** The frame a camera projects into: the size given to makeCamera, else vertical. */
export const frameOf = (cam: PerspectiveCamera): FrameSize => (cam.userData?.frame as FrameSize | undefined) ?? VERTICAL;
