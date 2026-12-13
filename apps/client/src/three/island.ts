import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { kit, paintRoofs, type KitModel, type RoofSwatch } from './kit';
import { waveHeight } from './water';

export type IslandKind = 'harbour' | 'village' | 'jungle' | 'mountain' | 'atoll' | 'resort';

export interface IslandSpec {
  x: number;
  z: number;
  r: number;
  kind: IslandKind;
  seed: number;
  /** Direction the settlement faces, as an angle from +x toward +z. */
  facing: number;
}

export interface Island {
  group: THREE.Group;
  /** Ground height above sea level at a world point, or -Infinity outside the island's patch of sea bed. */
  heightAt(x: number, z: number): number;
  /** Radius from the centre that holds all land, piers and moored boats. */
  reach: number;
  /** Bobs moored boats on the waves. */
  update(t: number): void;
}

/** Deterministic random numbers, so every island keeps its shape between loads. */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Smooth 2D value noise (fractal, 0..1). */
function fractalNoise(seed: number): (x: number, z: number, octaves?: number) => number {
  const hash = (i: number, j: number) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, z: number) => {
    const i = Math.floor(x);
    const j = Math.floor(z);
    const fx = x - i;
    const fz = z - j;
    const u = fx * fx * (3 - 2 * fx);
    const v = fz * fz * (3 - 2 * fz);
    const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
    const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
    return a + (b - a) * v;
  };
  return (x, z, octaves = 3) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += noise(x * f + o * 17.3, z * f - o * 9.1) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  };
}

const smooth = THREE.MathUtils.smoothstep;
const C = (hex: string) => new THREE.Color(hex);
const PALETTE = {
  seabed: C('#d8bd84'),
  sand: C('#f1dcaa'),
  sandDark: C('#e2c58c'),
  grass: C('#7db446'),
  grassDeep: C('#559638'),
  dry: C('#b0b25a'),
  forestFloor: C('#477a30'),
  rock: C('#8c8379'),
  rockDark: C('#6c665f'),
  trunk: C('#7a5532'),
  stone: C('#c2b6a1'),
  stoneDark: C('#9d927f'),
  wood: C('#a0703f'),
  woodDark: C('#6e4a29'),
  thatch: C('#c9a45c'),
  white: C('#f4f1ea'),
  red: C('#d9483b'),
  glass: C('#ffe08a'),
};

/** Where an island ends: land is field > 0, rising to about 1 at the heart of each lobe. */
function makeField(spec: IslandSpec, rand: () => number, fbm: ReturnType<typeof fractalNoise>): (x: number, z: number) => number {
  const { r, kind } = spec;
  const warp = r * 0.42;
  const warped = (x: number, z: number): [number, number] => [x + (fbm(x * 0.5 + 3, z * 0.5) - 0.5) * warp, z + (fbm(x * 0.5, z * 0.5 + 11) - 0.5) * warp];
  if (kind === 'atoll') {
    // A broken ring of sandy islets around a lagoon.
    return (x, z) => {
      const [wx, wz] = warped(x, z);
      const d = Math.hypot(wx, wz);
      const a = Math.atan2(wz, wx);
      const ring = 1 - Math.abs(d - r * 0.7) / (r * 0.24);
      const islets = smooth(fbm(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6), 0.36, 0.56);
      return ring - (1 - islets) * 1.1;
    };
  }
  const lobes = [{ x: 0, z: 0, r: r * 0.8 }];
  const extra = kind === 'mountain' ? 2 : 3;
  for (let k = 0; k < extra; k++) {
    const a = rand() * Math.PI * 2;
    const d = r * (0.3 + rand() * 0.32);
    lobes.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: r * (0.34 + rand() * 0.26) });
  }
  return (x, z) => {
    const [wx, wz] = warped(x, z);
    // Smooth maximum of the lobes, so they blend into one organic coastline.
    let sum = 0;
    for (const l of lobes) sum += Math.exp(6 * (1 - Math.hypot(wx - l.x, wz - l.z) / l.r));
    return Math.log(sum) / 6;
  };
}

const HILL: Record<IslandKind, number> = { harbour: 0.42, village: 0.5, jungle: 0.75, mountain: 0, atoll: 0.02, resort: 0.32 };

