import React from 'react';
import {AbsoluteFill} from 'remotion';
import {useFrameSize} from './frame';
import {Pt} from './placement';
import {currentTheme, ink, shade} from '../theme';

/**
 * Hand props: small SVG drawings a character holds (StickHand.holds = 'teacup'). Each is drawn in "prop units"
 * with the grip at the origin and the business end along +x (angle rotates it, flip mirrors it). Lines take
 * the theme's outline colour; their weight follows the theme's outline width (a thin line when it is 0).
 *
 * Add a prop: draw a React.FC here in the same convention, add its name to PropType and PROP.
 */

/** Line weight for props: follows the character outline, never thinner than 2.5. */
const po = () => {
  const w = currentTheme().character.outline.width;
  return w > 0 ? Math.max(3, w * 0.85) : 2.5;
};

export type PropType =
  | 'hammer' | 'teacup' | 'cloth' | 'ball' | 'banknote' | 'coin' | 'flatbrush' | 'finebrush' | 'magnifier' | 'spanner'
  | 'whistle' | 'clipboard' | 'cane' | 'ledger' | 'rolledplan' | 'briefcase' | 'newspaper' | 'stopwatch' | 'pencil' | 'stamp'
  | 'shovel' | 'trowel' | 'scissors' | 'handmirror' | 'lantern' | 'egg' | 'fryingpan' | 'medal' | 'brick' | 'chalk'
  | 'paperfan' | 'dandelion' | 'wateringcan' | 'paperbag'
  | 'spoon' | 'whisk' | 'mug' | 'thermometer' | 'phone' | 'book' | 'jar' | 'flask' | 'paperplane';

/** Point on the hammer's striking face in hand space (before rotation / flip). */
export const HAMMER_STRIKE: Pt = {x: 82, y: 27};

const Hammer: React.FC = () => (
  <g strokeLinejoin="round" stroke={ink()} strokeWidth={po()}>
    <rect x={-10} y={-6} width={86} height={12} rx={6} fill="#c98a4b" />
    <rect x={70} y={-26} width={24} height={53} rx={7} fill="#9aa6bb" />
    <rect x={70} y={16} width={24} height={11} rx={4} fill="#6b7790" />
    <rect x={75} y={-21} width={5} height={32} rx={2.5} fill="#ffffff" stroke="none" opacity={0.55} />
  </g>
);

const Teacup: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <ellipse cx={8} cy={-6} rx={46} ry={9} fill="#f4efe6" />
    <path d="M 34 -40 C 56 -42, 56 -16, 30 -16" fill="none" />
    <path d="M -22 -54 L 38 -54 C 36 -26, 26 -12, 8 -12 C -10 -12, -20 -26, -22 -54 Z" fill="#f4efe6" />
    <ellipse cx={8} cy={-54} rx={30} ry={7} fill="#9b5a2e" />
    <path d="M -6 -40 L 22 -40" stroke="#2f6fe0" strokeWidth={6} />
  </g>
);

const Cloth: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() / 0.6} strokeLinejoin="round" transform="scale(0.6)">
    <path d="M -6 -18 C 30 -30, 56 -10, 70 -26 C 80 4, 64 28, 74 50 C 44 40, 20 58, -2 42 C 8 22, -14 6, -6 -18 Z" fill="#ff6b3d" />
    <path d="M 20 -12 C 30 6, 22 24, 32 38" fill="none" stroke="#c94a24" strokeWidth={6} />
  </g>
);

const Ball2D: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()}>
    <circle cx={16} cy={-6} r={18} fill="#fbfbf7" />
  </g>
);

/** Banknote held by one short edge, flapping out along +x. */

const Banknote: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -6 -22 L 74 -28 C 80 -10, 78 10, 82 26 L 2 30 C 6 12, -2 -6, -6 -22 Z" fill="#7fd68a" />
    <ellipse cx={38} cy={1} rx={14} ry={15} fill="#bff0c4" strokeWidth={5} />
    <path d="M 38 -8 L 38 10" strokeWidth={5} strokeLinecap="round" />
    <path d="M 8 -16 L 20 -17" strokeWidth={4} strokeLinecap="round" />
    <path d="M 58 18 L 70 17" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** A gold coin pinched in the mitten. */

