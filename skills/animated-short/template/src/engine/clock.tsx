import {currentTheme} from '../theme';
import React from 'react';
import {V3} from './camera';
import {Paint, RBox} from './Stage3D';

/**
 * A round wall or platform clock with hands and twelve ticks, no numerals.
 *  - hours: time of day as a decimal (12.5 = half past twelve, 13.5 = half past one). The hour hand sits
 *    between the hours, the minute hand on the minutes.
 *  - seconds: optional sweeping second hand (0..60, wraps).
 *  - glow 0..1: the face lights warm yellow.
 * Faces +Z of its group; the face is a disc inside a rim, the hands stand off it, so nothing shares a plane.
 */
export type ClockFaceProps = {
  pos: V3;
  rotY?: number;
  r?: number;
  hours: number;
  seconds?: number;
  glow?: number;
  rim?: string;
  face?: string;
  hand?: string;
  second?: string;
  /** a short stalk up to a bracket (platform clocks hang from one) */
  stalk?: number;
  /** a second face on the back (a double-sided platform clock) */
  twoSided?: boolean;
};

const lerpHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => {
    const x = (pa >> s) & 255;
    const y = (pb >> s) & 255;
    return Math.round(x + (y - x) * t);
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

const Face: React.FC<{r: number; hours: number; seconds?: number; glow: number; face: string; hand: string; second: string}> = ({r, hours, seconds, glow, face, hand, second}) => {
  const h = ((hours % 12) + 12) % 12;
  const m = hours - Math.floor(hours);
  const aH = -(h / 12) * Math.PI * 2;
  const aM = -m * Math.PI * 2;
  const faceCol = lerpHex(face, '#ffe26a', glow);
  const z0 = 0.045 * (r / 0.24);
  return (
    <group>
      <mesh position={[0, 0, z0]}>
        <circleGeometry args={[r * 0.86, 40]} />
        <meshStandardMaterial color={faceCol} emissive="#ffd23f" emissiveIntensity={glow * 0.9} roughness={0.8} />
      </mesh>
      {Array.from({length: 12}, (_, i) => {
        const a = (i * Math.PI) / 6;
        const big = i % 3 === 0;
        return (
          <RBox
            key={i}
            size={[r * (big ? 0.085 : 0.06), r * (big ? 0.2 : 0.14), 0.006]}
            pos={[Math.sin(a) * r * 0.7, Math.cos(a) * r * 0.7, z0 + 0.006]}
            rot={[0, 0, -a]}
            r={0.003}
            color={hand}
            cast={false}
          />
        );
      })}
      {/* hour hand (short, wide), minute hand (long), each pivoting at the centre */}
      <group position={[0, 0, z0 + 0.014]} rotation={[0, 0, aH]}>
        <RBox size={[r * 0.11, r * 0.5, 0.008]} pos={[0, r * 0.2, 0]} r={0.004} color={hand} cast={false} />
      </group>
      <group position={[0, 0, z0 + 0.024]} rotation={[0, 0, aM]}>
        <RBox size={[r * 0.075, r * 0.74, 0.008]} pos={[0, r * 0.3, 0]} r={0.004} color={hand} cast={false} />
      </group>
      {seconds !== undefined ? (
        <group position={[0, 0, z0 + 0.034]} rotation={[0, 0, -((seconds % 60) / 60) * Math.PI * 2]}>
          <RBox size={[r * 0.025, r * 0.82, 0.005]} pos={[0, r * 0.28, 0]} r={0.002} color={second} cast={false} />
          <mesh position={[0, -r * 0.1, 0]}>
            <circleGeometry args={[r * 0.05, 14]} />
            <meshStandardMaterial color={second} />
          </mesh>
        </group>
      ) : null}
      <mesh position={[0, 0, z0 + 0.04]}>
        <circleGeometry args={[r * 0.07, 16]} />
        <meshStandardMaterial color={hand} />
      </mesh>
    </group>
  );
};

export const ClockFace: React.FC<ClockFaceProps> = ({pos, rotY = 0, r = 0.24, hours, seconds, glow = 0, rim = currentTheme().palette.dark, face = currentTheme().palette.paper, hand = currentTheme().palette.dark, second = currentTheme().palette.rival1, stalk = 0, twoSided = false}) => (
  <group position={pos} rotation={[0, rotY, 0]}>
    <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[r, r, 0.08 * (r / 0.24), 36]} />
      <Paint color={rim} />
    </mesh>
    <Face r={r} hours={hours} seconds={seconds} glow={glow} face={face} hand={hand} second={second} />
    {twoSided ? (
      <group rotation={[0, Math.PI, 0]}>
        <Face r={r} hours={hours} seconds={seconds} glow={glow} face={face} hand={hand} second={second} />
      </group>
    ) : null}
    {stalk > 0 ? <RBox size={[0.03, stalk, 0.03]} pos={[0, r + stalk / 2, 0]} r={0.01} color={rim} /> : null}
  </group>
);
