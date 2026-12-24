import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dieFaceTextures, PIPS } from './textures';

export const DIE_SIZE = 0.62;

/** Which die face shows each value: BoxGeometry face order is +x, -x, +y, -y, +z, -z. */
export const FACE_VALUES = [2, 5, 1, 6, 3, 4];

const SIZE = 256;

function canvas(size = SIZE): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, ctx: c.getContext('2d')! };
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Repeatable 0..1 noise from whole numbers. */
function hash(x: number, y: number, seed: number): number {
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

/** A pip that glows in a golden setting. */
function cup(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  disc(ctx, x, y, r * 1.35, '#7a4408');
  disc(ctx, x, y, r * 1.22, '#ffbe3c');
  disc(ctx, x, y, r * 0.86, '#fff3c9');
}

/** The game's crown, in the middle of a face. */
function crownLine(ctx: CanvasRenderingContext2D): void {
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
  for (const i of [1, 3, 5]) cup(ctx, ...at(line[i][0], line[i][1] + 0.02), 11);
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
  if (value === 1) crownLine(ctx);
  else pips(ctx, value, (x, y, r) => cup(ctx, x, y, r * 0.95));
  const map = texture(c);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.62, roughness: 0.16, metalness: 0.1 });
}

/** Seconds, for the light that runs through the game master's die. */
const clock = { value: 0 };

