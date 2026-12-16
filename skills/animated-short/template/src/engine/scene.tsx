import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';
import {CamPose, V3, makeCamera} from './camera';
import {Stage3D} from './Stage3D';
import {Layer2D} from './props2d';
import {Actor, Cast, Occluder} from './depth';
import {Outfit, StickFigure, StickPose, StickShadow, placeStick} from './Stick';
import {TiltShift} from './Shot';
import {Caption, Captions, captionY} from './Captions';
import {CHAR_H} from './props3d';
import {useFrameSize} from './frame';

export type Person = {
  id: string;
  outfit: Outfit;
  /** feet on the ground (or seat(...) for someone sitting) */
  at: V3;
  pose?: StickPose;
  /** draw a shadow under them (default true; false for seated people: the chair casts it) */
  shadow?: boolean;
  occlude?: 'all' | 'body' | 'none';
  /** world height (default CHAR_H) */
  h?: number;
  /** solids that this person's `into: true` hands reach behind (see Actor.handsBehind) */
  handsBehind?: Occluder[];
};

export type Cam = ReturnType<typeof makeCamera>;

/**
 * One shot frame, the standard way: a 3D set, people placed through <Cast> with the set's occluders, the lens,
 * then 2D overlays and captions on top. Most shots are this plus keyed poses and a camera move.
 */
export const Scene: React.FC<{
  pose: CamPose;
  /** the 3D set; `shadows` are the people's shadows, put them inside your set */
  set: (shadows: React.ReactNode) => React.ReactNode;
  people: Person[];
  occluders?: Occluder[];
  /** extra 2D drawn over the cast (speech marks, effects), with the camera to project points */
  extra2d?: (cam: Cam) => React.ReactNode;
  /** extra depth-sorted 2D actors (2D props in the world): return <Actor at> elements */
  actors2d?: (cam: Cam) => React.ReactNode[];
  /** screen overlays (counter chips, labels): above the lens, never blurred */
  overlay?: React.ReactNode;
  captions?: Caption[];
  /** draw the caption line (stills for checking composition only) */
  guide?: boolean;
  /** id prefix, unique per shot */
  id?: string;
  lightTarget?: V3;
}> = ({pose, set, people, occluders = [], extra2d, actors2d, overlay, captions, guide, id = 'shot', lightTarget}) => {
  const cam = makeCamera(pose);
  const fr = useFrameSize();
  return (
    <AbsoluteFill>
      <Stage3D pose={pose} lightTarget={lightTarget}>
        {set(
          <>
            {people
              .filter((p) => p.shadow !== false)
              .map((p) => (
                <StickShadow key={p.id} anchor={p.at} height={p.h ?? CHAR_H} />
              ))}
          </>,
        )}
      </Stage3D>
      <Layer2D>
        <Cast cam={cam} occluders={occluders} id={id}>
          {people.map((p) => (
            <Actor key={p.id} at={p.at} occlude={p.occlude} handsBehind={p.handsBehind}>
              <StickFigure id={`${id}-${p.id}`} outfit={p.outfit} placement={placeStick(cam, p.at, p.h ?? CHAR_H)} pose={p.pose} />
            </Actor>
          ))}
          {actors2d ? actors2d(cam) : null}
        </Cast>
        {extra2d ? extra2d(cam) : null}
        {guide ? <line x1={0} x2={fr.w} y1={captionY()} y2={captionY()} stroke="#ff00aa" strokeWidth={4} strokeDasharray="20 14" opacity={0.8} /> : null}
      </Layer2D>
      <TiltShift />
      {overlay ? <Layer2D>{overlay}</Layer2D> : null}
      {captions ? <Captions items={captions} /> : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- sound

/** One effect in an episode's sfx.json (the format the sound-design step writes). */
export type SfxEffect = {
  id: number | string;
  /** file name inside the folder `srcDir` (relative to public/) */
  file: string;
  /** absolute frame in the episode */
  startFrame: number;
  volume: number;
  trimStartSeconds?: number;
  /** null / missing = play to the end of the file */
  durationSeconds?: number | null;
  fadeInSeconds?: number;
  fadeOutSeconds?: number;
  layer?: string;
  shot?: number;
  purpose?: string;
};

export type SfxFile = {episode?: string; fps: number; srcDir: string; note?: string; effects: SfxEffect[]};

/** Plays every effect of an sfx.json on its absolute frame, trimmed and faded. Put it in the Episode, not in shots. */
export const SfxLayer: React.FC<{sfx: SfxFile}> = ({sfx}) => {
  const FPS = sfx.fps;
  const dir = sfx.srcDir.replace(/^public\//, '').replace(/\/$/, '');
  return (
    <>
      {sfx.effects.map((e) => {
        const dur = e.durationSeconds === null || e.durationSeconds === undefined ? undefined : Math.max(2, Math.round(e.durationSeconds * FPS));
        const fi = Math.round((e.fadeInSeconds ?? 0) * FPS);
        const fo = Math.round((e.fadeOutSeconds ?? 0) * FPS);
        const volume = (f: number) => {
          let v = e.volume;
          if (fi > 0) v *= Math.min(1, (f + 1) / fi);
          if (dur !== undefined && fo > 0) v *= Math.min(1, Math.max(0, (dur - f) / fo));
          return v;
        };
        return (
          <Sequence key={e.id} from={e.startFrame} durationInFrames={dur} layout="none" name={`sfx ${e.id} ${e.layer ?? ''} ${e.file}`}>
            <Audio src={staticFile(`${dir}/${e.file}`)} volume={volume} trimBefore={Math.round((e.trimStartSeconds ?? 0) * FPS)} />
          </Sequence>
        );
      })}
    </>
  );
};

/** The voiceover, from public/<src> (for example 'e001/vo.mp3'). Omit it (or pass null) for a silent video. */
export const Voiceover: React.FC<{src?: string | null; volume?: number}> = ({src, volume = 1}) => (src ? <Audio src={staticFile(src)} volume={volume} /> : null);
