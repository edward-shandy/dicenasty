import * as THREE from 'three';
import { BOARD_SIZE, SEA_Y } from './layout';
import { lampLight, night } from './lights';
import { release } from './release';
import type { Mood } from './theme';

/**
 * The sea. One long swell crosses the whole scene: its phase is solved once over the sea bed, so crests bend
 * around islands (refraction), bunch up and grow in the shallows (shoaling), break where the water gets too
 * thin, and leave calm water in the lee of land. Wind waves come from a Phillips spectrum. Every wave obeys the
 * same dispersion relation, w^2 = g k tanh(k h), so long waves outrun short ones as they do at sea.
 * Colour is not painted by hand: light is absorbed on its way to the sand and back (Beer-Lambert), the surface
 * reflects the sky by Fresnel's law and focuses sunlight into caustics.
 */

/** World area covered by the baked sea fields, centred on the board. */
const EXTENT = 56;
const RES = 384;
const CELL = EXTENT / RES;
const OPEN_DEPTH = 3;
/** Gravity in world units (one unit is about eleven metres). */
export const GRAVITY = 0.9;
export { SEA_Y } from './layout';


const SWELL_LENGTH = 3.1;
const SWELL_AMP = 0.042;
const K0 = (Math.PI * 2) / SWELL_LENGTH;
const OMEGA = Math.sqrt(GRAVITY * K0);
/** Travels from the far left toward the near right of the screen. */
const DIR = new THREE.Vector2(0.42 + 0.9, 0.9 - 0.42).normalize();
/** Waves break once their height passes this share of the depth. */
const BREAK = 0.78;

/** The board stands on a rounded square: half its width, and the radius of its corners. */
export const BOARD_HALF = BOARD_SIZE / 2 + 0.62;
export const BOARD_ROUND = 0.86;

/** Wave number at depth h for the swell's fixed frequency (Eckart's approximation of the dispersion relation). */
function waveNumber(h: number): number {
  const a = (OMEGA * OMEGA) / GRAVITY;
  return a / Math.sqrt(Math.tanh(a * Math.max(h, 0.015)));
}

// ------------------------------------------------------------------ baked fields
interface Fields {
  depth: Float32Array;
  /** Swell phase minus that of the same swell in open water, so it stays small enough for half floats. */
  bend: Float32Array;
  amp: Float32Array;
  shade: Float32Array;
}
let fields: Fields | null = null;

const at = (i: number): number => (i + 0.5) * CELL - EXTENT / 2;

function sample(f: Float32Array, x: number, z: number): number {
  const u = THREE.MathUtils.clamp((x + EXTENT / 2) / CELL - 0.5, 0, RES - 1.001);
  const v = THREE.MathUtils.clamp((z + EXTENT / 2) / CELL - 0.5, 0, RES - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const k = j * RES + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + RES] * (1 - a) + f[k + RES + 1] * a) * b;
}

