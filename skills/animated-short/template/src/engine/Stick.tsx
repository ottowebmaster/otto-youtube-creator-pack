import React, {useMemo} from 'react';
import * as THREE from 'three';
import {PerspectiveCamera} from 'three';
import {V3} from './camera';
import {HAMMER_STRIKE, PROP, PropType} from './props2d';
import {Placement, Pt, placePeg} from './placement';
import {ContactShadow} from './Stage3D';
import {HoleMask, useBodyOcclusion, useHandOcclusion} from './depth';
import {REF, Rig, STICK_H, rigFor} from './rig';
import {Theme, color, currentTheme, shade, themeFontFamily, useTheme} from '../theme';

export {STICK_H} from './rig';

/**
 * The character: a "stick". One parametric body for every character in every video; identity comes from the
 * Outfit (hat, top, hair, facial hair, glasses, skin), the look from theme.character (head shape and size,
 * eyes, brows, blush, nose, mouth, torso, limbs, hands, shoes, outline, shading).
 *
 * Units: "su". Origin at the feet, y down. The bare head tops out at y = -STICK_H (-300) for every theme.
 * Hats, hair and tops are drawn in reference coordinates (rig.ts) and fitted to the real head and body.
 */

// ---------------------------------------------------------------- outfit

/** Skin: one of the theme's four tones, or any hex colour. ('cream'/'peach'/'brown' are accepted as light/medium/deep.) */
export type Skin = 'light' | 'medium' | 'tan' | 'deep' | 'cream' | 'peach' | 'brown' | (string & {});

/**
 * Tops. Two-layer tops take `color` for the layer underneath and `accent` for the garment on top:
 * overalls and waistcoat (color = shirt, accent = overalls / waistcoat), coat (accent = what shows in the open front).
 * singlet: athletics vest, bare shoulders, `number` on a white bib. tracksuit: zip and side stripes (accent).
 * check: checked jacket (accent = check lines). tunic: high round collar fastened at the side. shirt: collar and pocket.
 * labcoat: long white coat open over a shirt (accent). jersey: sports shirt with `number`, collar and sleeve trim (accent).
 * pinstripe: baseball shirt. whites: cricket-style shirt with an open collar. dresscoat: formal coat with buttons and medals.
 */
export type TopStyle =
  | 'tee' | 'stripes' | 'suit' | 'vest' | 'overalls' | 'apron' | 'dress' | 'robe' | 'uniform' | 'smock' | 'dresscoat'
  | 'singlet' | 'tracksuit' | 'waistcoat' | 'coat' | 'shirt' | 'tunic' | 'check' | 'labcoat' | 'jersey' | 'pinstripe' | 'whites';
/** band: on shako = plume, on shakosmall = pompom, on pith = band, on conical = weave lines */
export type HatStyle =
  | 'flatcap' | 'tophat' | 'bowler' | 'visor' | 'hardhat' | 'crown' | 'beanie' | 'cowboy' | 'chef' | 'officer' | 'beret' | 'bicorne' | 'sailorcap'
  | 'ballcap' | 'shako' | 'shakosmall' | 'pith' | 'conical' | 'stovepipe' | 'helmet' | 'crickethelmet' | 'catcher' | 'sunhat' | 'boater' | 'headband' | 'sidecap';
export type HairStyle = 'tuft' | 'side' | 'bun' | 'long' | 'curly' | 'slick' | 'parted';
/** whistle and medal hang on a cord of `color` */
export type NeckStyle = 'tie' | 'bowtie' | 'scarf' | 'whistle' | 'medal' | 'lanyard' | 'binoculars' | 'napkin';

/** Every colour in an Outfit may be a hex or a palette name ('hero1', 'rival2', 'extras', 'paper', ...). */
export type Outfit = {
  skin?: Skin;
  /** spots: paint smudges on the top (smock, apron, overalls); number: bib / shirt number (singlet, jersey, pinstripe) */
  top: {style: TopStyle; color: string; accent?: string; spots?: string[]; number?: string};
  hat?: {style: HatStyle; color: string; band?: string};
  hair?: {style: HairStyle; color: string};
  moustache?: string;
  moustacheStyle?: 'bushy' | 'thin' | 'waxed';
  beard?: string;
  /** big side whiskers */
  whiskers?: string;
  glasses?: boolean;
  /** monocle on the screen-right eye */
  monocle?: boolean;
  /** pencil tucked behind the screen-right ear */
  earPencil?: boolean;
  /** soot / dirt smudges on face and top */
  soot?: boolean;
  neck?: {style: NeckStyle; color: string};
  /** pinned medal on the chest: ribbon colour, tilt in degrees */
  medal?: {ribbon: string; tilt?: number};
  /** diagonal sash from the screen-right shoulder to the screen-left hip */
  sash?: string;
  /** band round the screen-left upper arm */
  armband?: string;
  cuffs?: string;
  /** glove colour (hands) */
  gloves?: string;
  /** shorts over the upper legs */
  shorts?: string;
  /** trouser colour (legs, when the theme's limbs are 'clothes') */
  legs?: string;
  /** pads over the lower legs */
  pads?: string;
  shoes?: string;
};

// ---------------------------------------------------------------- pose

export type StickExpr = 'neutral' | 'happy' | 'smug' | 'shocked' | 'laughing' | 'deadpan' | 'sad' | 'angry' | 'worried' | 'calm';

export type StickHand = {
  /** su, origin at the feet, y down */
  x: number;
  y: number;
  /** degrees; a held prop points along +x before rotation */
  angle?: number;
  flip?: boolean;
  holds?: PropType;
  /** a custom held drawing (SVG, in the same hand-local units and transform as a PROP); used when `holds` is not set */
  draw?: React.ReactNode;
  /** draw the arm behind the body */
  behind?: boolean;
  /** size of the held prop relative to the body */
  propScale?: number;
  /** -1 flips the elbow inward (default 1: elbow points away from the body) */
  bend?: number;
  /** this hand (and its arm) goes behind / into the solids listed in its Actor's `handsBehind` */
  into?: boolean;
};

export type StickPose = {
  /** lift off the ground in su (hops) */
  lift?: number;
  scale?: number;
  /** degrees around the feet, positive leans right */
  lean?: number;
  /** 1 rest, >1 stretched, <1 squashed */
  stretch?: number;
  /** -1 (screen left) .. 0 (camera) .. 1 (screen right) */
  facing?: number;
  /** head tilt in degrees around the neck */
  headTilt?: number;
  /** head offset in su (nods, recoils) */
  headX?: number;
  headY?: number;
  expr?: StickExpr;
  /** 0 open .. 1 closed */
  blink?: number;
  browL?: number;
  browR?: number;
  eyeScale?: number;
  gaze?: Pt;
  /** [screen-left hand, screen-right hand]; null rests at the side */
  hands?: [StickHand | null, StickHand | null];
  /** feet x offsets from rest and lifts, for steps: [left, right] */
  feet?: [{dx?: number; up?: number}, {dx?: number; up?: number}];
  /** mouth open amount 0..1 for talking */
  talk?: number;
};

/** Stand a stick on a 3D ground point; `height` = world height of the figure (the bare head top). */
export const placeStick = (cam: PerspectiveCamera, anchor: V3, height = 1): Placement => placePeg(cam, anchor, height, STICK_H);

/** Default prop size on a stick. */
export const PROP_SCALE = 1.25;

const rot = (p: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return {x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a)};
};

/** Where the hand must be so the hammer face lands on `target` (su) at `angle`. */
export const stickHandForStrike = (target: Pt, angle: number, flip = false, propScale = PROP_SCALE): Pt => {
  const s = rot({x: (flip ? -HAMMER_STRIKE.x : HAMMER_STRIKE.x) * propScale, y: HAMMER_STRIKE.y * propScale}, angle);
  return {x: target.x - s.x, y: target.y - s.y};
};

/** The rig (all body lengths) of the active theme: shoulder and hip positions, head size... for aiming hands. */
export const stickRig = (): Rig => rigFor(currentTheme());

// ---------------------------------------------------------------- reference geometry (drawing spaces)

const HEAD_W = REF.headW;
const HEAD_H = REF.headH;
const HEAD_TOP = REF.top;
const HEAD_BOT = REF.headBot;
const HEAD_CY = REF.headCY;
const TORSO_TOP = REF.torsoTop;
const TORSO_BOT = REF.torsoBot;
const SHOULDER_X = 34;
const SHOULDER_Y = -152;

/** Line style handed to every drawing: colour, outline width and detail-stroke scaling for one drawing space. */
type Ink = {
  ink: string;
  ow: number;
  d: (n: number) => number;
  font: string;
  gold: string;
  red: string;
  torso: Theme['character']['torso']['shape'];
  shadeTorso: React.ReactNode;
};

const resolveSkin = (t: Theme, s: Skin | undefined): string => {
  const sk = t.character.skin;
  const k = s ?? sk.default;
  const alias: Record<string, keyof typeof sk> = {cream: 'light', peach: 'medium', brown: 'deep'};
  const key = (alias[k] ?? k) as keyof typeof sk;
  if (key === 'light' || key === 'medium' || key === 'tan' || key === 'deep') return sk[key];
  return color(k, t);
};

/** Resolve palette names in an outfit to hex colours. */
export const resolveOutfit = (o: Outfit, t: Theme = currentTheme()): Outfit => {
  const c = (v: string | undefined) => (v === undefined ? undefined : color(v, t));
  return {
    ...o,
    top: {...o.top, color: color(o.top.color, t), accent: c(o.top.accent), spots: o.top.spots?.map((s) => color(s, t))},
    hat: o.hat ? {...o.hat, color: color(o.hat.color, t), band: c(o.hat.band)} : undefined,
    hair: o.hair ? {...o.hair, color: color(o.hair.color, t)} : undefined,
    moustache: c(o.moustache),
    beard: c(o.beard),
    whiskers: c(o.whiskers),
    neck: o.neck ? {...o.neck, color: color(o.neck.color, t)} : undefined,
    medal: o.medal ? {...o.medal, ribbon: color(o.medal.ribbon, t)} : undefined,
    sash: c(o.sash),
    armband: c(o.armband),
    cuffs: c(o.cuffs),
    gloves: c(o.gloves),
    shorts: c(o.shorts),
    legs: c(o.legs),
    pads: c(o.pads),
    shoes: c(o.shoes),
  };
};

// ---------------------------------------------------------------- tops (torso space)

/** Hem and flare of a top: long tops hang lower, loose ones flare out. Reference torso units. */
const topShape = (style: TopStyle) => {
  switch (style) {
    case 'dress':
      return {bottom: TORSO_BOT + 44, flare: 16};
    case 'robe':
      return {bottom: TORSO_BOT + 44, flare: 6};
    case 'smock':
      return {bottom: TORSO_BOT + 16, flare: 12};
    case 'dresscoat':
      return {bottom: TORSO_BOT + 22, flare: 5};
    case 'coat':
      return {bottom: TORSO_BOT + 30, flare: 8};
    case 'tunic':
      return {bottom: TORSO_BOT + 14, flare: 6};
    case 'check':
      return {bottom: TORSO_BOT + 6, flare: 2};
    case 'labcoat':
      return {bottom: TORSO_BOT + 40, flare: 9};
    default:
      return {bottom: TORSO_BOT, flare: 0};
  }
};

/** Torso outline in reference units for a torso shape (theme.character.torso.shape). */
const torsoPath = (bottom: number, flare: number, shape: Theme['character']['torso']['shape']) => {
  const T = TORSO_TOP;
  const B = bottom;
  // [top half width, bottom half width, top corner, bottom corner, side bulge]
  const S: Record<typeof shape, [number, number, number, number, number]> = {
    rounded: [42, 44, 24, 10, 0],
    tapered: [48, 32, 18, 8, -3],
    pear: [32, 50, 20, 12, 3],
    barrel: [38, 40, 34, 26, 12],
    box: [44, 44, 6, 4, 0],
  };
  const [tw, bw0, rt, rb, bu] = S[shape];
  const bw = bw0 + flare;
  const h = B - T;
  return (
    `M ${-tw + rt} ${T} L ${tw - rt} ${T} Q ${tw} ${T}, ${tw} ${T + rt} ` +
    `C ${tw + bu} ${T + rt + h * 0.3}, ${bw + bu} ${B - rb - h * 0.3}, ${bw} ${B - rb} Q ${bw} ${B + 2}, ${bw - rb} ${B + 2} ` +
    `L ${-bw + rb} ${B + 2} Q ${-bw} ${B + 2}, ${-bw} ${B - rb} ` +
    `C ${-bw - bu} ${B - rb - h * 0.3}, ${-tw - bu} ${T + rt + h * 0.3}, ${-tw} ${T + rt} Q ${-tw} ${T}, ${-tw + rt} ${T} Z`
  );
};

