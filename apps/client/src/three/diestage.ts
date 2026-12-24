import * as THREE from 'three';
import type { DieId } from '@dicenasty/engine';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { idleDice, makeDie } from './dice';

/** Pictures a second: enough for a slow turn, and half the work of a full frame rate. */
const RATE = 30;
/** A device that needs longer than this for a picture gets the still ones back. */
const SLOW_MS = 26;
/** The shelves are redrawn after every purchase, so the stage outlives its last picture for a moment. */
const KEEP_MS = 4_000;

/** The light a die stands in, and what twinkles around it. */
const AIR: Record<DieId, { rim: string; spark: string | null }> = {
  ivory: { rim: '#ffffff', spark: null },
  jade: { rim: '#6dffb8', spark: '190 255 215' },
  ice: { rim: '#7ad0ff', spark: '215 244 255' },
  lava: { rim: '#ff7a2e', spark: '255 178 84' },
  sakura: { rim: '#ff78be', spark: '255 206 228' },
  genesis: { rim: '#ffd278', spark: '255 236 170' },
  star: { rim: '#a050ff', spark: '236 200 255' },
};

interface Host {
  canvas: HTMLCanvasElement;
  die: DieId;
  /** Two dice over water, for the paintings in the shop; else one die on its own. */
  pair: boolean;
  /** Told once the first picture is on the canvas, and when there will be no more. */
  onLive: (live: boolean) => void;
  live: boolean;
}

interface Actor {
  at: THREE.Group;
  spin: THREE.Object3D;
}

/** Draws turning dice into any number of small canvases, with one WebGL context for all of them. */
class DieStage {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  private readonly rim = new THREE.DirectionalLight('#fff', 2.4);
  private readonly actors: [Actor, Actor];
  private readonly hosts = new Map<HTMLCanvasElement, Host>();
  /** The dice made so far, and since when each has been turning. */
  private readonly made = new Map<DieId, { die: THREE.Object3D; twin: THREE.Object3D; since: number }>();
  private readonly making = new Set<DieId>();
  private queue: Promise<unknown> = Promise.resolve();
  private frame = 0;
  private last = 0;
  private cost = 0;
  private emptyAt = 0;
  private dead = false;

  constructor() {
    const r = this.renderer;
    r.setPixelRatio(1);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.domElement.addEventListener('webglcontextlost', () => this.dispose());
    const room = new THREE.PMREMGenerator(r);
    this.scene.environment = room.fromScene(new RoomEnvironment(), 0.02).texture;
    this.scene.environmentIntensity = 0.62;
    room.dispose();
    const sun = new THREE.DirectionalLight('#fff', 1.6);
    sun.position.set(-3, 5, 3);
    this.rim.position.set(3, -1.5, 1.5);
    const actor = (): Actor => {
      const spin = new THREE.Group();
      const at = new THREE.Group().add(spin);
      this.scene.add(at);
      return { at, spin };
    };
    this.actors = [actor(), actor()];
    this.scene.add(sun, this.rim);
  }

  get gone(): boolean {
    return this.dead;
  }

