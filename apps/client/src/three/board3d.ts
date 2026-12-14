import * as THREE from 'three';
import { sound } from '../audio/sound';
import { BOARD, isCountry, tileAt } from '@dicenasty/engine';
import type { GameState, PlayerId } from '@dicenasty/engine';
import { TOKEN_COLOR } from '../format';
import { el, reducedMotion, scaled, sleep } from '../view/dom';
import type { BoardRenderer, Purse } from '../view/renderer';
import { BOARD_SIZE, CORNER, GAP, TILE_HEIGHT, TILE_RECTS } from './layout';
import type { TileRect } from './layout';
import { buildIsland, type Island, type IslandSpec } from './island';
import { TileLabels } from './labels';
import { GOLD, boat, building, mat, token, wonder } from './models';
import { LOT, TileFace, dieFaceTextures, loadFlag } from './textures';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Fleet, type Obstacle } from './sailing';
import { createWater } from './water';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Tokens sharing a tile spread out by these offsets (fractions of the tile's short side). */
const CLUSTER = [
  [-0.2, -0.17],
  [0.2, -0.17],
  [-0.2, 0.19],
  [0.2, 0.19],
];

/** Which die face shows each value: BoxGeometry face order is +x, -x, +y, -y, +z, -z. */
const FACE_VALUES = [2, 5, 1, 6, 3, 4];
const FACE_NORMALS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];
const UP = new THREE.Vector3(0, 1, 0);
const FLASH_GOLD = new THREE.Color('#ffb627');
const DIE_SIZE = 0.62;
const DIE_REST_Y = DIE_SIZE / 2 + 0.02;

interface Hop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  duration: number;
  height: number;
}

interface TokenView {
  group: THREE.Group;
  hop: Hop | null;
  out: boolean;
}

interface DieAnim {
  start: number;
  duration: number;
  target: THREE.Quaternion;
  axis: THREE.Vector3;
  spins: number;
  base: THREE.Vector3;
  /** Where the throw starts, on the table plane; the die slides from here to `base`. */
  from: THREE.Vector3;
  /** Axis of the small rock it makes as it settles. */
  wobble: THREE.Vector3;
}

/** Ground contacts of a throw as fractions of its time: the fall, three shrinking bounces, then the settle. */
const BOUNCES = [
  { from: 0, to: 0.34, height: 1.7, fall: true },
  { from: 0.34, to: 0.58, height: 0.5, fall: false },
  { from: 0.58, to: 0.73, height: 0.17, fall: false },
  { from: 0.73, to: 0.81, height: 0.05, fall: false },
];
const SETTLE_AT = 0.81;

/** Height above the table `k` (0..1) into a throw. */
function throwHeight(k: number): number {
  for (const b of BOUNCES) {
    if (k > b.to) continue;
    const u = (k - b.from) / (b.to - b.from);
    return b.fall ? b.height * (1 - u * u) : 4 * b.height * u * (1 - u);
  }
  return 0;
}

interface Particle {
  mesh: THREE.Mesh;
  start: number;
  life: number;
  update: (t: number, m: THREE.Mesh) => void;
}

