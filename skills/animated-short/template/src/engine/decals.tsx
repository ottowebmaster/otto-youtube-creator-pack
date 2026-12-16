import React, {useMemo} from 'react';
import * as THREE from 'three';
import {V3} from './camera';

/**
 * Flat things on surfaces (posters, signs, pictures, rugs, floor markings) without z-fighting.
 *
 * A plane on the same plane as a wall flickers: the depth buffer cannot tell which is in front, and the
 * winner changes as the camera moves. Rules:
 *  - never put a flat thing at the wall's exact surface: lift it along the surface normal (DECAL_GAP);
 *  - stack layers 1, 2, 3 (a frame, the poster, a sticker on it) at increasing gaps;
 *  - Stage3D uses a logarithmic depth buffer, so a few millimetres are enough at any distance we shoot.
 *    (polygonOffset is set too, for scenes rendered without it.)
 *  - ContactShadow / StickShadow blobs sit 3 mm up: on a rug, lift their anchor above the rug's layers
 *    (anchor y = DECAL_GAP * layers + 0.002) or the rug covers the blob.
 */

/** Lift per layer along the surface normal, world units (5 mm). */
export const DECAL_GAP = 0.005;

const Z = new THREE.Vector3(0, 0, 1);

/** Quaternion turning local +Z to `normal`, then rolling `roll` radians about it. Floors (normal +Y) get local +Y = world -Z (away). */
export const surfaceQuat = (normal: V3, roll = 0) => {
  const n = new THREE.Vector3(...normal).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(Z, n);
  if (Math.abs(n.y) > 0.999) {
    // setFromUnitVectors picks an arbitrary twist for straight up/down; make it predictable
    q.setFromEuler(new THREE.Euler(n.y > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0));
  }
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll));
  return q;
};

export type DecalProps = {
  /** a point ON the surface (the wall face, the floor top), centre of the decal */
  pos: V3;
  /** surface normal pointing out of the surface toward the viewer: [0,0,1] front wall, [0,1,0] floor */
  normal: V3;
  /** [width, height] in world units; for a round decal the diameter is size[0] */
  size: [number, number];
  /** 'rect' (default) or 'circle' (clock faces, plates, round stickers) */
  shape?: 'rect' | 'circle';
  /** texture (CanvasTexture etc.) or a flat colour */
  map?: THREE.Texture;
  color?: string;
  /** roll in the surface plane, radians */
  roll?: number;
  /** stacking layer, 1 = on the wall, 2 = on top of layer 1 ... */
  layer?: number;
  /** extra lift along the normal (world units) */
  offset?: number;
  /** texture has transparent parts (stickers, cut-out letters) */
  transparent?: boolean;
  opacity?: number;
  rough?: number;
  /** emissive glow (lit signs) */
  emissive?: string;
  emissiveIntensity?: number;
  receiveShadow?: boolean;
  /** custom material instead of the default matte one */
  children?: React.ReactNode;
};

/** A flat rectangle laid on a surface, lifted off it so it never z-fights. */
export const Decal: React.FC<DecalProps> = ({
  pos,
  normal,
  size,
  shape = 'rect',
  map,
  color = '#ffffff',
  roll = 0,
  layer = 1,
  offset = 0,
  transparent = false,
  opacity = 1,
  rough = 0.9,
  emissive,
  emissiveIntensity = 1,
  receiveShadow = true,
  children,
}) => {
  const q = useMemo(() => surfaceQuat(normal, roll), [normal[0], normal[1], normal[2], roll]);
  const n = new THREE.Vector3(...normal).normalize();
  const lift = DECAL_GAP * layer + offset;
  return (
    <mesh position={[pos[0] + n.x * lift, pos[1] + n.y * lift, pos[2] + n.z * lift]} quaternion={q} renderOrder={layer} receiveShadow={receiveShadow}>
      {shape === 'circle' ? <circleGeometry args={[size[0] / 2, 48]} /> : <planeGeometry args={size} />}
      {children ?? (
        <meshStandardMaterial
          map={map ?? null}
          color={color}
          roughness={rough}
          transparent={transparent || opacity < 1}
          opacity={opacity}
          depthWrite={!(transparent || opacity < 1)}
          emissive={emissive ?? '#000000'}
          emissiveMap={emissive && map ? map : null}
          emissiveIntensity={emissiveIntensity}
          polygonOffset
          polygonOffsetFactor={-1 * layer}
          polygonOffsetUnits={-4 * layer}
        />
      )}
    </mesh>
  );
};

/**
 * A group whose local frame sits on a surface: origin at `pos` lifted by `offset` along `normal`,
 * local +Z out of the surface, local +X along it, local +Y up the wall (on a floor: +Y points away, -Z world).
 * Children are ordinary 3D (a framed picture made of RBoxes, a shelf, a clock). Give solid children some depth
 * of their own; for flat children use <Decal> inside with normal [0,0,1] and pos [x,y,0].
 */
export const OnWall: React.FC<{pos: V3; normal: V3; offset?: number; roll?: number; children: React.ReactNode}> = ({pos, normal, offset = DECAL_GAP * 2, roll = 0, children}) => {
  const q = useMemo(() => surfaceQuat(normal, roll), [normal[0], normal[1], normal[2], roll]);
  const n = new THREE.Vector3(...normal).normalize();
  return (
    <group position={[pos[0] + n.x * offset, pos[1] + n.y * offset, pos[2] + n.z * offset]} quaternion={q}>
      {children}
    </group>
  );
};