/** Solves |grad phase| = k(depth) by fast sweeping, then shoaling, shelter and the islands' shadows on the water. */
function bake(height: (x: number, z: number) => number, sun: THREE.Vector3): Fields {
  const n = RES * RES;
  const ground = new Float32Array(n);
  const depth = new Float32Array(n);
  const half = BOARD_HALF - BOARD_ROUND;
  for (let j = 0; j < RES; j++)
    for (let i = 0; i < RES; i++) {
      const x = at(i);
      const z = at(j);
      const land = height(x, z);
      const qx = Math.max(Math.abs(x) - half, 0);
      const qz = Math.max(Math.abs(z) - half, 0);
      const off = Math.max(0, Math.hypot(qx, qz) - BOARD_ROUND);
      // A sandy reef carries the board; its edge wanders so it reads as sea bed, not as an outline.
      const wander = Math.sin(x * 0.9 + 1.3 * Math.sin(z * 0.7)) * 0.28 + Math.sin(z * 1.7 + x * 0.6) * 0.14;
      const reef = 0.16 + Math.max(0, off - 0.25 + wander * Math.min(1, off)) * 0.62;
      const k = j * RES + i;
      ground[k] = off === 0 ? 0.55 : land;
      depth[k] = Math.min(OPEN_DEPTH, Math.max(-0.6, Math.min(land === -Infinity ? OPEN_DEPTH : -land, reef)));
    }

  const phase = new Float32Array(n).fill(1e9);
  const kh = new Float32Array(n);
  const dry = (k: number): boolean => ground[k] > 0.02;
  for (let k = 0; k < n; k++) kh[k] = waveNumber(depth[k]) * CELL;
  for (let i = 0; i < RES; i++) {
    for (const k of [i, i * RES]) phase[k] = K0 * (DIR.x * at(k % RES) + DIR.y * at(Math.floor(k / RES)));
  }
  for (let pass = 0; pass < 10; pass++) {
    const fx = pass & 1 ? -1 : 1;
    const fz = pass & 2 ? -1 : 1;
    for (let jj = 0; jj < RES; jj++) {
      const j = fz > 0 ? jj : RES - 1 - jj;
      for (let ii = 0; ii < RES; ii++) {
        const i = fx > 0 ? ii : RES - 1 - ii;
        const k = j * RES + i;
        if (i === 0 || j === 0 || dry(k)) continue;
        const a = Math.min(phase[k - 1], i < RES - 1 ? phase[k + 1] : 1e9);
        const b = Math.min(phase[k - RES], j < RES - 1 ? phase[k + RES] : 1e9);
        const f = kh[k];
        const gap = Math.abs(a - b);
        const t = gap >= f ? Math.min(a, b) + f : (a + b + Math.sqrt(2 * f * f - gap * gap)) / 2;
        if (t < phase[k]) phase[k] = t;
      }
    }
  }
  // Carry the phase a little way under the land, so filtering at the waterline stays clean.
  for (let pass = 0; pass < 6; pass++) {
    const src = phase.slice();
    for (let k = RES + 1; k < n - RES - 1; k++) {
      if (src[k] < 1e8) continue;
      let sum = 0;
      let c = 0;
      for (const o of [-1, 1, -RES, RES]) if (src[k + o] < 1e8) (sum += src[k + o] + kh[k] * 0.7), c++;
      if (c) phase[k] = sum / c;
    }
  }
  const bend = new Float32Array(n);
  for (let k = 0; k < n; k++) bend[k] = phase[k] > 1e8 ? 0 : phase[k] - K0 * (DIR.x * at(k % RES) + DIR.y * at(Math.floor(k / RES)));

  // Shelter: a real swell arrives from a fan of directions, so lee water calms gradually with distance.
  const S = 96;
  const lee = new Float32Array(S * S);
  const heading = Math.atan2(DIR.y, DIR.x);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S - 0.5) * EXTENT;
      const z = ((j + 0.5) / S - 0.5) * EXTENT;
      let open = 0;
      let total = 0;
      for (let r = -4; r <= 4; r++) {
        const w = Math.cos((r / 4.6) * (Math.PI / 2)) ** 2;
        const a = heading + r * 0.13;
        total += w;
        let clear = 1;
        for (let q = 0.3; q < 15; q += 0.42) {
          const u = Math.floor((x - Math.cos(a) * q + EXTENT / 2) / CELL);
          const v = Math.floor((z - Math.sin(a) * q + EXTENT / 2) / CELL);
          if (u < 0 || v < 0 || u >= RES || v >= RES) break;
          if (dry(v * RES + u)) {
            clear = 0;
            break;
          }
        }
        open += w * clear;
      }
      lee[j * S + i] = open / total;
    }
  const amp = new Float32Array(n);
  const shade = new Float32Array(n);
  const deepGroup = (0.5 * OMEGA) / K0;
  const flat = Math.hypot(sun.x, sun.z);
  for (let j = 0; j < RES; j++)
    for (let i = 0; i < RES; i++) {
      const k = j * RES + i;
      const h = Math.max(depth[k], 0.015);
      const kk = kh[k] / CELL;
      const group = 0.5 * (OMEGA / kk) * (1 + (2 * kk * h) / Math.sinh(Math.min(30, 2 * kk * h)));
      const u = THREE.MathUtils.clamp(((i + 0.5) / RES) * S - 0.5, 0, S - 1.001);
      const v = THREE.MathUtils.clamp(((j + 0.5) / RES) * S - 0.5, 0, S - 1.001);
      const a = Math.floor(u);
      const b = Math.floor(v);
      const l =
        (lee[b * S + a] * (1 - u + a) + lee[b * S + a + 1] * (u - a)) * (1 - v + b) + (lee[(b + 1) * S + a] * (1 - u + a) + lee[(b + 1) * S + a + 1] * (u - a)) * (v - b);
      amp[k] = SWELL_AMP * Math.sqrt(deepGroup / group) * (0.16 + 0.84 * l);
      let lit = 1;
      for (let q = 0.15; q < 4.2; q += 0.15) {
        const x = Math.floor(i + (sun.x / flat) * (q / CELL));
        const z = Math.floor(j + (sun.z / flat) * (q / CELL));
        if (x < 0 || z < 0 || x >= RES || z >= RES) break;
        const over = ground[z * RES + x] - q * (sun.y / flat);
        if (over > -0.05) lit = Math.min(lit, 1 - THREE.MathUtils.smoothstep(over, -0.05, 0.05 + q * 0.06));
      }
      shade[k] = lit;
    }
  return { depth, bend, amp, shade };
}

// ------------------------------------------------------------------ wind waves
interface Spectrum {
  length: number;
  waves: { x: number; z: number; a: number; w: number; p: number }[];
}

