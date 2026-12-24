import * as THREE from 'three';
import type { HeroId } from '@dicenasty/engine';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { hasModel } from './downloads';
import { loadGLB } from './loader';

export type Ending = 'win' | 'lose' | null;
type Pose = 'idle' | 'hop' | 'win' | 'lose';

/** Heroes face the camera's corner of the board while they stand. */
const HOME = Math.PI / 4;
/** Big heads read better from far away. */
const HEAD = 1.14;
/** The camera looks down on them, so they look up at the player: by this many degrees in each pose. */
const LOOK_UP: Record<Pose, number> = { idle: 20, win: 12, lose: 16, hop: 4 };
const INK_WIDTH = 0.0045;
const RIM_WIDTH = 0.014;
/** How far the coloured rim sits behind the figure, so it only shows around it. */
const RIM_BACK = 0.3;

/** Three flat tones, like a drawing. */
const TONES = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 205, 255, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

/** The figure's shell, blown up by `width` along its normals and seen from inside: a line around everything. */
function hull(width: number, back: number, look: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, ...look });
  m.onBeforeCompile = (s) => {
    s.uniforms.hullWidth = { value: width };
    s.vertexShader = `uniform float hullWidth;\n${s.vertexShader}`.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>\ntransformed += normalize(objectNormal) * hullWidth${look.vertexColors ? ' * color.a' : ''};`,
    );
    if (back) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nmvPosition.xyz *= 1.0 + ${back.toFixed(3)} / length(mvPosition.xyz);\ngl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => `hull${back}${!!look.vertexColors}`;
  return m;
}

/** Turns the exported materials into drawn ones. The figure itself is shared by everyone who plays this hero. */
function dress(root: THREE.Object3D): void {
  const eyes = /Eye|Brow|Mouth/;
  const glass = /Iris|High|Brow|lash|line/;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.frustumCulled = false;
    const { name, map, vertexColors } = o.material as THREE.MeshStandardMaterial;
    if (name === 'Shell') {
      o.material = hull(INK_WIDTH, 0, { vertexColors: true });
      // The shell alone throws the shadow; the parts would only repeat it.
      o.castShadow = true;
      return;
    }
    if (map) map.anisotropy = 4;
    const base = { name, map, vertexColors, side: THREE.DoubleSide };
    const blade = /Blade/.test(name);
    if (eyes.test(name) || blade) {
      const m = new THREE.MeshBasicMaterial({ ...base, transparent: glass.test(name), alphaTest: 0.02, depthWrite: !glass.test(name) });
      if (blade) m.color.setScalar(1.15);
      o.material = m;
    } else if (/Gold/.test(name)) o.material = new THREE.MeshStandardMaterial({ ...base, metalness: 0.55, roughness: 0.32, emissive: '#8a5200', emissiveIntensity: 0.8 });
    else o.material = new THREE.MeshToonMaterial({ ...base, gradientMap: TONES, alphaTest: /HAIR|CLOTH|Haori|SKIN/.test(name) ? 0.5 : 0 });
    // The eyes are thin layers in front of one another.
    o.renderOrder = /High/.test(name) ? 4 : /Iris/.test(name) ? 3 : /lash|line/.test(name) ? 5 : /Brow/.test(name) ? 6 : 0;
  });
}

/** Heroes without a 3D figure yet stand on the board as a cut-out picture; see `standee` in models.ts. */
export const hasFigure = (id: HeroId): boolean => hasModel(`hero/${id}.glb`);

const figures = new Map<HeroId, Promise<GLTF>>();

/** A hero's figure, downloaded when somebody first plays it. */
export function loadHero(id: HeroId): Promise<GLTF> {
  let figure = figures.get(id);
  if (!figure) {
    figure = loadGLB(`hero/${id}.glb`).then((gltf) => {
      dress(gltf.scene);
      return gltf;
    });
    // A failed download may be tried again by the next match.
    figure.catch(() => figures.delete(id));
    figures.set(id, figure);
  }
  return figure;
}

/** A hero as a playing piece: breathes while waiting, leaps from tile to tile, and cheers or droops at the end. */
export class Hero {
  readonly group = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private readonly poses = new Map<Pose, THREE.AnimationAction>();
  private head: THREE.Object3D | null = null;
  /** The head as the animation left it, before it was tilted toward the player. */
  private readonly headPose = new THREE.Quaternion();
  private lift = 0;
  private yaw = HOME;
  private landedAt = 0;
  private last = performance.now();

  /** `onReady` runs once the figure is there, to take the stand-in away. */
  constructor(id: HeroId, rim: string, onReady: () => void) {
    this.group.position.y = 0.075;
    void loadHero(id).then(({ scene, animations }) => {
      const figure = clone(scene);
      const shell = figure.getObjectByName('Shell');
      if (shell instanceof THREE.SkinnedMesh) {
        const light = shell.clone();
        light.material = hull(RIM_WIDTH, RIM_BACK, { color: rim });
        light.bind(shell.skeleton, shell.bindMatrix);
        light.castShadow = false;
        light.renderOrder = -1;
        shell.parent!.add(light);
      }
      this.head = figure.getObjectByName('J_Bip_C_Head') ?? null;
      if (this.head) {
        this.head.scale.setScalar(HEAD);
        this.headPose.copy(this.head.quaternion);
      }
      this.mixer = new THREE.AnimationMixer(figure);
      for (const clip of animations) {
        const action = this.mixer.clipAction(clip);
        action.play().setEffectiveWeight(clip.name === 'idle' ? 1 : 0);
        this.poses.set(clip.name as Pose, action);
      }
      this.group.add(figure);
      onReady();
    }, () => {});
  }

  get ready(): boolean {
    return !!this.mixer;
  }

  /** `way` is the hop under way and `k` how far along it is; `size` shrinks heroes who share a tile. */
  update(now: number, way: { from: THREE.Vector3; to: THREE.Vector3 } | null, k: number, end: Ending, size: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.mixer) return;
    const near = (rate: number) => Math.min(1, dt * rate);
    this.group.scale.setScalar(this.group.scale.x + (size - this.group.scale.x) * near(9));

    // Leaps point the way they go; a moment after landing the hero turns back to the player.
    let goal = HOME;
    if (way) {
      this.landedAt = now;
      goal = Math.atan2(way.to.x - way.from.x, way.to.z - way.from.z);
    } else if (now - this.landedAt < 260) goal = this.yaw;
    this.yaw += Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)) * near(way ? 16 : 7);
    this.group.rotation.y = this.yaw;

    const pose: Pose = way ? 'hop' : (end ?? 'idle');
    for (const [name, action] of this.poses) {
      const weight = action.getEffectiveWeight();
      action.setEffectiveWeight(weight + (Number(name === pose) - weight) * near(14));
      if (name !== 'hop') continue;
      // The leap follows the board's own hop instead of the clock.
      action.paused = true;
      action.time = (way ? k : 0.999) * action.getClip().duration * 0.999;
    }
    const { head } = this;
    head?.quaternion.copy(this.headPose);
    this.mixer.update(dt);
    this.lift += (LOOK_UP[pose] - this.lift) * near(8);
    if (!head?.parent) return;
    this.headPose.copy(head.quaternion);
    const across = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()))
      .applyQuaternion(head.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(across, THREE.MathUtils.degToRad(-this.lift)));
  }
}
