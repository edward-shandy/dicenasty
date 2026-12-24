import * as THREE from 'three';
import { finishDownload } from './downloads';
import { loadGLB, modelUrl } from './loader';
import { lampLight, night } from './lights';
import type { Mood, Theme } from './theme';

/** Models built in Blender by tools/blender/world: shared props, plus `<theme>`, `<theme>_a` and `<theme>_b` islands. */
export const WONDERS = ['pyramids', 'machu-picchu', 'great-wall', 'moai'] as const;
/** What stands on START, Stranded Island, Grand Festival and Jet Travel. */
export const CORNERS = ['corner-start', 'corner-island', 'corner-festival', 'corner-jet'] as const;
const PROPS = ['gondola', 'balloon', 'plane', 'cruise', 'yacht', 'dolphin', 'cloud', 'gull', 'frame', ...CORNERS, ...WONDERS] as const;
type IslandName = Theme | `${Theme}_a` | `${Theme}_b`;
type PropName = (typeof PROPS)[number];

interface HeightMap {
  half: number;
  n: number;
  h: number[];
}

const models = new Map<string, THREE.Group>();
const heights = new Map<IslandName, HeightMap>();
const time = { value: 0 };
/** Seconds since the board opened, shared with everything that moves in a shader. */
export const worldTime = time;