const COIN_GEO = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14);
const CONFETTI_GEO = new THREE.PlaneGeometry(0.09, 0.14);
const CONFETTI_MATS = ['#e5484d', '#ffb627', '#12a39a', '#4a90e2', '#a66bd3', '#ffffff'].map(
  (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
);

/** Frees the geometry of a removed building; materials are shared and stay cached. */
function disposeGeometry(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

/** Dice rest side by side across the screen (world +x−z is screen-right in the diagonal view). */
function diceSpot(i: number): THREE.Vector3 {
  const s = i === 0 ? -0.42 : 0.42;
  return new THREE.Vector3(s + 0.15, DIE_REST_Y, -s + 0.15);
}

/** Row tiles put their lot toward −z, column tiles toward −x: both point away from the camera. */
function awayFromCamera(rect: TileRect): { x: number; z: number } {
  return rect.side === 'left' || rect.side === 'right' ? { x: -1, z: 0 } : { x: 0, z: -1 };
}

/** Camera direction: from the START corner (+x, +z), looking across the board like a tabletop game. */
const AZIMUTH = Math.PI / 4;
const ELEVATION = THREE.MathUtils.degToRad(38);

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** The Three.js board: tiles, buildings, tokens, dice and effects over an animated sea. */
export class Board3D implements BoardRenderer {
  readonly el: HTMLElement;
  onTileClick: (index: number) => void = () => {};
  onTileInspect: (index: number) => void = () => {};
  /** Half-size of the open water inside the ring of tiles, where the HUD can put the roll control. */
  readonly lagoonHalf = BOARD_SIZE / 2 - CORNER - GAP;
  readonly boardHalf = BOARD_SIZE / 2;
  /** Where each token is drawn; lags behind the game state while a move animates. */
  readonly shownAt = new Map<PlayerId, number>();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
  private readonly faces: TileFace[] = [];
  private readonly faceMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>[] = [];
  /** Glowing gold frame that follows the tile under the pointer. */
  private readonly hoverFrame = hoverFrame();
  private readonly buildings = new Map<number, { key: string; group: THREE.Group; appear: number }>();
  private readonly tokens = new Map<PlayerId, TokenView>();
  private readonly dice: THREE.Mesh[] = [];
  private readonly diceAnim: (DieAnim | null)[] = [null, null];
  private readonly particles: Particle[] = [];
  private readonly flashes = new Map<number, number>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly turnRing: THREE.Mesh;
  private readonly water = createWater();
  private fleet!: Fleet;
  private islands: Island[] = [];
  private lastFrame = performance.now();
  private pickable = new Set<number>();
  private readonly labels = new TileLabels();
  private hovered = -1;
  private state: GameState | null = null;
  private firstRender = true;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Zoom the player asked for and the eased value on screen; 1 frames the whole board. */
  private zoomWanted = 1;
  private zoomShown = 1;
  /** Board point a zoomed camera centres on: the current token, unless the player dragged the view. */
  private readonly focus = new THREE.Vector3();
  private readonly focusShown = new THREE.Vector3();
  private manualFocus = false;
  private lastCurrent = -1;
  /** Camera distance and view offset that frame the whole board, from `fitCamera`. */
  private fit = { dist: 30, dx: 0, dy: 0, w: 1, h: 1 };
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private pinch: { spread: number; zoom: number } | null = null;
  private suppressClick = false;
  onZoom: (zoom: number) => void = () => {};
  private readonly t0 = performance.now();
  /** Frame-time watch for `adaptQuality`, same rule as Chef Intern. */
  private quality = { average: 1 / 60, slowFor: 0, settling: 2, ratio: 1 };

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.quality.ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.el = el('div', { class: 'stage3d' });
    this.renderer.domElement.setAttribute('aria-label', 'Game board');
    this.renderer.domElement.setAttribute('role', 'img');
    this.el.append(this.renderer.domElement, this.labels.el);

    this.scene.background = new THREE.Color('#1fa3c9');
    // A generated studio environment gives glossy props soft reflections without image files (as in Chef Intern).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.buildLights();
    this.scene.add(this.water.mesh);
    this.buildBoard();
    this.buildScenery();
    this.buildDice();
    this.turnRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 32), mat(GOLD, { emissive: '#ffb627' }));
    this.turnRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.turnRing);
    this.scene.add(this.hoverFrame);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    canvas.addEventListener('pointerleave', () => (this.hovered = -1));
    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.setZoom(this.zoomWanted * Math.exp(-e.deltaY * 0.0015));
      },
      { passive: false },
    );
    canvas.addEventListener('click', (e) => {
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      const index = this.pick(e);
      if (index < 0) return;
      if (this.pickable.size > 0) {
        if (this.pickable.has(index)) this.onTileClick(index);
      } else this.onTileInspect(index);
    });
    new ResizeObserver(() => this.resize()).observe(this.el);

    // Fonts and flags arrive asynchronously; redraw the faces once they can be painted.
    const flags = BOARD.filter(isCountry).map((t) => loadFlag(t.flag));
    void Promise.all([document.fonts.ready, ...flags]).then(() => this.repaintFaces());

    this.renderer.setAnimationLoop(() => this.frame());
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** Keeps the board clear of the HUD: the camera fits the board inside the free rectangle. */
  setInsets(insets: Insets): void {
    this.insets = insets;
    this.resize();
  }

  // ---------------------------------------------------------------- scene building

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight('#e8f7ff', '#e9c98f', 1.1));
    const sun = new THREE.DirectionalLight('#fff0d8', 2.9);
    // Light comes from the back-left of the diagonal view so buildings cast shadows toward the player.
    sun.position.set(-7, 13, 2);
    const fill = new THREE.DirectionalLight('#bfd4ff', 0.5);
    fill.position.set(8, 6, 9);
    this.scene.add(fill);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = s.bottom = -9;
    s.right = s.top = 9;
    s.near = 1;
    s.far = 40;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
  }

  private buildBoard(): void {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(BOARD_SIZE + 0.5, 0.36, BOARD_SIZE + 0.5), mat('#d7a85a'));
    frame.position.y = -0.18;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.scene.add(frame);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(BOARD_SIZE + 0.62, 0.12, BOARD_SIZE + 0.62), mat('#a8731c'));
    trim.position.y = -0.32;
    this.scene.add(trim);

    const center = 7 + GAP * 6;
    const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(center, center), new THREE.MeshStandardMaterial({ map: centerTexture(), roughness: 0.6 }));
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.y = 0.005;
    lagoon.receiveShadow = true;
    this.scene.add(lagoon);

    const side = mat('#ead2a0');
    for (const rect of TILE_RECTS) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rect.w, TILE_HEIGHT, rect.d), side);
      slab.position.set(rect.x, TILE_HEIGHT / 2, rect.z);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.userData.index = rect.index;
      this.scene.add(slab);

      const face = new TileFace(rect);
      // The face lights itself a little through its own texture so small print stays crisp.
      const top = new THREE.Mesh(
        new THREE.PlaneGeometry(rect.w, rect.d),
        new THREE.MeshStandardMaterial({ map: face.texture, emissiveMap: face.texture, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.85 }),
      );
      top.rotation.x = -Math.PI / 2;
      top.position.set(rect.x, TILE_HEIGHT + 0.002, rect.z);
      top.receiveShadow = true;
      top.userData.index = rect.index;
      this.scene.add(top);
      this.faces.push(face);
      this.faceMeshes.push(top);

      const tile = tileAt(rect.index);
      if (tile.kind === 'wonder') {
        const model = wonder(tile.id);
        model.position.copy(this.lotPosition(rect));
        // Face the wonder toward the viewer's corner of the board.
        model.rotation.y = Math.PI / 4;
        this.scene.add(model);
      }
    }
  }

  private buildScenery(): void {
    // An archipelago around the board: harbour towns framing the lower corners, villages, a resort, atolls and a
    // mountain behind; extra islands far ahead and behind fill the taller view on phones.
    const Q = Math.PI / 4;
    const specs: IslandSpec[] = [
      { x: -1.6, z: 10.6, r: 2.5, kind: 'harbour', seed: 11, facing: -Q + 0.3 },
      { x: 10.6, z: -1.6, r: 2.5, kind: 'harbour', seed: 23, facing: 3 * Q - 0.3 },
      { x: -10, z: -1.4, r: 2.3, kind: 'village', seed: 37, facing: 0.35 },
      { x: -1.4, z: -10, r: 2.1, kind: 'resort', seed: 41, facing: Math.PI / 2 - 0.35 },
      { x: -11, z: -11, r: 3.1, kind: 'mountain', seed: 53, facing: Q },
      { x: -9.4, z: 6.4, r: 1.5, kind: 'atoll', seed: 67, facing: Q },
      { x: 6.4, z: -9.4, r: 1.6, kind: 'jungle', seed: 71, facing: Q },
      { x: 3.6, z: -15, r: 2.1, kind: 'village', seed: 83, facing: Math.PI / 2 },
      { x: -15, z: 3.6, r: 2.1, kind: 'jungle', seed: 97, facing: 0 },
      { x: 10.8, z: 10.8, r: 2.4, kind: 'resort', seed: 101, facing: -3 * Q },
      { x: -20, z: -17, r: 4, kind: 'mountain', seed: 113, facing: Q },
      { x: -11, z: -25, r: 3, kind: 'jungle', seed: 127, facing: Q },
      { x: -26, z: -7, r: 3, kind: 'village', seed: 131, facing: Q },
    ];
    this.islands = specs.map((spec) => buildIsland(spec));
    const obstacles: Obstacle[] = [{ kind: 'square', half: BOARD_SIZE / 2 + 0.6 }];
    for (const island of this.islands) {
      this.scene.add(island.group);
      obstacles.push({ kind: 'circle', x: island.group.position.x, z: island.group.position.z, r: island.reach + 0.3 });
    }
    this.water.setLand((x, z) => {
      let h = -Infinity;
      for (const island of this.islands) h = Math.max(h, island.heightAt(x, z));
      return h;
    });
    this.fleet = new Fleet(this.scene, obstacles);
    [1.1, 1.4, 0.5].forEach((size, i) => {
      const b = boat('#ffffff', i);
      this.scene.add(b);
      this.fleet.add(b, -Math.PI * 0.75 + (i - 1) * 1.3, size);
    });
  }

  private buildDice(): void {
    const geo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_SIZE * 0.16);
    // Lacquered ivory: a clearcoat over a slightly rough base catches the studio light on the rounded edges.
    const materials = FACE_VALUES.map((v) => {
      const { map, bump } = dieFaceTextures(v);
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
    });
    for (let i = 0; i < 2; i++) {
      const die = new THREE.Mesh(geo, materials);
      die.castShadow = true;
      die.position.copy(diceSpot(i));
      die.quaternion.copy(this.restingQuaternion(i === 0 ? 5 : 2, 0.4 - i * 0.7));
      this.dice.push(die);
      this.scene.add(die);
    }
  }

  /** Centre of the building lot: the part of the tile away from the camera, so labels stay in front. */
  private lotPosition(rect: TileRect): THREE.Vector3 {
    const dir = awayFromCamera(rect);
    const depth = dir.x !== 0 ? rect.w : rect.d;
    const shift = depth / 2 - (depth * LOT) / 2;
    return new THREE.Vector3(rect.x + dir.x * shift, TILE_HEIGHT, rect.z + dir.z * shift);
  }

  // ---------------------------------------------------------------- BoardRenderer

  render(state: GameState, pickable: number[] = []): void {
    this.state = state;
    // A new turn brings a dragged view back to following the player.
    if (state.current !== this.lastCurrent) this.manualFocus = false;
    this.lastCurrent = state.current;
    this.pickable = new Set(pickable);
    for (const face of this.faces) face.update(state);
    this.labels.update(state, this.pickable);
    this.renderBuildings(state);
    this.renderTokens(state);
    this.renderer.domElement.style.cursor = '';
    this.firstRender = false;
  }

  private repaintFaces(): void {
    if (this.state) for (const face of this.faces) face.update(this.state, true);
  }

  private renderBuildings(state: GameState): void {
    for (const rect of TILE_RECTS) {
      const tile = tileAt(rect.index);
      if (tile.kind !== 'country' && tile.kind !== 'wonder') continue;
      const prop = state.properties[rect.index];
      const owner = prop && state.players.find((p) => p.id === prop.owner);
      const key = prop && owner ? `${owner.token}|${prop.level}` : '';
      const current = this.buildings.get(rect.index);
      if (current?.key === key) continue;
      if (current) {
        this.scene.remove(current.group);
        disposeGeometry(current.group);
      }
      if (!key || !prop || !owner) {
        this.buildings.delete(rect.index);
        continue;
      }
      // Wonders already have their model; ownership adds a flag beside it.
      const group = tile.kind === 'wonder' ? building(0, TOKEN_COLOR[owner.token]) : building(prop.level, TOKEN_COLOR[owner.token]);
      const pos = this.lotPosition(rect);
      if (tile.kind === 'wonder') {
        const dir = awayFromCamera(rect);
        pos.add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.34));
      }
      group.position.copy(pos);
      this.scene.add(group);
      this.buildings.set(rect.index, { key, group, appear: this.firstRender ? 0 : performance.now() });
    }
  }

  private renderTokens(state: GameState): void {
    for (const p of state.players) {
      let view = this.tokens.get(p.id);
      if (!view) {
        view = { group: token(p.token), hop: null, out: false };
        this.scene.add(view.group);
        this.tokens.set(p.id, view);
      }
      if (!this.shownAt.has(p.id)) this.shownAt.set(p.id, p.position);
      view.out = p.bankrupt;
      view.group.visible = !p.bankrupt;
    }
    this.placeTokens(true);
  }

  /** Target spot of every token on its shown tile; `snap` jumps idle tokens straight there. */
  private placeTokens(snap = false): void {
    const byTile = new Map<number, PlayerId[]>();
    for (const [id, pos] of this.shownAt) {
      if (this.tokens.get(id)?.out) continue;
      byTile.set(pos, [...(byTile.get(pos) ?? []), id]);
    }
    for (const [pos, ids] of byTile) {
      ids.forEach((id, i) => {
        const view = this.tokens.get(id)!;
        if (view.hop) return;
        const target = this.tokenSpot(pos, i, ids.length);
        view.group.userData.target = target;
        if (snap && this.firstRender) view.group.position.copy(target);
      });
    }
  }

  private tokenSpot(tile: number, i: number, count: number): THREE.Vector3 {
    const rect = TILE_RECTS[tile];
    const size = Math.min(rect.w, rect.d);
    const dir = awayFromCamera(rect);
    // Stand where the building lot meets the label, so the country name stays readable in front.
    const outer = rect.side === 'corner' ? 0 : -(dir.x !== 0 ? rect.w : rect.d) * (0.5 - LOT);
    const [dx, dz] = count === 1 ? [0, 0] : CLUSTER[i];
    return new THREE.Vector3(rect.x - dir.x * outer + dx * size, TILE_HEIGHT, rect.z - dir.z * outer + dz * size);
  }

  async walk(playerId: PlayerId, to: number): Promise<void> {
    const ms = reducedMotion() ? 40 : 190;
    let pos = this.shownAt.get(playerId) ?? 0;
    while (pos !== to) {
      pos = (pos + 1) % TILE_RECTS.length;
      this.startHop(playerId, pos, scaled(ms), 0.45);
      sound.play('hop');
      await sleep(ms);
    }
    this.finishHop(playerId);
  }

  async fly(playerId: PlayerId, to: number): Promise<void> {
    const ms = reducedMotion() ? 60 : 700;
    this.startHop(playerId, to, scaled(ms), 2.6);
    await sleep(ms);
    this.finishHop(playerId);
  }

  private startHop(playerId: PlayerId, to: number, duration: number, height: number): void {
    const view = this.tokens.get(playerId);
    if (!view) return;
    this.shownAt.set(playerId, to);
    const others = [...this.shownAt].filter(([id, p]) => p === to && !this.tokens.get(id)?.out).map(([id]) => id);
    view.hop = {
      from: view.group.position.clone(),
      to: this.tokenSpot(to, others.indexOf(playerId), others.length),
      start: performance.now(),
      duration,
      height,
    };
  }

  private finishHop(playerId: PlayerId): void {
    const view = this.tokens.get(playerId);
    if (!view?.hop) return;
    view.group.position.copy(view.hop.to);
    view.hop = null;
    this.placeTokens();
  }

  /** Throws both dice from the camera side: they fall, bounce three times as they slide in, tumble and settle. */
  async rollDice(values: [number, number]): Promise<void> {
    const ms = reducedMotion() ? 80 : 1_250;
    values.forEach((v, i) => {
      const base = diceSpot(i);
      const reach = 1.5 + Math.random() * 0.5;
      const from = base.clone().add(new THREE.Vector3(reach + (Math.random() - 0.5) * 0.4, 0, reach + (Math.random() - 0.5) * 0.4));
      const travel = base.clone().sub(from).setY(0).normalize();
      // Rolling forward means turning about the horizontal axis across the direction of travel, plus some wobble.
      const roll = new THREE.Vector3().crossVectors(UP, travel).normalize();
      const axis = roll.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7)).normalize();
      this.diceAnim[i] = {
        start: performance.now() + i * 60,
        duration: scaled(ms),
        target: this.restingQuaternion(v, (Math.random() - 0.5) * 0.9),
        axis,
        spins: Math.PI * 2 * (2 + Math.floor(Math.random() * 2)) + Math.random() * Math.PI,
        base,
        from,
        wobble: travel.clone().applyAxisAngle(UP, Math.PI / 2),
      };
    });
    await sleep(ms + 200);
  }

  /** Orientation with `value` facing up, turned by `yaw` around the vertical. */
  private restingQuaternion(value: number, yaw: number): THREE.Quaternion {
    const normal = FACE_NORMALS[FACE_VALUES.indexOf(value)];
    const up = new THREE.Quaternion().setFromUnitVectors(normal, UP);
    return new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(up);
  }

  flash(tile: number): void {
    this.flashes.set(tile, performance.now());
  }

  coins(from: Purse, to: Purse): void {
    const a = this.pursePosition(from);
    const b = this.pursePosition(to);
    const gold = mat(GOLD, { metal: 0.7, rough: 0.3, emissive: '#5a3a00' });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(COIN_GEO, gold);
      m.castShadow = true;
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4);
      this.spawn(m, i * 55, 650, (t, mesh) => {
        const e = easeOut(t);
        mesh.position.lerpVectors(a, b, e).add(jitter.clone().multiplyScalar(Math.sin(Math.PI * t)));
        mesh.position.y += Math.sin(Math.PI * t) * 1.6;
        mesh.rotation.set(t * 9, t * 4, 0);
        mesh.visible = t < 0.98;
      });
    }
  }

  confetti(tile: number): void {
    const rect = TILE_RECTS[tile];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(CONFETTI_GEO, CONFETTI_MATS[i % CONFETTI_MATS.length]);
      const start = new THREE.Vector3(rect.x + (Math.random() - 0.5) * 1.6, 2.8 + Math.random() * 1.2, rect.z + (Math.random() - 0.5) * 1.6);
      const drift = new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2);
      const spin = Math.random() * 12;
      this.spawn(m, Math.random() * 200, 1700, (t, mesh) => {
        mesh.position.copy(start).addScaledVector(drift, t);
        mesh.position.y = start.y - t * t * 3.2;
        mesh.rotation.set(t * spin, t * spin * 0.7, 0);
        mesh.visible = mesh.position.y > TILE_HEIGHT;
      });
    }
    this.flash(tile);
  }

  private spawn(mesh: THREE.Mesh, delay: number, life: number, update: Particle['update']): void {
    mesh.visible = false;
    this.scene.add(mesh);
    this.particles.push({ mesh, start: performance.now() + scaled(delay), life: scaled(life), update });
  }

  private pursePosition(purse: Purse): THREE.Vector3 {
    if (purse === 'bank') return new THREE.Vector3(0, 0.6, 0);
    const view = this.tokens.get(purse);
    return view ? view.group.position.clone().add(new THREE.Vector3(0, 0.4, 0)) : new THREE.Vector3(0, 0.6, 0);
  }

  // ---------------------------------------------------------------- input

  private pick(e: PointerEvent | MouseEvent): number {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.faceMeshes, false)[0];
    return hit ? (hit.object.userData.index as number) : -1;
  }

  // ---------------------------------------------------------------- zoom & pan

  static readonly MIN_ZOOM = 1;
  static readonly MAX_ZOOM = 2.6;

  get zoom(): number {
    return this.zoomWanted;
  }

  /** True while the camera is closer than the whole-board view. */
  get zoomed(): boolean {
    return this.zoomShown > 1.03;
  }

  setZoom(zoom: number): void {
    const next = Math.round(THREE.MathUtils.clamp(Number.isFinite(zoom) ? zoom : 1, Board3D.MIN_ZOOM, Board3D.MAX_ZOOM) * 100) / 100;
    if (next === this.zoomWanted) return;
    this.zoomWanted = next;
    if (next === 1) this.manualFocus = false;
    this.onZoom(next);
  }

  private onPointerDown(e: PointerEvent): void {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.pinch = { spread: this.spread(), zoom: this.zoomWanted };
      this.drag = null;
    } else if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, moved: false };
  }

  private onPointerUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag?.moved) this.suppressClick = true;
    if (this.pointers.size === 0) this.drag = null;
  }

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** Board point (y = 0) under a screen position, or null when the ray misses the plane. */
  private groundAt(x: number, y: number): THREE.Vector3 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  }

  /** Drags the zoomed view or pinches the zoom; returns true when the pointer is busy doing so. */
  private steer(e: PointerEvent): boolean {
    if (!this.pointers.has(e.pointerId)) return false;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      if (this.pinch.spread > 0) this.setZoom(this.pinch.zoom * (this.spread() / this.pinch.spread));
      return true;
    }
    const drag = this.drag;
    if (!drag || !this.zoomed) return false;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return false;
    const from = this.groundAt(drag.x, drag.y);
    const to = this.groundAt(e.clientX, e.clientY);
    drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!from || !to) return true;
    if (!this.manualFocus) this.focus.copy(this.focusShown);
    this.manualFocus = true;
    const k = Math.min(1, (this.zoomShown - 1) / 0.5) || 1;
    this.focus.add(from.sub(to).divideScalar(k));
    this.focusShown.copy(this.focus);
    this.clampFocus();
    this.focusShown.copy(this.focus);
    return true;
  }

  private clampFocus(): void {
    const half = BOARD_SIZE / 2;
    this.focus.x = THREE.MathUtils.clamp(this.focus.x, -half, half);
    this.focus.z = THREE.MathUtils.clamp(this.focus.z, -half, half);
    this.focus.y = 0;
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.steer(e)) {
      this.hovered = -1;
      this.renderer.domElement.style.cursor = 'grabbing';
      return;
    }
    const index = this.pick(e);
    // Any tile can be inspected; while picking, only the offered tiles respond.
    this.hovered = this.pickable.size === 0 || this.pickable.has(index) ? index : -1;
    this.renderer.domElement.style.cursor = this.hovered >= 0 ? 'pointer' : '';
  }

  // ---------------------------------------------------------------- camera & loop

  private resize(): void {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.fitCamera(w, h);
  }

  /** Finds the closest camera distance at which the whole board fits the free area, then centres it there. */
  private fitCamera(w: number, h: number): void {
    const { top, right, bottom, left } = this.insets;
    const freeW = Math.max(120, w - left - right);
    const freeH = Math.max(120, h - top - bottom);
    const half = BOARD_SIZE / 2 + 0.3;
    const corners = [
      new THREE.Vector3(-half, 0, -half),
      new THREE.Vector3(half, 0, -half),
      new THREE.Vector3(-half, 0, half),
      new THREE.Vector3(half, 0, half),
      new THREE.Vector3(-half, 1.2, -half),
      new THREE.Vector3(half, 1, -half),
      new THREE.Vector3(-half, 1, half),
      // The frame's lower edge at the front corner, so START never touches the screen edge.
      new THREE.Vector3(half, -0.45, half),
      new THREE.Vector3(half, 0.9, half),
    ];
    this.camera.clearViewOffset();
    const place = (dist: number) => {
      const flat = Math.cos(ELEVATION) * dist;
      this.camera.position.set(Math.sin(AZIMUTH) * flat, Math.sin(ELEVATION) * dist, Math.cos(AZIMUTH) * flat);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of corners) {
        const p = c.clone().project(this.camera);
        const x = ((p.x + 1) / 2) * w;
        const y = ((1 - p.y) / 2) * h;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      return { minX, maxX, minY, maxY };
    };
    let lo = 6;
    let hi = 120;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const b = place(mid);
      if (b.maxX - b.minX <= freeW && b.maxY - b.minY <= freeH) hi = mid;
      else lo = mid;
    }
    const box = place(hi);
    const dx = (box.minX + box.maxX) / 2 - (left + freeW / 2);
    const dy = (box.minY + box.maxY) / 2 - (top + freeH / 2);
    this.fit = { dist: hi, dx, dy, w, h };
    this.placeCamera(true);
  }

  /**
   * Puts the camera at the fitted distance divided by the zoom. Zooming in also moves the aim from the
   * board centre to the focus point, and the focus to the middle of the free screen area.
   */
  private placeCamera(refit: boolean): void {
    const { dist, dx, dy, w, h } = this.fit;
    const { top, right, bottom, left } = this.insets;
    const k = THREE.MathUtils.clamp((this.zoomShown - 1) / 0.5, 0, 1);
    const target = this.focusShown.clone().multiplyScalar(k);
    const d = dist / this.zoomShown;
    const flat = Math.cos(ELEVATION) * d;
    this.camera.clearViewOffset();
    this.camera.position.set(target.x + Math.sin(AZIMUTH) * flat, Math.sin(ELEVATION) * d, target.z + Math.cos(AZIMUTH) * flat);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    const freeX = left + Math.max(120, w - left - right) / 2 - w / 2;
    const freeY = top + Math.max(120, h - top - bottom) / 2 - h / 2;
    this.camera.setViewOffset(w, h, THREE.MathUtils.lerp(dx, -freeX, k), THREE.MathUtils.lerp(dy, -freeY, k), w, h);
    this.camera.updateProjectionMatrix();
    this.labels.layout((x, y, z) => this.screenPoint(x, y, z), refit);
    this.onLayout();
  }

  /** Eases zoom and focus toward their targets; moves the camera only while something changes. */
  private easeCamera(): void {
    if (!this.manualFocus) {
      const s = this.state;
      const view = s && !s.winner ? this.tokens.get(s.players[s.current].id) : undefined;
      if (view) this.focus.copy(view.group.position);
      this.clampFocus();
    }
    const zoomGap = this.zoomWanted - this.zoomShown;
    const focusGap = this.focus.distanceTo(this.focusShown);
    if (Math.abs(zoomGap) < 0.002 && (focusGap < 0.005 || this.zoomShown <= 1.0005)) {
      if (zoomGap !== 0 && Math.abs(zoomGap) < 0.002) {
        this.zoomShown = this.zoomWanted;
        this.placeCamera(false);
      }
      return;
    }
    this.zoomShown += zoomGap * 0.18;
    this.focusShown.lerp(this.focus, 0.1);
    this.placeCamera(false);
  }

  /** Called after the camera moves, so the HUD can pin controls to board positions. */
  onLayout: () => void = () => {};

  /** Screen position (CSS px, relative to the canvas) of a point on the board. */
  screenPoint(x: number, y: number, z: number): { x: number; y: number } {
    const p = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.el.clientWidth, y: ((1 - p.y) / 2) * this.el.clientHeight };
  }

  /** A phone that stays under ~42 fps for two seconds renders at a lower pixel ratio, a quarter step at a time. */
  private adaptQuality(dt: number): void {
    const q = this.quality;
    if (dt > 0.25 || document.hidden) return;
    if (q.settling > 0) {
      q.settling -= dt;
      return;
    }
    q.average += (dt - q.average) * 0.05;
    q.slowFor = q.average > 1 / 42 ? q.slowFor + dt : 0;
    if (q.slowFor < 2 || q.ratio <= 1) return;
    q.slowFor = 0;
    q.average = 1 / 60;
    q.settling = 1;
    q.ratio = Math.max(1, q.ratio - 0.25);
    this.renderer.setPixelRatio(q.ratio);
    this.resize();
  }

  private frame(): void {
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    this.easeCamera();
    this.water.update(t);

    this.adaptQuality((now - this.lastFrame) / 1000);
    this.fleet.update((now - this.lastFrame) / 1000, t);
    for (const island of this.islands) island.update(t);
    this.lastFrame = now;

    for (const view of this.tokens.values()) {
      const g = view.group;
      if (view.hop) {
        const k = clamp01((now - view.hop.start) / view.hop.duration);
        g.position.lerpVectors(view.hop.from, view.hop.to, k);
        g.position.y += Math.sin(Math.PI * k) * view.hop.height;
        const squash = 1 + Math.sin(Math.PI * k) * 0.12;
        g.scale.set(1 / squash, squash, 1 / squash);
      } else {
        const target = g.userData.target as THREE.Vector3 | undefined;
        if (target) g.position.lerp(target, 0.2);
        g.scale.setScalar(1);
      }
    }

    const s = this.state;
    const current = s && !s.winner ? this.tokens.get(s.players[s.current].id) : undefined;
    this.turnRing.visible = !!current && !current.out;
    if (current) {
      this.turnRing.position.set(current.group.position.x, current.group.position.y + 0.02, current.group.position.z);
      this.turnRing.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
    }

    for (const [i, die] of this.dice.entries()) {
      const anim = this.diceAnim[i];
      if (!anim) continue;
      const k = clamp01((now - anim.start) / anim.duration);
      // Sliding slows with every bounce; spinning dies away by the time it settles.
      const slide = easeOut(clamp01(k / SETTLE_AT));
      const spin = new THREE.Quaternion().setFromAxisAngle(anim.axis, anim.spins * (1 - slide));
      const rest = clamp01((k - SETTLE_AT) / (1 - SETTLE_AT));
      const rock = new THREE.Quaternion().setFromAxisAngle(anim.wobble, k < SETTLE_AT ? 0 : 0.09 * Math.sin(rest * Math.PI * 3) * (1 - rest));
      die.quaternion.copy(rock.multiply(spin.multiply(anim.target)));
      die.position.lerpVectors(anim.from, anim.base, slide);
      die.position.y = anim.base.y + throwHeight(k);
      if (k >= 1) this.diceAnim[i] = null;
    }

    for (const [index, b] of this.buildings) {
      if (!b.appear) continue;
      const k = clamp01((now - b.appear) / scaled(480));
      const back = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
      b.group.scale.setScalar(Math.max(0.01, back));
      if (k >= 1) this.buildings.set(index, { ...b, appear: 0 });
    }

    const dim = this.pickable.size > 0;
    for (const m of this.faceMeshes) {
      const index = m.userData.index as number;
      const flashAt = this.flashes.get(index);
      let glow = 0;
      if (flashAt !== undefined) {
        const k = (now - flashAt) / scaled(700);
        if (k >= 1) this.flashes.delete(index);
        else glow = Math.sin(Math.PI * k) * 0.6;
      }
      if (this.pickable.has(index)) glow = Math.max(glow, (index === this.hovered ? 0.55 : 0.22) + Math.sin(t * 5) * 0.1);
      else if (!dim && index === this.hovered) glow = Math.max(glow, 0.3);
      m.material.emissive.setScalar(0.3).add(FLASH_GOLD.clone().multiplyScalar(glow));
      m.material.emissiveIntensity = 1;
      m.material.color.setScalar(dim && !this.pickable.has(index) ? 0.55 : 1);
    }
    const hovered = this.hovered >= 0 ? TILE_RECTS[this.hovered] : null;
    this.hoverFrame.visible = !!hovered;
    if (hovered) {
      this.hoverFrame.position.set(hovered.x, TILE_HEIGHT + 0.015, hovered.z);
      this.hoverFrame.scale.set(hovered.w + 0.14, hovered.d + 0.14, 1);
      (this.hoverFrame.material as THREE.MeshBasicMaterial).opacity = 0.85 + Math.sin(t * 6) * 0.15;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (now < p.start) continue;
      const k = (now - p.start) / p.life;
      if (k >= 1) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.visible = true;
      p.update(k, p.mesh);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

/** Lagoon centre: shallow water rings with the game's name painted on it. */
function centerTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const paint = () => {
    const g = ctx.createRadialGradient(size / 2, size * 0.45, 40, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, '#7fdcea');
    g.addColorStop(0.55, '#1fa3c9');
    g.addColorStop(1, '#0b6d8f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 3;
    for (let r = 40; r < size; r += 46) {
      ctx.beginPath();
      ctx.arc(size * 0.3, size * 0.4, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    // The camera looks along the board diagonal, so the logo is drawn turned 45° to read level on screen.
    ctx.translate(size * 0.3, size * 0.3);
    ctx.rotate(-Math.PI / 4);
    ctx.font = '150px "Lilita One", sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 26;
    ctx.strokeStyle = '#1d2b4f';
    ctx.strokeText('Dicenasty', 0, 0);
    ctx.fillStyle = '#e0a93b';
    ctx.fillText('Dicenasty', 0, 0);
    ctx.restore();
    texture.needsUpdate = true;
  };
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  paint();
  void document.fonts.load('150px "Lilita One"').then(paint);
  return texture;
}

/** A flat gold frame with a soft outer glow, laid over a tile and scaled to its size. */
function hoverFrame(): THREE.Mesh {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const inset = 24;
  ctx.fillStyle = 'rgba(255, 220, 90, 0.16)';
  ctx.beginPath();
  ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, 26);
  ctx.fill();
  ctx.shadowColor = '#ffb800';
  ctx.shadowBlur = 24;
  ctx.strokeStyle = '#ffc61a';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, 26);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff6c9';
  ctx.lineWidth = 6;
  ctx.stroke();
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}
