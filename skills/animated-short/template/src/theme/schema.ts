/**
 * THE THEME: one JSON file (theme/theme.json) that drives the whole look of every video.
 *
 * This file has no imports on purpose: the node scripts (previews, commit-theme, doctor) load it too.
 * It holds the types, the defaults, a deep merge and the validator. `resolveTheme(raw, presets)` turns a
 * partial theme (or `{"extends": "<preset>", ...overrides}`) into a complete, checked Theme, and throws a
 * ThemeError listing every bad field with the allowed values.
 *
 * Every field is documented in references/theme.md.
 */

// ---------------------------------------------------------------- enums

export const HEAD_SHAPES = ['softSquare', 'round', 'tallOval', 'bean', 'flatTop'] as const;
export const EAR_STYLES = ['round', 'small', 'pointy', 'none'] as const;
export const EYE_STYLES = ['tallOval', 'dot', 'bigRound', 'halfLid'] as const;
export const BROW_STYLES = ['thick', 'thin', 'none'] as const;
export const BLUSH_STYLES = ['oval', 'circle', 'lines'] as const;
export const NOSE_STYLES = ['none', 'dot', 'button', 'line'] as const;
export const MOUTH_STYLES = ['line', 'filled', 'small'] as const;
export const TORSO_SHAPES = ['rounded', 'tapered', 'pear', 'barrel', 'box'] as const;
export const LIMB_STYLES = ['hose', 'tube', 'tapered'] as const;
export const HAND_STYLES = ['ball', 'mitten', 'small'] as const;
export const SHOE_STYLES = ['oval', 'boot', 'pointy', 'round'] as const;
export const SHADING_STYLES = ['flat', 'strip', 'twoTone'] as const;
export const GEOMETRY_STYLES = ['chunky', 'sharp', 'clay'] as const;
export const MATERIAL_STYLES = ['matte', 'satin', 'toon'] as const;
export const BACKGROUND_STYLES = ['gradient', 'flat', 'paper'] as const;
export const CAPTION_CASES = ['upper', 'sentence', 'lower'] as const;
export const CAPTION_BOXES = ['none', 'pill', 'box', 'bar'] as const;
export const HIGHLIGHT_STYLES = ['color', 'underline', 'box'] as const;
export const ENTRANCES = ['pop', 'slide', 'fade', 'none'] as const;
export const SKIN_KEYS = ['light', 'medium', 'tan', 'deep'] as const;

export type HeadShape = (typeof HEAD_SHAPES)[number];
export type EarStyle = (typeof EAR_STYLES)[number];
export type EyeStyle = (typeof EYE_STYLES)[number];
export type BrowStyle = (typeof BROW_STYLES)[number];
export type BlushStyle = (typeof BLUSH_STYLES)[number];
export type NoseStyle = (typeof NOSE_STYLES)[number];
export type MouthStyle = (typeof MOUTH_STYLES)[number];
export type TorsoShape = (typeof TORSO_SHAPES)[number];
export type LimbStyle = (typeof LIMB_STYLES)[number];
export type HandStyle = (typeof HAND_STYLES)[number];
export type ShoeStyle = (typeof SHOE_STYLES)[number];
export type ShadingStyle = (typeof SHADING_STYLES)[number];
export type GeometryStyle = (typeof GEOMETRY_STYLES)[number];
export type MaterialStyle = (typeof MATERIAL_STYLES)[number];
export type BackgroundStyle = (typeof BACKGROUND_STYLES)[number];
export type CaptionCase = (typeof CAPTION_CASES)[number];
export type CaptionBox = (typeof CAPTION_BOXES)[number];
export type HighlightStyle = (typeof HIGHLIGHT_STYLES)[number];
export type Entrance = (typeof ENTRANCES)[number];
export type SkinKey = (typeof SKIN_KEYS)[number];

/** A colour: '#rrggbb', or a palette name ('hero1', 'rival2', 'outline', ...) where the field says so. */
export type Hex = string;

// ---------------------------------------------------------------- the theme

