/**
 * What a die is made of. Each face is worked in relief on a small plate: carved pips, set stones, inlaid gold. The
 * clear parts of a plate are windows; what lies behind them is worked out for every pixel along the way the light
 * takes through the die, so it has depth, shifts as the die turns, and lives while the die lies still.
 */
import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { blossom, clouds, crownPath, crownTips, hash } from './brush';
import { PIPS } from './textures';

/** Seconds, for everything that moves inside the dice. */
const clock = { value: 0 };
/** Moves the light in all dice to this moment. */
export function idleDice(now: number): void {
  clock.value = (now / 1000) % 3_600;
}

type RGB = readonly [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

interface Stuff {
  colour: string | ((x: number, y: number, k: number) => RGB);
  /** 1 is a window into the die, 0 is solid. */
  clear?: number;
  metal?: number;
  rough?: number;
}
interface Inlay extends Stuff {
  /** How far it stands out of the face, or below zero how deep it is cut in; in face widths. */
  height: number;
  /** Width of its sloping edge, in face widths. */
  bevel: number;
  /** A round slope, as on a bead, in place of a straight one. */
  round?: boolean;
}

/** One face in the making: colour, clearness, metal, roughness and height for every point. x and y run 0..1, y down. */
class Plate {
  private readonly colour: Float32Array;
  private readonly clear: Float32Array;
  private readonly metal: Float32Array;
  private readonly rough: Float32Array;
  private readonly height: Float32Array;

  constructor(readonly size: number) {
    const n = size * size;
    this.colour = new Float32Array(n * 3);
    [this.clear, this.metal, this.rough, this.height] = Array.from({ length: 4 }, () => new Float32Array(n)) as [Float32Array, Float32Array, Float32Array, Float32Array];
  }

  private lay(i: number, a: number, { colour, clear = 0, metal = 0, rough = 0.3 }: Stuff, k: number): void {
    const c = typeof colour === 'string' ? rgb(colour) : colour(((i % this.size) + 0.5) / this.size, (Math.floor(i / this.size) + 0.5) / this.size, k);
    for (let n = 0; n < 3; n++) this.colour[i * 3 + n] += (c[n] - this.colour[i * 3 + n]) * a;
    this.clear[i] += (clear - this.clear[i]) * a;
    this.metal[i] += (metal - this.metal[i]) * a;
    this.rough[i] += (rough - this.rough[i]) * a;
  }

  /** The bare face; `height` may give it a grain. */
  ground(stuff: Stuff, height?: (x: number, y: number) => number): this {
    for (let i = 0; i < this.clear.length; i++) {
      this.lay(i, 1, stuff, 1);
      if (height) this.height[i] = height(((i % this.size) + 0.5) / this.size, (Math.floor(i / this.size) + 0.5) / this.size);
    }
    return this;
  }

  /** Each point by itself, with what it is made of. */
  each(at: (x: number, y: number) => Stuff & { height: number }): this {
    for (let i = 0; i < this.clear.length; i++) {
      const s = at(((i % this.size) + 0.5) / this.size, (Math.floor(i / this.size) + 0.5) / this.size);
      this.lay(i, 1, s, 1);
      this.height[i] = s.height;
    }
    return this;
  }

  /** Sets whatever `draw` paints, in units of the face, into it. */
  inlay(draw: (ctx: CanvasRenderingContext2D) => void, stuff: Inlay): this {
    const { size } = this;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.scale(size, size);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineJoin = ctx.lineCap = 'round';
    draw(ctx);
    const { data } = ctx.getImageData(0, 0, size, size);
    const inner = depthOf(data, size);
    for (let i = 0; i < inner.length; i++) {
      const a = data[i * 4 + 3] / 255;
      if (!a) continue;
      const k = clamp01(inner[i] / size / stuff.bevel);
      this.lay(i, a, stuff, k);
      this.height[i] += stuff.height * (stuff.round ? Math.sqrt(1 - (1 - k) ** 2) : k);
    }
    return this;
  }

  /** A cut stone: a flat table with `sides` slopes around it. */
  stone(x: number, y: number, r: number, height: number, sides: number, stuff: Stuff): this {
    const { size } = this;
    for (let j = Math.floor((y - r) * size); j <= (y + r) * size; j++)
      for (let i = Math.floor((x - r) * size); i <= (x + r) * size; i++) {
        const [dx, dy] = [((i + 0.5) / size - x) / r, ((j + 0.5) / size - y) / r];
        const far = Math.hypot(dx, dy);
        const n = j * size + i;
        if (far > 1 || i < 0 || j < 0 || i >= size || j >= size) continue;
        const slice = (Math.PI * 2) / sides;
        const a = Math.atan2(dy, dx);
        // Two rows of facets, half a facet apart.
        const outer = far * Math.cos(((((a % slice) + slice) % slice) - slice / 2));
        const inner = far * Math.cos((((((a + slice / 2) % slice) + slice) % slice) - slice / 2));
        const k = Math.min(1, (1 - outer) / 0.42, 0.42 + (0.86 - inner) / 0.62);
        this.lay(n, clamp01((1 - far) * r * size), stuff, clamp01(k));
        this.height[n] += height * clamp01(k);
      }
    return this;
  }

  /** The two pictures the shader reads: colour and clearness, then slope, metal and roughness. */
  finish(): [THREE.DataTexture, THREE.DataTexture] {
    const { size } = this;
    const [one, two] = [new Uint8Array(size * size * 4), new Uint8Array(size * size * 4)];
    const high = (x: number, y: number) => this.height[Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        // Pictures handed over as numbers start at the bottom row.
        const at = ((size - 1 - y) * size + x) * 4;
        for (let n = 0; n < 3; n++) one[at + n] = Math.min(255, Math.max(0, this.colour[i * 3 + n]));
        one[at + 3] = clamp01(this.clear[i]) * 255;
        const [sx, sy] = [((high(x + 1, y) - high(x - 1, y)) * size) / 2, ((high(x, y + 1) - high(x, y - 1)) * size) / 2];
        const steep = Math.max(1, Math.hypot(sx, sy) / 0.95);
        const long = Math.hypot(sx, sy, steep);
        two[at] = 127.5 - (sx / long) * 127.5;
        two[at + 1] = 127.5 + (sy / long) * 127.5;
        two[at + 2] = clamp01(this.metal[i]) * 255;
        two[at + 3] = clamp01(this.rough[i]) * 255;
      }
    return [one, two].map((data, n) => {
      const t = new THREE.DataTexture(data, size, size);
      if (!n) t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    }) as [THREE.DataTexture, THREE.DataTexture];
  }
}

/** How far inside the drawing each point lies, in pixels. */
function depthOf(data: Uint8ClampedArray, size: number): Float32Array {
  const d = new Float32Array(size * size);
  for (let i = 0; i < d.length; i++) d[i] = data[i * 4 + 3] > 127 ? 1e6 : 0;
  const reach = (i: number, x: number, y: number, dx: number, dy: number, far: number) => {
    if (x + dx < 0 || y + dy < 0 || x + dx >= size || y + dy >= size) return;
    d[i] = Math.min(d[i], d[i + dy * size + dx] + far);
  };
  const steps = [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2]];
  for (const way of [1, -1])
    for (let n = 0; n < d.length; n++) {
      const i = way > 0 ? n : d.length - 1 - n;
      if (d[i]) for (const [dx, dy, far] of steps) reach(i, i % size, Math.floor(i / size), dx * way, dy * way, far);
    }
  return d;
}

