import React, {createContext, useContext, useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';
import raw from '../../theme/theme.json';
import poster from '../../theme/presets/poster.json';
import clay from '../../theme/presets/clay.json';
import neon from '../../theme/presets/neon.json';
import papercut from '../../theme/presets/papercut.json';
import clean from '../../theme/presets/clean.json';
import retro from '../../theme/presets/retro.json';
import {FrameSizeContext} from '../engine/frame';
import {PALETTE_NAMES, Theme, resolveTheme} from './schema';

export * from './schema';

/** Built-in presets by name (theme/presets/<name>.json). A theme can `"extends": "<name>"` one of them. */
export const PRESETS: Record<string, unknown> = {poster, clay, neon, papercut, clean, retro};

/** The committed look: theme/theme.json, validated. Every video renders in it unless a composition is given another. */
export const THEME: Theme = resolveTheme(raw, PRESETS, 'theme/theme.json');

// ---------------------------------------------------------------- active theme

let active: Theme = THEME;

/**
 * The theme being rendered right now, for code outside React components (geometry caches, set builders, seat()).
 * <ThemeProvider> sets it as it renders, so inside a composition it is always that composition's theme.
 */
export const currentTheme = () => active;

const ThemeCtx = createContext<Theme>(THEME);

/** The theme of the composition being rendered. */
export const useTheme = () => useContext(ThemeCtx);

/**
 * Wrap a composition in this. It makes `theme` the active theme, sets the frame size from theme.format and
 * loads the caption font (the render waits for it).
 */
export const ThemeProvider: React.FC<{theme?: Theme; children: React.ReactNode}> = ({theme = THEME, children}) => {
  active = theme;
  // children wait for the caption font, so text drawn into textures (signs, boards) uses it from the first frame
  const {ready} = useThemeFontState(theme.captions.font, theme.captions.weight);
  return (
    <ThemeCtx.Provider value={theme}>
      <FrameSizeContext.Provider value={{w: theme.format.width, h: theme.format.height}}>{ready ? children : null}</FrameSizeContext.Provider>
    </ThemeCtx.Provider>
  );
};

// ---------------------------------------------------------------- colours

const HEXRE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/**
 * Resolve a colour that may be a palette name: 'hero1', 'rival2', 'extras', 'outline', 'highlight', ... or a hex.
 * Unknown strings are returned as they are (CSS colour names still work).
 */
export const color = (c: string | undefined, t: Theme = active, fallback = '#888888'): string => {
  if (!c) return fallback;
  if (HEXRE.test(c)) return c;
  if ((PALETTE_NAMES as string[]).includes(c)) return t.palette[c as keyof Theme['palette']];
  return c;
};

const warned = new Set<string>();
const warnOnce = (msg: string) => {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`[theme] ${msg}`);
};

/**
 * Parse a colour into [r, g, b, a] (0..255, alpha 0..1). Accepts '#rgb', '#rrggbb', '#rrggbbaa', 'rgb(r,g,b)',
 * 'rgba(r,g,b,a)' and palette names. Returns null (and warns once) for anything else.
 */
export const parseColor = (c: string, t: Theme = active): [number, number, number, number] | null => {
  const s = color(c, t).trim();
  let m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) return [...m[1].split('').map((x) => parseInt(x + x, 16)), 1] as [number, number, number, number];
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1];
  }
  m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  warnOnce(`cannot read colour ${JSON.stringify(c)}: use a hex like "#ff8800", rgb()/rgba() or a palette name`);
  return null;
};

