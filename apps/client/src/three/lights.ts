import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA_Y } from './layout';

/** Width of the square around the board that the light map covers, in world units, and its texels per side. */
const SIZE = 44;
const TEXELS = 288;

/** After dark, 1 for a full night; the surfaces, the sea and the halos all follow it. */
export const night = { value: 0 };

/**
 * Lamp light as seen from above: rgb is the soft light that falls around the lamps, alpha the lamps themselves,
 * which the sea mirrors. One small texture stands in for the hundreds of point lights a village would need.
 */
const dark = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
dark.needsUpdate = true;
export const lampLight = { map: { value: dark as THREE.Texture }, size: { value: SIZE } };

export interface Lamp {
  at: THREE.Vector3;
  color: THREE.Color;
  /** How much glass or flame there is, 1 for a cottage window. */
  power: number;
  /** Size of its glow in the air. */
  halo?: number;
}

const WINDOW = new THREE.Color('#ffb347');
/** Windows closer together than this shine as one. */
const CELL = 0.17;

/** Finds the windows and flames in the models: panes carry a mark in their vertex alpha, flames have their own material. */
export function findLamps(roots: THREE.Object3D[], strength = 1): Lamp[] {
  const cells = new Map<string, { sum: THREE.Vector3; color: THREE.Color; n: number }>();
  const p = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const c = new THREE.Color();
  const m = new THREE.Matrix4();
  const inst = new THREE.Matrix4();
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const kind = (o.material as THREE.Material).name;
      if (kind !== 'gloss' && kind !== 'glow') return;
      const { position, normal: normals, color } = (o.geometry as THREE.BufferGeometry).attributes;
      if (!color) return;
      const copies = o instanceof THREE.InstancedMesh ? o.count : 1;
      for (let k = 0; k < copies; k++) {
        m.copy(o.matrixWorld);
        if (o instanceof THREE.InstancedMesh) m.multiply((o.getMatrixAt(k, inst), inst));
        for (let i = 0; i < position.count; i++) {
          if (kind === 'gloss' ? color.getW(i) < 0.95 : color.getX(i) < color.getZ(i) * 1.6) continue;
          p.fromBufferAttribute(position, i).applyMatrix4(m);
          if (normals) p.addScaledVector(normal.fromBufferAttribute(normals, i).transformDirection(m), 0.03);
          c.copy(kind === 'gloss' ? WINDOW : c.setRGB(color.getX(i), color.getY(i), color.getZ(i)));
          const key = `${Math.round(p.x / CELL)},${Math.round(p.y / CELL)},${Math.round(p.z / CELL)}`;
          const cell = cells.get(key);
          if (cell) {
            cell.sum.add(p);
            cell.n++;
          } else cells.set(key, { sum: p.clone(), color: c.clone(), n: 1 });
        }
      }
    });
  }
  // A town with hundreds of windows would drown in light; each one gives less there.
  const share = strength * Math.min(1, Math.sqrt(60 / Math.max(1, cells.size)));
  return [...cells.values()].map(({ sum, color, n }) => ({ at: sum.divideScalar(n), color, power: Math.min(1.8, 0.5 + n / 16) * share }));
}

