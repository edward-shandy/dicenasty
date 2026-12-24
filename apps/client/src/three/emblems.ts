/** Painted textures of a throw: the sheet of small shapes, and the emblem each kind of die leaves on the water. */
import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { blossom, canvas, crownPath, crownTips, hash, loosePetal, texture } from './brush';
import { SHAPES } from './throwlooks';
import type { Shape } from './throwlooks';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

const CELL = 128;
/** Cells per row and column of the sheet. */
export const SHEET = [4, 3] as const;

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
  feather: (ctx) => {
    ctx.save();
    ctx.rotate(0.35);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0.02, -0.95);
    ctx.bezierCurveTo(0.42, -0.6, 0.36, 0.2, 0.06, 0.62);
    ctx.lineTo(0, 0.95);
    ctx.lineTo(-0.05, 0.62);
    // Two gaps where the barbs have parted.
    ctx.bezierCurveTo(-0.2, 0.5, -0.27, 0.36, -0.29, 0.24);
    ctx.lineTo(-0.12, 0.2);
    ctx.lineTo(-0.33, 0.06);
    ctx.bezierCurveTo(-0.37, -0.1, -0.34, -0.24, -0.32, -0.3);
    ctx.lineTo(-0.12, -0.26);
    ctx.lineTo(-0.28, -0.44);
    ctx.bezierCurveTo(-0.2, -0.7, -0.1, -0.86, 0.02, -0.95);
    ctx.fill();
    ctx.strokeStyle = '#a89468';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(0.01, -0.7);
    ctx.quadraticCurveTo(0.06, 0.1, 0, 0.95);
    ctx.stroke();
    ctx.restore();
  },
  crown: (ctx) => {
    ctx.lineJoin = 'round';
    for (const [width, colour] of [[0.34, 'rgb(255 255 255 / 0.25)'], [0.17, '#e2e2e2'], [0.07, '#ffffff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      crownPath(ctx);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    crownTips(ctx, 0.13);
    ctx.fill();
  },
  petal: (ctx) => {
    ctx.save();
    ctx.translate(0, 0.98);
    ctx.scale(1.5, 1.9);
    const shade = ctx.createLinearGradient(0, 0, 0, -1);
    shade.addColorStop(0, '#c9c9c9');
    shade.addColorStop(0.6, '#ffffff');
    ctx.fillStyle = shade;
    ctx.beginPath();
    loosePetal(ctx);
    ctx.fill();
    ctx.restore();
  },
  blossom: (ctx) => {
    ctx.save();
    ctx.scale(0.96, 0.96);
    blossom(ctx, '#ffffff', '#c4c4c4', '#fffbe8', [['#b0b0b0', 0.04]]);
    ctx.restore();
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
/** A long four-pointed star in white gold, `tall` × `wide`. */
function spark(ctx: Ctx, tall: number, wide: number): void {
  ctx.save();
  ctx.scale(tall * 1.1, tall * 1.1);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  halo.addColorStop(0, 'rgb(255 226 140 / 0.95)');
  halo.addColorStop(0.35, 'rgb(255 176 60 / 0.4)');
  halo.addColorStop(1, 'rgb(255 150 40 / 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  for (const [scale, colour] of [[1, '#ffcf5c'], [0.66, '#fffdf0']] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r = i % 2 ? tall * 0.13 : i % 4 ? wide : tall;
      ctx.lineTo(Math.sin(a) * r * scale, -Math.cos(a) * r * scale);
    }
    ctx.fill();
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
  /** A great cherry blossom afloat, a second one turned under it. */
  sakura: (ctx) => {
    const pool = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 0.98);
    pool.addColorStop(0, 'rgb(255 226 240 / 0.95)');
    pool.addColorStop(0.6, 'rgb(255 120 184 / 0.5)');
    pool.addColorStop(1, 'rgb(255 90 170 / 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.save();
    ctx.rotate(TAU / 10);
    ctx.scale(0.97, 0.97);
    ctx.globalAlpha = 0.85;
    blossom(ctx, '#e0559a', '#8c1f63', '#ffe2a0', [['#ffc1dc', 0.022]]);
    ctx.restore();
    ctx.scale(0.8, 0.8);
    blossom(ctx, '#ff93c4', '#a32a72', '#ffd27a', [['#c98a2a', 0.034], ['#ffe2a0', 0.016]]);
  },
  /** The seal of the dynasty: gold rings on violet light, a star at each quarter, the crown in the middle. */
  star: (ctx) => {
    const night = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.98);
    night.addColorStop(0, 'rgb(150 66 255 / 0.62)');
    night.addColorStop(0.5, 'rgb(74 22 176 / 0.62)');
    night.addColorStop(0.8, 'rgb(36 10 110 / 0.6)');
    night.addColorStop(1, 'rgb(90 30 200 / 0)');
    ctx.fillStyle = night;
    ctx.fillRect(-1, -1, 2, 2);
    const gold = (w: number): [number, string][] => [[w * 4.5, 'rgb(255 160 40 / 0.22)'], [w * 2.2, 'rgb(255 176 50 / 0.55)'], [w, '#ffd76a'], [w * 0.4, '#fffbe0']];
    for (const [r, w] of [[0.8, 0.02], [0.72, 0.009], [0.5, 0.007], [0.44, 0.011]]) stack(ctx, ring(ctx, r), gold(w));
    // Fine lines from ring to ring, and dots where they meet the outer one.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const at = (r: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
      if (i % 6) stack(ctx, () => { ctx.moveTo(...at(i % 2 ? 0.66 : 0.52)); ctx.lineTo(...at(0.71)); }, [[0.006, 'rgb(255 214 120 / 0.8)']]);
      if (i % 2) {
        ctx.fillStyle = '#d9b3ff';
        ctx.beginPath();
        ctx.arc(...at(0.76), 0.012, 0, TAU);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(0, 0.01);
    ctx.scale(0.36, 0.36);
    ctx.lineJoin = 'round';
    stack(ctx, () => crownPath(ctx), [[0.42, 'rgb(255 160 40 / 0.22)'], [0.22, 'rgb(255 170 46 / 0.75)'], [0.12, '#ffdc7a'], [0.045, '#fffbe6']]);
    ctx.fillStyle = '#fff0b8';
    ctx.beginPath();
    crownTips(ctx, 0.12);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i / 4) * TAU);
      ctx.translate(0, -0.8);
      spark(ctx, 0.19, 0.17);
      ctx.restore();
    }
  },
  /** A golden sun: rays, a ring of script and a ruby heart. */
  genesis: (ctx) => {
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.98);
    light.addColorStop(0, 'rgb(255 250 226 / 0.95)');
    light.addColorStop(0.5, 'rgb(255 214 110 / 0.8)');
    light.addColorStop(1, 'rgb(190 70 20 / 0.72)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, 0.95, 0, TAU);
    ctx.fill();
    const gold: [number, string][] = [[0.055, 'rgb(120 50 0 / 0.55)'], [0.03, '#ffc233'], [0.01, '#fffbe0']];
    // Petals of light, in every colour.
    for (let i = 0; i < 24; i++) {
      ctx.save();
      ctx.rotate((i / 24) * TAU);
      ctx.fillStyle = `hsl(${(i / 24) * 360} 95% 74% / 0.6)`;
      ctx.beginPath();
      ctx.moveTo(0, -0.3);
      ctx.quadraticCurveTo(0.12, -0.5, 0, i % 2 ? -0.62 : -0.72);
      ctx.quadraticCurveTo(-0.12, -0.5, 0, -0.3);
      ctx.fill();
      ctx.restore();
    }
    for (const r of [0.94, 0.76, 0.3]) stack(ctx, ring(ctx, r), gold);
    // {12/5}: one line that visits all twelve points.
    stack(ctx, () => { for (let i = 0; i <= 12; i++) ctx.lineTo(Math.sin((i * 5 * TAU) / 12) * 0.76, -Math.cos((i * 5 * TAU) / 12) * 0.76); }, [[0.034, 'rgb(120 50 0 / 0.5)'], [0.018, '#ffd35c'], [0.006, '#fffbe0']]);
    // A made-up script between the two rings.
    for (let i = 0; i < 36; i++) {
      ctx.save();
      ctx.rotate((i / 36) * TAU);
      ctx.translate(0, -0.85);
      stack(ctx, () => {
        ctx.moveTo(-0.03, 0.045);
        for (let k = 0; k < 4; k++) ctx.lineTo((hash(i, k, 61) - 0.5) * 0.09, (hash(i, k, 62) - 0.5) * 0.1);
      }, [[0.02, '#7a2c00'], [0.01, '#fff3c0']]);
      ctx.restore();
    }
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.translate(Math.sin((i / 12) * TAU) * 0.76, Math.cos((i / 12) * TAU) * 0.76);
      ctx.scale(0.11, 0.11);
      DRAW.star(ctx);
      ctx.restore();
    }
  },
};