/** Picks waves that tile over `length` and shares out a target mean square slope by the Phillips spectrum. */
function spectrum(length: number, lo: number, hi: number, count: number, slope: number, wind: THREE.Vector2, seed: number, fall = 4): Spectrum {
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const step = (Math.PI * 2) / length;
  const longest = 1.1;
  const pool: { x: number; z: number; e: number; key: number }[] = [];
  for (let i = -hi; i <= hi; i++)
    for (let j = -hi; j <= hi; j++) {
      const r = Math.hypot(i, j);
      if (r < lo || r > hi) continue;
      const x = i * step;
      const z = j * step;
      const k = Math.hypot(x, z);
      const along = (x * wind.x + z * wind.y) / k;
      if (along < 0.05) continue;
      const e = (Math.exp(-1 / (k * longest) ** 2) / k ** fall) * along ** 2;
      pool.push({ x, z, e, key: rnd() ** (1 / (e * k * k)) });
    }
  pool.sort((a, b) => b.key - a.key);
  const waves = pool.slice(0, count).map(({ x, z, e }) => ({ x, z, a: Math.sqrt(e), w: Math.sqrt(GRAVITY * Math.hypot(x, z)), p: rnd() * Math.PI * 2 }));
  const mss = waves.reduce((m, q) => m + (q.a * q.a * (q.x * q.x + q.z * q.z)) / 2, 0);
  const gain = Math.sqrt(slope / mss);
  for (const q of waves) q.a *= gain;
  return { length, waves };
}
const WIND = new THREE.Vector2(DIR.x * 0.94 - DIR.y * 0.34, DIR.y * 0.94 + DIR.x * 0.34);
const CHOP = spectrum(9, 3, 15, 36, 0.006, WIND, 11);
const RIPPLE = spectrum(1.7, 2, 17, 40, 0.011, WIND, 23, 2.6);
/** The few biggest wind waves, for things that float. */
const BIG = [...CHOP.waves].sort((a, b) => b.a - a.a).slice(0, 7);

const SIZE = 256;
class WaveTile {
  readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: 4,
  });
  private readonly data: THREE.Vector4[];
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private readonly spec: Spectrum) {
    this.data = spec.waves.map((w) => new THREE.Vector4(w.x, w.z, w.a, 0));
    const m = new THREE.ShaderMaterial({
      uniforms: { uW: { value: this.data }, uL: { value: spec.length } },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vP; uniform float uL; void main() { vP = uv * uL; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform vec4 uW[${spec.waves.length}];
        void main() {
          vec4 o = vec4(0.0); // height, slope x, slope z, curvature
          for (int i = 0; i < ${spec.waves.length}; i++) {
            vec4 w = uW[i];
            float p = dot(w.xy, vP) - w.w; float c = cos(p), s = sin(p);
            o += w.z * vec4(c, -s * w.x, -s * w.y, -c * dot(w.xy, w.xy));
          }
          gl_FragColor = o;
        }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m));
  }

  /** Frees the texture on the graphics card and forgets the renderer; the next match fills it again. */
  release(): void {
    this.target.dispose();
    release(this.scene);
  }

  render(renderer: THREE.WebGLRenderer, t: number): void {
    this.spec.waves.forEach((w, i) => (this.data[i].w = (w.w * t - w.p) % (Math.PI * 2)));
    const keep = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(keep);
  }
}

// ------------------------------------------------------------------ shared optics
/** Foam lace: distance to the borders of drifting cells, two sizes, tiling. */
function foamTexture(): THREE.DataTexture {
  const N = 256;
  let s = 77;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const cells = (c: number): ((x: number, y: number) => number) => {
    const p = Array.from({ length: c * c }, () => [rnd(), rnd()]);
    return (x, y) => {
      const u = (x / N) * c;
      const v = (y / N) * c;
      let a = 9;
      let b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(u) + i;
          const cy = Math.floor(v) + j;
          const q = p[((cy + c) % c) * c + ((cx + c) % c)];
          const d = Math.hypot(cx + q[0] - u, cy + q[1] - v);
          if (d < a) (b = a), (a = d);
          else if (d < b) b = d;
        }
      return b - a;
    };
  };
  const big = cells(9);
  const small = cells(26);
  const tiny = cells(64);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4;
      const lace = Math.max(1 - big(x, y) * 2.6, (1 - small(x, y) * 2.4) * 0.8);
      data[k] = THREE.MathUtils.clamp(lace * 0.75 + (1 - tiny(x, y) * 1.6) * 0.3, 0, 1) * 255;
      data[k + 1] = THREE.MathUtils.clamp(1 - big(x, y) * 1.2, 0, 1) * 255;
      data[k + 3] = 255;
    }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const chop = new WaveTile(CHOP);