// ---------------------------------------------------------------- the seven

/** Gold, dark in its edges and pale on top. */
const GOLD: Stuff = { colour: (_x, _y, k) => mix([196, 118, 24], [255, 205, 96], k), metal: 1, rough: 0.2 };
const ROSE: Stuff = { colour: (_x, _y, k) => mix([190, 104, 66], [255, 204, 158], k), metal: 1, rough: 0.2 };

const spots = (value: number, r = 0.085) => (ctx: CanvasRenderingContext2D) => {
  for (const [x, y] of PIPS[value]) {
    ctx.beginPath();
    ctx.arc(x, y, r * (value === 1 ? 1.45 : 1), 0, 7);
    ctx.fill();
  }
};
const border = (edge: number, corner: number, width: number) => (ctx: CanvasRenderingContext2D) => {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.roundRect(edge, edge, 1 - edge * 2, 1 - edge * 2, corner);
  ctx.stroke();
};
const centred = (draw: (ctx: CanvasRenderingContext2D) => void, scale: number, down = 0) => (ctx: CanvasRenderingContext2D) => {
  ctx.translate(0.5, 0.5 + down);
  ctx.scale(scale, scale);
  draw(ctx);
};

type Worker = (plate: Plate, value: number) => void;
const WORK: Record<DieId, Worker> = {
  /** Polished ivory with drilled pips, enamelled. */
  ivory(plate, value) {
    plate.ground({ colour: (x, y) => mix([255, 254, 249], [246, 238, 222], clouds(x * 2, y * 7, value + 5) * 0.75), rough: 0.3 });
    plate.inlay(spots(value, 0.096), { colour: '#d8c9a8', height: -0.012, bevel: 0.014, rough: 0.3 });
    plate.inlay(spots(value, 0.084), { colour: value === 1 ? (_x, _y, k) => mix([110, 4, 12], [226, 26, 36], k) : (_x, _y, k) => mix([6, 9, 22], [26, 36, 66], k), height: -0.05, bevel: 0.084, round: true, rough: 0.12 });
  },

  /** Green jade: gold leaf in the pips and a cloud scroll in each corner. */
  jade(plate, value) {
    plate.ground({ colour: '#0b7a4c', clear: 1, rough: 0.16 });
    const scroll = (ctx: CanvasRenderingContext2D) => {
      ctx.lineWidth = 0.016;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(0.5, 0.5);
        ctx.rotate((i * Math.PI) / 2);
        ctx.translate(-0.5, -0.5);
        ctx.beginPath();
        ctx.moveTo(0.36, 0.085);
        ctx.lineTo(0.13, 0.085);
        ctx.quadraticCurveTo(0.085, 0.085, 0.085, 0.13);
        ctx.lineTo(0.085, 0.36);
        ctx.moveTo(0.3, 0.125);
        ctx.lineTo(0.16, 0.125);
        ctx.quadraticCurveTo(0.125, 0.125, 0.125, 0.16);
        ctx.lineTo(0.125, 0.3);
        ctx.stroke();
        ctx.restore();
      }
    };
    plate.inlay(scroll, { ...GOLD, height: 0.008, bevel: 0.008, round: true });
    plate.inlay(spots(value, 0.1), { ...GOLD, height: 0.014, bevel: 0.016, round: true });
    plate.inlay(spots(value, 0.078), { ...GOLD, colour: (_x, _y, k) => mix([150, 84, 12], [255, 196, 74], k), height: -0.05, bevel: 0.078, round: true, rough: 0.26 });
  },

  /** Lake ice with a sapphire frozen into each pip. */
  ice(plate, value) {
    plate.ground({ colour: '#a9dcff', clear: 1, rough: 0.06 }, (x, y) => clouds(x * 3, y * 3, value + 40) * 0.012);
    plate.inlay(spots(value, 0.1), { colour: '#eaf8ff', clear: 0.25, height: -0.014, bevel: 0.02, rough: 0.2 });
    for (const [x, y] of PIPS[value]) {
      const r = value === 1 ? 0.125 : 0.084;
      plate.stone(x, y, r, 0.045, 8, { colour: (_x, _y, k) => mix([4, 18, 96], [38, 104, 236], k ** 2), rough: 0.04 });
    }
  },

  /** Plates of black rock over running fire; the pips are wells of it. */
  lava(plate, value) {
    const n = 3;
    const seeds: [number, number][] = [];
    for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) seeds.push([(i + 0.12 + hash(i, j, value) * 0.76) / n, (j + 0.12 + hash(i, j, value + 50) * 0.76) / n]);
    const r = value === 1 ? 0.13 : 0.088;
    plate.each((x, y) => {
      let [a, b] = [9, 9];
      const [u, v] = [x + (clouds(x * 9, y * 9, value + 3, 2) - 0.5) * 0.1, y + (clouds(x * 9, y * 9, value + 4, 2) - 0.5) * 0.1];
      for (const [sx, sy] of seeds) {
        const d = Math.hypot(sx - u, sy - v);
        if (d < a) [a, b] = [d, a];
        else if (d < b) b = d;
      }
      const well = Math.min(...PIPS[value].map(([px, py]) => Math.hypot(px - x, py - y))) - r;
      const crack = b - a - 0.028;
      const rim = clamp01(1 - Math.abs(well - 0.02) / 0.02);
      const grain = clouds(x * 14, y * 14, value + 60, 3);
      const open = Math.min(crack, well);
      // Rock rises steeply out of the cracks, then rolls off; each pip has a lip.
      const rise = clamp01(open / 0.06);
      const rock = mix([26, 18, 20], [96, 78, 78], grain * (0.45 + rise * 0.55) + rim * 0.3);
      const hot = mix(rock, [120, 26, 6], clamp01(1 - open / 0.05) * 0.8);
      return { colour: () => hot, clear: clamp01(0.5 - open / 0.012), rough: 0.62 - rise * 0.2, height: 0.05 * Math.sqrt(1 - (1 - rise) ** 2) + grain * 0.022 + rim * 0.02 };
    });
  },

  /** Rose crystal; a pearl in each pip, and for the 1 a blossom in rose gold and enamel. */
  sakura(plate, value) {
    plate.ground({ colour: '#ff9fce', clear: 1, rough: 0.05 });
    plate.inlay(border(0.085, 0.07, 0.014), { ...ROSE, height: 0.007, bevel: 0.007, round: true });
    if (value === 1) {
      const flower = (rim: number) => centred((ctx) => blossom(ctx, '#fff', '#fff', '#0000', [['#fff', rim]]), 0.31, 0.015);
      plate.inlay(flower(0.15), { ...ROSE, height: 0.03, bevel: 0.024, round: true });
      const petals = (ctx: CanvasRenderingContext2D) => {
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.rotate((i / 5) * Math.PI * 2);
          ctx.beginPath();
          ctx.moveTo(0, -0.2);
          ctx.bezierCurveTo(-0.3, -0.34, -0.48, -0.74, -0.14, -0.9);
          ctx.lineTo(0, -0.8);
          ctx.lineTo(0.14, -0.9);
          ctx.bezierCurveTo(0.48, -0.74, 0.3, -0.34, 0, -0.2);
          ctx.fill();
          ctx.restore();
        }
      };
      plate.inlay(centred(petals, 0.31, 0.015), { colour: (x, y) => mix([255, 92, 156], [255, 226, 238], clamp01(Math.hypot(x - 0.5, y - 0.515) / 0.24)), height: -0.018, bevel: 0.03, round: true, rough: 0.1 });
      plate.inlay((ctx) => { ctx.beginPath(); ctx.arc(0.5, 0.515, 0.05, 0, 7); ctx.fill(); }, { ...GOLD, height: 0.05, bevel: 0.05, round: true });
    } else {
      plate.inlay(spots(value, 0.1), { ...ROSE, height: 0.02, bevel: 0.018, round: true });
      plate.inlay(spots(value, 0.079), { colour: (_x, _y, k) => mix([233, 176, 190], [255, 248, 242], k), height: 0.05, bevel: 0.079, round: true, rough: 0.1 });
    }
  },

  /** Living opal, bordered in gold, with rubies; the 1 is a winged sun. */
  genesis(plate, value) {
    plate.ground({ colour: '#fff6e6', clear: 1, rough: 0.08 });
    plate.inlay(border(0.1, 0.09, 0.03), { ...GOLD, height: 0.014, bevel: 0.015, round: true });
    plate.inlay(border(0.146, 0.06, 0.008), { ...GOLD, height: 0.005, bevel: 0.004, round: true });
    const ruby = (x: number, y: number, r: number) => {
      plate.inlay((ctx) => { ctx.beginPath(); ctx.arc(x, y, r * 1.26, 0, 7); ctx.fill(); }, { ...GOLD, height: 0.028, bevel: 0.02, round: true });
      plate.stone(x, y, r, 0.05, 8, { colour: (_x, _y, k) => mix([96, 0, 22], [240, 24, 70], k ** 1.6), rough: 0.04 });
    };
    if (value !== 1) return PIPS[value].forEach(([x, y]) => ruby(x, y, 0.08));
    plate.inlay((ctx) => {
      for (let i = 0; i < 16; i++) {
        const [a, far, half] = [(i / 16) * Math.PI * 2, i % 2 ? 0.2 : 0.265, i % 2 ? 0.07 : 0.095];
        ctx.beginPath();
        ctx.moveTo(0.5 + Math.cos(a - half * 1.6) * 0.13, 0.5 + Math.sin(a - half * 1.6) * 0.13);
        ctx.lineTo(0.5 + Math.cos(a) * far, 0.5 + Math.sin(a) * far);
        ctx.lineTo(0.5 + Math.cos(a + half * 1.6) * 0.13, 0.5 + Math.sin(a + half * 1.6) * 0.13);
        ctx.fill();
      }
    }, { ...GOLD, height: 0.02, bevel: 0.016 });
    plate.inlay((ctx) => {
      ctx.lineWidth = 0.036;
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(0.5 + side * 0.13, 0.55 + i * 0.035);
          ctx.quadraticCurveTo(0.5 + side * (0.29 - i * 0.03), 0.57 + i * 0.045, 0.5 + side * (0.34 - i * 0.045), 0.32 + i * 0.1);
          ctx.stroke();
        }
    }, { ...GOLD, height: 0.026, bevel: 0.018, round: true });
    ruby(0.5, 0.5, 0.125);
  },

  /** A galaxy behind glass in a double gold border; the 1 is the dynasty's crown. */
  star(plate, value) {
    plate.ground({ colour: '#2a0f78', clear: 1, rough: 0.04 });
    plate.inlay(border(0.09, 0.07, 0.026), { ...GOLD, height: 0.014, bevel: 0.013, round: true });
    // Four small points where the border turns.
    plate.inlay((ctx) => {
      for (const x of [0.16, 0.84])
        for (const y of [0.16, 0.84]) {
          ctx.beginPath();
          for (let i = 0; i < 8; i++) ctx.lineTo(x + Math.cos((i * Math.PI) / 4) * (i % 2 ? 0.012 : 0.05), y + Math.sin((i * Math.PI) / 4) * (i % 2 ? 0.012 : 0.05));
          ctx.fill();
        }
    }, { ...GOLD, height: 0.014, bevel: 0.01 });
    if (value === 1) {
      const crown = (grow: number) => centred((ctx) => {
        ctx.lineWidth = grow;
        ctx.beginPath();
        crownPath(ctx);
        ctx.stroke();
        ctx.fill();
        ctx.beginPath();
        crownTips(ctx, 0.15);
        ctx.fill();
      }, 0.33, 0.03);
      plate.inlay(crown(0.13), { ...GOLD, height: 0.045, bevel: 0.03, round: true });
      plate.inlay(centred((ctx) => { ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.55, 0.24); ctx.quadraticCurveTo(0, 0.42, 0.55, 0.24); ctx.stroke(); }, 0.33, 0.03), { ...GOLD, colour: '#8a4d0c', height: -0.02, bevel: 0.008 });
      for (const [x, y, r] of [[0, 0.12, 0.17], [-0.42, 0.06, 0.1], [0.42, 0.06, 0.1]]) plate.stone(0.5 + x * 0.33, 0.53 + y * 0.33, r * 0.33, 0.03, 6, { colour: (_x, _y, k) => mix([58, 0, 130], [196, 110, 255], k ** 1.4), rough: 0.04 });
    } else {
      plate.inlay(spots(value, 0.1), { ...GOLD, height: 0.02, bevel: 0.018, round: true });
      plate.inlay(spots(value, 0.074), { ...GOLD, colour: (_x, _y, k) => mix([214, 138, 30], [255, 232, 160], k), height: 0.055, bevel: 0.074, round: true, rough: 0.12 });
    }
  },
};

