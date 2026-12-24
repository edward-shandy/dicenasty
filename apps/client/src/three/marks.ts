import * as THREE from 'three';
import { reducedMotion } from '../view/dom';
import { TILE_HEIGHT, TILE_RECTS } from './layout';

/** White frame with a soft glow, tinted per use. */
function frameTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const box = (inset: number) => {
    ctx.beginPath();
    ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, 24);
  };
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  box(22);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 20;
  ctx.lineWidth = 17;
  box(22);
  ctx.stroke();
  return new THREE.CanvasTexture(c);
}

/** A plump golden arrow pointing down, in a dark coat with a white edge so it reads over any sea and any roof. */
function arrowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.lineJoin = 'round';
  const path = new Path2D('M46 20h36v36h22L64 104 24 56h22z');
  for (const [colour, width] of [['#fff', 38], ['#6b3200', 24], ['#ffc61a', 9]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
  const gold = ctx.createLinearGradient(0, 14, 0, 106);
  gold.addColorStop(0, '#fff2a0');
  gold.addColorStop(0.45, '#ffc61a');
  gold.addColorStop(1, '#ff9500');
  ctx.fillStyle = gold;
  ctx.fill(path);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Light that stands on a tile and fades upward. */
function lightTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

/** Four upright walls around a unit square, open at the top and bottom. */
function curtain(): THREE.BufferGeometry {
  const at = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
    [-0.5, -0.5],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, z]) => [x, 0, z, x, 1, z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap((_, i) => [i / 4, 0, i / 4, 1]), 2));
  g.setIndex([0, 1, 2, 3].flatMap((i) => [i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3]));
  return g;
}

const WHITE = new THREE.Color('#ffffff');

type Lit = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface Beam {
  mesh: Lit;
  start: number;
  life: number;
}

/** Light on the board: where a roll will land, full colour sets, and the flash when one is completed. */
export class Marks {
  readonly group = new THREE.Group();
  private readonly frameMap = frameTexture();
  private readonly lightMap = lightTexture();
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly walls = curtain();
  private readonly target = { frame: this.frame('#ffc61a'), light: this.light('#ffc61a') };
  private targetAt = 0;
  private readonly sets = new Map<number, { color: string; mesh: Lit }>();
  private beams: Beam[] = [];
  /** Tiles a player may pick, with how high over each its arrow hangs. */
  private offered: [tile: number, high: number][] = [];
  private readonly offers: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly arrows: THREE.InstancedMesh;

