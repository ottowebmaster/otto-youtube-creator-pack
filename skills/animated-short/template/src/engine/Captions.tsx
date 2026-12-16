import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {pop} from './motion';
import {useFrameSize} from './frame';
import {Theme, currentTheme, useTheme, useThemeFont} from '../theme';

/**
 * Captions, styled entirely by theme.captions: font, weight, case, size, fill, stroke, box, key-word highlight,
 * vertical position, words per caption, entrance and shadow. Episodes only supply the words and timings.
 */

export type Caption = {
  text: string;
  startFrame: number;
  endFrame: number;
  /** words (case-insensitive, punctuation ignored) to paint as key words */
  highlight?: string[];
};

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

/** The caption's vertical centre in frame pixels (theme.captions.position x frame height). */
export const captionY = (t: Theme = currentTheme()) => t.captions.position * t.format.height;

/**
 * Split a line into chunks of at most theme.captions.wordsPerCaption words, spread evenly across [start, start + duration).
 * Words with digits are key words when theme.captions.numbersHighlight is on.
 */
export const chunkLine = (line: string, duration: number, highlight: string[] = [], start = 0): Caption[] => {
  const cap = currentTheme().captions;
  const words = line.replace(/["“”]/g, '').split(/\s+/).filter(Boolean);
  const n = Math.max(1, Math.ceil(words.length / cap.wordsPerCaption));
  const chunks: string[][] = [];
  let i = 0;
  for (let c = 0; c < n; c++) {
    const size = Math.ceil((words.length - i) / (n - c));
    chunks.push(words.slice(i, i + size));
    i += size;
  }
  const total = words.length;
  let acc = 0;
  return chunks.map((ws) => {
    const s = start + Math.round((acc / total) * duration);
    acc += ws.length;
    const e = start + Math.round((acc / total) * duration);
    return {text: ws.join(' '), startFrame: s, endFrame: e, highlight: [...highlight, ...(cap.numbersHighlight ? ws.filter((w) => /\d/.test(w)) : [])]};
  });
};

/** Set to true by an episode that draws one caption track on top, so per-shot captions do not double up. */
export const CaptionsOff = React.createContext(false);

const applyCase = (s: string, c: Theme['captions']['case']) => (c === 'upper' ? s.toUpperCase() : c === 'lower' ? s.toLowerCase() : s);

/**
 * One caption on screen, `age` frames after it appeared. `y` overrides the vertical centre (px).
 * Used by <Captions> and by the caption previews.
 */
export const CaptionView: React.FC<{text: string; highlight?: string[]; age: number; y?: number}> = ({text, highlight = [], age, y}) => {
  const t = useTheme();
  const fr = useFrameSize();
  const c = t.captions;
  const family = useThemeFont(c.font, c.weight);
  const scale = Math.min(fr.w / 1080, fr.h / 1920) * (fr.w > fr.h ? 1.35 : 1);
  const size = c.size * scale;
  const hl = new Set(highlight.map(norm));
  const words = text.split(' ').filter(Boolean);

  // entrance
  let transform = 'translate(-50%, -50%)';
  let opacity = 1;
  if (c.entrance === 'pop') {
    const p = pop(age, 0, t.format.fps, 8, 260);
    transform += ` scale(${0.72 + 0.28 * p}) rotate(${(1 - p) * -3}deg)`;
  } else if (c.entrance === 'slide') {
    const p = interpolate(age, [0, 6], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    const e = 1 - Math.pow(1 - p, 3);
    transform += ` translateY(${(1 - e) * size * 0.5}px)`;
    opacity = Math.min(1, p * 1.6);
  } else if (c.entrance === 'fade') {
    opacity = interpolate(age, [0, 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  }

  const stroke = c.stroke.width > 0 ? {WebkitTextStroke: `${c.stroke.width * scale}px ${c.stroke.color}`, paintOrder: 'stroke fill' as const} : {};
  const shadow = c.shadow.on ? `drop-shadow(0 ${c.shadow.offsetY * scale}px ${c.shadow.blur * scale}px ${c.shadow.color})` : undefined;
  const boxed = c.box.style === 'pill' || c.box.style === 'box';
  const bg = c.box.style === 'none' ? undefined : hexA(c.box.color, c.box.opacity);
  const pad = c.box.padding * scale;

  const word = (w: string, i: number) => {
    const key = hl.has(norm(w));
    const shown = applyCase(w, c.case);
    const sep = i < words.length - 1 ? ' ' : '';
    if (!key) return <span key={i}>{shown + sep}</span>;
    if (c.highlight.style === 'box')
      return (
        <React.Fragment key={i}>
          {/* inline-block: its box takes part in the line height, so it can never paint over the line above */}
          <span style={{display: 'inline-block', lineHeight: HL_BOX_LINE, background: c.highlight.color, color: c.highlight.text, WebkitTextStroke: '0px transparent', padding: `${HL_BOX_PAD}em ${0.14}em`, borderRadius: 0.14 * size}}>{shown}</span>
          {sep}
        </React.Fragment>
      );
    if (c.highlight.style === 'underline')
      return (
        <React.Fragment key={i}>
          <span style={{textDecorationLine: 'underline', textDecorationColor: c.highlight.color, textDecorationThickness: `${0.13 * size}px`, textUnderlineOffset: `${0.1 * size}px`, textDecorationSkipInk: 'none'}}>{shown}</span>
          {sep}
        </React.Fragment>
      );
    return (
      <span key={i} style={{color: c.highlight.color}}>
        {shown + sep}
      </span>
    );
  };

  const inner = (
    <div
      style={{
        display: boxed ? 'inline-block' : 'block',
        background: boxed ? bg : undefined,
        padding: boxed ? `${pad * 0.55}px ${pad}px` : undefined,
        borderRadius: boxed ? c.box.radius * scale : undefined,
        fontFamily: family,
        fontWeight: c.weight,
        fontSize: size,
        // a highlight box is HL_BOX_LINE + 2 x HL_BOX_PAD em tall: keep a gap of 0.08 em to the next line
        lineHeight: c.highlight.style === 'box' ? Math.max(c.lineHeight, HL_BOX_LINE + 2 * HL_BOX_PAD + 0.08) : c.lineHeight,
        letterSpacing: c.letterSpacing * scale,
        color: c.fill,
        textAlign: 'center',
        ...stroke,
      }}
    >
      {words.map(word)}
    </div>
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: y ?? c.position * fr.h,
        width: c.box.style === 'bar' ? fr.w : fr.w - 80 * scale,
        transform,
        opacity,
        textAlign: 'center',
        filter: shadow,
        background: c.box.style === 'bar' ? bg : undefined,
        padding: c.box.style === 'bar' ? `${pad * 0.6}px ${pad}px` : undefined,
      }}
    >
      {inner}
    </div>
  );
};

/**
 * The caption block's top and bottom in frame pixels for `text` (estimated, on the safe side: wide letters,
 * wrapping like the real caption, box or bar padding, highlight-box line height). Use it to keep things that must
 * stay visible (feet, a key prop) above the captions: computed from theme.captions, never hard-coded.
 */
export const captionBlock = (text: string, t: Theme = currentTheme()): {top: number; bottom: number; height: number} => {
  const c = t.captions;
  const fw = t.format.width;
  const fh = t.format.height;
  const scale = Math.min(fw / 1080, fh / 1920) * (fw > fh ? 1.35 : 1);
  const size = c.size * scale;
  const pad = c.box.padding * scale;
  const avail = (c.box.style === 'bar' ? fw - 2 * pad : fw - 80 * scale - (c.box.style === 'pill' || c.box.style === 'box' ? 2 * pad : 0));
  // a generous 0.62 em per character (condensed fonts are narrower) plus letter spacing
  const shown = c.case === 'upper' ? text.toUpperCase() : text;
  const lineW = shown.length * (size * 0.62 + c.letterSpacing * scale);
  const lines = Math.max(1, Math.ceil(lineW / Math.max(1, avail)));
  const lh = c.highlight.style === 'box' ? Math.max(c.lineHeight, HL_BOX_LINE + 2 * HL_BOX_PAD + 0.08) : c.lineHeight;
  const padY = c.box.style === 'bar' ? 2 * pad * 0.6 : c.box.style === 'pill' || c.box.style === 'box' ? 2 * pad * 0.55 : 0;
  // pop entrances overshoot a little; underlines and strokes hang below the line
  const extra = size * 0.12 + c.stroke.width * scale * 2;
  const height = lines * lh * size + padY + extra;
  const mid = c.position * fh;
  return {top: mid - height / 2, bottom: mid + height / 2, height};
};

/** Height of a highlight box (line-height of the word inside it) and its vertical padding, in em. */
const HL_BOX_LINE = 1.02;
const HL_BOX_PAD = 0.05;

const hexA = (hex: string, a: number) => {
  const h = hex.slice(1, 7);
  const n = parseInt(h, 16);
  const base = hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${(a * base).toFixed(3)})`;
};

/** Draws whichever caption is live at the current frame. */
export const Captions: React.FC<{items: Caption[]; force?: boolean}> = ({items, force}) => {
  const frame = useCurrentFrame();
  const off = React.useContext(CaptionsOff);
  if (off && !force) return null;
  const cur = items.find((c) => frame >= c.startFrame && frame < c.endFrame);
  if (!cur) return null;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <CaptionView text={cur.text} highlight={cur.highlight} age={frame - cur.startFrame} />
    </AbsoluteFill>
  );
};
