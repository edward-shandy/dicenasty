/** Small drawing tools shared by the dice, the emblems on the water and the shapes their throws are made of. */
import * as THREE from 'three';

export function canvas(size = 256): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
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

/** Soft patches, 0..1. */
export const clouds = (x: number, y: number, seed: number, octaves = 4): number => {
  let sum = 0;
  let part = 0.5;
  for (let o = 0; o < octaves; o++, part /= 2) sum += noise(x * 2 ** o, y * 2 ** o, seed + o) * part;
  return sum / (1 - 2 ** -octaves);
};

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