  constructor() {
    this.offers = new THREE.InstancedMesh(this.plane, this.material(this.frameMap, '#fff'), TILE_RECTS.length);
    this.offers.renderOrder = 3;
    const arrow = this.material(arrowTexture(), '#fff');
    this.arrows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.5).translate(0, 0.25, 0), arrow, TILE_RECTS.length);
    this.arrows.renderOrder = 5;
    for (const mesh of [this.offers, this.arrows]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
    }
    this.target.frame.visible = this.target.light.visible = false;
    this.target.frame.renderOrder = 3;
    this.group.add(this.target.frame, this.target.light);
  }

  private material(map: THREE.Texture, color: string): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  }

  private frame(color: string): Lit {
    const m = new THREE.Mesh(this.plane, this.material(this.frameMap, color));
    m.renderOrder = 2;
    return m;
  }

  private light(color: string): Lit {
    const m = new THREE.Mesh(this.walls, this.material(this.lightMap, color));
    // Added to what is behind it, like real light, so tokens and names stay readable through it.
    m.material.blending = THREE.AdditiveBlending;
    m.renderOrder = 4;
    return m;
  }

  private lay(mesh: Lit, tile: number, grow: number, lift: number): void {
    const r = TILE_RECTS[tile];
    mesh.position.set(r.x, TILE_HEIGHT + lift, r.z);
    mesh.scale.set(r.w + grow, mesh.scale.y, r.d + grow);
  }

  /** Marks the tile a roll leads to; null takes the mark away. */
  setTarget(tile: number | null, color = '#ffc61a'): void {
    const { frame, light } = this.target;
    frame.visible = light.visible = tile !== null;
    if (tile === null) return;
    frame.material.color.set(color);
    light.material.color.set(color);
    this.lay(frame, tile, 0.16, 0.02);
    this.lay(light, tile, -0.06, 0.01);
    this.targetAt = performance.now();
  }

  /** Shows which tiles may be picked: a frame on each and an arrow over it. */
  setOffered(tiles: Map<number, number>): void {
    this.offered = [...tiles];
    for (const mesh of [this.offers, this.arrows]) {
      mesh.visible = this.offered.length > 0;
      mesh.count = this.offered.length;
    }
  }

  private drawOffered(t: number, hovered: number, big: number, facing: THREE.Quaternion): void {
    const [place, turn, size, colour] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];
    const still = reducedMotion();
    this.offered.forEach(([tile, high], i) => {
      const r = TILE_RECTS[tile];
      // One wave runs round the board and lifts the arrows as it passes.
      const wave = still ? 0.5 : (0.5 + 0.5 * Math.sin(t * 4.6 - tile * 0.55)) ** 2;
      const chosen = tile === hovered ? 1 : 0;
      const grow = 0.1 + wave * 0.12 + chosen * 0.08;
      this.offers.setMatrixAt(i, place.compose(new THREE.Vector3(r.x, TILE_HEIGHT + 0.022, r.z), turn.identity(), size.set(r.w + grow, 1, r.d + grow)));
      this.offers.setColorAt(i, colour.set('#ffb400').lerp(WHITE, Math.max(chosen, wave * 0.75)));
      place.compose(new THREE.Vector3(r.x, TILE_HEIGHT + high + wave * 0.24 * big, r.z), facing, size.setScalar(big * (0.85 + wave * 0.25 + chosen * 0.35)));
      this.arrows.setMatrixAt(i, place);
    });
    for (const mesh of [this.offers, this.arrows]) mesh.instanceMatrix.needsUpdate = true;
    if (this.offers.instanceColor) this.offers.instanceColor.needsUpdate = true;
  }

  /** Full sets keep a glowing edge in their owner's colour. */
  setOwned(tiles: Map<number, string>): void {
    for (const [tile, { color, mesh }] of this.sets) {
      if (tiles.get(tile) === color) continue;
      this.group.remove(mesh);
      mesh.material.dispose();
      this.sets.delete(tile);
    }
    for (const [tile, color] of tiles) {
      if (this.sets.has(tile)) continue;
      const mesh = this.frame(color);
      this.lay(mesh, tile, 0.09, 0.012);
      this.group.add(mesh);
      this.sets.set(tile, { color, mesh });
    }
  }

  /** A curtain of light that shoots up from a tile and fades. */
  beam(tile: number, color: string, life: number): void {
    const mesh = this.light(color);
    this.lay(mesh, tile, -0.04, 0.01);
    mesh.scale.y = 0.001;
    this.group.add(mesh);
    this.beams.push({ mesh, start: performance.now(), life });
  }

  /** `facing` turns the arrows to the camera, `hovered` is the tile under the pointer, and `big` makes the arrows larger where the board is drawn small. */
  update(now: number, facing: THREE.Quaternion, hovered: number, big: number): void {
    const t = now / 1000;
    if (this.offered.length) this.drawOffered(t, hovered, big, facing);
    if (this.target.frame.visible) {
      const k = Math.min(1, (now - this.targetAt) / 260);
      const pulse = Math.sin(t * 7);
      this.target.frame.material.opacity = k * (0.85 + pulse * 0.15);
      this.target.light.material.opacity = k * (0.62 + pulse * 0.14);
      this.target.light.scale.y = (1 - (1 - k) ** 3) * (0.95 + pulse * 0.06);
    }
    // The shine travels round the board, so neighbours light up one after the other.
    for (const [tile, { mesh }] of this.sets) mesh.material.opacity = 0.62 + 0.38 * Math.sin(t * 3 - tile * 0.8);
    this.beams = this.beams.filter(({ mesh, start, life }) => {
      const k = (now - start) / life;
      if (k < 1) {
        mesh.scale.y = 2 * (1 - (1 - Math.min(1, k * 2.4)) ** 3);
        mesh.material.opacity = 0.75 * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);
        return true;
      }
      this.group.remove(mesh);
      mesh.material.dispose();
      return false;
    });
  }
}