const CoinProp: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()}>
    <circle cx={22} cy={-10} r={17} fill="#ffc93a" />
    <circle cx={22} cy={-10} r={9} fill="none" stroke="#e0a321" strokeWidth={4} />
    <path d="M 13 -19 A 12 12 0 0 1 22 -23" fill="none" stroke="#fff6d0" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Wide flat house-painter's brush, black paint on the bristles. Handle in the hand, bristles along +x. */

const FlatBrush: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -22 -9 L 52 -8 C 58 -8, 60 -4, 60 0 C 60 4, 58 8, 52 8 L -22 9 C -30 9, -32 -9, -22 -9 Z" fill="#c98a4b" />
    <rect x={58} y={-20} width={20} height={40} rx={4} fill="#b8c0cc" />
    <path d="M 76 -24 L 104 -26 C 112 -26, 114 26, 104 26 L 76 24 Z" fill="#e9d2a2" />
    <path d="M 90 -25.5 L 104 -26 C 112 -26, 114 26, 104 26 L 90 25.5 C 94 10, 94 -10, 90 -25.5 Z" fill="#1b1d26" />
    <path d="M 108 14 C 116 16, 118 26, 112 34 C 106 28, 104 20, 108 14 Z" fill="#1b1d26" strokeWidth={4} />
    <path d="M 62 -14 L 62 12" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={4} strokeLinecap="round" />
    <path d="M -14 -3 L 40 -3" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Thin artist's brush with a black tip. */

const FineBrush: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round" strokeLinecap="round">
    <path d="M -24 -4 L 70 -3 L 70 3 L -24 4 Z" fill="#e8405a" />
    <rect x={68} y={-6} width={16} height={12} rx={2} fill="#b8c0cc" />
    <path d="M 84 -6 C 98 -6, 108 -2, 116 0 C 108 2, 98 6, 84 6 Z" fill="#1b1d26" />
  </g>
);

/** Round brass magnifying glass, handle in the hand, lens along +x. */

const Magnifier: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-20} y={-8} width={58} height={16} rx={8} fill="#8a5530" />
    <circle cx={74} cy={0} r={36} fill="#cfe8ff" fillOpacity={0.55} />
    <circle cx={74} cy={0} r={36} fill="none" stroke="#ffc93a" strokeWidth={10} />
    <circle cx={74} cy={0} r={41} fill="none" />
    <circle cx={74} cy={0} r={31} fill="none" strokeWidth={3} />
    <path d="M 56 -14 C 60 -22, 68 -26, 76 -26" fill="none" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" />
  </g>
);

/** Open-ended spanner: grey shaft, open jaw at +x. */

const Spanner: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -18 -7 L 66 -7 C 70 -16, 80 -24, 92 -24 L 112 -24 L 100 -10 L 100 10 L 112 24 L 92 24 C 80 24, 70 16, 66 7 L -18 7 C -26 7, -26 -7, -18 -7 Z" fill="#9aa6bb" />
    <circle cx={-10} cy={0} r={4} fill="#6b7790" strokeWidth={3} />
    <path d="M 0 -2 L 56 -2" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Sports whistle held at the mouthpiece. */

const Whistle: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round">
    <rect x={-4} y={-10} width={36} height={16} rx={5} fill="#c3c8ce" />
    <circle cx={30} cy={2} r={14} fill="#c3c8ce" />
    <rect x={8} y={-13} width={9} height={6} rx={2} fill={ink()} strokeWidth={2} />
    <path d="M 2 -5 L 20 -5" stroke="#fff" strokeOpacity={0.8} strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Clipboard held by its lower edge, board standing up at +x. */

