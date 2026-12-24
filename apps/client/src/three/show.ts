/**
 * Everything a throw stirs up: the trail behind each die, the wave and splash of every knock, the emblem on the
 * water, and the landing. What it looks like for which die is written down in `throwlooks.ts`.
 */
import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { SHEET, emblemTexture, raysTexture, sheetTexture } from './emblems';
import { LOOKS, SHAPES } from './throwlooks';
import type { Look, Shape } from './throwlooks';
import type { Hit } from './tumble';

const MOTES = 720;
const CHIPS = 72;
const WAVES = 14;
const EMBLEMS = 8;
const SPIKES = 18;
const SAMPLES = 96;
const WATER = 0.03;
/** Trails hang a little farther from the eye than the dice, so they never hide a number. */
const BEHIND = 0.42;
const EMBLEM_MS = 1_500;
const SPIKE_MS = 1_300;
const PILLAR_MS = 1_000;
const BURST_MS = 1_500;

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) { return noise(p) * 0.6 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.12; }`;

/** Ends a fragment: `c` is the colour, `a` how much of it, `cover` how far it hides what is behind it rather than adding light. */
const FINISH = `
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);`;
const BLEND = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

const MOTE_VERTEX = `
attribute vec4 tint; attribute vec4 look; uniform float scale; varying vec4 vTint; varying vec3 vLook;
void main() {
  vTint = tint; vLook = look.yzw;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_PointSize = look.x * scale / -p.z;
}`;
const MOTE_FRAGMENT = `
uniform sampler2D sheet; varying vec4 vTint; varying vec3 vLook;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float s = sin(vLook.x), k = cos(vLook.x);
  q = mat2(k, s, -s, k) * q;
  if (max(abs(q.x), abs(q.y)) > 0.5) discard;
  vec2 cell = vec2(mod(vLook.y, ${SHEET[0]}.0), floor(vLook.y / ${SHEET[0]}.0));
  vec4 t = texture2D(sheet, (cell + q + 0.5) / vec2(${SHEET[0]}.0, ${SHEET[1]}.0));
  vec3 c = vTint.rgb * t.rgb;
  float a = t.a * vTint.a, cover = vLook.z;
  ${FINISH}
}`;

const FLAT_VERTEX = 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** One wave running outward; `k` is its age from 0 to 1. */
const WAVE_FRAGMENT = `
uniform float k; uniform float tier; uniform float power; uniform float seed; uniform vec3 one; uniform vec3 two; varying vec2 at;
${NOISE}
float crest(float r, float mid, float width) { float d = (r - mid) / width; return exp(-d * d); }
void main() {
  float r = length(at), angle = atan(at.y, at.x);
  float run = 1.0 - pow(1.0 - k, 2.6);
  float front = 0.08 + 0.8 * run;
  float left = pow(1.0 - k, tier > 0.5 ? 0.75 : 1.25);
  vec3 c = one; float a = 0.0, cover = 0.85;
  if (tier < 0.5) {
    a = (crest(r, front, 0.03) * 0.6 + crest(r, front * 0.72, 0.03) * 0.3);
  } else if (tier < 1.5) {
    // Jade: a green swell with a golden lip, like a sash laid on the water.
    float body = crest(r, front - 0.075, 0.075), lip = crest(r, front, 0.024), inner = crest(r, front * 0.58, 0.035);
    c = mix(one, two, clamp(lip * 1.5 + inner * 0.7, 0.0, 1.0));
    a = body * 0.9 + lip + inner * 0.7; cover = 0.95;
  } else if (tier < 2.5) {
    // Ice: the front freezes into spikes and leaves frost behind it.
    float teeth = abs(fract(angle * 2.8648 + seed) - 0.5) * 2.0, small = abs(fract(angle * 7.0028 + seed * 3.0) - 0.5) * 2.0;
    float edge = front - 0.12 * teeth * teeth - 0.045 * small;
    float frost = smoothstep(edge, edge - 0.05, r) * smoothstep(front * 0.25, front, r) * (0.25 + 0.75 * noise(at * 26.0 + seed));
    float rim = crest(r, edge, 0.02);
    c = mix(two, one, clamp(rim + frost * 0.7, 0.0, 1.0));
    a = frost * 0.75 + rim;
  } else if (tier < 3.5) {
    // Lava: a heat front with a torn edge that cools from yellow to red.
    float edge = front - 0.13 * clouds(vec2(angle * 3.0, k * 3.0 + seed) + at * 3.0);
    float heat = smoothstep(edge - 0.3, edge, r) * smoothstep(edge + 0.035, edge - 0.01, r);
    heat *= 0.55 + 0.75 * clouds(at * 9.0 - normalize(at + 0.001) * k * 6.0 + seed);
    c = mix(two, one, smoothstep(0.35, 0.95, heat)); c = mix(c, vec3(1.0, 0.93, 0.62), smoothstep(0.85, 1.15, heat));
    a = smoothstep(0.02, 0.3, heat); cover = 0.95;
  } else {
    // Star: three bands of the galaxy, hue turning with the angle, dusted with stars.
    float turn = 0.5 + 0.5 * sin(angle * 2.0 + seed * 6.28 + k * 5.0), gold = 0.5 + 0.5 * sin(angle * 3.0 - k * 7.0 + seed);
    float b1 = crest(r, front, 0.03), b2 = crest(r, front - 0.11, 0.055), b3 = crest(r, front * 0.62, 0.025);
    vec2 cell = floor(at * 34.0); float dust = step(0.9, hash(cell + seed)) * smoothstep(0.5, 0.1, length(fract(at * 34.0) - 0.5)) * smoothstep(front, front - 0.05, r) * smoothstep(front - 0.4, front - 0.1, r);
    c = mix(one, two, turn); c = mix(c, vec3(1.0, 0.72, 0.18), clamp(b1 * gold + b3, 0.0, 1.0)); c = mix(c, vec3(1.0), dust);
    a = b1 + b2 * 0.65 + b3 * 0.7 + dust; cover = 0.8;
  }
  a = clamp(a, 0.0, 1.0) * left * (0.55 + 0.45 * power) * smoothstep(1.0, 0.93, r);
  ${FINISH}
}`;

const TRAIL_VERTEX = `
attribute vec2 along; varying vec2 at;
void main() { at = along; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
/** `at.x` is age, 0 at the die and 1 where the trail ends; `at.y` runs across it from -1 to 1. */
const TRAIL_FRAGMENT = `
uniform float tier; uniform float time; varying vec2 at;
${NOISE}
void main() {
  float u = at.x, v = at.y, left = 1.0 - u, edge = 1.0 - abs(v);
  vec3 c = vec3(1.0); float a = 0.0, cover = 0.85;
  if (tier < 0.5) {
    a = smoothstep(0.0, 0.9, edge) * left * 0.5;
  } else if (tier < 1.5) {
    float silk = 0.5 + 0.5 * sin(v * 7.0 + u * 11.0 - time * 5.0);
    c = mix(vec3(0.0, 0.11, 0.045), vec3(0.02, 0.52, 0.2), silk * silk);
    float thread = smoothstep(0.2, 0.06, abs(abs(v) - 0.74));
    c = mix(c, vec3(1.0, 0.56, 0.05), thread);
    a = smoothstep(0.0, 0.12, edge) * pow(left, 0.55); cover = 0.95;
  } else if (tier < 2.5) {
    float n = clouds(vec2(u * 9.0 - time * 0.6, v * 2.4));
    float veil = smoothstep(u * 0.95, u * 0.95 + 0.3, n + 0.22) * smoothstep(0.0, 0.5, edge);
    float glint = step(0.93, hash(floor(vec2(u * 60.0, v * 6.0)))) * edge;
    c = mix(vec3(0.16, 0.56, 0.95), vec3(0.93, 0.99, 1.0), clamp(n * 1.1 + edge * 0.35 - u * 0.3, 0.0, 1.0)); c = mix(c, vec3(1.0), glint);
    a = clamp(veil * 0.85 + glint * left, 0.0, 1.0);
  } else if (tier < 3.5) {
    float n = clouds(vec2(u * 6.5 - time * 3.2, v * 2.6 + time * 0.7));
    float heat = edge * 0.85 + left * 0.75 + (n - 0.5) * 1.5 - 0.62;
    c = mix(vec3(0.32, 0.01, 0.0), vec3(1.0, 0.13, 0.0), smoothstep(0.0, 0.28, heat));
    c = mix(c, vec3(1.0, 0.5, 0.03), smoothstep(0.22, 0.6, heat)); c = mix(c, vec3(1.0, 0.92, 0.5), smoothstep(0.58, 1.0, heat));
    a = smoothstep(0.0, 0.16, heat) * smoothstep(1.0, 0.8, u); cover = 0.8;
  } else {
    float n = clouds(vec2(u * 5.0 - time * 0.9, v * 1.8 + sin(u * 9.0 - time * 3.0) * 0.6));
    c = mix(vec3(0.06, 0.02, 0.34), vec3(0.42, 0.06, 0.95), smoothstep(0.2, 0.5, n));
    c = mix(c, vec3(0.98, 0.16, 0.6), smoothstep(0.46, 0.66, n)); c = mix(c, vec3(0.12, 0.66, 1.0), smoothstep(0.62, 0.82, n + abs(v) * 0.14));
    float strand = smoothstep(0.12, 0.0, abs(v - 0.62 * sin(u * 12.0 - time * 6.0))) + smoothstep(0.12, 0.0, abs(v + 0.62 * sin(u * 12.0 - time * 6.0)));
    c = mix(c, vec3(1.0, 0.72, 0.2), clamp(strand, 0.0, 1.0));
    float dust = step(0.9, hash(floor(vec2(u * 52.0, v * 8.0)))) * edge; c = mix(c, vec3(1.0), dust);
    a = smoothstep(0.0, 0.35, edge) * pow(left, 0.65) * (0.85 + 0.15 * dust); cover = 0.85;
  }
  ${FINISH}
}`;

const PILLAR_FRAGMENT = `
uniform float k; uniform vec3 tint; varying vec2 at;
${NOISE}
void main() {
  float up = at.y, rise = smoothstep(0.0, 0.25, k), left = 1.0 - smoothstep(0.45, 1.0, k);
  float streak = 0.35 + 0.9 * noise(vec2(at.x * 26.0, up * 1.2 - k * 5.0));
  vec3 c = mix(vec3(1.0, 0.93, 0.7), tint, smoothstep(0.0, 0.5, up));
  float a = clamp(pow(max(0.0, 1.0 - up / max(rise, 0.01)), 1.4) * streak * left * 0.8, 0.0, 1.0), cover = 0.35;
  ${FINISH}
}`;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

interface Mote {
  born: number;
  life: number;
  size: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  fall: number;
  shape: Shape;
  tint: THREE.Color;
  turn: number;
  spin: number;
  strength: number;
}
interface Flat {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  born: number;
  life: number;
}
interface Sample {
  p: THREE.Vector3;
  at: number;
}

const flat = (fragment: string, uniforms: Record<string, unknown>, vertex = FLAT_VERTEX): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ ...BLEND, vertexShader: vertex, fragmentShader: fragment, uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])) });

