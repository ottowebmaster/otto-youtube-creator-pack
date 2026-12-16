import React from 'react';
import {currentTheme, ink as themeInk, themeFontFamily} from '../theme';
import {clamp, ease} from './motion';

/**
 * Odometer: a row of digit drums that spin and land one after another on `text` (e.g. "2,000+").
 * While a drum spins it is motion-blurred so no in-between number can be read: only the final text
 * is ever legible (house rule: no invented numbers on screen). Commas and symbols are fixed plates
 * that pop in as their neighbours land. Frame pixels; (x, y) is the centre of the row.
 *
 * `t` runs 0..1 across the roll (left to right, the last drum lands at 1); keep it running past 1 for
 * the bounce and for a trailing plate (the + of "2,000+") to pop in.
 */
export const Odometer: React.FC<{
  text: string;
  x: number;
  y: number;
  /** height of one digit cell, px */
  h: number;
  t: number;
  id: string;
  ink?: string;
  paper?: string;
}> = ({text, x, y, h, t, id, ink = themeInk(), paper = currentTheme().palette.paper}) => {
  const chars = text.split('');
  const w = h * 0.68;
  const narrow = (c: string) => c === ',' || c === '.';
  const widths = chars.map((c) => (narrow(c) ? w * 0.42 : w));
  const total = widths.reduce((a, b) => a + b, 0);
  const digits = chars.map((c, i) => ({c, i})).filter((d) => /\d/.test(d.c));
  const stopOf = (k: number) => 0.45 + (0.55 * (k + 1)) / digits.length;
  let cx = x - total / 2;
  const items = chars.map((c, i) => {
    const cw = widths[i];
    const left = cx;
    cx += cw;
    const mid = left + cw / 2;
    if (/\d/.test(c)) {
      const k = digits.findIndex((d) => d.i === i);
      const stop = stopOf(k);
      const target = Number(c);
      // drum position in digit steps: constant fast spin (always blurred), then a hard stop on the
      // target with a small decaying bounce, so no in-between digit is ever sharp
      const u = clamp(t / stop);
      const spins = 3 + k;
      const after = Math.max(0, t - stop) * 60;
      const bounce = u < 1 ? 0 : 0.22 * Math.sin(after * 1.9) * Math.exp(-after * 0.55);
      const pos = target + 10 * spins * (1 - u) - bounce;
      const blur = u < 1 ? h * 0.32 : 0;
      const frac = pos - Math.floor(pos);
      const base = Math.floor(pos);
      const clip = `${id}-c${i}`;
      const filt = `${id}-b${i}`;
      return (
        <g key={i}>
          <defs>
            <clipPath id={clip}>
              <rect x={left + 3} y={y - h / 2} width={cw - 6} height={h} rx={h * 0.12} />
            </clipPath>
            <filter id={filt} x="-20%" y="-50%" width="140%" height="200%">
              <feGaussianBlur stdDeviation={`0 ${blur.toFixed(2)}`} />
            </filter>
          </defs>
          <rect x={left + 3} y={y - h / 2} width={cw - 6} height={h} rx={h * 0.12} fill={paper} stroke={ink} strokeWidth={6} />
          <g clipPath={`url(#${clip})`}>
            <g filter={blur > 0.3 ? `url(#${filt})` : undefined}>
              {[-1, 0, 1, 2].map((o) => {
                const n = (((base + o) % 10) + 10) % 10;
                const dy = (o - frac) * h;
                return (
                  <text key={o} x={mid} y={y + dy + h * 0.33} textAnchor="middle" fontFamily={themeFontFamily()} fontWeight={700} fontSize={h * 0.86} fill={ink}>
                    {n}
                  </text>
                );
              })}
            </g>
            {/* drum shading top and bottom */}
            <rect x={left} y={y - h / 2} width={cw} height={h * 0.18} fill={ink} opacity={0.18} />
            <rect x={left} y={y + h / 2 - h * 0.18} width={cw} height={h * 0.18} fill={ink} opacity={0.18} />
          </g>
          <rect x={left + 3} y={y - h / 2} width={cw - 6} height={h} rx={h * 0.12} fill="none" stroke={ink} strokeWidth={6} />
        </g>
      );
    }
    // fixed plates (comma, plus): pop in when the drum before them has landed
    const prevDigit = digits.filter((d) => d.i < i).length - 1;
    const at = prevDigit >= 0 ? stopOf(prevDigit) : 0;
    const p = clamp((t - at) / 0.08);
    const s = p <= 0 ? 0 : ease.outBack(p);
    return (
      <text
        key={i}
        x={mid}
        y={y + h * (narrow(c) ? 0.42 : 0.33)}
        textAnchor="middle"
        fontFamily={themeFontFamily()}
        fontWeight={700}
        fontSize={h * (narrow(c) ? 0.9 : 0.95)}
        fill={c === '+' ? currentTheme().palette.highlight : paper}
        stroke={ink}
        strokeWidth={narrow(c) ? 5 : 8}
        paintOrder="stroke"
        transform={`translate(${mid} ${y}) scale(${s}) translate(${-mid} ${-y})`}
      >
        {c}
      </text>
    );
  });
  return <g>{items}</g>;
};