export type Theme = {
  /** short human name, shown in STYLE.md */
  name: string;
  /** one sentence on the idea of the look */
  description: string;
  format: {width: number; height: number; fps: number};
  palette: {
    /** line colour of characters, props and caption strokes */
    outline: Hex;
    /** sky / backdrop: top and horizon colours (a flat background uses skyTop) */
    skyTop: Hex;
    skyBottom: Hex;
    /** floor, grass, pavement */
    ground: Hex;
    /** set surfaces: main wall, second wall / house front, wood, trim (frames, skirting), foliage, metal */
    wall: Hex;
    wallAlt: Hex;
    wood: Hex;
    trim: Hex;
    foliage: Hex;
    metal: Hex;
    /** two hero accents and two rival accents (each lead owns one top colour) */
    hero1: Hex;
    hero2: Hex;
    rival1: Hex;
    rival2: Hex;
    /** one muted tint every background extra wears */
    extras: Hex;
    /** caption key word, sparkles, stars, gold */
    highlight: Hex;
    /** contact shadows and character shading */
    shadow: Hex;
    /** light neutral (paper, signs, white things) */
    paper: Hex;
    /** colour of the gaps behind doors and windows */
    dark: Hex;
  };
  /** colour grade over the 3D layer: 1 = unchanged */
  grade: {saturation: number; contrast: number; brightness: number};
  /** fog: colour and density 0 (none) .. 1 (thick) */
  fog: {color: Hex; density: number};
  character: {
    head: {shape: HeadShape; /** head height / body height, 0.28..0.55 */ ratio: number; /** width multiplier 0.75..1.3 */ width: number};
    ears: {style: EarStyle};
    eyes: {style: EyeStyle; /** 0.6..1.8 */ size: number; /** 0.7..1.4 */ spacing: number; glint: boolean; /** 'outline' or a hex */ color: Hex};
    brows: {style: BrowStyle};
    blush: {on: boolean; style: BlushStyle; color: Hex; opacity: number};
    nose: {style: NoseStyle};
    mouth: {style: MouthStyle};
    torso: {shape: TorsoShape; /** 0.75..1.35 */ width: number; /** share of the body below the head, 0.38..0.65 */ length: number};
    limbs: {style: LimbStyle; /** su, 5..28 */ thickness: number; /** 'outline' | 'skin' | 'clothes' | hex */ color: Hex; /** default trouser colour when limbs are 'clothes' */ trousers: Hex; /** arm length multiplier 0.8..1.3 */ reach: number};
    hands: {style: HandStyle; /** 0.6..1.5 */ size: number; /** 'skin' or a hex (gloves for everyone) */ color: Hex};
    shoes: {style: ShoeStyle; color: Hex};
    outline: {/** su, 0 = no outline .. 12 */ width: number; /** 'outline' (palette) or a hex */ color: Hex};
    shading: {style: ShadingStyle; /** 0..1 */ strength: number};
    skin: {light: Hex; medium: Hex; tan: Hex; deep: Hex; default: SkinKey};
  };
  scene: {
    geometry: {style: GeometryStyle; /** corner rounding multiplier 0..3 */ bevel: number; /** curve segments 3..48 */ segments: number};
    material: {style: MaterialStyle; /** 0..1, used by matte and satin */ roughness: number};
    light: {
      keyColor: Hex;
      keyIntensity: number;
      /** degrees round the set: 0 = from the camera side, 90 = from screen right, -90 = from screen left */
      keyAngle: number;
      /** degrees above the ground, 10..85 */
      keyElevation: number;
      fillColor: Hex;
      fillIntensity: number;
      /** sky / ground bounce */
      ambient: number;
      ambientSky: Hex;
      ambientGround: Hex;
      exposure: number;
    };
    /** 0 = hard shadows .. 1 = very soft; opacity of contact shadows */
    shadows: {softness: number; opacity: number};
    tiltShift: boolean;
    /** 0..1 darkening at the frame edges */
    vignette: number;
    background: {style: BackgroundStyle; /** paper grain strength 0..1 */ texture: number};
  };
  captions: {
    /** any Google Fonts family name as listed by @remotion/google-fonts, e.g. "Nunito", "Bebas Neue" */
    font: string;
    weight: number;
    case: CaptionCase;
    /** px at 1080 wide; scaled with the frame */
    size: number;
    lineHeight: number;
    letterSpacing: number;
    fill: Hex;
    /** outline round the letters; width 0 = none */
    stroke: {color: Hex; width: number};
    /** background behind the words: none, pill (rounded), box (square-ish), bar (full width band) */
    box: {style: CaptionBox; color: Hex; opacity: number; padding: number; radius: number};
    highlight: {style: HighlightStyle; /** the key word's colour (style color), the underline or the box */ color: Hex; /** text colour inside a highlight box */ text: Hex};
    /** centre of the caption, fraction of the frame height */
    position: number;
    /** 1..3 words on screen at once */
    wordsPerCaption: number;
    entrance: Entrance;
    shadow: {on: boolean; color: Hex; offsetY: number; blur: number};
    /** paint every word that contains a digit as a key word */
    numbersHighlight: boolean;
  };
};

