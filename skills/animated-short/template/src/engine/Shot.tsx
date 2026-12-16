import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import {useFrameSize} from './frame';
import {useTheme} from '../theme';
import {JoinOverlay, LayerFx, LensOff, TransitionSpec, effectLength, groupFx, joinLength, layerFx, sharesLens} from './transitions';

/**
 * The lens over every shot: progressive blur at the top and bottom of frame (the miniature look, when
 * theme.scene.tiltShift is on) and the theme's vignette. Draw it after the 2D layer, before captions.
 */
export const TiltShift: React.FC<{top?: number; bottom?: number; strength?: number; force?: boolean}> = ({top = 0.2, bottom = 0.16, strength = 1, force}) => {
  // a moving join hides each shot's own lens and draws one over both (ShotSequence)
  const off = React.useContext(LensOff);
  const t = useTheme();
  if (off) return null;
  const blur = t.scene.tiltShift || force;
  const band = (edge: 'top' | 'bottom', size: number, b: number, i: number) => (
    <div
      key={`${edge}${i}`}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        [edge]: 0,
        height: `${size * 100}%`,
        backdropFilter: `blur(${b * strength}px)`,
        WebkitBackdropFilter: `blur(${b * strength}px)`,
        maskImage: `linear-gradient(${edge === 'top' ? 'to bottom' : 'to top'}, black 0%, black 25%, transparent 100%)`,
        WebkitMaskImage: `linear-gradient(${edge === 'top' ? 'to bottom' : 'to top'}, black 0%, black 25%, transparent 100%)`,
      }}
    />
  );
  const v = t.scene.vignette;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {blur ? [0, 1, 2].map((i) => band('top', top * (1 - i * 0.3), 3 + i * 3, i)) : null}
      {blur ? [0, 1, 2].map((i) => band('bottom', bottom * (1 - i * 0.3), 3 + i * 3, i)) : null}
      {v > 0 ? <AbsoluteFill style={{background: `radial-gradient(ellipse 80% 70% at 50% 45%, transparent 50%, rgba(0,0,0,${(0.5 * v).toFixed(3)}) 100%)`}} /> : null}
    </AbsoluteFill>
  );
};

/** Fades its content in over the first `fadeIn` frames. */
export const DissolveIn: React.FC<{fadeIn: number; children: React.ReactNode}> = ({fadeIn, children}) => {
  const frame = useCurrentFrame();
  const o = fadeIn > 0 ? interpolate(frame, [0, fadeIn], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
  return <AbsoluteFill style={{opacity: o}}>{children}</AbsoluteFill>;
};

export type ShotEntry = {
  id: string | number;
  durationInFrames: number;
  component: React.FC<{durationInFrames: number}>;
  /**
   * How we arrive at this shot. Ignored on the first shot. Build it with `parseTransition(shot.transition)`
   * from shots.json, adding `focus` for zoom and iris. Missing = a cut.
   */
  transition?: TransitionSpec;
};

/** Total length of a shot list: each shot starts where the previous one's line ends. */
export const sequenceLength = (shots: ShotEntry[]) => shots.reduce((a, s) => a + s.durationInFrames, 0);

/** Frames the shot before `next` keeps running underneath it. */
const tailInto = (next: ShotEntry | undefined) => (next?.transition ? joinLength(next.transition) : 0);

const ShotLayer: React.FC<{fx: LayerFx | null; children: React.ReactNode}> = ({fx, children}) => {
  if (!fx) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={fx.style}>
      {fx.defs}
      <LensOff.Provider value={!!fx.lensOff}>{children}</LensOff.Provider>
    </AbsoluteFill>
  );
};

/**
 * Plays shots back to back. Each shot starts exactly at its line's start; the outgoing shot keeps running
 * underneath for the incoming shot's join length while the transition plays. Total length is unchanged.
 */
export const ShotSequence: React.FC<{shots: ShotEntry[]}> = ({shots}) => {
  const frame = useCurrentFrame();
  const fr = useFrameSize();
  const theme = useTheme();
  const starts: number[] = [];
  shots.reduce((a, s) => {
    starts.push(a);
    return a + s.durationInFrames;
  }, 0);

  // the join playing now, if any (transition into shot j)
  let active: {j: number; spec: TransitionSpec; t: number} | null = null;
  shots.forEach((s, j) => {
    if (j === 0 || !s.transition) return;
    const n = effectLength(s.transition);
    const k = frame - starts[j];
    if (n > 0 && k >= 0 && k < n) active = {j, spec: s.transition, t: (k + 1) / (n + 1)};
  });
  const act = active as {j: number; spec: TransitionSpec; t: number} | null;

  const layers = shots.map((s, i) => {
    const start = starts[i];
    const next = shots[i + 1];
    const C = s.component;
    let fx: LayerFx | null = null;
    if (act && act.j === i) fx = layerFx(act.spec, 'in', act.t, `${i}-in`, fr);
    if (act && act.j === i + 1) fx = layerFx(act.spec, 'out', act.t, `${i}-out`, fr);
    return (
      <Sequence key={s.id} from={start} durationInFrames={s.durationInFrames + tailInto(next)} name={`shot ${s.id}`} style={fx?.onTop ? {zIndex: 2} : undefined}>
        <ShotLayer fx={fx}>
          <C durationInFrames={s.durationInFrames} />
        </ShotLayer>
      </Sequence>
    );
  });

  const group = act ? groupFx(act.spec, act.t) : {};
  return (
    // isolate: the join layers' z-index stays inside the sequence, so captions drawn after it stay on top
    <AbsoluteFill style={{backgroundColor: theme.palette.dark, isolation: 'isolate'}}>
      {group.defs}
      <AbsoluteFill style={{filter: group.filter}}>{layers}</AbsoluteFill>
      {act && sharesLens(act.spec) && (
        <AbsoluteFill style={{zIndex: 3}}>
          <TiltShift />
        </AbsoluteFill>
      )}
      {act && (
        <AbsoluteFill style={{zIndex: 4}}>
          <JoinOverlay spec={act.spec} t={act.t} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
