import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dieFace, polish } from './dieskin';

export { idleDice } from './dieskin';

export const DIE_SIZE = 0.62;

/** Which die face shows each value: BoxGeometry face order is +x, -x, +y, -y, +z, -z. */
export const FACE_VALUES = [2, 5, 1, 6, 3, 4];

/** Radius of the rounded edges, as a share of the die. */
const ROUND: Record<DieId, number> = { ivory: 0.15, jade: 0.13, ice: 0.09, lava: 0.13, sakura: 0.08, genesis: 0.05, star: 0.05 };

const S = DIE_SIZE;
/** From the middle of the die to the middle of its edges' bars. */
const EDGE = S * 0.472;
const ENDS = [-EDGE, EDGE];
const UP = new THREE.Vector3(0, 1, 0);

const ball = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(S * r, 16, 12);
const ring = (r: number, thick: number): THREE.BufferGeometry => new THREE.TorusGeometry(S * r, S * thick, 8, 20).rotateX(Math.PI / 2);

/** What stands on a corner, made pointing up from the corner's own point. */
type Part = 'metal' | 'stone' | 'enamel';
type Pieces = Partial<Record<Part, THREE.BufferGeometry[]>>;

interface Frame {
  bar: number;
  metal: string;
  stone?: { colour: string; glow: string };
  enamel?: string;
  corner: () => Pieces;
  /** Set around the middle of each edge, made around the y axis. */
  collar?: () => Pieces;
}

/** Dice in a jeweller's frame. */
const FRAMES: Partial<Record<DieId, Frame>> = {
  // Slim rose gold, with a small blossom on every corner.
  sakura: {
    bar: 0.027,
    metal: '#ffc3a0',
    enamel: '#ff8fbe',
    corner: () => ({
      metal: [ball(0.05), ball(0.03).translate(0, S * 0.066, 0)],
      enamel: Array.from({ length: 5 }, (_, i) => new THREE.SphereGeometry(S * 0.047, 12, 8).scale(0.8, 0.32, 1.12).rotateX(0.42).translate(0, S * 0.04, S * 0.056).rotateY((i / 5) * Math.PI * 2)),
    }),
    collar: () => ({ metal: [ring(0.03, 0.011)] }),
  },
  // Heavy gold: a ruby held by four claws on every corner.
  genesis: {
    bar: 0.042,
    metal: '#ffc24a',
    stone: { colour: '#e0103f', glow: '#a00028' },
    corner: () => ({
      metal: [
        ball(0.072),
        ring(0.066, 0.017).translate(0, S * 0.034, 0),
        ...Array.from({ length: 4 }, (_, i) => new THREE.ConeGeometry(S * 0.015, S * 0.075, 6).rotateX(-0.36).translate(0, S * 0.064, S * 0.058).rotateY((i / 4) * Math.PI * 2)),
      ],
      stone: [new THREE.CylinderGeometry(S * 0.034, S * 0.06, S * 0.036, 8).translate(0, S * 0.086, 0), new THREE.CylinderGeometry(S * 0.06, S * 0.03, S * 0.05, 8).translate(0, S * 0.043, 0)],
    }),
    collar: () => ({ metal: [ring(0.046, 0.016).translate(0, S * 0.036, 0), ring(0.046, 0.016).translate(0, -S * 0.036, 0), ball(0.056)] }),
  },
  // Gold with a spire on every corner, an amethyst under it.
  star: {
    bar: 0.04,
    metal: '#ffc95c',
    stone: { colour: '#a04dff', glow: '#5a12c8' },
    corner: () => ({
      metal: [ball(0.078), ring(0.062, 0.016).translate(0, S * 0.042, 0), ring(0.034, 0.012).translate(0, S * 0.108, 0), new THREE.ConeGeometry(S * 0.026, S * 0.085, 8).translate(0, S * 0.152, 0)],
      stone: [new THREE.CylinderGeometry(S * 0.03, S * 0.054, S * 0.056, 6).translate(0, S * 0.077, 0)],
    }),
    collar: () => ({ metal: [ring(0.044, 0.014).translate(0, S * 0.05, 0), ring(0.044, 0.014).translate(0, -S * 0.05, 0)], stone: [new THREE.OctahedronGeometry(S * 0.058).scale(1, 1.05, 1)] }),
  },
};

/** The bars along the edges, with all that is set on them. */
function frame(id: DieId, { bar, metal, stone, enamel, corner, collar }: Frame): THREE.Object3D[] {
  const all: Record<Part, THREE.BufferGeometry[]> = { metal: [], stone: [], enamel: [] };
  const place = (pieces: Pieces, at: THREE.Vector3, up: THREE.Vector3) => {
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, up);
    for (const [part, geos] of Object.entries(pieces) as [Part, THREE.BufferGeometry[]][]) for (const g of geos) all[part].push(g.applyQuaternion(turn).translate(at.x, at.y, at.z));
  };
  for (const a of ENDS)
    for (const b of ENDS) {
      for (const [at, up] of [
        [new THREE.Vector3(0, a, b), new THREE.Vector3(1, 0, 0)],
        [new THREE.Vector3(a, 0, b), UP],
        [new THREE.Vector3(a, b, 0), new THREE.Vector3(0, 0, 1)],
      ] as const) {
        place({ metal: [new THREE.CylinderGeometry(S * bar, S * bar, EDGE * 2, 12)] }, at, up);
        if (collar) place(collar(), at, up);
      }
      for (const c of ENDS) {
        const at = new THREE.Vector3(a, b, c);
        place(corner(), at, at.clone().normalize());
      }
    }
  const look: Record<Part, () => THREE.MeshStandardMaterial> = {
    metal: () => polish(new THREE.MeshStandardMaterial({ color: metal, metalness: 1, roughness: 0.2 }), id, S, { gloss: 0.62 }),
    stone: () => polish(new THREE.MeshPhysicalMaterial({ color: stone!.colour, emissive: stone!.glow, emissiveIntensity: 0.55, roughness: 0.05, clearcoat: 1, flatShading: true }), id, S, { gloss: 0.5, stone: true }),
    enamel: () => polish(new THREE.MeshPhysicalMaterial({ color: enamel, roughness: 0.2, clearcoat: 1 }), id, S, { gloss: 0.3 }),
  };
  // The octahedron has no index and the others do; the pieces of one mesh must agree.
  return (Object.keys(all) as Part[]).filter((part) => all[part].length).map((part) => new THREE.Mesh(mergeGeometries(all[part].map((g) => (g.index ? g.toNonIndexed() : g))), look[part]()));
}

/**
 * One die of a kind, centred on its own middle. The first of a kind works its six faces; `like` shares them.
 * `size` is how many pixels each face has across.
 */
export function makeDie(id: DieId, like?: THREE.Object3D, size = 256): THREE.Object3D {
  if (like) return like.clone();
  const framed = FRAMES[id];
  const die = new THREE.Mesh(new RoundedBoxGeometry(S, S, S, 5, S * ROUND[id]), FACE_VALUES.map((value) => dieFace(id, value, S, size)));
  if (framed) die.add(...frame(id, framed));
  die.traverse((o) => (o.castShadow = true));
  return die;
}