/** A partial theme: any subset of the fields, optionally extending a preset by name. */
export type ThemeInput = DeepPartial<Theme> & {extends?: string};
export type DeepPartial<T> = {[K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K]};

// ---------------------------------------------------------------- defaults

/**
 * Defaults: a clean, neutral look ("studio default"). Every field missing from a theme takes this value.
 * The built-in presets in theme/presets/ are complete themes in their own right.
 */
export const DEFAULT_THEME: Theme = {
  name: 'Studio default',
  description: 'Neutral starting look: round heads, simple faces, soft daylight on chunky sets, clean sans captions.',
  format: {width: 1080, height: 1920, fps: 30},
  palette: {
    outline: '#2b2d42',
    skyTop: '#bfe3f2',
    skyBottom: '#eef6f2',
    ground: '#cdbb9a',
    wall: '#e9e1d3',
    wallAlt: '#a9c5b8',
    wood: '#b07a4f',
    trim: '#f7f3ea',
    foliage: '#5e9e5a',
    metal: '#9aa3ad',
    hero1: '#3a86ff',
    hero2: '#2ec4b6',
    rival1: '#ff7f50',
    rival2: '#9b5de5',
    extras: '#b9b4a8',
    highlight: '#ffbe0b',
    shadow: '#2a2333',
    paper: '#fbf8f1',
    dark: '#23222b',
  },
  grade: {saturation: 1.1, contrast: 1.03, brightness: 1},
  fog: {color: '#e8efe9', density: 0.35},
  character: {
    head: {shape: 'round', ratio: 0.4, width: 1},
    ears: {style: 'small'},
    eyes: {style: 'dot', size: 1, spacing: 1, glint: true, color: 'outline'},
    brows: {style: 'thin'},
    blush: {on: false, style: 'oval', color: '#ff8a80', opacity: 0.35},
    nose: {style: 'none'},
    mouth: {style: 'line'},
    torso: {shape: 'rounded', width: 1, length: 0.52},
    limbs: {style: 'hose', thickness: 11, color: 'outline', trousers: '#4a4e69', reach: 1},
    hands: {style: 'ball', size: 1, color: 'skin'},
    shoes: {style: 'oval', color: '#3d3b4f'},
    outline: {width: 6, color: 'outline'},
    shading: {style: 'strip', strength: 0.5},
    skin: {light: '#ffe8d2', medium: '#f1c7a1', tan: '#d39b6e', deep: '#8d5a3b', default: 'medium'},
  },
  scene: {
    geometry: {style: 'chunky', bevel: 1, segments: 12},
    material: {style: 'matte', roughness: 0.82},
    light: {
      keyColor: '#fff4e0',
      keyIntensity: 2.2,
      keyAngle: -35,
      keyElevation: 50,
      fillColor: '#bcd8ff',
      fillIntensity: 0.6,
      ambient: 0.9,
      ambientSky: '#f3f6ff',
      ambientGround: '#8f7a62',
      exposure: 1,
    },
    shadows: {softness: 0.5, opacity: 0.45},
    tiltShift: true,
    vignette: 0.2,
    background: {style: 'gradient', texture: 0},
  },
  captions: {
    font: 'Poppins',
    weight: 800,
    case: 'upper',
    size: 104,
    lineHeight: 1.05,
    letterSpacing: 0,
    fill: '#ffffff',
    stroke: {color: '#2b2d42', width: 16},
    box: {style: 'none', color: '#000000', opacity: 0, padding: 0, radius: 0},
    highlight: {style: 'color', color: '#ffbe0b', text: '#2b2d42'},
    position: 0.7,
    wordsPerCaption: 3,
    entrance: 'pop',
    shadow: {on: true, color: '#00000055', offsetY: 8, blur: 12},
    numbersHighlight: true,
  },
};

// ---------------------------------------------------------------- merge

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deep merge: values in `over` replace those in `base`; objects merge key by key. */
export const deepMerge = <T>(base: T, over: unknown): T => {
  if (!isObj(over)) return (over === undefined ? base : (over as T));
  if (!isObj(base)) return over as T;
  const out: Record<string, unknown> = {...base};
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out as T;
};

