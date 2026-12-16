import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender} from 'remotion';
import {Layer2D, PROP, PROP_SCALE, PropType, Scene, useFrameSize} from '../engine';
import {SetView, useSet} from '../sets';
import {PreviewProp, SetName, ThemeProvider, mix, useTheme} from '../theme';

/**
 * Two utility stills, in the committed theme:
 *  - SetStill {set, props, title?}: one starter set dressed with props and nobody in it, seen from the set's
 *    own camera (the end of its push). `npm run setstill -- room` or `-- episodes/NNN-slug`.
 *  - PropsSheet: every hand prop at rest in a hand (angle 0: the handle at the hand dot, pointing along +x),
 *    with its tip marked and its size in su. `npm run props` also writes the measurements to out/work/props.json.
 */

export type SetStillProps = {set: SetName; props: PreviewProp[]; title?: string};

const SetStillInner: React.FC<SetStillProps> = ({set: name, props, title}) => {
  const t = useTheme();
  const set = useSet(name, props, t);
  return (
    <AbsoluteFill>
      <Scene id="setstill" pose={set.cam.to} set={(s) => <SetView set={set}>{s}</SetView>} occluders={set.occluders} people={[]} />
      {title ? (
        <div style={{position: 'absolute', top: 24, left: 24, padding: '8px 16px', borderRadius: 10, background: 'rgba(0,0,0,0.55)', color: '#fff', fontFamily: 'Helvetica, Arial, sans-serif', fontSize: 34, fontWeight: 700}}>{title}</div>
      ) : null}
    </AbsoluteFill>
  );
};

export const SetStill: React.FC<SetStillProps> = (p) => (
  <ThemeProvider>
    <SetStillInner {...p} />
  </ThemeProvider>
);

export type PropBox = {name: string; x0: number; x1: number; y0: number; y1: number};

const PropCell: React.FC<{name: PropType; x: number; y: number; k: number; cw: number; onBox: (b: PropBox) => void}> = ({name, x, y, k, cw, onBox}) => {
  const ref = useRef<SVGGElement>(null);
  const [box, setBox] = useState<PropBox | null>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const b = ref.current.getBBox();
    // getBBox is in the group's own units: the prop's units scaled by PROP_SCALE (su)
    const out = {name, x0: b.x * PROP_SCALE, x1: (b.x + b.width) * PROP_SCALE, y0: b.y * PROP_SCALE, y1: (b.y + b.height) * PROP_SCALE};
    setBox(out);
    onBox(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const P = PROP[name];
  const s = k * PROP_SCALE;
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* +x axis: the way a held prop points at angle 0 */}
      <line x1={-30} y1={0} x2={cw * 0.72} y2={0} stroke="#9aa3b8" strokeWidth={2} strokeDasharray="6 6" />
      <g transform={`scale(${s})`} ref={ref}>
        <P />
      </g>
      <circle r={9} fill="#e8b48c" stroke="#333" strokeWidth={2} />
      {box ? <circle cx={box.x1 * k} cy={0} r={7} fill="#e4572e" /> : null}
      <text x={-cw * 0.22} y={78} textAnchor="start" fontFamily="Helvetica, Arial, sans-serif" fontSize={24} fontWeight={700} fill="#222">
        {name}
      </text>
      {box ? (
        <text x={-cw * 0.22} y={100} textAnchor="start" fontFamily="Helvetica, Arial, sans-serif" fontSize={16} fill="#555">
          {`x ${Math.round(box.x0)}..${Math.round(box.x1)}  y ${Math.round(box.y0)}..${Math.round(box.y1)} su`}
        </text>
      ) : null}
    </g>
  );
};

const PropsSheetInner: React.FC = () => {
  const t = useTheme();
  const fr = useFrameSize();
  const names = Object.keys(PROP) as PropType[];
  const cols = fr.w > fr.h ? 8 : 5;
  const rows = Math.ceil(names.length / cols);
  const cw = fr.w / cols;
  const ch = (fr.h - 110) / rows;
  // the longest prop (about 280 su) fits the cell width, the tallest (about 230 su across) the cell height
  const k = Math.min((cw * 0.72) / 290, (ch - 50) / 240);
  const [handle] = useState(() => delayRender('measuring props'));
  const boxes = useRef<PropBox[]>([]);
  const onBox = (b: PropBox) => {
    boxes.current.push(b);
    if (boxes.current.length === names.length) {
      // the render script reads this line (out/work/props.json)
      console.log('PROPBOXES ' + JSON.stringify(boxes.current));
      continueRender(handle);
    }
  };
  return (
    <AbsoluteFill style={{background: mix(t.palette.paper, '#ffffff', 0.5)}}>
      <div style={{position: 'absolute', top: 20, width: '100%', textAlign: 'center', fontFamily: 'Helvetica, Arial, sans-serif', fontSize: 34, fontWeight: 700, color: '#222'}}>
        Hand props at rest (angle 0): hand dot = handle, red dot = tip, dashed line = +x
      </div>
      <Layer2D>
        {names.map((n, i) => (
          <PropCell key={n} name={n} x={(i % cols) * cw + cw * 0.24} y={100 + Math.floor(i / cols) * ch + ch * 0.42} k={k} cw={cw} onBox={onBox} />
        ))}
      </Layer2D>
    </AbsoluteFill>
  );
};

export const PropsSheet: React.FC = () => (
  <ThemeProvider>
    <PropsSheetInner />
  </ThemeProvider>
);
