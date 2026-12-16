import {Caption} from './Captions';
import {PreviewProp, currentTheme} from '../theme';
import type {Outfit} from './Stick';

/** One shot of an episode, as generated from its shots.json (words: [text, start s, end s], relative to the shot). */
export type ShotData = {
  id: number;
  set: string;
  line: string;
  camera: string;
  action: string;
  transition: string;
  startFrame: number;
  durationInFrames: number;
  words: [string, number, number][];
};

/** One cast member in shots.json `cast` (keyed by the id the shots use: "LEAD", "FRIEND"). */
export type CastEntry = {
  /** display name on the cast sheet */
  name?: string;
  outfit: Outfit;
  /** a hand prop shown on the cast sheet (references/engine.md, Hand props) */
  holds?: string;
  /** one line on who they are */
  note?: string;
};

/** One set in shots.json `sets` (keyed by the label the shots use in `set`: "ROOM", "OUTDOOR"). */
export type SetEntry = {set: 'room' | 'street' | 'outdoor' | 'stage'; props: PreviewProp[]; note?: string};

/**
 * The top level of shots.json, as generated into data.ts as EPISODE. Free-text entries (a string instead of an
 * object) are kept as they are so a draft shot list still generates; code that needs outfits should use castOf().
 */
export type EpisodeMeta = {
  episode: string;
  title: string;
  cast: Record<string, CastEntry | string>;
  sets: Record<string, SetEntry | string>;
  /** palette name -> who or what owns it ("hero1": "the lead") */
  paletteRoles: Record<string, string>;
  /** every piece of on-screen text that is allowed besides captions (signs, labels, numbers on props) */
  screenText: string[];
  /** the voiceover file relative to public/ (public/eNNN/vo.mp3) when it existed at generation time, else null */
  vo: string | null;
};

/** A cast member's outfit; throws a clear error when shots.json gives only a description. */
export const castOf = (ep: EpisodeMeta, id: string): CastEntry => {
  const c = ep.cast[id];
  if (!c || typeof c === 'string' || !c.outfit) throw new Error(`shots.json cast.${id} needs {"outfit": {...}} (references/engine.md, shots.json)`);
  return c;
};

/** A set's starter set and props; throws a clear error when shots.json gives only a description. */
export const setOf = (ep: EpisodeMeta, label: string): SetEntry => {
  const s = ep.sets[label];
  if (!s || typeof s === 'string' || !s.set) throw new Error(`shots.json sets.${label} needs {"set": "room", "props": [...]} (references/engine.md, shots.json)`);
  return s;
};

/** Frames per second of the theme (word times are in seconds). */
const fps = () => currentTheme().format.fps;
const END = /[.!?,]["”]?$/;
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

/**
 * Lookups over an episode's shot list: the shot, the frame a word starts on, and caption chunks built
 * from the real word timings (at most theme.captions.wordsPerCaption words, never across a sentence end or
 * comma, each caption shows from its first word until the next starts; numbers are key words when
 * theme.captions.numbersHighlight is on).
 */
export const shotHelpers = (SHOTS: ShotData[]) => {
  const shot = (id: number) => {
    const s = SHOTS.find((x) => x.id === id);
    if (!s) throw new Error(`No shot ${id}`);
    return s;
  };
  /** Frame (within the shot) at which the n-th word (0-based) or the first word matching `w` starts. */
  const wordFrame = (id: number, w: number | string) => {
    const ws = shot(id).words;
    const hit = typeof w === 'number' ? ws[w] : ws.find((x) => norm(x[0]).startsWith(norm(w)));
    return Math.round((hit ? hit[1] : 0) * fps());
  };
  const caps = (id: number, highlight: string[] = []): Caption[] => {
    const sh = shot(id);
    const groups: [string, number, number][][] = [];
    let cur: [string, number, number][] = [];
    const n = sh.words.length;
    const cap = currentTheme().captions;
    const per = cap.wordsPerCaption;
    const size = n <= per ? n : Math.ceil(n / Math.ceil(n / per));
    sh.words.forEach((w) => {
      cur.push(w);
      if (cur.length >= size || END.test(w[0])) {
        groups.push(cur);
        cur = [];
      }
    });
    if (cur.length) groups.push(cur);
    // merge a dangling one-word tail into the previous group when it fits
    for (let i = groups.length - 1; i > 0; i--) {
      if (per > 1 && groups[i].length === 1 && groups[i - 1].length < per && !END.test(groups[i - 1][groups[i - 1].length - 1][0])) {
        groups[i - 1].push(...groups[i]);
        groups.splice(i, 1);
      }
    }
    return groups.map((g, i) => ({
      text: g.map((w) => w[0].replace(/["“”]/g, '')).join(' '),
      startFrame: i === 0 ? 0 : Math.round(g[0][1] * fps()),
      endFrame: i === groups.length - 1 ? sh.durationInFrames + 6 : Math.round(groups[i + 1][0][1] * fps()),
      highlight: [...highlight, ...(cap.numbersHighlight ? g.map((w) => w[0]).filter((w) => /\d/.test(w)) : [])],
    }));
  };
  return {shot, wordFrame, caps};
};