// ---------------------------------------------------------------- validation

export class ThemeError extends Error {
  problems: string[];
  constructor(problems: string[], where = 'theme') {
    super(`${where} is not valid:\n  - ${problems.join('\n  - ')}`);
    this.problems = problems;
  }
}

const HEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
export const PALETTE_NAMES = Object.keys(DEFAULT_THEME.palette) as (keyof Theme['palette'])[];

type Rule =
  | {t: 'hex'}
  | {t: 'color'; extra?: readonly string[]}
  | {t: 'num'; min: number; max: number; int?: boolean}
  | {t: 'bool'}
  | {t: 'str'}
  | {t: 'enum'; values: readonly string[]};

const hex: Rule = {t: 'hex'};
const color = (...extra: string[]): Rule => ({t: 'color', extra});
const num = (min: number, max: number, int = false): Rule => ({t: 'num', min, max, int});
const bool: Rule = {t: 'bool'};
const en = (values: readonly string[]): Rule => ({t: 'enum', values});

/** The rule for every leaf field, by dotted path. */
export const RULES: Record<string, Rule> = {
  name: {t: 'str'},
  description: {t: 'str'},
  'format.width': num(320, 3840, true),
  'format.height': num(320, 3840, true),
  'format.fps': num(12, 60, true),
  ...Object.fromEntries(PALETTE_NAMES.map((k) => [`palette.${k}`, hex])),
  'grade.saturation': num(0, 2),
  'grade.contrast': num(0.5, 1.6),
  'grade.brightness': num(0.5, 1.5),
  'fog.color': hex,
  'fog.density': num(0, 1),
  'character.head.shape': en(HEAD_SHAPES),
  'character.head.ratio': num(0.28, 0.55),
  'character.head.width': num(0.75, 1.3),
  'character.ears.style': en(EAR_STYLES),
  'character.eyes.style': en(EYE_STYLES),
  'character.eyes.size': num(0.6, 1.8),
  'character.eyes.spacing': num(0.7, 1.4),
  'character.eyes.glint': bool,
  'character.eyes.color': color('outline'),
  'character.brows.style': en(BROW_STYLES),
  'character.blush.on': bool,
  'character.blush.style': en(BLUSH_STYLES),
  'character.blush.color': hex,
  'character.blush.opacity': num(0, 1),
  'character.nose.style': en(NOSE_STYLES),
  'character.mouth.style': en(MOUTH_STYLES),
  'character.torso.shape': en(TORSO_SHAPES),
  'character.torso.width': num(0.75, 1.35),
  'character.torso.length': num(0.38, 0.65),
  'character.limbs.style': en(LIMB_STYLES),
  'character.limbs.thickness': num(5, 28),
  'character.limbs.color': color('outline', 'skin', 'clothes'),
  'character.limbs.trousers': hex,
  'character.limbs.reach': num(0.8, 1.3),
  'character.hands.style': en(HAND_STYLES),
  'character.hands.size': num(0.6, 1.5),
  'character.hands.color': color('skin'),
  'character.shoes.style': en(SHOE_STYLES),
  'character.shoes.color': hex,
  'character.outline.width': num(0, 12),
  'character.outline.color': color('outline'),
  'character.shading.style': en(SHADING_STYLES),
  'character.shading.strength': num(0, 1),
  'character.skin.light': hex,
  'character.skin.medium': hex,
  'character.skin.tan': hex,
  'character.skin.deep': hex,
  'character.skin.default': en(SKIN_KEYS),
  'scene.geometry.style': en(GEOMETRY_STYLES),
  'scene.geometry.bevel': num(0, 3),
  'scene.geometry.segments': num(3, 48, true),
  'scene.material.style': en(MATERIAL_STYLES),
  'scene.material.roughness': num(0, 1),
  'scene.light.keyColor': hex,
  'scene.light.keyIntensity': num(0, 6),
  'scene.light.keyAngle': num(-180, 180),
  'scene.light.keyElevation': num(10, 85),
  'scene.light.fillColor': hex,
  'scene.light.fillIntensity': num(0, 4),
  'scene.light.ambient': num(0, 4),
  'scene.light.ambientSky': hex,
  'scene.light.ambientGround': hex,
  'scene.light.exposure': num(0.3, 2.5),
  'scene.shadows.softness': num(0, 1),
  'scene.shadows.opacity': num(0, 1),
  'scene.tiltShift': bool,
  'scene.vignette': num(0, 1),
  'scene.background.style': en(BACKGROUND_STYLES),
  'scene.background.texture': num(0, 1),
  'captions.font': {t: 'str'},
  'captions.weight': num(100, 900, true),
  'captions.case': en(CAPTION_CASES),
  'captions.size': num(40, 200),
  'captions.lineHeight': num(0.8, 1.6),
  'captions.letterSpacing': num(-10, 30),
  'captions.fill': hex,
  'captions.stroke.color': hex,
  'captions.stroke.width': num(0, 40),
  'captions.box.style': en(CAPTION_BOXES),
  'captions.box.color': hex,
  'captions.box.opacity': num(0, 1),
  'captions.box.padding': num(0, 80),
  'captions.box.radius': num(0, 200),
  'captions.highlight.style': en(HIGHLIGHT_STYLES),
  'captions.highlight.color': hex,
  'captions.highlight.text': hex,
  'captions.position': num(0.15, 0.9),
  'captions.wordsPerCaption': num(1, 3, true),
  'captions.entrance': en(ENTRANCES),
  'captions.shadow.on': bool,
  'captions.shadow.color': hex,
  'captions.shadow.offsetY': num(0, 40),
  'captions.shadow.blur': num(0, 60),
  'captions.numbersHighlight': bool,
};

