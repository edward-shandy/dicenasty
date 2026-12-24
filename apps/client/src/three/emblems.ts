/** Painted textures of a throw: the sheet of small shapes, and the emblem each kind of die leaves on the water. */
import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { canvas, hash, texture } from './dice';
import { SHAPES } from './throwlooks';
import type { Shape } from './throwlooks';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

const CELL = 128;
/** Cells per row and column of the sheet. */
export const SHEET = [4, 2] as const;

/** Each shape is drawn white around the middle of a 2 × 2 square; shades of grey stay as shading. */
const DRAW: Record<Shape, (ctx: Ctx) => void> = {
  glow: (ctx) => glow(ctx, [[0, 1], [0.25, 0.75], [1, 0]]),
  smoke: (ctx) => {
    for (let i = 0; i < 9; i++) {
      ctx.save();
      const a = (i / 9) * TAU;
      ctx.translate(Math.cos(a) * 0.36, Math.sin(a) * 0.36);
      ctx.scale(0.56, 0.56);
      glow(ctx, [[0, 0.42], [0.6, 0.2], [1, 0]]);
      ctx.restore();
    }
  },
  drop: (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 0.6, 0, TAU);
    ctx.fill();
  },
  leaf: (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -0.92);
    ctx.bezierCurveTo(0.62, -0.4, 0.5, 0.42, 0, 0.92);
    ctx.bezierCurveTo(-0.5, 0.42, -0.62, -0.4, 0, -0.92);
    ctx.fill();
    ctx.strokeStyle = '#8a8a8a';
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(0, -0.7);
    ctx.lineTo(0, 0.8);
    ctx.stroke();
  },
  flake: (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.13;
    ctx.lineCap = 'round';
    snow(ctx, 0.88, 1);
  },
  flame: (ctx) => {
    for (const [scale, shade] of [[1, '#c4c4c4'], [0.62, '#ffffff']] as const) {
      ctx.save();
      ctx.translate(0, 0.9 * (1 - scale));
      ctx.scale(scale, scale);
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(0.08, -0.95);
      ctx.bezierCurveTo(0.2, -0.35, 0.72, -0.1, 0.56, 0.42);
      ctx.bezierCurveTo(0.44, 0.86, -0.44, 0.9, -0.56, 0.4);
      ctx.bezierCurveTo(-0.66, 0, -0.3, -0.1, -0.24, -0.42);
      ctx.bezierCurveTo(-0.08, -0.32, 0.02, -0.6, 0.08, -0.95);
      ctx.fill();
      ctx.restore();
    }
  },
  star: (ctx) => {
    ctx.save();
    ctx.scale(0.55, 0.55);
    glow(ctx, [[0, 0.8], [1, 0]]);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const [a, r] = [(i / 8) * TAU, i % 2 ? 0.15 : 0.96];
      ctx.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    ctx.fill();
  },
  coin: (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.38;
    ctx.beginPath();
    ctx.arc(0, 0, 0.62, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#a8a8a8';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, 0.62, 0, TAU);
    ctx.stroke();
  },
};