// ---------------------------------------------------------------- light

const TOOLS = `
uniform float uTime;
varying vec3 vWorldOut;
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n31(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1)), f.x), f.y), f.z);
}
float mist(vec3 p) { return n31(p) * 0.56 + n31(p * 2.1 + 7.0) * 0.29 + n31(p * 4.3 + 3.0) * 0.15; }
vec3 prism(float h) { return 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67))); }
/** A photographer's room: a bright window overhead, a tall lamp on either side, darkness between them. */
float studio(vec3 r) {
  float sky = smoothstep(0.15, 0.95, r.y);
  float left = smoothstep(0.80, 0.93, dot(r, normalize(vec3(-0.25, 0.35, 0.95))));
  float right = smoothstep(0.86, 0.95, dot(r, normalize(vec3(0.97, 0.25, 0.1))));
  float floor_ = smoothstep(0.1, -0.8, r.y) * 0.34;
  return sky * 0.75 + left * 1.25 + right * 0.9 + floor_ + 0.16;
}
/** A streak of light that runs over the die now and then. */
float streak(float every, float offset) {
  vec2 s = (viewMatrix * vec4(vWorldOut, 0.0)).xy;
  float at = fract(uTime / every + offset) * every * 1.9 - 1.0;
  float d = dot(s, vec2(0.86, -0.5)) - at;
  return exp(-d * d * 110.0) + 0.55 * exp(-(d - 0.2) * (d - 0.2) * 900.0);
}`;

