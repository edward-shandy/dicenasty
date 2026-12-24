/**
 * Everything a throw stirs up: the trail behind each die, the wave and splash of every knock, the emblem on the
 * water, and the landing. What it looks like for which die is written down in `throwlooks.ts`.
 */
import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { SHEET, crownTexture, emblemTexture, impactTexture, raysTexture, sealRing, sheetTexture, wingTexture } from './emblems';
import { canvas, texture } from './brush';
import { LOOKS, SHAPES } from './throwlooks';
import type { Idle, Look, Shape } from './throwlooks';
import type { Hit } from './tumble';

const MOTES = 1_100;
const CHIPS = 72;
const WAVES = 20;
const EMBLEMS = 8;
const SPIKES = 18;
const SAMPLES = 96;
const WATER = 0.03;
const STILL = new THREE.Vector3();
/** Trails hang a little farther from the eye than the dice, so they never hide a number. */
const BEHIND = 0.42;
const EMBLEM_MS = 1_500;
const SPIKE_MS = 1_300;
const PILLAR_MS = 1_000;
const BURST_MS = 1_500;
const WINGS_MS = 1_900;
const IMPACT_MS = 780;
const CROWN_MS = 1_700;
/** How large the seal and the great blossom lie under the pair. */
const UNDER: Partial<Record<DieId, number>> = { sakura: 1.75, star: 2.5 };

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) { return noise(p) * 0.6 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.12; }
vec3 prism(float h) { return pow(0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.67, 0.33))), vec3(1.6)); }`;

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
  } else if (tier < 4.5) {
    // Sakura: ripples in the outline of a blossom, opening one after another, blush water between them.
    float turn = angle + seed * 6.28 + k * 0.5;
    float lobe = 0.84 + 0.16 * pow(abs(cos(turn * 2.5)), 0.6) - 0.06 * smoothstep(0.93, 1.0, abs(cos(turn * 2.5)));
    float edge = front * lobe;
    float lip = crest(r, edge, 0.022), second = crest(r, edge * 0.72, 0.018), third = crest(r, edge * 0.47, 0.014);
    float blush = smoothstep(edge, edge - 0.04, r) * smoothstep(front * 0.15, front, r);
    float vein = pow(abs(cos(turn * 20.0)), 14.0) * blush * smoothstep(edge * 0.6, edge, r);
    c = mix(one, two, clamp(lip + second * 0.7 + third * 0.5 + vein * 0.5, 0.0, 1.0));
    a = lip + second * 0.75 + third * 0.6 + blush * 0.42 + vein * 0.3; cover = 0.85;
  } else if (tier < 5.5) {
    // Genesis: a sunrise. A golden front, a rainbow close behind it, a ring of beads, and rays that reach back to the middle.
    float lip = crest(r, front, 0.026), bow = crest(r, front - 0.105, 0.062), inner = crest(r, front * 0.56, 0.022);
    float ray = pow(abs(cos(angle * 12.0 + seed * 6.28)), 10.0) * smoothstep(front * 0.2, front, r) * smoothstep(front + 0.09, front - 0.02, r);
    // Beads, every third one large.
    float bead = angle * 5.7296 + seed * 7.0, big = step(mod(floor(bead), 3.0), 0.5);
    float gem = abs(fract(bead) - 0.5) * 0.1745 * max(r, 0.2) + abs(r - front * 0.74) * 0.8;
    float beads = smoothstep(0.018 + 0.02 * big, 0.008 + 0.016 * big, gem);
    c = mix(one, prism((r - front) * 4.2 + angle * 0.159 + seed), clamp(bow - ray * 0.5, 0.0, 1.0));
    c = mix(c, two, clamp(lip * 0.75 + beads + inner * 0.6, 0.0, 1.0));
    a = lip * 1.2 + bow * 0.85 + ray * 0.75 + beads + inner; cover = 0.75;
  } else {
    // Star: gold rings drawn thin and exact on a swell of violet, needles of light standing out of them.
    vec3 gold = vec3(1.0, 0.62, 0.13), pale = vec3(1.0, 0.94, 0.74);
    float b1 = crest(r, front, 0.014), b2 = crest(r, front - 0.05, 0.007), b3 = crest(r, front * 0.6, 0.011);
    float glow = crest(r, front - 0.03, 0.075), swell = smoothstep(front * 0.25, front, r) * smoothstep(front + 0.01, front - 0.05, r);
    float needle = pow(abs(cos(angle * 4.0 + seed * 6.28)), 90.0) * crest(r, front, 0.13) + pow(abs(cos(angle * 16.0 + seed * 6.28)), 24.0) * crest(r, front - 0.02, 0.05) * 0.6;
    float mist = clouds(at * 7.0 + seed * 9.0);
    vec2 cell = floor(at * 38.0); float dust = step(0.9, hash(cell + seed)) * smoothstep(0.5, 0.1, length(fract(at * 38.0) - 0.5)) * swell;
    c = mix(one, two, smoothstep(0.35, 0.75, mist)); c = mix(c, gold, clamp(b1 + b2 + b3 + needle, 0.0, 1.0));
    c = mix(c, pale, clamp(b1 * 0.8 + needle * 0.7 + dust, 0.0, 1.0));
    a = b1 * 1.3 + b2 + b3 + needle + glow * 0.6 + swell * (0.25 + mist * 0.5) + dust; cover = 0.75;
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
  } else if (tier < 4.5) {
    // Sakura: a silk scarf in the wind, rose at the heart, its hem lit.
    float wind = 0.18 * sin(u * 9.0 - time * 5.0);
    float fold = 0.5 + 0.5 * sin((v + wind) * 6.0 + u * 7.0 - time * 3.0);
    c = mix(vec3(0.74, 0.05, 0.32), vec3(1.0, 0.36, 0.63), fold); c = mix(c, vec3(1.0, 0.84, 0.92), smoothstep(0.72, 1.0, fold) * 0.8);
    float hem = smoothstep(0.09, 0.0, abs(abs(v) - 0.84)), thread = smoothstep(0.07, 0.0, abs(v - wind * 3.0));
    c = mix(c, vec3(1.0, 0.95, 0.9), clamp(hem + thread * 0.6, 0.0, 1.0));
    a = clamp(smoothstep(0.0, 0.3, edge) * (0.55 + 0.35 * fold) + hem * 0.8, 0.0, 1.0) * pow(left, 0.7); cover = 0.8;
  } else if (tier < 5.5) {
    // A comet of molten gold: white at the heart, a breath of rainbow on its rim, two bright threads wound round it.
    float n = clouds(vec2(u * 7.0 - time * 1.6, v * 2.2 + sin(u * 8.0 - time * 3.0) * 0.4));
    float body = smoothstep(0.0, 0.75, edge + (n - 0.5) * 0.35);
    c = mix(vec3(0.85, 0.22, 0.0), vec3(1.0, 0.56, 0.06), smoothstep(0.2, 0.6, n + edge * 0.35));
    c = mix(c, vec3(1.0, 0.9, 0.55), smoothstep(0.55, 0.95, edge * 0.8 + (n - 0.5) * 0.7 + left * 0.15));
    c = mix(c, prism(u * 1.4 - time * 0.5 + v * 0.25), smoothstep(0.55, 0.2, edge) * 0.6);
    float weave = 0.6 * sin(u * 13.0 - time * 7.0);
    float strand = smoothstep(0.09, 0.0, abs(v - weave)) + smoothstep(0.09, 0.0, abs(v + weave));
    float dust = step(0.9, hash(floor(vec2(u * 60.0, v * 9.0)))) * edge;
    c = mix(c, vec3(1.0, 0.97, 0.86), clamp(strand + dust, 0.0, 1.0));
    a = clamp(body + strand * 0.6 * smoothstep(0.0, 0.2, edge), 0.0, 1.0) * pow(left, 0.7); cover = 0.8;
  } else {
    // Star: an arm of the galaxy between two threads of gold, brightest where it leaves the die.
    float sway = 0.16 * sin(u * 7.0 - time * 3.0);
    float n = clouds(vec2(u * 4.5 - time * 0.8, (v + sway) * 1.9));
    float silk = 0.5 + 0.5 * sin((v + sway) * 13.0 + n * 5.0);
    c = mix(vec3(0.035, 0.008, 0.2), vec3(0.3, 0.035, 0.86), smoothstep(0.22, 0.56, n + silk * 0.1));
    c = mix(c, vec3(0.74, 0.32, 1.0), smoothstep(0.52, 0.8, n + silk * 0.12 + left * 0.1));
    float heart = smoothstep(0.55, 0.0, abs(v + sway)) * smoothstep(0.45, 0.0, u); c = mix(c, vec3(1.0, 0.86, 1.0), heart * 0.75);
    float hem = smoothstep(0.075, 0.0, abs(abs(v) - 0.86)), halo = smoothstep(0.34, 0.0, abs(abs(v) - 0.86));
    float hair = smoothstep(0.05, 0.0, abs(v - 0.5 * sin(u * 5.0 - time * 4.0) - 0.1)) + smoothstep(0.05, 0.0, abs(v + 0.62 * sin(u * 4.0 - time * 3.0 + 1.0)));
    c = mix(c, vec3(1.0, 0.45, 0.05), halo * 0.75); c = mix(c, vec3(1.0, 0.86, 0.5), clamp(hem + hair * 0.8, 0.0, 1.0));
    float dust = step(0.9, hash(floor(vec2(u * 62.0, v * 9.0)))) * edge; c = mix(c, vec3(1.0), dust);
    a = clamp(smoothstep(0.0, 0.26, edge) * 0.9 + hem, 0.0, 1.0) * pow(left, 0.6); cover = 0.9;
  }
  ${FINISH}
}`;

