import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { kit, paintRoofs, type KitModel, type RoofSwatch } from './kit';

/** Deterministic random numbers, so every island keeps its shape between loads. */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const SAND_WET = new THREE.Color('#cdb07a');
const SAND = new THREE.Color('#f1ddb0');
const GRASS = new THREE.Color('#5f9a3c');
const FOREST = new THREE.Color('#2f6a2c');
const ROCK = new THREE.Color('#8d857a');

export interface IslandShape {
  /** Height of the ground above sea level at a local point (negative under water). */
  height(x: number, z: number): number;
  /** Rough radius, for boats and the shallow-water ring. */
  radius: number;
}

/**
 * A natural-looking island: a ragged coastline, a sand beach sloping under the water, grassy lowlands
 * rising to a forested hill with bare rock on the steepest ground.
 */
function terrain(radius: number, seed: number): { mesh: THREE.Mesh; shape: IslandShape } {
  const rand = rng(seed);
  const coast = Array.from({ length: 5 }, (_, k) => ({ amp: (0.16 / (k + 1)) * (0.6 + rand()), freq: k + 2, phase: rand() * Math.PI * 2 }));
  const bumps = Array.from({ length: 4 }, () => ({ fx: 0.8 + rand() * 1.6, fz: 0.8 + rand() * 1.6, phase: rand() * 6, amp: 0.05 + rand() * 0.06 }));
  const peak = { x: (rand() - 0.5) * radius * 0.5, z: (rand() - 0.5) * radius * 0.5, h: radius * (0.22 + rand() * 0.2) };

  const edge = (angle: number) => radius * (1 + coast.reduce((sum, c) => sum + c.amp * Math.sin(angle * c.freq + c.phase), 0));
  const height = (x: number, z: number) => {
    const rho = Math.hypot(x, z) / edge(Math.atan2(z, x));
    // Beach shelf: dry sand inland of 0.8, sloping under water past the coastline.
    const shore = THREE.MathUtils.smoothstep(1.08, 0.78, rho) * 0.14 - 0.12;
    const hill = Math.exp(-((x - peak.x) ** 2 + (z - peak.z) ** 2) / (radius * radius * 0.28)) * peak.h * THREE.MathUtils.smoothstep(0.95, 0.55, rho);
    const noise = bumps.reduce((s, b) => s + Math.sin(x * b.fx + b.phase) * Math.cos(z * b.fz - b.phase) * b.amp, 0) * THREE.MathUtils.smoothstep(0.9, 0.5, rho);
    return shore + hill + noise;
  };

  const rings = 22;
  const segments = 72;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  positions.push(0, height(0, 0), 0);
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const dist = (r / rings) * 1.15 * edge(a);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      positions.push(x, height(x, z), z);
    }
  }
  for (let s = 0; s < segments; s++) indices.push(0, 1 + ((s + 1) % segments), 1 + s);
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * segments;
    const a1 = 1 + r * segments;
    for (let s = 0; s < segments; s++) {
      const n = (s + 1) % segments;
      indices.push(a0 + s, a0 + n, a1 + s, a0 + n, a1 + n, a1 + s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Colour by height and slope, with a little noise so bands don't look ruled.
  const normals = geo.getAttribute('normal');
  const c = new THREE.Color();
  for (let i = 0; i < positions.length / 3; i++) {
    const y = positions[i * 3 + 1];
    const slope = 1 - normals.getY(i);
    const jitter = (Math.sin(positions[i * 3] * 7.1 + seed) * Math.cos(positions[i * 3 + 2] * 6.3) + 1) * 0.5;
    if (y < 0.0) c.copy(SAND_WET);
    else if (y < 0.05 + jitter * 0.03) c.copy(SAND_WET).lerp(SAND, THREE.MathUtils.smoothstep(0, 0.04, y));
    else if (y < 0.1 + jitter * 0.04) c.copy(SAND).lerp(GRASS, THREE.MathUtils.smoothstep(0.06, 0.12, y));
    else c.copy(GRASS).lerp(FOREST, THREE.MathUtils.smoothstep(0.15, peak.h * 0.6, y + jitter * 0.05));
    if (slope > 0.28 && y > 0.12) c.lerp(ROCK, THREE.MathUtils.smoothstep(0.28, 0.5, slope));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, shape: { height, radius } };
}

const PALMS: KitModel[] = ['pirate/palm-detailed-bend', 'pirate/palm-detailed-straight', 'pirate/palm-bend', 'pirate/palm-straight'];
const HOUSES: KitModel[] = ['suburban/building-type-a', 'suburban/building-type-c', 'suburban/building-type-h', 'suburban/building-type-o', 'suburban/building-type-s'];
/** Terracotta and clay roofs read as a real coastal village rather than a toy town. */
const VILLAGE_ROOFS: RoofSwatch[] = ['red', 'orange', 'red'];

function place(group: THREE.Group, obj: THREE.Object3D | null, shape: IslandShape, x: number, z: number, sink = 0.02): void {
  if (!obj) return;
  obj.position.set(x, shape.height(x, z) - sink, z);
  group.add(obj);
}

/** A whole island: terrain plus palms on the beach, forest on the hill, rocks and a small village with a jetty. */
export function realisticIsland(radius: number, seed: number, village: boolean): { group: THREE.Group; shape: IslandShape } {
  const rand = rng(seed * 7 + 3);
  const { mesh, shape } = terrain(radius, seed);
  const group = new THREE.Group();
  group.add(mesh);
  // The village faces one side of the island; its clearing is kept free of jungle.
  const facing = rand() * Math.PI * 2;
  const clearing = village ? [-1, 0, 1].map((i) => ({ a: facing + i * 0.42, r: radius * 0.54 })) : [];
  const inClearing = (x: number, z: number) => clearing.some((c) => Math.hypot(x - Math.cos(c.a) * c.r, z - Math.sin(c.a) * c.r) < 0.45);

  // Palms ring the beach and lean out toward the sea.
  const palms = Math.round(radius * 7);
  for (let i = 0; i < palms; i++) {
    const a = rand() * Math.PI * 2;
    const r = radius * (0.62 + rand() * 0.2);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (shape.height(x, z) < 0.03 || inClearing(x, z)) continue;
    const palm = kit(PALMS[Math.floor(rand() * PALMS.length)], 0.42 + rand() * 0.3);
    if (!palm) continue;
    palm.rotation.y = -a + Math.PI / 2 + (rand() - 0.5) * 0.6;
    place(group, palm, shape, x, z);
  }

  // Jungle on the hill: lumpy canopy clumps in several greens, merged into one mesh per island.
  const canopy: THREE.BufferGeometry[] = [];
  const leaf = new THREE.Color();
  const clumps = Math.round(radius * radius * 20);
  for (let i = 0; i < clumps; i++) {
    const a = rand() * Math.PI * 2;
    const r = radius * Math.sqrt(rand()) * 0.66;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const ground = shape.height(x, z);
    if (ground < 0.12 || inClearing(x, z)) continue;
    const size = 0.13 + rand() * 0.2;
    const geo = new THREE.IcosahedronGeometry(size, 1);
    const pos = geo.getAttribute('position');
    for (let v = 0; v < pos.count; v++) {
      const k = 0.8 + rand() * 0.35;
      pos.setXYZ(v, pos.getX(v) * k, pos.getY(v) * k * 0.75, pos.getZ(v) * k);
    }
    geo.translate(x, ground + size * 0.55, z);
    leaf.setHSL(0.27 + rand() * 0.07, 0.55 + rand() * 0.25, 0.12 + rand() * 0.1);
    const colors = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      // Lighter on top, as if lit through the leaves.
      const lift = THREE.MathUtils.clamp((pos.getY(v) - ground) / (size * 1.2), 0, 1) * 0.05;
      colors.set([leaf.r + lift, leaf.g + lift, leaf.b + lift * 0.5], v * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.deleteAttribute('uv');
    canopy.push(geo);
  }
  if (canopy.length) {
    const merged = mergeGeometries(canopy);
    merged.computeVertexNormals();
    const jungle = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    jungle.castShadow = true;
    jungle.receiveShadow = true;
    group.add(jungle);
    canopy.forEach((g) => g.dispose());
  }

  // Rocks on the shoreline, half in the water.
  for (let i = 0; i < 3 + Math.round(radius); i++) {
    const a = rand() * Math.PI * 2;
    const r = radius * (0.95 + rand() * 0.15);
    const rock = kit(rand() > 0.5 ? 'pirate/rocks-a' : 'pirate/rocks-sand-a', 0.25 + rand() * 0.3);
    if (!rock) continue;
    rock.rotation.y = rand() * Math.PI * 2;
    place(group, rock, shape, Math.cos(a) * r, Math.sin(a) * r, 0.08);
  }

  if (village) {
    // A few houses on the low ground behind the beach, all facing the water, with a jetty and a rowing boat.
    clearing.forEach(({ a, r }) => {
      const house = kit(HOUSES[Math.floor(rand() * HOUSES.length)], 0.38 + rand() * 0.08);
      if (!house) return;
      paintRoofs(house, VILLAGE_ROOFS[Math.floor(rand() * VILLAGE_ROOFS.length)]);
      house.rotation.y = -a - Math.PI / 2;
      place(group, house, shape, Math.cos(a) * r, Math.sin(a) * r, 0.04);
    });
    const dock = kit('pirate/structure-platform-dock-small', 0.7);
    if (dock) {
      const r = radius * 0.98;
      dock.rotation.y = -facing - Math.PI / 2;
      dock.position.set(Math.cos(facing) * r, -0.1, Math.sin(facing) * r);
      group.add(dock);
      const rowboat = kit('pirate/boat-row-small', 0.45);
      if (rowboat) {
        const br = r + 0.45;
        rowboat.rotation.y = -facing + 0.4;
        rowboat.position.set(Math.cos(facing + 0.25) * br, -0.08, Math.sin(facing + 0.25) * br);
        group.add(rowboat);
      }
    }
  }
  return { group, shape };
}