/** Uses three's names for the point on the surface: `normal`, `vViewPosition`. */
const REFLECT = 'vec3 seenIn = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);';

/** `vec3 inside(vec3 p, vec3 d)`: the light that comes from within, looking in at `p` (-0.5..0.5) along `d`. */
const INSIDE_TOOLS = `
uniform float uSeed;
uniform sampler2D relief;
varying vec3 vP;
varying vec3 vEyeIn;
/** How far it is through the die to the other side. */
float wayOut(vec3 p, vec3 d) { vec3 t = (0.5 - sign(d) * p) / (abs(d) + 1e-4); return min(t.x, min(t.y, t.z)); }
/** The point on a sheet lying \`deep\` behind the face, in the face's own two directions. */
vec2 sheet(vec3 p, vec3 d, float deep) {
  vec3 a = abs(p);
  vec3 n = a.x > a.y && a.x > a.z ? vec3(1, 0, 0) : a.y > a.z ? vec3(0, 1, 0) : vec3(0, 0, 1);
  vec3 q = p + d * deep / max(0.25, abs(dot(d, n)));
  return n.x > 0.5 ? q.zy : n.y > 0.5 ? q.xz : q.xy;
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
/** Points of light that come and go. */
float twinkle(vec2 p, float cells, float seed) {
  vec2 i = floor(p * cells), f = fract(p * cells) - 0.5;
  float h = h31(vec3(i, seed)), g = h31(vec3(i, seed + 5.0));
  vec2 o = (vec2(h31(vec3(i, seed + 2.0)), h31(vec3(i, seed + 3.0))) - 0.5) * 0.6;
  float beat = pow(0.5 + 0.5 * sin(uTime * (1.0 + g * 2.4) + h * 40.0), 3.0);
  float d = length(f - o);
  return step(0.6, h) * (smoothstep(0.16 * g + 0.05, 0.0, d) + 0.02 / (d + 0.03) * smoothstep(0.42, 0.1, d)) * (0.25 + beat);
}`;