/** Tiling height maps shared by every surface: R rock (cracks and strata), G grass, B plaster and wood grain. */
function detailTexture(): THREE.DataTexture {
  const N = 256;
  const rnd = mulberry(11);
  const layer = (fx: number, fy: number): ((x: number, y: number) => number) => {
    const g = Float32Array.from({ length: fx * fy }, () => rnd());
    return (x, y) => {
      const u = (x / N) * fx;
      const v = (y / N) * fy;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = u - i;
      const b = v - j;
      const sa = a * a * (3 - 2 * a);
      const sb = b * b * (3 - 2 * b);
      const at = (p: number, q: number): number => g[(q % fy) * fx + (p % fx)];
      return (at(i, j) * (1 - sa) + at(i + 1, j) * sa) * (1 - sb) + (at(i, j + 1) * (1 - sa) + at(i + 1, j + 1) * sa) * sb;
    };
  };
  const rock = [layer(5, 7), layer(9, 15), layer(19, 31), layer(41, 67), layer(96, 110)];
  const strata = [layer(3, 22), layer(5, 47)];
  const grass = [layer(90, 26), layer(128, 40), layer(14, 14)];
  const grain = [layer(8, 8), layer(24, 90), layer(120, 128)];
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let r = 0;
      let w = 0.5;
      for (const f of rock) {
        r += (1 - Math.abs(f(x, y) * 2 - 1)) ** 1.6 * w;
        w *= 0.58;
      }
      const k = (y * N + x) * 4;
      data[k] = Math.min(255, (r * 0.62 + strata[0](x, y) * 0.22 + strata[1](x, y) * 0.14) * 235);
      data[k + 1] = (grass[0](x, y) * 0.45 + grass[1](x, y) * 0.35 + grass[2](x, y) * 0.2) * 255;
      data[k + 2] = (grain[0](x, y) * 0.3 + grain[1](x, y) * 0.3 + grain[2](x, y) * 0.4) * 255;
      data[k + 3] = 255;
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function mulberry(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The leaf atlas (4 x 2 cells): broadleaf spray, blossom, needles, palm frond, grass, fern. Grey values tint with the vertex colour. */
function leafAtlas(): THREE.CanvasTexture {
  const C = 256;
  const canvas = document.createElement('canvas');
  canvas.width = C * 4;
  canvas.height = C * 2;
  const g = canvas.getContext('2d')!;
  const rnd = mulberry(5);
  const grey = (v: number): string => `rgb(${Math.min(255, v * 255)},${Math.min(255, v * 255)},${Math.min(255, v * 255)})`;
  const leaf = (x: number, y: number, a: number, L: number, w: number, v: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const shade = g.createLinearGradient(-w, 0, w, 0);
    shade.addColorStop(0, grey(v * 0.8));
    shade.addColorStop(0.49, grey(v * 0.95));
    shade.addColorStop(0.52, grey(v * 1.15));
    shade.addColorStop(1, grey(v));
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(w, -L * 0.25, w * 0.8, -L * 0.7, 0, -L);
    g.bezierCurveTo(-w * 0.8, -L * 0.7, -w, -L * 0.25, 0, 0);
    g.fill();
    g.strokeStyle = grey(v * 0.68);
    g.lineWidth = Math.max(1, w * 0.1);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -L * 0.85);
    g.stroke();
    g.restore();
  };
  const cell = (i: number, draw: () => void): void => {
    g.save();
    g.beginPath();
    g.rect((i % 4) * C, Math.floor(i / 4) * C, C, C);
    g.clip();
    g.translate((i % 4) * C, Math.floor(i / 4) * C);
    draw();
    g.restore();
  };
  cell(0, () => {
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const a = i * 2.4;
      const d = 88 * Math.sqrt(1 - t);
      leaf(128 + Math.cos(a) * d * 0.8, 128 + Math.sin(a) * d * 0.8, a + Math.PI / 2 + (rnd() - 0.5) * 1.1, 46 + rnd() * 16, 15 + rnd() * 5, 0.56 + t * 0.34 + rnd() * 0.14);
    }
  });
  cell(1, () => {
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4;
      const d = 92 * Math.sqrt(1 - i / 30);
      const x = 128 + Math.cos(a) * d;
      const y = 128 + Math.sin(a) * d;
      const v = 0.72 + (i / 30) * 0.24 + rnd() * 0.06;
      const spin = rnd() * 6;
      for (let p = 0; p < 5; p++) {
        const q = spin + (p / 5) * Math.PI * 2;
        g.fillStyle = grey(v * (0.92 + rnd() * 0.12));
        g.beginPath();
        g.ellipse(x + Math.cos(q) * 13, y + Math.sin(q) * 13, 14, 10, q, 0, 7);
        g.fill();
      }
      g.fillStyle = grey(v * 0.66);
      g.beginPath();
      g.arc(x, y, 5, 0, 7);
      g.fill();
    }
  });
  cell(2, () => {
    // A bough: rows of needles on both sides of twigs, base at the bottom.
    const twig = (x: number, y: number, a: number, L: number, v: number): void => {
      for (let i = 0; i < L / 3.2; i++) {
        const t = i / (L / 3.2);
        const px = x + Math.sin(a) * L * t;
        const py = y - Math.cos(a) * L * t;
        for (const s of [-1, 1]) {
          const q = a + s * (0.95 - t * 0.4) + (rnd() - 0.5) * 0.3;
          const n = 25 * (1 - t * 0.5);
          g.strokeStyle = grey(v * (0.7 + rnd() * 0.45));
          g.lineWidth = 4.6;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.sin(q) * n, py - Math.cos(q) * n);
          g.stroke();
        }
      }
    };
    g.lineCap = 'round';
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) twig(128, 235 - k * 34, s * (1.12 - k * 0.1), 108 - k * 13, 0.66 + k * 0.05);
    twig(128, 252, 0, 232, 0.92);
  });
  cell(3, () => {
    for (let i = 0; i < 54; i++) {
      const t = i / 54;
      const y = 250 - t * 235;
      const L = 124 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.72)) ** 0.6;
      for (const s of [-1, 1]) leaf(128, y, s * (1.32 - t * 0.75), L, 5.4, 0.68 + (i % 3) * 0.1 + rnd() * 0.1);
    }
    g.strokeStyle = grey(1);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(128, 256);
    g.lineTo(128, 14);
    g.stroke();
  });
  cell(4, () => {
    for (let i = 0; i < 44; i++) {
      const x = 22 + rnd() * 212;
      const lean = (x - 128) / 128 + (rnd() - 0.5) * 0.7;
      const h = 110 + rnd() * 130;
      const w = 7 + rnd() * 5;
      g.fillStyle = grey(0.6 + rnd() * 0.4);
      g.beginPath();
      g.moveTo(x - w, 256);
      g.quadraticCurveTo(x + lean * 14 - w * 0.4, 256 - h * 0.6, x + lean * 62, 256 - h);
      g.quadraticCurveTo(x + lean * 20 + w * 0.8, 256 - h * 0.5, x + w, 256);
      g.fill();
    }
  });
  cell(5, () => {
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      for (const s of [-1, 1]) leaf(128, 246 - t * 215, s * (1.25 - t * 0.5), 112 * (1 - t) ** 0.7 + 14, 9, 0.7 + (i % 2) * 0.14 + rnd() * 0.08);
    }
  });
  // Spread the leaf colour into the empty texels so mipmaps do not fade to black at the edges.
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  const out = new Uint8Array(img.data);
  for (let i = 0; i < out.length; i += 4) if (out[i + 3] < 8) out[i] = out[i + 1] = out[i + 2] = 175;
  const t = new THREE.DataTexture(out, canvas.width, canvas.height, THREE.RGBAFormat) as unknown as THREE.CanvasTexture;
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const detail = { value: null as THREE.Texture | null };

