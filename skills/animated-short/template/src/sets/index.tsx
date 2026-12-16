import React, {useMemo} from 'react';
import {
  CHAR_H,
  CamPose,
  Decal,
  FreeDoor,
  KIT,
  KitEntry,
  Occluder,
  Opening,
  Placed,
  Prop3D,
  PropKind,
  PROP_KINDS,
  RBox,
  Rug,
  V3,
  WallProp,
  WallSpec,
  WallWithOpening,
  propOccluder,
  tableHeightFor,
  wallNormal,
  wallOccluders,
  wallPoint,
} from '../engine';
import {PreviewProp, SetName, Theme, clearOf, currentTheme, mix, shade} from '../theme';

export type {SetName};

/**
 * The four starter sets. Each takes a list of props from the kit (src/engine/props3d.tsx) and lays them out:
 * a prop without x/z goes to the next free slot of its kind (wall, back, mid, floor, far, sky); a prop with
 * x/z goes exactly there. buildSet() is plain data (positions, occluders, where people stand, a camera), so a
 * shot can read it; <SetView> draws it inside <Stage3D>.
 *
 *  room     interior: back wall with real windows and a door, floor, a garden seen through the windows
 *  street   pavement in front of three house fronts, each with a real door and windows
 *  outdoor  open ground to a horizon, trees and bushes in the distance
 *  stage    explainer backdrop: a back wall in the accent colour, a low platform, side curtains
 *
 * Add a set: copy one of the builders below, give it slots and a ground, register it in SETS.
 */


export type SetLayout = {
  name: SetName;
  /** placed props, all kinds */
  props: Placed[];
  /** the back wall (room, stage) or the house fronts (street) */
  walls: WallSpec[];
  /** everything a character can stand behind: pass to <Cast occluders> */
  occluders: Occluder[];
  /** where people stand: [lead, second, third]; the third stands behind the first mid prop if there is one */
  spots: V3[];
  /** a slow push for this set, framed for the theme's format */
  cam: {from: CamPose; to: CamPose};
};

type Slots = Record<'wall' | 'back' | 'mid' | 'far' | 'sky' | 'floor', V3[]>;

/** Normalise a prop list entry. */
const toItem = (p: PreviewProp): {kind: string; x?: number; y?: number; z?: number; rotY?: number; color?: string; label?: string; scale?: number; height?: number | 'fit'} =>
  typeof p === 'string' ? {kind: p} : p;

const isKind = (k: string): k is PropKind => (PROP_KINDS as string[]).includes(k);

/**
 * The default camera for a set: low (eye at 0.72, below a standing head), wide, a slow push in, pitched down
 * so people stand between 20% and 65% of the frame height and their feet stay above the caption line.
 */
const camFor = (t: Theme, look: V3, dist: number, height = 0.72): {from: CamPose; to: CamPose} => {
  const wide = t.format.width > t.format.height;
  const fov = wide ? 30 : 48;
  const d = wide ? dist * 1.75 : dist;
  const ly = wide ? 0.3 : 0.1;
  return {
    from: {pos: [look[0] - 0.12, height, look[2] + d], look: [look[0], ly, look[2] - 1.3], fov, roll: -1},
    to: {pos: [look[0] + 0.12, height - 0.03, look[2] + d - 0.45], look: [look[0] + 0.05, ly + 0.03, look[2] - 1.3], fov, roll: 0.8},
  };
};

const place = (items: PreviewProp[], slots: Slots, seed0 = 1, t: Theme = currentTheme()): Placed[] => {
  const used: Record<string, number> = {};
  const out: Placed[] = [];
  items.forEach((raw, i) => {
    const it = toItem(raw);
    if (!isKind(it.kind)) {
      console.warn(`[sets] unknown prop "${it.kind}" (kit: ${PROP_KINDS.join(', ')})`);
      return;
    }
    const k = KIT[it.kind] as KitEntry;
    const slot = k.slot === 'opening' ? 'wall' : k.slot;
    let pos: V3;
    if (it.x !== undefined || it.z !== undefined) {
      const base = slots[slot][0] ?? [0, 0, 0];
      pos = [it.x ?? base[0], it.y ?? base[1], it.z ?? base[2]];
    } else {
      const n = used[slot] ?? 0;
      used[slot] = n + 1;
      const list = slots[slot];
      if (!list.length) return;
      const s = list[n % list.length];
      // ran out of slots: step sideways
      const lap = Math.floor(n / list.length);
      pos = [s[0] + lap * 0.5 * (n % 2 ? 1 : -1), s[1], s[2] - lap * 0.4];
    }
    // height: a number (world units) or "fit" (tableHeightFor: the top just above a standing person's hips)
    const want = it.height === 'fit' ? tableHeightFor(t) : it.height;
    const hs = want ? want / (k.box[1] * (it.scale ?? 1)) : undefined;
    out.push({kind: it.kind, pos, rotY: it.rotY ?? 0, scale: it.scale ?? 1, hs, color: it.color, label: it.label, seed: seed0 + i * 7});
  });
  return out;
};