const ripple = new WaveTile(RIPPLE);
export const optics = {
  uTime: { value: 0 },
  uChop: { value: chop.target.texture },
  uRipple: { value: ripple.target.texture },
  uFoam: { value: foamTexture() },
  /** Toward the bright part of the sky that the sea mirrors back at the camera. */
  uGlint: { value: new THREE.Vector3(-0.35, 0.72, -0.6).normalize() },
  uGlintColor: { value: new THREE.Color('#fff2d6').multiplyScalar(2.2) },
  uSunColor: { value: new THREE.Color('#fff4e0') },
  /** Reflection looking straight down: 2% for water; higher at dusk, when a low sun lights the sky more than the sea bed. */
  uSheen: { value: 0.02 },
  uScatter: { value: new THREE.Color().setRGB(0.004, 0.155, 0.29) },
  uZenith: { value: new THREE.Color('#5fa4dc') },
  uHorizon: { value: new THREE.Color('#d9edf6') },
  uNight: night,
  uLamps: lampLight.map,
  uLampSize: lampLight.size,
};

const OPTICS = /* glsl */ `
  uniform float uTime; uniform sampler2D uChop; uniform sampler2D uRipple; uniform sampler2D uFoam;
  uniform vec3 uGlint; uniform vec3 uGlintColor; uniform vec3 uSunColor; uniform vec3 uScatter; uniform vec3 uZenith; uniform vec3 uHorizon;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  // Clear coastal water: red light is gone within a metre or two, blue travels furthest.
  const vec3 ABSORB = vec3(2.1, 0.27, 0.15);

  uniform float uNight; uniform sampler2D uLamps; uniform float uLampSize;
  uniform float uReef; uniform float uGlitter; uniform float uSheen;
  vec3 seaBed(vec2 p, float h) {
    #if defined(PLAIN)
      float n = texture2D(uFoam, p * 0.11).g * 0.7 + 0.1;
    #elif defined(LITE)
      float n = noise(p * 1.2);
    #else
      float n = noise(p * 0.9) * 0.6 + noise(p * 2.7) * 0.4;
    #endif
    vec3 sand = vec3(0.86, 0.80, 0.64) * (0.95 + 0.04 * n);
    sand *= 0.95 + 0.05 * sin(dot(p, vec2(9.0, 16.0)) + n * 7.0);
    if (h > 2.2) return sand;
    vec3 reef = vec3(0.24, 0.25, 0.14);
    return mix(sand, reef, smoothstep(0.52, 0.66, n) * smoothstep(0.12, 0.34, h) * uReef);
  }

  /** h depth, slope of the surface, curvature of the surface, lit = 0 in an island's shadow. */
  vec3 shadeWater(vec2 p, vec3 view, float h, vec2 slope, float curve, float crest, float lit, float foam) {
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    float cosv = max(dot(n, view), 0.02);
    float fresnel = uSheen + (1.0 - uSheen) * pow(1.0 - cosv, 5.0);
    // Looking down through the refracted ray at the sand, lit by sunlight the waves focused on the way in.
    vec3 bent = refract(-view, n, 0.75);
    float path = h / max(-bent.y, 0.35);
    vec2 q = p + bent.xz * min(path, 1.5);
    vec3 bed = seaBed(q, h);
    float focus = 1.0 / max(0.32, abs(1.0 + curve * min(h, 0.5) * 0.62)) - 1.0;
    float caustic = 1.0 + clamp(focus, -0.45, 1.9) * smoothstep(0.02, 0.15, h) * exp(-h * 1.3) * lit;
    vec3 down = exp(-ABSORB * h * 1.12);
    vec3 up = exp(-ABSORB * path);
    vec3 sun = uSunColor * mix(0.42, 1.0, lit);
    vec3 c = bed * sun * down * up * caustic;
    c += uScatter * mix(0.6, 1.0, lit) * (1.0 - exp(-ABSORB * (h + path) * 0.8 - 0.05));
    // Light leaking through the thin tops of the waves.
    c += vec3(0.01, 0.11, 0.09) * smoothstep(0.015, 0.1, crest) * lit * uSunColor;
    vec3 r = reflect(-view, n);
    vec3 sky = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.55));
    c = mix(c, sky, fresnel);
    // Sun glitter: a microfacet lobe around each resolved wavelet.
    vec3 m = normalize(uGlint + view);
    float d = max(dot(n, m), 0.001);
    float tan2 = (1.0 - d * d) / (d * d);
    #ifdef LITE
      float spark = texture2D(uFoam, p * 1.7 + slope).g * 0.7;
    #else
      float spark = smoothstep(0.35, 0.9, noise(p * 34.0 + slope * 26.0 + uTime * 0.7));
    #endif
    c += uGlintColor * exp(-tan2 / 0.0028) * (0.06 + 0.46 * spark) * uGlitter * lit;
    if (uNight > 0.0) {
      // Lamps on the shore light the water below them, and shine back in long broken streaks.
      vec4 near = texture2D(uLamps, p / uLampSize + 0.5);
      c += near.rgb * (bed * up * 0.34 + vec3(0.012, 0.03, 0.034)) * uNight;
      vec2 lean = r.xz / max(r.y, 0.3);
      float streak = texture2D(uLamps, (p + lean * 0.35) / uLampSize + 0.5).a + 0.7 * texture2D(uLamps, (p + lean * 0.75) / uLampSize + 0.5).a;
      c += vec3(1.0, 0.56, 0.2) * streak * 0.3 * uNight;
    }
    vec3 white = mix(vec3(0.62, 0.74, 0.84), vec3(0.97, 0.99, 1.0), mix(0.35, 1.0, lit)) * uSunColor;
    return mix(c, white, clamp(foam, 0.0, 1.0));
  }
`;

