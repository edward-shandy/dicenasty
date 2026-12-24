import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dieFaceTextures, PIPS } from './textures';

export const DIE_SIZE = 0.62;

/** Which die face shows each value: BoxGeometry face order is +x, -x, +y, -y, +z, -z. */
export const FACE_VALUES = [2, 5, 1, 6, 3, 4];

const SIZE = 256;

export function canvas(size = SIZE): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, ctx: c.getContext('2d')! };
}

export function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Repeatable 0..1 noise from whole numbers. */
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374_761_393) ^ Math.imul(y, 668_265_263) ^ Math.imul(seed, 1_274_126_177);
  h = Math.imul(h ^ (h >>> 13), 1_103_515_245);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function noise(x: number, y: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [s(x - i), s(y - j)];
  const top = hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u;
  const low = hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u;
  return top * (1 - v) + low * v;
}

const clouds = (x: number, y: number, seed: number, octaves = 4): number => {
  let sum = 0;
  let part = 0.5;
  for (let o = 0; o < octaves; o++, part /= 2) sum += noise(x * 2 ** o, y * 2 ** o, seed + o) * part;
  return sum / (1 - 2 ** -octaves);
};

/** Paints every pixel of a small canvas and draws it over a face, which softens it. */
function paintSoft(ctx: CanvasRenderingContext2D, size: number, colour: (x: number, y: number) => [number, number, number]): void {
  const small = canvas(size);
  const image = small.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, g, b] = colour(x / size, y / size);
      image.data.set([r, g, b, 255], (y * size + x) * 4);
    }
  small.ctx.putImageData(image, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small.c, 0, 0, SIZE, SIZE);
}

type Stop = [at: number, r: number, g: number, b: number];
function ramp(stops: Stop[], x: number): [number, number, number] {
  let i = 1;
  while (i < stops.length - 1 && x > stops[i][0]) i++;
  const [a, b] = [stops[i - 1], stops[i]];
  const k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

function pips(ctx: CanvasRenderingContext2D, value: number, draw: (x: number, y: number, r: number) => void): void {
  const r = SIZE * (value === 1 ? 0.12 : 0.085);
  ctx.save();
  for (const [x, y] of PIPS[value]) draw(x * SIZE, y * SIZE, r);
  ctx.restore();
}

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient): void => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

/** Deep green stone with pale veins and gold pips. */
function jade(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 96, (x, y) => {
    const vein = Math.abs(clouds(x * 3 + 7, y * 3, value) - 0.5) * 2;
    const [r, g, b] = ramp([[0, 6, 92, 62], [1, 32, 160, 104]], clouds(x * 2.2, y * 2.2, value + 20));
    const light = vein < 0.07 ? (1 - vein / 0.07) * 0.35 : 0;
    return [r + (190 - r) * light, g + (240 - g) * light, b + (205 - b) * light];
  });
  pips(ctx, value, (x, y, r) => {
    const gold = ctx.createRadialGradient(x + r * 0.3, y + r * 0.35, r * 0.1, x, y, r);
    gold.addColorStop(0, '#ffe08a');
    gold.addColorStop(0.7, '#e09a1e');
    gold.addColorStop(1, '#8a5206');
    disc(ctx, x, y, r, gold);
  });
  return new THREE.MeshPhysicalMaterial({ map: texture(c), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 });
}

/** Lake ice: bright, with cracks and trapped air, and pips frozen deep blue. */
function ice(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 96, (x, y) => ramp([[0.2, 74, 160, 236], [0.55, 140, 205, 250], [0.85, 226, 246, 255]], clouds(x * 2.4, y * 2.4, value + 40)));
  ctx.strokeStyle = 'rgb(255 255 255 / 0.6)';
  for (let k = 0; k < 6; k++) {
    let [x, y] = [hash(k, value, 1) * SIZE, hash(k, value, 2) * SIZE];
    ctx.lineWidth = 0.8 + hash(k, value, 3) * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let a = hash(k, value, 4) * 6.3;
    for (let i = 0; i < 6; i++) {
      a += (hash(k, i, value + 9) - 0.5) * 1.3;
      ctx.lineTo((x += Math.cos(a) * 26), (y += Math.sin(a) * 26));
    }
    ctx.stroke();
  }
  for (let k = 0; k < 26; k++) disc(ctx, hash(k, value, 5) * SIZE, hash(k, value, 6) * SIZE, 1 + hash(k, value, 7) * 3, 'rgb(255 255 255 / 0.5)');
  pips(ctx, value, (x, y, r) => {
    disc(ctx, x, y, r, '#123d9c');
    disc(ctx, x + r * 0.22, y + r * 0.26, r * 0.55, '#2f6fe0');
  });
  return new THREE.MeshPhysicalMaterial({ map: texture(c), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#3a8be0', emissiveIntensity: 0.16 });
}

/** Black rock with fire in the cracks. */
function lava(value: number): THREE.Material {
  const rock = canvas();
  const fire = canvas();
  const n = 4;
  const seeds: [number, number][] = [];
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) seeds.push([(i + 0.15 + hash(i, j, value) * 0.7) / n, (j + 0.15 + hash(i, j, value + 50) * 0.7) / n]);
  const edge = (x: number, y: number) => {
    let [a, b] = [9, 9];
    for (const [sx, sy] of seeds) {
      const d = Math.hypot(sx - x, sy - y);
      if (d < a) [a, b] = [d, a];
      else if (d < b) b = d;
    }
    return b - a;
  };
  paintSoft(rock.ctx, 96, (x, y) => ramp([[0, 24, 14, 14], [1, 62, 46, 48]], clouds(x * 5, y * 5, value)));
  paintSoft(fire.ctx, 128, (x, y) => ramp([[0, 255, 206, 92], [0.03, 255, 108, 20], [0.075, 120, 18, 4], [0.13, 0, 0, 0]], edge(x, y)));
  pips(rock.ctx, value, (x, y, r) => disc(rock.ctx, x, y, r, '#ffb347'));
  pips(fire.ctx, value, (x, y, r) => {
    disc(fire.ctx, x, y, r * 1.3, 'rgb(0 0 0 / 0.75)');
    disc(fire.ctx, x, y, r, '#ffb02e');
    disc(fire.ctx, x, y, r * 0.6, '#ffe39a');
  });
  return new THREE.MeshStandardMaterial({ map: texture(rock.c), emissiveMap: texture(fire.c), emissive: '#ffffff', emissiveIntensity: 1.5, roughness: 0.6 });
}