const Clipboard: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-6} y={-104} width={78} height={108} rx={6} fill="#c98a4b" />
    <rect x={2} y={-90} width={62} height={86} rx={2} fill="#fbfbf5" strokeWidth={4} />
    <g stroke="#9aa6bb" strokeWidth={4} strokeLinecap="round">
      <path d="M 12 -70 L 54 -70 M 12 -56 L 50 -56 M 12 -42 L 54 -42 M 12 -28 L 40 -28" />
    </g>
    <rect x={20} y={-112} width={26} height={16} rx={4} fill="#b8c0cc" />
    <path d="M 24 -107 L 40 -107" stroke="#fff" strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Walking cane, hip high on a stick: gold knob in the hand, dark shaft along +x, silver tip. */

const Cane: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={0} y={-6} width={74} height={12} rx={6} fill="#5a3a22" />
    <rect x={68} y={-7} width={12} height={14} rx={4} fill="#c3c8ce" />
    <circle cx={-6} cy={0} r={14} fill="#ffc93a" />
    <path d="M -14 -6 Q -10 -12 -3 -12" fill="none" stroke="#fff6d0" strokeWidth={4} strokeLinecap="round" />
    <path d="M 16 -2 L 58 -2" stroke="#ffffff" strokeOpacity={0.25} strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Thick bound ledger, held by its spine end; cover green, page block cream. */

const Ledger: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-8} y={-40} width={96} height={56} rx={6} fill="#2f6b4f" />
    <rect x={-2} y={10} width={84} height={10} rx={3} fill="#f3ead6" strokeWidth={4} />
    <rect x={-8} y={-40} width={16} height={56} rx={5} fill="#7a3a1a" strokeWidth={4} />
    <rect x={30} y={-26} width={40} height={18} rx={3} fill="#f3ead6" strokeWidth={4} />
    <path d="M 16 -32 L 80 -32" stroke="#fff" strokeOpacity={0.3} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Rolled plan: a long paper roll along +x with a red tie and a spiral end. */

const RolledPlan: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-30} y={-14} width={142} height={28} rx={14} fill="#dfeaf5" />
    <ellipse cx={112} cy={0} rx={8} ry={14} fill="#c9dbee" />
    <path d="M 112 0 m -3 -6 a 4 6 0 1 1 0 10" fill="none" strokeWidth={3} />
    <rect x={40} y={-16} width={14} height={32} rx={3} fill="#e8405a" strokeWidth={4} />
    <path d="M -18 -6 L 32 -6 M 62 -6 L 98 -6" stroke="#fff" strokeOpacity={0.8} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Leather briefcase hanging from its handle (handle at the origin, case below). */

const Briefcase: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -14 12 L -14 0 C -14 -9, 14 -9, 14 0 L 14 12" fill="none" strokeWidth={9} />
    <path d="M -14 12 L -14 0 C -14 -9, 14 -9, 14 0 L 14 12" fill="none" stroke="#5a3a22" strokeWidth={4} />
    <rect x={-44} y={10} width={88} height={60} rx={9} fill="#8a5530" />
    <path d="M -44 30 L 44 30" strokeWidth={4} />
    <rect x={-8} y={23} width={16} height={13} rx={3} fill="#ffc93a" strokeWidth={4} />
    <path d="M -34 19 L 20 19" stroke="#fff" strokeOpacity={0.3} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Folded broadsheet held by its left edge: masthead bar, a photo box, text lines. */

const Newspaper: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -4 -74 L 116 -70 L 112 64 L 0 60 Z" fill="#efeadf" />
    <path d="M 8 -60 L 104 -57" stroke={ink()} strokeWidth={9} strokeLinecap="round" />
    <rect x={10} y={-42} width={50} height={40} fill="#c9ced8" strokeWidth={4} />
    <g stroke="#9aa1ad" strokeWidth={4} strokeLinecap="round">
      <path d="M 70 -38 L 102 -37 M 70 -24 L 100 -23 M 70 -10 L 102 -9 M 10 10 L 102 12 M 10 24 L 100 26 M 10 38 L 96 40" />
    </g>
    <path d="M 56 -72 L 52 62" stroke="#d6d0c2" strokeWidth={3} />
  </g>
);

