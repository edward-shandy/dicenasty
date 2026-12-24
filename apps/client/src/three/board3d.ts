import * as THREE from 'three';
import { sound } from '../audio/sound';
import { BOARD, allied, isCountry, tileAt, wondersOwned } from '@dicenasty/engine';
import type { DieId, GameState, PlayerId } from '@dicenasty/engine';
import { TOKEN_COLOR } from '../format';
import { el, reducedMotion, scaled, sleep } from '../view/dom';
import type { BoardRenderer, Purse } from '../view/renderer';
import { BOARD_SIZE, CORNER, GAP, TILE_HEIGHT, TILE_RECTS } from './layout';
import type { TileRect } from './layout';
import { kitCount } from './kit';
import { loadMatch } from './stages';
import { Marks } from './marks';
import { setTiles } from '../view/moments';
import { WONDERS, World, paint, prop, toWorld, worldTime } from './world';
import { Corners, JET_TILE } from './corners';
import { DriftLanterns, Halos, bakeLamps, findLamps, releaseLamps } from './lights';
import { Surf } from './surf';
import { GRADES, graphics } from './graphics';
import type { Mood, Theme } from './theme';
import { TileLabels } from './labels';
import { TEAM } from '../view/teams';
import { DIE_SIZE, FACE_VALUES, idleDice, makeDie } from './dice';
import { ThrowShow } from './show';
import { LOOKS } from './throwlooks';
import { faceTurn, findTumble, finish } from './tumble';
import type { Tumble } from './tumble';
import { Hero } from './hero';
import type { Ending } from './hero';
import { GOLD, building, cachedMaterials, mat, token, wonder } from './models';
import { release } from './release';
import { LOT, TileFace, loadFlag } from './textures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Fleet, type Obstacle } from './sailing';
import { createWater, waveHeight } from './water';

export interface BoardOptions {
  theme: Theme;
  mood: Mood;
  /** Open on the theme's island and pull back to the board; off when joining a match already under way. */
  intro: boolean;
}

/** The opening shot, in ms: how long it rests on the island, then how long it takes to pull back. */
const INTRO_HOLD = 900;
const INTRO_PULL = 2_100;

/** Pieces win from anything standing less than this far in front of them, or the house or wonder on their own tile would hide them. */
const PIECE_FORWARD = 1.4;
/** The near plane, as a part of the camera's distance. */
const NEAR_PART = 0.35;

/** Shortest time between two frames, in ms. Fast 120 Hz screens draw every other frame: half the heat, same look. */
const FRAME_MIN = 9.5;

/** Shadows are redrawn at least this often in frames, for whatever moves without being tracked. */
const SHADOW_REST = 40;

/** Upright screens keep their free sea above and below the board, so the islands sit there instead of at the sides. */
const isTall = (): boolean => innerWidth < innerHeight;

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

/** On a corner tokens line up in front of what stands there: to the right and toward the camera, per number of tokens. */
const CORNER_SPOTS: [number, number][][] = [
  [],
  [[0, 0.17]],
  [[-0.2, 0.17], [0.2, 0.17]],
  [[-0.37, 0.08], [0, 0.2], [0.37, 0.08]],
  [[-0.6, 0.03], [-0.2, 0.17], [0.2, 0.17], [0.6, 0.03]],
];

/** The lacquer band around the board, in a colour that belongs to the world. */
const LACQUER: Record<Theme, string> = { nusantara: '#0c6b56', sakura: '#a01c33', mediterranean: '#1b4fae', alpine: '#1f3f73', volcano: '#5a1f46' };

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
  hero: Hero | null;
  /** How the match ended for them. */
  end: Ending;
  /** Heroes make room when they share a tile. */
  shares: boolean;
}

/** A throw being shown: the dice are first scooped up from where they lay, then let go. */
interface Throw {
  start: number;
  kind: DieId;
  tumble: Tumble;
  /** Turns each die's painted faces so that its number lands on top. */
  faces: THREE.Quaternion[];
  from: { position: THREE.Vector3; turn: THREE.Quaternion; size: number }[];
  /** Knocks shown so far. */
  hits: number;
}

/** The scoop, in ms. */
const SCOOP = 260;
/** Knocks older than this, in seconds, are not made up for: the tab was away. */
const STALE = 0.12;

/** A pair of dice lifting off after a double, turning once and settling again. */
const LIFT_MS = 1_150;
/** Dice waiting for their player hang over the table, turning. The last throw lies there this long first, in ms. */
const POISE_WAIT = 700;
const POISE_SIZE = 1.75;
/** How far from a tile's middle a tap still counts for it, in CSS pixels. */
const FINGERTIP = 46;
const HERO_SIZE = 0.8;
const HERO_SHARED = 0.64;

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

