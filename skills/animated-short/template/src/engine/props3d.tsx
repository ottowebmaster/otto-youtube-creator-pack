import React, {useMemo} from 'react';
import * as THREE from 'three';
import {V3} from './camera';
import {rand} from './motion';
import {Ball, ContactShadow, Cyl, Paint, RBox, seg} from './Stage3D';
import {Decal, OnWall} from './decals';
import {Occluder, occBox} from './depth';
import {Theme, clearOf, color as pc, currentTheme, mix, shade, themeFontFamily} from '../theme';
import {rigFor} from './rig';

/**
 * The 3D prop kit: furniture, street and nature pieces that every set can place. Every piece is built from
 * RBox / Cyl / Ball / Paint, so it takes the theme's geometry, material and palette (wood, metal, foliage,
 * trim, paper, accents). Scale: a character is 1.0 tall (CHAR_H), a desk top is 0.48, a door 1.3.
 *
 * Each kind has:
 *  - `slot`: where a set puts it when no x/z is given ('wall' on the back wall, 'back' against it, 'mid' in
 *    the middle ground where people stand behind it, 'floor' flat on the floor, 'far' in the distance, 'sky').
 *  - `box`: its solid volume [w, h, d] (local, base centre at the origin). Sets place by it and, when
 *    `occludes` is set, declare it as an occluder so a character standing behind it is hidden correctly.
 *  - `draw`: the meshes, local to the base centre, front facing +Z.
 *
 * Add a prop: write a draw function here and add an entry to KIT (see references/engine.md, "Adding a prop").
 */

export const CHAR_H = 1.0;

/**
 * The height (world units) a table, desk or counter should have for people standing behind it with this
 * theme's body: the top sits just above the hips, so the whole torso, the arms and a prop on the top stay below
 * the chin. With small heads it is close to the kit's 0.48; with big heads (head ratio 0.4+) it is lower.
 * Use it as a prop's `height` ("fit" does the same): {"kind": "table", "height": "fit"}.
 */
export const tableHeightFor = (t: Theme = currentTheme()) => {
  const r = rigFor(t);
  const hip = r.hipSu / 300; // hip height above the floor, world units
  const chin = -r.headBot / 300;
  // just above the hips, and at least 0.22 below the chin so a mug or jar on top stays clear of the face
  return +Math.max(0.28, Math.min(0.5, hip + 0.05, chin - 0.22)).toFixed(3);
};

export type Placed = {
  kind: PropKind;
  pos: V3;
  rotY: number;
  scale: number;
  /** height multiplier on top of `scale` (a table cut to the characters: see tableHeightFor) */
  hs?: number;
  /** palette name or hex overriding the main colour */
  color?: string;
  /** text on boards, signs, posters, screens */
  label?: string;
  seed: number;
};

const pal = () => currentTheme().palette;
const C = (c: string | undefined, fallback: string) => (c ? pc(c, currentTheme()) : fallback);

// ---------------------------------------------------------------- text

/**
 * Canvas texture with big readable text (signs, boards, posters). Lines are drawn centred, in the theme's
 * caption font (loaded before any frame renders).
 */