/** Silver stopwatch held in the palm: crown on top, white face, one hand. */

const Stopwatch: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={18} y={-44} width={12} height={10} rx={3} fill="#c3c8ce" strokeWidth={4} />
    <circle cx={24} cy={-8} r={27} fill="#c3c8ce" />
    <circle cx={24} cy={-8} r={19} fill="#fbfbf5" strokeWidth={4} />
    <path d="M 24 -8 L 24 -22" strokeWidth={4} strokeLinecap="round" />
    <path d="M 24 -24 L 24 -21 M 38 -8 L 35 -8 M 10 -8 L 13 -8 M 24 6 L 24 3" strokeWidth={3} strokeLinecap="round" />
    <path d="M 6 -22 Q 12 -32 22 -34" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Fat yellow pencil, eraser end in the hand, point at +x. */

const Pencil: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round">
    <rect x={-18} y={-7} width={12} height={14} rx={4} fill="#ff8fb1" />
    <rect x={-7} y={-7} width={8} height={14} fill="#b8c0cc" />
    <rect x={1} y={-7} width={70} height={14} fill="#ffd23f" />
    <path d="M 71 -7 L 92 0 L 71 7 Z" fill="#f3d9a8" />
    <path d="M 85 -2.3 L 92 0 L 85 2.3 Z" fill={ink()} strokeWidth={2} />
    <path d="M 6 -2 L 64 -2" stroke="#fff" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Rubber stamp: wooden knob in the hand, red rubber face at +x (angle 90 stamps down). */

const Stamp: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <circle cx={-4} cy={0} r={16} fill="#c98a4b" />
    <rect x={8} y={-7} width={30} height={14} fill="#c98a4b" />
    <rect x={36} y={-30} width={20} height={60} rx={4} fill="#8a5530" />
    <rect x={55} y={-28} width={9} height={56} rx={2} fill="#e8405a" strokeWidth={4} />
    <path d="M -12 -6 Q -8 -12 0 -12" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Coal shovel: long haft along +x, flat steel blade at the end. */

const Shovel: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-20} y={-6} width={170} height={12} rx={6} fill="#c98a4b" />
    <path d="M 144 -12 L 160 -12 L 160 -30 C 186 -32, 210 -26, 222 -16 L 222 16 C 210 26, 186 32, 160 30 L 160 12 L 144 12 Z" fill="#6b7790" />
    <path d="M 168 -20 L 210 -14" stroke="#fff" strokeOpacity={0.4} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Bricklayer's trowel: wooden handle, bent neck, pointed steel blade. */

const Trowel: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-18} y={-8} width={44} height={16} rx={8} fill="#c98a4b" />
    <path d="M 26 0 L 38 0 L 40 14" fill="none" strokeWidth={po() + 2} />
    <path d="M 32 14 L 100 6 L 112 20 L 36 26 Z" fill="#b8c0cc" />
    <path d="M 44 18 L 96 12" stroke="#fff" strokeOpacity={0.6} strokeWidth={3.5} strokeLinecap="round" />
  </g>
);

/** Scissors held by the loops, blades at +x (open). */

const Scissors: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round">
    <path d="M 20 -4 L 84 -22 L 86 -16 L 24 4 Z" fill="#c3c8ce" />
    <path d="M 20 4 L 84 22 L 86 16 L 24 -4 Z" fill="#c3c8ce" />
    <circle cx={4} cy={-12} r={11} fill="none" stroke="#e8405a" strokeWidth={7} />
    <circle cx={4} cy={12} r={11} fill="none" stroke="#e8405a" strokeWidth={7} />
    <circle cx={24} cy={0} r={4} fill={ink()} />
    <path d="M 36 -8 L 70 -18" stroke="#fff" strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Hand mirror: handle in the hand, oval glass at +x. */

