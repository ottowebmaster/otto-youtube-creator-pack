import React from 'react';
import {currentTheme, ink} from '../theme';

const INK = () => ink();
const HL = () => currentTheme().palette.highlight;

const starPath = (points: number, outer: number, inner: number, jitter = 0) => {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer * (1 - (i % 4 === 0 ? 0 : jitter)) : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    d += `${i === 0 ? 'M' : 'L'} ${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)} `;
  }
  return d + 'Z';
};

/** Cartoon impact star. t: 0..1 life (0 = born). Screen px. */
export const ImpactStar: React.FC<{x: number; y: number; size: number; t: number; rotate?: number}> = ({x, y, size, t, rotate = 0}) => {
  if (t <= 0 || t >= 1) return null;
  const grow = t < 0.25 ? 0.4 + (t / 0.25) * 0.8 : 1.2 - (t - 0.25) * 0.5;
  const fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
  const s = size * grow;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate + t * 20}) scale(${s / 100})`} opacity={fade}>
      <path d={starPath(8, 100, 42, 0.28)} fill={HL()} stroke={INK()} strokeWidth={9} strokeLinejoin="round" />
      <path d={starPath(8, 56, 24, 0.2)} fill="#ffffff" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const r0 = 120 + t * 80;
        return (
          <line
            key={i}
            x1={Math.cos(a) * r0}
            y1={Math.sin(a) * r0}
            x2={Math.cos(a) * (r0 + 50 * (1 - t))}
            y2={Math.sin(a) * (r0 + 50 * (1 - t))}
            stroke={INK()}
            strokeWidth={12}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
};

/** Four-point twinkle. t: 0..1 life. */
export const Sparkle: React.FC<{x: number; y: number; size: number; t: number; color?: string}> = ({x, y, size, t, color = '#ffffff'}) => {
  if (t <= 0 || t >= 1) return null;
  const s = Math.sin(t * Math.PI);
  const d = 'M 0 -100 C 10 -20, 20 -10, 100 0 C 20 10, 10 20, 0 100 C -10 20, -20 10, -100 0 C -20 -10, -10 -20, 0 -100 Z';
  return (
    <g transform={`translate(${x} ${y}) rotate(${t * 70}) scale(${(size * s) / 100})`}>
      <path d={d} fill={color} stroke={INK()} strokeWidth={10} strokeLinejoin="round" />
    </g>
  );
};

/** Little speed / motion arcs. */
export const MotionArc: React.FC<{cx: number; cy: number; r: number; from: number; to: number; opacity: number; width?: number}> = ({cx, cy, r, from, to, opacity, width = 10}) => {
  if (opacity <= 0.01) return null;
  const a0 = (from * Math.PI) / 180;
  const a1 = (to * Math.PI) / 180;
  const d = `M ${cx + Math.cos(a0) * r} ${cy + Math.sin(a0) * r} A ${r} ${r} 0 0 ${to > from ? 1 : 0} ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r}`;
  return <path d={d} fill="none" stroke="#ffffff" strokeOpacity={opacity} strokeWidth={width} strokeLinecap="round" />;
};

// ----------------------------------------------------------------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const hash01 = (i: number, seed: number) => {
  let x = Math.imul((i | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
};

/**
 * Speed streak behind a flying ball. `points` are screen px, newest first (the ball) to oldest.
 * Build them by sampling the ball's path at earlier frames and projecting with the current camera.
 */
export const BallTrail: React.FC<{points: {x: number; y: number}[]; width: number; opacity?: number; color?: string; lines?: boolean}> = ({
  points,
  width,
  opacity = 0.85,
  color = '#ffffff',
  lines = true,
}) => {
  if (points.length < 2 || opacity <= 0.01) return null;
  const n = points.length;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const q = points[Math.min(n - 1, i + 1)];
    const o = points[Math.max(0, i - 1)];
    let dx = q.x - o.x;
    let dy = q.y - o.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const w = (width / 2) * Math.pow(1 - i / (n - 1), 0.8);
    left.push(`${(p.x - dy * w).toFixed(1)} ${(p.y + dx * w).toFixed(1)}`);
    right.push(`${(p.x + dy * w).toFixed(1)} ${(p.y - dx * w).toFixed(1)}`);
  }
  const d = `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z`;
  const tail = points[n - 1];
  const head = points[0];
  return (
    <g opacity={opacity}>
      <path d={d} fill={color} opacity={0.75} />
      {lines
        ? [-1, 1].map((s) => {
            const dx = tail.x - head.x;
            const dy = tail.y - head.y;
            const l = Math.hypot(dx, dy) || 1;
            const nx = (-dy / l) * width * 0.9 * s;
            const ny = (dx / l) * width * 0.9 * s;
            return (
              <line
                key={s}
                x1={head.x + dx * 0.25 + nx}
                y1={head.y + dy * 0.25 + ny}
                x2={head.x + dx * 0.8 + nx}
                y2={head.y + dy * 0.8 + ny}
                stroke={color}
                strokeWidth={Math.max(3, width * 0.16)}
                strokeLinecap="round"
              />
            );
          })
        : null}
    </g>
  );
};

/** Spinning gold coin, size = diameter px. spin = flip phase in radians. */
export const Coin: React.FC<{x: number; y: number; size: number; spin?: number}> = ({x, y, size, spin = 0}) => {
  const sx = Math.max(0.12, Math.abs(Math.cos(spin)));
  const s = size / 40;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * sx} ${s})`}>
      <circle r={20} fill={Math.cos(spin) > 0 ? '#ffc93a' : '#e0a321'} stroke={INK()} strokeWidth={7 / Math.max(0.5, s)} />
      <circle r={11} fill="none" stroke="#e0a321" strokeWidth={4} />
      <path d="M -12 -10 A 15 15 0 0 1 0 -16" fill="none" stroke="#fff6d0" strokeWidth={4} strokeLinecap="round" />
    </g>
  );
};