export const textTexture = (
  lines: {text: string; size: number; color?: string; y: number; font?: string; weight?: number}[],
  opts: {w?: number; h?: number; bg?: string; border?: string; borderW?: number; radius?: number} = {},
) => {
  const {w = 512, h = 320, bg = '#fbfbf5', border, borderW = 18, radius = 40} = opts;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = border ?? bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, radius);
  ctx.fill();
  if (border) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(borderW, borderW, w - borderW * 2, h - borderW * 2, Math.max(4, radius - borderW));
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fam = themeFontFamily();
  for (const l of lines) {
    ctx.fillStyle = l.color ?? pal().dark;
    let size = l.size;
    const font = () => l.font ?? `${l.weight ?? 800} ${size}px ${fam}`;
    ctx.font = font();
    // shrink to fit the width
    while (size > 10 && ctx.measureText(l.text).width > w - borderW * 2 - 24) {
      size -= 4;
      ctx.font = font();
    }
    ctx.fillText(l.text, w / 2, l.y);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** One- or two-line label texture sized for a w x h surface. */
const useLabel = (text: string | undefined, w: number, h: number, fg: string, bg: string, border?: string) =>
  useMemo(() => {
    if (!text) return null;
    const W = 512;
    const H = Math.round((W * h) / w);
    const parts = text.split('|');
    const size = Math.min(H / (parts.length + 0.6), 150);
    return textTexture(
      parts.map((p, i) => ({text: p, size, y: H / 2 + (i - (parts.length - 1) / 2) * size * 1.05, color: fg})),
      {w: W, h: H, bg, border, borderW: border ? 14 : 0, radius: 18},
    );
  }, [text, w, h, fg, bg, border, themeFontFamily()]);

// ---------------------------------------------------------------- indoor furniture

const Desk: React.FC<{p: Placed}> = ({p}) => {
  const wood = clearOf(C(p.color, pal().wood));
  return (
    <group>
      {/* solid front: a seated person behind it is hidden below the top */}
      <RBox size={[1.1, 0.44, 0.52]} pos={[0, 0.22, 0]} r={0.03} color={wood} />
      <RBox size={[1.18, 0.05, 0.6]} pos={[0, 0.465, 0]} r={0.02} color={shade(wood, 0.18)} />
      <RBox size={[0.3, 0.12, 0.02]} pos={[0.3, 0.33, 0.265]} r={0.01} color={shade(wood, -0.15)} cast={false} />
      <Ball pos={[0.3, 0.33, 0.285]} r={0.018} color={pal().highlight} cast={false} />
    </group>
  );
};

const Chair: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, shade(pal().wood, -0.12));
  return (
    <group>
      <RBox size={[0.38, 0.05, 0.36]} pos={[0, 0.315, 0]} r={0.02} color={c} />
      <RBox size={[0.38, 0.42, 0.05]} pos={[0, 0.55, -0.16]} r={0.02} color={c} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => <RBox key={`${sx}${sz}`} size={[0.05, 0.3, 0.05]} pos={[sx * 0.15, 0.15, sz * 0.14]} r={0.01} color={c} />),
      )}
    </group>
  );
};

/** Table with a cloth that hangs to the floor (solid, so people behind it are hidden correctly). */
const Table: React.FC<{p: Placed}> = ({p}) => {
  const cloth = clearOf(C(p.color, mix(pal().paper, pal().wood, 0.5)));
  return (
    <group>
      <RBox size={[1.0, 0.44, 0.6]} pos={[0, 0.22, 0]} r={0.02} color={cloth} />
      <RBox size={[1.06, 0.05, 0.66]} pos={[0, 0.455, 0]} r={0.02} color={shade(cloth, -0.04)} />
      {[-0.32, 0, 0.32].map((x, i) => (
        <RBox key={i} size={[0.08, 0.38, 0.02]} pos={[x, 0.25, 0.305]} r={0.01} color={mix(cloth, pal().hero1, 0.35)} cast={false} />
      ))}
    </group>
  );
};

const Counter: React.FC<{p: Placed}> = ({p}) => {
  const body = clearOf(C(p.color, pal().wallAlt));
  return (
    <group>
      <RBox size={[1.3, 0.46, 0.55]} pos={[0, 0.23, 0]} r={0.025} color={body} />
      <RBox size={[1.38, 0.05, 0.62]} pos={[0, 0.48, 0]} r={0.015} color={pal().paper} />
      {[-0.43, 0, 0.43].map((x, i) => (
        <group key={i}>
          <RBox size={[0.38, 0.34, 0.02]} pos={[x, 0.22, 0.28]} r={0.012} color={shade(body, 0.1)} cast={false} />
          <RBox size={[0.1, 0.02, 0.02]} pos={[x, 0.36, 0.3]} r={0.008} color={pal().metal} cast={false} />
        </group>
      ))}
    </group>
  );
};