const INSIDE: Record<Exclude<DieId, 'ivory'>, string> = {
  jade: `
vec3 inside(vec3 p, vec3 d) {
  float far = wayOut(p, d);
  vec3 c = vec3(0.0); float left = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 q = p + d * far * (float(i) * 0.24 + 0.03) + uSeed;
    float f = mist(q * 2.4 + mist(q * 3.0) * 1.4);
    c += mix(vec3(0.0, 0.07, 0.035), vec3(0.03, 0.4, 0.17), smoothstep(0.3, 0.72, f)) * left * 0.62;
    left *= 0.62;
  }
  // Pale veins, and gold dust that drifts along them.
  vec3 q = p + d * 0.1 + uSeed;
  float vein = abs(mist(q * 3.1 + 4.0) - 0.5);
  c += vec3(0.3, 0.75, 0.45) * smoothstep(0.04, 0.0, vein) * 0.2;
  vec2 s = sheet(p, d, 0.12);
  float run = smoothstep(0.58, 0.9, n31(vec3(s * 2.6 + vec2(uTime * 0.16, uTime * -0.1), uTime * 0.12 + uSeed)));
  c += vec3(1.0, 0.72, 0.2) * smoothstep(0.035, 0.0, vein) * run * 1.7;
  // Thin edges let the light through.
  vec3 a = abs(p); float edge = max(min(a.x, a.y), max(min(a.y, a.z), min(a.x, a.z)));
  return c + vec3(0.04, 0.42, 0.18) * smoothstep(0.3, 0.5, edge) * 0.5;
}`,
  ice: `
vec3 inside(vec3 p, vec3 d) {
  float far = wayOut(p, d);
  vec3 c = vec3(0.0); float left = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 q = p + d * far * (float(i) * 0.25 + 0.04) + uSeed * 3.0;
    float f = smoothstep(0.42, 0.74, mist(q * 2.6));
    c += mix(vec3(0.005, 0.11, 0.46), vec3(0.32, 0.7, 1.0), f) * left * 0.4;
    left *= 0.74 - 0.3 * f;
  }
  // Cracks: broken sheets of air that flash as the light goes round.
  vec3 lamp = normalize(vec3(sin(uTime * 0.45), 0.5, cos(uTime * 0.45)));
  for (int i = 0; i < 5; i++) {
    float k = float(i) + uSeed * 7.0;
    vec3 n = normalize(vec3(h31(vec3(k, 1, 2)), h31(vec3(k, 3, 4)), h31(vec3(k, 5, 6))) - 0.5);
    float t = ((h31(vec3(k, 7, 8)) - 0.5) * 0.6 - dot(p, n)) / dot(d, n);
    if (t < 0.0 || t > far) continue;
    vec3 q = p + d * t;
    float rag = mist(q * 4.0 + k * 9.0);
    float sheetOf = smoothstep(0.5, 0.53, rag);
    float rim = smoothstep(0.03, 0.0, abs(rag - 0.515));
    float lit = pow(abs(dot(n, lamp)), 5.0);
    c += vec3(0.66, 0.9, 1.0) * (sheetOf * (0.07 + 0.55 * lit) + rim * (0.35 + lit)) * exp(-t * 1.3);
  }
  c += vec3(0.85, 0.96, 1.0) * (twinkle(sheet(p, d, 0.06), 7.0, uSeed) + twinkle(sheet(p, d, 0.25), 9.0, uSeed + 9.0) * 0.6) * 1.2;
  vec3 a = abs(p); float edge = max(min(a.x, a.y), max(min(a.y, a.z), min(a.x, a.z)));
  return c + vec3(0.55, 0.85, 1.0) * smoothstep(0.36, 0.5, edge) * 0.55;
}`,
  lava: `
vec3 inside(vec3 p, vec3 d) {
  vec3 q = p + d * 0.05;
  vec3 flow = vec3(0.0, uTime * 0.14, uTime * 0.05);
  float f = mist(q * 5.0 + mist(q * 4.0 - flow) * 2.2 + flow);
  float beat = 0.82 + 0.18 * sin(uTime * 1.7 + mist(p * 2.0) * 9.0);
  float heat = smoothstep(0.24, 0.78, f) * beat;
  return mix(vec3(0.5, 0.02, 0.0), mix(vec3(1.0, 0.17, 0.0), vec3(1.0, 0.6, 0.1), smoothstep(0.55, 1.0, heat)), smoothstep(0.05, 0.6, heat));
}`,
  sakura: `
/** Petals falling through one sheet of the crystal. */
vec2 petals(vec2 p, float cells, float seed) {
  p.y += uTime * 0.035; p.x += sin(uTime * 0.3 + p.y * 3.0 + seed) * 0.03;
  vec2 i = floor(p * cells);
  float h = h31(vec3(i, seed));
  if (h < 0.42) return vec2(0.0);
  vec2 f = fract(p * cells) - 0.5 - (vec2(h31(vec3(i, seed + 1.0)), h31(vec3(i, seed + 2.0))) - 0.5) * 0.36;
  f = turn(h * 40.0 + uTime * (h - 0.7) * 1.2) * f;
  f.x /= 0.45 + 0.55 * abs(cos(uTime * 0.6 + h * 30.0));
  float y = f.y / 0.3, w = 0.2 * sqrt(max(0.0, 1.0 - y * y)) * (0.82 - 0.4 * y);
  float notch = smoothstep(0.0, 0.05, abs(f.x) + (0.235 - f.y) * 0.8);
  return vec2(smoothstep(0.02, -0.01, abs(f.x) - w) * step(abs(y), 1.0) * notch, 0.55 + y * 0.45);
}
vec3 inside(vec3 p, vec3 d) {
  float far = wayOut(p, d);
  float cloud = mist((p + d * far * 0.5) * 2.2 + uSeed);
  vec3 c = mix(vec3(0.2, 0.008, 0.13), vec3(0.8, 0.09, 0.36), smoothstep(0.28, 0.72, cloud));
  c = mix(c, vec3(1.0, 0.42, 0.68), smoothstep(0.55, 0.85, mist((p + d * 0.12) * 3.0 + 5.0 + uSeed)) * 0.6);
  for (int i = 2; i >= 0; i--) {
    float deep = 0.03 + float(i) * 0.15;
    vec2 one = petals(sheet(p, d, deep), 2.6 + float(i) * 0.7, uSeed + float(i) * 3.0);
    c = mix(c, mix(vec3(1.0, 0.36, 0.62), vec3(1.0, 0.9, 0.95), one.y), one.x * (0.92 - float(i) * 0.26));
  }
  c += vec3(1.0, 0.85, 0.93) * twinkle(sheet(p, d, 0.1), 6.0, uSeed + 4.0);
  vec3 a = abs(p); float edge = max(min(a.x, a.y), max(min(a.y, a.z), min(a.x, a.z)));
  return c * 0.95 + vec3(1.0, 0.5, 0.74) * smoothstep(0.33, 0.5, edge) * 0.4;
}`,
  genesis: `
vec3 inside(vec3 p, vec3 d) {
  float far = wayOut(p, d);
  // Opal: patches that each throw back one colour, and another a moment or a step later.
  vec3 c = vec3(0.86, 0.72, 0.58);
  for (int i = 0; i < 3; i++) {
    vec3 q = p + d * (0.03 + float(i) * 0.13) + uSeed * 5.0;
    vec3 w = q * (4.2 - float(i)) + mist(q * 3.0) * 1.6;
    float cell = mist(w);
    float hue = cell * 2.6 + dot(d, vec3(0.7, 1.1, -0.6)) * 0.9 + uTime * 0.07 + float(i) * 0.21;
    float patch_ = smoothstep(0.44, 0.62, mist(w * 0.8 + 9.0 + float(i) * 4.0));
    c = mix(c, pow(prism(hue), vec3(1.7)) * vec3(1.0, 0.86, 1.0) + 0.06, patch_ * (0.74 - float(i) * 0.14));
  }
  // The first light, in the middle of it.
  float near = length(cross(-p, d));
  float beat = 0.8 + 0.2 * sin(uTime * 1.3);
  c += vec3(1.0, 0.7, 0.28) * exp(-near * near * 26.0) * 0.75 * beat;
  c += vec3(1.0, 0.95, 0.85) * twinkle(sheet(p, d, 0.08), 6.0, uSeed + 2.0) * 0.9;
  return c * 0.72;
}`,
  star: `
vec3 inside(vec3 p, vec3 d) {
  vec2 g = sheet(p, d, 0.26) - (vec2(h31(vec3(uSeed, 1, 1)), h31(vec3(uSeed, 2, 2))) - 0.5) * 0.24;
  g = turn(uSeed * 9.0) * g; g.y *= 1.45;
  float r = length(g), a = atan(g.y, g.x);
  // Two arms wound round a bright heart, turning.
  float arm = 0.5 + 0.5 * cos(2.0 * a - log(r + 0.03) * 4.6 + uTime * 0.42);
  float dust = mist(vec3(turn(-uTime * 0.12) * g * 6.0, uSeed * 4.0));
  float body = exp(-r * 5.0) * (0.08 + arm * arm * 1.25) * (0.25 + dust * 1.2);
  float far = mist(vec3(sheet(p, d, 0.5) * 3.0, uSeed + uTime * 0.03));
  vec3 c = mix(vec3(0.012, 0.004, 0.06), vec3(0.07, 0.01, 0.28), smoothstep(0.35, 0.8, far));
  c += mix(vec3(0.3, 0.05, 1.0), vec3(1.0, 0.45, 0.95), smoothstep(0.15, 0.75, body)) * body * 1.8;
  c += vec3(1.0, 0.86, 0.7) * exp(-r * r * 220.0) * 1.5;
  c += vec3(0.85, 0.85, 1.0) * twinkle(sheet(p, d, 0.42), 11.0, uSeed + 1.0) * 0.8;
  c += vec3(1.0, 0.95, 1.0) * twinkle(sheet(p, d, 0.2), 8.0, uSeed + 6.0) * 1.1;
  c += vec3(1.0, 0.8, 0.45) * twinkle(sheet(p, d, 0.05), 5.0, uSeed + 11.0) * 1.3;
  return c;
}`,
};

