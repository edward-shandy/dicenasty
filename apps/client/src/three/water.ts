import * as THREE from 'three';
import { BOARD_SIZE } from './layout';

/** World area covered by the sea-depth map, centred on the board. */
export const DEPTH_EXTENT = 64;
const DEPTH_RES = 512;
/** Depth (below sea level) at which the sea reaches its deepest colour. */
const MAX_DEPTH = 1.6;

const vertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  float wave(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return sin(dot(p, dir) * freq + uTime * speed) * amp;
  }
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float h = wave(world.xz, vec2(1.0, 0.3), 0.55, 1.1, 0.07)
            + wave(world.xz, vec2(-0.4, 1.0), 0.9, 1.6, 0.04)
            + wave(world.xz, vec2(0.7, -0.8), 1.7, 2.3, 0.02);
    world.y += h;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepth;
  uniform float uExtent;
  uniform float uHalf;
  uniform vec3 uSun;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uShallow;
  uniform vec3 uLagoon;
  uniform vec3 uSky;
  varying vec3 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) { v += noise(p) * a; p = p * 2.03 + 7.1; a *= 0.5; }
    return v;
  }
  float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  /** Sun-dappled light on a shallow sea bed: two drifting cell patterns multiplied together. */
  float caustics(vec2 p) {
    vec2 q = p + vec2(uTime * 0.15, uTime * 0.11);
    float a = abs(sin(q.x * 2.3 + sin(q.y * 1.7 + uTime * 0.6)) * sin(q.y * 2.1 + sin(q.x * 1.9 - uTime * 0.5)));
    return pow(1.0 - a, 6.0);
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorld;
    vec3 viewDir = normalize(viewVec);

    // Depth below sea level: baked from the islands, plus a shelf of shallow water around the board.
    vec2 uv = vWorld.xz / uExtent + 0.5;
    float depth = ${MAX_DEPTH.toFixed(2)};
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) depth = texture2D(uDepth, uv).r * ${MAX_DEPTH.toFixed(2)};
    float board = sdBox(vWorld.xz, vec2(uHalf));
    depth = min(depth, 0.18 + max(board, 0.0) * 0.32);

    // Surface normal: the big swell from the mesh, plus small wind ripples that catch the sun.
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (n.y < 0.0) n = -n;
    vec2 rp = vWorld.xz * 2.2;
    float r1 = noise(rp + vec2(uTime * 0.5, uTime * 0.2));
    float r2 = noise(rp * 1.7 - vec2(uTime * 0.3, uTime * 0.45));
    n = normalize(n + vec3(r1 - 0.5, 0.0, r2 - 0.5) * 0.35);

    // Colour by depth: sand-tinted lagoon, turquoise shallows, then open-ocean blue.
    vec3 color = mix(uLagoon, uShallow, smoothstep(0.0, 0.22, depth));
    color = mix(color, uMid, smoothstep(0.2, 0.75, depth));
    color = mix(color, uDeep, smoothstep(0.7, ${MAX_DEPTH.toFixed(2)}, depth));
    // Broad patches of lighter and darker water, as cloud shadow and sea-bed changes would give.
    color *= 0.9 + fbm(vWorld.xz * 0.07 + uTime * 0.01) * 0.2;
    float shallow = 1.0 - smoothstep(0.05, 0.55, depth);
    color += vec3(0.85, 1.0, 0.95) * caustics(vWorld.xz * 1.6) * shallow * 0.22;

    vec3 sun = normalize(uSun);
    color *= 0.84 + max(dot(n, sun), 0.0) * 0.22;
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
    color = mix(color, uSky, fresnel * 0.55);
    float spec = pow(max(dot(reflect(-sun, n), viewDir), 0.0), 220.0);
    color += vec3(1.0, 0.96, 0.86) * spec * 1.4;

    // Surf: a broken white line where the water meets the beach, and soft bands rolling in behind it.
    float breakup = noise(vWorld.xz * 3.0 + uTime * 0.3);
    float shore = smoothstep(0.035, 0.0, depth - breakup * 0.02);
    float bands = smoothstep(0.75, 1.0, sin(depth * 26.0 - uTime * 1.6) * 0.5 + 0.5) * smoothstep(0.22, 0.04, depth) * step(0.45, breakup);
    float frame = smoothstep(0.22, 0.0, board) * step(0.0, board) * (0.5 + breakup * 0.5);
    float foam = clamp(max(max(shore, bands * 0.7), frame * 0.8), 0.0, 1.0);
    color = mix(color, vec3(0.97, 0.99, 1.0), foam * 0.75);

    // Haze toward the horizon, measured from the board so a farther camera (phones) doesn't fog the whole sea.
    color = mix(color, uSky, smoothstep(30.0, 70.0, length(vWorld.xz)) * 0.75);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface Water {
  mesh: THREE.Mesh;
  update: (t: number) => void;
  /**
   * Bakes how deep the sea is from a land-height function (world x, z → height above sea level, or
   * -Infinity for open sea), which drives the colour, caustics and surf.
   */
  setLand: (height: (x: number, z: number) => number) => void;
}

export function createWater(): Water {
  const depthData = new Uint8Array(DEPTH_RES * DEPTH_RES).fill(255);
  const depthTex = new THREE.DataTexture(depthData, DEPTH_RES, DEPTH_RES, THREE.RedFormat, THREE.UnsignedByteType);
  depthTex.magFilter = THREE.LinearFilter;
  depthTex.minFilter = THREE.LinearFilter;
  depthTex.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uTime: { value: 0 },
      uDepth: { value: depthTex },
      uExtent: { value: DEPTH_EXTENT },
      uHalf: { value: BOARD_SIZE / 2 + 0.25 },
      uSun: { value: new THREE.Vector3(-0.45, 1, 0.1) },
      uDeep: { value: new THREE.Color('#0a4f80') },
      uMid: { value: new THREE.Color('#1688b4') },
      uShallow: { value: new THREE.Color('#2ec4cf') },
      uLagoon: { value: new THREE.Color('#7fdccc') },
      uSky: { value: new THREE.Color('#bfe6f4') },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(170, 170, 230, 230), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.45;
  return {
    mesh,
    update: (t) => (material.uniforms.uTime.value = t),
    setLand: (height) => {
      const cell = DEPTH_EXTENT / DEPTH_RES;
      for (let j = 0; j < DEPTH_RES; j++) {
        const z = (j + 0.5) * cell - DEPTH_EXTENT / 2;
        for (let i = 0; i < DEPTH_RES; i++) {
          const x = (i + 0.5) * cell - DEPTH_EXTENT / 2;
          const h = height(x, z);
          depthData[j * DEPTH_RES + i] = h === -Infinity ? 255 : Math.round(THREE.MathUtils.clamp(-h / MAX_DEPTH, 0, 1) * 255);
        }
      }
      depthTex.needsUpdate = true;
    },
  };
}

/** Same wave sum as the vertex shader, so boats can ride the drawn surface. */
export function waveHeight(x: number, z: number, t: number): number {
  const w = (dx: number, dz: number, freq: number, speed: number, amp: number) => Math.sin((x * dx + z * dz) * freq + t * speed) * amp;
  return w(1, 0.3, 0.55, 1.1, 0.07) + w(-0.4, 1, 0.9, 1.6, 0.04) + w(0.7, -0.8, 1.7, 2.3, 0.02);
}
