/**
 * Water around the board, solved as it flows: the shallow-water equations on a fine grid over the real sea bed.
 * A set wave slows and grows as the bottom rises, steepens, and meets the board, which is a solid wall. The crest
 * then stands up to about twice its height, runs up the wall, bounces back out to sea and bends around the corners.
 * Nothing here is drawn or timed by hand, and nothing depends on Three.js, so it can be tested on its own.
 */

export const GRID = 168;
export const SPAN = 21;
const DX = SPAN / GRID;
const HALF = SPAN / 2;
export const STEP = 1 / 60;
/** Below this depth the grid's waves travel as fast as the drawn swell, so both move together. */
const DEEP = 0.5;
const SPONGE = 1.3;
/** Where the set waves start, this far from the wall. */
const REACH = 3;
/** How strongly a blow on the wall turns into an upward jet: the closing crest squeezes water up faster than it rises itself. */
const JET = 2.45;

export interface SeaBed {
  gravity: number;
  /** Still-water depth, zero or less on land. */
  depth(x: number, z: number): number;
  /** The everyday swell that is drawn separately: amplitude and phase at rest, and its angular speed. */
  swell(x: number, z: number): { amp: number; phase: number; dx: number; dz: number };
  omega: number;
  /** The board: half its width and the radius of its corners. */
  half: number;
  round: number;
}

/** A stretch of wall one grid cell wide: where it is, which way it faces and the water climbing it. */
export interface Wall {
  count: number;
  x: Float32Array;
  z: Float32Array;
  nx: Float32Array;
  nz: Float32Array;
  /** Height of the water against the wall, of the sheet thrown up it, the sheet's speed, and how high the wall is still wet. */
  level: Float32Array;
  top: Float32Array;
  speed: Float32Array;
  wet: Float32Array;
}

interface SetWave {
  cells: Int32Array;
  delay: Float32Array;
  gain: Float32Array;
  dx: number;
  dz: number;
  amp: number;
  born: number;
}

export class SurfSim {
  readonly eta = new Float32Array(GRID * GRID);
  readonly foam = new Float32Array(GRID * GRID);
  readonly wall: Wall;
  time = 0;

  private readonly u = new Float32Array(GRID * GRID);
  private readonly w = new Float32Array(GRID * GRID);
  private readonly rest = new Float32Array(GRID * GRID);
  private readonly calm = new Float32Array(GRID * GRID);
  private readonly wetCell = new Uint8Array(GRID * GRID);
  private readonly cells: Int32Array;
  /** Faces against the board, with the swell's velocity there split into its cosine and sine. */
  private readonly faces: { k: number; along: 'u' | 'w'; c: number; s: number }[] = [];
  /** Dry cells beside water, and the water they copy, so that smoothing at the waterline stays clean. */
  private readonly shore: Int32Array;
  private readonly wallCell: Int32Array;
  private readonly wallSwell: Float32Array;
  private readonly rough: Float32Array;
  private readonly before: Float32Array;
  private readonly spare = new Float32Array(GRID * GRID);
  private sets: SetWave[] = [];
  private ticks = 0;
  /** The next step only looks at where the water is, not at how fast it got there. */
  private fresh = true;