const PILLAR_FRAGMENT = `
uniform float k; uniform float strong; uniform vec3 tint; varying vec2 at;
${NOISE}
void main() {
  float up = at.y, rise = smoothstep(0.0, 0.25, k), left = 1.0 - smoothstep(0.45, 1.0, k);
  float streak = 0.35 + 0.9 * noise(vec2(at.x * 26.0, up * 1.2 - k * 5.0));
  vec3 c = mix(vec3(1.0, 0.93, 0.7), tint, smoothstep(0.0, 0.5, up));
  float a = clamp(pow(max(0.0, 1.0 - up / max(rise, 0.01)), 1.4) * streak * left * strong, 0.0, 1.0), cover = 0.35;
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

interface Standing {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  at: THREE.Vector3;
  born: number;
}
/** The pictures stand on their light, a little above their lower edge. */
const standing = (): Standing => ({
  mesh: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5 - 84 / 1024, 0), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false })),
  at: new THREE.Vector3(),
  born: -1e9,
});

/** Columns of light over the resting dice. */
const PILLARS: Partial<Record<DieId, { wide: number; tall: number; strong: number; tints: [string, string] }>> = {
  sakura: { wide: 1.1, tall: 1.2, strong: 0.55, tints: ['#ff5fae', '#ff8fc8'] },
  genesis: { wide: 1, tall: 2.4, strong: 0.42, tints: ['#ffab1f', '#ffc966'] },
  star: { wide: 1.15, tall: 2.6, strong: 0.36, tints: ['#8a2bff', '#a24bff'] },
};

const flat = (fragment: string, uniforms: Record<string, unknown>, vertex = FLAT_VERTEX): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ ...BLEND, vertexShader: vertex, fragmentShader: fragment, uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])) });

/** A round light that fades evenly to nothing. */
function poolTexture(): THREE.Texture {
  const { c, ctx } = canvas(128);
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 8; i++) light.addColorStop(i / 8, `rgb(255 255 255 / ${((1 - i / 8) ** 1.8).toFixed(3)})`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return texture(c);
}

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
  private readonly rayMaps = new Map<DieId, THREE.Texture>();
  private burstAt = -1e9;
  private burstSize = 1;
  /** The game master's wings: two halves on one stand that turns to the camera. */
  private readonly wings = new THREE.Group();
  private readonly wingLook = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  /** Upright pictures behind the dice, standing on their lower edge: the Dynasty Star's blow of light and its crown. */
  private readonly impact = standing();
  private readonly crown = standing();
  private crownSize = 1;
  private impactSize = 1;
  /** Whether this throw has struck the table yet. */
  private struck = false;
  /** Light on the table around each resting die. */
  private readonly pools: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  /** Whether anything goes on around dice that lie still. */
  private readonly lively: boolean;
  private ring?: THREE.Texture;
  private wingsAt = -1e9;
  private wingsSize = 1;
  /** From the dice toward the camera. */
  private readonly eye = new THREE.Vector3(1, 0, 1);

  constructor(private readonly centre: THREE.Vector3, lively = true) {
    this.lively = lively;
    const square = new THREE.PlaneGeometry(2, 2);
    const lay = (mesh: THREE.Object3D, order: number) => {
      mesh.renderOrder = order;
      mesh.visible = false;
      this.group.add(mesh);
    };

    const soft = poolTexture();
    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(square, new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      mesh.rotation.x = -Math.PI / 2;
      lay(mesh, 0);
      this.pools.push(mesh);
    }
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

    for (let i = 0; i < 2; i++) {
      const tube = new THREE.CylinderGeometry(0.72, 0.5, 3, 28, 1, true).translate(0, 1.5, 0);
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(tube, flat(PILLAR_FRAGMENT, { k: 0, strong: 0.8, tint: new THREE.Color() }, 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'));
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
    lay(this.rays, -2);

    // Hinged at the shoulder, the lower left corner of the picture.
    const half = new THREE.PlaneGeometry(1, 1).translate(0.5 - 34 / 512, 0.5 - 112 / 512, 0);
    for (const side of [1, -1]) {
      const wing = new THREE.Mesh(half, this.wingLook);
      wing.scale.x = side;
      wing.renderOrder = -1;
      this.wings.add(wing);
    }
    lay(this.wings, -1);
    lay(this.impact.mesh, -1);
    lay(this.crown.mesh, 4);
    this.group.visible = false;
  }

  /** Paints what this kind needs; returns the pictures so the board can hand them to the graphics card early. */
  prepare(kind: DieId): THREE.Texture[] {
    if (LOOKS[kind].emblem !== 'none' && kind !== 'ivory' && !this.emblemMaps.has(kind)) {
      this.emblemMaps.set(kind, emblemTexture(kind));
      // Any map will do for building the shader.
      for (const { mesh } of this.emblems) mesh.material.map ??= this.emblemMaps.get(kind)!;
    }
    if ((kind === 'star' || kind === 'genesis') && !this.rayMaps.has(kind)) {
      this.rayMaps.set(kind, raysTexture(kind === 'genesis'));
      this.rays.material.map ??= this.rayMaps.get(kind)!;
    }
    if (kind === 'genesis') this.wingLook.map ??= wingTexture();
    if (kind === 'star') {
      this.impact.mesh.material.map ??= impactTexture();
      this.crown.mesh.material.map ??= crownTexture();
      this.ring ??= sealRing();
    }
    const more = [this.wingLook.map, this.impact.mesh.material.map, this.crown.mesh.material.map, this.ring];
    return [this.moteMesh.material.uniforms.sheet.value as THREE.Texture, ...this.emblemMaps.values(), ...this.rayMaps.values(), ...more.filter((map): map is THREE.Texture => !!map)];
  }

  /** This kind lies on the table now. */
  rest(kind: DieId): void {
    this.kind = kind;
    this.look = LOOKS[kind];
    if (this.look.idle && this.lively) this.wake();
  }

  /** The dice leave the hand. */
  throw(kind: DieId): void {
    this.prepare(kind);
    this.wake();
    this.kind = kind;
    this.look = LOOKS[kind];
    this.flying = true;
    this.struck = false;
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
    if (emblem === 'knocks' && power > 0.3) this.emblem(at, 0.42 + 0.1 * Math.min(4, tier) * power, 760);
    if (this.kind !== 'star' || power < 0.3) return;
    // The first blow is the great one, the later ones echo it.
    this.strike(at, this.struck ? 1.5 + power : 3.9);
    this.struck = true;
  }

  /** Both dice lie still. `strength` above 1 is for a double. */
  settle(spots: THREE.Vector3[], strength = 1): void {
    this.flying = false;
    const { finale, emblem, wave, tier } = this.look;
    if (!tier) return;
    this.wake();
    const under = UNDER[this.kind];
    if (under) this.seal(spots, under, EMBLEM_MS + 500);
    spots.forEach((spot, i) => {
      if (emblem !== 'none' && !under) this.emblem(spot, 0.62 + tier * 0.085, EMBLEM_MS, i ? -1 : 1);
      this.wave(spot, wave.far * 0.62, 0.9, 0);
      for (const f of finale)
        for (let n = this.few((f.count * strength) / 2); n > 0; n--) {
          const speed = out(f.up, f.out);
          // What would hide the numbers goes up behind the dice.
          if ((tier > 3 || f.shape === 'flame' || f.shape === 'smoke') && speed.x * this.eye.x + speed.z * this.eye.z > 0) speed.set(-speed.x, speed.y, -speed.z);
          // Started at the die's foot, all round it.
          const from = spot.clone().add(new THREE.Vector3(speed.x, 0, speed.z).setLength(0.34)).setY(WATER + 0.05);
          this.mote(f.shape, pick(f.colours), from, speed, f.life, f.size, f.fall);
        }
    });
    if (tier >= 3) for (let i = 0; i < Math.min(3, tier - 2); i++) this.wave(this.centre, wave.far * strength, 1, 90 + i * 150);
    if (this.kind === 'ice') this.freeze(spots);
    const light = PILLARS[this.kind];
    if (light) spots.forEach((spot, i) => {
      const { mesh } = this.pillars[i];
      this.pillars[i].born = performance.now();
      mesh.position.copy(spot).setY(0);
      mesh.scale.set(light.wide, light.tall, light.wide);
      mesh.material.uniforms.strong.value = light.strong;
      mesh.material.uniforms.tint.value.set(light.tints[i]);
    });
    if (this.kind === 'genesis') {
      this.burst(0.8);
      this.spread(strength > 1 ? 1.2 : 1);
    }
    if (this.kind === 'star') {
      this.burst(0.9);
      this.raise(1.9);
    }
  }

  /** One great emblem under both dice. */
  private seal(spots: THREE.Vector3[], size: number, life: number): void {
    const middle = spots[0].clone().lerp(spots[1], 0.5);
    this.emblem(middle, size, life);
    const e = this.emblems[this.next.emblem];
    if (this.kind !== 'star') return;
    // The crown has to stand the right way up for the player; only the ring around it turns.
    e.spin = 0;
    e.mesh.rotation.z = Math.atan2(this.eye.x, this.eye.z);
    this.emblem(middle, size, life);
    this.emblems[this.next.emblem].mesh.material.map = this.ring!;
  }

  /** Light and splinters thrown up where a die drops. */
  private strike(at: THREE.Vector3, size: number): void {
    this.impact.at.copy(at);
    this.impact.born = performance.now();
    this.impactSize = size;
  }

  /** The crown rises over the dice. */
  private raise(size: number): void {
    this.crown.at.copy(this.centre);
    this.crown.born = performance.now();
    this.crownSize = size;
  }

  /** Light from behind the dice. */
  private burst(size: number): void {
    this.rays.material.map = this.rayMaps.get(this.kind)!;
    this.burstAt = performance.now();
    this.burstSize = size;
  }

  /** The wings open behind the dice. */
  private spread(size: number): void {
    this.wingsAt = performance.now();
    this.wingsSize = size;
  }

  /** A double of the dearest dice. */
  supernova(): void {
    this.wake();
    const holy = this.kind === 'genesis';
    this.burst(1.35);
    if (holy) this.spread(1.55);
    else {
      this.strike(this.centre, 7.5);
      this.raise(3.1);
      this.seal([this.centre, this.centre], UNDER.star! * 1.35, 1_900);
    }
    for (let i = 0; i < 3; i++) this.wave(this.centre, this.look.wave.far * 1.7, 1, i * 170);
    const from = this.centre.clone().setY(1.2);
    const colours = this.look.shed.find((s) => s.shape === 'star')!.colours;
    for (let i = this.few(holy ? 380 : 460); i > 0; i--) {
      const v = new THREE.Vector3().randomDirection();
      v.y = Math.abs(v.y) + 0.2;
      this.mote(i % 3 ? 'star' : holy ? 'feather' : i % 2 ? 'crown' : 'glow', pick(colours), from, v.multiplyScalar(holy ? 2 + Math.random() * 4.4 : 3.5 + Math.random() * 6.5), 1_500, 0.36, 1.4);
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
    const upright = shape === 'flame' || shape === 'star' || shape === 'crown';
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
    w.life = 560 + Math.min(5, this.look.tier) * 90;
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
    // Ice and burnt crust lie still; the jade disc, the chart of stars and the sun turn.
    e.spin = way * (this.kind === 'star' || this.kind === 'genesis' ? 1.1 : this.kind === 'jade' ? 0.6 : this.kind === 'sakura' ? 0.35 : 0);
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
    const idle = this.lively && this.look.idle;
    if (idle && !this.flying) this.idle(idle, dice, now, dt);
    this.pools.forEach((pool, i) => {
      pool.visible = !!idle;
      if (!idle) return;
      const { x, y, z } = dice[i].position;
      const { colour, strong, size } = idle.pool;
      pool.position.set(x, WATER + 0.004 * (i + 1), z);
      // It fades as the die leaves the table, and breathes while it lies there.
      const near = clamp01(1.6 - y / 0.9);
      pool.scale.setScalar(size * (1 + (1 - near) * 0.7));
      pool.material.color.set(colour).multiplyScalar(strong * near * (0.84 + 0.16 * Math.sin(now / 620 + i)));
    });
    const busy = [this.drawTrails(now, camera), this.drawMotes(now, dt, pixels), this.drawChips(now, dt), this.drawFlats(now), this.drawEmblems(now, dt), this.drawSpikes(now), this.drawRays(now, camera), this.drawWings(now, camera), this.drawStanding(now, camera)];
    if (!this.flying && !idle && !busy.includes(true)) this.group.visible = false;
  }

  /** The quiet life around two dice that lie still. */
  private idle({ shed, orbit }: Idle, dice: readonly THREE.Object3D[], now: number, dt: number): void {
    dice.forEach(({ position: p, scale: { x: size } }, i) => {
      const due = (s: object, rate: number): number => {
        const owed = (this.owed[i].get(s) ?? 0) + rate * dt;
        this.owed[i].set(s, owed % 1);
        return Math.floor(owed);
      };
      if (!this.lite)
        for (const s of shed)
          for (let n = due(s, s.rate); n > 0; n--) {
            // Around the die, never over its number.
            const a = Math.random() * Math.PI * 2;
            const far = (s.above ? 0.45 + Math.random() * 0.4 : 0.4 + Math.random() * 0.12) * size;
            const from = new THREE.Vector3(p.x + Math.cos(a) * far, s.above ? p.y + (0.6 + Math.random() * 0.4) * size : WATER + 0.04 + Math.random() * 0.12, p.z + Math.sin(a) * far);
            const speed = s.shape === 'smoke' ? new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.12) : new THREE.Vector3((Math.random() - 0.5) * 0.16, s.above ? -0.05 : 0.1 + Math.random() * 0.16, (Math.random() - 0.5) * 0.16);
            this.mote(s.shape, pick(s.colours), from, speed, s.life, s.size * size, s.fall);
          }
      if (!orbit) return;
      // Two sparks on one tilted ring, each drawing a short tail.
      for (let n = due(orbit, this.lite ? 24 : 46); n > 0; n--)
        orbit.forEach((colour, k) => {
          const a = now / 760 + k * Math.PI + i * 1.3;
          this.mote('glow', colour, new THREE.Vector3(p.x + Math.cos(a) * 0.56 * size, p.y - 0.02 + Math.sin(a + 0.8) * 0.16 * size, p.z + Math.sin(a) * 0.56 * size), STILL, 620, 0.075 * size, 0);
        });
    });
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
        const spread = this.kind === 'ice' || this.kind === 'lava' ? 0.75 + age * 0.55 : 1 - age * 0.75;
        // The tail comes to a point from the first moment on.
        const w = width * spread * (this.look.tier > 3 ? Math.min(1, (samples.length - 1 - i) / 14) ** 0.7 : 1);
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
      const cover = m.shape === 'glow' ? 0.35 : m.shape === 'flame' || m.shape === 'star' || m.shape === 'crown' ? 0.7 : 1;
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
    this.rays.scale.setScalar((3 + (1 - (1 - Math.min(1, k * 3)) ** 3) * 11) * this.burstSize);
    // Dim enough for the wings and the crown to stand out against it.
    this.rays.material.opacity = Math.min(1, (1 - k) * 2.2) * 0.42;
    return true;
  }

  private drawStanding(now: number, camera: THREE.Camera): boolean {
    const view = camera.position.clone().sub(this.centre).normalize();
    const stand = ({ mesh, at }: Standing, size: number, back: number, up: number, opacity: number) => {
      mesh.position.copy(at).setY(up + view.y * back).addScaledVector(view, -back);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(size);
      mesh.material.opacity = opacity;
    };
    const hit = (now - this.impact.born) / IMPACT_MS;
    this.impact.mesh.visible = hit < 1;
    // Out in a flash, then it only thins.
    if (hit < 1) stand(this.impact, this.impactSize * (1 - 0.75 * (1 - clamp01(hit * 4.5)) ** 3), 0.35, 0.06, Math.min(1, (1 - hit) * 1.7));
    const age = now - this.crown.born;
    this.crown.mesh.visible = age < CROWN_MS;
    if (age < CROWN_MS) {
      const open = clamp01(age / 380) - 1;
      const grown = Math.max(0.01, 1 + 2.7 * open ** 3 + 1.7 * open ** 2);
      stand(this.crown, this.crownSize * grown, 0.8, 0.75 + (age / CROWN_MS) * 0.35, Math.min(1, age / 110) * clamp01((CROWN_MS - age) / 520));
    }
    return hit < 1 || age < CROWN_MS;
  }

  private drawWings(now: number, camera: THREE.Camera): boolean {
    const t = now - this.wingsAt;
    this.wings.visible = t < WINGS_MS;
    if (!this.wings.visible) return false;
    // Folded upward at first, thrown open a little too far, then one slow beat while they fade.
    const open = clamp01(t / 420) - 1;
    const spread = 1 + 2.7 * open ** 3 + 1.7 * open ** 2;
    const beat = Math.sin((t / WINGS_MS) * Math.PI * 2) * 0.09;
    const view = camera.position.clone().sub(this.centre).normalize();
    this.wings.position.copy(this.centre).setY(0.85).addScaledVector(view, -0.9);
    this.wings.quaternion.copy(camera.quaternion);
    this.wings.children.forEach((wing, i) => {
      const side = i ? -1 : 1;
      const size = (1.1 + 1.9 * spread) * this.wingsSize;
      wing.position.x = side * 0.18;
      wing.scale.set(side * size * (0.35 + 0.65 * spread), size, 1);
      wing.rotation.z = side * ((1 - spread) * 0.8 + beat);
    });
    this.wingLook.opacity = Math.min(1, t / 120) * clamp01((WINGS_MS - t) / 620);
    return true;
  }
}

/** Up and outward in any direction. */
function out(up: number, wide: number): THREE.Vector3 {
  const a = Math.random() * Math.PI * 2;
  const r = wide * (0.4 + Math.random() * 0.6);
  return new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random() * 0.8), Math.sin(a) * r);
}
