import React from 'react';
import {CalculateMetadataFunction, Composition} from 'remotion';
import {BoardLabel, PreviewCaptions, PreviewCharacter, PreviewFrame, PreviewProps, PreviewScene, resolveCandidate} from './preview/Previews';
import {E000_LENGTH, Episode000} from './episodes/000/Episode';
import {CastSheet, CastSheetProps} from './preview/CastSheet';
import {PropsSheet, SetStill, SetStillProps} from './preview/Sheets';
import {THEME, ThemeProvider} from './theme';

/**
 * Every composition. Episodes render in the committed theme (theme/theme.json): its format sets the size and
 * frame rate. The Preview-* compositions take {candidate} as input props (scripts/render-previews.mjs passes
 * each theme/candidates/<id>.json) and size themselves from that candidate's format.
 */

const fromCandidate: CalculateMetadataFunction<PreviewProps> = ({props}) => {
  const {theme} = resolveCandidate(props.candidate);
  return {width: theme.format.width, height: theme.format.height, fps: theme.format.fps};
};

const F = THEME.format;

/** Episodes render inside the committed theme. */
const E000: React.FC = () => (
  <ThemeProvider>
    <Episode000 />
  </ThemeProvider>
);

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="E000" component={E000} durationInFrames={E000_LENGTH} fps={F.fps} width={F.width} height={F.height} />

    <Composition id="Preview-Character" component={PreviewCharacter} durationInFrames={1} fps={F.fps} width={F.width} height={F.height} defaultProps={{candidate: null} as PreviewProps} calculateMetadata={fromCandidate} />
    <Composition id="Preview-Scene" component={PreviewScene} durationInFrames={90} fps={F.fps} width={F.width} height={F.height} defaultProps={{candidate: null} as PreviewProps} calculateMetadata={fromCandidate} />
    <Composition id="Preview-Captions" component={PreviewCaptions} durationInFrames={1} fps={F.fps} width={F.width} height={F.height} defaultProps={{candidate: null} as PreviewProps} calculateMetadata={fromCandidate} />
    <Composition id="Preview-Frame" component={PreviewFrame} durationInFrames={90} fps={F.fps} width={F.width} height={F.height} defaultProps={{candidate: null} as PreviewProps} calculateMetadata={fromCandidate} />
    <Composition id="SetStill" component={SetStill} durationInFrames={1} fps={F.fps} width={F.width} height={F.height} defaultProps={{set: 'room', props: []} as SetStillProps} />
    <Composition id="PropsSheet" component={PropsSheet} durationInFrames={1} fps={F.fps} width={F.width} height={F.height} />
    <Composition id="CastSheet" component={CastSheet} durationInFrames={1} fps={F.fps} width={F.width} height={F.height} defaultProps={{title: 'Cast', cast: []} as CastSheetProps} />
    <Composition id="Board-Label" component={BoardLabel} durationInFrames={1} fps={30} width={1080} height={140} defaultProps={{text: 'A', sub: ''}} />
  </>
);