/** Surface detail per material kind; each sets `bump` (height in world units), and may tint the colour. */
const SURFACE: Record<string, string> = {
  ground: `
    vec3 c0 = diffuseColor.rgb;
    float green = smoothstep(0.02, 0.16, c0.g - max(c0.r, c0.b * 1.1));
    float watery = smoothstep(0.0, 0.1, c0.b - c0.r) * smoothstep(0.22, 0.4, c0.g) * step(0.04, vLocal.y);
    float snow = smoothstep(0.55, 0.8, min(c0.r, c0.b));
    float steep = 1.0 - smoothstep(0.55, 0.85, vN.y);
    float sandy = (1.0 - green) * (1.0 - steep) * (1.0 - snow) * (1.0 - watery);
    float cliff = steep * (1.0 - snow * 0.7) * (1.0 - watery);
    float far = 1.0 - smoothstep(0.02, 0.09, fwidth(vLocal.x) + fwidth(vLocal.z));
    vec3 d1 = tri(vLocal * 0.85);
    vec3 d2 = tri(vLocal * 2.6);
    float rocky = d1.r * 0.65 + d2.r * 0.35;
    float blades = d2.g * 0.6 + tri(vLocal * 5.3).g * 0.4;
    c0 *= mix(1.0, 0.5 + rocky * 1.02, cliff * (1.0 - green * 0.55));
    c0 *= mix(1.0, 0.6 + blades * 0.8, green * (1.0 - watery));
    c0 = mix(c0, c0 * vec3(1.12, 1.06, 0.7), green * smoothstep(0.45, 0.75, d1.b) * 0.55);
    c0 *= mix(1.0, 0.87 + d2.b * 0.26, sandy);
    // Flooded paddies mirror the sky between rows of young rice.
    c0 = mix(c0, mix(vec3(0.33, 0.62, 0.72), vec3(0.72, 0.9, 0.95), d1.b), watery * 0.7);
    diffuseColor.rgb = c0;
    bump = (rocky * 0.075 * cliff + blades * 0.02 * green * (1.0 - watery) + d2.b * 0.007 * sandy + d1.b * 0.012 * snow) * far;
    gloss = watery;`,
  matte: `
    float grain = tri(vLocal * 3.2).b;
    diffuseColor.rgb *= 0.84 + grain * 0.32;
    bump = grain * 0.004;`,
  roof: `
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), vN) + vec3(1e-5, 0.0, 0.0));
    vec3 down = cross(across, vN);
    float ru = dot(vLocal, across);
    float rv = dot(vLocal, down);
    float thatch = step(0.5, vColor.a);
    // Tiles: overlapping rows of rounded pans, every other row shifted by half a tile.
    float row = floor(rv / 0.036);
    float inRow = fract(rv / 0.036);
    float tu = ru / 0.03 + mod(row, 2.0) * 0.5;
    float barrel = sqrt(max(0.0, 1.0 - pow(abs(fract(tu) * 2.0 - 1.0), 2.4)));
    float tone = h31(vec3(floor(tu), row, 3.0));
    float seen = 1.0 - smoothstep(0.35, 1.1, max(fwidth(tu), fwidth(rv / 0.036)));
    float edge = smoothstep(0.0, 0.16, inRow) * smoothstep(0.0, 0.3, barrel);
    vec3 tiled = diffuseColor.rgb * mix(0.92, (0.5 + 0.55 * edge) * (0.82 + tone * 0.34), seen);
    // Thatch: long straw strokes, cut into thick overlapping courses.
    float straw = texture2D(uDetail, vec2(ru * 5.5, rv * 0.55)).b * 0.6 + texture2D(uDetail, vec2(ru * 13.0, rv * 0.9)).g * 0.4;
    float course = fract(rv / 0.075 + straw * 0.2);
    vec3 strawy = diffuseColor.rgb * (0.45 + straw * 1.1) * (0.62 + 0.45 * smoothstep(0.0, 0.22, course));
    diffuseColor.rgb = mix(tiled, strawy, thatch);
    bump = mix((barrel * 0.011 + inRow * 0.009) * seen, straw * 0.02 + course * 0.006, thatch);`,
  gloss: '',
  leaf: `
    // The atlas is mid grey: lift it back to the painted colour, richer in the light.
    diffuseColor.rgb *= 1.75;
    // The vertex alpha is the sway weight, not opacity.
    diffuseColor.a = texture2D(map, vMapUv).a;`,
};

/** Adds sway (driven by the vertex colour's alpha), relief and colour detail, and lit windows at night. */
function patch(m: THREE.MeshStandardMaterial, name: string): void {
  const still = name === 'gloss' || name === 'roof';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uNight = night;
    shader.uniforms.uLamps = lampLight.map;
    shader.uniforms.uLampSize = lampLight.size;
    detail.value ??= detailTexture();
    shader.uniforms.uDetail = detail;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vLocal;\nvarying vec3 vN;\nvarying vec2 vPlace;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocal = position;
        vN = normalize(normal);
        ${still ? '' : `float gust = sin(uTime * 1.7 + position.x * 1.9 + position.z * 1.3) + 0.45 * sin(uTime * 3.9 + position.x * 5.1);
        transformed.x += gust * color.a * 0.022;
        transformed.z += gust * color.a * 0.012;
        transformed.y -= abs(gust) * color.a * 0.004;`}
        vec4 place = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        vPlace = (modelMatrix * place).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLocal;
        varying vec3 vN;
        varying vec2 vPlace;
        uniform float uNight;
        uniform sampler2D uLamps;
        uniform float uLampSize;
        uniform sampler2D uDetail;
        float h31(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        vec3 tri(vec3 p) {
          vec3 w = pow(abs(vN), vec3(4.0));
          w /= w.x + w.y + w.z;
          return texture2D(uDetail, p.zy).rgb * w.x + texture2D(uDetail, p.xz).rgb * w.y + texture2D(uDetail, p.xy).rgb * w.z;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float bump = 0.0;
        float gloss = 0.0;
        ${SURFACE[name] ?? ''}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, gloss);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          SURFACE[name] && name !== 'leaf'
            ? `{
          vec3 q = -vViewPosition;
          vec3 sx = dFdx(q), sy = dFdy(q);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
          normal = normalize(abs(det) * normal - grad * 1.35);
        }`
            : ''
        }`,
      );
    // Lamp light falls on whatever stands near a lamp.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `if (uNight > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLamps, vPlace / uLampSize + 0.5).rgb * uNight * 0.72;
      #include <emissivemap_fragment>`,
    );
    if (name === 'gloss')
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `// Most panes light up after dark, in slightly different warm tones.
        float lit = step(0.95, vColor.a) * step(0.22, h31(floor(vLocal * 9.0) + 3.0));
        totalEmissiveRadiance += mix(vec3(1.0, 0.62, 0.2), vec3(1.0, 0.8, 0.42), h31(floor(vLocal * 9.0))) * lit * uNight;`,
      );
    if (name === 'leaf')
      shader.fragmentShader = shader.fragmentShader
        // Leaves are shaded by the shape of the whole crown, so the back of a card keeps its normal.
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        // Thin mipmaps lose coverage; widen the cut so distant crowns stay full.
        .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.32) discard;\ndiffuseColor.a = 1.0;');
  };
  m.customProgramCacheKey = () => `world-${name}`;
}