/** The night sky the Dynasty Star is made of; the 1 is the game's crown. */
function star(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 128, (x, y) => {
    const [wx, wy] = [clouds(x * 3, y * 3, value + 60), clouds(x * 3 + 5, y * 3 + 2, value + 70)];
    return ramp(
      [[0.26, 10, 8, 52], [0.42, 44, 20, 150], [0.52, 128, 34, 214], [0.6, 246, 66, 170], [0.68, 66, 176, 255], [0.8, 220, 250, 255]],
      clouds(x * 2.6 + wx * 2.4, y * 2.6 + wy * 2.4, value + 80),
    );
  });
  for (let k = 0; k < 60; k++) disc(ctx, hash(k, value, 11) * SIZE, hash(k, value, 12) * SIZE, 0.6 + hash(k, value, 13) ** 4 * 2.6, '#ffffff');
  const cup = (x: number, y: number, r: number) => {
    disc(ctx, x, y, r * 1.35, '#7a4408');
    disc(ctx, x, y, r * 1.22, '#ffbe3c');
    disc(ctx, x, y, r * 0.86, '#fff3c9');
  };
  if (value === 1) {
    const at = (x: number, y: number): [number, number] => [SIZE * (0.5 + x * 1.15), SIZE * (0.5 - y * 1.15)];
    const line: [number, number][] = [[-0.2, -0.16], [-0.25, 0.13], [-0.105, 0], [0, 0.2], [0.105, 0], [0.25, 0.13], [0.2, -0.16]];
    ctx.lineJoin = 'round';
    for (const [width, colour] of [[22, '#7a4408'], [15, '#ffc23f'], [5, '#fff0b8']] as const) {
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(...at(x, y)) : ctx.moveTo(...at(x, y))));
      ctx.closePath();
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.stroke();
    }
    for (const i of [1, 3, 5]) cup(...at(line[i][0], line[i][1] + 0.02), 11);
  } else pips(ctx, value, (x, y, r) => cup(x, y, r * 0.95));
  const map = texture(c);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.62, roughness: 0.16, metalness: 0.1 });
}

/** Golden bars along the edges and a ball on each corner. */
function frame(): THREE.Mesh {
  const q = DIE_SIZE * 0.47;
  const parts: THREE.BufferGeometry[] = [];
  for (const a of [-q, q])
    for (const b of [-q, q]) {
      for (const axis of [0, 1, 2]) {
        const bar = new THREE.CylinderGeometry(DIE_SIZE * 0.052, DIE_SIZE * 0.052, q * 2, 8);
        if (axis === 0) bar.rotateZ(Math.PI / 2).translate(0, a, b);
        else if (axis === 1) bar.translate(a, 0, b);
        else bar.rotateX(Math.PI / 2).translate(a, b, 0);
        parts.push(bar);
      }
      for (const c of [-q, q]) parts.push(new THREE.SphereGeometry(DIE_SIZE * 0.088, 10, 8).translate(a, b, c));
    }
  const gold = new THREE.MeshStandardMaterial({ color: '#ffb52e', metalness: 0.85, roughness: 0.24, emissive: '#9a5200', emissiveIntensity: 0.45 });
  return new THREE.Mesh(mergeGeometries(parts), gold);
}

const FACE: Record<DieId, (value: number) => THREE.Material> = {
  // Lacquered ivory: a clearcoat over a slightly rough base catches the studio light on the rounded edges.
  ivory: (value) => {
    const { map, bump } = dieFaceTextures(value);
    return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
  },
  jade,
  ice,
  lava,
  star,
};

/** One die of a kind, centred on its own middle. The first of a kind paints its six faces; `like` shares them. */
export function makeDie(id: DieId, like?: THREE.Object3D): THREE.Object3D {
  if (like) return like.clone();
  const die = new THREE.Mesh(new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_SIZE * (id === 'star' ? 0.06 : 0.16)), FACE_VALUES.map(FACE[id]));
  if (id === 'star') die.add(frame());
  die.traverse((o) => (o.castShadow = true));
  return die;
}
