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

/** The dynasty's crown around the middle of a 2 × 2 square, y down: three tall points on a curved band. */
export function crownPath(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(-0.6, 0.46);
  ctx.lineTo(-0.82, -0.26);
  ctx.lineTo(-0.33, 0.08);
  ctx.lineTo(0, -0.54);
  ctx.lineTo(0.33, 0.08);
  ctx.lineTo(0.82, -0.26);
  ctx.lineTo(0.6, 0.46);
  ctx.quadraticCurveTo(0, 0.64, -0.6, 0.46);
  ctx.closePath();
}
/** The drops on its points. */
export function crownTips(ctx: CanvasRenderingContext2D, r = 0.12): void {
  for (const [x, y] of [[-0.84, -0.36], [0, -0.66], [0.84, -0.36]]) {
    ctx.moveTo(x, y - r * 1.9);
    ctx.bezierCurveTo(x + r * 0.5, y - r, x + r, y - r * 0.4, x + r, y);
    ctx.arc(x, y, r, 0, Math.PI);
    ctx.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.5, y - r, x, y - r * 1.9);
  }
}

/** One petal of a cherry blossom, from the middle upward to 1, notched at the tip. */
export function petalPath(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(0, -0.08);
  ctx.bezierCurveTo(-0.38, -0.28, -0.6, -0.74, -0.16, -0.99);
  ctx.lineTo(0, -0.88);
  ctx.lineTo(0.16, -0.99);
  ctx.bezierCurveTo(0.6, -0.74, 0.38, -0.28, 0, -0.08);
}
/** A petal that has come off: a long drop, slightly bent. */
export function loosePetal(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(0.04, 0);
  ctx.bezierCurveTo(-0.46, -0.2, -0.5, -0.74, 0.1, -1);
  ctx.bezierCurveTo(0.5, -0.72, 0.42, -0.2, 0.04, 0);
}

/** A cherry blossom around the middle of a 2 × 2 square; `rim` is the line round each petal. */
export function blossom(ctx: CanvasRenderingContext2D, light: string, deep: string, heart: string, rim: [string, number][]): void {
  ctx.lineJoin = ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i / 5) * Math.PI * 2);
    const fill = ctx.createLinearGradient(0, 0, 0, -1);
    fill.addColorStop(0, deep);
    fill.addColorStop(0.45, light);
    fill.addColorStop(1, light);
    ctx.fillStyle = fill;
    ctx.beginPath();
    petalPath(ctx);
    ctx.fill();
    for (const [colour, width] of rim) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
  for (let i = 0; i < 10; i++) {
    const [a, far] = [(i / 10 + 0.05) * Math.PI * 2, i % 2 ? 0.3 : 0.42];
    ctx.strokeStyle = ctx.fillStyle = heart;
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(a) * far, Math.cos(a) * far);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.sin(a) * far, Math.cos(a) * far, 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A line of polished gold, dark at its edges. */
function gilt(ctx: CanvasRenderingContext2D, path: () => void, width: number): void {
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [w, colour] of [[width, '#8a5206'], [width * 0.68, '#f2b233'], [width * 0.22, '#fff3c4']] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    path();
    ctx.stroke();
  }
}

/** A round stud set in gold. */
function stud(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, light: string, mid: string, dark: string): void {
  disc(ctx, x, y, r * 1.36, '#7a4408');
  disc(ctx, x, y, r * 1.22, '#ffc23f');
  const dome = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
  dome.addColorStop(0, light);
  dome.addColorStop(0.45, mid);
  dome.addColorStop(1, dark);
  disc(ctx, x, y, r, dome);
}

/** The violet galaxy the Dynasty Star is made of; the 1 is the dynasty's crown. */
function star(value: number): THREE.Material {
  const { c, ctx } = canvas();
  const turn = hash(value, 3, 3) * 6.283;
  const [mx, my] = [0.5 + (hash(value, 1, 3) - 0.5) * 0.3, 0.5 + (hash(value, 2, 3) - 0.5) * 0.3];
  paintSoft(ctx, 128, (x, y) => {
    const [dx, dy] = [x - mx, (y - my) * 1.5];
    const r = Math.hypot(dx, dy);
    // Two arms wound round a bright heart, torn up by clouds.
    const arm = 0.5 + 0.5 * Math.cos(2 * (Math.atan2(dy, dx) + turn) - Math.log(r + 0.04) * 5);
    const mist = clouds(x * 4 + 3, y * 4, value + 80);
    const light = Math.exp(-r * r * 60) * 0.55 + arm * Math.exp(-r * 2.4) * (0.2 + mist * 0.75) + mist * 0.3;
    return ramp([[0.08, 12, 6, 44], [0.26, 40, 14, 118], [0.44, 98, 28, 206], [0.62, 176, 72, 250], [0.82, 236, 170, 255], [1, 255, 246, 255]], light);
  });
  for (let k = 0; k < 70; k++) disc(ctx, hash(k, value, 11) * SIZE, hash(k, value, 12) * SIZE, 0.5 + hash(k, value, 13) ** 4 * 2.4, k % 5 ? '#ffffff' : '#ffd98a');
  gilt(ctx, () => ctx.roundRect(21, 21, SIZE - 42, SIZE - 42, 18), 5);
  if (value === 1) {
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2 + 6);
    ctx.scale(92, 92);
    ctx.fillStyle = 'rgb(255 178 60 / 0.3)';
    ctx.beginPath();
    crownPath(ctx);
    ctx.fill();
    gilt(ctx, () => crownPath(ctx), 0.19);
    gilt(ctx, () => { ctx.moveTo(-0.52, 0.3); ctx.quadraticCurveTo(0, 0.47, 0.52, 0.3); }, 0.09);
    ctx.fillStyle = '#ffce55';
    ctx.strokeStyle = '#7a4408';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    crownTips(ctx, 0.14);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  } else pips(ctx, value, (x, y, r) => stud(ctx, x, y, r * 0.95, '#fffbe6', '#ffd873', '#d98a14'));
  const map = texture(c);
  return new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
}