const Stove: React.FC<{p: Placed}> = ({p}) => {
  const body = C(p.color, pal().paper);
  return (
    <group>
      <RBox size={[0.6, 0.47, 0.55]} pos={[0, 0.235, 0]} r={0.025} color={body} />
      <RBox size={[0.62, 0.03, 0.58]} pos={[0, 0.48, 0]} r={0.01} color={pal().dark} />
      {[-0.14, 0.14].map((x) =>
        [-0.12, 0.12].map((z) => <Cyl key={`${x}${z}`} pos={[x, 0.495, z]} r={0.08} h={0.012} color={shade(pal().dark, 0.25)} cast={false} />),
      )}
      <RBox size={[0.46, 0.26, 0.02]} pos={[0, 0.2, 0.28]} r={0.015} color={shade(pal().dark, 0.15)} cast={false} />
      <RBox size={[0.3, 0.03, 0.04]} pos={[0, 0.37, 0.29]} r={0.01} color={pal().metal} cast={false} />
      {[-0.18, -0.06, 0.06, 0.18].map((x) => (
        <Cyl key={x} pos={[x, 0.42, 0.27]} r={0.02} h={0.03} rot={[Math.PI / 2, 0, 0]} color={pal().metal} cast={false} />
      ))}
    </group>
  );
};

const Fridge: React.FC<{p: Placed}> = ({p}) => {
  const body = C(p.color, mix(pal().paper, pal().metal, 0.25));
  return (
    <group>
      <RBox size={[0.55, 1.25, 0.52]} pos={[0, 0.625, 0]} r={0.05} color={body} />
      <RBox size={[0.53, 0.012, 0.02]} pos={[0, 0.82, 0.262]} r={0.004} color={shade(body, -0.2)} cast={false} />
      <RBox size={[0.03, 0.22, 0.04]} pos={[-0.2, 1.0, 0.28]} r={0.012} color={pal().metal} cast={false} />
      <RBox size={[0.03, 0.3, 0.04]} pos={[-0.2, 0.6, 0.28]} r={0.012} color={pal().metal} cast={false} />
      <Ball pos={[0.12, 1.08, 0.27]} r={0.03} color={pal().hero2} cast={false} />
      <Ball pos={[0.05, 0.98, 0.27]} r={0.025} color={pal().highlight} cast={false} />
    </group>
  );
};

const Shelf: React.FC<{p: Placed}> = ({p}) => {
  const wood = C(p.color, pal().wood);
  const book = [pal().hero1, pal().hero2, pal().rival1, pal().rival2, pal().highlight, pal().extras];
  return (
    <group>
      {[0.02, 0.45, 0.88, 1.28].map((y, i) => (
        <RBox key={i} size={[0.9, 0.04, 0.3]} pos={[0, y + 0.02, 0]} r={0.012} color={wood} />
      ))}
      <RBox size={[0.04, 1.32, 0.3]} pos={[-0.45, 0.66, 0]} r={0.012} color={wood} />
      <RBox size={[0.04, 1.32, 0.3]} pos={[0.45, 0.66, 0]} r={0.012} color={wood} />
      {[0.06, 0.49, 0.92].map((y, row) =>
        Array.from({length: 6}, (_, i) => {
          if (rand(i + row * 7, p.seed) < 0.25) return null;
          const h = 0.24 + rand(i, p.seed + row) * 0.12;
          if (row === 1 && i > 3) return <Cyl key={`${row}${i}`} pos={[-0.34 + i * 0.13, y, 0]} r={0.05} h={0.16} color={mix(pal().paper, book[i % 6], 0.3)} />;
          return <RBox key={`${row}${i}`} size={[0.08, h, 0.2]} pos={[-0.34 + i * 0.13, y + h / 2, 0]} r={0.01} color={book[(i + row * 2) % 6]} />;
        }),
      )}
    </group>
  );
};

const Plant: React.FC<{p: Placed}> = ({p}) => {
  const pot = C(p.color, pal().rival2);
  return (
    <group>
      <Cyl pos={[0, 0, 0]} r={0.16} r0={0.12} h={0.26} color={pot} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Ball
          key={i}
          pos={[(rand(i, p.seed) - 0.5) * 0.26, 0.38 + i * 0.07 + rand(i, p.seed + 1) * 0.06, (rand(i, p.seed + 2) - 0.5) * 0.16]}
          r={0.13 - i * 0.012}
          scale={[1, 1.25, 0.8]}
          color={i % 2 ? pal().foliage : shade(pal().foliage, -0.18)}
          flat
        />
      ))}
    </group>
  );
};