const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((a, k) => (isObj(a) ? a[k] : undefined), o);

/** Every dotted path present in `o` (leaves only). */
const leaves = (o: unknown, pre = ''): string[] =>
  isObj(o) ? Object.entries(o).flatMap(([k, v]) => (isObj(v) ? leaves(v, `${pre}${k}.`) : [`${pre}${k}`])) : [];

const checkOne = (path: string, v: unknown, r: Rule): string | null => {
  const show = JSON.stringify(v);
  switch (r.t) {
    case 'hex':
      return typeof v === 'string' && HEX.test(v) ? null : `${path} = ${show}: must be a colour like "#ff8800" (or "#ff880080" with alpha)`;
    case 'color':
      if (typeof v === 'string' && (HEX.test(v) || (r.extra ?? []).includes(v))) return null;
      return `${path} = ${show}: must be a colour like "#ff8800"${r.extra?.length ? ` or one of ${r.extra.map((x) => `"${x}"`).join(', ')}` : ''}`;
    case 'num':
      if (typeof v !== 'number' || Number.isNaN(v)) return `${path} = ${show}: must be a number from ${r.min} to ${r.max}`;
      if (v < r.min || v > r.max) return `${path} = ${show}: out of range, allowed ${r.min} to ${r.max}`;
      if (r.int && !Number.isInteger(v)) return `${path} = ${show}: must be a whole number`;
      return null;
    case 'bool':
      return typeof v === 'boolean' ? null : `${path} = ${show}: must be true or false`;
    case 'str':
      return typeof v === 'string' && v.trim().length > 0 ? null : `${path} = ${show}: must be a non-empty string`;
    case 'enum':
      return typeof v === 'string' && r.values.includes(v) ? null : `${path} = ${show}: must be one of ${r.values.map((x) => `"${x}"`).join(', ')}`;
  }
};

/** Problems in a complete theme (empty list = valid). Also reports unknown fields (usually typos). */
export const validateTheme = (t: unknown, input?: unknown): string[] => {
  const out: string[] = [];
  for (const [path, rule] of Object.entries(RULES)) {
    const p = checkOne(path, get(t, path), rule);
    if (p) out.push(p);
  }
  for (const path of leaves(input ?? {})) {
    if (path === 'extends') continue;
    if (!(path in RULES)) out.push(`${path}: unknown field (check the spelling against references/theme.md)`);
  }
  if (isObj(t) && isObj(t.format)) {
    const {width, height} = t.format as {width: number; height: number};
    if (width % 2 || height % 2) out.push(`format: width and height must be even numbers (video encoders need it), got ${width} x ${height}`);
  }
  return out;
};

/**
 * Turn a theme input (partial, maybe `extends` a preset) into a complete, valid Theme. Throws ThemeError.
 * `presets` maps preset names to their (complete or partial) themes.
 */