/** Coins tossed from `from` into `to` (screen px) on little arcs. t: 0..1 over the toss. */
export const CoinToss: React.FC<{from: {x: number; y: number}; to: {x: number; y: number}; t: number; size: number; count?: number; seed?: number; arc?: number}> = ({
  from,
  to,
  t,
  size,
  count = 3,
  seed = 5,
  arc = 160,
}) => (
  <g>
    {Array.from({length: count}, (_, i) => {
      const local = clamp01((t - i * 0.12) / 0.6);
      if (local <= 0 || local >= 1) return null;
      const jx = (hash01(i, seed) - 0.5) * size * 1.2;
      const x = from.x + (to.x + jx - from.x) * local;
      const y = from.y + (to.y - from.y) * local - Math.sin(local * Math.PI) * arc * (0.8 + hash01(i, seed + 1) * 0.4);
      return <Coin key={i} x={x} y={y} size={size} spin={local * 14 + i} />;
    })}
  </g>
);

/** Spray of droplets (tea, water) from x,y toward `angle` degrees (0 = right, -90 = up). t: 0..1 life. */
export const Splash: React.FC<{x: number; y: number; angle: number; size: number; t: number; color?: string; count?: number; spread?: number; seed?: number}> = ({
  x,
  y,
  angle,
  size,
  t,
  color = '#b5733a',
  count = 12,
  spread = 50,
  seed = 9,
}) => {
  if (t <= 0 || t >= 1) return null;
  return (
    <g>
      {Array.from({length: count}, (_, i) => {
        const a = ((angle + (hash01(i, seed) - 0.5) * spread) * Math.PI) / 180;
        const v = size * (2.2 + hash01(i, seed + 1) * 2.4);
        const tt = t * (0.8 + hash01(i, seed + 2) * 0.4);
        const px = x + Math.cos(a) * v * tt;
        const py = y + Math.sin(a) * v * tt + tt * tt * size * 3.2;
        const r = size * (0.16 + hash01(i, seed + 3) * 0.2) * (1 - t * 0.6);
        const rot = (Math.atan2(Math.sin(a) * v + 2 * tt * size * 3.2, Math.cos(a) * v) * 180) / Math.PI;
        return (
          <g key={i} transform={`translate(${px} ${py}) rotate(${rot})`}>
            <path d={`M ${-r * 1.8} 0 C ${-r} ${-r}, ${r} ${-r}, ${r} 0 C ${r} ${r}, ${-r} ${r}, ${-r * 1.8} 0 Z`} fill={color} stroke={INK()} strokeWidth={Math.max(3, r * 0.35)} strokeLinejoin="round" />
          </g>
        );
      })}
    </g>
  );
};