/** Coloured, non-indexed copy of a geometry, ready to merge into an island's single scenery mesh. */
function tint(geo: THREE.BufferGeometry, color: THREE.Color, rand: () => number, vary = 0.06): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let f = 0; f < pos.count; f += 3) {
    const k = 1 - vary + rand() * vary * 2;
    for (let v = 0; v < 3; v++) colors.set([color.r * k, color.g * k, color.b * k], (f + v) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Moves each corner of a faceted solid by an amount tied to its position, so faces stay joined. */
function lumpy(geo: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const k = 1 + (h - Math.floor(h) - 0.5) * 2 * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  return geo;
}

const HOUSES: KitModel[] = ['suburban/building-type-a', 'suburban/building-type-c', 'suburban/building-type-d', 'suburban/building-type-h', 'suburban/building-type-o', 'suburban/building-type-s', 'suburban/building-type-t'];
const TOWN_ROOFS: RoofSwatch[] = ['red', 'orange', 'red', 'orange', 'red', 'sky', 'yellow'];
const PALMS: KitModel[] = ['pirate/palm-detailed-bend', 'pirate/palm-detailed-straight', 'pirate/palm-bend', 'pirate/palm-straight'];

/** Builds one island: terrain, vegetation, rocks and (by kind) a harbour town, fishing village or resort. */
export function buildIsland(spec: IslandSpec): Island {
  const { r, kind } = spec;
  const rand = rng(spec.seed * 7919 + 17);
  const fbm = fractalNoise(spec.seed);
  const field = makeField(spec, rand, fbm);
  const hill = kind === 'mountain' ? r * 0.7 : HILL[kind];
  const facing = spec.facing;
  const townish = kind === 'harbour' || kind === 'village';
  const angleGap = (a: number) => Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing)));

  const height = (x: number, z: number) => {
    const f = field(x, z);
    if (f < 0) return Math.max(-1.75, f * 2.2 - 0.03);
    const beachW = 0.08 + fbm(x * 1.4, z * 1.4) * 0.1;
    const beach = Math.min(f / beachW, 1) * 0.07;
    const inland = smooth(f, beachW * 0.7, 1);
    let h = beach + Math.pow(inland, 1.4) * hill * (0.7 + 0.6 * fbm(x * 0.8 + 20, z * 0.8));
    if (kind === 'mountain') {
      const ridge = 1 - Math.abs(fbm(x * 1.1, z * 1.1, 4) * 2 - 1);
      h += ridge * ridge * hill * 0.45 * inland;
    }
    if (townish) {
      // The town side rises gently from the beach so houses sit on a believable slope.
      const w = (1 - smooth(angleGap(Math.atan2(z, x)), 0.8, 1.3)) * (1 - smooth(f, 0.55, 0.8));
      const town = 0.07 + Math.max(0, f - beachW) * 0.45;
      h += (Math.min(h, town) - h) * w;
    }
    return h;
  };

  const half = r * 1.6;
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const models: THREE.Object3D[] = [];
  const floaters: { obj: THREE.Object3D; x: number; z: number; sink: number; phase: number }[] = [];
  const reserved: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, rr: number) => reserved.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + rr);
  let reach = 0;
  const grow = (x: number, z: number, rr = 0) => (reach = Math.max(reach, Math.hypot(x, z) + rr));

  // --- Terrain: a jittered grid, flat-shaded with one colour per face. ---
  const N = Math.round(THREE.MathUtils.clamp(r * 26, 44, 84));
  const cell = (half * 2) / N;
  const gx: number[] = [];
  const gz: number[] = [];
  const gy: number[] = [];
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const edge = i === 0 || j === 0 || i === N || j === N;
      const x = -half + i * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.7);
      const z = -half + j * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.7);
      gx.push(x);
      gz.push(z);
      gy.push(height(x, z));
    }
  }
  const positions: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const tri = (p: number, q: number, s: number) => {
    if (gy[p] < -0.4 && gy[q] < -0.4 && gy[s] < -0.4) return;
    a.set(gx[p], gy[p], gz[p]);
    b.set(gx[q], gy[q], gz[q]);
    d.set(gx[s], gy[s], gz[s]);
    const cx = (a.x + b.x + d.x) / 3;
    const cz = (a.z + b.z + d.z) / 3;
    const h = (a.y + b.y + d.y) / 3;
    const ny = b.clone().sub(a).cross(d.clone().sub(a)).normalize().y;
    const slope = 1 - Math.abs(ny);
    const patch = fbm(cx * 0.9 + 40, cz * 0.9);
    const beachTop = 0.075 + fbm(cx * 2, cz * 2) * 0.03;
    if (h < -0.01) c.copy(PALETTE.seabed);
    else if (h < beachTop) c.copy(h < 0.025 ? PALETTE.sandDark : PALETTE.sand);
    else {
      c.copy(PALETTE.grass).lerp(PALETTE.grassDeep, smooth(patch, 0.35, 0.65));
      if (patch < 0.3) c.lerp(PALETTE.dry, 0.5);
      if (kind === 'mountain') c.lerp(PALETTE.forestFloor, smooth(h, hill * 0.2, hill * 0.5));
      if (slope > 0.42) c.lerp(PALETTE.rock, smooth(slope, 0.42, 0.6));
      if (kind === 'mountain' && h > hill * 0.75) c.lerp(PALETTE.rockDark, smooth(h, hill * 0.75, hill * 1.05));
    }
    c.multiplyScalar(0.95 + rand() * 0.1);
    for (const v of [a, b, d]) {
      positions.push(v.x, v.y, v.z);
      colors.push(c.r, c.g, c.b);
    }
  };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const p = j * (N + 1) + i;
      const q = p + 1;
      const s = p + N + 1;
      const t = s + 1;
      if ((i + j) % 2 === 0) {
        tri(p, s, q);
        tri(q, s, t);
      } else {
        tri(p, s, t);
        tri(p, t, q);
      }
      if (gy[p] > 0) grow(gx[p], gz[p]);
    }
  }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  parts.push(ground);

  const slopeAt = (x: number, z: number) => {
    const e = 0.05;
    return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
  };
  const coastAt = (angle: number) => {
    for (let dist = 0; dist < half; dist += 0.03) if (height(Math.cos(angle) * dist, Math.sin(angle) * dist) < 0) return dist;
    return half;
  };
  const at = (angle: number, dist: number) => new THREE.Vector2(Math.cos(angle) * dist, Math.sin(angle) * dist);

  const addModel = (obj: THREE.Object3D | null, x: number, y: number, z: number, rotY: number) => {
    if (!obj) return;
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    models.push(obj);
  };
  /** Rotation that turns a model's +z front toward `angle`. */
  const face = (angle: number) => Math.PI / 2 - angle;
  const float = (obj: THREE.Object3D | null, x: number, z: number, heading: number) => {
    if (!obj) return;
    const box = new THREE.Box3().setFromObject(obj);
    const holder = new THREE.Group();
    obj.rotation.y = face(heading);
    holder.add(obj);
    holder.position.set(x, 0, z);
    group.add(holder);
    floaters.push({ obj: holder, x, z, sink: (box.max.y - box.min.y) * 0.22, phase: rand() * 6 });
    grow(x, z, 0.4);
  };

  // --- Settlements first, so vegetation keeps out of them. ---
  if (kind === 'harbour') buildHarbour();
  if (kind === 'village') buildVillage();
  if (kind === 'resort') buildResort();

  // --- Palms in loose groups along the beaches, leaning out to sea. ---
  const palmCount = Math.round(r * (kind === 'atoll' ? 6 : 7));
  for (let i = 0, placed = 0; i < palmCount * 12 && placed < palmCount; i++) {
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const h = height(x, z);
    if (h < 0.035 || h > 0.16 || fbm(x * 1.2 + 9, z * 1.2) < 0.42 || !free(x, z, 0.12)) continue;
    const palm = kit(PALMS[Math.floor(rand() * PALMS.length)], 0.38 + rand() * 0.3);
    addModel(palm, x, h - 0.02, z, -Math.atan2(z, x) + Math.PI / 2 + (rand() - 0.5) * 0.8);
    reserved.push({ x, z, r: 0.1 });
    placed++;
  }

  // --- Trees: broadleaf jungle in patches, pines high on mountains, bushes at the margins. ---
  const leaf = new THREE.Color();
  const tries = Math.round(r * r * (kind === 'atoll' ? 6 : 95));
  for (let i = 0; i < tries; i++) {
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const h = height(x, z);
    if (h < 0.1 || slopeAt(x, z) > 1.4 || !free(x, z, 0.08)) continue;
    const forest = fbm(x * 0.9 + 40, z * 0.9);
    const high = kind === 'mountain' && h > hill * 0.45;
    if (forest < (kind === 'jungle' || kind === 'mountain' ? 0.36 : 0.43)) {
      if (rand() < 0.3) bush(x, h, z);
      continue;
    }
    const s = 0.75 + rand() * 0.6;
    if (high) pine(x, h, z, s);
    else broadleaf(x, h, z, s);
    reserved.push({ x, z, r: 0.07 * s });
  }

  // --- Rocks: clusters on rocky stretches of shore, boulders on steep ground. ---
  const rockTries = Math.round(r * 14);
  for (let i = 0; i < rockTries; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = coastAt(ang) + (rand() - 0.6) * 0.3;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (fbm(x * 0.8 + 70, z * 0.8) < 0.5 || !free(x, z, 0.1)) continue;
    for (let k = 0; k < 1 + Math.floor(rand() * 3); k++) rock(x + (rand() - 0.5) * 0.3, z + (rand() - 0.5) * 0.3, 0.06 + rand() * 0.12);
  }
  if (kind === 'mountain' || kind === 'jungle') {
    for (let i = 0; i < r * 10; i++) {
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;
      if (height(x, z) > 0.2 && slopeAt(x, z) > 0.9 && free(x, z, 0.1)) rock(x, z, 0.08 + rand() * 0.14);
    }
  }

  // --- Bake everything static into a handful of meshes. ---
  const scenery = mergeGeometries(
    parts.map((g) => {
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'color') g.deleteAttribute(name);
      return g;
    }),
  );
  scenery.computeVertexNormals();
  const terrain = new THREE.Mesh(scenery, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  group.add(terrain);
  parts.forEach((g) => g.dispose());
  bakeModels(group, models);

  group.position.set(spec.x, -0.45, spec.z);
  return {
    group,
    reach: reach + 0.2,
    heightAt: (wx, wz) => {
      const x = wx - spec.x;
      const z = wz - spec.z;
      return Math.abs(x) > half || Math.abs(z) > half ? -Infinity : height(x, z);
    },
    update: (t) => {
      for (const f of floaters) {
        f.obj.position.y = waveHeight(spec.x + f.x, spec.z + f.z, t) - f.sink;
        f.obj.rotation.x = Math.sin(t * 1.3 + f.phase) * 0.05;
        f.obj.rotation.z = Math.sin(t * 1.1 + f.phase * 1.7) * 0.06;
      }
    },
  };

  function broadleaf(x: number, y: number, z: number, s: number): void {
    const trunk = new THREE.CylinderGeometry(0.018 * s, 0.026 * s, 0.2 * s, 5);
    trunk.translate(x, y + 0.1 * s, z);
    parts.push(tint(trunk, PALETTE.trunk, rand));
    leaf.setHSL(0.25 + rand() * 0.08, 0.45 + rand() * 0.25, 0.24 + rand() * 0.1);
    const blobs = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < blobs; k++) {
      const crown = lumpy(new THREE.IcosahedronGeometry(0.1 * s * (0.8 + rand() * 0.4), 0), 0.18, rand() * 100);
      crown.scale(1, 0.82, 1);
      crown.rotateY(rand() * Math.PI);
      crown.translate(x + (rand() - 0.5) * 0.1 * s, y + (0.24 + rand() * 0.08) * s, z + (rand() - 0.5) * 0.1 * s);
      parts.push(tint(crown, leaf, rand, 0.1));
    }
  }

  function pine(x: number, y: number, z: number, s: number): void {
    const trunk = new THREE.CylinderGeometry(0.015 * s, 0.02 * s, 0.12 * s, 5);
    trunk.translate(x, y + 0.06 * s, z);
    parts.push(tint(trunk, PALETTE.trunk, rand));
    leaf.setHSL(0.36 + rand() * 0.05, 0.4 + rand() * 0.15, 0.2 + rand() * 0.07);
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.ConeGeometry((0.13 - k * 0.035) * s, 0.16 * s, 6);
      cone.rotateY(rand());
      cone.translate(x, y + (0.16 + k * 0.09) * s, z);
      parts.push(tint(cone, leaf, rand, 0.08));
    }
  }

  function bush(x: number, y: number, z: number): void {
    const s = 0.05 + rand() * 0.05;
    const geo = lumpy(new THREE.IcosahedronGeometry(s, 0), 0.2, rand() * 100);
    geo.scale(1.2, 0.7, 1);
    geo.translate(x, y + s * 0.4, z);
    leaf.setHSL(0.24 + rand() * 0.07, 0.45, 0.3 + rand() * 0.08);
    parts.push(tint(geo, leaf, rand, 0.1));
  }

  function rock(x: number, z: number, s: number): void {
    const geo = lumpy(new THREE.IcosahedronGeometry(s, 0), 0.25, rand() * 100);
    geo.scale(1 + rand() * 0.4, 0.55 + rand() * 0.3, 1);
    geo.rotateY(rand() * Math.PI);
    geo.translate(x, Math.max(height(x, z), -0.25) + s * 0.15, z);
    parts.push(tint(geo, rand() > 0.4 ? PALETTE.rock : PALETTE.rockDark, rand, 0.08));
    reserved.push({ x, z, r: s });
    grow(x, z, s);
  }

  /** A box of one colour; its length runs along `angle`. */
  function slab(cx: number, cy: number, cz: number, len: number, hgt: number, wid: number, angle: number, color: THREE.Color): void {
    const geo = new THREE.BoxGeometry(len, hgt, wid);
    geo.rotateY(-angle);
    geo.translate(cx, cy, cz);
    parts.push(tint(geo, color, rand, 0.05));
  }

  function post(x: number, z: number, top: number, color = PALETTE.woodDark): void {
    const geo = new THREE.CylinderGeometry(0.018, 0.018, top + 0.6, 5);
    geo.translate(x, (top - 0.6) / 2, z);
    parts.push(tint(geo, color, rand, 0.05));
  }

  /** A wooden jetty from the beach out to sea along `angle`; returns its far end. */
  function jetty(angle: number, length: number): THREE.Vector2 {
    const start = coastAt(angle) - 0.25;
    const end = start + length;
    const mid = at(angle, (start + end) / 2);
    slab(mid.x, 0.1, mid.y, length, 0.03, 0.16, angle, PALETTE.wood);
    for (let t = start + 0.2; t <= end; t += 0.22) {
      for (const side of [-1, 1]) {
        const p = at(angle, t).add(at(angle + Math.PI / 2, side * 0.07));
        post(p.x, p.y, 0.09);
      }
    }
    const tip = at(angle, end);
    reserved.push({ x: mid.x, z: mid.y, r: length / 2 });
    grow(tip.x, tip.y, 0.2);
    return tip;
  }

  function house(angle: number, dist: number, size: number, roofs: RoofSwatch[]): boolean {
    const p = at(angle, dist);
    const h = height(p.x, p.y);
    if (h < 0.05 || !free(p.x, p.y, size * 0.42)) return false;
    const model = kit(HOUSES[Math.floor(rand() * HOUSES.length)], size);
    if (!model) return false;
    paintRoofs(model, roofs[Math.floor(rand() * roofs.length)]);
    addModel(model, p.x, h - 0.03, p.y, face(angle) + (rand() - 0.5) * 0.2);
    reserved.push({ x: p.x, z: p.y, r: size * 0.45 });
    return true;
  }

  function lighthouse(x: number, z: number): void {
    const base = new THREE.CylinderGeometry(0.2, 0.24, 0.5, 8);
    base.translate(x, -0.12, z);
    parts.push(tint(base, PALETTE.stoneDark, rand, 0.04));
    const bands = 4;
    for (let k = 0; k < bands; k++) {
      const r0 = 0.11 - k * 0.012;
      const seg = new THREE.CylinderGeometry(r0 - 0.012, r0, 0.16, 10);
      seg.translate(x, 0.21 + k * 0.16, z);
      parts.push(tint(seg, k % 2 ? PALETTE.red : PALETTE.white, rand, 0.02));
    }
    const top = 0.13 + bands * 0.16;
    const gallery = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10);
    gallery.translate(x, top + 0.015, z);
    parts.push(tint(gallery, PALETTE.woodDark, rand, 0.02));
    const lamp = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8);
    lamp.translate(x, top + 0.075, z);
    parts.push(tint(lamp, PALETTE.glass, rand, 0.02));
    const cap = new THREE.ConeGeometry(0.08, 0.09, 8);
    cap.translate(x, top + 0.165, z);
    parts.push(tint(cap, PALETTE.red, rand, 0.02));
    reserved.push({ x, z, r: 0.25 });
    grow(x, z, 0.3);
  }

  /** A harbour town: terraced rows of houses above the waterfront, a breakwater with a lighthouse, moored boats. */
  function buildHarbour(): void {
    const coast = coastAt(facing);
    // Breakwater: out from the beach, then a dog-leg arm sheltering the basin, a lighthouse at its end.
    const side = rand() > 0.5 ? 1 : -1;
    const armAngle = facing + side * 0.55;
    const pierStart = coastAt(armAngle) - 0.3;
    const pierLen = 1.25;
    const pierMid = at(armAngle, pierStart + pierLen / 2);
    slab(pierMid.x, -0.17, pierMid.y, pierLen, 0.6, 0.3, armAngle, PALETTE.stone);
    slab(pierMid.x, 0.135, pierMid.y, pierLen, 0.01, 0.31, armAngle, PALETTE.stoneDark);
    const elbow = at(armAngle, pierStart + pierLen);
    const turn = armAngle - (side * Math.PI) / 2;
    const armLen = 0.95;
    const armMid = elbow.clone().add(at(turn, armLen / 2 - 0.1));
    slab(armMid.x, -0.17, armMid.y, armLen, 0.6, 0.26, turn, PALETTE.stone);
    const tip = elbow.clone().add(at(turn, armLen - 0.05));
    lighthouse(tip.x, tip.y);
    reserved.push({ x: pierMid.x, z: pierMid.y, r: pierLen / 2 }, { x: armMid.x, z: armMid.y, r: armLen / 2 });
    grow(elbow.x, elbow.y, 0.3);

    // Boats moored inside the breakwater, alongside the pier.
    const inward = armAngle - (side * Math.PI) / 2;
    const berth1 = at(armAngle, pierStart + pierLen * 0.45).add(at(inward, 0.36));
    float(kit('pirate/ship-small', 0.62), berth1.x, berth1.y, armAngle + Math.PI);
    const berth2 = at(armAngle, pierStart + pierLen * 0.9).add(at(inward, 0.33));
    float(kit('pirate/boat-row-small', 0.34), berth2.x, berth2.y, armAngle + 0.2);

    // Quayside: barrels and a chest on the pier root, market parasols on the promenade.
    for (let k = 0; k < 3; k++) {
      const p = at(armAngle, pierStart + 0.2 + k * 0.14).add(at(inward, -0.08));
      addModel(kit(k === 1 ? 'pirate/chest' : 'pirate/barrel', 0.08), p.x, 0.14, p.y, rand() * 6);
    }
    for (let k = -1; k <= 1; k += 2) {
      const ang = facing + k * 0.22;
      const p = at(ang, coastAt(ang) - 0.32);
      addModel(kit('commercial/detail-parasol-a', 0.16), p.x, Math.max(height(p.x, p.y), 0.06) - 0.01, p.y, rand() * 6);
      reserved.push({ x: p.x, z: p.y, r: 0.12 });
    }

    // Houses: rows climbing the slope behind the waterfront, each facing the sea.
    for (let row = 0; row < 3; row++) {
      const spacing = 0.36;
      const ringDist = coast - 0.52 - row * 0.38;
      if (ringDist < 0.3) break;
      const count = Math.max(2, Math.floor((1.7 * ringDist) / spacing));
      for (let k = 0; k < count; k++) {
        const ang = facing + (k - (count - 1) / 2) * (spacing / ringDist) + (rand() - 0.5) * 0.06;
        const dist = coastAt(ang) - 0.52 - row * 0.38 + (rand() - 0.5) * 0.06;
        house(ang, dist, 0.27 + rand() * 0.06, TOWN_ROOFS);
      }
    }
    // A wooden jetty with a rowing boat on the other side of town.
    const jettyAngle = facing - side * 0.75;
    const end = jetty(jettyAngle, 0.6);
    const boatAt = end.clone().add(at(jettyAngle + Math.PI / 2, 0.16));
    float(kit('pirate/boat-row-small', 0.32), boatAt.x, boatAt.y, jettyAngle + 0.3);
  }

  /** A fishing village: a few houses above the beach, a jetty and rowing boats. */
  function buildVillage(): void {
    for (let k = -1; k <= 1; k++) {
      const ang = facing + k * 0.45;
      house(ang, coastAt(ang) - 0.48 - Math.abs(k) * 0.05, 0.28 + rand() * 0.05, ['red', 'orange', 'red']);
    }
    const ang = facing + 0.22;
    const end = jetty(ang, 0.7);
    for (const side of [-1, 1]) {
      const p = end
        .clone()
        .add(at(ang + Math.PI, 0.12 + (side + 1) * 0.12))
        .add(at(ang + Math.PI / 2, side * 0.17));
      float(kit('pirate/boat-row-small', 0.3), p.x, p.y, ang + side * 0.25);
    }
  }

  /** A resort: thatched bungalows on stilts over the lagoon, a boardwalk, parasols on the beach. */
  function buildResort(): void {
    const start = coastAt(facing) - 0.2;
    const walk = 1.1;
    const mid = at(facing, start + walk / 2);
    slab(mid.x, 0.1, mid.y, walk, 0.025, 0.12, facing, PALETTE.wood);
    for (let t = start + 0.25; t < start + walk; t += 0.25) {
      const p = at(facing, t);
      post(p.x, p.y, 0.09);
    }
    reserved.push({ x: mid.x, z: mid.y, r: walk / 2 });
    for (let k = 0; k < 4; k++) {
      const t = start + 0.45 + Math.floor(k / 2) * 0.42;
      const sideways = k % 2 ? 1 : -1;
      const p = at(facing, t).add(at(facing + Math.PI / 2, sideways * 0.27));
      const link = at(facing, t).add(at(facing + Math.PI / 2, sideways * 0.12));
      slab(link.x, 0.1, link.y, 0.16, 0.02, 0.07, facing + Math.PI / 2, PALETTE.wood);
      bungalow(p.x, p.y, facing + (sideways > 0 ? Math.PI / 2 : -Math.PI / 2));
    }
    const tip = at(facing, start + walk);
    grow(tip.x, tip.y, 0.45);
    for (let k = -2; k <= 2; k++) {
      if (k === 0) continue;
      const ang = facing + k * 0.28;
      const p = at(ang, coastAt(ang) - 0.2);
      addModel(kit('commercial/detail-parasol-a', 0.15), p.x, Math.max(height(p.x, p.y), 0.04) - 0.01, p.y, rand() * 6);
      reserved.push({ x: p.x, z: p.y, r: 0.12 });
    }
  }

  function bungalow(x: number, z: number, angle: number): void {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) post(x + dx * 0.08, z + dz * 0.08, 0.1);
    slab(x, 0.11, z, 0.26, 0.025, 0.26, angle, PALETTE.wood);
    slab(x, 0.18, z, 0.18, 0.12, 0.16, angle, PALETTE.thatch.clone().lerp(PALETTE.white, 0.55));
    const roof = new THREE.ConeGeometry(0.17, 0.14, 4);
    roof.rotateY(Math.PI / 4 - angle);
    roof.translate(x, 0.31, z);
    parts.push(tint(roof, PALETTE.thatch, rand, 0.06));
    reserved.push({ x, z, r: 0.18 });
  }
}

/** Merges kit models into one mesh per material (they share a few colormaps), cutting draw calls. */
function bakeModels(parent: THREE.Group, models: THREE.Object3D[]): void {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const root of models) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (geo.index) geo = geo.toNonIndexed();
      for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
      if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
      const list = buckets.get(o.material) ?? [];
      list.push(geo);
      buckets.set(o.material, list);
    });
  }
  for (const [material, list] of buckets) {
    const merged = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}