/** Pink crystal with cherry petals caught inside; the 1 is a blossom edged in gold. */
function sakura(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 96, (x, y) => {
    // Glass is brightest along its edges, where the light is trapped.
    const edge = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) * 2;
    const n = clouds(x * 2 + 5, y * 2, value + 30);
    return ramp([[0.1, 112, 44, 118], [0.36, 176, 78, 158], [0.62, 232, 126, 192], [0.85, 255, 196, 228], [1, 255, 240, 248]], n * 0.5 + edge ** 7 * 0.75 + (1 - y) * 0.16);
  });
  const drift = (k: number, size: number, alpha: number, draw: () => void) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate((0.12 + hash(k, value, 41) * 0.76) * SIZE, (0.12 + hash(k, value, 42) * 0.76) * SIZE);
    ctx.rotate(hash(k, value, 43) * 6.283);
    ctx.scale(size, size * (0.55 + hash(k, value, 44) * 0.45));
    draw();
    ctx.restore();
  };
  // Deep in the glass first, large and faint; then those just under the surface.
  for (let k = 0; k < 14; k++) {
    const near = k > 6;
    drift(k, near ? 28 + hash(k, value, 45) * 16 : 64, near ? 0.94 : 0.24, () => {
      const fill = ctx.createLinearGradient(0, -0.1, 0, -1);
      fill.addColorStop(0, '#f586b6');
      fill.addColorStop(0.7, '#ffe6f1');
      fill.addColorStop(1, '#ffffff');
      ctx.fillStyle = fill;
      ctx.beginPath();
      loosePetal(ctx);
      ctx.fill();
    });
  }
  if (value !== 1) for (let k = 20; k < 22; k++) drift(k, 40, 0.96, () => blossom(ctx, '#ffd3e6', '#ff6fae', '#ffe2a0', [['#d9912f', 0.07], ['#ffdf98', 0.03]]));
  for (let k = 0; k < 26; k++) disc(ctx, hash(k, value, 46) * SIZE, hash(k, value, 47) * SIZE, 0.6 + hash(k, value, 48) ** 3 * 2.2, 'rgb(255 255 255 / 0.85)');
  // Light caught in the rim of the glass.
  for (const [width, a] of [[34, 0.1], [22, 0.16], [11, 0.4]]) {
    ctx.strokeStyle = `rgb(255 232 245 / ${a})`;
    ctx.lineWidth = width;
    ctx.strokeRect(9, 9, SIZE - 18, SIZE - 18);
  }
  // A gleam across the pane.
  const gleam = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  for (const [at, a] of [[0.16, 0], [0.2, 0.34], [0.34, 0.26], [0.35, 0.04], [0.39, 0.03], [0.4, 0.24], [0.44, 0]]) gleam.addColorStop(at, `rgb(255 255 255 / ${a})`);
  ctx.fillStyle = gleam;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (value === 1) {
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2 + 5);
    ctx.scale(88, 88);
    blossom(ctx, '#ffc4dd', '#ff5fa2', '#fff0b8', [['#8a5206', 0.13], ['#f7bd4a', 0.085], ['#fff3c4', 0.025]]);
    ctx.restore();
  } else pips(ctx, value, (x, y, r) => stud(ctx, x, y, r * 0.95, '#ffffff', '#fff3dc', '#eec48e'));
  const map = texture(c);
  return new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.36, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
}