const Lamp: React.FC<{p: Placed}> = ({p}) => {
  const shadeCol = C(p.color, mix(pal().paper, pal().highlight, 0.45));
  return (
    <group>
      <Cyl pos={[0, 0, 0]} r={0.14} h={0.03} color={pal().dark} />
      <Cyl pos={[0, 0.03, 0]} r={0.015} h={1.05} color={pal().metal} />
      <Cyl pos={[0, 1.02, 0]} r={0.12} r0={0.2} h={0.24} color={shadeCol} emissive={shadeCol} emissiveIntensity={0.35} />
    </group>
  );
};

const Sofa: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().hero2);
  return (
    <group>
      <RBox size={[1.3, 0.26, 0.55]} pos={[0, 0.13, 0]} r={0.06} color={c} />
      <RBox size={[1.3, 0.44, 0.16]} pos={[0, 0.35, -0.2]} r={0.07} color={shade(c, -0.08)} />
      <RBox size={[0.16, 0.36, 0.55]} pos={[-0.62, 0.3, 0]} r={0.07} color={shade(c, -0.05)} />
      <RBox size={[0.16, 0.36, 0.55]} pos={[0.62, 0.3, 0]} r={0.07} color={shade(c, -0.05)} />
      <RBox size={[0.52, 0.08, 0.4]} pos={[-0.27, 0.3, 0.04]} r={0.04} color={shade(c, 0.1)} />
      <RBox size={[0.52, 0.08, 0.4]} pos={[0.27, 0.3, 0.04]} r={0.04} color={shade(c, 0.1)} />
    </group>
  );
};

const Stool: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().wood);
  return (
    <group>
      <Cyl pos={[0, 0.32, 0]} r={0.15} h={0.05} color={c} />
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return <RBox key={i} size={[0.035, 0.33, 0.035]} pos={[Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.1]} r={0.01} color={shade(c, -0.15)} />;
      })}
    </group>
  );
};

const Bin: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().metal);
  return (
    <group>
      <Cyl pos={[0, 0, 0]} r={0.15} r0={0.13} h={0.4} color={c} />
      <Cyl pos={[0, 0.4, 0]} r={0.165} h={0.04} color={shade(c, -0.15)} />
    </group>
  );
};

const Crate: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().wood);
  return (
    <group>
      <RBox size={[0.45, 0.4, 0.45]} pos={[0, 0.2, 0]} r={0.02} color={c} />
      {[0.08, 0.2, 0.32].map((y) => (
        <RBox key={y} size={[0.47, 0.03, 0.47]} pos={[0, y, 0]} r={0.008} color={shade(c, -0.15)} cast={false} />
      ))}
    </group>
  );
};

// ---------------------------------------------------------------- wall pieces (drawn on a surface: origin on the wall, +Z out)

/** Board: framed chalk/white board with the label written on it. */
const Board: React.FC<{p: Placed}> = ({p}) => {
  const face = C(p.color, mix(pal().dark, pal().foliage, 0.35));
  const light = new THREE.Color(face).getHSL({h: 0, s: 0, l: 0}).l > 0.6;
  const tex = useLabel(p.label, 0.96, 0.62, light ? pal().dark : pal().paper, face);
  return (
    <group>
      <RBox size={[1.08, 0.74, 0.05]} pos={[0, 0, 0.025]} r={0.02} color={pal().wood} />
      <Decal pos={[0, 0, 0.05]} normal={[0, 0, 1]} size={[0.96, 0.62]} color={tex ? '#ffffff' : face} map={tex ?? undefined} />
      <RBox size={[0.9, 0.04, 0.08]} pos={[0, -0.39, 0.05]} r={0.015} color={pal().wood} />
    </group>
  );
};

/** Screen: a glowing display (TV / monitor) with the label on it. */
const Screen: React.FC<{p: Placed}> = ({p}) => {
  const face = C(p.color, pal().hero1);
  const tex = useLabel(p.label, 0.9, 0.52, pal().paper, face);
  return (
    <group>
      <RBox size={[1.0, 0.62, 0.06]} pos={[0, 0, 0.03]} r={0.03} color={pal().dark} />
      <Decal pos={[0, 0, 0.06]} normal={[0, 0, 1]} size={[0.9, 0.52]} color={tex ? '#ffffff' : face} map={tex ?? undefined} emissive="#ffffff" emissiveIntensity={0.55} />
    </group>
  );
};