/** Black diamond with fire of every colour moving inside it; the 1 is the crown. */
function gm(value: number): THREE.Material {
  const { c, ctx } = canvas();
  paintSoft(ctx, 96, (x, y) => ramp([[0.2, 8, 6, 20], [0.8, 44, 30, 70]], clouds(x * 4, y * 4, value + 90)));
  const lit = canvas();
  lit.ctx.fillStyle = '#000';
  lit.ctx.fillRect(0, 0, SIZE, SIZE);
  // Gold inlay: a cut-gem outline with a line to every corner.
  for (const [k, colour] of [[ctx, '#ffcf62'], [lit.ctx, '#a86a10']] as const) {
    k.strokeStyle = colour;
    k.lineWidth = 3.5;
    const [a, b, m] = [SIZE * 0.13, SIZE * 0.87, SIZE * 0.24];
    const gem: [number, number][] = [[m, a], [SIZE - m, a], [b, m], [b, SIZE - m], [SIZE - m, b], [m, b], [a, SIZE - m], [a, m]];
    k.beginPath();
    gem.forEach(([x, y], i) => (i ? k.lineTo(x, y) : k.moveTo(x, y)));
    k.closePath();
    for (const [x, y, X, Y] of [[0, 0, 1, 1], [SIZE, 0, -1, 1], [0, SIZE, 1, -1], [SIZE, SIZE, -1, -1]]) {
      k.moveTo(x, y);
      k.lineTo(x + X * SIZE * 0.185, y + Y * SIZE * 0.185);
    }
    k.stroke();
  }
  if (value === 1) {
    crownLine(ctx);
    crownLine(lit.ctx);
  } else
    pips(ctx, value, (x, y, r) => {
      for (const k of [ctx, lit.ctx]) {
        disc(k, x, y, r * 1.28, '#8a5206');
        disc(k, x, y, r * 1.12, '#ffc23f');
        disc(k, x, y, r * 0.78, '#fffbe8');
      }
    });
  const m = new THREE.MeshPhysicalMaterial({ map: texture(c), emissiveMap: texture(lit.c), emissive: '#ffffff', emissiveIntensity: 0.95, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.02 });
  m.onBeforeCompile = (s) => {
    s.uniforms.gmTime = clock;
    s.vertexShader = `varying vec3 gmAt;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ngmAt = position;');
    s.fragmentShader = `varying vec3 gmAt;\nuniform float gmTime;\n${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 q = gmAt * 7.0;
        // Facets: the same bent space seen at three depths, each shifted by where it is looked at from.
        vec3 eye = normalize(vViewPosition);
        float flow = 0.0;
        for (int i = 1; i <= 3; i++) {
          float d = float(i);
          vec3 p = q * (0.7 + d * 0.25) + eye * d * 1.7;
          flow += sin(p.x * 1.3 + sin(p.y * 1.7 + gmTime * 0.9) * 1.4 + p.z + gmTime * 0.5 * d) / d;
        }
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (flow * 0.22 + gmTime * 0.12 + vec3(0.0, 0.33, 0.67)));
        float vein = smoothstep(0.72, 1.0, abs(sin(flow * 3.2 + gmTime)));
        float edge = pow(1.0 - clamp(dot(normalize(vNormal), eye), 0.0, 1.0), 2.0);
        // Dark around the pips, so they stay easy to read.
        float ink = 1.0 - smoothstep(0.05, 0.3, max(totalEmissiveRadiance.r, totalEmissiveRadiance.g));
        totalEmissiveRadiance += pow(rainbow, vec3(1.6)) * (0.02 + vein * 0.42 + edge * 0.45) * ink;
      }`,
    );
  };
  m.customProgramCacheKey = () => 'gm-die';
  return m;
}

/** Golden bars along the edges and a ball on each corner; the game master's has cut gems there instead. */
function frame(gems = false): THREE.Mesh {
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
      for (const c of [-q, q]) parts.push((gems ? new THREE.IcosahedronGeometry(DIE_SIZE * 0.125, 0) : new THREE.SphereGeometry(DIE_SIZE * 0.088, 10, 8)).translate(a, b, c));
    }
  const gold = new THREE.MeshStandardMaterial({ color: '#ffb52e', metalness: 0.85, roughness: 0.24, emissive: '#9a5200', emissiveIntensity: 0.45 });
  // The gem shape has no index, and only like can be merged with like.
  return new THREE.Mesh(mergeGeometries(gems ? parts.map((p) => (p.index ? p.toNonIndexed() : p)) : parts), gold);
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
  gm,
};

/** One die of a kind, centred on its own middle. The first of a kind paints its six faces; `like` shares them. */
export function makeDie(id: DieId, like?: THREE.Object3D): THREE.Object3D {
  if (like) return like.clone();
  const die = new THREE.Mesh(new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_SIZE * (id === 'star' || id === 'gm' ? 0.06 : 0.16)), FACE_VALUES.map(FACE[id]));
  if (id === 'star' || id === 'gm') die.add(frame(id === 'gm'));
  if (id === 'gm') die.onBeforeRender = () => (clock.value = performance.now() / 1000);
  die.traverse((o) => (o.castShadow = true));
  return die;
}

// ---------------------------------------------------------------- the Dynasty Star's show

/** What sets one show apart from another. */
export interface ShowStyle {
  /** Specks that can be in the air at once. */
  sparks: number;
  colours: THREE.Color[];
  ribbons: { colour: THREE.Color; width: number; off: number }[];
  rings: string[];
}
const TRAIL = 40;
const STAR_STYLE: ShowStyle = {
  sparks: 420,
  colours: ['#ffd873', '#ff7ad0', '#66d4ff', '#b58cff', '#ffffff'].map((c) => new THREE.Color(c)),
  ribbons: [
    { colour: new THREE.Color('#b06bff'), width: 0.075, off: 0 },
    { colour: new THREE.Color('#4fc3ff'), width: 0.04, off: 0.16 },
    { colour: new THREE.Color('#ffcf5a'), width: 0.04, off: -0.16 },
  ],
  rings: ['#ffffff', '#f3b8ff', '#9ae6ff'],
};
export const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false } as const;

interface Ribbon {
  mesh: THREE.Mesh;
  die: number;
  off: number;
  width: number;
  colour: THREE.Color;
}

/** Ribbons and stars behind the flying dice, rings of light where they land, and a supernova for a double. */
export class StarShow {
  readonly group = new THREE.Group();
  private readonly trails: THREE.Vector3[][] = [[], []];
  private readonly ribbons: Ribbon[] = [];
  private readonly rings: THREE.Mesh[] = [];
  private readonly rays: THREE.Mesh;
  private readonly sparks: THREE.Points;
  private readonly speed: THREE.Vector3[];
  private readonly born: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private next = 0;
  protected flying = false;
  protected landedAt = -1e9;
  protected burstAt = -1e9;
  private last = 0;

  constructor(protected readonly centre: THREE.Vector3, private readonly style = STAR_STYLE) {
    const count = style.sparks;
    this.speed = Array.from({ length: count }, () => new THREE.Vector3());
    this.born = new Float32Array(count).fill(-1e9);
    this.life = new Float32Array(count).fill(1);
    this.size = new Float32Array(count);
    for (const die of [0, 1])
      for (const { colour, width, off } of style.ribbons) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3));
        geo.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...GLOW, vertexColors: true, side: THREE.DoubleSide }));
        mesh.frustumCulled = false;
        this.ribbons.push({ mesh, die, off, width, colour });
        this.group.add(mesh);
      }
    for (const colour of style.rings) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ ...GLOW, color: colour, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(centre).setY(0.03);
      this.rings.push(ring);
      this.group.add(ring);
    }
    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...GLOW, map: raysTexture() }));
    this.rays.renderOrder = -1;
    this.group.add(this.rays);

    const geo = new THREE.BufferGeometry();
    for (const [name, width] of [['position', 3], ['color', 3], ['size', 1]] as const) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * width), width));
    this.sparks = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: { scale: { value: 500 } },
        vertexShader: 'attribute float size; attribute vec3 color; uniform float scale; varying vec3 c; void main() { c = color; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size * scale / -p.z; }',
        // A round glow with four thin points.
        fragmentShader: 'varying vec3 c; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q); float s = max(0.0, 1.0 - d); float x = max(0.0, 1.0 - abs(q.x) * 9.0) * s + max(0.0, 1.0 - abs(q.y) * 9.0) * s; gl_FragColor = vec4(c * (s * s * 1.4 + x), 1.0); }',
      }),
    );
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.group.visible = false;
  }

  throw(): void {
    this.trails.forEach((t) => (t.length = 0));
    this.flying = true;
    this.group.visible = true;
  }

  land(): void {
    this.flying = false;
    this.landedAt = performance.now();
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spark(this.centre, new THREE.Vector3(Math.cos(a), 0.35 + Math.random() * 0.5, Math.sin(a)).multiplyScalar(1 + Math.random() * 2), 900, 0.12);
    }
  }

  supernova(): void {
    this.group.visible = true;
    this.burstAt = performance.now();
    for (let i = 0; i < 230; i++) {
      const v = new THREE.Vector3().randomDirection();
      v.y = Math.abs(v.y) + 0.2;
      this.spark(this.centre.clone().setY(1.2), v.multiplyScalar(2 + Math.random() * 4.4), 1_500, 0.28);
    }
  }

  protected spark(at: THREE.Vector3, speed: THREE.Vector3, life: number, size: number): void {
    const i = this.next;
    this.next = (i + 1) % this.style.sparks;
    const { position, color } = this.sparks.geometry.attributes as Record<string, THREE.BufferAttribute>;
    position.setXYZ(i, at.x, at.y, at.z);
    const c = this.style.colours[i % this.style.colours.length];
    color.setXYZ(i, c.r, c.g, c.b);
    this.speed[i].copy(speed);
    this.born[i] = performance.now();
    this.life[i] = life * (0.6 + Math.random() * 0.4);
    this.size[i] = size * (0.4 + Math.random() ** 2);
  }

  /** `scale` turns world size into pixels for the sparks. */
  update(now: number, dice: readonly THREE.Object3D[], camera: THREE.Camera, scale: number): void {
    if (!this.group.visible) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    (this.sparks.material as THREE.ShaderMaterial).uniforms.scale.value = scale;

    dice.forEach((die, d) => {
      const trail = this.trails[d];
      if (this.flying) {
        trail.unshift(die.position.clone());
        for (let k = 0; k < 3; k++) {
          const jitter = new THREE.Vector3().randomDirection().multiplyScalar(0.25 + Math.random() * 0.5);
          this.spark(die.position, jitter, 700, 0.13);
        }
      } else trail.pop();
      if (trail.length > TRAIL) trail.length = TRAIL;
    });

    const view = new THREE.Vector3();
    const side = new THREE.Vector3();
    for (const { mesh, die, off, width, colour } of this.ribbons) {
      const trail = this.trails[die];
      mesh.visible = trail.length > 2;
      if (!mesh.visible) continue;
      const { position, color } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
      for (let i = 0; i < TRAIL; i++) {
        const p = trail[Math.min(i, trail.length - 1)];
        const q = trail[Math.min(i + 1, trail.length - 1)];
        const k = Math.max(0, 1 - i / (trail.length - 1));
        view.copy(camera.position).sub(p);
        side.copy(q).sub(p).cross(view).normalize();
        // The side ribbons wind around the middle one.
        const wave = off * Math.sin(i * 0.33 + now * 0.004) * (1 - k * 0.6);
        for (const [n, s] of [[0, -1], [1, 1]] as const) {
          const w = s * width * k + wave;
          position.setXYZ(i * 2 + n, p.x + side.x * w, p.y + side.y * w + wave * 0.6, p.z + side.z * w);
          color.setXYZ(i * 2 + n, colour.r * k, colour.g * k, colour.b * k);
        }
      }
      position.needsUpdate = color.needsUpdate = true;
    }

    let busy = this.flying;
    this.rings.forEach((ring, i) => {
      const k = (now - this.landedAt - i * 110) / 900;
      ring.visible = k > 0 && k < 1;
      if (!ring.visible) return;
      busy = true;
      ring.scale.setScalar(0.5 + (1 - (1 - k) ** 3) * (2 + i * 0.7));
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) ** 1.5;
    });

    const burst = (now - this.burstAt) / 1_500;
    this.rays.visible = burst > 0 && burst < 1;
    if (this.rays.visible) {
      busy = true;
      view.copy(camera.position).sub(this.centre).normalize();
      this.rays.position.copy(this.centre).setY(0.9).addScaledVector(view, -1.2);
      this.rays.quaternion.copy(camera.quaternion);
      this.rays.rotateZ(burst * 0.7);
      this.rays.scale.setScalar(3 + (1 - (1 - Math.min(1, burst * 3)) ** 3) * 11);
      (this.rays.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - burst) * 2.2) * 0.85;
    }

    const { position, size } = this.sparks.geometry.attributes as Record<string, THREE.BufferAttribute>;
    for (let i = 0; i < this.style.sparks; i++) {
      const k = (now - this.born[i]) / this.life[i];
      if (k >= 1) {
        size.setX(i, 0);
        continue;
      }
      busy = true;
      const v = this.speed[i];
      v.y -= dt * 1.4;
      position.setXYZ(i, position.getX(i) + v.x * dt, Math.max(0.03, position.getY(i) + v.y * dt), position.getZ(i) + v.z * dt);
      size.setX(i, this.size[i] * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75)));
    }
    position.needsUpdate = size.needsUpdate = (this.sparks.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    if (!busy && !this.lingers(now)) this.group.visible = false;
  }

  /** Whether a grander show still has something on stage. */
  protected lingers(_now: number): boolean {
    return false;
  }
}

/** Light bursting from the middle: uneven rays that thin out toward the edge. */
function raysTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  ctx.translate(256, 256);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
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