/** Mother-of-pearl laced with gold, with ruby pips; the 1 is a winged sun. */
function genesis(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 128, (x, y) => {
    const n = clouds(x * 2.2 + clouds(x * 2, y * 2, value + 90) * 2, y * 2.2, value + 91);
    // Every colour of light, but only a breath of it over the white.
    const [r, g, b] = [0, 0.33, 0.67].map((p) => 0.5 + 0.5 * Math.cos(6.283 * (n * 2.4 + p)));
    const vein = Math.abs(clouds(x * 3.4 + 4, y * 3.4 + 9, value + 95) - 0.5) * 2;
    const gold = Math.min(1, Math.max(0, 1 - vein / 0.075) * 1.6);
    // Sheets of colour drift through warm white.
    const sheen = Math.min(1, Math.max(0, (clouds(x * 1.7 + 11, y * 1.7, value + 97) - 0.4) * 5));
    const over = (white: number, light: number, at: number) => (white - 118 * sheen * (1 - light)) * (1 - gold) + at * gold;
    return [over(255, r, 226), over(250, g, 142), over(238, b, 16)];
  });
  // A thin inner border.
  gilt(ctx, () => ctx.roundRect(27, 27, SIZE - 54, SIZE - 54, 22), 8);
  const gem = (x: number, y: number, r: number) => stud(ctx, x, y, r, '#ff8fb0', '#d5103f', '#5c0019');
  if (value === 1) {
    const m = SIZE / 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const far = i % 2 ? 50 : 64;
      gilt(ctx, () => {
        ctx.moveTo(m + Math.cos(a) * 34, m + Math.sin(a) * 34);
        ctx.lineTo(m + Math.cos(a) * far, m + Math.sin(a) * far);
      }, 9);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++)
        gilt(ctx, () => {
          ctx.moveTo(m + side * 30, m + 10 + i * 8);
          ctx.quadraticCurveTo(m + side * (72 - i * 6), m + 14 + i * 11, m + side * (90 - i * 12), m - 52 + i * 25);
        }, 15);
    gem(m, m, 30);
  } else pips(ctx, value, (x, y, r) => gem(x, y, r * 0.92));
  const map = texture(c);
  return new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.26, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04 });
}

interface Frame {
  /** Thickness of the bars and of the balls on the corners, as shares of the die. */
  bar: number;
  ball: number;
  colour: string;
  glow: string;
  rubies?: boolean;
}
/** Sharp-edged dice in a golden frame. */
const FRAMES: Partial<Record<DieId, Frame>> = {
  // Rose gold, its bars flowing into each other.
  sakura: { bar: 0.034, ball: 0.036, colour: '#ffcf8a', glow: '#b8691c' },
  genesis: { bar: 0.052, ball: 0.088, colour: '#ffb52e', glow: '#9a5200', rubies: true },
  star: { bar: 0.05, ball: 0.108, colour: '#ffc65c', glow: '#b56408' },
};

/** Golden bars along the edges and a ball on each corner, with a ruby in it if asked. */
function frame({ bar, ball, colour, glow, rubies }: Frame): THREE.Mesh {
  const q = DIE_SIZE * 0.47;
  const parts: THREE.BufferGeometry[] = [];
  const stones: THREE.BufferGeometry[] = [];
  for (const a of [-q, q])
    for (const b of [-q, q]) {
      for (const axis of [0, 1, 2]) {
        const rod = new THREE.CylinderGeometry(DIE_SIZE * bar, DIE_SIZE * bar, q * 2, 10);
        if (axis === 0) rod.rotateZ(Math.PI / 2).translate(0, a, b);
        else if (axis === 1) rod.translate(a, 0, b);
        else rod.rotateX(Math.PI / 2).translate(a, b, 0);
        parts.push(rod);
      }
      for (const c of [-q, q]) {
        parts.push(new THREE.SphereGeometry(DIE_SIZE * ball, 14, 10).translate(a, b, c));
        // Set into the ball, looking outward.
        const out = 1 + (DIE_SIZE * 0.028) / q;
        if (rubies) stones.push(new THREE.IcosahedronGeometry(DIE_SIZE * 0.072).translate(a * out, b * out, c * out));
      }
    }
  const gold = new THREE.MeshStandardMaterial({ color: colour, metalness: 0.85, roughness: 0.22, emissive: glow, emissiveIntensity: 0.45 });
  const bars = new THREE.Mesh(mergeGeometries(parts), gold);
  if (rubies) bars.add(new THREE.Mesh(mergeGeometries(stones), new THREE.MeshPhysicalMaterial({ color: '#d5103f', emissive: '#a00028', emissiveIntensity: 0.6, roughness: 0.05, clearcoat: 1, flatShading: true })));
  return bars;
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
  sakura,
  genesis,
  star,
};

/** One die of a kind, centred on its own middle. The first of a kind paints its six faces; `like` shares them. */
export function makeDie(id: DieId, like?: THREE.Object3D): THREE.Object3D {
  if (like) return like.clone();
  const framed = FRAMES[id];
  const die = new THREE.Mesh(new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_SIZE * (framed ? (id === 'sakura' ? 0.1 : 0.06) : 0.16)), FACE_VALUES.map(FACE[id]));
  if (framed) die.add(frame(framed));
  die.traverse((o) => (o.castShadow = true));
  return die;
}