const Poster: React.FC<{p: Placed}> = ({p}) => {
  const bg = C(p.color, pal().paper);
  const tex = useLabel(p.label ?? ' ', 0.42, 0.58, pal().dark, bg, pal().hero1);
  return <Decal pos={[0, 0, 0]} normal={[0, 0, 1]} size={[0.42, 0.58]} map={tex ?? undefined} color="#ffffff" />;
};

const Clock: React.FC<{p: Placed}> = ({p}) => {
  const rim = C(p.color, pal().dark);
  return (
    <group>
      {/* Cyl lifts by h/2 before rotating: -0.025 centres the rim on the mount point, front face at z = 0.025 */}
      <Cyl pos={[0, -0.025, 0]} r={0.17} h={0.05} rot={[Math.PI / 2, 0, 0]} color={rim} />
      <Decal pos={[0, 0, 0.025]} normal={[0, 0, 1]} size={[0.28, 0.28]} shape="circle" color={pal().paper} />
      <RBox size={[0.018, 0.1, 0.01]} pos={[0, 0.04, 0.04]} r={0.004} color={rim} cast={false} />
      <RBox size={[0.08, 0.018, 0.01]} pos={[0.035, 0, 0.045]} r={0.004} color={rim} cast={false} />
    </group>
  );
};

// ---------------------------------------------------------------- outdoor and street

const Tree: React.FC<{p: Placed}> = ({p}) => {
  const leaf = C(p.color, pal().foliage);
  return (
    <group>
      <Cyl pos={[0, 0, 0]} r={0.08} r0={0.12} h={0.95} color={shade(pal().wood, -0.1)} flat />
      {[0, 1, 2].map((i) => (
        <Ball key={i} pos={[(rand(i, p.seed) - 0.5) * 0.4, 1.05 + i * 0.28, (rand(i, p.seed + 1) - 0.5) * 0.3]} r={0.5 - i * 0.1} color={i % 2 ? shade(leaf, 0.12) : leaf} flat />
      ))}
      <ContactShadow pos={[0, 0.001, 0]} w={1.1} d={0.6} opacity={0.35} />
    </group>
  );
};

const Bush: React.FC<{p: Placed}> = ({p}) => {
  const leaf = C(p.color, shade(pal().foliage, -0.08));
  return (
    <group>
      <Ball pos={[0, 0.2, 0]} r={0.28} scale={[1.5, 0.85, 1]} color={leaf} flat />
      <Ball pos={[0.22, 0.26, 0.05]} r={0.18} color={shade(leaf, 0.12)} flat />
      {[0, 1, 2].map((k) => (
        <Ball key={k} pos={[(rand(k, p.seed) - 0.5) * 0.6, 0.26 + rand(k, p.seed + 2) * 0.14, 0.22]} r={0.03} color={[pal().highlight, pal().rival2, pal().hero2][k]} cast={false} />
      ))}
    </group>
  );
};

const Rock: React.FC<{p: Placed}> = ({p}) => (
  <mesh position={[0, 0.12, 0]} scale={[0.3 * (0.8 + rand(1, p.seed) * 0.5), 0.2 * (0.7 + rand(2, p.seed) * 0.6), 0.28]} rotation={[rand(3, p.seed), rand(4, p.seed) * 3, 0]} castShadow receiveShadow>
    <dodecahedronGeometry args={[1, 0]} />
    <Paint color={C(p.color, mix(pal().metal, pal().ground, 0.4))} flat rough={0.95} />
  </mesh>
);

const Cloud: React.FC<{p: Placed}> = ({p}) => (
  <group>
    {Array.from({length: 5}, (_, i) => (
      <mesh key={i} position={[(i - 2) * 0.5 + rand(i, p.seed) * 0.2, Math.sin(i * 1.3) * 0.15 + (i > 0 && i < 4 ? 0.25 : 0), rand(i, p.seed + 1) * 0.3]}>
        <icosahedronGeometry args={[0.42 + rand(i, p.seed + 2) * 0.3, currentTheme().scene.geometry.style === 'sharp' ? 0 : 2]} />
        <meshStandardMaterial color={C(p.color, '#ffffff')} roughness={1} flatShading emissive="#ffffff" emissiveIntensity={0.3} />
      </mesh>
    ))}
  </group>
);

