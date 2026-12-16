import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Caption, Captions, CaptionsOff, Focus, ShotEntry, ShotSequence, SfxFile, SfxLayer, TransitionSpec, Voiceover, parseTransition, sequenceLength} from '../../engine';
import sfx from '../../../episodes/000-example/sfx.json';
import {EPISODE, SHOTS} from './data';
import {shotCaps} from './kit';
import {Shot01} from './Shot01';
import {Shot02} from './Shot02';
import {Shot03} from './Shot03';
import {Shot04} from './Shot04';
import {Shot05} from './Shot05';

type ShotFC = React.FC<{durationInFrames: number}>;

/** Every shot by id. */
const ANIMATED: Record<number, ShotFC> = {1: Shot01, 2: Shot02, 3: Shot03, 4: Shot04, 5: Shot05};

/** Focus points for zoom, iris and push joins (fractions of the frame), by the id of the shot arriving. */
const FOCUS: Record<number, Focus> = {2: {x: 0.45, y: 0.5}};

const joinFor = (id: number, phrase: string): TransitionSpec | undefined => {
  if (id === SHOTS[0].id) return undefined;
  const spec = parseTransition(phrase);
  return FOCUS[id] ? {...spec, focus: FOCUS[id]} : spec;
};

/** Durations and joins come from data.ts (generated from shots.json): nothing here is hard-coded. */
export const E000_SHOTS: ShotEntry[] = SHOTS.map((s) => ({id: s.id, durationInFrames: s.durationInFrames, component: ANIMATED[s.id], transition: joinFor(s.id, s.transition)}));
export const E000_LENGTH = sequenceLength(E000_SHOTS);

/** One caption track for the whole episode, drawn above the joins. */
const TRACK: Caption[] = SHOTS.flatMap((s) =>
  shotCaps(s.id).map((c) => ({...c, startFrame: c.startFrame + s.startFrame, endFrame: Math.min(c.endFrame, s.durationInFrames) + s.startFrame})),
);

/**
 * The voiceover: EPISODE.vo is "e000/vo.mp3" when public/e000/vo.mp3 existed the last time
 * scripts/gen-shot-data.py ran, else null (the example is silent). No code edit is needed when the voice arrives.
 */
const VO: string | null = EPISODE.vo;

export const Episode000: React.FC = () => (
  <AbsoluteFill>
    <CaptionsOff.Provider value={true}>
      <ShotSequence shots={E000_SHOTS} />
    </CaptionsOff.Provider>
    <Captions items={TRACK} force />
    <Voiceover src={VO} />
    <SfxLayer sfx={sfx as SfxFile} />
  </AbsoluteFill>
);