const BOATS = 4;
const boatPose = Array.from({ length: BOATS }, () => new THREE.Vector4(1e4, 1e4, 1, 0));
const boatMotion = Array.from({ length: BOATS }, () => new THREE.Vector4(0, 1, 0, 0));
/** Tells the sea where a hull is, so it can draw the Kelvin wake behind it. */
export function setWake(i: number, x: number, z: number, heading: number, speed: number, length: number, turn: number): void {
  if (i >= BOATS) return;
  boatPose[i].set(x, z, Math.cos(heading), Math.sin(heading));
  boatMotion[i].set(speed, length, turn, 0);
}

/** The set waves around the board (surf.ts): height, slope and foam in a texture `size` wide, and their height for things that float. */
const flat = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
flat.needsUpdate = true;
const surf = { map: { value: flat as THREE.Texture }, size: { value: 21 } };
let surfHeight: ((x: number, z: number) => number) | null = null;
export function setSurf(map: THREE.Texture | null, size = 1, height: ((x: number, z: number) => number) | null = null): void {
  surf.map.value = map ?? flat;
  surf.size.value = size;
  surfHeight = height;
}

const FIELD = /* glsl */ `
  uniform sampler2D uField; uniform vec2 uDir; uniform sampler2D uSurf; uniform float uSurfSize;
  vec4 surfAt(vec2 p) {
    vec2 q = p / uSurfSize + 0.5;
    vec2 e = step(abs(q - 0.5), vec2(0.495));
    return textureLod(uSurf, q, 0.0) * e.x * e.y;
  }
  const float K0 = ${K0.toFixed(5)}; const float OMEGA = ${OMEGA.toFixed(5)}; const float EXTENT = ${EXTENT.toFixed(1)};
  vec4 field(vec2 p) {
    vec2 uv = p / EXTENT + 0.5;
    vec4 f = textureLod(uField, uv, 0.0);
    vec2 e = smoothstep(vec2(0.5), vec2(0.44), abs(uv - 0.5));
    return mix(vec4(${OPEN_DEPTH.toFixed(1)}, 0.0, ${SWELL_AMP.toFixed(3)}, 1.0), f, e.x * e.y);
  }
  vec2 phaseGrad(vec2 p) {
    float e = ${(CELL * 1.5).toFixed(4)};
    vec2 g = vec2(field(p + vec2(e, 0.0)).g - field(p - vec2(e, 0.0)).g, field(p + vec2(0.0, e)).g - field(p - vec2(0.0, e)).g) / (2.0 * e);
    return uDir * K0 + clamp(g, -9.0, 9.0);
  }
`;