/** Little dust puff where something lands. t: 0..1 life. size ~ puff width px. */
export const DustPuff: React.FC<{x: number; y: number; size: number; t: number; color?: string; seed?: number}> = ({x, y, size, t, color = '#f3e6c8', seed = 3}) => {
  if (t <= 0 || t >= 1) return null;
  const e = 1 - Math.pow(1 - t, 3);
  const fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
  return (
    <g opacity={fade}>
      {Array.from({length: 6}, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const k = Math.floor(i / 2);
        const px = x + side * (0.12 + k * 0.2 + hash01(i, seed) * 0.08) * size * e * 1.6;
        const py = y - (0.08 + k * 0.1 + hash01(i, seed + 1) * 0.08) * size * e;
        const r = size * (0.16 - k * 0.03) * (0.6 + e * 0.6);
        return <circle key={i} cx={px} cy={py} r={r} fill={color} stroke={INK()} strokeWidth={Math.max(3, r * 0.14)} />;
      })}
    </g>
  );
};

/** Bright flash on contact: white disc, rays, optional full-frame white pop. t: 0..1 life. */
export const ContactFlash: React.FC<{x: number; y: number; size: number; t: number; screen?: boolean; w?: number; h?: number}> = ({x, y, size, t, screen = true, w = 1080, h = 1920}) => {
  if (t <= 0 || t >= 1) return null;
  const grow = 0.5 + Math.min(1, t / 0.2) * 0.7;
  const fade = 1 - t;
  return (
    <g>
      {screen ? <rect x={0} y={0} width={w} height={h} fill="#ffffff" opacity={Math.max(0, 0.7 - t * 2.4)} /> : null}
      <g transform={`translate(${x} ${y}) scale(${(size * grow) / 100})`} opacity={fade}>
        {Array.from({length: 10}, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          const r0 = 60 + t * 60;
          const r1 = r0 + 70 * (1 - t);
          return <line key={i} x1={Math.cos(a) * r0} y1={Math.sin(a) * r0} x2={Math.cos(a) * r1} y2={Math.sin(a) * r1} stroke={HL()} strokeWidth={14} strokeLinecap="round" />;
        })}
        <circle r={52} fill="#ffffff" stroke={HL()} strokeWidth={10} />
      </g>
    </g>
  );
};

/** A single tear (laughing till you cry). t: 0..1 life: wells up, drops, fades. */
export const Tear: React.FC<{x: number; y: number; size: number; t: number}> = ({x, y, size, t}) => {
  if (t <= 0 || t >= 1) return null;
  const drop = t < 0.35 ? 0 : (t - 0.35) / 0.65;
  const s = (t < 0.35 ? t / 0.35 : 1) * size;
  return (
    <g transform={`translate(${x} ${y + drop * drop * size * 3}) scale(${s / 30})`} opacity={1 - drop * 0.7}>
      <path d="M 0 -18 C 8 -6, 12 2, 12 8 C 12 15, 6 20, 0 20 C -6 20, -12 15, -12 8 C -12 2, -8 -6, 0 -18 Z" fill="#8fd3ff" stroke={INK()} strokeWidth={5} strokeLinejoin="round" />
      <ellipse cx={-4} cy={6} rx={2.5} ry={4} fill="#ffffff" />
    </g>
  );
};

/** Short shudder ticks either side of a wobbling object. amp 0..1. */
export const WobbleTicks: React.FC<{x: number; y: number; r: number; amp: number; t: number}> = ({x, y, r, amp, t}) => {
  if (amp <= 0.02) return null;
  return (
    <g opacity={Math.min(1, amp * 1.5)} stroke="#ffffff" strokeWidth={Math.max(4, r * 0.16)} strokeLinecap="round" fill="none">
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${x + s * r * (1.55 + Math.sin(t * 1.7) * 0.1)} ${y})`}>
          <path d={`M 0 ${-r * 0.55} Q ${s * r * 0.25} 0 0 ${r * 0.55}`} />
          <path d={`M ${s * r * 0.35} ${-r * 0.35} Q ${s * r * 0.5} 0 ${s * r * 0.35} ${r * 0.35}`} />
        </g>
      ))}
    </g>
  );
};

/** Clip 2D children to a screen polygon (e.g. a window opening: project its 3D corners). Unique id required. */
export const ScreenClip: React.FC<{id: string; points: {x: number; y: number}[]; children: React.ReactNode}> = ({id, points, children}) => (
  <g>
    <defs>
      <clipPath id={id}>
        <polygon points={points.map((p) => `${p.x},${p.y}`).join(' ')} />
      </clipPath>
    </defs>
    <g clipPath={`url(#${id})`}>{children}</g>
  </g>
);