  constructor(private readonly bed: SeaBed) {
    const board = (x: number, z: number): number => {
      const q = bed.half - bed.round;
      const a = Math.abs(x) - q;
      const b = Math.abs(z) - q;
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - bed.round;
    };
    const cells: number[] = [];
    for (let j = 1; j < GRID - 1; j++)
      for (let i = 1; i < GRID - 1; i++) {
        const k = j * GRID + i;
        const x = at(i);
        const z = at(j);
        const depth = bed.depth(x, z);
        if (board(x, z) <= 0 || depth < 0.03) continue;
        cells.push(k);
        this.wetCell[k] = 1;
        this.rest[k] = Math.min(DEEP, depth);
        // Waves leave through the edges, and a beach swallows what runs up on it.
        const edge = Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - (HALF - SPONGE)) / SPONGE);
        const beach = board(x, z) > 0.7 ? Math.max(0, 1 - depth / 0.2) : 0;
        this.calm[k] = Math.exp(-(0.05 + 7 * edge * edge + 2.5 * beach) * STEP);
      }
    this.cells = Int32Array.from(cells);

    for (const k of cells) {
      for (const [other, face, along] of [[k - 1, k, 'u'], [k + 1, k + 1, 'u'], [k - GRID, k, 'w'], [k + GRID, k + GRID, 'w']] as const) {
        if (this.wetCell[other] || board(at(other % GRID), at(Math.floor(other / GRID))) > 0) continue;
        const s = bed.swell(at(k % GRID), at(Math.floor(k / GRID)));
        const v = s.amp * Math.sqrt(bed.gravity / this.rest[k]) * (along === 'u' ? s.dx : s.dz);
        this.faces.push({ k: face, along, c: v * Math.cos(s.phase), s: v * Math.sin(s.phase) });
      }
    }

    const shore: number[] = [];
    const known = this.wetCell.slice();
    const source = Int32Array.from({ length: GRID * GRID }, (_, k) => k);
    for (let pass = 0; pass < 3; pass++) {
      const found: [number, number][] = [];
      for (let k = GRID; k < GRID * GRID - GRID; k++) {
        if (known[k]) continue;
        const from = [k - 1, k + 1, k - GRID, k + GRID].find((o) => known[o]);
        if (from !== undefined) found.push([k, source[from]]);
      }
      for (const [k, from] of found) {
        known[k] = 1;
        source[k] = from;
        shore.push(k, from);
      }
    }
    this.shore = Int32Array.from(shore);

    // Walk around the board: straight sides and rounded corners at even steps.
    const flat = bed.half - bed.round;
    const arc = (Math.PI / 2) * bed.round;
    const count = Math.round((4 * (2 * flat + arc)) / DX);
    const f = () => new Float32Array(count);
    this.wall = { count, x: f(), z: f(), nx: f(), nz: f(), level: f(), top: f(), speed: f(), wet: f() };
    this.wallCell = new Int32Array(count);
    this.wallSwell = new Float32Array(count * 2);
    this.rough = f();
    this.before = f();
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) / count) * 4;
      const side = Math.floor(s);
      const along = (s - side) * (2 * flat + arc);
      const turn = Math.max(0, along - 2 * flat) / bed.round;
      const p = Math.min(along, 2 * flat) - flat;
      // On the side facing +z, moving toward +x; the other sides are the same, turned.
      let x = p + Math.sin(turn) * bed.round;
      let z = flat + Math.cos(turn) * bed.round;
      let nx = Math.sin(turn);
      let nz = Math.cos(turn);
      for (let r = 0; r < side; r++) [x, z, nx, nz] = [z, -x, nz, -nx];
      this.wall.x[i] = x;
      this.wall.z[i] = z;
      this.wall.nx[i] = nx;
      this.wall.nz[i] = nz;
      let k = 0;
      for (let d = 0.07; d < 0.5 && !this.wetCell[k]; d += 0.03) k = index(x + nx * d, z + nz * d);
      this.wallCell[i] = k;
      const swell = bed.swell(x + nx * 0.1, z + nz * 0.1);
      this.wallSwell[i * 2] = swell.amp * Math.cos(swell.phase);
      this.wallSwell[i * 2 + 1] = swell.amp * Math.sin(swell.phase);
    }
  }

  /** Sends a set wave at a point of the wall, travelling along (dx, dz). It starts out at sea and takes some seconds to arrive. */
  send(x: number, z: number, dx: number, dz: number, amp: number, width: number): void {
    const size = Math.hypot(dx, dz);
    dx /= size;
    dz /= size;
    // The line it starts on runs along the wall it is meant for.
    const facingX = Math.abs(x) > Math.abs(z);
    const out = Math.sign(facingX ? x : z);
    const line = out * (this.bed.half + REACH);
    const c = Math.sqrt(this.bed.gravity * DEEP);
    const lead = REACH / Math.abs(facingX ? dx : dz);
    const middle = (facingX ? z : x) - (facingX ? dz : dx) * lead;
    const cells: number[] = [];
    const delay: number[] = [];
    const gain: number[] = [];
    for (let s = -HALF + SPONGE; s < HALF - SPONGE; s += DX) {
      const k = facingX ? index(line, s) : index(s, line);
      const g = Math.exp(-(((s - middle) / width) ** 4));
      if (!this.wetCell[k] || g < 0.02) continue;
      cells.push(k);
      gain.push(g);
      delay.push(((s - middle) * (facingX ? dz : dx)) / c);
    }
    this.sets.push({ cells: Int32Array.from(cells), delay: Float32Array.from(delay), gain: Float32Array.from(gain), dx, dz, amp, born: this.time + 3.2 });
    // No two waves tear the same way.
    let p = Math.random() * 100;
    for (let i = 0; i < this.wall.count; i++) {
      const wave = (f: number, o: number) => Math.sin((i / this.wall.count) * Math.PI * 2 * f + p * o);
      this.rough[i] = 1 + 0.16 * wave(17, 1) + 0.13 * wave(41, 1.7) + 0.1 * wave(83, 2.3) + 0.06 * (Math.random() - 0.5);
    }
  }

  /** Call after a gap in time: the swell has moved on without the grid, and that jump is not a blow on the wall. */
  settle(): void {
    this.fresh = true;
  }

  step(): void {
    const { eta, u, w, rest, cells, wetCell, bed } = this;
    const push = (bed.gravity * STEP) / DX;
    this.time += STEP;
    const t = this.time;

    for (const set of this.sets) {
      const c = Math.sqrt(bed.gravity * DEEP);
      for (let i = 0; i < set.cells.length; i++) {
        // The sea draws back a little, a crest follows, and a smaller one behind it.
        const s = t - set.born - set.delay[i];
        const shape = Math.exp(-((s / 0.8) ** 2)) - 0.18 * Math.exp(-(((s + 2) / 0.9) ** 2)) + 0.45 * Math.exp(-(((s - 3.6) / 0.85) ** 2));
        const flow = set.amp * set.gain[i] * shape * (c / DX) * STEP;
        const k = set.cells[i];
        const speed = flow * Math.sqrt(bed.gravity / DEEP) * 0.5;
        eta[k] += flow;
        // Momentum to match, shared by both faces of the cell, so the wave leaves in one direction only.
        u[k] += speed * set.dx;
        u[k + 1] += speed * set.dx;
        w[k] += speed * set.dz;
        w[k + GRID] += speed * set.dz;
      }
    }
    this.sets = this.sets.filter((s) => t < s.born + 9);

    for (let n = 0; n < cells.length; n++) {
      const k = cells[n];
      const e = eta[k];
      if (wetCell[k - 1]) u[k] = (u[k] - push * (e - eta[k - 1])) * this.calm[k];
      if (wetCell[k - GRID]) w[k] = (w[k] - push * (e - eta[k - GRID])) * this.calm[k];
    }
    // No water passes through the wall: what the swell brings, the wall sends back.
    // The swell comes up gently at first, so that nothing hits a standing start.
    const ease = Math.min(1, t / 4);
    const cos = Math.cos(bed.omega * t) * ease;
    const sin = Math.sin(bed.omega * t) * ease;
    for (const f of this.faces) (f.along === 'u' ? u : w)[f.k] = -(f.c * cos + f.s * sin);

    // The deeper side feeds each face, which lets a crest outrun its trough and steepen into a bore.
    const flux = (v: number, a: number, b: number): number => {
      const k = v > 0 ? a : b;
      return v * Math.max(0, rest[k] + (wetCell[k] ? eta[k] : 0) || rest[v > 0 ? b : a]);
    };
    const next = this.spare;
    const share = STEP / DX;
    for (let n = 0; n < cells.length; n++) {
      const k = cells[n];
      next[k] = eta[k] - share * (flux(u[k + 1], k, k + 1) - flux(u[k], k - 1, k) + flux(w[k + GRID], k, k + GRID) - flux(w[k], k - GRID, k));
    }
    const fade = Math.exp(-STEP / 1.7);
    for (let n = 0; n < cells.length; n++) {
      const k = cells[n];
      const e = next[k];
      const l = wetCell[k - 1] ? next[k - 1] : e;
      const r = wetCell[k + 1] ? next[k + 1] : e;
      const d = wetCell[k - GRID] ? next[k - GRID] : e;
      const a = wetCell[k + GRID] ? next[k + GRID] : e;
      // Too steep, or too high for the depth, to stand: it breaks, which turns motion into white water.
      const breaking = Math.min(1, Math.max(0, Math.hypot(r - l, a - d) / (2 * DX) - 0.4, (e / rest[k] - 0.66) * 1.3) * 3.5) * (e > 0.03 ? 1 : 0);
      eta[k] = Math.max(-rest[k], (e + (l + r + d + a - 4 * e) * (0.0015 + 0.045 * breaking)) * this.calm[k]);
      this.foam[k] = Math.min(1, this.foam[k] * fade + breaking * STEP * 5);
    }
    if (++this.ticks % 2 === 0) this.carryFoam();
    this.climb(cos, sin);
    for (let n = 0; n < this.shore.length; n += 2) eta[this.shore[n]] = eta[this.shore[n + 1]];
  }

  /** The water that the wall turns upward rises as a jet and falls back under gravity. */
  private climb(cos: number, sin: number): void {
    const { count, level, top, speed, wet } = this.wall;
    for (let i = 0; i < count; i++) {
      const k = this.wallCell[i];
      const now = this.eta[k] + this.wallSwell[i * 2] * cos + this.wallSwell[i * 2 + 1] * sin;
      const rise = !this.fresh ? (now - this.before[i]) / STEP : 0;
      this.before[i] = now;
      level[i] += (now - level[i]) * 0.5;
      const jet = rise * JET * this.rough[i];
      if (rise > 0.16 && jet > speed[i]) speed[i] += (jet - speed[i]) * 0.3;
      top[i] += speed[i] * STEP;
      speed[i] -= this.bed.gravity * STEP;
      if (top[i] <= level[i]) {
        // The falling sheet churns the water at the foot of the wall.
        if (speed[i] < -0.35) this.foam[k] = Math.min(1, this.foam[k] - speed[i] * 0.35);
        top[i] = level[i];
        speed[i] = Math.max(0, rise);
      }
      wet[i] = Math.max(top[i], wet[i] - 0.09 * STEP * (1 + wet[i] * 4));
    }
    this.fresh = false;
    // Neighbouring water holds together.
    for (let i = 0; i < count; i++) {
      const a = (i + count - 1) % count;
      const b = (i + 1) % count;
      speed[i] += (speed[a] + speed[b] - 2 * speed[i]) * 0.04;
      top[i] += (top[a] + top[b] - 2 * top[i]) * 0.04;
    }
  }

  private carryFoam(): void {
    const { foam, u, w, spare, cells, wetCell } = this;
    for (let n = 0; n < cells.length; n++) {
      const k = cells[n];
      const x = Math.max(-1, Math.min(1, ((u[k] + u[k + 1]) * STEP) / DX));
      const z = Math.max(-1, Math.min(1, ((w[k] + w[k + GRID]) * STEP) / DX));
      const kx = x > 0 ? k - 1 : k + 1;
      const kz = z > 0 ? k - GRID : k + GRID;
      const f = foam[k];
      let v = f;
      if (wetCell[kx]) v += (foam[kx] - f) * Math.abs(x);
      if (wetCell[kz]) v += (foam[kz] - f) * Math.abs(z);
      // Turbulence spreads it.
      for (const o of [k - 1, k + 1, k - GRID, k + GRID]) if (wetCell[o]) v += (foam[o] - f) * 0.012;
      spare[k] = v;
    }
    for (let n = 0; n < cells.length; n++) foam[cells[n]] = spare[cells[n]];
    for (let n = 0; n < this.shore.length; n += 2) foam[this.shore[n]] = foam[this.shore[n + 1]];
  }

  /** Height of these waves at a point, above whatever else moves the sea. */
  height(x: number, z: number): number {
    if (Math.abs(x) > HALF - 0.2 || Math.abs(z) > HALF - 0.2) return 0;
    const i = (x + HALF) / DX - 0.5;
    const j = (z + HALF) / DX - 0.5;
    const a = Math.floor(i);
    const b = Math.floor(j);
    const k = b * GRID + a;
    const p = i - a;
    const q = j - b;
    return (this.eta[k] * (1 - p) + this.eta[k + 1] * p) * (1 - q) + (this.eta[k + GRID] * (1 - p) + this.eta[k + GRID + 1] * p) * q;
  }

  /** Splashes and falling drops leave foam where they hit the sea. */
  addFoam(x: number, z: number, amount: number): void {
    if (Math.abs(x) > HALF - 0.2 || Math.abs(z) > HALF - 0.2) return;
    const k = index(x, z);
    if (this.wetCell[k]) this.foam[k] = Math.min(1, this.foam[k] + amount);
  }

  /** Height, slope and foam for the drawn sea; `half` packs a number for the texture. */
  write(out: Uint16Array, half: (v: number) => number): void {
    const { eta, foam } = this;
    const put = (k: number): void => {
      out[k * 4] = half(eta[k]);
      out[k * 4 + 1] = half((eta[k + 1] - eta[k - 1]) / (2 * DX));
      out[k * 4 + 2] = half((eta[k + GRID] - eta[k - GRID]) / (2 * DX));
      out[k * 4 + 3] = half(foam[k]);
    };
    for (let n = 0; n < this.cells.length; n++) put(this.cells[n]);
    for (let n = 0; n < this.shore.length; n += 2) put(this.shore[n]);
  }
}

const at = (i: number): number => (i + 0.5) * DX - HALF;
const index = (x: number, z: number): number => Math.floor((z + HALF) / DX) * GRID + Math.floor((x + HALF) / DX);