function glow(ctx: Ctx, stops: [number, number][]): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, a] of stops) g.addColorStop(at, `rgb(255 255 255 / ${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
}

/** Six arms with side twigs. */
function snow(ctx: Ctx, r: number, twigs: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const at = (along: number, side: number): [number, number] => [Math.cos(a) * along - Math.sin(a) * side, Math.sin(a) * along + Math.cos(a) * side];
    ctx.moveTo(0, 0);
    ctx.lineTo(...at(r, 0));
    for (let k = 0; k < twigs; k++) {
      const foot = r * (0.42 + (k * 0.42) / twigs);
      const long = r * 0.3 * (1 - (k * 0.5) / twigs);
      for (const s of [-1, 1]) {
        ctx.moveTo(...at(foot, 0));
        ctx.lineTo(...at(foot + long * 0.75, s * long * 0.75));
      }
    }
  }
  ctx.stroke();
}

export function sheetTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(CELL * SHEET[0]);
  c.height = CELL * SHEET[1];
  SHAPES.forEach((shape, i) => {
    ctx.save();
    ctx.translate((i % SHEET[0]) * CELL + CELL / 2, Math.floor(i / SHEET[0]) * CELL + CELL / 2);
    // A margin, so that neighbours never bleed into each other in the smaller mipmaps.
    ctx.scale(CELL * 0.44, CELL * 0.44);
    DRAW[shape](ctx);
    ctx.restore();
  });
  const t = texture(c);
  t.flipY = false;
  return t;
}

/** Strokes the same path several times, wide and dark first. */
function stack(ctx: Ctx, path: () => void, strokes: [number, string][]): void {
  for (const [width, colour] of strokes) {
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    path();
    ctx.stroke();
  }
}
const ring = (ctx: Ctx, r: number) => () => ctx.arc(0, 0, r, 0, TAU);

const EMBLEM: Record<Exclude<DieId, 'ivory'>, (ctx: Ctx) => void> = {
  /** A carved jade disc with a hole, banded in gold, a key pattern running round it. */
  jade: (ctx) => {
    const stone = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 0.95);
    stone.addColorStop(0, '#0f8a56');
    stone.addColorStop(0.5, '#3ccf8b');
    stone.addColorStop(1, '#0c7a4b');
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.arc(0, 0, 0.9, 0, TAU);
    ctx.arc(0, 0, 0.44, 0, TAU, true);
    ctx.fill();
    for (const r of [0.9, 0.44]) stack(ctx, ring(ctx, r), [[0.075, '#7a4d08'], [0.045, '#ffd35c']]);
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i / 12) * TAU);
      ctx.translate(0, -0.67);
      stack(ctx, () => [[-0.13, 0.09], [-0.13, -0.1], [0.12, -0.1], [0.12, 0.09], [-0.04, 0.09], [-0.04, -0.01], [0.04, -0.01]].forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))), [[0.035, '#d8ffe9']]);
      ctx.restore();
    }
  },
  /** The lagoon frozen in the shape of a snow crystal. */
  ice: (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const r = 0.7 + 0.16 * Math.abs(Math.cos(a * 3)) ** 3 + hash(i, 2, 8) * 0.09;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    const sheet = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 0.95);
    sheet.addColorStop(0, 'rgb(255 255 255 / 0.92)');
    sheet.addColorStop(0.7, 'rgb(176 228 255 / 0.8)');
    sheet.addColorStop(1, 'rgb(120 200 250 / 0.55)');
    ctx.fillStyle = sheet;
    ctx.fill();
    ctx.lineWidth = 0.022;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.lineCap = 'round';
    for (const [width, colour] of [[0.075, '#2f8fdc'], [0.036, '#ffffff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      snow(ctx, 0.92, 3);
    }
    ctx.rotate(TAU / 12);
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = '#5fb4ec';
    snow(ctx, 0.6, 1);
  },
  /** Black crust split by fire. */
  lava: (ctx) => {
    const crust = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.98);
    crust.addColorStop(0, 'rgb(40 12 8 / 1)');
    crust.addColorStop(0.6, 'rgb(48 14 10 / 0.92)');
    crust.addColorStop(1, 'rgb(90 20 6 / 0)');
    ctx.fillStyle = crust;
    ctx.beginPath();
    for (let i = 0; i < 40; i++) {
      const [a, r] = [(i / 40) * TAU, 0.74 + hash(i, 5, 3) * 0.24];
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fill();
    const cracks: [number, number][][] = [];
    const split = (x: number, y: number, a: number, steps: number, seed: number) => {
      const line: [number, number][] = [[x, y]];
      for (let i = 0; i < steps; i++) {
        a += (hash(i, seed, 21) - 0.5) * 1.1;
        line.push([(x += Math.cos(a) * 0.125), (y += Math.sin(a) * 0.125)]);
        if (steps > 4 && i === 2) split(x, y, a + (hash(seed, 1, 9) > 0.5 ? 0.9 : -0.9), 3, seed + 40);
      }
      cracks.push(line);
    };
    for (let i = 0; i < 9; i++) split(0, 0, (i / 9) * TAU + hash(i, 1, 4) * 0.4, 7, i);
    ctx.lineJoin = ctx.lineCap = 'round';
    const path = () => cracks.forEach((line) => line.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))));
    stack(ctx, path, [[0.15, 'rgb(255 60 0 / 0.35)'], [0.085, '#ff4a08'], [0.045, '#ffa51f'], [0.018, '#fff0b0']]);
  },
  /** A chart of the heavens: rings, an eight-pointed star and the crown's constellation. */
  star: (ctx) => {
    const night = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.96);
    night.addColorStop(0, 'rgb(150 70 255 / 0.85)');
    night.addColorStop(0.55, 'rgb(60 22 160 / 0.82)');
    night.addColorStop(1, 'rgb(20 10 90 / 0.7)');
    ctx.fillStyle = night;
    ctx.beginPath();
    ctx.arc(0, 0, 0.95, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 70; i++) {
      const [a, r] = [hash(i, 1, 31) * TAU, Math.sqrt(hash(i, 2, 31)) * 0.92];
      ctx.fillStyle = ['#ffffff', '#9fe4ff', '#ffc2ea'][i % 3];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 0.005 + hash(i, 3, 31) ** 3 * 0.02, 0, TAU);
      ctx.fill();
    }
    const gold: [number, string][] = [[0.05, 'rgb(255 170 40 / 0.45)'], [0.022, '#ffd35c'], [0.008, '#fffbe0']];
    for (const r of [0.94, 0.8, 0.42]) stack(ctx, ring(ctx, r), gold);
    // {8/3}: one line that visits all eight points.
    stack(ctx, () => { for (let i = 0; i <= 8; i++) ctx.lineTo(Math.sin((i * 3 * TAU) / 8) * 0.8, -Math.cos((i * 3 * TAU) / 8) * 0.8); }, gold);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const inner = i % 6 ? 0.87 : 0.83;
      stack(ctx, () => { ctx.moveTo(Math.sin(a) * inner, Math.cos(a) * inner); ctx.lineTo(Math.sin(a) * 0.92, Math.cos(a) * 0.92); }, [[0.012, '#ffe9a8']]);
    }
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(Math.sin((i / 8) * TAU) * 0.8, Math.cos((i / 8) * TAU) * 0.8);
      ctx.scale(0.13, 0.13);
      DRAW.star(ctx);
      ctx.restore();
    }
  },
};

export function emblemTexture(kind: Exclude<DieId, 'ivory'>): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  ctx.translate(256, 256);
  ctx.scale(256, 256);
  EMBLEM[kind](ctx);
  return texture(c);
}

/** Light bursting from the middle: uneven rays that thin out toward the edge. */
export function raysTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  ctx.translate(256, 256);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const half = 0.05 + hash(i, 3, 5) * 0.06;
    const far = 190 + hash(i, 4, 6) * 66;
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, far);
    light.addColorStop(0, 'rgb(255 255 255 / 0.9)');
    light.addColorStop(0.3, i % 2 ? 'rgb(255 200 90 / 0.55)' : 'rgb(196 120 255 / 0.55)');
    light.addColorStop(1, 'rgb(120 60 255 / 0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, far, a - half, a + half);
    ctx.fill();
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 120);
  core.addColorStop(0, 'rgb(255 255 255 / 1)');
  core.addColorStop(0.35, 'rgb(255 214 250 / 0.6)');
  core.addColorStop(1, 'rgb(160 90 255 / 0)');
  ctx.fillStyle = core;
  ctx.fillRect(-256, -256, 512, 512);
  return texture(c);
}