const shared: Record<string, THREE.MeshStandardMaterial> = {};
function material(name: string): THREE.MeshStandardMaterial {
  if (shared[name]) return shared[name];
  const [roughness, metalness, env] = ({ matte: [0.88, 0, 0.5], gloss: [0.16, 0, 1.6], gold: [0.3, 0.85, 2.2], glow: [0.6, 0, 0], ground: [0.96, 0, 0.45], leaf: [0.72, 0, 0.5], roof: [0.78, 0, 0.6] } as Record<string, number[]>)[name];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, envMapIntensity: env, side: name === 'matte' || name === 'leaf' ? THREE.DoubleSide : THREE.FrontSide });
  m.name = name;
  if (name === 'leaf') {
    m.map = leafAtlas();
    m.alphaTest = 0.32;
  }
  if (name === 'glow') m.color.set('#404040');
  if (name === 'glow') {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.uniforms.uNight = night;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uNight;\nvarying vec3 vLocal;')
        // White things of this kind are water and steam, which dim with the daylight; flames don't.
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb * mix(1.0, step(vColor.b * 1.6, vColor.r), min(uNight, 1.0) * 0.72) * (0.86 + 0.16 * sin(vLocal.y * 30.0 + uTime * 2.4) * sin(vLocal.x * 17.0 - uTime));');
    };
  } else patch(m, name);
  return (shared[name] = m);
}

const paints = new Map<string, THREE.MeshStandardMaterial>();
/** Glossy paint for the parts a match colours itself: the board's lacquer and an owner's marks on a Wonder. */
export function paint(root: THREE.Object3D, part: string, color: string): void {
  let m = paints.get(color);
  if (!m) paints.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.24, envMapIntensity: 1.5, side: THREE.DoubleSide })));
  root.getObjectByName(part)?.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = m;
  });
}

const islandsOf = (theme: Theme): IslandName[] => [theme, `${theme}_a`, `${theme}_b`];

/** The packed models store vertex colours as 8-bit sRGB, which keeps dark tones smooth; the renderer wants linear light. */
const TO_LINEAR = Uint16Array.from({ length: 256 }, (_, i) => Math.round(new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r * 65535));
function linearColors(geometry: THREE.BufferGeometry): void {
  const packed = geometry.getAttribute('color');
  if (!packed) return;
  const source = packed.array as Uint8Array;
  // The fourth value marks what a surface is (window, water…) and isn't a colour.
  const linear = Uint16Array.from(source, (x, i) => (i % 4 === 3 ? x * 257 : TO_LINEAR[x]));
  geometry.setAttribute('color', new THREE.BufferAttribute(linear, 4, true));
}

/** Downloads under way, so a match that starts during the warm-up joins them instead of asking again. */
const pending = new Map<string, Promise<void>>();

function loadOnce<T>(file: string, done: boolean, load: (file: string) => Promise<T>, keep: (value: T) => void): Promise<void> {
  if (done) return Promise.resolve();
  let job = pending.get(file);
  if (!job) {
    job = load(file)
      .then(keep, (err) => console.warn(`World file ${file} failed to load`, err))
      .finally(() => {
        pending.delete(file);
        finishDownload(`world/${file}`);
      });
    pending.set(file, job);
  }
  return job;
}

export const loadModel = (name: PropName | IslandName): Promise<void> =>
  loadOnce(
    `${name}.glb`,
    models.has(name),
    (file) => loadGLB(`world/${file}`),
    ({ scene }) => {
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = material((o.material as THREE.Material).name);
        linearColors(o.geometry as THREE.BufferGeometry);
      });
      // The player may have moved on to another world while this was on its way.
      if (!expected.has(name)) return;
      models.set(name, scene);
      for (const arrive of waiting.get(name) ?? []) arrive(scene);
      waiting.delete(name);
    },
  ).then(() => void (models.has(name) || expected.delete(name)));