const Bench: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().wood);
  return (
    <group>
      {[-0.08, 0.04, 0.16].map((z, i) => (
        <RBox key={i} size={[1.2, 0.04, 0.1]} pos={[0, 0.3, z - 0.04]} r={0.015} color={c} />
      ))}
      {[0.42, 0.56].map((y) => (
        <RBox key={y} size={[1.2, 0.09, 0.04]} pos={[0, y, -0.16]} r={0.015} color={c} />
      ))}
      {[-0.5, 0.5].map((x) => (
        <group key={x}>
          <RBox size={[0.05, 0.3, 0.05]} pos={[x, 0.15, 0.12]} r={0.01} color={pal().dark} />
          <RBox size={[0.05, 0.62, 0.05]} pos={[x, 0.31, -0.14]} r={0.01} color={pal().dark} />
        </group>
      ))}
    </group>
  );
};

/** Sign on a post (outdoors) with the label. */
const Sign: React.FC<{p: Placed}> = ({p}) => {
  const bg = C(p.color, pal().paper);
  const tex = useLabel(p.label ?? ' ', 0.6, 0.38, pal().dark, bg, pal().hero1);
  return (
    <group>
      <RBox size={[0.07, 0.95, 0.07]} pos={[0, 0.475, 0]} r={0.025} color={pal().trim} />
      <group position={[0, 1.1, 0.05]}>
        <RBox size={[0.65, 0.43, 0.05]} pos={[0, 0, 0]} r={0.02} color={pal().dark} />
        <Decal pos={[0, 0, 0.025]} normal={[0, 0, 1]} size={[0.6, 0.38]} map={tex ?? undefined} color="#ffffff" />
      </group>
      <ContactShadow pos={[0, 0, 0]} w={0.3} d={0.2} opacity={0.4} />
    </group>
  );
};

const Car: React.FC<{p: Placed}> = ({p}) => {
  const body = C(p.color, pal().rival1);
  const r = seg(16);
  return (
    <group>
      <RBox size={[1.6, 0.36, 0.72]} pos={[0, 0.3, 0]} r={0.1} color={body} />
      <RBox size={[0.9, 0.3, 0.64]} pos={[-0.08, 0.6, 0]} r={0.1} color={body} />
      <RBox size={[0.36, 0.22, 0.66]} pos={[-0.3, 0.61, 0]} r={0.04} color={mix(pal().skyTop, '#ffffff', 0.4)} cast={false} />
      <RBox size={[0.36, 0.22, 0.66]} pos={[0.16, 0.61, 0]} r={0.04} color={mix(pal().skyTop, '#ffffff', 0.4)} cast={false} />
      {[-0.52, 0.52].map((x) =>
        [-0.34, 0.34].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.15, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.15, 0.15, 0.1, r]} />
            <Paint color={pal().dark} />
          </mesh>
        )),
      )}
      <Ball pos={[0.8, 0.34, 0.24]} r={0.05} color={pal().highlight} emissive={pal().highlight} emissiveIntensity={0.4} cast={false} />
      <Ball pos={[0.8, 0.34, -0.24]} r={0.05} color={pal().highlight} emissive={pal().highlight} emissiveIntensity={0.4} cast={false} />
      <ContactShadow pos={[0, 0.002, 0]} w={1.9} d={1.0} opacity={0.5} />
    </group>
  );
};

/** Post-and-rail fence 2.2 wide (scale stretches it). */
const Fence: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().trim);
  const w = 2.2;
  const n = 5;
  return (
    <group>
      {Array.from({length: n}, (_, i) => (
        <RBox key={i} size={[0.07, 0.5, 0.07]} pos={[-w / 2 + (i * w) / (n - 1), 0.25, 0]} r={0.025} color={c} />
      ))}
      <RBox size={[w + 0.1, 0.05, 0.035]} pos={[0, 0.38, 0.04]} r={0.015} color={c} />
      <RBox size={[w + 0.1, 0.05, 0.035]} pos={[0, 0.2, 0.04]} r={0.015} color={c} />
    </group>
  );
};