/** Wall pieces and openings onto a wall spec: windows and doors become real holes, the rest hang on the face. */
const mountOnWall = (wall: WallSpec, placed: Placed[], t: Theme): {wall: WallSpec; hung: Placed[]} => {
  const openings: Opening[] = [...wall.openings];
  const hung: Placed[] = [];
  for (const p of placed) {
    const k = KIT[p.kind] as KitEntry;
    const x = p.pos[0] - wall.pos[0];
    if (p.kind === 'window') {
      openings.push({x, w: 0.8 * p.scale, h: 0.7 * p.scale, sill: 0.85, frame: t.palette.trim});
    } else if (p.kind === 'door') {
      openings.push({x, w: 0.66 * p.scale, h: 1.3 * p.scale, frame: t.palette.trim, door: {open: 0, color: p.color ? p.color : t.palette.hero1, hinge: 'left', swing: 'in', knob: t.palette.highlight}});
    } else if (k.slot === 'wall') {
      hung.push({...p, pos: wallPoint(wall, x, p.pos[1] > 0 ? p.pos[1] : k.mountY ?? 1.4, 0)});
    }
  }
  // keep holes apart: a later opening that overlaps an earlier one slides along
  openings.sort((a, b) => a.x - b.x);
  for (let i = 1; i < openings.length; i++) {
    const a = openings[i - 1];
    const b = openings[i];
    const min = a.x + a.w / 2 + b.w / 2 + 0.25;
    if (b.x < min) b.x = min;
  }
  return {wall: {...wall, openings}, hung};
};

// ---------------------------------------------------------------- builders

const room = (items: PreviewProp[], t: Theme): SetLayout => {
  const WZ = -1.9;
  const slots: Slots = {
    wall: [[0.6, 0, WZ], [-1.3, 0, WZ], [1.75, 0, WZ], [-0.3, 0, WZ], [2.7, 0, WZ]],
    back: [[1.25, 0, WZ + 0.36], [-1.75, 0, WZ + 0.36], [0.4, 0, WZ + 0.36], [2.3, 0, WZ + 0.36], [-2.6, 0, WZ + 0.36]],
    mid: [[0.05, 0, -0.95], [-1.15, 0, -1.0], [1.25, 0, -1.0]],
    floor: [[0.1, 0, 0.1]],
    far: [[-2.4, 0, -4.2], [2.2, 0, -4.6], [0.2, 0, -5.2]],
    sky: [[-1.5, 2.9, -7], [1.8, 3.2, -8]],
  };
  const placed = place(items, slots, 1, t);
  const base: WallSpec = {pos: [0, 0, WZ], w: 10, h: 3.6, t: 0.12, color: t.palette.wall, openings: [], behind: 'none'};
  const {wall, hung} = mountOnWall(base, placed.filter((p) => p.pos[2] === WZ), t);
  const rest = placed.filter((p) => p.pos[2] !== WZ);
  return finish('room', [...rest, ...hung], [wall], t, [0, 0.62, 0.1]);
};