interface Shine {
  /** Seconds between two streaks, and how bright they are. */
  every: number;
  streak: number;
  /** How much of the studio shows in polished stone and glass. */
  gloss: number;
  /** How strongly the inside shines by itself. */
  glow: number;
}
const SHINE: Record<DieId, Shine> = {
  ivory: { every: 6, streak: 0.5, gloss: 0.13, glow: 0 },
  jade: { every: 5.4, streak: 0.55, gloss: 0.16, glow: 0.55 },
  ice: { every: 4.6, streak: 0.8, gloss: 0.3, glow: 0.7 },
  lava: { every: 7, streak: 0, gloss: 0.05, glow: 1.0 },
  sakura: { every: 4.4, streak: 0.7, gloss: 0.18, glow: 0.75 },
  genesis: { every: 3.8, streak: 0.8, gloss: 0.2, glow: 0.75 },
  star: { every: 3.8, streak: 0.7, gloss: 0.2, glow: 0.95 },
};

const VERTEX_OUT = 'vWorldOut = mat3(modelMatrix) * position / uSpan;';

/** Metal and stones on the frame: the same studio and the same streak as on the faces. */
export function polish<M extends THREE.MeshStandardMaterial>(material: M, id: DieId, span: number, { gloss, stone = false }: { gloss: number; stone?: boolean }): M {
  const { every, streak } = SHINE[id];
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: clock, uSpan: { value: span }, uShine: { value: new THREE.Vector4(every, streak * 1.1, gloss, stone ? 1 : 0) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldOut;\nuniform float uSpan;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_OUT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uShine;\n${TOOLS}`).replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      { ${REFLECT}
        float room = studio(seenIn), rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        totalEmissiveRadiance += diffuseColor.rgb * (0.1 + room * uShine.z) + uShine.w * (diffuseColor.rgb * rim * 0.9 + room * room * room * 0.16);
        totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0), 0.5) * streak(uShine.x, 0.0) * uShine.y; }`,
    );
  };
  material.customProgramCacheKey = () => 'die-frame';
  return material;
}