/** The outer ring of the seal, which turns around it. */
export function sealRing(): THREE.CanvasTexture {
  const { c, ctx } = canvas(1024);
  ctx.translate(512, 512);
  ctx.scale(512, 512);
  stack(ctx, ring(ctx, 0.93), [[0.03, 'rgb(150 70 255 / 0.4)'], [0.01, '#b983ff']]);
  for (let i = 0; i < 48; i++) {
    ctx.save();
    ctx.rotate((i / 48) * TAU);
    ctx.translate(0, -0.93);
    if (i % 12 === 0) spark(ctx, 0.065, 0.065);
    else stack(ctx, () => { ctx.moveTo(0, i % 4 ? -0.012 : -0.03); ctx.lineTo(0, i % 4 ? 0.012 : 0.03); }, [[0.008, '#ffe3a0']]);
    ctx.restore();
  }
  // Two bright arcs sweep round it.
  for (const from of [0, Math.PI]) for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgb(255 ${190 + i} ${90 + i * 3} / ${(i / 40) ** 2 * 0.95})`;
    ctx.lineWidth = 0.006 + (i / 40) * 0.022;
    ctx.beginPath();
    ctx.arc(0, 0, 0.87, from + i * 0.045, from + (i + 1.3) * 0.045);
    ctx.stroke();
  }
  return texture(c);
}

/** The blow of light where the Dynasty Star drops: shards and beams fanning up from the middle of the lower edge. */
export function impactTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(1024);
  ctx.translate(512, 940);
  ctx.globalCompositeOperation = 'lighter';
  const shard = (a: number, near: number, far: number, half: number, colour: string, tip: string) => {
    ctx.save();
    ctx.rotate(a);
    const fill = ctx.createLinearGradient(0, -near, 0, -far);
    fill.addColorStop(0, colour);
    fill.addColorStop(1, tip);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, -near);
    ctx.lineTo(half, -near - (far - near) * 0.3);
    ctx.lineTo(0, -far);
    ctx.lineTo(-half, -near - (far - near) * 0.3);
    ctx.fill();
    ctx.restore();
  };
  for (let i = 0; i < 42; i++) {
    const a = ((i + 0.5) / 42 - 0.5) * 2.9;
    const gold = hash(i, 1, 71) > 0.45;
    // Longest toward the sides of straight up, short along the table.
    const far = (260 + hash(i, 2, 71) * 420) * (0.45 + 0.55 * Math.cos(a * 0.9));
    shard(a, 6, far, 7 + hash(i, 3, 71) * 15, gold ? 'rgb(255 214 120 / 0.95)' : 'rgb(170 80 255 / 0.95)', gold ? 'rgb(255 150 30 / 0)' : 'rgb(110 30 240 / 0)');
  }
  // Loose splinters flung ahead of the light.
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16 - 0.5) * 2.5 + (hash(i, 4, 72) - 0.5) * 0.1;
    const near = (430 + hash(i, 5, 72) * 260) * (0.55 + 0.45 * Math.cos(a));
    shard(a, near, near + 60 + hash(i, 6, 72) * 90, 8 + hash(i, 7, 72) * 6, i % 3 ? '#ffd56e' : '#c58cff', i % 3 ? '#fff6d8' : '#efdcff');
  }
  const heart = ctx.createRadialGradient(0, 0, 0, 0, 0, 330);
  heart.addColorStop(0, 'rgb(255 250 226 / 1)');
  heart.addColorStop(0.2, 'rgb(255 206 100 / 0.7)');
  heart.addColorStop(0.55, 'rgb(170 70 255 / 0.3)');
  heart.addColorStop(1, 'rgb(120 30 240 / 0)');
  ctx.fillStyle = heart;
  ctx.fillRect(-512, -940, 1024, 1024);
  return texture(c);
}

/** The crown of light that stands over the result. */
export function crownTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  ctx.translate(256, 270);
  const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 250);
  halo.addColorStop(0, 'rgb(255 190 70 / 0.5)');
  halo.addColorStop(0.5, 'rgb(150 70 255 / 0.28)');
  halo.addColorStop(1, 'rgb(120 40 255 / 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-256, -270, 512, 512);
  ctx.scale(190, 190);
  const fill = ctx.createLinearGradient(0, -0.6, 0, 0.6);
  fill.addColorStop(0, 'rgb(255 244 200 / 0.55)');
  fill.addColorStop(1, 'rgb(255 176 40 / 0.95)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  crownPath(ctx);
  ctx.fill();
  ctx.lineJoin = ctx.lineCap = 'round';
  const gold: [number, string][] = [[0.26, 'rgb(255 160 40 / 0.35)'], [0.15, '#e8920f'], [0.1, '#ffd76a'], [0.035, '#fffdf0']];
  stack(ctx, () => crownPath(ctx), gold);
  stack(ctx, () => { ctx.moveTo(-0.52, 0.28); ctx.quadraticCurveTo(0, 0.45, 0.52, 0.28); }, gold.slice(1));
  ctx.strokeStyle = '#e8920f';
  ctx.fillStyle = '#ffe9a6';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  crownTips(ctx, 0.13);
  ctx.stroke();
  ctx.fill();
  return texture(c);
}

/** Half a pair of wings, the shoulder at the lower left corner; the other half is this one mirrored. */
export function wingTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  const [x, y] = [34, 400];
  const plume = (turn: number, long: number, wide: number, tip: string, from = 0) => {
    ctx.save();
    ctx.translate(x + Math.cos(turn) * from, y - Math.sin(turn) * from);
    ctx.rotate(-turn);
    const fill = ctx.createLinearGradient(0, 0, long, 0);
    fill.addColorStop(0, '#fffdf2');
    fill.addColorStop(0.4, '#ffeebb');
    fill.addColorStop(0.72, tip);
    fill.addColorStop(1, '#ff9d0a');
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgb(176 92 6 / 0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(long * 0.3, -wide * 1.1, long * 0.8, -wide * 1.05, long, wide * 0.35);
    ctx.bezierCurveTo(long * 0.78, wide * 0.75, long * 0.3, wide * 0.7, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(long * 0.05, 0);
    ctx.quadraticCurveTo(long * 0.6, -wide * 0.35, long * 0.94, wide * 0.25);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  };
  ctx.shadowColor = 'rgb(255 196 70 / 0.9)';
  ctx.shadowBlur = 16;
  const tips = ['#ffb3d6', '#a8e4ff', '#ffd970', '#c4f7b0'];
  // Long flight feathers first, two shorter rows laid over their roots.
  for (let i = 0; i < 12; i++) plume(-0.22 + i * 0.118, 300 + Math.sin((i / 11) * 2.2) * 150, 25, tips[i % 4]);
  ctx.shadowBlur = 5;
  for (let i = 0; i < 11; i++) plume(-0.18 + i * 0.122, 205 + Math.sin((i / 10) * 2.2) * 75, 21, '#fff0c2');
  for (let i = 0; i < 9; i++) plume(-0.12 + i * 0.14, 120 + Math.sin((i / 8) * 2.2) * 40, 19, '#ffffff');
  return texture(c);
}

export function emblemTexture(kind: Exclude<DieId, 'ivory'>): THREE.CanvasTexture {
  // The seal lies large on the table.
  const half = kind === 'star' ? 512 : 256;
  const { c, ctx } = canvas(half * 2);
  ctx.translate(half, half);
  ctx.scale(half, half);
  EMBLEM[kind](ctx);
  return texture(c);
}

/** Light bursting from the middle: uneven rays that thin out toward the edge; golden for Genesis. */
export function raysTexture(holy = false): THREE.CanvasTexture {
  const [warm, cool, rim, core1, core2] = holy ? ['255 190 60', '255 236 180', '255 150 30', '255 240 190', '255 180 50'] : ['255 200 90', '196 120 255', '120 60 255', '255 214 250', '160 90 255'];
  const { c, ctx } = canvas(512);
  ctx.translate(256, 256);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const half = 0.05 + hash(i, 3, 5) * 0.06;
    const far = 190 + hash(i, 4, 6) * 66;
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, far);
    light.addColorStop(0, 'rgb(255 255 255 / 0.9)');
    light.addColorStop(0.3, `rgb(${i % 2 ? warm : cool} / 0.55)`);
    light.addColorStop(1, `rgb(${rim} / 0)`);
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, far, a - half, a + half);
    ctx.fill();
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 120);
  core.addColorStop(0, 'rgb(255 255 255 / 1)');
  core.addColorStop(0.35, `rgb(${core1} / 0.6)`);
  core.addColorStop(1, `rgb(${core2} / 0)`);
  ctx.fillStyle = core;
  ctx.fillRect(-256, -256, 512, 512);
  return texture(c);
}