export const loadHeights = (name: IslandName): Promise<void> =>
  loadOnce(
    `${name}.json`,
    heights.has(name),
    async (file) => {
      const res = await fetch(modelUrl(`world/${file}`));
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as HeightMap;
    },
    (map) => heights.set(name, map),
  );

/** Models that are here or still to come. One that fails is taken off, so the match goes on without it. */
const expected = new Set<string>(PROPS);
/** False once a model has failed to download. */
export const available = (name: PropName): boolean => expected.has(name);
/** Empty places in the scene to fill when their model gets here. */
const waiting = new Map<string, ((model: THREE.Group) => void)[]>();
/** Late models on their way in: islands rise from the sea, the rest pops up. */
const arrivals: { o: THREE.Object3D; from: number; rise: boolean }[] = [];
const RISE = 2.6;
const POP = 0.7;

/** Makes room for a theme. Only one is kept in memory; a rematch in another world replaces it. */
export function expectWorld(theme: Theme): void {
  const keep = new Set<string>([...PROPS, ...islandsOf(theme)]);
  for (const names of [models, waiting, expected]) for (const name of names.keys()) if (!keep.has(name)) names.delete(name);
  for (const name of keep) expected.add(name);
}

/** A copy of a model. When it's still downloading, an empty group that fills itself later; `dress` runs once the model is in it. */
export function prop(name: PropName | IslandName, dress: (model: THREE.Group) => void = () => {}): THREE.Group {
  const here = models.get(name);
  if (here) {
    const model = here.clone(true);
    dress(model);
    return model;
  }
  const place = new THREE.Group();
  const arrive = (source: THREE.Group): void => {
    const model = source.clone(true);
    place.add(model);
    dress(model);
    arrivals.push({ o: model, from: -1, rise: heights.has(name as IslandName) });
  };
  waiting.set(name, [...(waiting.get(name) ?? []), arrive]);
  return place;
}

function moveArrivals(t: number): void {
  for (let i = arrivals.length - 1; i >= 0; i--) {
    const a = arrivals[i];
    if (a.from < 0) a.from = t;
    const k = Math.min(1, (t - a.from) / (a.rise ? RISE : POP));
    const eased = 1 - (1 - k) ** 3;
    if (a.rise) a.o.position.y = (eased - 1) * 2.5;
    else a.o.scale.setScalar(Math.max(0.01, eased + Math.sin(Math.PI * k) * 0.12));
    if (k === 1) arrivals.splice(i, 1);
  }
}

/** Screen-aligned placement: s is right on screen, d is toward the camera (board corners sit at |s| + |d| ≈ 7.3). */
interface Placement {
  /** '' is the theme's main island, 'a' and 'b' its supporting islets. */
  part: '' | 'a' | 'b';
  s: number;
  d: number;
  scale: number;
  turn?: number;
}

/**
 * One theme per match. The main island is large and runs off the edge of the screen, so the board feels moored
 * at a real place; two small islets of the same theme balance it at different distances. The side changes from
 * theme to theme. `tall` is the layout for phones, where the free sea lies above and below the board.
 */
const LAYOUTS: Record<Theme, { wide: Placement[]; tall: Placement[] }> = {
  nusantara: {
    wide: [{ part: '', s: 8.9, d: -5.1, scale: 1.72 }, { part: 'a', s: -9.7, d: 4.6, scale: 1.45, turn: 0.2 }, { part: 'b', s: -5.4, d: -10.4, scale: 0.9 }],
    tall: [{ part: '', s: -0.7, d: -15.6, scale: 2.25 }, { part: 'a', s: -5.6, d: 13.6, scale: 1.35 }, { part: 'b', s: 6.2, d: -26, scale: 1.2 }],
  },
  sakura: {
    wide: [{ part: '', s: 9.1, d: -5.0, scale: 1.76 }, { part: 'a', s: -9.6, d: 4.7, scale: 1.45, turn: 0.2 }, { part: 'b', s: -5.4, d: -10.4, scale: 0.9 }],
    tall: [{ part: '', s: 0.7, d: -15.6, scale: 2.25 }, { part: 'a', s: -5.6, d: 13.6, scale: 1.35 }, { part: 'b', s: -6.2, d: -26, scale: 1.2 }],
  },
  mediterranean: {
    wide: [{ part: '', s: -8.9, d: -4.9, scale: 1.68 }, { part: 'a', s: 9.7, d: 4.6, scale: 1.45, turn: -0.2 }, { part: 'b', s: 5.6, d: -10.2, scale: 0.95 }],
    tall: [{ part: '', s: -0.7, d: -15.6, scale: 2.25 }, { part: 'a', s: -5.6, d: 13.6, scale: 1.35 }, { part: 'b', s: 6.2, d: -26, scale: 1.2 }],
  },
  alpine: {
    wide: [{ part: '', s: 8.7, d: -5.0, scale: 1.66 }, { part: 'a', s: -9.7, d: 4.6, scale: 1.45, turn: 0.2 }, { part: 'b', s: -5.6, d: -10.2, scale: 0.95 }],
    tall: [{ part: '', s: 0.7, d: -15.6, scale: 2.25 }, { part: 'a', s: -5.6, d: 13.6, scale: 1.35 }, { part: 'b', s: -6.2, d: -26, scale: 1.2 }],
  },
  volcano: {
    wide: [{ part: '', s: -9.1, d: -4.1, scale: 1.52 }, { part: 'a', s: 9.7, d: 4.6, scale: 1.45, turn: -0.2 }, { part: 'b', s: 5.6, d: -10.3, scale: 0.95 }],
    tall: [{ part: '', s: -0.7, d: -15.6, scale: 2.25 }, { part: 'a', s: -5.6, d: 13.6, scale: 1.35 }, { part: 'b', s: 6.2, d: -26, scale: 1.2 }],
  },
};

