import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Layer2D, Outfit, PROP, PropType, StickFigure, StickHand, rigFor, useFrameSize} from '../engine';
import {ThemeProvider, mix, useTheme} from '../theme';

/**
 * An episode's cast on one sheet, in the committed theme: each member twice (facing the camera, and turned
 * with their prop), name and id underneath. `npm run cast -- episodes/NNN-slug` renders it from the top-level
 * `cast` of shots.json to out/work/eNNN/cast.png.
 */

export type CastSheetMember = {id: string; name?: string; outfit: Outfit; holds?: string; note?: string};
export type CastSheetProps = {title?: string; cast: CastSheetMember[]};

const Inner: React.FC<CastSheetProps> = ({title, cast}) => {
  const t = useTheme();
  const fr = useFrameSize();
  const p = t.palette;
  const r = rigFor(t);
  const n = Math.max(1, cast.length);
  // one member per cell: on a vertical frame one column up to 3 members, then 2; on a wide frame up to 4 columns
  const cols = fr.w > fr.h ? Math.min(4, n) : n <= 3 ? 1 : 2;
  const rows = Math.ceil(n / cols);
  const top = fr.h * 0.08;
  const cellW = fr.w / cols;
  const cellH = (fr.h - top - fr.h * 0.03) / rows;
  // the pair, in su: the front view, a gap, the turned view and its held prop (the longest kit prop is about
  // 130 units, drawn 1.25 x); the cell is fitted to that whole width so a wide prop is never cut
  const half = Math.max(r.headW / 2, r.shoulderX + 34);
  const holdsAny = cast.some((m) => m.holds && m.holds in PROP);
  const reachR = holdsAny ? Math.max(half, r.shoulderX + r.arm * 0.5 + 135 * 1.25) : half;
  const pairSu = half + 60 + half + reachR;
  const k = Math.min((cellH * 0.62) / 300, (cellW * 0.9) / pairSu);
  const leftX = (cx: number) => cx - (pairSu * k) / 2 + half * k;
  const rightX = (cx: number) => leftX(cx) + (half + 60 + half) * k;
  const label = Math.max(22, Math.min(46, cellH * 0.06));
  const hold = (m: CastSheetMember): [StickHand | null, StickHand | null] | undefined => {
    if (!m.holds || !(m.holds in PROP)) return undefined;
    return [null, {x: r.shoulderX + r.arm * 0.5, y: r.shoulderY + r.arm * 0.95, holds: m.holds as PropType, angle: -10}];
  };
  return (
    <AbsoluteFill style={{background: `linear-gradient(${mix(p.skyTop, p.paper, 0.5)}, ${mix(p.skyBottom, p.paper, 0.5)})`}}>
      <div style={{position: 'absolute', top: top * 0.3, width: '100%', textAlign: 'center', fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 700, fontSize: label * 1.2, color: p.dark}}>
        {title ?? 'Cast'}
      </div>
      <Layer2D>
        {cast.map((m, i) => {
          const cx = (i % cols) * cellW + cellW / 2;
          const base = top + Math.floor(i / cols) * cellH + cellH * 0.78;
          return (
            <g key={m.id}>
              <rect x={cx - cellW / 2 + 12} y={base - cellH * 0.74} width={cellW - 24} height={cellH * 0.94} rx={18} fill={p.paper} opacity={0.55} />
              <ellipse cx={leftX(cx)} cy={base + 3} rx={60 * k} ry={10 * k} fill={p.shadow} opacity={0.2} />
              <ellipse cx={rightX(cx)} cy={base + 3} rx={60 * k} ry={10 * k} fill={p.shadow} opacity={0.2} />
              <StickFigure id={`cs-${i}-a`} outfit={m.outfit} placement={{x: leftX(cx), y: base, k}} pose={{facing: 0, expr: 'neutral'}} />
              <StickFigure id={`cs-${i}-b`} outfit={m.outfit} placement={{x: rightX(cx), y: base, k}} pose={{facing: 0.55, expr: 'happy', hands: hold(m)}} />
            </g>
          );
        })}
      </Layer2D>
      {cast.map((m, i) => {
        const cx = (i % cols) * cellW + cellW / 2;
        const base = top + Math.floor(i / cols) * cellH + cellH * 0.78;
        return (
          <div key={m.id} style={{position: 'absolute', left: cx - cellW / 2, width: cellW, top: base + label * 0.5, textAlign: 'center', fontFamily: 'Helvetica, Arial, sans-serif', color: p.dark}}>
            <div style={{fontSize: label, fontWeight: 700}}>{m.name ?? m.id}</div>
            <div style={{fontSize: label * 0.6, opacity: 0.7}}>{m.name && m.name !== m.id ? m.id : ''}{m.holds ? `${m.name && m.name !== m.id ? ' · ' : ''}holds ${m.holds}` : ''}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const CastSheet: React.FC<CastSheetProps> = (props) => (
  <ThemeProvider>
    <Inner {...props} />
  </ThemeProvider>
);