const street = (items: PreviewProp[], t: Theme): SetLayout => {
  const WZ = -2.0;
  const slots: Slots = {
    wall: [[-1.45, 0, WZ], [0.2, 0, WZ], [1.65, 0, WZ], [-0.6, 0, WZ], [0.95, 0, WZ]],
    back: [[1.05, 0, WZ + 0.35], [-1.75, 0, WZ + 0.35], [2.2, 0, WZ + 0.35], [-2.6, 0, WZ + 0.35]],
    mid: [[0.05, 0, -0.95], [-1.2, 0, -1.0], [1.3, 0, -1.0]],
    floor: [[0.1, 0, 0.1]],
    far: [[-3.6, 0, -3.2], [3.6, 0, -3.4]],
    sky: [[-1.5, 3.3, -8], [2.0, 3.6, -9]],
  };
  const placed = place(items, slots, 1, t);
  // three house fronts side by side, each with a door (props named 'door' recolour them) and windows
  const colours = [t.palette.wall, t.palette.wallAlt, mix(t.palette.wall, t.palette.hero2, 0.35)];
  const xs = [-1.65, 0.15, 1.95];
  const doorsAsked = placed.filter((p) => p.kind === 'door');
  const walls: WallSpec[] = xs.map((x, i) => {
    const w: WallSpec = {
      pos: [x, 0, WZ],
      w: 1.8,
      h: 2.2 + (i % 2) * 0.35,
      t: 0.14,
      color: colours[i],
      behind: 'dark',
      roomDepth: 0.8,
      openings: [
        {x: i === 1 ? 0.35 : -0.35, w: 0.62, h: 1.25, frame: t.palette.trim, door: {open: 0, color: doorsAsked[i]?.color ?? [t.palette.hero1, t.palette.rival1, t.palette.hero2][i], hinge: i === 1 ? 'right' : 'left', swing: 'in', knob: t.palette.highlight}},
        {x: i === 1 ? -0.42 : 0.42, w: 0.5, h: 0.55, sill: 0.75, frame: t.palette.trim},
      ],
    };
    return w;
  });
  // wall props hang on the nearest house front (not on doors or windows), the rest stay where they were placed
  const hung: Placed[] = [];
  for (const p of placed) {
    const k = KIT[p.kind] as KitEntry;
    if (k.slot !== 'wall') continue;
    const wi = xs.reduce((b, x, i) => (Math.abs(x - p.pos[0]) < Math.abs(xs[b] - p.pos[0]) ? i : b), 0);
    const w = walls[wi];
    const hx = Math.abs(p.pos[0] - xs[wi]) < 0.3 ? 0 : p.pos[0] - xs[wi];
    hung.push({...p, scale: p.scale * 0.8, pos: wallPoint(w, Math.max(-0.6, Math.min(0.6, hx)), 1.62 + (wi % 2) * 0.3, 0)});
  }
  const rest = placed.filter((p) => (KIT[p.kind] as KitEntry).slot !== 'wall' && (KIT[p.kind] as KitEntry).slot !== 'opening');
  return finish('street', [...rest, ...hung], walls, t, [0, 0.62, 0.1]);
};

const outdoor = (items: PreviewProp[], t: Theme): SetLayout => {
  const slots: Slots = {
    wall: [[-0.9, 0, -2.2], [1.1, 0, -2.4]],
    back: [[1.3, 0, -2.0], [-1.6, 0, -2.1], [0.3, 0, -2.5], [2.1, 0, -2.6]],
    mid: [[0.05, 0, -0.95], [-1.2, 0, -1.0], [1.3, 0, -1.0]],
    floor: [[0.1, 0, 0.1]],
    far: [[-2.0, 0, -3.6], [1.9, 0, -4.0], [-0.4, 0, -5.4], [3.2, 0, -6.2], [-3.4, 0, -6.6], [0.9, 0, -7.4]],
    sky: [[-1.6, 3.0, -9], [2.2, 3.6, -11], [0.2, 4.2, -13]],
  };
  // wall pieces outdoors become signs on posts (board / poster / screen) or are skipped (clock)
  const mapped = items.map((raw) => {
    const it = toItem(raw);
    if (it.kind === 'board' || it.kind === 'poster' || it.kind === 'screen') return {...it, kind: 'sign'};
    return it;
  });
  const placed = place(mapped, slots, 1, t).filter((p) => p.kind !== 'clock' && p.kind !== 'window');
  return finish('outdoor', placed, [], t, [0, 0.62, 0.1]);
};