const R2 = Math.SQRT1_2;
/** Screen-aligned (s, d) to world (x, z). */
export const toWorld = (s: number, d: number, y = 0): THREE.Vector3 => new THREE.Vector3((s + d) * R2, y, (d - s) * R2);
const SEA = -0.45;

/** Softly lit sprite texture for smoke and spray. */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(56, 50, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.5, 'rgba(240,240,246,0.55)');
  g.addColorStop(1, 'rgba(225,228,240,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Everything around the board: themed islands, sky traffic, sea life and weather. */
export class World {
  readonly group = new THREE.Group();
  private readonly spots: (Placement & { model: IslandName })[];
  readonly obstacles: { x: number; z: number; r: number }[] = [];
  private readonly islands: THREE.Object3D[] = [];
  private readonly spins: { o: THREE.Object3D; axis: 'y' | 'z'; speed: number }[] = [];
  private readonly smoke: { s: THREE.Sprite; from: THREE.Vector3; phase: number; size: number }[] = [];
  private readonly clouds: { o: THREE.Group; s: number; d: number; y: number; phase: number }[] = [];
  private readonly balloons: { o: THREE.Group; at: THREE.Vector3; phase: number }[] = [];
  private readonly gulls: { o: THREE.Group; c: THREE.Vector3; r: number; phase: number; speed: number }[] = [];
  private readonly dolphins: { o: THREE.Group; s: number; d: number; dir: number; period: number; phase: number }[] = [];
  private readonly cabins: { o: THREE.Group; a: THREE.Vector3; b: THREE.Vector3; phase: number }[] = [];
  private readonly plane = prop('plane');
  private readonly planePath: THREE.CatmullRomCurve3;
  private readonly trail: THREE.Sprite[] = [];
  private sparse = false;
  /** The farthest islet, left out on slow devices. */
  private far: THREE.Object3D | null = null;
  /** Whether the main island is here already; without it there is no opening shot. */
  readonly hasHero: boolean;
  /** Centre of the main island, for the opening shot. */
  readonly hero: THREE.Vector3;
  private readonly cloudMaterial: THREE.MeshStandardMaterial;
  private readonly puff = puffTexture();

  /** `tall` picks the layout for upright phones. */
  constructor(theme: Theme, tall: boolean) {
    // Without its height map an island would sit in deep water, so both have to be there.
    this.spots = LAYOUTS[theme][tall ? 'tall' : 'wide']
      .map((p) => ({ ...p, model: (p.part ? `${theme}_${p.part}` : theme) as IslandName }))
      .filter((p) => expected.has(p.model) && heights.has(p.model));
    this.hasHero = models.has(theme) && heights.has(theme);
    this.hero = this.spots.length ? toWorld(this.spots[0].s, this.spots[0].d + 0.8) : new THREE.Vector3();
    const puff = this.puff;
    for (const p of this.spots) {
      const g = new THREE.Group();
      g.position.copy(toWorld(p.s, p.d, SEA));
      g.rotation.y = Math.PI / 4 + (p.turn ?? 0);
      g.scale.setScalar(p.scale);
      g.updateMatrixWorld(true);
      g.add(prop(p.model, (model) => this.dress(theme, p, g, model)));
      this.group.add(g);
      this.islands.push(g);
      if (p.part === 'b') this.far = g;
      this.obstacles.push({ x: g.position.x, z: g.position.z, r: heights.get(p.model)!.half * p.scale * 0.8 });
    }
    this.cloudMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#cfe4f7', emissiveIntensity: 0.42, transparent: true, opacity: 0.93 });
    for (const [s, d, y, k] of [[-7.8, -19, 2.2, 1.0], [-15.5, -10, 2.6, 1.0], [16, -11, 2.6, 1.1]] as const) {
      const o = prop('cloud', (model) =>
        model.traverse((m) => {
          if (m instanceof THREE.Mesh) m.material = this.cloudMaterial;
        }),
      );
      o.scale.set(k, k * 0.8, k);
      o.rotation.y = Math.PI / 4;
      this.group.add(o);
      this.clouds.push({ o, s, d, y, phase: s * 1.3 });
    }
    for (const [s, d, y, k] of [[-2.9, -7.8, 1.2, 0.72], [3.1, -8.8, 1.7, 0.66]] as const) {
      const o = prop('balloon');
      o.scale.setScalar(k);
      this.group.add(o);
      this.balloons.push({ o, at: toWorld(s, d, y), phase: s });
    }
    for (let i = 0; i < 6; i++) {
      const o = prop('gull');
      o.scale.setScalar(1.05);
      this.group.add(o);
      const [s, d] = [[-8.4, 4.4], [-6.6, -5.4], [8.4, 3.6]][i % 3];
      this.gulls.push({ o, c: toWorld(s, d, 1.0 + (i % 4) * 0.28), r: 1.1 + (i % 5) * 0.27, phase: i * 2.1, speed: 0.38 + (i % 3) * 0.06 });
    }
    for (const [s, d, dir, period, phase] of [[-10.4, -0.6, 0.4, 9, 0], [-10.7, -0.9, 0.4, 9, 0.35], [10.2, -0.4, 2.9, 11, 5]] as const) {
      const o = prop('dolphin');
      o.scale.setScalar(1.25);
      this.group.add(o);
      this.dolphins.push({ o, s, d, dir, period, phase });
    }
    // A jet crosses high behind the board now and then.
    this.plane.scale.setScalar(0.95);
    this.group.add(this.plane);
    this.planePath = new THREE.CatmullRomCurve3(
      [[-16, -9, 4.4], [-6, -13.5, 4.2], [5, -13.5, 4.3], [15, -9, 4.4], [19, 2, 4.6], [12, 15, 4.8], [0, 21, 5], [-13, 14, 4.8], [-19, 2, 4.6]].map(([s, d, y]) => toWorld(s, d, y)),
      true,
      'centripetal',
    );
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
      this.group.add(s);
      this.trail.push(s);
    }
  }

  /** Sets an island's own things going once its model is here: windmills, the cable car, the volcano's smoke. */
  private dress(theme: Theme, p: Placement, g: THREE.Group, model: THREE.Group): void {
    model.traverse((o) => {
      if (o.name.startsWith('spin_y')) this.spins.push({ o, axis: 'y', speed: 1.1 });
      else if (o.name.startsWith('spin_')) this.spins.push({ o, axis: 'z', speed: 0.9 + (this.spins.length % 2) * 0.35 });
    });
    if (theme === 'alpine' && !p.part)
      for (const phase of [0, 1]) {
        const o = prop('gondola');
        model.add(o);
        const side = phase ? 0.03 : -0.03;
        this.cabins.push({ o, a: new THREE.Vector3(-1.3 + side, 0.425, 0.35), b: new THREE.Vector3(-0.72 + side, 1.277, -0.62), phase });
      }
    if (theme === 'volcano' && !p.part) {
      const from = g.localToWorld(new THREE.Vector3(0.05, 1.3, -0.55));
      for (let i = 0; i < 11; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puff, transparent: true, depthWrite: false, color: '#cfc6cb' }));
        this.group.add(s);
        this.smoke.push({ s, from, phase: i / 11, size: p.scale });
      }
    }
  }

  /** Has a place for an island that could not be downloaded. */
  get incomplete(): boolean {
    return this.spots.some((p) => !expected.has(p.model));
  }

  /** Ground height above the sea at a world point, for the water's depth map. */
  heightAt(x: number, z: number): number {
    let best = -Infinity;
    for (const p of this.spots) {
      const c = toWorld(p.s, p.d);
      const dx = x - c.x;
      const dz = z - c.z;
      const a = Math.PI / 4 + (p.turn ?? 0);
      const lx = (dx * Math.cos(a) - dz * Math.sin(a)) / p.scale;
      const lz = (dx * Math.sin(a) + dz * Math.cos(a)) / p.scale;
      const m = heights.get(p.model)!;
      const u = ((lx + m.half) / (2 * m.half)) * (m.n - 1);
      const v = ((-lz + m.half) / (2 * m.half)) * (m.n - 1);
      if (u < 0 || v < 0 || u >= m.n - 1 || v >= m.n - 1) continue;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const at = (ii: number, jj: number) => m.h[jj * m.n + ii];
      const h = THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(i, j), at(i + 1, j), u - i), THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
      // The sea bed falls away toward the edge of each map, so neighbouring maps blend into open water.
      const rim = Math.hypot(lx, lz) / m.half;
      const y = ((h / 255) * 3.8 - 1.4) * p.scale;
      best = Math.max(best, y < 0 ? y - THREE.MathUtils.smoothstep(rim, 0.66, 1) * 1.9 : y);
    }
    return best;
  }

  update(t: number): void {
    time.value = t;
    moveArrivals(t);
    for (const s of this.spins) s.o.rotation[s.axis] = t * s.speed;
    for (const p of this.smoke) {
      const k = (t * 0.085 + p.phase) % 1;
      p.s.position.set(p.from.x + k * k * 1.5 + Math.sin(k * 7 + p.phase * 9) * 0.08, p.from.y + k * 1.9, p.from.z - k * k * 1.1);
      p.s.scale.setScalar((0.32 + k * 1.15) * p.size);
      p.s.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.62;
      p.s.material.rotation = p.phase * 6 + k;
    }
    for (const c of this.cabins) {
      // Two cabins balance each other: one climbs while the other comes down, pausing at the stations.
      const u = ((t * 0.045 + c.phase * 0.5) % 1) * 2;
      const k = THREE.MathUtils.smoothstep(u < 1 ? u : 2 - u, 0.06, 0.94);
      c.o.position.lerpVectors(c.a, c.b, k);
      c.o.position.y -= 0.1 * Math.sin(Math.PI * k);
      c.o.rotation.x = Math.sin(t * 1.3 + c.phase * 2) * 0.05;
    }
    for (const c of this.clouds) c.o.position.copy(toWorld(c.s + Math.sin(t * 0.035 + c.phase) * 1.1, c.d, c.y));
    for (const b of this.balloons) {
      b.o.position.copy(b.at);
      b.o.position.y += Math.sin(t * 0.5 + b.phase) * 0.22;
      b.o.position.x += Math.sin(t * 0.13 + b.phase) * 0.3;
      b.o.rotation.set(Math.sin(t * 0.6 + b.phase) * 0.03, t * 0.08 + b.phase, 0);
    }
    for (const g of this.gulls) {
      const a = t * g.speed + g.phase;
      g.o.position.set(g.c.x + Math.cos(a) * g.r, g.c.y + Math.sin(a * 1.7) * 0.15, g.c.z + Math.sin(a) * g.r);
      g.o.rotation.set(0, -a - Math.PI / 2, 0.0);
      const flap = Math.sin(t * 9 + g.phase) * 0.5 * (Math.sin(t * 0.7 + g.phase) > -0.2 ? 1 : 0.12) + 0.1;
      const l = g.o.getObjectByName('wing_l');
      const r = g.o.getObjectByName('wing_r');
      if (l && r) {
        l.rotation.x = flap;
        r.rotation.x = -flap;
      }
    }
    for (const d of this.dolphins) {
      const k = ((t + d.phase) % d.period) / 1.5;
      d.o.visible = k < 1;
      if (k >= 1) continue;
      const along = (k - 0.5) * 1.5;
      const c = toWorld(d.s + Math.cos(d.dir) * along, d.d - Math.sin(d.dir) * along);
      d.o.position.set(c.x, SEA - 0.12 + Math.sin(k * Math.PI) * 0.55, c.z);
      d.o.rotation.set(0, Math.PI / 4 + d.dir, 0);
      d.o.rotateZ(Math.cos(k * Math.PI) * 0.95);
    }
    const k = (t * 0.021 + 0.93) % 1;
    const at = this.planePath.getPointAt(k);
    const next = this.planePath.getPointAt((k + 0.006) % 1);
    this.plane.position.copy(at);
    const flat = Math.hypot(next.x - at.x, next.z - at.z);
    this.plane.rotation.set(0, Math.atan2(-(next.z - at.z), next.x - at.x), 0);
    this.plane.rotateZ(Math.atan2(next.y - at.y, flat));
    this.trail.forEach((s, i) => {
      const back = (k - 0.006 - i * 0.0042 + 1) % 1;
      s.position.copy(this.planePath.getPointAt(back));
      s.position.y += 0.1;
      s.visible = !this.sparse && s.position.y > 1.2;
      s.scale.setScalar(0.16 + i * 0.022);
      s.material.opacity = 0.55 * (1 - i / this.trail.length);
    });
  }

  /** Frees what this world made for itself; the island models are shared and stay loaded. */
  dispose(): void {
    this.group.removeFromParent();
    this.puff.dispose();
    this.cloudMaterial.dispose();
    for (const s of [...this.trail, ...this.smoke.map((p) => p.s)]) s.material.dispose();
  }

  /** For slow devices: fewer things to draw, starting with the ones farthest from the board. */
  setSparse(on: boolean): void {
    this.sparse = on;
    if (this.far) this.far.visible = !on;
    this.clouds.slice(1).forEach((c) => (c.o.visible = !on));
  }

  /** The islands, whose windows light up after dark. */
  get lit(): THREE.Object3D[] {
    return this.islands;
  }

  /** Spots just above dry land, for fireflies. */
  meadows(count: number): THREE.Vector3[] {
    const spots: THREE.Vector3[] = [];
    for (let i = 0; i < count * 6 && spots.length < count; i++) {
      const o = this.obstacles[i % this.obstacles.length];
      if (!o) break;
      const a = i * 2.4;
      const r = o.r * Math.sqrt(((i * 0.618) % 1) * 0.9);
      const x = o.x + Math.cos(a) * r;
      const z = o.z + Math.sin(a) * r;
      const h = this.heightAt(x, z);
      if (h > 0.05 && h < 1.1) spots.push(new THREE.Vector3(x, SEA + h + 0.22, z));
    }
    return spots;
  }

  setMood(mood: Mood): void {
    night.value = { day: 0, sunset: 0.5, night: 1.15 }[mood];
    // Birds sleep at night.
    for (const g of this.gulls) g.o.visible = mood !== 'night';
    this.cloudMaterial.emissive.set({ day: '#cfe4f7', sunset: '#ff9d7a', night: '#24345e' }[mood]);
    this.cloudMaterial.emissiveIntensity = { day: 0.42, sunset: 0.4, night: 0.35 }[mood];
  }
}