const Lamppost: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().dark);
  return (
    <group>
      <Cyl pos={[0, 0, 0]} r={0.06} r0={0.09} h={0.2} color={c} />
      <Cyl pos={[0, 0.2, 0]} r={0.03} h={1.6} color={c} />
      <RBox size={[0.22, 0.26, 0.22]} pos={[0, 1.92, 0]} r={0.04} color={mix(pal().paper, pal().highlight, 0.5)} emissive={pal().highlight} emissiveIntensity={0.35} />
      <RBox size={[0.3, 0.05, 0.3]} pos={[0, 2.07, 0]} r={0.02} color={c} />
    </group>
  );
};

/** Freestanding door in a frame (outdoors / on a stage): a door that stands on its own. */
const DoorFrame: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().hero1);
  return (
    <group>
      <RBox size={[0.08, 1.38, 0.12]} pos={[-0.37, 0.69, 0]} r={0.02} color={pal().trim} />
      <RBox size={[0.08, 1.38, 0.12]} pos={[0.37, 0.69, 0]} r={0.02} color={pal().trim} />
      <RBox size={[0.82, 0.08, 0.12]} pos={[0, 1.38, 0]} r={0.02} color={pal().trim} />
      <RBox size={[0.66, 1.3, 0.05]} pos={[0, 0.66, 0]} r={0.015} color={c} />
      <Ball pos={[0.22, 0.64, 0.05]} r={0.035} color={pal().highlight} cast={false} />
    </group>
  );
};

// ---------------------------------------------------------------- the kit

export type Slot = 'wall' | 'back' | 'mid' | 'floor' | 'far' | 'sky' | 'opening';

export type KitEntry = {
  slot: Slot;
  /** solid volume [w, h, d] with its base centred at the origin (wall pieces: [w, h, thickness], centred on the mount point) */
  box: V3;
  /** declared as an occluder when placed (people stand behind it) */
  occludes?: boolean;
  /** height above the floor of the mount point, for wall pieces */
  mountY?: number;
  draw?: React.FC<{p: Placed}>;
};

export const KIT = {
  desk: {slot: 'mid', box: [1.18, 0.49, 0.6], occludes: true, draw: Desk},
  table: {slot: 'mid', box: [1.06, 0.48, 0.66], occludes: true, draw: Table},
  counter: {slot: 'mid', box: [1.38, 0.5, 0.62], occludes: true, draw: Counter},
  stove: {slot: 'back', box: [0.62, 0.5, 0.58], occludes: true, draw: Stove},
  sofa: {slot: 'mid', box: [1.4, 0.58, 0.6], occludes: true, draw: Sofa},
  chair: {slot: 'mid', box: [0.4, 0.78, 0.4], draw: Chair},
  stool: {slot: 'mid', box: [0.32, 0.35, 0.32], draw: Stool},
  fridge: {slot: 'back', box: [0.55, 1.25, 0.52], occludes: true, draw: Fridge},
  shelf: {slot: 'back', box: [0.94, 1.32, 0.3], occludes: true, draw: Shelf},
  plant: {slot: 'back', box: [0.4, 0.75, 0.35], draw: Plant},
  lamp: {slot: 'back', box: [0.4, 1.26, 0.4], draw: Lamp},
  bin: {slot: 'back', box: [0.34, 0.44, 0.34], draw: Bin},
  crate: {slot: 'back', box: [0.47, 0.4, 0.47], occludes: true, draw: Crate},
  board: {slot: 'wall', box: [1.08, 0.78, 0.08], mountY: 1.45, draw: Board},
  screen: {slot: 'wall', box: [1.0, 0.62, 0.06], mountY: 1.4, draw: Screen},
  poster: {slot: 'wall', box: [0.42, 0.58, 0.01], mountY: 1.5, draw: Poster},
  clock: {slot: 'wall', box: [0.34, 0.34, 0.05], mountY: 1.85, draw: Clock},
  window: {slot: 'opening', box: [0.8, 0.7, 0.12], mountY: 0.85},
  door: {slot: 'opening', box: [0.66, 1.3, 0.12], mountY: 0},
  rug: {slot: 'floor', box: [1.6, 0.01, 1.0]},
  tree: {slot: 'far', box: [1.0, 1.9, 1.0], draw: Tree},
  bush: {slot: 'far', box: [0.9, 0.45, 0.6], occludes: true, draw: Bush},
  rock: {slot: 'far', box: [0.4, 0.25, 0.3], draw: Rock},
  cloud: {slot: 'sky', box: [2.4, 0.8, 0.6], draw: Cloud},
  bench: {slot: 'mid', box: [1.2, 0.62, 0.4], draw: Bench},
  sign: {slot: 'back', box: [0.65, 1.35, 0.1], draw: Sign},
  car: {slot: 'mid', box: [1.6, 0.75, 0.72], occludes: true, draw: Car},
  fence: {slot: 'back', box: [2.3, 0.5, 0.1], draw: Fence},
  lamppost: {slot: 'back', box: [0.3, 2.1, 0.3], draw: Lamppost},
} satisfies Record<string, KitEntry>;