const HandMirror: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-18} y={-8} width={54} height={16} rx={8} fill="#c98a4b" />
    <ellipse cx={70} cy={0} rx={36} ry={30} fill="#ffc93a" />
    <ellipse cx={70} cy={0} rx={27} ry={22} fill="#cfe8ff" strokeWidth={4} />
    <path d="M 56 -10 L 66 -16 M 58 2 L 78 -12" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Lantern hanging from its ring (ring at the origin, lantern below), warm glow. */

const Lantern: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <circle cx={0} cy={-2} r={9} fill="none" strokeWidth={5} />
    <path d="M -22 14 L 22 14 L 16 4 L -16 4 Z" fill="#3a3f5c" />
    <circle cx={0} cy={44} r={34} fill="#ffd23f" opacity={0.25} stroke="none" />
    <rect x={-20} y={14} width={40} height={52} rx={6} fill="#ffe27a" />
    <path d="M -20 40 L 20 40 M 0 14 L 0 66" strokeWidth={3.5} />
    <rect x={-24} y={64} width={48} height={10} rx={3} fill="#3a3f5c" />
    <path d="M -14 22 L -14 34" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** An egg held between the fingers. */

const Egg: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()}>
    <path d="M 18 -40 C 34 -40, 40 -16, 40 -6 C 40 8, 30 14, 18 14 C 6 14, -4 8, -4 -6 C -4 -16, 2 -40, 18 -40 Z" fill="#fbf3df" />
    <path d="M 8 -26 Q 12 -34 18 -34" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Frying pan seen from above: handle along +x into a round pan. */

const FryingPan: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-18} y={-8} width={86} height={16} rx={8} fill="#23263d" />
    <circle cx={120} cy={0} r={54} fill="#3a3f5c" />
    <circle cx={120} cy={0} r={42} fill="#5a6078" strokeWidth={4} />
    <path d="M 92 -22 Q 102 -36 120 -38" fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** A medal held by its ribbon: ribbon at the origin, disc at +x. */

const MedalProp: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round">
    <path d="M -6 -10 L 22 -10 L 22 10 L -6 10 Z" fill="#2f6fe0" />
    <path d="M 4 -10 L 12 -10 L 12 10 L 4 10 Z" fill="#fbfbf5" strokeWidth={2.5} />
    <circle cx={40} cy={0} r={18} fill="#ffd23f" />
    <circle cx={40} cy={0} r={10} fill="none" stroke="#e0a321" strokeWidth={3} />
    <path d="M 30 -6 Q 33 -13 40 -13" fill="none" stroke="#fff6d0" strokeWidth={3.5} strokeLinecap="round" />
  </g>
);

/** A brick, held at one end. */

const Brick: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <rect x={-10} y={-24} width={96} height={44} rx={5} fill="#d9733f" />
    <path d="M -10 -8 L 86 -8" stroke="#b2552a" strokeWidth={4} />
    <path d="M 0 -18 L 60 -18" stroke="#fff" strokeOpacity={0.35} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** A stick of white chalk. */

const Chalk: React.FC = () => (
  <g stroke={ink()} strokeWidth={po() * 0.8} strokeLinejoin="round">
    <rect x={-6} y={-7} width={56} height={14} rx={5} fill="#fbfbf5" />
    <path d="M 2 -2 L 40 -2" stroke="#d9dde6" strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** A sheet of paper folded into a fan, held at the pleat point. */

const PaperFan: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M 0 0 L 70 -62 C 86 -40, 92 -14, 92 10 Z" fill="#fbfbf5" />
    <path d="M 0 0 L 78 -52 M 0 0 L 85 -38 M 0 0 L 90 -22 M 0 0 L 92 -6" stroke="#c9ced8" strokeWidth={3} />
    <path d="M 60 -50 C 70 -40, 76 -28, 80 -16" fill="none" stroke="#fff" strokeWidth={3} />
  </g>
);

/** One dandelion on a stem. */