const vertex = /* glsl */ `
  uniform float uTime; uniform sampler2D uChop;
  varying vec2 vBase; varying vec3 vWorld; varying vec2 vGrad;
  ${FIELD}
  void main() {
    vec2 p = (modelMatrix * vec4(position, 1.0)).xz;
    vec4 f = field(p);
    float h = max(f.r, 0.02);
    vec2 g = phaseGrad(p);
    float k = max(length(g), 0.5);
    float a = min(f.b, ${(BREAK / 2).toFixed(3)} * h);
    float psi = dot(uDir, p) * K0 + f.g - OMEGA * uTime;
    // Second-order Stokes wave: peaked crests over long flat troughs, more so in the shallows.
    float th = tanh(min(k * h, 8.0));
    float a2 = min(k * a * a * (3.0 - th * th) / (4.0 * th * th * th), a * 0.42);
    float lee = f.b / ${SWELL_AMP.toFixed(3)};
    float y = a * cos(psi) + a2 * cos(2.0 * psi) + textureLod(uChop, p / ${CHOP.length.toFixed(1)}, 1.0).r * clamp(lee, 0.3, 1.0) * smoothstep(0.0, 0.35, h);
    y += surfAt(p).r;
    vec2 push = -g / k * a / max(th, 0.45) * sin(psi);
    vBase = p;
    vGrad = g;
    vWorld = vec3(p.x + push.x, ${SEA_Y.toFixed(2)} + y, p.y + push.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const fragment = /* glsl */ `
  varying vec2 vBase; varying vec3 vWorld; varying vec2 vGrad;
  uniform vec4 uBoat[${BOATS}]; uniform vec4 uMotion[${BOATS}];
  ${OPTICS}
  ${FIELD}

  /** Kelvin's ship wave pattern: xy = surface slope, z = foam. Both wave families, inside the 19.47 degree wedge. */
  vec3 wake(vec2 p, vec4 pose, vec4 move) {
    vec2 rel = p - pose.xy;
    float X = move.y * 0.42 - dot(rel, pose.zw);
    float Y = dot(rel, vec2(-pose.w, pose.z));
    float v = max(move.x, 0.12);
    Y += 0.5 * move.z / v * X * X;
    float y = abs(Y);
    if (X < 0.0 || X > 9.0 || y > X * 0.42 + 0.3) return vec3(0.0);
    vec3 o = vec3(0.0);
    #ifndef LITE
    float q = X * X - 8.0 * y * y;
    float edge = smoothstep(-0.02, 0.12, q / (X * X + 0.02));
    float k0 = ${GRAVITY.toFixed(2)} / (v * v);
    float root = sqrt(max(q, 0.0));
    float yy = max(y, 0.004);
    for (int i = 0; i < 2; i++) {
      float t = (-X + (i == 0 ? root : -root)) / (4.0 * yy);
      float sec = sqrt(1.0 + t * t);
      float k = k0 * sec * sec;
      float phase = k0 * sec * (X + yy * t);
      float a = (i == 0 ? 0.010 : 0.013) * move.y / sqrt(1.0 + X * 1.3) * exp(-X * 0.2 - k * 0.022) * edge;
      vec2 dir = vec2(1.0, t) / sec;
      o.xy += -a * k * sin(phase) * vec2(-dir.x * pose.z - dir.y * sign(Y) * pose.w, -dir.x * pose.w + dir.y * sign(Y) * pose.z);
    }
    #endif
    // Churned water straight behind the hull and foam peeling off the bow along the wedge.
    float trail = smoothstep(0.10 * move.y + X * 0.045, 0.02, y) * exp(-X * 0.42) * smoothstep(0.25 * move.y, 0.6 * move.y, X);
    float arm = exp(-pow((y - X * 0.3) / (0.03 + X * 0.03), 2.0)) * exp(-X * 1.1);
    o.z = (trail * 0.8 + arm * 0.7) * smoothstep(0.1, 0.35, v);
    return o;
  }

  void main() {
    vec2 p = vBase;
    vec4 f = field(p);
    float h = max(f.r + (vWorld.y - ${SEA_Y.toFixed(2)}) * 0.6, 0.0);
    float rest = max(f.r, 0.02);
    vec2 g = vGrad;
    float limit = ${(BREAK / 2).toFixed(3)} * rest;
    float a = min(f.b, limit);
    float psi = dot(uDir, p) * K0 + f.g - OMEGA * uTime;
    float th = tanh(min(length(g) * rest, 8.0));
    float a2 = min(length(g) * a * a * (3.0 - th * th) / (4.0 * th * th * th), a * 0.42);
    vec2 slope = -g * (a * sin(psi) + 2.0 * a2 * sin(2.0 * psi));
    vec4 wave = surfAt(p);
    slope = clamp(slope + wave.gb, -0.6, 0.6);

    float lee = clamp(f.b / ${SWELL_AMP.toFixed(3)}, 0.3, 1.0);
    // Gusts darken and roughen patches of sea ("cat's paws").
    #ifdef PLAIN
      float gust = 0.95;
    #else
      float gust = 0.65 + 0.7 * smoothstep(0.3, 0.75, noise(p * 0.22 - uDir * uTime * 0.12));
    #endif
    vec4 c1 = texture2D(uChop, p / ${CHOP.length.toFixed(1)});
    vec2 rp = mat2(0.86, -0.51, 0.51, 0.86) * p;
    vec4 c2 = texture2D(uRipple, rp / ${RIPPLE.length.toFixed(1)});
    vec2 s2 = vec2(0.86 * c2.g + 0.51 * c2.b, -0.51 * c2.g + 0.86 * c2.b) ;
    float shallow = smoothstep(0.0, 0.3, rest);
    slope += c1.gb * lee * shallow + s2 * gust * mix(0.45, 1.0, shallow);
    float curve = c1.a * lee + c2.a * 0.5;

    vec3 w = vec3(0.0);
    #ifndef PLAIN
      for (int i = 0; i < ${BOATS}; i++) w += wake(vWorld.xz, uBoat[i], uMotion[i]);
    #endif
    slope += w.xy;

    // Surf. The front of a broken wave is solid white; behind it the foam thins into lace and drains away.
    float broken = smoothstep(0.75, 1.5, f.b / max(limit, 0.001));
    float behind = fract(-psi / 6.28318);
    vec4 l1 = texture2D(uFoam, p * 0.42 + c1.gb * 0.12 - uDir * uTime * 0.018);
    float lace = l1.r * 0.72 + texture2D(uFoam, rp * 1.05 + s2 * 0.08).r * 0.28;
    float body = broken * (exp(-behind * 3.4) + smoothstep(0.93, 1.0, behind));
    float surf = smoothstep(1.0 - body * 1.05, 1.18 - body * 0.72, lace) * step(0.02, body);
    // Swash: a thin film running up the sand and back.
    float film = smoothstep(0.055, 0.0, h) * (0.45 + 0.55 * lace);
    // Whitecaps where wind waves steepen in the gusts.
    float cap = smoothstep(0.72, 1.35, -c1.a * lee * gust * 0.82 + dot(c1.gb, uDir) * -1.1) * smoothstep(0.35, 0.8, lace);
    float churn = smoothstep(1.0 - w.z, 1.35 - w.z * 0.9, lace + 0.12) * step(0.01, w.z);
    vec2 b = abs(p) - ${(BOARD_HALF - BOARD_ROUND).toFixed(3)};
    float off = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - ${BOARD_ROUND.toFixed(3)};
    float rim = off > -0.05 ? smoothstep(0.24 + 0.1 * cos(psi), 0.0, off) * (0.35 + 0.6 * lace) : 0.0;
    // White water of the set waves: solid where they break, then lace that drifts and drains away.
    float wash = smoothstep(1.0 - wave.a * 1.05, 1.22 - wave.a * 0.72, lace + 0.08) * step(0.02, wave.a);
    float foam = max(max(max(surf * 0.95, film * 0.85), wash * 0.92), max(max(cap * 0.75, churn), rim * 0.8));

    vec3 view = normalize(cameraPosition - vWorld);
    vec3 c = shadeWater(p, view, h, slope, curve, (vWorld.y - ${SEA_Y.toFixed(2)}) * shallow, f.a, foam);
    c = mix(c, mix(uHorizon, uZenith, 0.45), smoothstep(26.0, 75.0, length(vWorld.xz)) * 0.6);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

interface SeaLight {
  sheen: number;
  scatter: [number, number, number];
  zenith: string;
  horizon: string;
  sun: string;
  glint: string;
  shine: number;
  from: [number, number, number];
}
const SEA_LIGHT: Record<Mood, SeaLight> = {
  day: { sheen: 0.02, scatter: [0.004, 0.155, 0.29], zenith: '#5fa4dc', horizon: '#d9edf6', sun: '#fff4e0', glint: '#fff2d6', shine: 2.2, from: [-0.35, 0.72, -0.6] },
  sunset: { sheen: 0.085, scatter: [0.03, 0.085, 0.2], zenith: '#a58ad0', horizon: '#ffb877', sun: '#ffc69a', glint: '#ffa04a', shine: 5, from: [-0.45, 0.5, -0.74] },
  night: { sheen: 0.045, scatter: [0.003, 0.028, 0.082], zenith: '#1a2f6b', horizon: '#4964a8', sun: '#5f80c4', glint: '#cfdcff', shine: 2.6, from: [-0.35, 0.62, -0.7] },
};

export interface Water {
  mesh: THREE.Mesh;
  /** The pool in the middle of the board: the same water, sheltered and shallow. */
  lagoon: THREE.Mesh;
  update: (t: number, renderer: THREE.WebGLRenderer) => void;
  /** Bakes the sea fields from a land-height function (world x, z to height above sea level, -Infinity for open sea). */
  setLand: (height: (x: number, z: number) => number, sun: THREE.Vector3) => void;
  setMood: (mood: Mood) => void;
  /** 0 is the full sea. 1 has a coarser mesh, simpler shading and boat wakes of foam only; 2 has no wakes or gusts either. */
  setDetail: (less: 0 | 1 | 2) => void;
  dispose: () => void;
}

export function createWater(poolSize: number): Water {
  const half = new Uint16Array(RES * RES * 4);
  const tex = new THREE.DataTexture(half, RES, RES, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;

  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { ...optics, uReef: { value: 0.36 }, uGlitter: { value: 1 }, uField: { value: tex }, uDir: { value: DIR }, uBoat: { value: boatPose }, uMotion: { value: boatMotion }, uSurf: surf.map, uSurfSize: surf.size },
  });
  // Fine cells around the board, stretching out to the horizon.
  const grid = (n: number): THREE.PlaneGeometry => {
    const geo = new THREE.PlaneGeometry(2, 2, n, n);
    const pos = geo.attributes.position;
    const warp = (u: number): number => u * 17.5 + Math.sign(u) * Math.abs(u) ** 6 * 72;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, warp(pos.getX(i)), warp(pos.getY(i)), 0);
    return geo;
  };
  const mesh = new THREE.Mesh(grid(200), material);
  mesh.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  mesh.position.y = SEA_Y;
  mesh.frustumCulled = false;

  const pool = new THREE.ShaderMaterial({
    uniforms: { ...optics, uReef: { value: 0.08 }, uGlitter: { value: 0.22 }, uHalf: { value: poolSize / 2 } },
    vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vWorld; uniform float uHalf;
      ${OPTICS}
      void main() {
        vec2 p = vWorld.xz;
        float edge = uHalf - max(abs(p.x), abs(p.y));
        float h = 0.12 + 0.42 * smoothstep(0.0, 1.9, edge + (noise(p * 1.1) - 0.5) * 0.9) + 0.09 * noise(p * 0.8 + 3.0);
        vec4 c1 = texture2D(uChop, p / 6.5);
        vec4 c2 = texture2D(uRipple, p.yx / 2.0);
        vec2 slope = c1.gb * 0.3 + c2.bg * 0.3;
        float lace = texture2D(uFoam, p * 0.5 + slope * 0.2).r;
        float lap = smoothstep(0.13 + 0.05 * sin(uTime * 1.1 + p.x * 1.3 + p.y), 0.0, edge) * (0.4 + 0.6 * lace);
        vec3 c = shadeWater(p, normalize(cameraPosition - vWorld), h, slope, c1.a * 0.62 + c2.a * 0.3, 0.0, 1.0, lap * 0.7);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(poolSize, poolSize), pool);
  lagoon.rotation.x = -Math.PI / 2;
  lagoon.position.y = 0.005;

  let less = 0;
  let frame = 0;
  return {
    mesh,
    lagoon,
    update: (t, renderer) => {
      optics.uTime.value = t;
      // Each frame redraws both wave textures, or one of the two in turn on slow devices.
      frame++;
      if (!less || frame % 2) chop.render(renderer, t);
      if (!less || frame % 2 === 0) ripple.render(renderer, t);
    },
    dispose: () => {
      chop.release();
      ripple.release();
    },
    setDetail: (next) => {
      if (less === next) return;
      if (!less !== !next) {
        mesh.geometry.dispose();
        mesh.geometry = grid(next ? 110 : 200);
      }
      less = next;
      for (const m of [material, pool]) {
        m.defines = { ...(less > 0 && { LITE: '' }), ...(less > 1 && { PLAIN: '' }) };
        m.needsUpdate = true;
      }
    },
    setMood: (mood) => {
      // Every value every time: the next match may be at another hour.
      const L = SEA_LIGHT[mood];
      optics.uSheen.value = L.sheen;
      optics.uScatter.value.setRGB(...L.scatter);
      optics.uZenith.value.set(L.zenith);
      optics.uHorizon.value.set(L.horizon);
      optics.uSunColor.value.set(L.sun);
      optics.uGlintColor.value.set(L.glint).multiplyScalar(L.shine);
      optics.uGlint.value.set(...L.from).normalize();
    },
    setLand: (height, sun) => {
      fields = bake(height, sun);
      for (let k = 0; k < RES * RES; k++) {
        half[k * 4] = THREE.DataUtils.toHalfFloat(fields.depth[k]);
        half[k * 4 + 1] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(fields.bend[k], -500, 500));
        half[k * 4 + 2] = THREE.DataUtils.toHalfFloat(fields.amp[k]);
        half[k * 4 + 3] = THREE.DataUtils.toHalfFloat(fields.shade[k]);
      }
      tex.needsUpdate = true;
    },
  };
}