  add(host: Omit<Host, 'live'>): void {
    this.hosts.set(host.canvas, { ...host, live: false });
    void this.make(host.die);
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  remove(canvas: HTMLCanvasElement): void {
    this.hosts.delete(canvas);
  }

  /** Works a die's faces and shaders, one kind at a time, so the page keeps answering in between. */
  make(id: DieId): Promise<unknown> {
    if (this.made.has(id) || this.making.has(id)) return this.queue;
    this.making.add(id);
    this.queue = this.queue.then(async () => {
      await new Promise((done) => setTimeout(done, 30));
      if (this.dead) return;
      const die = makeDie(id, undefined, matchMedia('(max-width: 820px), (max-height: 500px)').matches ? 256 : 384);
      await this.renderer.compileAsync(die, this.camera, this.scene).catch(() => {});
      this.made.set(id, { die, twin: makeDie(id, die), since: performance.now() });
    });
    return this.queue;
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (this.dead) return;
    for (const canvas of this.hosts.keys()) if (!canvas.isConnected) this.hosts.delete(canvas);
    if (this.hosts.size) this.emptyAt = 0;
    else this.emptyAt ||= now;
    if (this.emptyAt && now - this.emptyAt > KEEP_MS) return this.dispose();
    this.frame = requestAnimationFrame(this.tick);
    if (!this.hosts.size || now - this.last < 1_000 / RATE - 4) return;
    this.last = now;
    const start = performance.now();
    let drawn = 0;
    for (const host of this.hosts.values()) {
      const kind = this.made.get(host.die);
      if (!kind) continue;
      const ratio = Math.min(devicePixelRatio, 1.5);
      const w = Math.round(host.canvas.clientWidth * ratio);
      const h = Math.round(host.canvas.clientHeight * ratio);
      if (!w || !h) continue;
      if (host.canvas.width !== w || host.canvas.height !== h) Object.assign(host.canvas, { width: w, height: h });
      this.paint(host.canvas, host.die, host.pair, (now - kind.since) / 1000);
      drawn++;
      if (!host.live) {
        host.live = true;
        host.onLive(true);
      }
    }
    if (!drawn) return;
    // One long picture, such as the first of a new die, says little.
    this.cost += (Math.min(60, performance.now() - start) - this.cost) * 0.06;
    if (this.cost > SLOW_MS) this.dispose();
  };

  /** One picture of a made die, `t` seconds into its turn; at 0 it is the still picture, without the sparks. */
  paint(canvas: HTMLCanvasElement, id: DieId, pair: boolean, t: number): void {
    const { die, twin } = this.made.get(id)!;
    const ctx = canvas.getContext('2d')!;
    const [w, h] = [canvas.width, canvas.height];
    // The pair keeps room below for its reflection.
    const [vw, vh] = pair ? [Math.round(w * 0.952), Math.round(h * 0.819)] : [w, h];
    const [vx, vy] = pair ? [Math.round(w * 0.024), Math.round(h * 0.104)] : [0, 0];
    const [first, second] = this.actors;
    first.spin.clear().add(die);
    second.spin.clear();
    if (pair) second.spin.add(twin);
    const bob = Math.sin(t * 1.5) * 0.022;
    if (pair) {
      first.at.position.set(-0.4, -0.12 + bob, 0);
      first.at.rotation.set(0.42, 0, 0);
      first.spin.rotation.y = -0.62 + t * 0.42;
      second.at.position.set(0.46, 0.03 - bob, -0.16);
      second.at.rotation.set(0.5, 0, 0.3);
      second.spin.rotation.y = 0.42 - t * 0.36;
    } else {
      first.at.position.set(0, bob, 0);
      first.at.rotation.set(0.5, 0, 0.06);
      first.spin.rotation.y = -0.62 + t * 0.5;
    }
    this.rim.color.set(AIR[id].rim);
    this.camera.aspect = vw / vh;
    this.camera.position.z = pair ? 3.6 : 2.72;
    this.camera.updateProjectionMatrix();
    idleDice(t * 1000);
    const gl = this.renderer;
    const size = gl.getSize(new THREE.Vector2());
    // The drawing buffer only grows, so canvases of different sizes don't make it anew in every frame.
    if (size.x < vw || size.y < vh) gl.setSize(Math.max(size.x, vw), Math.max(size.y, vh), false);
    gl.setViewport(0, 0, vw, vh);
    gl.setScissor(0, 0, vw, vh);
    gl.setScissorTest(true);
    gl.render(this.scene, this.camera);
    const sheet = gl.domElement;
    const top = sheet.height - vh;
    ctx.clearRect(0, 0, w, h);
    if (pair) {
      // Upside down in the water, row by row, so the ripples bend it.
      const water = h * 0.8;
      const deep = h - water;
      const rows = 44;
      for (let i = 0; i < rows; i++) {
        const y = (i / rows) * deep;
        const from = water - vy - y - h * 0.02;
        const sway = Math.sin(i * 0.85 + t * 2.1) * (0.8 + i * 0.1) * (w / 840);
        ctx.globalAlpha = 0.6 * (1 - i / rows) ** 1.5;
        ctx.drawImage(sheet, 0, top + from, vw, Math.max(1, deep / rows), vx + sway, water + y, vw, deep / rows + 0.6);
      }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(sheet, 0, top, vw, vh, vx, vy, vw, vh);
    const spark = AIR[id].spark;
    if (spark && t) this.sparkle(ctx, w, h, spark, pair ? 11 : 6, t);
  }

  /** Four-pointed twinkles that come and go around the dice. */
  private sparkle(ctx: CanvasRenderingContext2D, w: number, h: number, colour: string, count: number, t: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const turn = t / 2.6 + i / count;
      const k = turn % 1;
      // Somewhere new every time round.
      const seed = Math.sin((Math.floor(turn) + 1) * 12.9 + i * 78.2) * 43758.5;
      const a = (seed - Math.floor(seed)) * Math.PI * 2;
      const far = 0.3 + ((i * 0.37) % 1) * 0.16;
      const x = w * (0.5 + Math.cos(a) * far);
      const y = h * (0.47 + Math.sin(a) * far * 0.86 - k * 0.05);
      const r = Math.min(w, h) * (0.035 + ((i * 0.61) % 1) * 0.035) * Math.sin(Math.PI * k);
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r + 0.1);
      halo.addColorStop(0, `rgb(${colour} / 0.7)`);
      halo.addColorStop(1, `rgb(${colour} / 0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const q = p % 2 ? r * 0.13 : r;
        ctx.lineTo(x + Math.sin((p * Math.PI) / 4) * q, y - Math.cos((p * Math.PI) / 4) * q);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  private dispose(): void {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.frame);
    for (const host of this.hosts.values()) host.onLive(false);
    this.hosts.clear();
    for (const { die } of this.made.values())
      die.traverse((o) => {
        const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
        mesh.geometry?.dispose();
        for (const m of [mesh.material ?? []].flat()) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
          m.dispose();
        }
      });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** True when the device was too slow for this; asking again would only stutter again. */
  get slow(): boolean {
    return this.dead && this.cost > SLOW_MS;
  }
}

let stage: DieStage | null = null;

/** Keeps a die turning on `canvas` until the canvas leaves the page or `stop` is called. */
export function turnDie(canvas: HTMLCanvasElement, die: DieId, pair: boolean, onLive: (live: boolean) => void): () => void {
  if (stage?.slow) return () => {};
  if (!stage || stage.gone) stage = new DieStage();
  const mine = stage;
  mine.add({ canvas, die, pair, onLive });
  return () => mine.remove(canvas);
}

/**
 * One picture of a die, `t` seconds into its turn. The files in assets/dice were taken with this from the browser's
 * console at t 0, so a die that starts to turn does so from its still picture without a jump.
 */
export async function pictureDie(die: DieId, pair: boolean, width: number, height: number, t = 0): Promise<HTMLCanvasElement> {
  if (!stage || stage.gone) stage = new DieStage();
  const mine = stage;
  await mine.make(die);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  mine.paint(canvas, die, pair, t);
  return canvas;
}