const Dandelion: React.FC = () => (
  <g stroke={ink()} strokeLinejoin="round">
    <path d="M 0 0 C 20 -4, 40 -2, 58 -6" fill="none" stroke="#3aa35a" strokeWidth={6} />
    <circle cx={70} cy={-8} r={16} fill="#ffd23f" strokeWidth={5} />
    <circle cx={70} cy={-8} r={7} fill="#f2b632" strokeWidth={0} />
    <path d="M 62 -16 Q 66 -20 72 -20" fill="none" stroke="#fff6d0" strokeWidth={3} strokeLinecap="round" />
  </g>
);

/** Small green watering can held by its back handle, spout at +x. */

const WateringCan: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -6 -40 C -26 -40, -26 0, -6 0" fill="none" strokeWidth={po() + 3} />
    <rect x={-6} y={-46} width={60} height={56} rx={8} fill="#3aa35a" />
    <path d="M 50 -6 L 96 -46 L 104 -38 L 54 6 Z" fill="#3aa35a" />
    <rect x={96} y={-54} width={16} height={14} rx={3} fill="#2c8a48" transform="rotate(-40 104 -47)" />
    <path d="M 4 -36 L 4 -4" stroke="#fff" strokeOpacity={0.4} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Little paper bag , held at its rolled top. */

const PaperBag: React.FC = () => (
  <g stroke={ink()} strokeWidth={po()} strokeLinejoin="round">
    <path d="M -24 6 L 24 6 L 30 76 L -30 76 Z" fill="#d9b878" />
    <rect x={-26} y={-6} width={52} height={14} rx={4} fill="#c9a35f" />
    <circle cx={-6} cy={-12} r={7} fill="#e9c98a" strokeWidth={4} />
    <circle cx={8} cy={-10} r={6} fill="#e9c98a" strokeWidth={4} />
    <path d="M -18 20 L -20 66" stroke="#fff" strokeOpacity={0.4} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Wooden spoon: handle in the hand, bowl at +x. */
const Spoon: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <rect x={-20} y={-5} width={90} height={10} rx={5} fill="#d9a066" />
    <ellipse cx={92} cy={0} rx={24} ry={15} fill="#d9a066" />
    <ellipse cx={94} cy={-2} rx={13} ry={7} fill="#c48a52" stroke="none" />
  </g>
);

/** Paper plane, held by its belly: the nose points along +x. Paper colour from the theme. */
const PaperPlane: React.FC = () => {
  const paper = currentTheme().palette.paper;
  return (
    <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
      <path d="M -34 -4 L 78 0 L -34 22 L -18 4 Z" fill={paper} />
      <path d="M -34 -4 L 78 0 L -22 -26 Z" fill={shade(paper, -0.12)} />
    </g>
  );
};

/** Balloon whisk: handle in the hand, wire loops at +x. */
const Whisk: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round" strokeLinecap="round">
    <rect x={-20} y={-7} width={54} height={14} rx={7} fill="#e8405a" />
    <g fill="none" strokeWidth={po() * 0.7}>
      <path d="M 34 -4 C 70 -30, 118 -22, 118 0 C 118 22, 70 30, 34 4" />
      <path d="M 34 -2 C 70 -14, 104 -10, 104 0 C 104 10, 70 14, 34 2" />
    </g>
    <path d="M 36 0 L 118 0" fill="none" strokeWidth={po() * 0.6} />
  </g>
);

/** Mug held by its handle (handle at the origin, mug at +x). */
const Mug: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <path d="M 4 -22 C -14 -22, -14 14, 4 14" fill="none" strokeWidth={po() * 1.6} />
    <rect x={2} y={-40} width={56} height={62} rx={10} fill={currentTheme().palette.hero2} />
    <ellipse cx={30} cy={-40} rx={28} ry={6} fill="#6b3e22" />
    <path d="M 12 -30 L 12 8" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={6} strokeLinecap="round" />
  </g>
);

/** Kitchen thermometer: dial in the hand, probe at +x. */
const Thermometer: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <path d="M 18 -3 L 120 -1.5 L 124 0 L 120 1.5 L 18 3 Z" fill="#c3c8ce" />
    <circle cx={0} cy={0} r={22} fill="#fbfbf5" />
    <path d="M 0 0 L 9 -14" strokeWidth={po() * 0.8} strokeLinecap="round" />
    <circle cx={0} cy={0} r={4} fill={ink()} stroke="none" />
  </g>
);