const stage = (items: PreviewProp[], t: Theme): SetLayout => {
  const WZ = -1.7;
  const slots: Slots = {
    wall: [[0.0, 0, WZ], [-1.3, 0, WZ], [1.3, 0, WZ], [-0.6, 0, WZ], [0.7, 0, WZ]],
    back: [[1.35, 0, WZ + 0.36], [-1.75, 0, WZ + 0.36], [2.3, 0, WZ + 0.36]],
    mid: [[0.05, 0, -0.85], [-1.15, 0, -0.9], [1.25, 0, -0.9]],
    floor: [[0.1, 0, 0.1]],
    far: [],
    sky: [],
  };
  const placed = place(items, slots, 1, t);
  // stage boards are bigger: hang them higher
  const base: WallSpec = {pos: [0, 0, WZ], w: 10, h: 3.8, t: 0.12, color: t.palette.wallAlt, openings: [], behind: 'dark'};
  const {wall, hung} = mountOnWall(base, placed.filter((p) => p.pos[2] === WZ), t);
  const rest = placed.filter((p) => p.pos[2] !== WZ);
  return finish('stage', [...rest, ...hung.map((h) => (h.kind === 'board' || h.kind === 'screen' ? {...h, scale: h.scale * 1.25, pos: [h.pos[0], Math.max(1.55, h.pos[1]), h.pos[2]] as V3} : h))], [wall], t, [0, 0.62, 0.1]);
};

const finish = (name: SetName, props: Placed[], walls: WallSpec[], t: Theme, look: V3): SetLayout => {
  const occluders: Occluder[] = [...walls.flatMap(wallOccluders), ...props.map(propOccluder).filter((o): o is Occluder => !!o)];
  const firstMid = props.find((p) => (KIT[p.kind] as KitEntry).slot === 'mid' && (KIT[p.kind] as KitEntry).occludes);
  const third: V3 = firstMid ? [firstMid.pos[0], 0, firstMid.pos[2] - (KIT[firstMid.kind] as KitEntry).box[2] / 2 - 0.3] : [0.1, 0, -0.9];
  return {
    name,
    props,
    walls,
    occluders,
    // a wide frame has room to spread people out
    spots: t.format.width > t.format.height ? [[-0.62, 0, 0.12], [0.62, 0, -0.06], third] : [[-0.34, 0, 0.12], [0.36, 0, -0.06], third],
    cam: camFor(t, look, 3.6),
  };
};

export const SETS: Record<SetName, (items: PreviewProp[], t: Theme) => SetLayout> = {room, street, outdoor, stage};

/** Lay out a set with these props for the active theme. */
export const buildSet = (name: SetName, items: PreviewProp[], t: Theme = currentTheme()): SetLayout => SETS[name](items, t);

/** Memoised buildSet for components. */
export const useSet = (name: SetName, items: PreviewProp[], t: Theme = currentTheme()) => useMemo(() => buildSet(name, items, t), [name, JSON.stringify(items), t]);

// ---------------------------------------------------------------- drawing

const Ground: React.FC<{name: SetName}> = ({name}) => {
  const p = currentTheme().palette;
  if (name === 'room' || name === 'stage') {
    // floors are palette.ground (wood is furniture), kept apart from the characters' outline colour
    const floor = clearOf(name === 'room' ? p.ground : shade(p.ground, -0.05));
    const WZ = name === 'room' ? -1.9 : -1.7;
    const depth = 14;
    return (
      <group>
        {/* floor in front of the wall */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, WZ + depth / 2]} receiveShadow>
          <planeGeometry args={[14, depth]} />
          <meshStandardMaterial color={floor} roughness={0.85} />
        </mesh>
        {/* boards: a few darker strips, as floor decals */}
        {name === 'room'
          ? [-1.6, -0.8, 0.8, 1.6].map((x) => <Decal key={x} pos={[x, 0, -0.4]} normal={[0, 1, 0]} size={[0.02, 6]} color={shade(floor, -0.12)} />)
          : null}
        {name === 'stage' ? <RBox size={[6, 0.08, 2.2]} pos={[0, 0.0, WZ + 1.1]} r={0.02} color={shade(p.wood, 0.1)} /> : null}
        {/* outside: grass seen through the windows */}
        {name === 'room' ? (
          <group>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, WZ - 8]} receiveShadow>
              <planeGeometry args={[30, 16]} />
              <meshStandardMaterial color={p.ground} roughness={1} />
            </mesh>
            {/* a hedge and trees outside, seen through the windows */}
            {[-3, -1.8, -0.6, 0.6, 1.8, 3].map((x, i) => (
              <Prop3D key={x} p={{kind: 'bush', pos: [x, 0, WZ - 1.4 - (i % 2) * 0.2], rotY: 0, scale: 2.2, seed: 40 + i}} />
            ))}
            {[-2.2, 0.4, 2.6].map((x, i) => (
              <Prop3D key={`t${x}`} p={{kind: 'tree', pos: [x, 0, WZ - 3.2 - i * 0.6], rotY: 0, scale: 1.6, seed: 60 + i}} />
            ))}
          </group>
        ) : null}
      </group>
    );
  }
  if (name === 'street') {
    return (
      <group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2]} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color={mix(p.metal, p.paper, 0.45)} roughness={0.95} />
        </mesh>
        {/* paving joints and the kerb */}
        {[-1.4, -0.7, 0.0].map((z) => (
          <Decal key={z} pos={[0, 0, z]} normal={[0, 1, 0]} size={[12, 0.02]} color={shade(mix(p.metal, p.paper, 0.45), -0.12)} />
        ))}
        <RBox size={[14, 0.06, 0.2]} pos={[0, 0.03, 0.9]} r={0.02} color={shade(p.metal, 0.25)} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 3]} receiveShadow>
          <planeGeometry args={[30, 4]} />
          <meshStandardMaterial color={shade(p.dark, 0.25)} roughness={1} />
        </mesh>
        {/* behind the houses */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, -10]} receiveShadow>
          <planeGeometry args={[30, 14]} />
          <meshStandardMaterial color={p.ground} roughness={1} />
        </mesh>
      </group>
    );
  }
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -10]} receiveShadow>
      <planeGeometry args={[60, 40]} />
      <meshStandardMaterial color={p.ground} roughness={1} />
    </mesh>
  );
};