/** A soft irregular paint splat, centred on (x, y). */
const splat = (x: number, y: number, r: number, seed: number) => {
  const n = 7;
  const pts = Array.from({length: n}, (_, i) => {
    const a = (i / n) * Math.PI * 2 + seed;
    const rr = r * (0.78 + 0.32 * Math.abs(Math.sin(seed * 3.1 + i * 2.3)));
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85];
  });
  // smooth closed curve through the points (midpoint quadratic)
  const mid = (i: number) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
  let d = `M ${mid(n - 1)[0].toFixed(1)} ${mid(n - 1)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) d += ` Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mid(i)[0].toFixed(1)} ${mid(i)[1].toFixed(1)}`;
  return d + ' Z';
};

/** Where paint spots land on each top (first spot first). */
const SPOT_SPOTS: Partial<Record<TopStyle, [number, number, number][]>> = {
  smock: [[-22, TORSO_TOP + 62, 9.5], [27, TORSO_TOP + 38, 7.5], [-6, TORSO_TOP + 92, 5], [30, TORSO_TOP + 92, 5]],
  apron: [[-10, TORSO_TOP + 30, 5.5], [9, TORSO_TOP + 52, 6.5], [-14, TORSO_TOP + 70, 5], [14, TORSO_TOP + 78, 4.5]],
  overalls: [[-30, TORSO_TOP + 56, 8], [26, TORSO_TOP + 70, 6.5], [-8, TORSO_TOP + 24, 5], [34, TORSO_TOP + 44, 4.5]],
};

/** Soot: smudges in a dark grey, never covering the blush. */
const SOOT = '#4a4e5e';


const Top: React.FC<{outfit: Outfit; clip: string; skin: string; k: Ink}> = ({outfit, clip, skin, k}) => {
  const style = outfit.top.style;
  const color = outfit.top.color;
  const accent = outfit.top.accent ?? shade(color, -0.3);
  const {bottom, flare} = topShape(style);
  const path = torsoPath(bottom, flare, k.torso);
  let detail: React.ReactNode = null;
  switch (style) {
    case 'stripes':
      detail = [0, 1, 2, 3].map((i) => <rect key={i} x={-70} y={TORSO_TOP + 16 + i * 22} width={140} height={10} fill={accent} />);
      break;
    case 'suit':
      detail = (
        <g>
          <path d={`M -15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L 15 ${TORSO_TOP - 2} Z`} fill="#fbfbf5" />
          <path d={`M -15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L -26 ${TORSO_TOP + 20} Z M 15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L 26 ${TORSO_TOP + 20} Z`} fill={accent} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
          <circle cx={0} cy={TORSO_TOP + 58} r={4} fill={k.ink} />
        </g>
      );
      break;
    case 'vest':
      detail = (
        <g>
          <rect x={-14} y={TORSO_TOP - 4} width={28} height={110} fill={accent} />
          <path d={`M -14 ${TORSO_TOP - 4} L -14 ${TORSO_BOT + 6} M 14 ${TORSO_TOP - 4} L 14 ${TORSO_BOT + 6}`} stroke={k.ink} strokeWidth={k.d(4)} />
          <circle cx={0} cy={TORSO_TOP + 30} r={3.5} fill={k.ink} />
          <circle cx={0} cy={TORSO_TOP + 52} r={3.5} fill={k.ink} />
        </g>
      );
      break;
    case 'overalls':
      detail = (
        <g>
          <path d={`M -60 ${TORSO_TOP + 36} L 60 ${TORSO_TOP + 36} L 60 ${TORSO_BOT + 10} L -60 ${TORSO_BOT + 10} Z`} fill={accent} />
          <path d={`M -24 ${TORSO_TOP + 36} L -24 ${TORSO_TOP + 14} L 24 ${TORSO_TOP + 14} L 24 ${TORSO_TOP + 36}`} fill={accent} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
          <path d={`M -24 ${TORSO_TOP + 14} L -30 ${TORSO_TOP - 6} M 24 ${TORSO_TOP + 14} L 30 ${TORSO_TOP - 6}`} stroke={accent} strokeWidth={k.d(11)} />
          <path d={`M -60 ${TORSO_TOP + 36} L 60 ${TORSO_TOP + 36}`} stroke={k.ink} strokeWidth={k.d(4)} />
          <circle cx={-20} cy={TORSO_TOP + 22} r={4} fill={k.gold} />
          <circle cx={20} cy={TORSO_TOP + 22} r={4} fill={k.gold} />
        </g>
      );
      break;
    case 'apron':
      detail = (
        <g>
          <path d={`M -22 ${TORSO_TOP + 10} L 22 ${TORSO_TOP + 10} L 34 ${TORSO_BOT + 8} L -34 ${TORSO_BOT + 8} Z`} fill={accent} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
          <rect x={-12} y={TORSO_TOP + 44} width={24} height={16} rx={3} fill={shade(color, 0.5)} opacity={0.5} />
        </g>
      );
      break;
    case 'dress':
      detail = <path d={`M -70 ${TORSO_TOP + 44} L 70 ${TORSO_TOP + 44}`} stroke={accent} strokeWidth={k.d(9)} />;
      break;
    case 'robe':
      detail = (
        <g>
          <path d={`M -8 ${TORSO_TOP - 4} L 12 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(4)} />
          <path d={`M -70 ${TORSO_TOP + 54} L 70 ${TORSO_TOP + 54}`} stroke={accent} strokeWidth={k.d(11)} />
        </g>
      );
      break;
    case 'uniform':
      detail = (
        <g>
          <path d={`M 0 ${TORSO_TOP - 4} L 0 ${TORSO_BOT + 6}`} stroke={k.ink} strokeWidth={k.d(3.5)} />
          {[0, 1, 2].map((i) => (
            <circle key={i} cx={-9} cy={TORSO_TOP + 22 + i * 20} r={4} fill={k.gold} />
          ))}
          <rect x={14} y={TORSO_TOP + 16} width={18} height={12} rx={2} fill={accent} />
        </g>
      );
      break;
    case 'smock':
      // loose painter's smock: a couple of soft fold lines and a patch pocket
      detail = (
        <g>
          <path d={`M -14 ${TORSO_TOP + 30} C -18 ${TORSO_TOP + 60}, -22 ${bottom - 20}, -26 ${bottom}`} fill="none" stroke={shade(color, -0.22)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M 10 ${TORSO_TOP + 40} C 12 ${TORSO_TOP + 66}, 16 ${bottom - 16}, 20 ${bottom}`} fill="none" stroke={shade(color, -0.22)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <rect x={4} y={TORSO_TOP + 56} width={26} height={22} rx={5} fill={shade(color, -0.08)} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
        </g>
      );
      break;
    case 'dresscoat': {
      // naval dress coat: front edge, two gold buttons, a row of three small medals
      const gold = outfit.top.accent ?? k.gold;
      const ribbons = ['#2f6fe0', '#fbfbf5', '#2b4a8c'];
      detail = (
        <g>
          <path d={`M 6 ${TORSO_TOP - 4} L 6 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(4)} />
          <path d={`M 6 ${TORSO_TOP + 4} L 22 ${TORSO_TOP + 22} L 6 ${TORSO_TOP + 40}`} fill="none" stroke={shade(color, -0.3)} strokeWidth={k.d(5)} strokeLinejoin="round" />
          {[0, 1].map((i) => (
            <circle key={i} cx={15} cy={TORSO_TOP + 52 + i * 24} r={5.5} fill={gold} stroke={k.ink} strokeWidth={k.d(3.5)} />
          ))}
          {[0, 1, 2].map((i) => (
            <g key={`m${i}`} stroke={k.ink} strokeWidth={k.d(3)}>
              <rect x={-31 + i * 12} y={TORSO_TOP + 36} width={10} height={13} fill={ribbons[i]} />
              <circle cx={-26 + i * 12} cy={TORSO_TOP + 56} r={6} fill={gold} />
            </g>
          ))}
        </g>
      );
      break;
    }
    case 'singlet': {
      // athletics vest: bare shoulders and a scoop neck (skin), white bib with the number
      const bib = outfit.top.number;
      detail = (
        <g>
          <g fill={skin} stroke={k.ink} strokeWidth={k.d(4)}>
            <ellipse cx={0} cy={TORSO_TOP - 2} rx={19} ry={15} />
            <ellipse cx={-47} cy={TORSO_TOP + 12} rx={17} ry={28} />
            <ellipse cx={47} cy={TORSO_TOP + 12} rx={17} ry={28} />
          </g>
          {bib ? (
            <g>
              <rect x={-25} y={TORSO_TOP + 32} width={50} height={40} rx={5} fill="#fbfbf5" stroke={k.ink} strokeWidth={k.d(4)} />
              <text x={0} y={TORSO_TOP + 63} textAnchor="middle" fontFamily={k.font} fontWeight={700} fontSize={bib.length > 2 ? 22 : 30} fill={k.ink}>
                {bib}
              </text>
            </g>
          ) : null}
        </g>
      );
      break;
    }
    case 'tracksuit': {
      // zip-up track top: collar band, centre zip, a white stripe down each side (accent)
      const stripe = outfit.top.accent ?? '#fbfbf5';
      detail = (
        <g>
          <rect x={-42} y={TORSO_TOP - 10} width={9} height={130} fill={stripe} />
          <rect x={33} y={TORSO_TOP - 10} width={9} height={130} fill={stripe} />
          <path d={`M 0 ${TORSO_TOP} L 0 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(3.5)} />
          <rect x={-24} y={TORSO_TOP - 6} width={48} height={15} rx={6} fill={shade(color, -0.15)} stroke={k.ink} strokeWidth={k.d(4)} />
          <rect x={-4} y={TORSO_TOP + 12} width={8} height={13} rx={2} fill="#c3c8ce" stroke={k.ink} strokeWidth={k.d(3)} />
        </g>
      );
      break;
    }
    case 'waistcoat': {
      // shirt (color) under a waistcoat (accent): shirt shows at the shoulders and in the V
      const wc = outfit.top.accent ?? shade(color, -0.3);
      detail = (
        <g>
          <path
            d={`M -62 ${TORSO_TOP + 30} C -40 ${TORSO_TOP + 26}, -24 ${TORSO_TOP + 10}, -16 ${TORSO_TOP + 2} L 0 ${TORSO_TOP + 46} L 16 ${TORSO_TOP + 2} C 24 ${TORSO_TOP + 10}, 40 ${TORSO_TOP + 26}, 62 ${TORSO_TOP + 30} L 62 ${bottom + 8} L -62 ${bottom + 8} Z`}
            fill={wc}
            stroke={k.ink}
            strokeWidth={k.d(4)}
            strokeLinejoin="round"
          />
          <path d={`M 0 ${TORSO_TOP + 46} L 0 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(3)} />
          <circle cx={6} cy={TORSO_TOP + 58} r={3.5} fill={k.ink} />
          <circle cx={6} cy={TORSO_TOP + 74} r={3.5} fill={k.ink} />
          <path d={`M -36 ${TORSO_TOP + 66} L -18 ${TORSO_TOP + 64}`} stroke={k.ink} strokeWidth={k.d(3.5)} strokeLinecap="round" />
        </g>
      );
      break;
    }
    case 'coat': {
      // long coat: open V showing what is underneath (accent), lapels, two rows of buttons, pocket flaps
      const under = outfit.top.accent ?? '#fbf3df';
      const btn = shade(color, 0.45);
      detail = (
        <g>
          <path d={`M -20 ${TORSO_TOP - 2} L 20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 54} Z`} fill={under} />
          <g fill={shade(color, -0.18)} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round">
            <path d={`M -20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 54} L -32 ${TORSO_TOP + 26} Z`} />
            <path d={`M 20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 54} L 32 ${TORSO_TOP + 26} Z`} />
          </g>
          <path d={`M 0 ${TORSO_TOP + 54} L 3 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(4)} />
          {[64, 86].map((dy) => (
            <g key={dy} fill={btn} stroke={k.ink} strokeWidth={k.d(3)}>
              <circle cx={-12} cy={TORSO_TOP + dy} r={4.5} />
              <circle cx={15} cy={TORSO_TOP + dy} r={4.5} />
            </g>
          ))}
          <path d={`M -46 ${bottom - 22} L -22 ${bottom - 24} M 24 ${bottom - 24} L 48 ${bottom - 22}`} stroke={k.ink} strokeWidth={k.d(3.5)} strokeLinecap="round" />
        </g>
      );
      break;
    }
    case 'shirt':
      // collared shirt: collar points, button placket, breast pocket
      detail = (
        <g>
          <path d={`M 0 ${TORSO_TOP + 10} L 0 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(3)} />
          {[34, 54, 74].map((dy) => (
            <circle key={dy} cx={0} cy={TORSO_TOP + dy} r={3.5} fill={shade(color, 0.5)} stroke={k.ink} strokeWidth={k.d(2.5)} />
          ))}
          <rect x={12} y={TORSO_TOP + 28} width={21} height={19} rx={3} fill={shade(color, -0.08)} stroke={k.ink} strokeWidth={k.d(3.5)} />
          <g fill={shade(color, 0.3)} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round">
            <path d={`M -2 ${TORSO_TOP + 2} L -28 ${TORSO_TOP - 4} L -16 ${TORSO_TOP + 20} Z`} />
            <path d={`M 2 ${TORSO_TOP + 2} L 28 ${TORSO_TOP - 4} L 16 ${TORSO_TOP + 20} Z`} />
          </g>
        </g>
      );
      break;
    case 'tunic':
      // high round collar, fastened down the side with knot buttons (accent)
      detail = (
        <g>
          <path d={`M -2 ${TORSO_TOP + 10} C 14 ${TORSO_TOP + 14}, 28 ${TORSO_TOP + 26}, 30 ${TORSO_TOP + 44} L 30 ${bottom + 6}`} fill="none" stroke={k.ink} strokeWidth={k.d(3.5)} />
          {[[8, 15], [21, 25], [30, 46], [30, 68]].map(([x, dy]) => (
            <circle key={dy} cx={x} cy={TORSO_TOP + dy} r={4} fill={accent} stroke={k.ink} strokeWidth={k.d(2.5)} />
          ))}
          <rect x={-23} y={TORSO_TOP - 6} width={46} height={16} rx={7} fill={shade(color, -0.12)} stroke={k.ink} strokeWidth={k.d(4)} />
        </g>
      );
      break;
    case 'check':
      // checked jacket: a two-way check (accent), white shirt V, dark lapels
      detail = (
        <g>
          <g stroke={accent} strokeWidth={k.d(4)} opacity={0.55}>
            {[-54, -36, -18, 0, 18, 36, 54].map((x) => (
              <path key={`v${x}`} d={`M ${x} ${TORSO_TOP - 10} L ${x} ${bottom + 10}`} />
            ))}
            {[10, 28, 46, 64, 82, 100].map((dy) => (
              <path key={`h${dy}`} d={`M -70 ${TORSO_TOP + dy} L 70 ${TORSO_TOP + dy}`} />
            ))}
          </g>
          <path d={`M -15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L 15 ${TORSO_TOP - 2} Z`} fill="#fbfbf5" />
          <path d={`M -15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L -27 ${TORSO_TOP + 22} Z M 15 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 42} L 27 ${TORSO_TOP + 22} Z`} fill={shade(color, -0.3)} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
          <circle cx={0} cy={TORSO_TOP + 58} r={4} fill={k.ink} />
        </g>
      );
      break;
    case 'labcoat': {
      // long white lab coat open over a shirt (accent): lapels, front edge, two hip pockets, a breast pocket with a pen
      const under = outfit.top.accent ?? '#8fd3ff';
      detail = (
        <g>
          <path d={`M -20 ${TORSO_TOP - 2} L 20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 50} Z`} fill={under} />
          <g fill={shade(color, -0.08)} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round">
            <path d={`M -20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 50} L -30 ${TORSO_TOP + 28} Z`} />
            <path d={`M 20 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 50} L 30 ${TORSO_TOP + 28} Z`} />
          </g>
          <path d={`M 0 ${TORSO_TOP + 50} L 2 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(4)} />
          <g fill={shade(color, -0.06)} stroke={k.ink} strokeWidth={k.d(3.5)}>
            <rect x={-50} y={bottom - 44} width={30} height={24} rx={4} />
            <rect x={20} y={bottom - 44} width={30} height={24} rx={4} />
            <rect x={-46} y={TORSO_TOP + 36} width={24} height={18} rx={3} />
          </g>
          <rect x={-38} y={TORSO_TOP + 24} width={6} height={18} rx={2} fill="#2f6fe0" stroke={k.ink} strokeWidth={k.d(2.5)} />
        </g>
      );
      break;
    }
    case 'jersey': {
      // sports shirt: V collar and sleeve trim in the accent, big number on the chest
      const trim = outfit.top.accent ?? '#fbfbf5';
      const n = outfit.top.number;
      detail = (
        <g>
          <path d={`M -22 ${TORSO_TOP - 4} L 0 ${TORSO_TOP + 24} L 22 ${TORSO_TOP - 4}`} fill="none" stroke={trim} strokeWidth={k.d(9)} strokeLinejoin="round" />
          <rect x={-74} y={TORSO_TOP + 2} width={18} height={30} fill={trim} />
          <rect x={56} y={TORSO_TOP + 2} width={18} height={30} fill={trim} />
          {n ? (
            <text x={0} y={TORSO_TOP + 78} textAnchor="middle" fontFamily={k.font} fontWeight={700} fontSize={n.length > 1 ? 40 : 48} fill={trim} stroke={k.ink} strokeWidth={k.d(4)} paintOrder="stroke">
              {n}
            </text>
          ) : null}
        </g>
      );
      break;
    }
    case 'pinstripe': {
      // baseball shirt: thin pinstripes (accent), button placket, piped collar, small number
      const pin = outfit.top.accent ?? '#2b4a8c';
      detail = (
        <g>
          <g stroke={pin} strokeWidth={k.d(2.5)} opacity={0.7}>
            {[-56, -42, -28, -14, 14, 28, 42, 56].map((x) => (
              <path key={x} d={`M ${x} ${TORSO_TOP - 10} L ${x} ${bottom + 10}`} />
            ))}
          </g>
          <path d={`M -18 ${TORSO_TOP - 4} L 0 ${TORSO_TOP + 18} L 18 ${TORSO_TOP - 4}`} fill="none" stroke={pin} strokeWidth={k.d(7)} strokeLinejoin="round" />
          <path d={`M 0 ${TORSO_TOP + 18} L 0 ${bottom + 6}`} stroke={k.ink} strokeWidth={k.d(3.5)} />
          {[38, 60, 82].map((dy) => (
            <circle key={dy} cx={0} cy={TORSO_TOP + dy} r={3.5} fill={pin} />
          ))}
          {outfit.top.number ? (
            <text x={-30} y={TORSO_TOP + 64} textAnchor="middle" fontFamily={k.font} fontWeight={700} fontSize={28} fill={pin} stroke={k.ink} strokeWidth={k.d(2.5)} paintOrder="stroke">
              {outfit.top.number}
            </text>
          ) : null}
        </g>
      );
      break;
    }
    case 'whites': {
      // cricket whites: open collar, short placket, a cable-knit trim (accent) at the V
      const trim = outfit.top.accent ?? '#2b4a8c';
      detail = (
        <g>
          <path d={`M -16 ${TORSO_TOP + 2} L 0 ${TORSO_TOP + 32} L 16 ${TORSO_TOP + 2}`} fill={shade(color, -0.08)} stroke={k.ink} strokeWidth={k.d(3.5)} strokeLinejoin="round" />
          <g fill={color} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round">
            <path d={`M -2 ${TORSO_TOP + 2} L -30 ${TORSO_TOP - 6} L -20 ${TORSO_TOP + 22} Z`} />
            <path d={`M 2 ${TORSO_TOP + 2} L 30 ${TORSO_TOP - 6} L 20 ${TORSO_TOP + 22} Z`} />
          </g>
          <path d={`M -70 ${bottom - 14} L 70 ${bottom - 14}`} stroke={trim} strokeWidth={k.d(5)} />
          <path d={`M -70 ${bottom - 6} L 70 ${bottom - 6}`} stroke={trim} strokeWidth={k.d(3)} opacity={0.7} />
        </g>
      );
      break;
    }
    default:
      detail = null;
  }
  const spots = outfit.top.spots ?? [];
  const spotAt = SPOT_SPOTS[style] ?? SPOT_SPOTS.smock!;
  return (
    <g>
      <path d={path} fill={color} />
      <g clipPath={`url(#${clip})`}>
        {detail}
        {spots.slice(0, spotAt.length).map((c, i) => (
          <path key={`sp${i}`} d={splat(spotAt[i][0], spotAt[i][1], spotAt[i][2], i * 1.7 + 0.4)} fill={c} stroke={k.ink} strokeWidth={k.d(2.5)} />
        ))}
        {outfit.soot ? (
          <g fill={SOOT} opacity={0.38}>
            <path d={splat(-24, TORSO_TOP + 46, 11, 0.9)} />
            <path d={splat(22, TORSO_TOP + 80, 9, 2.3)} />
            <path d={splat(30, TORSO_TOP + 20, 6, 4.1)} />
          </g>
        ) : null}
        {outfit.sash ? (
          <g>
            <path d={`M 20 ${TORSO_TOP - 10} L 50 ${TORSO_TOP + 6} L -28 ${bottom + 12} L -58 ${bottom - 6} Z`} fill={outfit.sash} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
            <path d={`M 30 ${TORSO_TOP + 4} L -30 ${bottom - 6}`} stroke="#fff" strokeOpacity={0.3} strokeWidth={k.d(4)} strokeLinecap="round" />
          </g>
        ) : null}
        {k.shadeTorso}
      </g>
      <path d={path} fill="none" stroke={k.ink} strokeWidth={k.ow} strokeLinejoin="round" />
      {outfit.medal ? (
        <g transform={`rotate(${outfit.medal.tilt ?? 0} -24 ${TORSO_TOP + 30})`} stroke={k.ink} strokeWidth={k.d(3)}>
          <path d={`M -31 ${TORSO_TOP + 26} L -17 ${TORSO_TOP + 26} L -17 ${TORSO_TOP + 42} L -24 ${TORSO_TOP + 38} L -31 ${TORSO_TOP + 42} Z`} fill={outfit.medal.ribbon} strokeLinejoin="round" />
          <circle cx={-24} cy={TORSO_TOP + 50} r={9} fill={k.gold} strokeWidth={k.d(3.5)} />
          <path d={`M -29 ${TORSO_TOP + 47} Q -27 ${TORSO_TOP + 43} -23 ${TORSO_TOP + 43}`} fill="none" stroke="#fff6d0" strokeWidth={k.d(2.5)} strokeLinecap="round" />
        </g>
      ) : null}
      {style === 'smock' ? (
        // round cream collar
        <g fill={outfit.top.accent ?? '#fbf3df'} stroke={k.ink} strokeWidth={k.d(4.5)} strokeLinejoin="round">
          <path d={`M 0 ${TORSO_TOP + 4} C -12 ${TORSO_TOP + 2}, -40 ${TORSO_TOP + 2}, -42 ${TORSO_TOP + 16} C -44 ${TORSO_TOP + 32}, -14 ${TORSO_TOP + 34}, 0 ${TORSO_TOP + 18} Z`} />
          <path d={`M 0 ${TORSO_TOP + 4} C 12 ${TORSO_TOP + 2}, 40 ${TORSO_TOP + 2}, 42 ${TORSO_TOP + 16} C 44 ${TORSO_TOP + 32}, 14 ${TORSO_TOP + 34}, 0 ${TORSO_TOP + 18} Z`} />
        </g>
      ) : null}
      {outfit.neck?.style === 'tie' ? (
        <path d={`M -7 ${TORSO_TOP + 4} L 7 ${TORSO_TOP + 4} L 5 ${TORSO_TOP + 16} L 10 ${TORSO_TOP + 50} L 0 ${TORSO_TOP + 62} L -10 ${TORSO_TOP + 50} L -5 ${TORSO_TOP + 16} Z`} fill={outfit.neck.color} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
      ) : null}
      {outfit.neck?.style === 'bowtie' ? (
        <path d={`M 0 ${TORSO_TOP + 12} L -22 ${TORSO_TOP} L -22 ${TORSO_TOP + 24} Z M 0 ${TORSO_TOP + 12} L 22 ${TORSO_TOP} L 22 ${TORSO_TOP + 24} Z`} fill={outfit.neck.color} stroke={k.ink} strokeWidth={k.d(4)} strokeLinejoin="round" />
      ) : null}
      {outfit.neck?.style === 'scarf' ? (
        <g fill={outfit.neck.color} stroke={k.ink} strokeWidth={k.d(4.5)} strokeLinejoin="round">
          <path d={`M 14 ${TORSO_TOP + 8} L 30 ${TORSO_TOP + 54} L 12 ${TORSO_TOP + 58} L 4 ${TORSO_TOP + 14} Z`} />
          <rect x={-40} y={TORSO_TOP - 8} width={80} height={24} rx={12} />
        </g>
      ) : null}
      {outfit.neck?.style === 'whistle' ? (
        // whistle on a cord: thin V of cord, a chunky silver whistle
        <g>
          <path d={`M -20 ${TORSO_TOP} L 2 ${TORSO_TOP + 50} L 20 ${TORSO_TOP}`} fill="none" stroke={k.ink} strokeWidth={k.d(6.5)} strokeLinejoin="round" strokeLinecap="round" />
          <path d={`M -20 ${TORSO_TOP} L 2 ${TORSO_TOP + 50} L 20 ${TORSO_TOP}`} fill="none" stroke={outfit.neck.color} strokeWidth={k.d(3)} strokeLinejoin="round" strokeLinecap="round" />
          <g stroke={k.ink} strokeWidth={k.d(3.5)} strokeLinejoin="round">
            <rect x={-6} y={TORSO_TOP + 50} width={26} height={13} rx={4} fill="#c3c8ce" />
            <circle cx={16} cy={TORSO_TOP + 63} r={8} fill="#c3c8ce" />
            <path d={`M -2 ${TORSO_TOP + 54} L 10 ${TORSO_TOP + 54}`} stroke="#fff" strokeOpacity={0.8} strokeWidth={k.d(2.5)} strokeLinecap="round" />
          </g>
        </g>
      ) : null}
      {outfit.neck?.style === 'medal' ? (
        // medal on a ribbon round the neck
        <g stroke={k.ink} strokeLinejoin="round">
          <path d={`M -24 ${TORSO_TOP - 2} L -4 ${TORSO_TOP + 50} L 4 ${TORSO_TOP + 50} L 24 ${TORSO_TOP - 2} L 14 ${TORSO_TOP - 2} L 0 ${TORSO_TOP + 36} L -14 ${TORSO_TOP - 2} Z`} fill={outfit.neck.color} strokeWidth={k.d(3.5)} />
          <circle cx={0} cy={TORSO_TOP + 62} r={15} fill={k.gold} strokeWidth={k.d(4.5)} />
          <circle cx={0} cy={TORSO_TOP + 62} r={8} fill="none" stroke="#e0a321" strokeWidth={k.d(3)} />
          <path d={`M -9 ${TORSO_TOP + 56} Q -6 ${TORSO_TOP + 50} 1 ${TORSO_TOP + 50}`} fill="none" stroke="#fff6d0" strokeWidth={k.d(3)} strokeLinecap="round" />
        </g>
      ) : null}
      {outfit.neck?.style === 'lanyard' ? (
        // ID badge on a cord of `color`
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d={`M -22 ${TORSO_TOP} L -6 ${TORSO_TOP + 54} M 22 ${TORSO_TOP} L 6 ${TORSO_TOP + 54}`} fill="none" stroke={k.ink} strokeWidth={k.d(7)} />
          <path d={`M -22 ${TORSO_TOP} L -6 ${TORSO_TOP + 54} M 22 ${TORSO_TOP} L 6 ${TORSO_TOP + 54}`} fill="none" stroke={outfit.neck.color} strokeWidth={k.d(3.5)} />
          <rect x={-15} y={TORSO_TOP + 52} width={30} height={38} rx={4} fill="#fbfbf5" stroke={k.ink} strokeWidth={k.d(4)} />
          <rect x={-9} y={TORSO_TOP + 58} width={18} height={12} rx={2} fill={outfit.neck.color} />
          <path d={`M -8 ${TORSO_TOP + 78} L 8 ${TORSO_TOP + 78}`} stroke={k.ink} strokeWidth={k.d(3)} />
        </g>
      ) : null}
      {outfit.neck?.style === 'napkin' ? (
        // a square napkin tucked in at the collar, corners hanging over the chest, one fold line
        <g stroke={k.ink} strokeWidth={k.d(4.5)} strokeLinejoin="round">
          <path d={`M -26 ${TORSO_TOP + 2} L 26 ${TORSO_TOP + 2} L 34 ${TORSO_TOP + 66} Q 0 ${TORSO_TOP + 82} -34 ${TORSO_TOP + 66} Z`} fill={outfit.neck.color} />
          <path d={`M -10 ${TORSO_TOP + 10} L -16 ${TORSO_TOP + 60}`} fill="none" stroke={shade(outfit.neck.color, -0.18)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M 14 ${TORSO_TOP + 12} L 20 ${TORSO_TOP + 46}`} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={k.d(4)} strokeLinecap="round" />
        </g>
      ) : null}
      {outfit.neck?.style === 'binoculars' ? (
        // binoculars on a strap (`color`), hanging on the chest
        <g strokeLinejoin="round">
          <path d={`M -26 ${TORSO_TOP} L -20 ${TORSO_TOP + 48} M 26 ${TORSO_TOP} L 20 ${TORSO_TOP + 48}`} fill="none" stroke={outfit.neck.color} strokeWidth={k.d(6)} strokeLinecap="round" />
          <g stroke={k.ink} strokeWidth={k.d(4.5)}>
            <rect x={-30} y={TORSO_TOP + 44} width={26} height={38} rx={8} fill="#3a3f5c" />
            <rect x={4} y={TORSO_TOP + 44} width={26} height={38} rx={8} fill="#3a3f5c" />
            <rect x={-6} y={TORSO_TOP + 52} width={12} height={14} rx={3} fill="#2a2d40" />
            <ellipse cx={-17} cy={TORSO_TOP + 84} rx={11} ry={5} fill="#8fd3ff" />
            <ellipse cx={17} cy={TORSO_TOP + 84} rx={11} ry={5} fill="#8fd3ff" />
          </g>
          <path d={`M -24 ${TORSO_TOP + 52} L -24 ${TORSO_TOP + 70}`} stroke="#fff" strokeOpacity={0.4} strokeWidth={k.d(4)} strokeLinecap="round" />
        </g>
      ) : null}
    </g>
  );
};

const Epaulettes: React.FC<{gold: string; k: Ink}> = ({gold, k}) => (
  <g stroke={k.ink} strokeLinejoin="round">
    {[-1, 1].map((s) => {
      const x = s * (SHOULDER_X + 4);
      const y = SHOULDER_Y - 6;
      return (
        <g key={s}>
          {[-12, -4, 4, 12].map((dx) => (
            <path key={dx} d={`M ${x + dx} ${y + 6} L ${x + dx * 1.1} ${y + 20}`} stroke={gold} strokeWidth={k.d(5)} strokeLinecap="round" />
          ))}
          <ellipse cx={x} cy={y} rx={21} ry={10} fill={gold} strokeWidth={k.d(5)} />
          <path d={`M ${x - 12} ${y - 3} L ${x + 6} ${y - 4}`} stroke="#fff6d0" strokeWidth={k.d(4)} strokeLinecap="round" />
        </g>
      );
    })}
  </g>
);

// ---------------------------------------------------------------- hair and hats (head and hat space)

const Hair: React.FC<{hair: NonNullable<Outfit['hair']>; clip: string; back?: boolean; facing: number; k: Ink}> = ({hair, clip, back, facing, k}) => {
  const c = color(hair.color);
  const w = HEAD_W / 2;
  const t = HEAD_TOP;
  if (back) {
    if (hair.style === 'long') {
      return <path d={`M ${-w - 10} ${t + 40} C ${-w - 18} ${t - 16}, ${w + 18} ${t - 16}, ${w + 10} ${t + 40} L ${w + 14} ${HEAD_BOT + 26} C ${w + 2} ${HEAD_BOT + 40}, ${-w - 2} ${HEAD_BOT + 40}, ${-w - 14} ${HEAD_BOT + 26} Z`} fill={c} stroke={k.ink} strokeWidth={k.ow} strokeLinejoin="round" />;
    }
    if (hair.style === 'bun') {
      return <circle cx={-facing * 20} cy={t - 16} r={30} fill={c} stroke={k.ink} strokeWidth={k.ow} />;
    }
    return null;
  }
  switch (hair.style) {
    case 'tuft':
      return (
        <path
          d={`M -26 ${t + 4} C -30 ${t - 22}, -14 ${t - 30}, -8 ${t - 8} C -6 ${t - 34}, 12 ${t - 38}, 12 ${t - 10} C 18 ${t - 28}, 34 ${t - 22}, 26 ${t + 4} Z`}
          fill={c}
          stroke={k.ink}
          strokeWidth={k.ow}
          strokeLinejoin="round"
        />
      );
    case 'curly':
      return (
        <g fill={c} stroke={k.ink} strokeWidth={k.ow}>
          {[-58, -30, 0, 30, 58].map((x, i) => (
            <circle key={x} cx={x} cy={t + 4 + Math.abs(i - 2) * 9} r={27} />
          ))}
          <g clipPath={`url(#${clip})`} stroke="none">
            <rect x={-w - 6} y={t - 4} width={HEAD_W + 12} height={40} />
          </g>
        </g>
      );
    case 'parted': {
      // a full head of short dark hair: the mass covers the whole crown down to a soft, uneven hairline above the
      // brows (never over an eye or the glasses), with a sideburn by each ear; the side parting is a thin lighter line
      // inside the mass and one small sheen arcs over the larger side. Clipped to the head, so no bare scalp shows.
      const part = facing >= 0 ? -1 : 1;
      const o = facing * 10;
      const sb = w - 9; // sideburn inner edge: outside the glasses at any facing
      const lower =
        `L ${w + 12} ${t + 70} L ${sb + 2} ${t + 68} ` +
        `C ${sb - 2} ${t + 56}, ${sb - 4} ${t + 40}, ${sb - 8} ${t + 26} ` +
        `Q ${44 + o} ${t + 14}, ${28 + o} ${t + 20} Q ${12 + o} ${t + 25}, ${-4 + o} ${t + 18} ` +
        `Q ${-22 + o} ${t + 13}, ${-38 + o} ${t + 20} Q ${-54 + o} ${t + 26}, ${-(sb - 8)} ${t + 26} ` +
        `C ${-(sb - 4)} ${t + 40}, ${-(sb - 2)} ${t + 56}, ${-(sb + 2)} ${t + 68} L ${-w - 12} ${t + 70}`;
      const edge = `M ${w + 12} ${t + 70} ` + lower.slice(lower.indexOf('L', 2));
      const px = part * 26 + o;
      return (
        <g clipPath={`url(#${clip})`}>
          <path d={`M ${-w - 12} ${t - 12} L ${w + 12} ${t - 12} ${lower} Z`} fill={c} />
          <path d={edge} fill="none" stroke={k.ink} strokeWidth={k.d(5)} strokeLinejoin="round" />
          {/* the parting: a thin lighter line from the hairline back over the crown */}
          <path d={`M ${px} ${t + 18} C ${px + part * 3} ${t + 8}, ${px + part * 6} ${t}, ${px + part * 10} ${t - 8}`} fill="none" stroke={shade(c, 0.45)} strokeWidth={k.d(3.5)} strokeLinecap="round" />
          {/* one small sheen over the swept side */}
          <path d={`M ${px - part * 22} ${t + 9} C ${px - part * 34} ${t + 4}, ${px - part * 48} ${t + 4}, ${px - part * 58} ${t + 9}`} fill="none" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={k.d(5)} strokeLinecap="round" />
        </g>
      );
    }
    default: {
      // side / bun / long / slick: a cap of hair over the crown, clipped to the head
      const part = facing >= 0 ? -1 : 1;
      return (
        <g>
          {hair.style === 'slick' ? (
            // pompadour: a glossy quiff swept up and back above the forehead
            <g transform={`translate(${facing * 10} 0)`}>
              <path d={`M ${-w + 2} ${t + 26} C ${-w - 10} ${t - 30}, ${-30} ${t - 62}, ${26} ${t - 52} C ${50} ${t - 48}, ${62} ${t - 36}, ${52} ${t - 22} C ${66} ${t - 14}, ${w + 2} ${t}, ${w + 2} ${t + 24} Z`} fill={c} stroke={k.ink} strokeWidth={k.ow} strokeLinejoin="round" />
              <path d={`M ${-w + 16} ${t - 6} C ${-48} ${t - 36}, ${-10} ${t - 50}, ${22} ${t - 44}`} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={k.d(6)} strokeLinecap="round" />
              <path d={`M ${-30} ${t - 20} C ${-6} ${t - 34}, ${24} ${t - 34}, ${44} ${t - 22}`} fill="none" stroke={k.ink} strokeOpacity={0.4} strokeWidth={k.d(4)} strokeLinecap="round" />
            </g>
          ) : null}
          <g clipPath={`url(#${clip})`}>
            <path d={`M ${-w - 10} ${t - 10} L ${w + 10} ${t - 10} L ${w + 10} ${t + 54} C ${part * 20} ${t + 30}, ${part * -50} ${t + 30}, ${-w - 10} ${t + 58} Z`} fill={c} />
            <path d={`M ${w + 10} ${t + 54} C ${part * 20} ${t + 30}, ${part * -50} ${t + 30}, ${-w - 10} ${t + 58}`} fill="none" stroke={k.ink} strokeWidth={k.d(5)} />
            {hair.style === 'slick' ? (
              // slicked back: comb lines and a glossy shine
              <g fill="none" strokeLinecap="round">
                <path d={`M ${-w + 14} ${t + 30} C ${-30} ${t + 8}, ${20} ${t + 6}, ${w - 8} ${t + 26}`} stroke={k.ink} strokeOpacity={0.45} strokeWidth={k.d(4)} />
                <path d={`M ${-w + 30} ${t + 18} C ${-20} ${t - 2}, ${10} ${t - 2}, ${w - 26} ${t + 12}`} stroke={k.ink} strokeOpacity={0.35} strokeWidth={k.d(4)} />
                <path d={`M ${-34} ${t + 10} C ${-18} ${t + 2}, ${2} ${t + 1}, ${16} ${t + 4}`} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={k.d(6)} />
              </g>
            ) : null}
          </g>
        </g>
      );
    }
  }
};

const Hat: React.FC<{hat: NonNullable<Outfit['hat']>; facing: number; clip: string; k: Ink}> = ({hat, facing, clip, k}) => {
  const w = HEAD_W / 2;
  const t = HEAD_TOP;
  const bx = facing * 30;
  const c = color(hat.color);
  const band = hat.band ? color(hat.band) : shade(c, -0.3);
  const g = {stroke: k.ink, strokeWidth: k.ow, strokeLinejoin: 'round' as const};
  switch (hat.style) {
    case 'flatcap':
      return (
        <g {...g}>
          <path d={`M ${bx - 62} ${t + 30} C ${bx - 20} ${t + 44}, ${bx + 60} ${t + 44}, ${bx + 104} ${t + 26} C ${bx + 70} ${t + 16}, ${bx} ${t + 14}, ${bx - 62} ${t + 30} Z`} fill={shade(c, -0.15)} />
          <path d={`M ${-w - 8} ${t + 30} C ${-w - 6} ${t - 26}, ${w * 0.7} ${t - 34}, ${w + 12} ${t + 20} C ${w * 0.4} ${t + 36}, ${-w * 0.5} ${t + 36}, ${-w - 8} ${t + 30} Z`} fill={c} />
          <path d={`M ${-w * 0.55} ${t - 2} C ${-w * 0.1} ${t - 16}, ${w * 0.3} ${t - 14}, ${w * 0.62} ${t}`} fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={k.d(6)} strokeLinecap="round" />
          <circle cx={-6} cy={t - 18} r={6} fill={c} />
        </g>
      );
    case 'tophat':
      return (
        <g {...g}>
          <ellipse cx={bx * 0.3} cy={t + 12} rx={w + 22} ry={14} fill={c} />
          <path d={`M ${-w + 22} ${t + 10} L ${-w + 16} ${t - 96} C ${-w + 16} ${t - 108}, ${w - 16} ${t - 108}, ${w - 16} ${t - 96} L ${w - 22} ${t + 10} Z`} fill={c} />
          <path d={`M ${-w + 21} ${t - 10} L ${w - 21} ${t - 10} L ${w - 22} ${t + 8} L ${-w + 22} ${t + 8} Z`} fill={band} strokeWidth={k.d(4)} />
        </g>
      );
    case 'bowler':
      return (
        <g {...g}>
          <ellipse cx={bx * 0.3} cy={t + 14} rx={w + 20} ry={14} fill={c} />
          <path d={`M ${-w + 14} ${t + 12} C ${-w + 10} ${t - 70}, ${w - 10} ${t - 70}, ${w - 14} ${t + 12} Z`} fill={c} />
          <path d={`M ${-w + 14} ${t - 6} L ${w - 14} ${t - 6} L ${w - 14} ${t + 10} L ${-w + 14} ${t + 10} Z`} fill={band} strokeWidth={k.d(4)} />
        </g>
      );
    case 'visor':
      return (
        <g {...g}>
          <g clipPath={`url(#${clip})`}>
            <rect x={-w - 12} y={t + 12} width={HEAD_W + 24} height={24} fill={c} />
            <rect x={-w - 12} y={t + 20} width={HEAD_W + 24} height={7} fill={band} stroke="none" />
          </g>
          <path d={`M ${bx - 70} ${t + 34} C ${bx - 30} ${t + 52}, ${bx + 50} ${t + 52}, ${bx + 98} ${t + 28} C ${bx + 50} ${t + 30}, ${bx - 30} ${t + 30}, ${bx - 70} ${t + 34} Z`} fill={c} />
        </g>
      );
    case 'hardhat':
      return (
        <g {...g}>
          <path d={`M ${-w - 6} ${t + 26} C ${-w - 2} ${t - 44}, ${w + 2} ${t - 44}, ${w + 6} ${t + 26} Z`} fill={c} />
          <path d={`M -12 ${t - 30} L 12 ${t - 30} L 14 ${t + 24} L -14 ${t + 24} Z`} fill={shade(c, 0.25)} strokeWidth={k.d(4)} />
          <path d={`M ${bx - w - 22} ${t + 26} L ${bx + w + 34} ${t + 26} C ${bx + w + 36} ${t + 40}, ${bx - w - 24} ${t + 40}, ${bx - w - 22} ${t + 26} Z`} fill={c} />
        </g>
      );
    case 'crown':
      return (
        <g {...g}>
          <path d={`M ${-w + 18} ${t + 14} L ${-w + 8} ${t - 54} L ${-w + 44} ${t - 20} L 0 ${t - 70} L ${w - 44} ${t - 20} L ${w - 8} ${t - 54} L ${w - 18} ${t + 14} Z`} fill={c} />
          <circle cx={0} cy={t - 14} r={9} fill={hat.band ?? k.red} strokeWidth={k.d(4)} />
        </g>
      );
    case 'beanie':
      return (
        <g {...g}>
          <circle cx={0} cy={t - 46} r={16} fill={band} />
          <path d={`M ${-w - 2} ${t + 26} C ${-w} ${t - 56}, ${w} ${t - 56}, ${w + 2} ${t + 26} Z`} fill={c} />
          <rect x={-w - 8} y={t + 12} width={HEAD_W + 16} height={24} rx={11} fill={band} />
        </g>
      );
    case 'cowboy':
      return (
        <g {...g}>
          <path d={`M ${-w - 50} ${t + 4} C ${-w - 20} ${t + 44}, ${w + 20} ${t + 44}, ${w + 50} ${t + 4} C ${w + 10} ${t + 22}, ${-w - 10} ${t + 22}, ${-w - 50} ${t + 4} Z`} fill={c} />
          <path d={`M ${-w + 20} ${t + 16} C ${-w + 14} ${t - 70}, -14 ${t - 50}, 0 ${t - 44} C 14 ${t - 50}, ${w - 14} ${t - 70}, ${w - 20} ${t + 16} Z`} fill={c} />
          <path d={`M ${-w + 20} ${t} L ${w - 20} ${t} L ${w - 20} ${t + 14} L ${-w + 20} ${t + 14} Z`} fill={band} strokeWidth={k.d(4)} />
        </g>
      );
    case 'chef':
      return (
        <g {...g}>
          <path d={`M ${-w + 18} ${t + 8} C ${-w - 30} ${t - 30}, ${-w + 4} ${t - 96}, -30 ${t - 78} C -18 ${t - 116}, 30 ${t - 116}, 34 ${t - 78} C ${w + 4} ${t - 96}, ${w + 28} ${t - 30}, ${w - 18} ${t + 8} Z`} fill={c} />
          <rect x={-w + 16} y={t - 4} width={HEAD_W - 32} height={28} rx={6} fill={c} />
        </g>
      );
    case 'beret': {
      // soft navy beret, slumped to the screen-right side, with a little stalk on top
      const hi = shade(c, 0.45);
      return (
        <g {...g} transform={`translate(${facing * 8} 0) rotate(9 0 ${t + 10})`}>
          <path d={`M ${-w + 4} ${t + 20} C ${-w - 8} ${t - 12}, ${-26} ${t - 42}, ${26} ${t - 40} C ${82} ${t - 38}, ${w + 46} ${t - 12}, ${w + 38} ${t + 16} C ${w + 33} ${t + 29}, ${w + 12} ${t + 28}, ${w - 6} ${t + 21} C ${32} ${t + 11}, ${-30} ${t + 12}, ${-w + 4} ${t + 20} Z`} fill={c} />
          <path d={`M ${-w + 22} ${t - 6} C ${-34} ${t - 28}, ${4} ${t - 32}, ${30} ${t - 30}`} fill="none" stroke={hi} strokeOpacity={0.55} strokeWidth={k.d(6)} strokeLinecap="round" />
          <path d={`M 18 ${t - 40} C 17 ${t - 50}, 22 ${t - 56}, 28 ${t - 58}`} fill="none" stroke={k.ink} strokeWidth={k.d(9)} strokeLinecap="round" />
        </g>
      );
    }
    case 'bicorne': {
      // worn athwart: a wide half-moon across the head, gold trim along the crown edge and a gold loop
      const gold = hat.band ?? k.gold;
      const x = facing * 10;
      return (
        <g {...g} transform={`translate(${x} 0)`}>
          <path d={`M ${-w - 56} ${t + 10} C ${-w - 34} ${t - 30}, ${-44} ${t - 70}, 0 ${t - 70} C 44 ${t - 70}, ${w + 34} ${t - 30}, ${w + 56} ${t + 10} C ${w + 22} ${t + 24}, ${-w - 22} ${t + 24}, ${-w - 56} ${t + 10} Z`} fill={c} />
          <path d={`M ${-w - 40} ${t + 4} C ${-w - 20} ${t - 26}, ${-40} ${t - 58}, 0 ${t - 58} C 40 ${t - 58}, ${w + 20} ${t - 26}, ${w + 40} ${t + 4}`} fill="none" stroke={gold} strokeWidth={k.d(8)} strokeLinecap="round" />
          <path d={`M ${-w - 22} ${t + 6} C ${-38} ${t - 2}, 38 ${t - 2}, ${w + 22} ${t + 6}`} fill="none" stroke={shade(c, 0.35)} strokeOpacity={0.6} strokeWidth={k.d(5)} strokeLinecap="round" />
          {/* cockade: a navy rosette with a gold ring, held by a short gold loop */}
          <path d={`M -34 ${t - 46} L -34 ${t - 24}`} stroke={gold} strokeWidth={k.d(9)} strokeLinecap="round" />
          <circle cx={-34} cy={t - 14} r={15} fill={gold} strokeWidth={k.d(4.5)} />
          <circle cx={-34} cy={t - 14} r={7} fill={c} strokeWidth={k.d(3)} />
        </g>
      );
    }
    case 'sailorcap': {
      // flat white sailor's cap on a navy band
      const b = hat.band ?? '#23263d';
      return (
        <g {...g} transform={`translate(${facing * 8} 0) rotate(-4 0 ${t})`}>
          <rect x={-w + 4} y={t - 4} width={HEAD_W - 8} height={30} rx={10} fill={b} />
          <path d={`M ${-w - 16} ${t - 10} C ${-w - 16} ${t - 40}, ${w + 16} ${t - 40}, ${w + 16} ${t - 10} C ${w + 16} ${t + 8}, ${-w - 16} ${t + 8}, ${-w - 16} ${t - 10} Z`} fill={c} />
          <path d={`M ${-w - 8} ${t - 4} C ${-30} ${t + 4}, 30 ${t + 4}, ${w + 8} ${t - 4}`} fill="none" stroke={shade(c, -0.2)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M ${-w + 4} ${t - 24} C ${-30} ${t - 32}, 20 ${t - 32}, ${w - 22} ${t - 28}`} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={k.d(5)} strokeLinecap="round" />
        </g>
      );
    }
    case 'ballcap':
      // round six-panel cap, stiff bill toward the facing side, button on top
      return (
        <g {...g}>
          {/* bill points the way the head faces */}
          <g transform={`scale(${facing < -0.1 ? -1 : 1} 1)`}>
            <path d={`M ${Math.abs(bx) - 40} ${t + 28} C ${Math.abs(bx)} ${t + 46}, ${Math.abs(bx) + 70} ${t + 46}, ${Math.abs(bx) + 112} ${t + 26} C ${Math.abs(bx) + 72} ${t + 16}, ${Math.abs(bx)} ${t + 14}, ${Math.abs(bx) - 40} ${t + 28} Z`} fill={shade(c, -0.18)} />
          </g>
          <circle cx={0} cy={t - 30} r={8} fill={band} strokeWidth={k.d(4)} />
          <path d={`M ${-w - 6} ${t + 30} C ${-w - 4} ${t - 44}, ${w + 4} ${t - 44}, ${w + 6} ${t + 30} C ${w * 0.4} ${t + 22}, ${-w * 0.4} ${t + 22}, ${-w - 6} ${t + 30} Z`} fill={c} />
          <path d={`M 0 ${t - 24} C -4 ${t - 6}, -6 ${t + 8}, -8 ${t + 22}`} fill="none" stroke={shade(c, -0.35)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M ${-w + 14} ${t - 4} C ${-w + 24} ${t - 20}, ${-30} ${t - 30}, ${-14} ${t - 30}`} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={k.d(6)} strokeLinecap="round" />
        </g>
      );
    case 'shako': {
      // stiff military shako, a little wider at the top, front peak, gold plate, plume (band) on top
      const plume = hat.band ?? '#c8323f';
      return (
        <g {...g} transform={`translate(${facing * 6} 0)`}>
          <path d={`M 0 ${t - 72} C -18 ${t - 86}, -15 ${t - 116}, 0 ${t - 130} C 15 ${t - 116}, 18 ${t - 86}, 0 ${t - 72} Z`} fill={plume} />
          <path d={`M -4 ${t - 90} C -7 ${t - 100}, -5 ${t - 112}, 0 ${t - 120}`} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M ${-w + 16} ${t + 22} L ${-w + 9} ${t - 72} L ${w - 9} ${t - 72} L ${w - 16} ${t + 22} Z`} fill={c} />
          <rect x={-w + 5} y={t - 81} width={HEAD_W - 10} height={15} rx={5} fill={shade(c, 0.28)} />
          <path d={`M ${-w + 15} ${t + 4} L ${w - 15} ${t + 4} L ${w - 16} ${t + 22} L ${-w + 16} ${t + 22} Z`} fill={shade(c, 0.22)} strokeWidth={k.d(4)} />
          <path d={`M ${-w + 4} ${t + 18} C -30 ${t + 38}, 30 ${t + 38}, ${w - 4} ${t + 18} C 30 ${t + 26}, -30 ${t + 26}, ${-w + 4} ${t + 18} Z`} fill={c} />
          <path d={`M 0 ${t - 50} L 15 ${t - 33} L 0 ${t - 14} L -15 ${t - 33} Z`} fill="#ffd23f" strokeWidth={k.d(4)} />
          <path d={`M ${-w + 26} ${t - 62} L ${-w + 29} ${t - 6}`} stroke="#fff" strokeOpacity={0.22} strokeWidth={k.d(7)} strokeLinecap="round" />
        </g>
      );
    }
    case 'shakosmall': {
      // the ranks' shako: shorter, no plate, a small pompom (band) on top
      const pom = hat.band ?? shade(c, 0.4);
      return (
        <g {...g} transform={`translate(${facing * 6} 0)`}>
          <circle cx={0} cy={t - 62} r={13} fill={pom} />
          <path d={`M ${-w + 18} ${t + 22} L ${-w + 12} ${t - 52} L ${w - 12} ${t - 52} L ${w - 18} ${t + 22} Z`} fill={c} />
          <path d={`M ${-w + 17} ${t + 6} L ${w - 17} ${t + 6} L ${w - 18} ${t + 22} L ${-w + 18} ${t + 22} Z`} fill={shade(c, 0.2)} strokeWidth={k.d(4)} />
          <path d={`M ${-w + 6} ${t + 18} C -30 ${t + 36}, 30 ${t + 36}, ${w - 6} ${t + 18} C 30 ${t + 26}, -30 ${t + 26}, ${-w + 6} ${t + 18} Z`} fill={shade(c, -0.25)} />
          <path d={`M ${-w + 28} ${t - 40} L ${-w + 30} ${t - 4}`} stroke="#fff" strokeOpacity={0.25} strokeWidth={k.d(6)} strokeLinecap="round" />
        </g>
      );
    }
    case 'pith':
      // pith helmet: high dome, wide sloping brim, a band, a knob on top
      return (
        <g {...g} transform={`translate(${facing * 6} 0)`}>
          <path d={`M ${-w - 32} ${t + 30} C ${-w - 20} ${t + 8}, ${w + 20} ${t + 8}, ${w + 32} ${t + 30} C ${w + 10} ${t + 44}, ${-w - 10} ${t + 44}, ${-w - 32} ${t + 30} Z`} fill={shade(c, -0.1)} />
          <circle cx={0} cy={t - 48} r={8} fill={c} strokeWidth={k.d(5)} />
          <path d={`M ${-w - 4} ${t + 22} C ${-w - 2} ${t - 66}, ${w + 2} ${t - 66}, ${w + 4} ${t + 22} Z`} fill={c} />
          <path d={`M ${-w - 3} ${t + 6} C -30 ${t + 12}, 30 ${t + 12}, ${w + 3} ${t + 6} L ${w + 4} ${t + 22} C 30 ${t + 28}, -30 ${t + 28}, ${-w - 4} ${t + 22} Z`} fill={band} strokeWidth={k.d(4)} />
          <path d={`M ${-w + 18} ${t - 8} C -44 ${t - 32}, -14 ${t - 40}, 8 ${t - 40}`} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={k.d(6)} strokeLinecap="round" />
        </g>
      );
    case 'conical':
      // woven conical hat: a wide shallow cone, three weave lines (band)
      return (
        <g {...g}>
          <path d={`M ${-w - 62} ${t + 28} L 0 ${t - 64} L ${w + 62} ${t + 28} C ${w + 20} ${t + 42}, ${-w - 20} ${t + 42}, ${-w - 62} ${t + 28} Z`} fill={c} />
          <path d={`M 0 ${t - 60} L -52 ${t + 32} M 0 ${t - 60} L 52 ${t + 32} M 0 ${t - 60} L 0 ${t + 34}`} fill="none" stroke={band} strokeWidth={k.d(3.5)} strokeLinecap="round" />
          <path d={`M -16 ${t - 44} L ${-w + 2} ${t + 14}`} stroke="#fff" strokeOpacity={0.45} strokeWidth={k.d(6)} strokeLinecap="round" />
        </g>
      );
    case 'stovepipe':
      // extra-tall top hat: taller and slimmer than 'tophat', so the two read apart in silhouette
      return (
        <g {...g}>
          <ellipse cx={bx * 0.3} cy={t + 12} rx={w + 20} ry={14} fill={c} />
          <path d={`M ${-w + 24} ${t + 10} L ${-w + 18} ${t - 146} C ${-w + 18} ${t - 158}, ${w - 18} ${t - 158}, ${w - 18} ${t - 146} L ${w - 24} ${t + 10} Z`} fill={c} />
          <path d={`M ${-w + 23} ${t - 10} L ${w - 23} ${t - 10} L ${w - 24} ${t + 8} L ${-w + 24} ${t + 8} Z`} fill={band} strokeWidth={k.d(4)} />
          <path d={`M ${-w + 32} ${t - 134} L ${-w + 36} ${t - 22}`} stroke="#fff" strokeOpacity={0.22} strokeWidth={k.d(7)} strokeLinecap="round" />
        </g>
      );
    case 'helmet':
    case 'crickethelmet': {
      // glossy batting helmet: dome, ear flap on the near side, short bill; cricket adds a grille over the face
      const cricket = hat.style === 'crickethelmet';
      const flapX = facing < -0.1 ? 1 : -1;
      return (
        <g {...g}>
          <g transform={`scale(${facing < -0.1 ? -1 : 1} 1)`}>
            <path d={`M ${Math.abs(bx) - 30} ${t + 26} C ${Math.abs(bx)} ${t + 40}, ${Math.abs(bx) + 60} ${t + 40}, ${Math.abs(bx) + 96} ${t + 24} C ${Math.abs(bx) + 60} ${t + 14}, ${Math.abs(bx)} ${t + 12}, ${Math.abs(bx) - 30} ${t + 26} Z`} fill={shade(c, -0.18)} />
          </g>
          <path d={`M ${-w - 10} ${t + 34} C ${-w - 8} ${t - 50}, ${w + 8} ${t - 50}, ${w + 10} ${t + 34} C ${w * 0.4} ${t + 22}, ${-w * 0.4} ${t + 22}, ${-w - 10} ${t + 34} Z`} fill={c} />
          {!cricket ? <path d={`M ${flapX * (w - 6)} ${t + 24} C ${flapX * (w + 14)} ${t + 30}, ${flapX * (w + 16)} ${t + 70}, ${flapX * (w - 4)} ${t + 78} C ${flapX * (w - 24)} ${t + 70}, ${flapX * (w - 26)} ${t + 36}, ${flapX * (w - 6)} ${t + 24} Z`} fill={c} /> : null}
          <path d={`M ${-w + 10} ${t - 10} C ${-w + 22} ${t - 30}, ${-26} ${t - 38}, ${-8} ${t - 38}`} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={k.d(7)} strokeLinecap="round" />
          {cricket ? (
            <g fill="none" stroke={hat.band ?? '#c3c8ce'} strokeWidth={k.d(5)} strokeLinecap="round">
              <path d={`M ${-w + 4} ${t + 36} C ${-w + 2} ${t + 90}, ${w - 2} ${t + 90}, ${w - 4} ${t + 36}`} stroke={k.ink} strokeWidth={k.d(10)} />
              <path d={`M ${-w + 4} ${t + 36} C ${-w + 2} ${t + 90}, ${w - 2} ${t + 90}, ${w - 4} ${t + 36}`} />
              <path d={`M ${-w + 10} ${t + 60} L ${w - 10} ${t + 60}`} stroke={k.ink} strokeWidth={k.d(10)} />
              <path d={`M ${-w + 10} ${t + 60} L ${w - 10} ${t + 60}`} />
              {[-26, 0, 26].map((x) => (
                <path key={x} d={`M ${x + bx * 0.3} ${t + 36} L ${x + bx * 0.3} ${t + 82}`} strokeWidth={k.d(4)} />
              ))}
            </g>
          ) : null}
        </g>
      );
    }
    case 'catcher': {
      // cap worn backwards (bill out the back) and a cage mask over the face
      const cage = hat.band ?? '#4a4e5e';
      return (
        <g {...g}>
          <g transform={`scale(${facing < -0.1 ? 1 : -1} 1)`}>
            <path d={`M ${w - 30} ${t + 22} C ${w} ${t + 34}, ${w + 40} ${t + 30}, ${w + 62} ${t + 16} C ${w + 34} ${t + 8}, ${w} ${t + 8}, ${w - 30} ${t + 22} Z`} fill={shade(c, -0.18)} />
          </g>
          <path d={`M ${-w - 4} ${t + 28} C ${-w - 2} ${t - 44}, ${w + 2} ${t - 44}, ${w + 4} ${t + 28} C ${w * 0.4} ${t + 20}, ${-w * 0.4} ${t + 20}, ${-w - 4} ${t + 28} Z`} fill={c} />
          <g fill="none" strokeLinecap="round" transform={`translate(${bx * 0.35} 0)`}>
            <rect x={-w + 16} y={t + 30} width={HEAD_W - 32} height={HEAD_H - 34} rx={36} stroke={k.ink} strokeWidth={k.d(12)} />
            <rect x={-w + 16} y={t + 30} width={HEAD_W - 32} height={HEAD_H - 34} rx={36} stroke={cage} strokeWidth={k.d(6)} />
            {[t + 62, t + 92].map((y) => (
              <g key={y}>
                <path d={`M ${-w + 18} ${y} L ${w - 18} ${y}`} stroke={k.ink} strokeWidth={k.d(9)} />
                <path d={`M ${-w + 18} ${y} L ${w - 18} ${y}`} stroke={cage} strokeWidth={k.d(4.5)} />
              </g>
            ))}
            <path d={`M 0 ${t + 30} L 0 ${t + HEAD_H - 4}`} stroke={k.ink} strokeWidth={k.d(9)} />
            <path d={`M 0 ${t + 30} L 0 ${t + HEAD_H - 4}`} stroke={cage} strokeWidth={k.d(4.5)} />
          </g>
        </g>
      );
    }
    case 'sunhat':
      // soft wide-brimmed sun hat, brim drooping a little at the sides
      return (
        <g {...g} transform={`translate(${facing * 6} 0)`}>
          <path d={`M ${-w - 50} ${t + 30} C ${-w - 30} ${t + 4}, ${w + 30} ${t + 4}, ${w + 50} ${t + 30} C ${w + 20} ${t + 46}, ${-w - 20} ${t + 46}, ${-w - 50} ${t + 30} Z`} fill={shade(c, -0.08)} />
          <path d={`M ${-w + 4} ${t + 20} C ${-w + 2} ${t - 46}, ${w - 2} ${t - 46}, ${w - 4} ${t + 20} Z`} fill={c} />
          <path d={`M ${-w + 3} ${t + 4} C -30 ${t + 10}, 30 ${t + 10}, ${w - 3} ${t + 4} L ${w - 4} ${t + 18} C 30 ${t + 24}, -30 ${t + 24}, ${-w + 4} ${t + 18} Z`} fill={band} strokeWidth={k.d(4)} />
          <path d={`M ${-w + 20} ${t - 14} C -40 ${t - 30}, -14 ${t - 34}, 6 ${t - 34}`} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={k.d(6)} strokeLinecap="round" />
        </g>
      );
    case 'boater':
      // flat straw boater with a striped band
      return (
        <g {...g} transform={`translate(${facing * 6} 0) rotate(-3 0 ${t})`}>
          <ellipse cx={bx * 0.25} cy={t + 14} rx={w + 34} ry={15} fill={shade(c, -0.08)} />
          <path d={`M ${-w + 8} ${t + 12} L ${-w + 8} ${t - 38} C ${-w + 8} ${t - 46}, ${w - 8} ${t - 46}, ${w - 8} ${t - 38} L ${w - 8} ${t + 12} Z`} fill={c} />
          <rect x={-w + 8} y={t - 14} width={HEAD_W - 16} height={20} fill={band} strokeWidth={k.d(4)} />
          <rect x={-w + 8} y={t - 8} width={HEAD_W - 16} height={6} fill="#fbfbf5" stroke="none" />
          <path d={`M ${-w + 18} ${t - 30} L ${w - 30} ${t - 30}`} stroke="#fff" strokeOpacity={0.45} strokeWidth={k.d(5)} strokeLinecap="round" />
        </g>
      );
    case 'sidecap': {
      // plain side cap: a flat, boat-shaped fold of cloth worn level on the crown. Front on it reads as a low
      // trapezoid with a shallow dip in the top edge (the crease), a folded-up cuff round the bottom and one highlight.
      const cuff = hat.band ?? shade(c, -0.12);
      return (
        <g {...g} transform={`translate(${facing * 6} 0)`}>
          <path
            d={`M ${-w - 4} ${t + 30} C ${-w - 6} ${t + 8}, ${-w + 4} ${t - 18}, ${-w + 24} ${t - 24} L -14 ${t - 30} Q 0 ${t - 20} 14 ${t - 30} L ${w - 24} ${t - 24} C ${w - 4} ${t - 18}, ${w + 6} ${t + 8}, ${w + 4} ${t + 30} C ${w * 0.4} ${t + 24}, ${-w * 0.4} ${t + 24}, ${-w - 4} ${t + 30} Z`}
            fill={c}
          />
          <path d={`M ${-w - 2} ${t + 12} C ${-w * 0.4} ${t + 6}, ${w * 0.4} ${t + 6}, ${w + 2} ${t + 12} L ${w + 4} ${t + 30} C ${w * 0.4} ${t + 24}, ${-w * 0.4} ${t + 24}, ${-w - 4} ${t + 30} Z`} fill={cuff} strokeWidth={k.d(4.5)} />
          <path d={`M 0 ${t - 22} L 0 ${t + 6}`} fill="none" stroke={shade(c, -0.25)} strokeWidth={k.d(4)} strokeLinecap="round" />
          <path d={`M ${-w + 18} ${t - 12} C ${-40} ${t - 20}, ${-26} ${t - 21}, ${-12} ${t - 20}`} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={k.d(5)} strokeLinecap="round" />
        </g>
      );
    }
    case 'headband':
      // towelling sweatband across the forehead, two short tails on the far side
      return (
        <g {...g}>
          <path d={`M ${-w - 2} ${t + 48} L ${-w - 30} ${t + 76} L ${-w - 14} ${t + 82} Z M ${-w - 2} ${t + 52} L ${-w - 26} ${t + 92} L ${-w - 8} ${t + 92} Z`} fill={c} />
          <g clipPath={`url(#${clip})`}>
            <rect x={-w - 12} y={t + 30} width={HEAD_W + 24} height={26} fill={c} />
            <rect x={-w - 12} y={t + 38} width={HEAD_W + 24} height={7} fill={band} stroke="none" />
          </g>
        </g>
      );
    default:
      // officer: peaked cap
      return (
        <g {...g}>
          <path d={`M ${bx - 60} ${t + 36} C ${bx - 20} ${t + 54}, ${bx + 50} ${t + 54}, ${bx + 92} ${t + 32} C ${bx + 50} ${t + 30}, ${bx - 20} ${t + 30}, ${bx - 60} ${t + 36} Z`} fill={k.ink} />
          <path d={`M ${-w - 12} ${t - 18} C ${-w + 10} ${t - 52}, ${w - 10} ${t - 52}, ${w + 12} ${t - 18} L ${w - 2} ${t + 14} L ${-w + 2} ${t + 14} Z`} fill={c} />
          <rect x={-w + 2} y={t + 10} width={HEAD_W - 4} height={24} rx={8} fill={band} />
          <circle cx={bx * 0.5} cy={t + 2} r={9} fill="#ffd23f" strokeWidth={k.d(4)} />
        </g>
      );
  }
};

// ---------------------------------------------------------------- facial hair (head reference space)

const FacialHair: React.FC<{outfit: Outfit; facing: number; k: Ink}> = ({outfit, facing, k}) => {
  const fx = facing * 24;
  const my = HEAD_BOT - 34 + (outfit.moustache ? 6 : 0);
  const style = outfit.moustacheStyle ?? 'bushy';
  return (
    <g>
      {outfit.beard ? (
        <path
          d={`M ${-HEAD_W / 2 - 1} ${my - 22} C ${-HEAD_W / 2 + 4} ${HEAD_BOT + 30}, ${HEAD_W / 2 - 4} ${HEAD_BOT + 30}, ${HEAD_W / 2 + 1} ${my - 22} C ${HEAD_W / 2 - 30} ${my - 2}, ${fx + 30} ${my - 26}, ${fx} ${my - 22} C ${fx - 30} ${my - 26}, ${-HEAD_W / 2 + 30} ${my - 2}, ${-HEAD_W / 2 - 1} ${my - 22} Z`}
          fill={outfit.beard}
          stroke={k.ink}
          strokeWidth={k.d(5)}
          strokeLinejoin="round"
        />
      ) : null}
      {outfit.moustache && style === 'bushy' ? (
        <path
          d={`M ${fx} ${my - 20} C ${fx - 12} ${my - 28}, ${fx - 34} ${my - 26}, ${fx - 40} ${my - 12} C ${fx - 43} ${my - 4}, ${fx - 35} ${my}, ${fx - 30} ${my - 7} C ${fx - 26} ${my - 12}, ${fx - 14} ${my - 12}, ${fx} ${my - 10} C ${fx + 14} ${my - 12}, ${fx + 26} ${my - 12}, ${fx + 30} ${my - 7} C ${fx + 35} ${my}, ${fx + 43} ${my - 4}, ${fx + 40} ${my - 12} C ${fx + 34} ${my - 26}, ${fx + 12} ${my - 28}, ${fx} ${my - 20} Z`}
          fill={outfit.moustache}
          stroke={k.ink}
          strokeWidth={k.d(4.5)}
          strokeLinejoin="round"
        />
      ) : null}
      {outfit.moustache && style === 'thin' ? (
        <g fill={outfit.moustache} stroke={k.ink} strokeWidth={k.d(3.5)} strokeLinejoin="round">
          <path d={`M ${fx - 3} ${my - 15} C ${fx - 12} ${my - 19}, ${fx - 26} ${my - 17}, ${fx - 31} ${my - 9} C ${fx - 24} ${my - 12}, ${fx - 12} ${my - 11}, ${fx - 3} ${my - 9} Z`} />
          <path d={`M ${fx + 3} ${my - 15} C ${fx + 12} ${my - 19}, ${fx + 26} ${my - 17}, ${fx + 31} ${my - 9} C ${fx + 24} ${my - 12}, ${fx + 12} ${my - 11}, ${fx + 3} ${my - 9} Z`} />
        </g>
      ) : null}
      {outfit.moustache && style === 'waxed' ? (
        <path
          d={`M ${fx} ${my - 19} C ${fx - 12} ${my - 26}, ${fx - 30} ${my - 20}, ${fx - 42} ${my - 16} C ${fx - 52} ${my - 13}, ${fx - 56} ${my - 26}, ${fx - 50} ${my - 32} C ${fx - 54} ${my - 22}, ${fx - 50} ${my - 18}, ${fx - 44} ${my - 22} C ${fx - 50} ${my - 8}, ${fx - 22} ${my - 8}, ${fx} ${my - 11} C ${fx + 22} ${my - 8}, ${fx + 50} ${my - 8}, ${fx + 44} ${my - 22} C ${fx + 50} ${my - 18}, ${fx + 54} ${my - 22}, ${fx + 50} ${my - 32} C ${fx + 56} ${my - 26}, ${fx + 52} ${my - 13}, ${fx + 42} ${my - 16} C ${fx + 30} ${my - 20}, ${fx + 12} ${my - 26}, ${fx} ${my - 19} Z`}
          fill={outfit.moustache}
          stroke={k.ink}
          strokeWidth={k.d(4)}
          strokeLinejoin="round"
        />
      ) : null}
      {outfit.whiskers
        ? [-1, 1].map((s) => {
            const x = (v: number) => s * v + facing * 6;
            const W = HEAD_W / 2;
            return (
              <path
                key={`wh${s}`}
                d={`M ${x(W - 2)} ${HEAD_CY + 20} C ${x(W + 14)} ${HEAD_CY + 20}, ${x(W + 24)} ${HEAD_CY + 34}, ${x(W + 16)} ${HEAD_CY + 48} C ${x(W + 22)} ${HEAD_CY + 58}, ${x(W + 12)} ${HEAD_BOT + 10}, ${x(W - 2)} ${HEAD_BOT + 8} C ${x(W - 12)} ${HEAD_BOT + 14}, ${x(W - 22)} ${HEAD_BOT + 4}, ${x(W - 18)} ${HEAD_BOT - 8} C ${x(W - 12)} ${HEAD_CY + 50}, ${x(W - 8)} ${HEAD_CY + 32}, ${x(W - 2)} ${HEAD_CY + 20} Z`}
                fill={outfit.whiskers}
                stroke={k.ink}
                strokeWidth={k.d(5.5)}
                strokeLinejoin="round"
              />
            );
          })
        : null}
    </g>
  );
};

// ---------------------------------------------------------------- face (real su, positioned from the rig)

const BROWS: Record<StickExpr, [number, number, number, number]> = {
  neutral: [0, 0, 0, 0],
  happy: [-6, -5, -5, -6],
  smug: [-16, -10, 6, 8],
  shocked: [-18, -18, -18, -18],
  laughing: [-8, -4, -4, -8],
  deadpan: [5, 5, 5, 5],
  sad: [8, -9, -9, 8],
  angry: [-8, 12, 12, -8],
  worried: [6, -12, -12, 6],
  calm: [-3, -1, -1, -3],
};

type FaceGeo = {fx: number; ey: number; L: number; R: number; my: number; fs: number; fe: number; faceInk: string};

const faceGeo = (rig: Rig, pose: StickPose, outfit: Outfit, t: Theme): FaceGeo => {
  const ch = t.character;
  const f = pose.facing ?? 0;
  const fx = f * 24 * rig.sx;
  const ey = rig.Y(HEAD_CY - 6);
  const sep = Math.min((31 * ch.eyes.spacing - Math.abs(f) * 5) * rig.sx, rig.halfAt(ey) * 0.55);
  const fs = rig.fs;
  return {
    fx,
    ey,
    L: fx - sep,
    R: fx + sep,
    my: rig.Y(HEAD_BOT - 34 + (outfit.moustache ? 6 : 0)),
    fs,
    fe: fs * ch.eyes.size,
    faceInk: color(ch.eyes.color, t),
  };
};

/** Blush, eyes, glasses, brows and nose. The mouth is drawn separately, over any moustache. */
const FaceUpper: React.FC<{pose: StickPose; skin: string; outfit: Outfit; rig: Rig; g: FaceGeo; k: Ink; t: Theme}> = ({pose, skin, outfit, rig, g, k, t}) => {
  const ch = t.character;
  const expr = pose.expr ?? 'neutral';
  const f = pose.facing ?? 0;
  const {fx, ey, L, R, fs, fe, faceInk} = g;
  const blink = pose.blink ?? 0;
  const big = expr === 'shocked' ? 1.3 : expr === 'worried' ? 1.1 : 1;
  const es = (pose.eyeScale ?? 1) * big;
  const gx = (pose.gaze?.x ?? f * 3) * fs;
  const gy = (pose.gaze?.y ?? 0) * fs;
  let lid = expr === 'deadpan' ? 0.5 : expr === 'smug' ? 0.42 : expr === 'angry' ? 0.3 : expr === 'calm' ? 0.44 : 0;
  if (ch.eyes.style === 'halfLid') lid = Math.max(lid, 0.36);
  const style = ch.eyes.style;
  const round = style === 'bigRound';
  // eye half height (for brow placement)
  const eh = (round ? 16 : style === 'dot' ? 8.5 : 15.5) * fe * es;

  const lidRect = (x: number, y: number, rx: number, ry: number, amount: number) =>
    amount > 0 ? (
      <g>
        <rect x={x - rx - 4 * fs} y={y - ry - 6 * fs} width={rx * 2 + 8 * fs} height={ry * 2 * amount + 6 * fs} fill={skin} />
        <path d={`M ${x - rx - 3 * fs} ${y - ry + ry * 2 * amount} L ${x + rx + 3 * fs} ${y - ry + ry * 2 * amount}`} stroke={faceInk} strokeWidth={5 * fs} strokeLinecap="round" />
      </g>
    ) : null;

  const eye = (cx: number, key: string) => {
    if (expr === 'laughing' || expr === 'happy') {
      const h = (expr === 'laughing' ? 13 : 11) * fe;
      const w = (round ? 15 : 12) * fe;
      return <path key={key} d={`M ${cx - w} ${ey + 5 * fe} Q ${cx} ${ey - h * 1.5} ${cx + w} ${ey + 5 * fe}`} stroke={faceInk} strokeWidth={7 * fs} fill="none" strokeLinecap="round" />;
    }
    if (round) {
      const rx = 14 * fe * es;
      const ry = 16 * fe * es;
      const pr = (expr === 'shocked' ? 4.5 : 7) * fe;
      const px = cx + Math.max(-rx + pr + 2, Math.min(rx - pr - 2, gx * 1.4));
      const py = ey + Math.max(-ry + pr + 2, Math.min(ry - pr - 2, gy * 1.4));
      const shut = Math.max(lid, blink);
      return (
        <g key={key}>
          <ellipse cx={cx} cy={ey} rx={rx} ry={ry} fill="#ffffff" />
          {shut < 0.95 ? <circle cx={px} cy={py} r={pr} fill={faceInk} /> : null}
          {ch.eyes.glint && shut < 0.6 ? <circle cx={px + pr * 0.35} cy={py - pr * 0.4} r={pr * 0.35} fill="#ffffff" /> : null}
          {lidRect(cx, ey, rx, ry, shut)}
          <ellipse cx={cx} cy={ey} rx={rx} ry={ry} fill="none" stroke={faceInk} strokeWidth={Math.max(3, k.ow * 0.6) * fs} />
        </g>
      );
    }
    const rx = (style === 'dot' ? 8.5 : 9.5) * fe * es;
    const ry0 = (style === 'dot' ? 8.5 : 15.5) * fe * es;
    const ry = Math.max(1.2, ry0 * (1 - blink));
    const x = cx + gx;
    const y = ey + gy;
    return (
      <g key={key}>
        <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={faceInk} />
        {ch.eyes.glint && blink < 0.6 ? <circle cx={x + rx * 0.3} cy={y - ry * 0.42} r={rx * 0.36} fill="#fff" /> : null}
        {blink < 0.9 ? lidRect(x, y, rx, ry0, lid) : null}
      </g>
    );
  };

  const [lo, li, ri, ro] = BROWS[expr];
  const by = ey - eh - 18 * fs;
  const bL = pose.browL ?? 0;
  const bR = pose.browR ?? 0;
  const bw = ch.brows.style === 'thick' ? 8 : 4.5;
  const bl = ch.brows.style === 'thick' ? 13 : 11;

  // blush sits on the cheeks, inside the head outline whatever its shape
  const cy = ey + 30 * fs;
  const cx = Math.min(52 * rig.sx, rig.halfAt(cy) * 0.7);
  const blush = (s: number) => {
    const x = fx * 0.7 + s * cx;
    const c = ch.blush.color;
    const o = ch.blush.opacity;
    if (ch.blush.style === 'circle') return <circle key={s} cx={x} cy={cy} r={11 * fs} fill={c} opacity={o} />;
    if (ch.blush.style === 'lines')
      return (
        <g key={s} stroke={c} strokeOpacity={o} strokeWidth={3.5 * fs} strokeLinecap="round">
          {[-8, 0, 8].map((dx) => (
            <path key={dx} d={`M ${x + dx * fs - 3 * fs} ${cy + 5 * fs} L ${x + dx * fs + 3 * fs} ${cy - 5 * fs}`} />
          ))}
        </g>
      );
    return <ellipse key={s} cx={x} cy={cy} rx={15 * fs} ry={9.5 * fs} fill={c} opacity={o} />;
  };

  const ny = (ey + g.my) / 2 + 2 * fs;
  const nx = fx * 1.15;
  let nose: React.ReactNode = null;
  if (ch.nose.style === 'dot') nose = <ellipse cx={nx} cy={ny} rx={4.5 * fs} ry={3.6 * fs} fill={faceInk} />;
  if (ch.nose.style === 'button') nose = <circle cx={nx} cy={ny} r={8 * fs} fill={shade(skin, -0.12)} stroke={k.ow > 0 ? faceInk : 'none'} strokeWidth={3 * fs} />;
  if (ch.nose.style === 'line') {
    const dir = f < -0.1 ? -1 : 1;
    nose = <path d={`M ${nx} ${ny - 10 * fs} Q ${nx + dir * 7 * fs} ${ny + 2 * fs} ${nx} ${ny + 5 * fs}`} fill="none" stroke={faceInk} strokeWidth={4 * fs} strokeLinecap="round" />;
  }

  return (
    <g>
      {outfit.soot ? (
        <g fill={SOOT} opacity={0.32}>
          <ellipse cx={fx - 26 * rig.sx} cy={rig.Y(HEAD_TOP + 30)} rx={18 * fs} ry={9 * fs} />
          <ellipse cx={fx + 34 * rig.sx} cy={rig.Y(HEAD_BOT - 16)} rx={13 * fs} ry={7 * fs} />
        </g>
      ) : null}
      {ch.blush.on ? [-1, 1].map(blush) : null}
      {eye(L, 'l')}
      {eye(R, 'r')}
      {outfit.glasses ? (
        <g fill="rgba(255,255,255,0.18)" stroke={faceInk} strokeWidth={5 * fs}>
          <circle cx={L} cy={ey} r={Math.max(21 * fe, eh + 5 * fs)} />
          <circle cx={R} cy={ey} r={Math.max(21 * fe, eh + 5 * fs)} />
          <path d={`M ${L + Math.max(21 * fe, eh + 5 * fs)} ${ey} L ${R - Math.max(21 * fe, eh + 5 * fs)} ${ey}`} fill="none" />
        </g>
      ) : null}
      {ch.brows.style !== 'none' ? (
        <g stroke={faceInk} strokeWidth={bw * fs} strokeLinecap="round">
          <path d={`M ${L - (bl + 1) * fs} ${by + (lo - bL) * fs} L ${L + (bl - 1) * fs} ${by + (li - bL) * fs}`} />
          <path d={`M ${R - (bl - 1) * fs} ${by + (ri - bR) * fs} L ${R + (bl + 1) * fs} ${by + (ro - bR) * fs}`} />
        </g>
      ) : null}
      {nose}
      {outfit.monocle ? (
        <g>
          <circle cx={R} cy={ey} r={Math.max(23 * fe, eh + 6 * fs)} fill="rgba(255,255,255,0.22)" stroke={k.gold} strokeWidth={5 * fs} />
          <path d={`M ${R + 14 * fs} ${ey + 20 * fs} C ${R + 30 * fs} ${ey + 60 * fs}, ${R + 10 * fs} ${ey + 90 * fs}, ${R + 34 * fs} ${ey + 120 * fs}`} fill="none" stroke={k.gold} strokeWidth={3 * fs} strokeLinecap="round" />
        </g>
      ) : null}
    </g>
  );
};

/** The mouth, drawn round the origin and placed at (fx, my) at the face scale. */
const Mouth: React.FC<{pose: StickPose; g: FaceGeo; t: Theme}> = ({pose, g, t}) => {
  const expr = pose.expr ?? 'neutral';
  const style = t.character.mouth.style;
  const ink = g.faceInk;
  const talk = pose.talk ?? 0;
  const sw = 6.5;
  const line = (d: string, w = sw) => <path d={d} stroke={ink} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  const tongue = '#ff6b7d';
  let m: React.ReactNode;
  if (talk > 0.05 && expr !== 'laughing' && expr !== 'shocked') {
    m = <ellipse cx={0} cy={2} rx={11 + talk * 3} ry={3 + talk * 11} fill={ink} />;
  } else if (style === 'filled' && (expr === 'happy' || expr === 'neutral' || expr === 'calm' || expr === 'smug')) {
    const w = expr === 'happy' ? 17 : expr === 'smug' ? 14 : 13;
    const h = expr === 'happy' ? 17 : 10;
    const tilt = expr === 'smug' ? -10 : 0;
    m = (
      <g transform={`rotate(${tilt})`}>
        <path d={`M ${-w} -3 L ${w} -3 C ${w - 2} ${h}, ${-w + 2} ${h}, ${-w} -3 Z`} fill={ink} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
        <path d={`M ${-w * 0.45} ${h * 0.55} Q 0 ${h * 0.15} ${w * 0.45} ${h * 0.55} Q 0 ${h * 0.85} ${-w * 0.45} ${h * 0.55} Z`} fill={tongue} />
      </g>
    );
  } else {
    switch (expr) {
      case 'happy':
        m = line('M -15 -3 Q 0 13 15 -3');
        break;
      case 'smug':
        m = line('M -13 1 Q 4 8 18 -9');
        break;
      case 'shocked':
        m = <ellipse cx={0} cy={3} rx={11} ry={15} fill={ink} />;
        break;
      case 'laughing':
        m = (
          <g>
            <path d="M -22 -8 L 22 -8 C 20 20, -20 20, -22 -8 Z" fill={ink} stroke={ink} strokeWidth={4} strokeLinejoin="round" />
            <path d="M -11 9 Q 0 2 11 9 Q 0 15 -11 9 Z" fill={tongue} />
          </g>
        );
        break;
      case 'sad':
      case 'worried':
        m = line('M -13 5 Q 0 -7 13 5');
        break;
      case 'angry':
        m = line('M -14 4 Q 0 -4 14 4', 7);
        break;
      case 'deadpan':
        m = line('M -12 0 L 12 0');
        break;
      case 'calm':
        m = line('M -14 -2 Q 1 7 14 -3');
        break;
      default:
        m = line('M -12 -1 Q 0 6 12 -1');
    }
  }
  const s = g.fs * (style === 'small' ? 0.65 : 1);
  return <g transform={`translate(${g.fx} ${g.my}) scale(${s})`}>{m}</g>;
};

// ---------------------------------------------------------------- limbs, hands, shoes

/** Quadratic control point (the elbow / knee pull) for a limb from s to h with half-length len. */
const limbCtrl = (s: Pt, h: Pt, len: number, side: number, flip: number): Pt => {
  const dx = h.x - s.x;
  const dy = h.y - s.y;
  const d = Math.max(1e-3, Math.hypot(dx, dy));
  const half = Math.max(len, d / 2 + 0.01);
  const off = Math.sqrt(Math.max(0, half * half - (d / 2) * (d / 2)));
  let nx = -dy / d;
  let ny = dx / d;
  if (nx * side + ny * 0.5 < 0) {
    nx = -nx;
    ny = -ny;
  }
  return {x: (s.x + h.x) / 2 + nx * off * 1.15 * flip, y: (s.y + h.y) / 2 + ny * off * 1.15 * flip};
};

const qPoint = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y});

/** One limb (arm or leg) in the theme's limb style. */
const Limb: React.FC<{a: Pt; c: Pt; b: Pt; th: number; fill: string; k: Ink; style: Theme['character']['limbs']['style']}> = ({a, c, b, th, fill, k, style}) => {
  if (style === 'tapered') {
    const n = 14;
    const L: Pt[] = [];
    const R: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = qPoint(a, c, b, t);
      const t2 = Math.min(1, t + 0.01);
      const t1 = Math.max(0, t - 0.01);
      const p2 = qPoint(a, c, b, t2);
      const p1 = qPoint(a, c, b, t1);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const d = Math.max(1e-6, Math.hypot(dx, dy));
      const w = (th * (1.3 - 0.6 * t)) / 2;
      L.push({x: p.x - (dy / d) * w, y: p.y + (dx / d) * w});
      R.push({x: p.x + (dy / d) * w, y: p.y - (dx / d) * w});
    }
    const pts = [...L, ...R.reverse()];
    const d = `M ${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')} Z`;
    return <path d={d} fill={fill} stroke={k.ow > 0 ? k.ink : 'none'} strokeWidth={k.ow * 0.8} strokeLinejoin="round" />;
  }
  const d = `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`;
  const under = style === 'tube' ? k.ow > 0 : k.ow > 0 && fill.toLowerCase() !== k.ink.toLowerCase();
  return (
    <g fill="none" strokeLinecap="round">
      {under ? <path d={d} stroke={k.ink} strokeWidth={th + k.ow * 1.4} /> : null}
      <path d={d} stroke={fill} strokeWidth={th} />
    </g>
  );
};

const MITTEN = 'M -22 -2 C -24 -18, -8 -24, 6 -20 C 18 -16, 24 -6, 22 6 C 20 18, 6 24, -6 22 C -18 20, -22 10, -22 -2 Z';

/** A hand in the theme's hand style at h, pointing along `angle` (degrees, from the elbow to the hand). */
const HandShape: React.FC<{h: Pt; angle: number; side: number; fill: string; k: Ink; t: Theme; gloved: boolean}> = ({h, angle, side, fill, k, t, gloved}) => {
  const hs = t.character.hands;
  const stroke = k.ow > 0 ? k.ink : 'none';
  if (hs.style === 'mitten') {
    const s = 0.82 * hs.size;
    return (
      <g transform={`translate(${h.x} ${h.y}) rotate(${angle}) scale(${s} ${s * side})`}>
        <path d={MITTEN} fill={fill} stroke={stroke} strokeWidth={k.ow / s} strokeLinejoin="round" />
        <ellipse cx={4} cy={-20} rx={9} ry={11} transform="rotate(-25 4 -20)" fill={fill} stroke={stroke} strokeWidth={k.ow / s} />
        {gloved || k.ow > 0 ? <path d="M -14 -8 C -10 -14, -2 -16, 4 -14" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={4} fill="none" strokeLinecap="round" /> : null}
      </g>
    );
  }
  const r = (hs.style === 'small' ? 11 : 16) * hs.size;
  return (
    <g>
      <circle cx={h.x} cy={h.y} r={r} fill={fill} stroke={stroke} strokeWidth={k.ow} />
      {gloved ? <path d={`M ${h.x - r * 0.5} ${h.y - r * 0.38} Q ${h.x - r * 0.25} ${h.y - r * 0.7} ${h.x + r * 0.12} ${h.y - r * 0.7}`} fill="none" stroke="#fff" strokeOpacity={0.9} strokeWidth={3.5} strokeLinecap="round" /> : null}
    </g>
  );
};

/** A shoe at the foot point; toes point toward `dir` (-1 left, 1 right). */
const Shoe: React.FC<{x: number; y: number; dir: number; fill: string; k: Ink; t: Theme}> = ({x, y, dir, fill, k, t}) => {
  const stroke = k.ow > 0 ? k.ink : 'none';
  const sw = k.ow;
  switch (t.character.shoes.style) {
    case 'boot':
      return (
        <path
          d={`M ${x - dir * 13} ${y - 26} L ${x + dir * 9} ${y - 26} L ${x + dir * 11} ${y - 10} C ${x + dir * 26} ${y - 9}, ${x + dir * 28} ${y + 10}, ${x + dir * 16} ${y + 11} L ${x - dir * 15} ${y + 11} C ${x - dir * 18} ${y + 11}, ${x - dir * 16} ${y - 20}, ${x - dir * 13} ${y - 26} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
      );
    case 'pointy':
      return <path d={`M ${x - dir * 16} ${y - 8} C ${x - dir * 18} ${y + 12}, ${x + dir * 6} ${y + 12}, ${x + dir * 34} ${y + 4} C ${x + dir * 14} ${y - 6}, ${x} ${y - 12}, ${x - dir * 16} ${y - 8} Z`} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />;
    case 'round':
      return <ellipse cx={x + dir * 5} cy={y - 1} rx={17} ry={14} fill={fill} stroke={stroke} strokeWidth={sw} />;
    default:
      return <ellipse cx={x + dir * 3} cy={y + 1} rx={21} ry={11.5} fill={fill} stroke={stroke} strokeWidth={sw} />;
  }
};

// ---------------------------------------------------------------- figure

export type StickProps = {
  id: string;
  outfit: Outfit;
  pose?: StickPose;
  placement: Pick<Placement, 'x' | 'y' | 'k'>;
  /** screen-space y below which the body (not the arms) is hidden */
  clipBelowY?: number;
  /** draw only the hands and what they hold (close-ups) */
  handsOnly?: boolean;
};

const inkFor = (t: Theme, scale: number, torso: Theme['character']['torso']['shape'], shadeTorso: React.ReactNode = null): Ink => {
  const ow = t.character.outline.width;
  const k = ow > 0 ? Math.min(1.5, Math.max(0.6, ow / 7)) : 0.55;
  return {
    ink: color(t.character.outline.color, t),
    ow: ow / scale,
    d: (n: number) => (n * k) / scale,
    font: themeFontFamily(t),
    gold: t.palette.highlight,
    red: t.palette.rival1,
    torso,
    shadeTorso,
  };
};

export const StickFigure: React.FC<StickProps> = ({id, outfit: rawOutfit, pose = {}, placement, clipBelowY, handsOnly}) => {
  const t = useTheme();
  const ch = t.character;
  const rig = rigFor(t);
  const outfit = resolveOutfit(rawOutfit, t);
  const skin = resolveSkin(t, outfit.skin);
  const K = inkFor(t, 1, ch.torso.shape);
  const st = pose.stretch ?? 1;
  const sqx = Math.pow(st, -0.6);
  const sc = pose.scale ?? 1;
  const f = pose.facing ?? 0;
  const lift = pose.lift ?? 0;
  const lean = pose.lean ?? 0;
  const headClip = `head-${id}`;
  const refClip = `headref-${id}`;
  const hatClip = `headhat-${id}`;
  const torsoClip = `torso-${id}`;
  const occ = `occ-${id}`;
  const shoes = outfit.shoes ?? ch.shoes.color;
  const sleeve = outfit.top.style === 'singlet' ? skin : outfit.top.color;
  const {bottom: torsoBottom, flare} = topShape(outfit.top.style);
  const shadowTint = t.palette.shadow;
  const strength = ch.shading.strength;

  // limb colours
  const lc = ch.limbs.color;
  const longTop = outfit.top.style === 'dress' || outfit.top.style === 'robe';
  const armFill = lc === 'outline' ? K.ink : lc === 'skin' ? skin : lc === 'clothes' ? sleeve : color(lc, t);
  const legFill = lc === 'outline' ? K.ink : lc === 'skin' ? skin : lc === 'clothes' ? outfit.legs ?? (longTop ? skin : ch.limbs.trousers) : color(lc, t);
  const handFill = outfit.gloves ?? (ch.hands.color === 'skin' ? skin : color(ch.hands.color, t));

  // shading of the torso (torso reference space)
  const tScale = Math.sqrt(rig.tsx * rig.tsy);
  const shadeTorso =
    ch.shading.style === 'strip' ? (
      <rect x={20} y={TORSO_TOP - 10} width={60} height={200} fill={shadowTint} opacity={0.22 * strength} />
    ) : ch.shading.style === 'twoTone' ? (
      <g>
        <ellipse cx={46} cy={TORSO_BOT + 10} rx={70} ry={80} fill={shadowTint} opacity={0.2 * strength} />
        <ellipse cx={-24} cy={TORSO_TOP + 22} rx={22} ry={16} fill="#ffffff" opacity={0.22 * strength} />
      </g>
    ) : null;
  const kTorso = inkFor(t, tScale, ch.torso.shape, shadeTorso);
  const kRef = inkFor(t, rig.fs, ch.torso.shape);
  const kHat = inkFor(t, rig.hs, ch.torso.shape);

  // The body group is leaned / stretched; hands are given in un-transformed su so they can hit exact world
  // targets. Convert shoulder positions out of body space to draw the arms.
  const toOuter = (p: Pt): Pt => {
    const q = rot({x: p.x * sqx * sc, y: p.y * st * sc}, lean);
    return {x: q.x, y: q.y - lift};
  };
  const shoulders: [Pt, Pt] = [toOuter({x: -rig.shoulderX + f * 6, y: rig.shoulderY}), toOuter({x: rig.shoulderX + f * 6, y: rig.shoulderY})];
  const rest: [StickHand, StickHand] = [
    {x: shoulders[0].x - 0.42 * rig.arm, y: shoulders[0].y + 1.75 * rig.arm},
    {x: shoulders[1].x + 0.42 * rig.arm, y: shoulders[1].y + 1.75 * rig.arm},
  ];
  const hands = [pose.hands?.[0] ?? rest[0], pose.hands?.[1] ?? rest[1]];

  // A raised arm would cut across the face, so its line is drawn behind the head; the hand stays on top.
  const raised = (i: number) => hands[i].y < rig.headBot * st * sc - lift + 14;
  const ctrlOf = (i: number) => limbCtrl(shoulders[i], hands[i], rig.arm, i === 0 ? -1 : 1, hands[i].bend ?? 1);
  const armLine = (i: number) => {
    const h = hands[i];
    const s0 = shoulders[i];
    const c = ctrlOf(i);
    const line = <Limb key={`line${i}`} a={s0} c={c} b={h} th={rig.limb} fill={armFill} k={K} style={ch.limbs.style} />;
    if (!(outfit.armband && i === 0)) return line;
    const tt = 0.3;
    const p = qPoint(s0, c, h, tt);
    const d = {x: 2 * (1 - tt) * (c.x - s0.x) + 2 * tt * (h.x - c.x), y: 2 * (1 - tt) * (c.y - s0.y) + 2 * tt * (h.y - c.y)};
    const ang = (Math.atan2(d.y, d.x) * 180) / Math.PI;
    const bw = Math.max(18, rig.limb * 1.5);
    return (
      <g key={`line${i}`}>
        {line}
        <rect x={p.x - bw / 2} y={p.y - 14} width={bw} height={28} rx={5} fill={outfit.armband} stroke={K.ink} strokeWidth={K.d(4.5)} transform={`rotate(${ang + 90} ${p.x} ${p.y})`} />
      </g>
    );
  };
  const handOf = (i: number) => {
    const h = hands[i];
    const P = h.holds ? PROP[h.holds] : null;
    const ps = h.propScale ?? PROP_SCALE;
    const c = ctrlOf(i);
    const ang = (Math.atan2(h.y - c.y, h.x - c.x) * 180) / Math.PI;
    return (
      <g key={`hand${i}`}>
        <g transform={`translate(${h.x} ${h.y}) rotate(${h.angle ?? 0}) scale(${(h.flip ? -1 : 1) * ps} ${ps})`}>{P ? <P /> : h.draw ?? null}</g>
        {outfit.cuffs
          ? (() => {
              const s = shoulders[i];
              const d = Math.max(1, Math.hypot(s.x - h.x, s.y - h.y));
              return <circle cx={h.x + ((s.x - h.x) / d) * 11} cy={h.y + ((s.y - h.y) / d) * 11} r={14} fill={outfit.cuffs} stroke={K.ink} strokeWidth={Math.max(3, K.ow * 0.7)} />;
            })()
          : null}
        <HandShape h={h} angle={ang} side={i === 0 ? -1 : 1} fill={handFill} k={K} t={t} gloved={!!outfit.gloves || ch.hands.color !== 'skin'} />
      </g>
    );
  };
  const shown = (i: number) => !(handsOnly && !pose.hands?.[i]);

  const feet = pose.feet ?? [{}, {}];
  const leg = (i: number) => {
    const side = i === 0 ? -1 : 1;
    const hip = {x: side * rig.hipX, y: rig.hipY};
    // un-stretch the feet so they stay on the ground while the body squashes
    const foot = {x: side * rig.footX + (feet[i].dx ?? 0) + f * 5, y: (rig.footY - (feet[i].up ?? 0)) / st};
    const knee = {x: (hip.x + foot.x) / 2 + side * 5 + f * 7, y: (hip.y + foot.y) / 2};
    const dir = Math.abs(f) > 0.25 ? Math.sign(f) : side;
    return (
      <g key={`leg${i}`}>
        <Limb a={hip} c={knee} b={foot} th={rig.limb * (ch.limbs.style === 'tapered' ? 1.15 : 1)} fill={legFill} k={K} style={ch.limbs.style} />
        {outfit.pads ? (
          <g strokeLinecap="round">
            <path d={`M ${knee.x - side * 2} ${knee.y - 6} L ${foot.x} ${foot.y - 14}`} stroke={K.ink} strokeWidth={28 + K.ow * 1.6} />
            <path d={`M ${knee.x - side * 2} ${knee.y - 6} L ${foot.x} ${foot.y - 14}`} stroke={outfit.pads} strokeWidth={28} />
          </g>
        ) : null}
        <Shoe x={foot.x + f * 9} y={foot.y} dir={dir} fill={shoes} k={K} t={t} />
      </g>
    );
  };

  const hx = (pose.headX ?? 0) + f * 7;
  const hy = pose.headY ?? 0;
  const tilt = pose.headTilt ?? 0;
  const earNear = f >= 0 ? -1 : 1;
  const g = faceGeo(rig, pose, outfit, t);
  const earY = rig.Y(HEAD_CY + 8);
  const earX = rig.halfAt(earY);
  const fsr = rig.fs;
  const ear = (s: number) => {
    if (ch.ears.style === 'none') return null;
    if (Math.abs(f) > 0.55 && s !== earNear) return null;
    const x = s * (earX + 2 * fsr) - f * 10 * rig.sx;
    const inner = ch.blush.on ? ch.blush.color : shade(skin, -0.15);
    const stroke = K.ow > 0 ? K.ink : 'none';
    if (ch.ears.style === 'pointy') {
      const d = `M ${x - s * 8 * fsr} ${earY - 16 * fsr} L ${x + s * 26 * fsr} ${earY - 30 * fsr} L ${x + s * 4 * fsr} ${earY + 16 * fsr} Z`;
      return <path key={s} d={d} fill={skin} stroke={stroke} strokeWidth={K.ow} strokeLinejoin="round" />;
    }
    const r = (ch.ears.style === 'small' ? 12 : 18) * fsr;
    return (
      <g key={s}>
        <circle cx={x + s * 2 * fsr} cy={earY} r={r} fill={skin} stroke={stroke} strokeWidth={K.ow} />
        <circle cx={x + s * 2 * fsr} cy={earY} r={r * 0.45} fill={inner} opacity={0.4} />
      </g>
    );
  };

  const shadeHead =
    ch.shading.style === 'strip' ? (
      <rect x={rig.headW / 2 - 34 * rig.sx} y={rig.headTop - 10} width={60} height={rig.headH + 20} fill={shadowTint} opacity={0.16 * strength} />
    ) : ch.shading.style === 'twoTone' ? (
      <g>
        <ellipse cx={rig.headW * 0.34} cy={rig.headCY + rig.headH * 0.3} rx={rig.headW * 0.62} ry={rig.headH * 0.6} fill={shadowTint} opacity={0.16 * strength} />
        <ellipse cx={-rig.headW * 0.22} cy={rig.headTop + rig.headH * 0.24} rx={rig.headW * 0.16} ry={rig.headH * 0.1} fill="#ffffff" opacity={0.3 * strength} />
      </g>
    ) : null;

  const head = (
    <g transform={`translate(${hx} ${hy}) rotate(${tilt} 0 ${rig.headBot})`}>
      {outfit.hair ? (
        <g transform={rig.refHead}>
          <Hair hair={outfit.hair} clip={refClip} back facing={f} k={kRef} />
        </g>
      ) : null}
      {[-1, 1].map(ear)}
      {outfit.earPencil && f > -0.55 ? (
        <g transform={`translate(${earX + 2 - f * 10} ${earY - 22 * fsr}) rotate(-62) scale(${fsr})`} stroke={K.ink} strokeWidth={K.d(4)} strokeLinejoin="round">
          <rect x={-40} y={-6} width={9} height={12} rx={3} fill="#ff8fb1" />
          <rect x={-32} y={-6} width={58} height={12} fill="#ffd23f" />
          <path d="M 26 -6 L 42 0 L 26 6 Z" fill="#f3d9a8" />
        </g>
      ) : null}
      <path d={rig.headPath} fill={skin} />
      <g clipPath={`url(#${headClip})`}>{shadeHead}</g>
      <FaceUpper pose={pose} skin={skin} outfit={outfit} rig={rig} g={g} k={K} t={t} />
      <g transform={rig.refHead}>
        {outfit.hair ? <Hair hair={outfit.hair} clip={refClip} facing={f} k={kRef} /> : null}
        <FacialHair outfit={outfit} facing={f} k={kRef} />
      </g>
      <Mouth pose={pose} g={g} t={t} />
      {K.ow > 0 ? <path d={rig.headPath} fill="none" stroke={K.ink} strokeWidth={K.ow} strokeLinejoin="round" /> : null}
      {outfit.hat ? (
        <g transform={rig.hatSpace}>
          <Hat hat={outfit.hat} facing={f} clip={hatClip} k={kHat} />
        </g>
      ) : null}
    </g>
  );

  const capR = Math.max(13, rig.limb * 0.8);
  const body = (
    <g transform={`translate(0 ${-lift}) rotate(${lean}) scale(${sqx * sc} ${st * sc})`}>
      {leg(0)}
      {leg(1)}
      {outfit.shorts ? (
        <path
          d={`M ${-40 * rig.tsx} ${rig.torsoBot - 10} L ${40 * rig.tsx} ${rig.torsoBot - 10} L ${46 * rig.tsx} ${rig.hipY + rig.legLen * 0.42} L ${6} ${rig.hipY + rig.legLen * 0.44} L 0 ${rig.hipY + rig.legLen * 0.3} L ${-6} ${rig.hipY + rig.legLen * 0.44} L ${-46 * rig.tsx} ${rig.hipY + rig.legLen * 0.42} Z`}
          fill={outfit.shorts}
          stroke={K.ow > 0 ? K.ink : 'none'}
          strokeWidth={K.ow * 0.85}
          strokeLinejoin="round"
        />
      ) : null}
      <g transform={`translate(${f * 4} 0)`}>
        {/* sleeve caps under the top: they round the shoulder where the arm leaves it */}
        <circle cx={-rig.shoulderX - 2} cy={rig.shoulderY + 2} r={capR} fill={sleeve} stroke={K.ow > 0 ? K.ink : 'none'} strokeWidth={Math.max(2, K.ow * 0.7)} />
        <circle cx={rig.shoulderX + 2} cy={rig.shoulderY + 2} r={capR} fill={sleeve} stroke={K.ow > 0 ? K.ink : 'none'} strokeWidth={Math.max(2, K.ow * 0.7)} />
        <g transform={rig.torsoSpace}>
          <Top outfit={outfit} clip={torsoClip} skin={skin} k={kTorso} />
        </g>
        {outfit.top.style === 'dresscoat' ? (
          <g transform={rig.torsoSpace}>
            <Epaulettes gold={outfit.top.accent ?? t.palette.highlight} k={kTorso} />
          </g>
        ) : null}
      </g>
      {head}
    </g>
  );

  const localClipY = clipBelowY === undefined ? undefined : (clipBelowY - placement.y) / placement.k;
  // <Actor occlude="body">: occluder shapes (frame px) hide the body, not the arms
  const bodyOcc = useBodyOcclusion();
  const bodyMask = bodyOcc && bodyOcc.length ? `bocc-${id}` : undefined;
  const bodyEl = bodyMask ? <g mask={`url(#${bodyMask})`}>{body}</g> : body;
  // <Actor handsBehind>: solids that hands marked `into` reach behind
  const handOcc = useHandOcclusion();
  const handMask = handOcc && handOcc.length ? `hocc-${id}` : undefined;
  const intoMask = (i: number, el: React.ReactNode) => (handMask && hands[i].into && el ? <g key={`into${i}`} mask={`url(#${handMask})`}>{el}</g> : el);
  return (
    <g transform={`translate(${placement.x} ${placement.y}) scale(${placement.k})`}>
      <defs>
        <clipPath id={headClip}>
          <path d={rig.headPath} />
        </clipPath>
        <clipPath id={refClip}>
          <path d={rig.headPathRef} />
        </clipPath>
        <clipPath id={hatClip}>
          <path d={rig.headPathHat} />
        </clipPath>
        <clipPath id={torsoClip}>
          <path d={torsoPath(torsoBottom, flare, ch.torso.shape)} />
        </clipPath>
        {localClipY !== undefined ? (
          <clipPath id={occ}>
            <rect x={-2000} y={-4000} width={4000} height={4000 + localClipY} />
          </clipPath>
        ) : null}
        {bodyMask && bodyOcc ? (
          <HoleMask id={bodyMask} polys={bodyOcc.map((poly) => poly.map((q) => ({x: (q.x - placement.x) / placement.k, y: (q.y - placement.y) / placement.k})))} />
        ) : null}
        {handMask && handOcc ? (
          <HoleMask id={handMask} polys={handOcc.map((poly) => poly.map((q) => ({x: (q.x - placement.x) / placement.k, y: (q.y - placement.y) / placement.k})))} />
        ) : null}
      </defs>
      {[0, 1].map((i) => intoMask(i, shown(i) && !handsOnly && (hands[i].behind || raised(i)) ? armLine(i) : null))}
      {[0, 1].map((i) => intoMask(i, shown(i) && hands[i].behind ? handOf(i) : null))}
      {handsOnly ? null : <g clipPath={localClipY !== undefined ? `url(#${occ})` : undefined}>{bodyEl}</g>}
      {[0, 1].map((i) => intoMask(i, shown(i) && !handsOnly && !hands[i].behind && !raised(i) ? armLine(i) : null))}
      {[0, 1].map((i) => intoMask(i, shown(i) && !hands[i].behind ? handOf(i) : null))}
    </g>
  );
};

/** Invisible 3D stand-in so a stick casts a real shadow in the set, plus a soft contact blob. */
export const StickShadow: React.FC<{anchor: V3; height: number; lift?: number; blob?: number}> = ({anchor, height, lift = 0, blob = 0.5}) => {
  const rig = rigFor(currentTheme());
  const u = height / STICK_H;
  const headGeom = useMemo(() => new THREE.SphereGeometry((rig.headW / 2) * u * 0.95, 16, 12), [u, rig.headW]);
  const bodyGeom = useMemo(() => new THREE.CapsuleGeometry(rig.torsoHalf * 0.8 * u, Math.max(0.01, (-rig.torsoTop - 30) * u), 4, 10), [u, rig.torsoHalf, rig.torsoTop]);
  const up = lift * u;
  const mat = <meshBasicMaterial colorWrite={false} depthWrite={false} />;
  return (
    <group>
      <mesh geometry={headGeom} position={[anchor[0], anchor[1] + -rig.headCY * u + up, anchor[2]]} castShadow>
        {mat}
      </mesh>
      <mesh geometry={bodyGeom} position={[anchor[0], anchor[1] + (-rig.torsoTop / 2 + 8) * u + up, anchor[2]]} castShadow>
        {mat}
      </mesh>
      <ContactShadow pos={anchor} w={height * 0.62 * (1 - Math.min(0.5, up / height))} d={height * 0.3} opacity={blob * (1 - Math.min(0.6, up / height))} />
    </group>
  );
};