/** Phone held upright in the palm, screen toward the camera. */
const Phone: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <rect x={-8} y={-66} width={46} height={84} rx={9} fill="#2b2d42" />
    <rect x={-2} y={-58} width={34} height={64} rx={4} fill="#9fd8ff" stroke="none" />
    <path d="M 4 -50 L 18 -50 M 4 -42 L 26 -42" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Closed hardback book held by its spine. */
const Book: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <rect x={-6} y={-34} width={70} height={52} rx={4} fill={currentTheme().palette.rival1} />
    <rect x={58} y={-30} width={6} height={44} fill="#fbf6ea" strokeWidth={po() * 0.6} />
    <path d="M 8 -20 L 44 -20 M 8 -10 L 36 -10" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={4} strokeLinecap="round" />
  </g>
);

/** Glass jar with a lid, held round the middle. */
const Jar: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <rect x={-10} y={-54} width={60} height={70} rx={14} fill="#cfeee8" fillOpacity={0.8} />
    <rect x={-4} y={-30} width={48} height={40} rx={8} fill="#f2b632" stroke="none" opacity={0.85} />
    <rect x={-6} y={-66} width={52} height={14} rx={4} fill="#e8405a" />
    <path d="M 0 -44 L 0 2" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Lab flask (conical) held by the neck, liquid inside. */
const Flask: React.FC = () => (
  <g transform="scale(0.62)" stroke={ink()} strokeWidth={po() / 0.62} strokeLinejoin="round">
    <path d="M 8 -12 L 8 -34 L 32 -34 L 32 -12 L 58 40 C 62 48, 56 54, 48 54 L -8 54 C -16 54, -22 48, -18 40 Z" fill="#e8f4ff" fillOpacity={0.85} />
    <path d="M -10 30 L 50 30 L 58 42 C 60 48, 56 52, 48 52 L -8 52 C -14 52, -18 48, -16 42 Z" fill={currentTheme().palette.hero2} stroke="none" opacity={0.9} />
    <rect x={4} y={-40} width={32} height={8} rx={3} fill="#fbfbf5" />
  </g>
);

export const PROP: Record<PropType, React.FC> = {
  paperplane: PaperPlane,
  hammer: Hammer,
  teacup: Teacup,
  cloth: Cloth,
  ball: Ball2D,
  banknote: Banknote,
  coin: CoinProp,
  flatbrush: FlatBrush,
  finebrush: FineBrush,
  magnifier: Magnifier,
  spanner: Spanner,
  whistle: Whistle,
  clipboard: Clipboard,
  cane: Cane,
  ledger: Ledger,
  rolledplan: RolledPlan,
  briefcase: Briefcase,
  newspaper: Newspaper,
  stopwatch: Stopwatch,
  pencil: Pencil,
  stamp: Stamp,
  shovel: Shovel,
  trowel: Trowel,
  scissors: Scissors,
  handmirror: HandMirror,
  lantern: Lantern,
  egg: Egg,
  fryingpan: FryingPan,
  medal: MedalProp,
  brick: Brick,
  chalk: Chalk,
  paperfan: PaperFan,
  dandelion: Dandelion,
  wateringcan: WateringCan,
  paperbag: PaperBag,
  spoon: Spoon,
  whisk: Whisk,
  mug: Mug,
  thermometer: Thermometer,
  phone: Phone,
  book: Book,
  jar: Jar,
  flask: Flask,
};

/** Full-frame SVG overlay for characters and 2D effects. Children are SVG elements in frame pixels. */
export const Layer2D: React.FC<{children: React.ReactNode}> = ({children}) => {
  const fr = useFrameSize();
  return (
    <AbsoluteFill>
      <svg width={fr.w} height={fr.h} viewBox={`0 0 ${fr.w} ${fr.h}`} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {children}
      </svg>
    </AbsoluteFill>
  );
};