/** Roofs over the street house fronts (simple sloped slabs). */
const Roofs: React.FC<{walls: WallSpec[]}> = ({walls}) => {
  const p = currentTheme().palette;
  return (
    <group>
      {walls.map((w, i) => (
        <group key={i} position={[w.pos[0], w.h, w.pos[2] - 0.3]}>
          <RBox size={[w.w + 0.12, 0.12, 0.8]} pos={[0, 0.18, 0]} rot={[-0.5, 0, 0]} r={0.02} color={i % 2 ? p.rival2 : shade(p.rival1, -0.1)} />
          <RBox size={[w.w + 0.02, 0.1, 0.1]} pos={[0, 0.02, 0.32]} r={0.02} color={p.trim} />
        </group>
      ))}
    </group>
  );
};

/** Side curtains on the stage. */
const Curtains: React.FC = () => {
  const p = currentTheme().palette;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0, 1, 2].map((i) => (
            <RBox key={i} size={[0.24, 3.6, 0.2]} pos={[s * (2.2 + i * 0.2), 1.8, -1.5 + i * 0.06]} r={0.1} color={i % 2 ? shade(p.hero2, -0.15) : p.hero2} />
          ))}
        </group>
      ))}
      <RBox size={[6, 0.5, 0.25]} pos={[0, 3.4, -1.45]} r={0.08} color={shade(p.hero2, -0.1)} />
    </group>
  );
};

/** Draw a laid-out set inside <Stage3D>. `children` are extra 3D things for the shot (shadows, held objects). */
export const SetView: React.FC<{set: SetLayout; children?: React.ReactNode}> = ({set, children}) => (
  <group>
    <Ground name={set.name} />
    {set.walls.map((w, i) => (
      <WallWithOpening key={i} {...w} />
    ))}
    {set.name === 'street' ? <Roofs walls={set.walls} /> : null}
    {set.name === 'stage' ? <Curtains /> : null}
    {set.props.map((p, i) => {
      const k = KIT[p.kind] as KitEntry;
      if (p.kind === 'rug') return <Rug key={i} p={p} />;
      if (k.slot === 'wall') {
        const w = set.walls.reduce((b, x) => (Math.abs(x.pos[0] - p.pos[0]) < Math.abs(b.pos[0] - p.pos[0]) ? x : b), set.walls[0]);
        return w ? <WallProp key={i} p={p} normal={wallNormal(w)} /> : null;
      }
      if (p.kind === 'door') return <group key={i} position={p.pos} rotation={[0, p.rotY, 0]} scale={p.scale}><FreeDoor p={p} /></group>;
      return <Prop3D key={i} p={p} />;
    })}
    {children}
  </group>
);

export {CHAR_H};