/** Paints the lamps into the light map. */
export function bakeLamps(lamps: Lamp[]): void {
  const sum = new Float32Array(TEXELS * TEXELS * 4);
  const texel = SIZE / TEXELS;
  for (const { at, color, power } of lamps) {
    const u = (at.x / SIZE + 0.5) * TEXELS - 0.5;
    const v = (at.z / SIZE + 0.5) * TEXELS - 0.5;
    const reach = 1.5 / texel;
    for (let j = Math.max(0, Math.ceil(v - reach)); j <= Math.min(TEXELS - 1, v + reach); j++)
      for (let i = Math.max(0, Math.ceil(u - reach)); i <= Math.min(TEXELS - 1, u + reach); i++) {
        const d2 = ((i - u) ** 2 + (j - v) ** 2) * texel * texel;
        const k = (j * TEXELS + i) * 4;
        const soft = Math.exp(-d2 / 0.3) * 0.42 * power;
        sum[k] += color.r * soft;
        sum[k + 1] += color.g * soft;
        sum[k + 2] += color.b * soft;
        sum[k + 3] += Math.exp(-d2 / 0.03) * power;
      }
  }
  // Many windows together get brighter ever more slowly, or a town would burn out white.
  const half = Uint16Array.from(sum, (x, i) => THREE.DataUtils.toHalfFloat(i % 4 === 3 ? Math.min(x, 3) : (x * 1.5) / (1 + x)));
  const map = new THREE.DataTexture(half, TEXELS, TEXELS, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  releaseLamps();
  lampLight.map.value = map;
}

export function releaseLamps(): void {
  if (lampLight.map.value !== dark) lampLight.map.value.dispose();
  lampLight.map.value = dark;
}

/** The glow around every lamp, and fireflies over the land; all of it one draw call. */
export class Halos {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;

  constructor(lamps: Lamp[], flies: THREE.Vector3[], time: { value: number }) {
    const n = lamps.length + flies.length;
    const at = new Float32Array(n * 3);
    const tint = new Float32Array(n * 3);
    /** x: size, y: phase, z: 1 for a firefly. */
    const kind = new Float32Array(n * 3);
    const put = (i: number, p: THREE.Vector3, c: THREE.Color, size: number, fly: number): void => {
      p.toArray(at, i * 3);
      c.toArray(tint, i * 3);
      kind.set([size, (i * 0.618) % 1, fly], i * 3);
    };
    lamps.forEach((l, i) => put(i, l.at, l.color, 0.2 + l.power * 0.34, 0));
    const green = new THREE.Color('#d8ff6a');
    flies.forEach((p, i) => put(lamps.length + i, p, green, 0.13, 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geo.setAttribute('kind', new THREE.BufferAttribute(kind, 3));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: time, uNight: night, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 tint; attribute vec3 kind;
        uniform float uTime; uniform float uNight; uniform float uScale;
        varying vec3 vTint;
        void main() {
          float a = kind.y * 6.283;
          vec3 p = position;
          float shine = 0.92 + 0.08 * sin(uTime * (2.0 + kind.y * 3.0) + a * 7.0);
          if (kind.z > 0.5) {
            p += vec3(sin(uTime * 0.37 + a), 0.5 * sin(uTime * 0.6 + a * 3.0), cos(uTime * 0.31 + a * 2.0)) * 0.24;
            shine = 2.4 * pow(max(0.0, sin(uTime * 0.9 + a * 5.0)), 3.0);
          }
          vTint = tint * shine * uNight;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          // A touch closer to the eye, so a lamp's glow isn't cut off by its own wall.
          mv.xyz *= 1.0 - 0.09 / length(mv.xyz);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = kind.x * uScale * projectionMatrix[1][1] / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float g = max(0.0, 1.0 - r);
          gl_FragColor = vec4(vTint * (g * g * 0.5 + pow(g, 7.0) * 0.7), 1.0);
        }`,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  /** Half the height of the picture in pixels, which turns world units into point sizes. */
  setScale(half: number): void {
    this.material.uniforms.uScale.value = half;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

/** Paper lanterns set adrift at night, close to the board and the shores, where the boats don't sail. */
export class DriftLanterns {
  readonly mesh: THREE.InstancedMesh;
  readonly lamps: Lamp[];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly lean = new THREE.Euler();
  private readonly at = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1.5, 1.5, 1.5);

  constructor(spots: THREE.Vector3[]) {
    // A folded paper cup, open at the top, on a little dark raft; bright at the bottom where the candle is.
    const paper = new THREE.LatheGeometry([[0.045, 0.012], [0.062, 0.05], [0.066, 0.1], [0.058, 0.125]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
    const raft = new THREE.CylinderGeometry(0.085, 0.075, 0.02, 8);
    const parts = [paper, raft].map((g, k) => {
      const flat = g.toNonIndexed();
      const { position } = flat.attributes;
      const colors = new Float32Array(position.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < position.count; i++) {
        if (k) c.set('#3a2418');
        else c.set('#fff0b0').lerp(new THREE.Color('#ff6a1f'), THREE.MathUtils.clamp((position.getY(i) - 0.012) / 0.12, 0, 1));
        c.toArray(colors, i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', position);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.dispose();
      return geo;
    });
    const geo = mergeGeometries(parts)!;
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), spots.length);
    this.mesh.frustumCulled = false;
    this.lamps = spots.map((p) => ({ at: p.clone().setY(SEA_Y + 0.12), color: new THREE.Color('#ff9a3c'), power: 1.5 }));
  }

  update(t: number, height: (x: number, z: number, t: number) => number): void {
    this.lamps.forEach(({ at }, i) => {
      this.at.set(at.x, SEA_Y + height(at.x, at.z, t), at.z);
      this.lean.set(Math.sin(t * 1.3 + i) * 0.09, i * 1.7 + t * 0.06, Math.cos(t * 1.1 + i * 2) * 0.09);
      this.mesh.setMatrixAt(i, this.matrix.compose(this.at, this.turn.setFromEuler(this.lean), this.one));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