/** Throws are worked out coming from +z around the origin; on the board they come from the camera, to the middle. */
const TO_CAMERA = new THREE.Quaternion().setFromAxisAngle(UP, AZIMUTH);
const ACROSS = new THREE.Vector3(1, 0, 0).applyQuaternion(TO_CAMERA);
const DICE_CENTRE = new THREE.Vector3(0.15, 0.02, 0.15);
const onTable = (p: THREE.Vector3): THREE.Vector3 => p.applyQuaternion(TO_CAMERA).add(DICE_CENTRE);

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** The Three.js board: tiles, buildings, tokens, dice and effects over an animated sea. */
export class Board3D implements BoardRenderer {
  readonly el: HTMLElement;
  onTileClick: (index: number, sure: boolean) => void = () => {};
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
  private readonly dice: THREE.Group[] = [];
  /** Every kind of die thrown so far, one pair each. */
  private readonly diceKinds = new Map<DieId, THREE.Object3D[]>();
  private readonly diceRest: { position: THREE.Vector3; turn: THREE.Quaternion }[] = [];
  private liftAt = 0;
  private throwing: Throw | null = null;
  /** The next throw, worked out a little at a time while nothing else happens. */
  private search = findTumble(DIE_SIZE);
  private ready: Tumble | null = null;
  /** Since when the board waits for a throw, 0 when it doesn't, and how far the dice have risen for it. */
  private rollDue = 0;
  private poised = 0;
  private readonly show = new ThrowShow(DICE_CENTRE, !reducedMotion());
  private readonly particles: Particle[] = [];
  private readonly flashes = new Map<number, number>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly turnRing: THREE.Mesh;
  /** What the pieces and the ring under the current one are drawn with. */
  private readonly pieceMaterials = new Set<THREE.Material>();
  private readonly depthSteps: number;
  private readonly water = createWater(BOARD_SIZE - CORNER * 2 - GAP * 2 + 0.1);
  private fleet!: Fleet;
  /** Waves that meet the board; it needs the sea bed, so it starts once the land is in. */
  private surf: Surf | null = null;
  private readonly theme: Theme;
  private tall = isTall();
  private world: World;
  private readonly mood: Mood;
  private rim!: THREE.Object3D;
  /** The glow of every lamp and window; none by day. */
  private halos: Halos | null = null;
  private lanterns: DriftLanterns | null = null;
  private lastFrame = performance.now();
  private pickable = new Set<number>();
  /** The last touch came from a finger, not a mouse. */
  private finger = false;
  private readonly labels = new TileLabels();
  private readonly marks = new Marks();
  private readonly corners = new Corners();
  /** Tiles still ahead of a walking token, lit until it has stepped on them. */
  private readonly trail = new Set<number>();
  private readonly pinLayer = el('div', { class: 'pins' });
  private readonly pins = new Map<HTMLElement, number>();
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
  /** Start time of the opening shot, 0 once it is over. */
  private introAt = 0;
  private introTimer = 0;
  /** Settles when the opening shot is over, so nobody moves while the camera is still away from the board. */
  readonly opened: Promise<void>;
  private markOpened!: () => void;
  private lastCurrent = -1;
  /** Camera distance and view offset that frame the whole board, from `fitCamera`. */
  private fit = { dist: 30, dx: 0, dy: 0, w: 1, h: 1 };
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private pinch: { spread: number; zoom: number } | null = null;
  private suppressClick = false;
  onZoom: (zoom: number) => void = () => {};
  private readonly t0 = performance.now();
  /** Frame-time watch for `adaptQuality`. */
  private quality = { average: 1 / 60, slowFor: 0, settling: 2 };
  private spec = GRADES[graphics.grade];
  private readonly unwatch = graphics.onChange(() => {
    this.applyGrade();
    this.resize();
  });
  private gone = false;
  /** Frames drawn so far. */
  frames = 0;
  private shadowRest = 0;
  private wasMoving = false;
  private readonly sizeWatch = new ResizeObserver(() => this.resize());
  /** Kit models that were here when the buildings on the board were made. */
  private kitShown = kitCount();
  private sun!: THREE.DirectionalLight;

