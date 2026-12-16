import React, {useLayoutEffect, useMemo} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {AbsoluteFill} from 'remotion';
import {CamPose, V3, applyPose} from './camera';
import {useFrameSize} from './frame';
import {rand} from './motion';
import {Theme, currentTheme, useTheme} from '../theme';

/**
 * The 3D layer and its building blocks. Everything here reads the active theme (theme.scene, theme.palette,
 * theme.grade, theme.fog): geometry rounding and segment counts, the material, the lights, the background
 * and the fog. Sets never hardcode a look: they build from RBox / Paint / ThemeLights / ThemeSky.
 */

const SceneCamera: React.FC<{pose: CamPose; aspect: number}> = ({pose, aspect}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  // layout effect: runs before @remotion/three advances the frame
  useLayoutEffect(() => {
    applyPose(camera, pose, aspect);
  });
  return null;
};

/**
 * The 3D layer of a shot. Children are R3F elements. By default it also draws the theme's background, fog
 * and lights (pass sky={false} / lights={false} to build your own).
 * `lightTarget` / `shadowSize`: where the key light aims and how big an area (world units) gets shadows.
 */
export const Stage3D: React.FC<{
  pose: CamPose;
  children: React.ReactNode;
  sky?: boolean;
  lights?: boolean;
  lightTarget?: V3;
  shadowSize?: number;
}> = ({pose, children, sky = true, lights = true, lightTarget = [0, 0.5, -1], shadowSize = 5}) => {
  const fr = useFrameSize();
  const t = useTheme();
  const g = t.grade;
  return (
    <AbsoluteFill style={{filter: `saturate(${g.saturation}) contrast(${g.contrast}) brightness(${g.brightness})`}}>
      <ThreeCanvas
        width={fr.w}
        height={fr.h}
        dpr={1}
        shadows={{type: THREE.PCFShadowMap}}
        // logarithmic depth: precision is relative to distance, so surfaces a few mm apart do not z-fight.
        // It cannot separate surfaces at exactly the same depth: lift flat things off walls with <Decal> / <OnWall>.
        gl={{antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true}}
        camera={{fov: pose.fov, position: pose.pos, near: 0.02, far: 200}}
        onCreated={({gl}) => {
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = t.scene.light.exposure;
        }}
      >
        <SceneCamera pose={pose} aspect={fr.w / fr.h} />
        {sky ? <ThemeSky /> : null}
        {lights ? <ThemeLights target={lightTarget} shadowSize={shadowSize} /> : null}
        {children}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- background and fog

/** Fog near / far distances (world units) for a density 0..1. Density 0 = no fog. */
export const fogRange = (density: number): [number, number] => {
  const near = 2 + 8 * (1 - density);
  return [near, near + 4 + 12 * (1 - density)];
};

const bgCache = new Map<string, THREE.Texture>();

/** The theme's background texture: a vertical gradient, a flat colour, or paper with grain and fibres (drawn in code). */
export const backgroundTexture = (t: Theme): THREE.Texture | THREE.Color => {
  const b = t.scene.background;
  const {skyTop, skyBottom} = t.palette;
  if (b.style === 'flat') return new THREE.Color(skyTop);
  const key = `${b.style}|${skyTop}|${skyBottom}|${b.texture}`;
  const hit = bgCache.get(key);
  if (hit) return hit;
  let tex: THREE.Texture;
  if (b.style === 'gradient') {
    tex = gradientTexture([
      [0, skyTop],
      [1, skyBottom],
    ]);
  } else {
    // paper: base colour with seeded grain, soft blotches and fibres
    const W = 512;
    const H = 910;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, skyTop);
    g.addColorStop(1, skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const k = b.texture;
    for (let i = 0; i < 60; i++) {
      const x = rand(i, 11) * W;
      const y = rand(i, 12) * H;
      const r = 30 + rand(i, 13) * 120;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      const dark = rand(i, 14) > 0.5;
      rg.addColorStop(0, dark ? `rgba(90,60,30,${0.05 * k})` : `rgba(255,255,255,${0.08 * k})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const img = ctx.getImageData(0, 0, W, H);
    for (let p = 0; p < W * H; p++) {
      const n = (rand(p, 21) - 0.5) * 34 * k;
      img.data[p * 4] += n;
      img.data[p * 4 + 1] += n;
      img.data[p * 4 + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
    ctx.lineCap = 'round';
    for (let i = 0; i < 260 * k; i++) {
      const x = rand(i, 31) * W;
      const y = rand(i, 32) * H;
      const a = rand(i, 33) * Math.PI * 2;
      const l = 4 + rand(i, 34) * 14;
      ctx.strokeStyle = rand(i, 35) > 0.5 ? 'rgba(80,55,30,0.16)' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  bgCache.set(key, tex);
  return tex;
};

/** Background and fog from the theme. Inside Stage3D (it is drawn there by default). */
export const ThemeSky: React.FC<{fog?: boolean}> = ({fog = true}) => {
  // inside the R3F canvas: read the module-level active theme (React context may not cross the canvas)
  const t = currentTheme();
  const bg = backgroundTexture(t);
  const [near, far] = fogRange(t.fog.density);
  return (
    <>
      <primitive attach="background" object={bg} />
      {fog && t.fog.density > 0 ? <fog attach="fog" args={[t.fog.color, near, far]} /> : null}
    </>
  );
};

// ---------------------------------------------------------------- materials and geometry

let toonCache: {bands: number; tex: THREE.DataTexture} | null = null;
const toonGradient = (bands = 3) => {
  if (toonCache && toonCache.bands === bands) return toonCache.tex;
  const data = new Uint8Array(bands * 4);
  for (let i = 0; i < bands; i++) {
    const v = Math.round(90 + (165 * i) / (bands - 1));
    data.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, bands, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  toonCache = {bands, tex};
  return tex;
};

export type MatProps = {color: string; rough?: number; metal?: number; flat?: boolean; emissive?: string; emissiveIntensity?: number};

/**
 * The house material, from theme.scene.material: 'matte' (rough), 'satin' (soft highlights) or 'toon' (3 bands).
 * `rough` overrides the roughness for one object (glass, metal); 'sharp' geometry forces flat shading.
 */
export const Paint: React.FC<MatProps> = ({color, rough, metal = 0, flat = false, emissive, emissiveIntensity = 1}) => {
  const s = currentTheme().scene;
  const flatShading = flat || s.geometry.style === 'sharp';
  if (s.material.style === 'toon') {
    return <meshToonMaterial color={color} gradientMap={toonGradient(3)} emissive={emissive ?? '#000000'} emissiveIntensity={emissiveIntensity} />;
  }
  const r = rough ?? (s.material.style === 'satin' ? Math.min(s.material.roughness, 0.55) : s.material.roughness);
  return <meshStandardMaterial color={color} roughness={r} metalness={metal} flatShading={flatShading} emissive={emissive ?? '#000000'} emissiveIntensity={emissiveIntensity} />;
};

/** Curve segments for round things (cylinders, spheres), from theme.scene.geometry.segments. `base` is the count at 12. */
export const seg = (base = 12) => Math.max(3, Math.round((base * currentTheme().scene.geometry.segments) / 12));

/** Corner radius for a box of this size, from theme.scene.geometry (style and bevel). */
export const cornerRadius = (size: V3, r: number) => {
  const g = currentTheme().scene.geometry;
  const m = Math.min(size[0], size[1], size[2]);
  if (g.style === 'sharp') return Math.min(r * g.bevel * 0.3, m * 0.05);
  if (g.style === 'clay') return Math.max(r * g.bevel, m * 0.12 * g.bevel);
  return r * g.bevel;
};

const boxCache = new Map<string, THREE.BufferGeometry>();
const roundedBox = (w: number, h: number, d: number, r: number, segs: number) => {
  const key = [w, h, d, r, segs].join(',');
  let g = boxCache.get(key);
  if (!g) {
    const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    g = rr <= 1e-3 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, segs, rr);
    boxCache.set(key, g);
  }
  return g;
};

/** Box with rounded edges (rounding from the theme), positioned by its centre. The workhorse of every set. */
export const RBox: React.FC<{size: V3; pos: V3; rot?: V3; r?: number; cast?: boolean; receive?: boolean} & MatProps> = ({
  size,
  pos,
  rot,
  r = 0.03,
  cast = true,
  receive = true,
  ...mat
}) => {
  const g = currentTheme().scene.geometry;
  const segs = g.style === 'sharp' ? 1 : Math.max(2, Math.round(g.segments / 4));
  return (
    <mesh geometry={roundedBox(size[0], size[1], size[2], cornerRadius(size, r), segs)} position={pos} rotation={rot} castShadow={cast} receiveShadow={receive}>
      <Paint {...mat} />
    </mesh>
  );
};

/** Cylinder (or cone with r0 != r1) standing on `pos` (its base), segments from the theme. */
export const Cyl: React.FC<{pos: V3; r: number; r0?: number; h: number; rot?: V3; cast?: boolean} & MatProps> = ({pos, r, r0, h, rot, cast = true, ...mat}) => (
  <mesh position={[pos[0], pos[1] + h / 2, pos[2]]} rotation={rot} castShadow={cast} receiveShadow>
    <cylinderGeometry args={[r, r0 ?? r, h, seg(16)]} />
    <Paint {...mat} />
  </mesh>
);

/** Sphere (or squashed blob with `scale`), segments from the theme. 'sharp' gives a low-poly ball. */
export const Ball: React.FC<{pos: V3; r: number; scale?: V3; cast?: boolean} & MatProps> = ({pos, r, scale, cast = true, ...mat}) => {
  const sharp = currentTheme().scene.geometry.style === 'sharp';
  return (
    <mesh position={pos} scale={scale} castShadow={cast} receiveShadow>
      {sharp ? <icosahedronGeometry args={[r, 1]} /> : <sphereGeometry args={[r, seg(18), seg(12)]} />}
      <Paint {...mat} />
    </mesh>
  );
};

/** Radial soft blob texture (for contact shadows and glows). */
let blobTex: THREE.Texture | null = null;
export const blobTexture = () => {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
};

/** Soft contact shadow lying on the ground at `pos`, in the theme's shadow colour. */
export const ContactShadow: React.FC<{pos: V3; w: number; d: number; opacity?: number; color?: string}> = ({pos, w, d, opacity, color}) => {
  const t = currentTheme();
  return (
    <mesh position={[pos[0], pos[1] + 0.003, pos[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={blobTexture()} color={color ?? t.palette.shadow} transparent opacity={(opacity ?? 0.55) * (t.scene.shadows.opacity / 0.45)} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};

// ---------------------------------------------------------------- lights

/** A lighting rig with explicit values: key with shadows, fill, sky/ground bounce. */
export const Lights: React.FC<{
  key3: V3;
  keyColor: string;
  keyIntensity: number;
  fill3: V3;
  fillColor: string;
  fillIntensity: number;
  sky: string;
  ground: string;
  hemi: number;
  target?: V3;
  shadowSize?: number;
  softness?: number;
}> = ({key3, keyColor, keyIntensity, fill3, fillColor, fillIntensity, sky, ground, hemi, target = [0, 0, 0], shadowSize = 4, softness = 0.5}) => {
  const tgt = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...target);
    return o;
  }, [target[0], target[1], target[2]]);
  return (
    <group>
      <primitive object={tgt} />
      <hemisphereLight args={[sky, ground, hemi]} />
      <directionalLight
        position={key3}
        color={keyColor}
        intensity={keyIntensity}
        castShadow
        target={tgt}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-shadowSize}
        shadow-camera-right={shadowSize}
        shadow-camera-top={shadowSize}
        shadow-camera-bottom={-shadowSize}
        shadow-camera-near={0.1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={1 + softness * 14}
      />
      <directionalLight position={fill3} color={fillColor} intensity={fillIntensity} target={tgt} />
    </group>
  );
};

/** Key light direction (unit-ish vector times distance) from the theme's angle and elevation. */
export const keyPosition = (t: Theme, target: V3 = [0, 0, 0], dist = 8): V3 => {
  const a = (t.scene.light.keyAngle * Math.PI) / 180;
  const e = (t.scene.light.keyElevation * Math.PI) / 180;
  return [target[0] + Math.sin(a) * Math.cos(e) * dist, target[1] + Math.sin(e) * dist, target[2] + Math.cos(a) * Math.cos(e) * dist];
};

/** The theme's lights (Stage3D draws them unless lights={false}). */
export const ThemeLights: React.FC<{target?: V3; shadowSize?: number}> = ({target = [0, 0.5, -1], shadowSize = 5}) => {
  const t = currentTheme();
  const L = t.scene.light;
  const k = keyPosition(t, target);
  const fill: V3 = [target[0] - (k[0] - target[0]) * 0.8, target[1] + 2.5, target[2] + 5];
  return (
    <Lights
      key3={k}
      keyColor={L.keyColor}
      keyIntensity={L.keyIntensity}
      fill3={fill}
      fillColor={L.fillColor}
      fillIntensity={L.fillIntensity}
      sky={L.ambientSky}
      ground={L.ambientGround}
      hemi={L.ambient}
      target={target}
      shadowSize={shadowSize}
      softness={t.scene.shadows.softness}
    />
  );
};

/** Vertical gradient CanvasTexture (top colour first). */
export const gradientTexture = (stops: [number, string][], w = 4, h = 256) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