const toHex = (r: number, g: number, b: number, a = 1) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}${a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0') : ''}`;

/**
 * Lighten (amt > 0) or darken (amt < 0) a colour: hex, rgb(), rgba() or a palette name. Returns hex (alpha kept),
 * so shade(shade(x, a), b) works. An unreadable colour warns and comes back unchanged.
 */
export const shade = (c: string, amt: number) => {
  const p = parseColor(c);
  if (!p) return c;
  const [r, g, b] = p.slice(0, 3).map((v) => (amt < 0 ? v * (1 + amt) : v + (255 - v) * amt));
  return toHex(r, g, b, p[3]);
};

/** Mix two colours (t = 0 gives a): hex, rgb(), rgba() or palette names. Returns hex. */
export const mix = (a: string, b: string, t: number) => {
  const pa = parseColor(a);
  const pb = parseColor(b);
  if (!pa || !pb) return pa ? a : b;
  return toHex(...([0, 1, 2].map((i) => pa[i] + (pb[i] - pa[i]) * t) as [number, number, number]), pa[3] + (pb[3] - pa[3]) * t);
};

/** Distance between two colours, 0..441 (plain RGB; 60 or less reads as "the same" at a glance). */
export const colorDistance = (a: string, b: string, t: Theme = active) => {
  const pa = parseColor(a, t);
  const pb = parseColor(b, t);
  if (!pa || !pb) return 999;
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
};

/**
 * A scene colour kept apart from the characters' outline: if `c` is within `min` (RGB distance) of the outline
 * colour, it is darkened (light outlines) or lightened (dark outlines) until it is not. Floors, tables and
 * counters use it, so white cut-out characters never melt into a white floor.
 */
export const clearOf = (c: string, t: Theme = active, min = 70) => {
  const line = color(t.character.outline.color, t);
  if (t.character.outline.width <= 0) return c;
  const pl = parseColor(line, t);
  if (!pl) return c;
  const light = (pl[0] + pl[1] + pl[2]) / 3 > 128;
  let out = c;
  for (let i = 0; i < 12 && colorDistance(out, line, t) < min; i++) out = shade(out, light ? -0.08 : 0.08);
  return out;
};

/** The line colour of characters and props. */
export const ink = (t: Theme = active) => color(t.character.outline.color, t);

// ---------------------------------------------------------------- fonts

const loaded = new Map<string, Promise<string>>();

const cssUrl = (family: string, w: number) => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${w}&display=block`;

/** Weights to try, nearest first. */
const weightOrder = (w: number) => [w, ...[100, 200, 300, 400, 500, 600, 700, 800, 900].filter((x) => x !== w).sort((a, b) => Math.abs(a - w) - Math.abs(b - w) || b - a)];

/**
 * Load a Google Fonts family by name (the nearest available weight, latin and latin-ext subsets) straight from
 * the Google Fonts CSS API, and register it with the page. Resolves to the CSS font-family to use. Needs a
 * network connection while rendering; offline, or for an unknown name, it falls back to a system sans and warns.
 */
export const loadThemeFont = (family: string, weight: number): Promise<string> => {
  const key = `${family}:${weight}`;
  const hit = loaded.get(key);
  if (hit) return hit;
  const p = (async () => {
    for (const w of weightOrder(weight)) {
      let css: string;
      try {
        const res = await fetch(cssUrl(family, w));
        if (!res.ok) continue;
        css = await res.text();
      } catch (e) {
        console.warn(`[theme] could not reach Google Fonts for "${family}" (offline?); using a system font`, e);
        return 'Arial, Helvetica, sans-serif';
      }
      const blocks = [...css.matchAll(/\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g)];
      const faces = (blocks.length ? blocks.filter((m) => m[1] === 'latin' || m[1] === 'latin-ext').map((m) => m[2]) : [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => m[1]));
      const alias = `${family} ${w}`;
      await Promise.all(
        faces.map(async (body) => {
          const src = body.match(/url\(([^)]+)\)/)?.[1];
          if (!src) return;
          const range = body.match(/unicode-range:\s*([^;]+);/)?.[1];
          const face = new FontFace(alias, `url(${src})`, {weight: String(w), style: 'normal', ...(range ? {unicodeRange: range} : {})});
          await face.load();
          document.fonts.add(face);
        }),
      );
      if (w !== weight) console.warn(`[theme] "${family}" has no weight ${weight}; using ${w}`);
      return `"${alias}", Arial, sans-serif`;
    }
    console.warn(`[theme] caption font "${family}" is not a Google Fonts family; using a system font`);
    return 'Arial, Helvetica, sans-serif';
  })();
  loaded.set(key, p);
  return p;
};

const familyCache = new Map<string, string>();

/** Starts loading the font and holds the render until it is ready. Returns the CSS font-family and whether it has loaded. */
export const useThemeFontState = (family: string, weight: number): {css: string; ready: boolean} => {
  const key = `${family}:${weight}`;
  const [handle] = useState(() => (familyCache.has(key) ? null : delayRender(`caption font ${family}`)));
  const [state, setState] = useState(() => ({css: familyCache.get(key) ?? `"${family}", Arial, sans-serif`, ready: familyCache.has(key)}));
  useEffect(() => {
    let live = true;
    loadThemeFont(family, weight)
      .then((f) => {
        familyCache.set(key, f);
        if (live) setState({css: f, ready: true});
      })
      .catch((e) => {
        console.warn(`[theme] could not load font ${family}:`, e);
        familyCache.set(key, 'Arial, Helvetica, sans-serif');
        if (live) setState({css: 'Arial, Helvetica, sans-serif', ready: true});
      })
      .finally(() => {
        if (handle !== null) continueRender(handle);
      });
    return () => {
      live = false;
    };
  }, [key]);
  return state;
};

/** The CSS font-family for a Google font, loading it (the render waits). */
export const useThemeFont = (family: string, weight: number): string => useThemeFontState(family, weight).css;

/** CSS font-family for the theme's caption font (also used for numbers on shirts and signs). */
export const themeFontFamily = (t: Theme = active) => familyCache.get(`${t.captions.font}:${t.captions.weight}`) ?? `"${t.captions.font}", Arial, sans-serif`;