export class ThrowShow {
  readonly group = new THREE.Group();
  /** Fewer small shapes, for a phone that struggles. */
  lite = false;
  private kind: DieId = 'ivory';
  private look: Look = LOOKS.ivory;
  private flying = false;
  private last = 0;
  private readonly next = { mote: 0, chip: 0, wave: 0, emblem: 0 };

  private readonly motes: Mote[] = Array.from({ length: MOTES }, () => ({ born: -1e9, life: 1, size: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), fall: 0, shape: 'glow', tint: new THREE.Color(), turn: 0, spin: 0, strength: 1 }));
  private readonly moteMesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly chips = Array.from({ length: CHIPS }, () => ({ born: -1e9, life: 1, size: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), axis: new THREE.Vector3(0, 1, 0), spin: 0 }));
  private readonly chipMesh: THREE.InstancedMesh;
  private readonly waves: Flat[] = [];
  private readonly emblems: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; born: number; size: number; spin: number }[] = [];
  private readonly emblemMaps = new Map<DieId, THREE.Texture>();
  private readonly trails: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; samples: Sample[] }[] = [];
  private readonly owed = [new Map<object, number>(), new Map<object, number>()];
  private readonly spikes: THREE.InstancedMesh;
  private readonly spikeSpots: { at: THREE.Vector3; lean: THREE.Quaternion; tall: number; wait: number }[] = [];
  private spikesAt = -1e9;
  private readonly pillars: Flat[] = [];
  private readonly rays: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private burstAt = -1e9;
  /** From the dice toward the camera. */
  private readonly eye = new THREE.Vector3(1, 0, 1);

  constructor(private readonly centre: THREE.Vector3) {
    const square = new THREE.PlaneGeometry(2, 2);
    const lay = (mesh: THREE.Object3D, order: number) => {
      mesh.renderOrder = order;
      mesh.visible = false;
      this.group.add(mesh);
    };

    for (let i = 0; i < WAVES; i++) {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(square, flat(WAVE_FRAGMENT, { k: 0, tier: 0, power: 1, seed: 0, one: new THREE.Color(), two: new THREE.Color() }));
      mesh.rotation.x = -Math.PI / 2;
      lay(mesh, 1);
      this.waves.push({ mesh, born: -1e9, life: 1 });
    }
    for (let i = 0; i < EMBLEMS; i++) {
      const mesh = new THREE.Mesh(square, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = WATER + i * 0.001;
      lay(mesh, 2);
      this.emblems.push({ mesh, born: -1e9, size: 1, spin: 0 });
    }

    this.spikes = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.085, 0.62, 5).translate(0, 0.31, 0),
      new THREE.MeshPhysicalMaterial({ color: '#c9efff', emissive: '#4fb2f2', emissiveIntensity: 0.35, roughness: 0.08, clearcoat: 1, flatShading: true }),
      SPIKES,
    );
    this.spikes.frustumCulled = false;
    lay(this.spikes, 0);

    for (const tint of ['#a45cff', '#3fb8ff']) {
      const tube = new THREE.CylinderGeometry(0.72, 0.5, 3, 28, 1, true).translate(0, 1.5, 0);
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(tube, flat(PILLAR_FRAGMENT, { k: 0, tint: new THREE.Color(tint) }, 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'));
      // Only the far half of the tube, so the light stands behind the numbers.
      mesh.material.side = THREE.BackSide;
      lay(mesh, 3);
      this.pillars.push({ mesh, born: -1e9, life: PILLAR_MS });
    }

    for (let i = 0; i < 2; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SAMPLES * 6), 3));
      geo.setAttribute('along', new THREE.BufferAttribute(new Float32Array(SAMPLES * 4), 2));
      geo.setIndex(Array.from({ length: SAMPLES - 1 }, (_, n) => [n * 2, n * 2 + 1, n * 2 + 2, n * 2 + 1, n * 2 + 3, n * 2 + 2]).flat());
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(geo, flat(TRAIL_FRAGMENT, { tier: 0, time: 0 }, TRAIL_VERTEX));
      mesh.frustumCulled = false;
      lay(mesh, 4);
      this.trails.push({ mesh, samples: [] });
    }

    this.chipMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.45, flatShading: true }), CHIPS);
    this.chipMesh.frustumCulled = false;
    // The colours come with the chips, but the buffer has to be there when the shader is built.
    for (let i = 0; i < CHIPS; i++) this.chipMesh.setColorAt(i, new THREE.Color('#ffffff'));
    this.group.add(this.chipMesh);

    const geo = new THREE.BufferGeometry();
    for (const [name, width] of [['position', 3], ['tint', 4], ['look', 4]] as const) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOTES * width), width));
    this.moteMesh = new THREE.Points(geo, flat(MOTE_FRAGMENT, { scale: 500, sheet: sheetTexture() }, MOTE_VERTEX));
    this.moteMesh.frustumCulled = false;
    this.moteMesh.renderOrder = 5;
    this.group.add(this.moteMesh);

    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    lay(this.rays, -1);
    this.group.visible = false;
  }

  /** Paints what this kind needs; returns the pictures so the board can hand them to the graphics card early. */
  prepare(kind: DieId): THREE.Texture[] {
    if (LOOKS[kind].emblem !== 'none' && kind !== 'ivory' && !this.emblemMaps.has(kind)) {
      this.emblemMaps.set(kind, emblemTexture(kind));
      // Any map will do for building the shader.
      for (const { mesh } of this.emblems) mesh.material.map ??= this.emblemMaps.get(kind)!;
    }
    if (kind === 'star') this.rays.material.map ??= raysTexture();
    return [this.moteMesh.material.uniforms.sheet.value as THREE.Texture, ...this.emblemMaps.values(), ...(this.rays.material.map ? [this.rays.material.map] : [])];
  }

  /** The dice leave the hand. */
  throw(kind: DieId): void {
    this.prepare(kind);
    this.wake();
    this.kind = kind;
    this.look = LOOKS[kind];
    this.flying = true;
    for (const { mesh, samples } of this.trails) {
      samples.length = 0;
      mesh.material.uniforms.tier.value = this.look.tier;
    }
  }

  private wake(): void {
    if (!this.group.visible) this.last = performance.now();
    this.group.visible = true;
  }

  /** `at` is where it touched, in the world. */
  hit({ power, table }: Hit, at: THREE.Vector3): void {
    if (power < 0.1) return;
    this.wake();
    const { chips, drops, wave, emblem, tier, shed } = this.look;
    for (let i = Math.round(chips.count * power); i > 0; i--) this.chip(at, pick(chips.colours), power);
    if (table) for (let i = this.few(20 * power); i > 0; i--) this.mote('drop', pick(drops), at, out(1.4 + power * 2.2, 0.7 + power * 0.8), 620, 0.085, 11);
    // The same shapes that make the trail burst out where it knocks.
    for (const s of shed) for (let i = this.few(s.rate * 0.16 * power); i > 0; i--) this.mote(s.shape, pick(s.colours), at, out(1.3, 1.5), s.life, s.size, s.fall);
    if (!table) return;
    for (let i = 0; i < (power > 0.3 ? wave.count : 1); i++) this.wave(at, wave.far * (0.4 + power * 0.6) * (1 - i * 0.24), power, i * 120);
    if (emblem === 'knocks' && power > 0.3) this.emblem(at, 0.42 + 0.1 * tier * power, 760);
  }

  /** Both dice lie still. `strength` above 1 is for a double. */
  settle(spots: THREE.Vector3[], strength = 1): void {
    this.flying = false;
    const { finale, emblem, wave, tier } = this.look;
    if (!tier) return;
    this.wake();
    spots.forEach((spot, i) => {
      if (emblem !== 'none') this.emblem(spot, 0.62 + tier * 0.085, EMBLEM_MS, i ? -1 : 1);
      this.wave(spot, wave.far * 0.62, 0.9, 0);
      for (const f of finale)
        for (let n = this.few((f.count * strength) / 2); n > 0; n--) {
          const speed = out(f.up, f.out);
          // What would hide the numbers goes up behind the dice.
          if ((f.shape === 'flame' || f.shape === 'smoke') && speed.x * this.eye.x + speed.z * this.eye.z > 0) speed.set(-speed.x, speed.y, -speed.z);
          // Started at the die's foot, all round it.
          const from = spot.clone().add(new THREE.Vector3(speed.x, 0, speed.z).setLength(0.34)).setY(WATER + 0.05);
          this.mote(f.shape, pick(f.colours), from, speed, f.life, f.size, f.fall);
        }
    });
    if (tier >= 3) for (let i = 0; i < tier - 2; i++) this.wave(this.centre, wave.far * strength, 1, 90 + i * 150);
    if (this.kind === 'ice') this.freeze(spots);
    if (this.kind === 'star') spots.forEach((spot, i) => {
      this.pillars[i].born = performance.now();
      this.pillars[i].mesh.position.copy(spot).setY(0);
    });
  }

  /** The Dynasty Star's double. */
  supernova(): void {
    this.wake();
    this.burstAt = performance.now();
    const from = this.centre.clone().setY(1.2);
    for (let i = this.few(230); i > 0; i--) {
      const v = new THREE.Vector3().randomDirection();
      v.y = Math.abs(v.y) + 0.2;
      this.mote(i % 3 ? 'star' : 'glow', pick(LOOKS.star.shed[0].colours), from, v.multiplyScalar(2 + Math.random() * 4.4), 1_500, 0.36, 1.4);
    }
  }

  private few(n: number): number {
    return Math.round(this.lite ? n * 0.5 : n);
  }

  private mote(shape: Shape, colour: string, at: THREE.Vector3, speed: THREE.Vector3, life: number, size: number, fall: number): void {
    const m = this.motes[(this.next.mote = (this.next.mote + 1) % MOTES)];
    m.born = performance.now();
    m.life = life * (0.7 + Math.random() * 0.5);
    m.size = size * (0.6 + Math.random() * 0.8);
    m.at.copy(at);
    m.speed.copy(speed);
    m.fall = fall;
    m.shape = shape;
    m.tint.set(colour);
    // Flames and the four-pointed stars stand upright; the rest tumbles.
    const upright = shape === 'flame' || shape === 'star';
    m.turn = upright ? (Math.random() - 0.5) * 0.7 : Math.random() * 6.3;
    m.spin = upright ? 0 : (Math.random() - 0.5) * (shape === 'smoke' ? 1 : 7);
    m.strength = shape === 'smoke' ? 0.34 : 0.95;
  }

  private chip(at: THREE.Vector3, colour: string, power: number): void {
    const n = (this.next.chip = (this.next.chip + 1) % CHIPS);
    const c = this.chips[n];
    c.born = performance.now();
    c.life = 420 + Math.random() * 380;
    c.size = 0.02 + Math.random() * 0.035;
    c.spin = 8 + Math.random() * 14;
    c.at.copy(at);
    c.speed.copy(out(2.6, 2.4)).multiplyScalar(0.5 + power * 0.7);
    c.axis.randomDirection();
    this.chipMesh.setColorAt(n, new THREE.Color(colour));
    this.chipMesh.instanceColor!.needsUpdate = true;
  }

  private wave(at: THREE.Vector3, far: number, power: number, wait: number): void {
    const w = this.waves[(this.next.wave = (this.next.wave + 1) % WAVES)];
    w.born = performance.now() + wait;
    w.life = 560 + this.look.tier * 90;
    w.mesh.position.set(at.x, WATER, at.z);
    w.mesh.scale.setScalar(far);
    const { uniforms } = w.mesh.material;
    uniforms.tier.value = this.look.tier;
    uniforms.power.value = power;
    uniforms.seed.value = Math.random();
    uniforms.one.value.set(this.look.wave.colours[0]);
    uniforms.two.value.set(this.look.wave.colours[1]);
  }

  private emblem(at: THREE.Vector3, size: number, life: number, way = 1): void {
    const e = this.emblems[(this.next.emblem = (this.next.emblem + 1) % EMBLEMS)];
    e.born = performance.now();
    e.size = size;
    e.mesh.userData.life = life;
    // Ice and burnt crust lie still; the jade disc and the chart of stars turn.
    e.spin = way * (this.kind === 'star' ? 1.1 : this.kind === 'jade' ? 0.6 : 0);
    e.mesh.position.x = at.x;
    e.mesh.position.z = at.z;
    e.mesh.rotation.z = Math.random() * 6.3;
    e.mesh.material.map = this.emblemMaps.get(this.kind)!;
  }

  /** Crystals shoot up around the dice, leaning outward. */
  private freeze(spots: THREE.Vector3[]): void {
    this.spikesAt = performance.now();
    this.spikeSpots.length = 0;
    for (let i = 0; i < SPIKES; i++) {
      const spot = spots[i % 2];
      const a = (Math.floor(i / 2) / (SPIKES / 2)) * Math.PI * 2 + Math.random() * 0.4;
      const way = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const at = spot.clone().addScaledVector(way, 0.56 + Math.random() * 0.16).setY(0);
      // None through the other die.
      const crowded = Math.hypot(at.x - spots[1 - (i % 2)].x, at.z - spots[1 - (i % 2)].z) < 0.5;
      const lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().multiplyScalar(0.45).setY(1).normalize());
      this.spikeSpots.push({ at, lean, tall: crowded ? 0 : 0.45 + Math.random() * 0.75, wait: Math.random() * 110 });
    }
  }

  /** `pixels` turns world size into pixels for the small shapes. */
  update(now: number, dice: readonly THREE.Object3D[], camera: THREE.Camera, pixels: number): void {
    if (!this.group.visible) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.eye.copy(camera.position).sub(this.centre);
    if (this.flying) dice.forEach((die, i) => this.shed(i, die.position, camera.position, now, dt));
    const busy = [this.drawTrails(now, camera), this.drawMotes(now, dt, pixels), this.drawChips(now, dt), this.drawFlats(now), this.drawEmblems(now, dt), this.drawSpikes(now), this.drawRays(now, camera)];
    if (!this.flying && !busy.includes(true)) this.group.visible = false;
  }

  /** Lengthens die `i`'s trail and drops shapes along it. */
  private shed(i: number, p: THREE.Vector3, eye: THREE.Vector3, now: number, dt: number): void {
    const { samples } = this.trails[i];
    const back = p.clone().sub(eye).setLength(BEHIND).add(p);
    const moved = samples.length ? samples[0].p.distanceTo(p) : 0;
    if (!samples.length || (moved > 0.02 && now - samples[0].at > 11)) samples.unshift({ p: p.clone(), at: now });
    if (samples.length > SAMPLES) samples.length = SAMPLES;
    // A die that only rocks in place sheds little.
    const busy = clamp01(moved / dt / 2.5);
    for (const s of this.look.shed) {
      const owed = (this.owed[i].get(s) ?? 0) + s.rate * dt * busy * (this.lite ? 0.5 : 1);
      this.owed[i].set(s, owed % 1);
      for (let n = Math.floor(owed); n > 0; n--) this.mote(s.shape, pick(s.colours), back.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.26)), new THREE.Vector3().randomDirection().multiplyScalar(0.15 + Math.random() * 0.45), s.life, s.size, s.fall);
    }
  }

  private drawTrails(now: number, camera: THREE.Camera): boolean {
    const { width, linger } = this.look.trail;
    const [view, side] = [new THREE.Vector3(), new THREE.Vector3(1, 0, 0)];
    let busy = false;
    for (const { mesh, samples } of this.trails) {
      while (samples.length && now - samples[samples.length - 1].at > linger) samples.pop();
      mesh.visible = samples.length > 2;
      if (!mesh.visible) continue;
      busy = true;
      mesh.material.uniforms.time.value = (now / 1000) % 1000;
      const { position, along } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
      for (let n = 0; n < SAMPLES; n++) {
        const i = Math.min(n, samples.length - 1);
        const { p, at } = samples[i];
        const older = samples[Math.min(i + 1, samples.length - 1)].p;
        const newer = samples[Math.max(i - 1, 0)].p;
        view.copy(camera.position).sub(p).normalize();
        const across = newer.clone().sub(older).cross(view);
        // Kept on one side: a trail that turns sharply at a bounce must bend, not twist.
        if (across.lengthSq() > 1e-6) side.copy(across.normalize().multiplyScalar(across.dot(side) < 0 ? -1 : 1));
        const age = clamp01((now - at) / linger);
        // Smoke, flames and frost spread as they age; ribbons run to a point.
        const w = width * (this.kind === 'ice' || this.kind === 'lava' ? 0.75 + age * 0.55 : 1 - age * 0.75);
        for (const s of [-1, 1]) {
          const v = n * 2 + (s > 0 ? 1 : 0);
          position.setXYZ(v, p.x + side.x * w * s - view.x * BEHIND, Math.max(WATER, p.y + side.y * w * s - view.y * BEHIND), p.z + side.z * w * s - view.z * BEHIND);
          along.setXY(v, age, s);
        }
      }
      position.needsUpdate = along.needsUpdate = true;
    }
    return busy;
  }

  private drawMotes(now: number, dt: number, pixels: number): boolean {
    this.moteMesh.material.uniforms.scale.value = pixels;
    const { position, tint, look } = this.moteMesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    let busy = false;
    for (const [i, m] of this.motes.entries()) {
      const k = (now - m.born) / m.life;
      if (k >= 1) {
        look.setX(i, 0);
        continue;
      }
      busy = true;
      m.speed.y -= m.fall * dt;
      if (m.shape !== 'drop' && m.shape !== 'coin') m.speed.multiplyScalar(1 - Math.min(1, dt * 1.8));
      m.at.addScaledVector(m.speed, dt);
      if (m.at.y < WATER) {
        // Water returns to water; leaves, flakes and stars float.
        if (m.shape === 'drop' || m.shape === 'coin') m.born = -1e9;
        m.at.y = WATER;
      }
      m.turn += m.spin * dt;
      const grow = m.shape === 'smoke' ? 0.5 + k * 0.9 : m.shape === 'flame' ? Math.sin(Math.PI * Math.min(1, 0.3 + k * 0.7)) : Math.min(1, k * 8) * (1 - k ** 3 * 0.6);
      position.setXYZ(i, m.at.x, m.at.y, m.at.z);
      tint.setXYZW(i, m.tint.r, m.tint.g, m.tint.b, m.strength * Math.min(1, (1 - k) * 2.2));
      // Lights add to what is behind them, things cover it.
      const cover = m.shape === 'glow' ? 0.35 : m.shape === 'flame' || m.shape === 'star' ? 0.7 : 1;
      look.setXYZW(i, m.size * grow, m.turn, SHAPES.indexOf(m.shape), cover);
    }
    position.needsUpdate = tint.needsUpdate = look.needsUpdate = true;
    return busy;
  }

  private drawChips(now: number, dt: number): boolean {
    const [matrix, turn, size] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()];
    let busy = false;
    for (const [i, c] of this.chips.entries()) {
      const k = (now - c.born) / c.life;
      if (k < 1) {
        busy = true;
        c.speed.y -= 11 * dt;
        c.at.addScaledVector(c.speed, dt);
      }
      size.setScalar(k < 1 ? c.size * Math.min(1, (1 - k) * 3) : 0);
      this.chipMesh.setMatrixAt(i, matrix.compose(c.at, turn.setFromAxisAngle(c.axis, k < 1 ? c.spin * k : 0), size));
    }
    this.chipMesh.instanceMatrix.needsUpdate = true;
    return busy;
  }

  private drawFlats(now: number): boolean {
    let busy = false;
    for (const f of [...this.waves, ...this.pillars]) {
      const k = (now - f.born) / f.life;
      f.mesh.visible = k > 0 && k < 1;
      if (k < 1) busy = true;
      if (f.mesh.visible) f.mesh.material.uniforms.k.value = k;
    }
    return busy;
  }

  private drawEmblems(now: number, dt: number): boolean {
    let busy = false;
    for (const { mesh, born, size, spin } of this.emblems) {
      const life = (mesh.userData.life as number | undefined) ?? 1;
      const t = now - born;
      mesh.visible = t < life;
      if (!mesh.visible) continue;
      busy = true;
      // It springs open a little past its size, holds, then sinks away.
      const open = clamp01(t / 260) - 1;
      mesh.scale.setScalar(size * Math.max(0.01, 1 + 2.7 * open ** 3 + 1.7 * open ** 2));
      mesh.rotation.z += spin * dt;
      mesh.material.opacity = Math.min(1, t / 90) * clamp01((life - t) / (life * 0.4)) * 0.95;
    }
    return busy;
  }

  private drawSpikes(now: number): boolean {
    const t = now - this.spikesAt;
    this.spikes.visible = t < SPIKE_MS;
    if (!this.spikes.visible) return false;
    const [matrix, size] = [new THREE.Matrix4(), new THREE.Vector3()];
    this.spikeSpots.forEach(({ at, lean, tall, wait }, i) => {
      const up = clamp01((t - wait) / 170) - 1;
      const height = (1 + 2.7 * up ** 3 + 1.7 * up ** 2) * clamp01((SPIKE_MS - t - wait) / 260) * tall;
      this.spikes.setMatrixAt(i, matrix.compose(at, lean, size.set(Math.min(1, height * 2.4), height, Math.min(1, height * 2.4))));
    });
    this.spikes.instanceMatrix.needsUpdate = true;
    return true;
  }

  private drawRays(now: number, camera: THREE.Camera): boolean {
    const k = (now - this.burstAt) / BURST_MS;
    this.rays.visible = k > 0 && k < 1;
    if (!this.rays.visible) return false;
    const view = camera.position.clone().sub(this.centre).normalize();
    this.rays.position.copy(this.centre).setY(0.9).addScaledVector(view, -1.2);
    this.rays.quaternion.copy(camera.quaternion);
    this.rays.rotateZ(k * 0.7);
    this.rays.scale.setScalar(3 + (1 - (1 - Math.min(1, k * 3)) ** 3) * 11);
    this.rays.material.opacity = Math.min(1, (1 - k) * 2.2) * 0.85;
    return true;
  }
}

/** Up and outward in any direction. */
function out(up: number, wide: number): THREE.Vector3 {
  const a = Math.random() * Math.PI * 2;
  const r = wide * (0.4 + Math.random() * 0.6);
  return new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random() * 0.8), Math.sin(a) * r);
}