  constructor({ theme, mood, intro }: BoardOptions) {
    this.theme = theme;
    this.mood = mood;
    this.world = new World(theme, this.tall);
    this.opened = new Promise((resolve) => (this.markOpened = resolve));
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.depthSteps = 2 ** this.renderer.getContext().getParameter(WebGLRenderingContext.DEPTH_BITS);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // `castShadows` asks for a new shadow map only when something on the board has moved.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.el = el('div', { class: 'stage3d' });
    this.renderer.domElement.setAttribute('aria-label', 'Game board');
    this.renderer.domElement.setAttribute('role', 'img');
    this.el.append(this.renderer.domElement, this.labels.el, this.pinLayer);

    this.scene.background = new THREE.Color('#1fa3c9');
    // A generated studio environment gives glossy props soft reflections without image files (as in Chef Intern).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.35;
    this.buildLights();
    sound.setPlace({ theme, mood });
    this.scene.add(this.water.mesh);
    this.buildBoard();
    this.buildScenery();
    this.buildDice();
    this.applyGrade();
    this.turnRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 32), mat(GOLD, { emissive: '#ffb627' }).clone());
    this.turnRing.rotation.x = -Math.PI / 2;
    this.addPiece(this.turnRing);
    this.scene.add(this.turnRing);
    this.scene.add(this.hoverFrame, this.marks.group, this.corners.group);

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
      if (this.suppressClick) return;
      if (!this.pickable.size) {
        const index = this.pick(e);
        if (index >= 0) this.onTileInspect(index);
        return;
      }
      const index = this.offered(e);
      if (index >= 0) this.onTileClick(index, !this.finger);
    });
    this.sizeWatch.observe(this.el);

    // Fonts and flags arrive asynchronously; redraw the faces once they can be painted.
    const flags = BOARD.filter(isCountry).map((t) => loadFlag(t.flag));
    void Promise.all([document.fonts.ready, ...flags]).then(() => this.repaintFaces());

    // Whatever was still downloading when the match began joins it now.
    void loadMatch(theme).rest.then(() => this.completeScene());

    if (intro && this.world.hasHero && !reducedMotion()) {
      this.introAt = performance.now();
      document.documentElement.classList.add('intro');
      // A background tab draws no frames, so a timer makes sure the match starts anyway.
      this.introTimer = window.setTimeout(() => this.endIntro(), INTRO_HOLD + INTRO_PULL + 100);
      canvas.addEventListener('pointerdown', () => {
        if (!this.introAt) return;
        this.endIntro();
        // The touch that skips the opening shouldn't also open the tile under it.
        this.suppressClick = true;
      });
    } else this.markOpened();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  dispose(): void {
    this.gone = true;
    this.unwatch();
    sound.setPlace(null);
    clearTimeout(this.introTimer);
    this.sizeWatch.disconnect();
    document.documentElement.classList.remove('intro');
    this.renderer.setAnimationLoop(null);
    this.water.dispose();
    this.surf?.dispose();
    this.halos?.dispose();
    this.lanterns?.dispose();
    releaseLamps();
    release(this.scene, [COIN_GEO, CONFETTI_GEO, ...CONFETTI_MATS, ...cachedMaterials(), ...(this.scene.environment ? [this.scene.environment] : [])]);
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
    const M = {
      day: { sky: '#dff3ff', ground: '#f3cf96', hemi: 1.0, sun: '#ffe9c4', power: 2.75, fill: '#bcd6ff', fillPower: 0.55, exposure: 1.0 },
      sunset: { sky: '#ffd9c4', ground: '#c98a80', hemi: 0.85, sun: '#ffb26b', power: 3.5, fill: '#a99bff', fillPower: 0.75, exposure: 0.98 },
      night: { sky: '#7f9bea', ground: '#2b2f66', hemi: 0.4, sun: '#b4ccff', power: 0.86, fill: '#ff9d5c', fillPower: 0.35, exposure: 1.0 },
    }[this.mood];
    this.renderer.toneMappingExposure = M.exposure;
    if (this.mood === 'night') this.scene.environmentIntensity = 0.14;
    this.scene.add(new THREE.HemisphereLight(M.sky, M.ground, M.hemi));
    const sun = new THREE.DirectionalLight(M.sun, M.power);
    // Front-left and high, matching the shadows baked into the islands: lit faces look at the player.
    sun.position.copy(toWorld(-0.62, 0.34, 0.86).multiplyScalar(15));
    const fill = new THREE.DirectionalLight(M.fill, M.fillPower);
    fill.position.copy(toWorld(9, 3, 5));
    this.scene.add(fill);
    sun.castShadow = true;
    this.sun = sun;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -8.6;
    c.right = c.top = 8.6;
    c.near = 1;
    c.far = 40;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.water.setMood(this.mood);
  }

  private buildBoard(): void {
    const frame = prop('frame', (model) => {
      // The file holds the arches, waves and rocks of one side; all four sides share them.
      const side = model.getObjectByName('side');
      const parts: THREE.Mesh[] = [];
      side?.traverse((o) => o instanceof THREE.Mesh && parts.push(o));
      side?.removeFromParent();
      for (const part of parts) {
        const sides = new THREE.InstancedMesh(part.geometry, part.material, 4);
        for (let i = 0; i < 4; i++) sides.setMatrixAt(i, new THREE.Matrix4().makeRotationY((i * Math.PI) / 2));
        model.add(sides);
      }
      model.traverse((o) => {
        o.castShadow = o.receiveShadow = true;
      });
      paint(model, 'lacquer', LACQUER[this.theme]);
    });
    this.rim = frame;
    this.scene.add(frame);
    this.scene.add(this.water.lagoon);
    const center = 7 + GAP * 6;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(center, center), new THREE.MeshBasicMaterial({ map: centerTexture(), transparent: true, toneMapped: false }));
    logo.rotation.x = -Math.PI / 2;
    logo.position.y = 0.008;
    this.scene.add(logo);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(center, center), new THREE.ShadowMaterial({ opacity: 0.24, color: '#06415c' }));
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.011;
    shade.receiveShadow = true;
    this.scene.add(shade);

    const slabs: THREE.BufferGeometry[] = [];
    for (const rect of TILE_RECTS) {
      slabs.push(new THREE.BoxGeometry(rect.w, TILE_HEIGHT, rect.d).translate(rect.x, TILE_HEIGHT / 2, rect.z));

      const face = new TileFace(rect);
      // The face lights itself a little through its own texture so small print stays crisp.
      const top = new THREE.Mesh(
        new THREE.PlaneGeometry(rect.w, rect.d),
        new THREE.MeshStandardMaterial({ map: face.texture, emissiveMap: face.texture, emissive: '#ffffff', emissiveIntensity: this.mood === 'night' ? 0.44 : 0.3, roughness: 0.85 }),
      );
      top.rotation.x = -Math.PI / 2;
      top.position.set(rect.x, TILE_HEIGHT + 0.002, rect.z);
      top.receiveShadow = true;
      top.userData.index = rect.index;
      this.scene.add(top);
      this.faces.push(face);
      this.faceMeshes.push(top);

    }
    const base = new THREE.Mesh(mergeGeometries(slabs), mat('#ead2a0'));
    base.castShadow = base.receiveShadow = true;
    this.scene.add(base);
  }

  /** Runs when every download has ended: swaps stand-in buildings for the real ones and forgets islands that never came. */
  private completeScene(): void {
    if (this.gone) return;
    if (kitCount() > this.kitShown) {
      this.kitShown = kitCount();
      for (const { group } of this.buildings.values()) this.scene.remove(group);
      this.buildings.clear();
      if (this.state) this.renderBuildings(this.state);
    }
    if (this.world.incomplete) this.rebuildWorld();
    // Late islands bring their own lamps; wait until they have risen out of the sea.
    else if (this.mood !== 'day') setTimeout(() => this.gone || this.lightLamps(), 3_000);
  }

  private rebuildWorld(): void {
    this.world.dispose();
    this.world = new World(this.theme, this.tall);
    this.placeWorld();
  }

  private buildScenery(): void {
    this.fleet = new Fleet([]);
    this.placeWorld();
    ([['cruise', 1.0, 1.7, -2.36], ['yacht', 1.5, 1.0, -0.1], ['yacht', 1.35, 0.9, 1.75], ['yacht', 1.4, 0.9, 2.9]] as const).forEach(([name, scale, size, angle]) => {
      const g = new THREE.Group();
      const m = prop(name);
      m.scale.setScalar(scale);
      g.add(m);
      this.scene.add(g);
      this.fleet.add(g, angle, size);
    });
  }

  private buildDice(): void {
    for (let i = 0; i < 2; i++) {
      const die = new THREE.Group();
      this.diceRest[i] = { position: diceSpot(i), turn: this.restingQuaternion(i === 0 ? 5 : 2, 0.4 - i * 0.7) };
      die.position.copy(this.diceRest[i].position);
      die.quaternion.copy(this.diceRest[i].turn);
      this.dice.push(die);
      this.scene.add(die);
    }
    this.useDice('ivory');
    this.scene.add(this.show.group);
    this.prepareThrow();
  }

  /** One try at a time, so that a slow phone never drops a frame for it. */
  private prepareThrow(): void {
    if (this.gone || this.ready) return;
    const step = this.search.next();
    if (step.done) {
      this.ready = step.value;
      this.search = findTumble(DIE_SIZE);
      // Built now, or the first knock would hold the picture still for as long as the shaders take.
      void this.renderer.compileAsync(this.show.group, this.camera, this.scene);
    } else setTimeout(() => this.prepareThrow(), 30);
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
    this.marks.setOffered(new Map(pickable.map((tile) => [tile, state.properties[tile] ? 0.92 : 0.5])));
    const color = (id: PlayerId) => TOKEN_COLOR[state.players.find((p) => p.id === id)!.token];
    this.marks.setOwned(new Map([...setTiles(state)].map(([tile, owner]) => [tile, color(owner)])));
    this.renderBuildings(state);
    this.renderTokens(state);
    if (this.firstRender) {
      // Everyone's dice are painted now, in the quiet before the first throw.
      for (const { gear } of state.players) if (gear?.die) this.useDice(gear.die);
      this.useDice(state.players[state.current].gear?.die ?? 'ivory');
    }
    const due = state.pending?.type;
    if ((due !== 'ROLL' && due !== 'STRANDED') || state.winner) this.rollDue = 0;
    else this.rollDue ||= performance.now();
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
      // A Wonder shows how many its owner holds, so buying one more builds up all of them.
      const stage = tile.kind === 'wonder' && owner ? wondersOwned(state, owner.id) : 0;
      const key = prop && owner ? `${owner.token}|${prop.level}|${stage}` : '';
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
      const color = TOKEN_COLOR[owner.token];
      const group = tile.kind === 'wonder' ? wonder(tile.id as (typeof WONDERS)[number], stage, color) : building(prop.level, color);
      const pos = this.lotPosition(rect);
      if (tile.kind === 'wonder') {
        // The plot is deeper than a house, so it leans over the far edge and leaves the name free.
        const dir = awayFromCamera(rect);
        pos.add(new THREE.Vector3(dir.x, 0, dir.z).multiplyScalar(0.13));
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
        view = { group: token(p.token, p.team === undefined ? undefined : TEAM[p.team].color), hop: null, out: false, hero: null, end: null, shares: false };
        // Classic matches switch the abilities off, not the looks.
        const hero = p.gear?.hero;
        if (hero) {
          const { group } = view;
          // Until the figure has arrived, the explorer's face stands in for it.
          view.hero = new Hero(hero, TOKEN_COLOR[p.token], () => {
            group.getObjectByName('face')?.removeFromParent();
            this.addPiece(group);
          });
          group.add(view.hero.group);
        }
        this.addPiece(view.group);
        this.scene.add(view.group);
        this.tokens.set(p.id, view);
      }
      if (!this.shownAt.has(p.id)) this.shownAt.set(p.id, p.position);
      view.out = p.bankrupt;
      view.group.visible = !p.bankrupt;
      view.end = state.winner ? (allied(state, p.id, state.winner.playerId) ? 'win' : 'lose') : null;
    }
    this.placeTokens(true);
  }

  private addPiece(o: THREE.Object3D): void {
    o.traverse((part) => {
      for (const m of [(part as Partial<THREE.Mesh>).material ?? []].flat()) {
        m.polygonOffset = true;
        this.pieceMaterials.add(m);
      }
    });
  }

  /** Only the depth test sees the pieces nearer; where they stand and their shadows stay the same. */
  private keepInSight(): void {
    const { near, far } = this.camera;
    const d = near / NEAR_PART;
    const units = -PIECE_FORWARD * ((near * far) / ((far - near) * d * d)) * this.depthSteps;
    for (const m of this.pieceMaterials) m.polygonOffsetUnits = units;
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
        view.shares = ids.length > 1;
        if (view.hop) return;
        const target = this.tokenSpot(pos, i, ids.length);
        view.group.userData.target = target;
        if (snap && this.firstRender) view.group.position.copy(target);
      });
    }
  }

  private tokenSpot(tile: number, i: number, count: number): THREE.Vector3 {
    const rect = TILE_RECTS[tile];
    if (rect.side === 'corner') {
      const [right, near] = CORNER_SPOTS[count][i].map((d) => d * Math.SQRT1_2);
      return new THREE.Vector3(rect.x + near + right, TILE_HEIGHT, rect.z + near - right);
    }
    const size = Math.min(rect.w, rect.d);
    const dir = awayFromCamera(rect);
    // Stand where the building lot meets the label, so the country name stays readable in front.
    const outer = -(dir.x !== 0 ? rect.w : rect.d) * (0.5 - LOT);
    const [dx, dz] = count === 1 ? [0, 0] : CLUSTER[i];
    return new THREE.Vector3(rect.x - dir.x * outer + dx * size, TILE_HEIGHT, rect.z - dir.z * outer + dz * size);
  }

  async walk(playerId: PlayerId, to: number, onStart?: () => Promise<void>): Promise<void> {
    const ms = reducedMotion() ? 40 : 190;
    let pos = this.shownAt.get(playerId) ?? 0;
    while (pos !== to && !this.gone) {
      pos = (pos + 1) % TILE_RECTS.length;
      this.startHop(playerId, pos, scaled(ms), 0.45);
      sound.play('hop');
      await sleep(ms);
      this.trail.delete(pos);
      if (pos !== 0 || !onStart || this.gone) continue;
      this.finishHop(playerId);
      await onStart();
    }
    this.finishHop(playerId);
  }

  async fly(playerId: PlayerId, to: number): Promise<void> {
    const view = this.tokens.get(playerId);
    // From the airport the jet itself takes them there.
    const jet = view && this.shownAt.get(playerId) === JET_TILE && !reducedMotion() ? this.corners.takeOff() : null;
    const ms = reducedMotion() ? 60 : jet ? 1_500 : 700;
    this.startHop(playerId, to, scaled(ms), jet ? 2 : 2.6);
    if (jet && view?.hop) {
      const way = view.hop.to.clone().sub(view.hop.from);
      jet.rotation.y = Math.atan2(way.x, way.z);
      jet.scale.setScalar(1.35);
      jet.position.y = -0.06;
      view.group.add(jet);
    }
    await sleep(ms);
    this.finishHop(playerId);
    if (jet) {
      jet.removeFromParent();
      this.corners.land();
    }
  }

  private startHop(playerId: PlayerId, to: number, duration: number, height: number): void {
    const view = this.tokens.get(playerId);
    if (!view) return;
    this.shownAt.set(playerId, to);
    // The mover counts even when already marked out: a card can move someone to the rent that bankrupts them.
    const others = [...this.shownAt].filter(([id, p]) => p === to && (id === playerId || !this.tokens.get(id)?.out)).map(([id]) => id);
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

  /** Scoops the dice up and throws them in from the camera side; they knock about, tip over and settle. */
  async rollDice(values: [number, number], kind: DieId = 'ivory'): Promise<void> {
    this.useDice(kind);
    const tumble = this.ready ?? finish(this.search);
    if (!this.ready) this.search = findTumble(DIE_SIZE);
    this.ready = null;
    const from = this.dice.map((die) => ({ position: die.position.clone(), turn: die.quaternion.clone(), size: die.scale.x }));
    this.rollDue = this.poised = 0;
    const faces = values.map((v, i) => faceTurn(tumble.rest[i].turn, FACE_NORMALS[FACE_VALUES.indexOf(v)]));
    tumble.rest.forEach(({ position, turn }, i) => {
      this.diceRest[i] = { position: onTable(position.clone()), turn: turn.clone().premultiply(TO_CAMERA).multiply(faces[i]) };
    });
    if (reducedMotion()) {
      this.dice.forEach((die, i) => {
        die.position.copy(this.diceRest[i].position);
        die.quaternion.copy(this.diceRest[i].turn);
        die.scale.setScalar(1);
      });
      this.shadowRest = 0;
      this.prepareThrow();
      return sleep(280);
    }

    const double = values[0] === values[1];
    const { hold, dark } = LOOKS[kind];
    this.show.throw(kind);
    sound.rattle();
    this.throwing = { start: performance.now(), kind, tumble, faces, from, hits: 0 };
    await sleep(SCOOP + tumble.duration * 1_000);
    if (this.gone) return;
    setTimeout(() => this.prepareThrow(), 200);
    this.show.settle(this.diceRest.map((r) => r.position), double ? 1.5 : 1);
    sound.settle(kind);
    const nova = double && (kind === 'star' || kind === 'genesis');
    if (dark) this.dimAround(nova ? hold + 1_480 : Math.max(900, hold + 280), dark, nova, kind);
    await sleep(hold);
    if (!nova || this.gone) return;
    this.show.supernova();
    sound.play('festival');
    this.liftAt = performance.now();
    await sleep(LIFT_MS + 150);
  }

  /** Shows the throw as it is now, and what each knock stirs up. */
  private moveDice(now: number): void {
    const shown = this.throwing;
    if (!shown) return;
    const { tumble, faces, from } = shown;
    const t = (now - shown.start - scaled(SCOOP)) / scaled(1_000);
    this.dice.forEach((die, i) => {
      tumble.pose(i, t, die.position, die.quaternion);
      onTable(die.position);
      die.quaternion.premultiply(TO_CAMERA).multiply(faces[i]);
      die.scale.setScalar(1);
      if (t >= 0) return;
      // Pulled back and up in a curve, already spinning when it leaves the hand.
      const k = 1 + t / (SCOOP / 1_000);
      const e = k * k * (3 - 2 * k);
      die.scale.setScalar(from[i].size + (1 - from[i].size) * e);
      die.position.lerpVectors(from[i].position, die.position, e).y += Math.sin(Math.PI * k) * 0.45;
      die.quaternion.slerpQuaternions(from[i].turn, die.quaternion, e).premultiply(new THREE.Quaternion().setFromAxisAngle(ACROSS, k * k * Math.PI * 2));
    });
    for (; shown.hits < tumble.hits.length && tumble.hits[shown.hits].at <= t; shown.hits++) {
      const hit = tumble.hits[shown.hits];
      if (t - hit.at > STALE) continue;
      sound.knock(hit.power, hit.table, shown.kind);
      this.show.hit(hit, onTable(hit.spot.clone()));
    }
    if (t >= tumble.duration) this.throwing = null;
  }

  /** Lifts the dice of the player who is to throw and turns them slowly, so that they are seen from all sides. */
  private poiseDice(now: number, dt: number): void {
    const wanted = this.rollDue > 0 && now - this.rollDue > scaled(POISE_WAIT) && !this.throwing && !this.liftAt && !reducedMotion();
    if (!wanted && !this.poised) return;
    if (wanted && !this.poised) this.useDice(this.state!.players[this.state!.current].gear?.die ?? 'ivory');
    this.poised = clamp01(this.poised + (wanted ? dt : -dt) * 1.7);
    const k = this.poised;
    const e = k * k * (3 - 2 * k);
    this.dice.forEach((die, i) => {
      const side = i ? 1 : -1;
      const over = onTable(new THREE.Vector3(side * 0.88, 0.6 + Math.sin(now / 640 + i * 1.7) * 0.05, 0.62));
      const lean = new THREE.Quaternion().setFromAxisAngle(ACROSS, 0.16 + Math.sin(now / 1_100 + i) * 0.1);
      const turn = lean.multiply(new THREE.Quaternion().setFromAxisAngle(UP, side * (now / 1_900) + i * 0.8));
      die.position.lerpVectors(this.diceRest[i].position, over, e);
      die.quaternion.slerpQuaternions(this.diceRest[i].turn, turn, e);
      die.scale.setScalar(1 + (POISE_SIZE - 1) * e);
    });
  }

  /** The stage of the dearer dice: the board goes dark around them, and a double of the dearest ones gets its word. */
  private dimAround(ms: number, dark: number, double: boolean, kind: DieId): void {
    const { x, y } = this.screenPoint(0.15, 0.4, 0.15);
    const stage = document.createElement('div');
    stage.className = 'star-stage';
    stage.dataset.die = kind;
    stage.style.cssText = `--x:${x.toFixed(0)}px;--y:${y.toFixed(0)}px;--ms:${scaled(ms).toFixed(0)}ms;--dark:${dark}`;
    if (double) stage.append(Object.assign(document.createElement('b'), { textContent: 'DOUBLE!' }));
    this.el.append(stage);
    void sleep(ms).then(() => stage.remove());
  }

  /** Swaps the pair on the table for another kind. */
  private useDice(kind: DieId): void {
    let pair = this.diceKinds.get(kind);
    if (!pair) {
      const first = makeDie(kind);
      this.diceKinds.set(kind, (pair = [first, makeDie(kind, first)]));
      this.dice.forEach((die, i) => die.add(pair![i]));
      for (const picture of this.show.prepare(kind)) this.renderer.initTexture(picture);
      // Built now: a player's first throw must not wait for its shaders.
      void this.renderer.compileAsync(first, this.camera, this.scene);
    }
    for (const [id, dice] of this.diceKinds) for (const die of dice) die.visible = id === kind;
    this.show.rest(kind);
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

  target(tile: number | null, color?: string, path: number[] = []): void {
    this.trail.clear();
    for (const step of path) this.trail.add(step);
    this.marks.setTarget(tile, color);
  }

  beam(tile: number, color: string): void {
    if (!reducedMotion()) this.marks.beam(tile, color, scaled(1_300));
  }

  pin(tile: number, node: HTMLElement): () => void {
    this.pinLayer.append(node);
    this.pins.set(node, tile);
    this.placePins();
    return () => {
      this.pins.delete(node);
      node.remove();
    };
  }

  /** Keeps every pin over its tile, and inside the screen on phones where a tile can sit at the very edge. */
  private placePins(): void {
    for (const [node, tile] of this.pins) {
      const rect = TILE_RECTS[tile];
      const p = this.screenPoint(rect.x, TILE_HEIGHT + 0.75, rect.z);
      const half = node.offsetWidth / 2 + 6;
      const x = THREE.MathUtils.clamp(p.x, half, Math.max(half, this.el.clientWidth - half));
      node.style.translate = `${x}px ${Math.max(node.offsetHeight + 6, p.y)}px`;
      node.style.setProperty('--tip', `${p.x - x}px`);
    }
  }

  fountain(tile: number, to: PlayerId): void {
    const rect = TILE_RECTS[tile];
    const gold = mat(GOLD, { metal: 0.7, rough: 0.3, emissive: '#5a3a00' });
    const from = new THREE.Vector3(rect.x, TILE_HEIGHT, rect.z);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(COIN_GEO, gold);
      m.castShadow = true;
      const angle = i * 2.4;
      const reach = 0.35 + (i % 5) * 0.14;
      const height = 1.5 + (i % 4) * 0.35;
      const spin = 6 + (i % 3) * 3;
      const side = new THREE.Vector3(Math.cos(angle) * reach, 0, Math.sin(angle) * reach);
      // Up and out like a fountain, then drawn into the player's hands.
      this.spawn(m, i * 22, 900, (t, mesh) => {
        const pull = THREE.MathUtils.smoothstep(t, 0.55, 1);
        const hand = this.pursePosition(to);
        mesh.position.copy(from).addScaledVector(side, Math.min(1, t * 1.7));
        mesh.position.y += Math.sin(Math.PI * Math.min(1, t * 0.95)) * height;
        mesh.position.lerp(hand, pull);
        mesh.rotation.set(t * spin, t * 5 + i, 0);
        mesh.scale.setScalar(1.25 - pull * 0.6);
      });
    }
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

  /** The tile under the pointer. A house counts as its own tile, not as the one it hides. */
  private pick(e: PointerEvent | MouseEvent): number {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.faceMeshes, false)[0];
    let index = hit ? (hit.object.userData.index as number) : -1;
    let nearest = hit?.distance ?? Infinity;
    const [box, at] = [new THREE.Box3(), new THREE.Vector3()];
    for (const tile of this.buildings.keys()) {
      const rect = TILE_RECTS[tile];
      const { x, z } = this.lotPosition(rect);
      const deep = rect.side === 'left' || rect.side === 'right';
      const [w, d] = deep ? [rect.w * LOT, rect.d * 0.8] : [rect.w * 0.8, rect.d * LOT];
      box.min.set(x - w / 2, TILE_HEIGHT, z - d / 2);
      box.max.set(x + w / 2, TILE_HEIGHT + 0.55, z + d / 2);
      const far = this.raycaster.ray.intersectBox(box, at)?.distanceTo(this.raycaster.ray.origin);
      if (far === undefined || far >= nearest) continue;
      nearest = far;
      index = tile;
    }
    return index;
  }

  /** The offered tile that was meant: the one touched, or the nearest within a fingertip. */
  private offered(e: MouseEvent): number {
    const touched = this.pick(e);
    if (this.pickable.has(touched) || !this.finger) return this.pickable.has(touched) ? touched : -1;
    const r = this.renderer.domElement.getBoundingClientRect();
    let [index, nearest] = [-1, FINGERTIP];
    for (const tile of this.pickable) {
      const { x, z } = TILE_RECTS[tile];
      const p = this.screenPoint(x, TILE_HEIGHT, z);
      const far = Math.hypot(p.x - (e.clientX - r.left), p.y - (e.clientY - r.top));
      if (far < nearest) [index, nearest] = [tile, far];
    }
    return index;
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
    this.finger = e.pointerType === 'touch';
    // What an earlier drag left behind must not swallow this tap.
    if (!this.pointers.size) this.suppressClick = false;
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
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < (this.finger ? 13 : 6)) return false;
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

  /** Puts the islands in the scene and tells the sea and the boats where the land is. */
  private placeWorld(): void {
    this.world.setMood(this.mood);
    this.world.setSparse(this.spec.sparse);
    this.scene.add(this.world.group);
    this.fleet.obstacles = [{ kind: 'square', half: BOARD_SIZE / 2 + 0.9 }, ...this.world.obstacles.map((o): Obstacle => ({ kind: 'circle', ...o }))];
    this.water.setLand((x, z) => this.world.heightAt(x, z), toWorld(-0.62, 0.34, 0.86));
    this.lightLamps();
    if (reducedMotion()) return;
    this.makeSurf();
  }

  private makeSurf(): void {
    if (this.surf) this.scene.remove(this.surf.group);
    this.surf?.dispose();
    this.surf = new Surf(this.spec.sea > 0);
    this.scene.add(this.surf.group);
  }

  /** After dark: finds every window and flame, and lights the land, the sea and the air around them. */
  private lightLamps(): void {
    this.halos?.dispose();
    this.halos = null;
    this.lanterns?.dispose();
    this.lanterns = null;
    if (this.mood === 'day') return releaseLamps();
    if (this.mood === 'night') {
      this.lanterns = new DriftLanterns(this.lanternSpots());
      this.scene.add(this.lanterns.mesh);
    }
    // The board has a lamp under every arch; dim ones, or its edge would outshine the tiles.
    const lamps = [...findLamps([this.rim], 0.3), ...findLamps([this.corners.group], 0.5), ...this.world.lit.flatMap((island) => findLamps([island], 1.15)), ...(this.lanterns?.lamps ?? [])];
    bakeLamps(lamps);
    this.halos = new Halos(lamps, this.mood === 'night' ? this.world.meadows(this.spec.sparse ? 20 : 60) : [], worldTime);
    this.scene.add(this.halos.points);
  }

  private lanternSpots(): THREE.Vector3[] {
    const spots: THREE.Vector3[] = [];
    const edge = BOARD_SIZE / 2 + 0.9;
    for (let i = 0; i < 80 && spots.length < 14; i++) {
      const along = (((i * 0.618) % 1) * 2 - 1) * edge;
      const out = edge + ((i * 0.377) % 1) * 1.1;
      const [x, z] = [[along, out], [out, along], [along, -out], [-out, along]][i % 4];
      if (this.world.heightAt(x, z) < -0.3 && spots.every((s) => Math.hypot(s.x - x, s.z - z) > 1.5)) spots.push(new THREE.Vector3(x, 0, z));
    }
    return spots;
  }

  private resize(): void {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.fitCamera(w, h);
    if (isTall() === this.tall) return;
    // The phone was turned: lay the islands out again for the other shape of screen.
    this.tall = isTall();
    this.rebuildWorld();
  }

  /** Finds the closest camera distance at which the whole board fits the free area, then centres it there. */
  private fitCamera(w: number, h: number): void {
    const { top, right, bottom, left } = this.insets;
    const freeW = Math.max(120, w - left - right);
    const freeH = Math.max(120, h - top - bottom);
    const half = BOARD_SIZE / 2 + 0.6;
    const corners = [
      new THREE.Vector3(-half, 0, -half),
      new THREE.Vector3(half, 0, -half),
      new THREE.Vector3(-half, 0, half),
      new THREE.Vector3(half, 0, half),
      new THREE.Vector3(-half, 1.2, -half),
      new THREE.Vector3(half, 1, -half),
      new THREE.Vector3(-half, 1, half),
      // The frame's lower edge at the front corner, so START never touches the screen edge.
      new THREE.Vector3(half, -0.62, half),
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
    // A near plane that follows the distance keeps depth precise, so tile faces don't flicker on phones.
    this.camera.near = d * NEAR_PART;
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
  private endIntro(): void {
    clearTimeout(this.introTimer);
    this.introAt = 0;
    this.zoomShown = this.zoomWanted = 1;
    this.focusShown.set(0, 0, 0);
    document.documentElement.classList.remove('intro');
    // Labels measured during the close-up are sized for it; measure them again.
    this.placeCamera(true);
    this.markOpened();
  }

  private easeCamera(): void {
    if (this.introAt) {
      // The match opens on the theme's island, then pulls back to the board. Any touch skips it.
      const k = clamp01((performance.now() - this.introAt - INTRO_HOLD) / INTRO_PULL);
      const e = k * k * k * (k * (k * 6 - 15) + 10);
      this.focusShown.copy(this.world.hero).multiplyScalar(1 - e);
      this.zoomShown = 1.5 + 0.35 * (1 - e) - 0.5 * THREE.MathUtils.smoothstep(e, 0.35, 1);
      this.placeCamera(false);
      if (k < 1) return;
      this.endIntro();
    }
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

  /** Draws as much as the graphics setting asks for; it can change in the middle of a match, either way. */
  private applyGrade(): void {
    const spec = GRADES[graphics.grade];
    const { sea } = this.spec;
    this.spec = spec;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, spec.ratio));
    this.water.setDetail(spec.sea);
    this.world.setSparse(spec.sparse);
    if (this.surf && sea > 0 !== spec.sea > 0) this.makeSurf();
    if (this.sun.shadow.mapSize.x !== spec.shadow) {
      this.sun.shadow.mapSize.set(spec.shadow, spec.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.shadowRest = 0;
    }
    // The first frames of another grade are slow for another reason: its shaders are being built.
    this.quality = { average: 1 / 60, slowFor: 0, settling: 1.5 };
  }

  /** On auto, a device that stays under ~42 fps for two seconds gets a grade less to draw; a very slow one goes straight to low. */
  private adaptQuality(dt: number): void {
    const q = this.quality;
    if (dt > 0.25 || document.hidden || graphics.choice !== 'auto') return;
    if (q.settling > 0) {
      q.settling -= dt;
      return;
    }
    q.average += (dt - q.average) * 0.05;
    q.slowFor = q.average > 1 / 42 ? q.slowFor + dt : 0;
    if (q.slowFor < 2) return;
    q.slowFor = 0;
    graphics.stepDown(q.average > 1 / 26);
  }

  /** The islands' shadows are baked, so the shadow map only changes while a piece, a die, a coin or a building moves. */
  private castShadows(): void {
    const moving =
      this.particles.length > 0 ||
      !!this.throwing ||
      this.liftAt > 0 ||
      [...this.buildings.values()].some((b) => b.appear) ||
      [...this.tokens.values()].some((v) => v.hop || (v.group.userData.target && v.group.position.distanceToSquared(v.group.userData.target as THREE.Vector3) > 1e-6));
    // A hero breathes all the time and waiting dice turn; their small shadows may lag a few frames behind.
    const breathing = this.frames % 4 === 0 && (this.poised > 0 || [...this.tokens.values()].some((v) => v.hero?.ready && !v.out));
    // One frame more after everything has come to rest.
    if (moving || breathing || this.wasMoving || --this.shadowRest <= 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowRest = SHADOW_REST;
    }
    this.wasMoving = moving;
  }

  private frame(): void {
    const now = performance.now();
    if (now - this.lastFrame < FRAME_MIN) return;
    this.frames++;
    const t = (now - this.t0) / 1000;
    this.easeCamera();
    this.water.update(t, this.renderer);
    this.halos?.setScale(this.renderer.domElement.height / 2);
    this.lanterns?.update(t, waveHeight);
    this.surf?.update(t, (this.renderer.domElement.height / 2) * this.camera.projectionMatrix.elements[5]);

    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.adaptQuality((now - this.lastFrame) / 1000);
    this.fleet.update((now - this.lastFrame) / 1000, t);
    this.world.update(t);
    this.corners.update(t);
    this.lastFrame = now;

    for (const view of this.tokens.values()) {
      const g = view.group;
      if (view.hop) {
        const k = clamp01((now - view.hop.start) / view.hop.duration);
        g.position.lerpVectors(view.hop.from, view.hop.to, k);
        g.position.y += Math.sin(Math.PI * k) * view.hop.height;
        const squash = view.hero?.ready ? 1 : 1 + Math.sin(Math.PI * k) * 0.12;
        g.scale.set(1 / squash, squash, 1 / squash);
        view.hero?.update(now, view.hop, k, null, HERO_SIZE);
      } else {
        const target = g.userData.target as THREE.Vector3 | undefined;
        if (target) g.position.lerp(target, 0.2);
        g.scale.setScalar(1);
        view.hero?.update(now, null, 0, view.end, view.shares ? HERO_SHARED : HERO_SIZE);
      }
    }

    const s = this.state;
    const current = s && !s.winner ? this.tokens.get(s.players[s.current].id) : undefined;
    this.turnRing.visible = !!current && !current.out;
    if (current) {
      this.turnRing.position.set(current.group.position.x, current.group.position.y + 0.02, current.group.position.z);
      this.turnRing.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
    }

    if (!reducedMotion()) idleDice(now);
    this.moveDice(now);
    this.poiseDice(now, dt);
    if (this.liftAt) {
      const k = clamp01((now - this.liftAt) / scaled(LIFT_MS));
      const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI * 2 * k * k * (3 - 2 * k));
      this.dice.forEach((die, i) => {
        die.quaternion.copy(turn).multiply(this.diceRest[i].turn);
        // They rise, grow and move apart so neither hides the other.
        const up = Math.sin(Math.PI * k) ** 0.6;
        die.position.lerpVectors(this.diceRest[1 - i].position, this.diceRest[i].position, 1 + up * 0.45);
        die.position.y = DIE_REST_Y + up * 0.8;
        die.scale.setScalar(1 + up * 0.85);
      });
      if (k >= 1) this.liftAt = 0;
    }
    const pixels = (this.renderer.domElement.height / 2) * this.camera.projectionMatrix.elements[5];
    this.show.lite = this.spec.sparse;
    this.show.update(now, this.dice, this.camera, pixels);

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
      if (this.trail.has(index)) glow = Math.max(glow, 0.3 + Math.sin(t * 9 - index * 0.9) * 0.14);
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

    // On a phone the arrows grow, or they would be specks.
    const unit = ((this.el.clientHeight / 2) * this.camera.projectionMatrix.elements[5]) / this.camera.position.distanceTo(this.focusShown);
    this.marks.update(now, this.camera.quaternion, this.hovered, THREE.MathUtils.clamp(25 / (0.5 * unit), 1, 2));
    if (this.pins.size) this.placePins();
    this.castShadows();
    this.keepInSight();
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
    ctx.clearRect(0, 0, size, size);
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
    const gold = ctx.createLinearGradient(0, -70, 0, 70);
    gold.addColorStop(0, '#ffe680');
    gold.addColorStop(0.5, '#ffbf2e');
    gold.addColorStop(1, '#f08a1c');
    ctx.fillStyle = gold;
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