/** One face. `span` is how wide the die is; `size` how many pixels its plate has across. */
export function dieFace(id: DieId, value: number, span: number, size: number): THREE.Material {
  const plate = new Plate(size);
  WORK[id](plate, value);
  const [map, relief] = plate.finish();
  const { every, streak, gloss, glow } = SHINE[id];
  const clear = id !== 'ivory';
  const material = new THREE.MeshPhysicalMaterial({ map, clearcoat: id === 'lava' ? 0.25 : 1, clearcoatRoughness: id === 'ivory' ? 0.1 : 0.04 });
  // The deep colours must not drown under a pale sky.
  if (clear) material.envMapIntensity = 0.45;
  // Let go of together with the first picture.
  map.addEventListener('dispose', () => relief.dispose());
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: clock, uSpan: { value: span }, uSeed: { value: value * 1.37 }, relief: { value: relief } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldOut;\nvarying vec3 vP;\nvarying vec3 vEyeIn;\nuniform float uSpan;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_OUT}\nvP = position / uSpan;\nvEyeIn = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz / uSpan;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${TOOLS}\n${INSIDE_TOOLS}\n${clear ? INSIDE[id as keyof typeof INSIDE] : ''}`)
      .replace(
        '#include <map_fragment>',
        `vec4 skin = texture2D(map, vMapUv);
        vec4 cut = texture2D(relief, vMapUv);
        vec3 within = vec3(0.0);
        ${clear ? `if (skin.a > 0.01) {
          vec3 p = clamp(vP, -0.5, 0.5), a = abs(p);
          vec3 n = a.x > a.y && a.x > a.z ? vec3(sign(p.x), 0, 0) : a.y > a.z ? vec3(0, sign(p.y), 0) : vec3(0, 0, sign(p.z));
          within = inside(p, refract(normalize(vP - vEyeIn), n, 0.74)) * skin.a;
        }` : ''}
        diffuseColor.rgb = skin.rgb * (1.0 - skin.a) + within * 0.45;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.04, cut.a);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cut.b;')
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 ax = dFdx(-vViewPosition), ay = dFdy(-vViewPosition);
          vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
          vec3 t = cross(ay, normal) * ux.x + cross(normal, ax) * uy.x, b = cross(ay, normal) * ux.y + cross(normal, ax) * uy.y;
          float big = max(dot(t, t), dot(b, b));
          vec2 lean = cut.rg * 2.0 - 1.0;
          if (big > 0.0) normal = normalize((t * lean.x + b * lean.y) * inversesqrt(big) + normal * sqrt(max(0.05, 1.0 - dot(lean, lean))));
          // A slope seen almost from behind would turn black.
          vec3 view = normalize(vViewPosition);
          normal = normalize(normal + view * max(0.0, 0.3 - dot(normal, view))); }`,
      )
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
      .replace(
        '#include <emissivemap_fragment>',
        `{ ${REFLECT}
          float room = studio(seenIn), facing = abs(dot(normal, normalize(vViewPosition)));
          float rim = pow(1.0 - facing, 3.0);
          totalEmissiveRadiance += within * ${glow.toFixed(2)};
          totalEmissiveRadiance += skin.rgb * cut.b * (0.26 + room * 0.95);
          totalEmissiveRadiance += (1.0 - cut.b) * (vec3(pow(room, 2.0) * ${gloss.toFixed(2)}) + (skin.rgb * 0.5 + within) * rim * ${(gloss * 2).toFixed(2)});
          ${streak ? `totalEmissiveRadiance += mix(vec3(1.0), skin.rgb, 0.35) * streak(${every.toFixed(2)}, 0.0) * ${streak.toFixed(2)};` : ''} }`,
      );
  };
  material.customProgramCacheKey = () => `die-face-${id}`;
  return material;
}