export type PropKind = keyof typeof KIT;
export const PROP_KINDS = Object.keys(KIT) as PropKind[];

/** Freestanding version of a door (for sets without walls). */
export const FreeDoor = DoorFrame;

/** World point of a local point of a placed prop. */
export const propWorld = (p: Pick<Placed, 'pos' | 'rotY' | 'scale' | 'hs'>, local: V3): V3 => {
  const c = Math.cos(p.rotY);
  const s = Math.sin(p.rotY);
  const [x, y, z] = [local[0] * p.scale, local[1] * p.scale * (p.hs ?? 1), local[2] * p.scale] as V3;
  return [p.pos[0] + x * c + z * s, p.pos[1] + y, p.pos[2] - x * s + z * c];
};

/** Occluder for a placed prop (its solid box), or null if the kind does not occlude. */
export const propOccluder = (p: Placed): Occluder | null => {
  const k = KIT[p.kind] as KitEntry;
  if (!k.occludes) return null;
  const [w, h, d] = k.box;
  return occBox(propWorld(p, [0, h / 2, 0]), [w * p.scale, h * p.scale * (p.hs ?? 1), d * p.scale], p.rotY, p.kind);
};

/** Top centre of a placed prop's box (to put things on a desk or counter, or to seat() someone). */
export const propTop = (p: Placed): V3 => propWorld(p, [0, (KIT[p.kind] as KitEntry).box[1], 0]);

/** Draw one placed floor / back / mid / far / sky prop. */
export const Prop3D: React.FC<{p: Placed}> = ({p}) => {
  const k = KIT[p.kind] as KitEntry;
  if (p.kind === 'door') return (
    <group position={p.pos} rotation={[0, p.rotY, 0]} scale={p.scale}>
      <DoorFrame p={p} />
    </group>
  );
  if (!k.draw) return null;
  const D = k.draw;
  return (
    <group position={p.pos} rotation={[0, p.rotY, 0]} scale={[p.scale, p.scale * (p.hs ?? 1), p.scale]}>
      <D p={p} />
      {k.slot !== 'sky' && k.slot !== 'far' && p.kind !== 'sign' && p.kind !== 'car' ? (
        <ContactShadow pos={[0, 0.001, 0]} w={k.box[0] * 1.25} d={k.box[2] * 1.6 + 0.2} opacity={0.35} />
      ) : null}
    </group>
  );
};

/** Draw a wall piece (board, screen, poster, clock) on a wall surface at `pos` with outward `normal`. */
export const WallProp: React.FC<{p: Placed; normal: V3}> = ({p, normal}) => {
  const k = KIT[p.kind] as KitEntry;
  if (!k.draw) return null;
  const D = k.draw;
  return (
    <OnWall pos={p.pos} normal={normal}>
      <group scale={p.scale}>
        <D p={p} />
      </group>
    </OnWall>
  );
};

/** A rug: two stacked floor decals. */
export const Rug: React.FC<{p: Placed}> = ({p}) => {
  const c = C(p.color, pal().hero2);
  const [w, , d] = KIT.rug.box;
  return (
    <group>
      <Decal pos={p.pos} normal={[0, 1, 0]} size={[w * p.scale, d * p.scale]} color={c} roll={p.rotY} />
      <Decal pos={p.pos} normal={[0, 1, 0]} size={[w * p.scale * 0.8, d * p.scale * 0.72]} color={mix(c, pal().paper, 0.45)} roll={p.rotY} layer={2} />
    </group>
  );
};

export type ThemePalette = Theme['palette'];