export const resolveTheme = (input: unknown, presets: Record<string, unknown> = {}, where = 'theme'): Theme => {
  if (!isObj(input)) throw new ThemeError([`expected a JSON object, got ${JSON.stringify(input)}`], where);
  const chain: unknown[] = [];
  let cur: unknown = input;
  const seen = new Set<string>();
  while (isObj(cur)) {
    chain.unshift(cur);
    const ext = cur.extends;
    if (ext === undefined) break;
    if (typeof ext !== 'string' || !(ext in presets)) {
      throw new ThemeError([`extends = ${JSON.stringify(ext)}: no such preset. Presets: ${Object.keys(presets).join(', ') || '(none loaded)'}`], where);
    }
    if (seen.has(ext)) throw new ThemeError([`extends loops through "${ext}"`], where);
    seen.add(ext);
    cur = presets[ext];
  }
  let merged: Theme = DEFAULT_THEME;
  const allInput: Record<string, unknown> = {};
  for (const layer of chain) {
    const {extends: _drop, ...rest} = layer as Record<string, unknown>;
    void _drop;
    merged = deepMerge(merged, rest);
    Object.assign(allInput, deepMerge(allInput, rest));
  }
  const problems = validateTheme(merged, allInput);
  if (problems.length) throw new ThemeError(problems, where);
  return merged;
};

// ---------------------------------------------------------------- candidates and preview briefs

export const SET_NAMES = ['room', 'street', 'outdoor', 'stage'] as const;
export type SetName = (typeof SET_NAMES)[number];

/** A prop in a preview scene: a kit name, or an object placing it. See references/theme.md for the kit list. */
export type PreviewProp = string | {kind: string; x?: number; z?: number; /** wall pieces only: centre height above the floor */ y?: number; /** tables, desks, counters: height in world units, or "fit" for the theme's body (tableHeightFor) */ height?: number | 'fit'; rotY?: number; color?: string; label?: string; scale?: number};

/** An outfit in JSON (see Outfit in src/engine/Stick.tsx). Colours may be palette names: "hero1", "rival2", "extras"... */
export type OutfitSpec = Record<string, unknown> & {top: {style: string; color: string}};

export type PreviewBrief = {
  /** which starter set dresses the preview */
  set: SetName;
  /** 6 to 10 props from the kit */
  props: PreviewProp[];
  /** 2 or 3 characters: the first is the lead */
  cast: {name?: string; outfit: OutfitSpec; holds?: string}[];
  /** a plausible caption line from the user's first video */
  captionLine: string;
  /** the word painted as the key word */
  highlightWord?: string;
  /** a number caption for the caption sample, e.g. "212 degrees" */
  numberLine?: string;
};

export type Candidate = {theme: ThemeInput; preview: PreviewBrief};

export const DEFAULT_PREVIEW: PreviewBrief = {
  set: 'room',
  props: ['table', 'shelf', 'plant', 'lamp', 'window', 'board', 'chair', 'rug'],
  cast: [
    {name: 'Lead', outfit: {top: {style: 'shirt', color: 'hero1'}, hair: {style: 'side', color: '#3b2a20'}}},
    {name: 'Friend', outfit: {top: {style: 'tee', color: 'rival1'}, hat: {style: 'beanie', color: 'rival2'}}},
    {name: 'Extra', outfit: {top: {style: 'tee', color: 'extras'}, glasses: true}},
  ],
  captionLine: 'This is why it works',
  highlightWord: 'why',
  numberLine: 'Only 3 steps',
};

/** Check a preview brief; returns problems (empty = fine). */
export const validatePreview = (p: unknown): string[] => {
  const out: string[] = [];
  if (!isObj(p)) return ['preview: expected an object with set, props, cast, captionLine'];
  if (!SET_NAMES.includes(p.set as SetName)) out.push(`preview.set = ${JSON.stringify(p.set)}: must be one of ${SET_NAMES.map((s) => `"${s}"`).join(', ')}`);
  if (!Array.isArray(p.props)) out.push('preview.props: must be a list of prop names or {kind, x, z} objects');
  if (!Array.isArray(p.cast) || p.cast.length < 1 || p.cast.length > 3) out.push('preview.cast: must list 1 to 3 characters ({name, outfit})');
  else
    p.cast.forEach((c, i) => {
      if (!isObj(c) || !isObj(c.outfit) || !isObj((c.outfit as Record<string, unknown>).top)) out.push(`preview.cast[${i}].outfit.top is required ({style, color})`);
    });
  if (typeof p.captionLine !== 'string' || !p.captionLine.trim()) out.push('preview.captionLine: a caption line is required');
  return out;
};