/** Still-water depth and the everyday swell at a point, for the waves that meet the board. */
export function seaAt(x: number, z: number): { depth: number; amp: number; phase: number; dx: number; dz: number } {
  if (!fields) return { depth: OPEN_DEPTH, amp: 0, phase: 0, dx: DIR.x, dz: DIR.y };
  const depth = sample(fields.depth, x, z);
  return { depth, amp: Math.min(sample(fields.amp, x, z), (BREAK / 2) * Math.max(depth, 0)), phase: K0 * (DIR.x * x + DIR.y * z) + sample(fields.bend, x, z), dx: DIR.x, dz: DIR.y };
}
export const SWELL_SPEED = OMEGA;
export const SWELL_DIR = DIR;

/** Height of the drawn surface above still water, for everything that floats. */
export function waveHeight(x: number, z: number, t: number): number {
  let y = 0;
  let lee = 1;
  if (fields) {
    const h = Math.max(sample(fields.depth, x, z), 0.02);
    const swell = sample(fields.amp, x, z);
    lee = THREE.MathUtils.clamp(swell / SWELL_AMP, 0.3, 1);
    y = Math.min(swell, (BREAK / 2) * h) * Math.cos(K0 * (DIR.x * x + DIR.y * z) + sample(fields.bend, x, z) - OMEGA * t);
  }
  if (surfHeight) y += surfHeight(x, z);
  for (const w of BIG) y += w.a * lee * Math.cos(w.x * x + w.z * z - w.w * t + w.p);
  return y;
}
