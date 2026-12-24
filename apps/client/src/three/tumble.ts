/**
 * Real physics for a throw of two dice: rigid bodies that tip over their corners and edges, knock into each
 * other and settle flat. A throw is worked out in full before it is shown, and then only played back; which
 * number lands on top is up to the caller, who turns the painted faces to suit (see `faceTurn`).
 */
import { Quaternion, Vector3 } from 'three';

export interface Hit {
  /** Seconds into the throw. */
  at: number;
  die: 0 | 1;
  /** Against the table, or against the other die. */
  table: boolean;
  /** 0..1. */
  power: number;
  spot: Vector3;
}

export interface Tumble {
  /** Seconds until both dice lie still. */
  duration: number;
  hits: Hit[];
  /** Where each die ends, flat on the table. */
  rest: { position: Vector3; turn: Quaternion }[];
  /** Puts die `i` where it is `t` seconds in. */
  pose(i: number, t: number, position: Vector3, turn: Quaternion): void;
}

const STEP = 1 / 240;
/** Every second step is kept for playback. */
const KEEP = 2;
/** Heavier than life: at this size true gravity would look like slow motion. */
const GRAVITY = 30;
const TABLE_GRIP = 0.5;
const DICE_GRIP = 0.12;
/** How much speed comes back from a knock; slow touches do not bounce at all. */
const TABLE_BOUNCE = 0.3;
const DICE_BOUNCE = 0.35;
const SOFT = 0.9;
/** The table eats a little speed for as long as a die touches it, per second. */
const FELT = 5;
const PASSES = 8;
const LONGEST = 2.6;
/** The last part of a throw, in seconds, in which the dice are eased to lying exactly flat. */
const SETTLE = 0.08;
/** Rounding of the corners, as a part of the die's size. */
const ROUND = 0.13;

const UP = new Vector3(0, 1, 0);

interface Body {
  p: Vector3;
  q: Quaternion;
  v: Vector3;
  w: Vector3;
  /** The rounded corners, then the middles of the edges, from the die's centre: as made and as turned now. */
  local: Vector3[];
  arms: Vector3[];
  path: number[];
  lastHit: number;
}

interface Contact {
  a: Body;
  b: Body | null;
  /** Points from `b` (or the table) toward `a`. */
  n: Vector3;
  ra: Vector3;
  rb: Vector3;
  depth: number;
  mass: number;
  /** The same for sliding: as light as the contact can feel in any direction, so friction never adds speed. */
  sideMass: number;
  want: number;
  push: number;
  grip: number;
  /** Friction so far. */
  drag: Vector3;
}

/** A cube turns equally easily about every axis, which keeps all of this short: its inertia is one number. */
class Table {
  readonly bodies: Body[];
  private readonly inner: number;
  private readonly round: number;
  private readonly invI: number;
  private readonly tmp = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Quaternion()] as const;
  time = 0;
  readonly hits: Hit[] = [];

  constructor(private readonly size: number, starts: { p: Vector3; q: Quaternion; v: Vector3; w: Vector3 }[]) {
    this.round = size * ROUND;
    this.inner = size / 2 - this.round;
    this.invI = 6 / size ** 2;
    const local: Vector3[] = [];
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1])
        for (const z of [-1, 0, 1]) if (Math.abs(x) + Math.abs(y) + Math.abs(z) >= 2) local.push(new Vector3(x, y, z).multiplyScalar(this.inner));
    this.bodies = starts.map((s) => ({ ...s, local, arms: local.map((l) => l.clone()), path: [], lastHit: -1 }));
  }

  step(n: number): void {
    const contacts: Contact[] = [];
    const [a, b] = this.bodies;
    const close = a.p.distanceToSquared(b.p) < this.size ** 2 * 3;
    for (const body of this.bodies) {
      body.v.y -= GRAVITY * STEP;
      const low = body.p.y < this.size * 0.9;
      if (!low && !close) continue;
      body.arms.forEach((arm, i) => arm.copy(body.local[i]).applyQuaternion(body.q));
      if (!low) continue;
      for (const arm of body.arms) {
        const depth = this.round - (body.p.y + arm.y);
        if (depth > 0) contacts.push(this.contact(body, null, UP.clone(), arm.clone().addScaledVector(UP, -this.round), new Vector3(), depth));
      }
    }
    if (close) {
      this.touch(a, b, contacts);
      this.touch(b, a, contacts);
    }
    if (contacts.length) {
      for (let pass = 0; pass < PASSES; pass++) for (const c of contacts) this.solve(c);
      for (const { a: body, b: other, push } of contacts) {
        if (other || !push) continue;
        body.w.multiplyScalar(1 - FELT * STEP);
        body.v.multiplyScalar(1 - FELT * STEP);
      }
      this.note(contacts);
    }

    const [axis, , , , turn] = this.tmp;
    for (const body of this.bodies) {
      body.p.addScaledVector(body.v, STEP);
      const speed = body.w.length();
      if (speed > 1e-6) body.q.premultiply(turn.setFromAxisAngle(axis.copy(body.w).divideScalar(speed), speed * STEP)).normalize();
      if (n % KEEP === 0) body.path.push(body.p.x, body.p.y, body.p.z, body.q.x, body.q.y, body.q.z, body.q.w);
    }
    // Whatever still overlaps is eased apart.
    for (const c of contacts) {
      const fix = Math.max(0, c.depth - 0.002) * 0.12;
      c.a.p.addScaledVector(c.n, c.b ? fix / 2 : fix);
      c.b?.p.addScaledVector(c.n, -fix / 2);
    }
    this.time += STEP;
  }

  /** Corners and edges of `a` against the rounded box of `b`. */
  private touch(a: Body, b: Body, out: Contact[]): void {
    const [at, near, gap, , back] = this.tmp;
    back.copy(b.q).invert();
    for (const arm of a.arms) {
      at.copy(a.p).add(arm).sub(b.p).applyQuaternion(back);
      near.set(clamp(at.x, this.inner), clamp(at.y, this.inner), clamp(at.z, this.inner));
      gap.copy(at).sub(near);
      const far = gap.length();
      const depth = this.round * 2 - far;
      if (depth <= 0 || far < 1e-5) continue;
      const n = gap.divideScalar(far).applyQuaternion(b.q).clone();
      const rb = near.applyQuaternion(b.q).clone().addScaledVector(n, this.round);
      out.push(this.contact(a, b, n, arm.clone().addScaledVector(n, -this.round), rb, depth));
    }
  }

  private contact(a: Body, b: Body | null, n: Vector3, ra: Vector3, rb: Vector3, depth: number): Contact {
    const spin = (r: Vector3) => this.tmp[3].crossVectors(r, n).lengthSq() * this.invI;
    const mass = 1 / (1 + spin(ra) + (b ? 1 + spin(rb) : 0));
    const sideMass = 1 / (1 + ra.lengthSq() * this.invI + (b ? 1 + rb.lengthSq() * this.invI : 0));
    const c: Contact = { a, b, n, ra, rb, depth, mass, sideMass, want: 0, push: 0, grip: b ? DICE_GRIP : TABLE_GRIP, drag: new Vector3() };
    const closing = -this.speedAt(c, new Vector3()).dot(n);
    if (closing > SOFT) c.want = closing * (b ? DICE_BOUNCE : TABLE_BOUNCE);
    return c;
  }

  private speedAt(c: Contact, out: Vector3): Vector3 {
    const t = this.tmp[3];
    out.copy(c.a.v).add(t.crossVectors(c.a.w, c.ra));
    if (c.b) out.sub(c.b.v).sub(t.crossVectors(c.b.w, c.rb));
    return out;
  }

  private shove(c: Contact, impulse: Vector3, k: number): void {
    const t = this.tmp[3];
    c.a.v.addScaledVector(impulse, k);
    c.a.w.addScaledVector(t.crossVectors(c.ra, impulse), k * this.invI);
    if (!c.b) return;
    c.b.v.addScaledVector(impulse, -k);
    c.b.w.addScaledVector(t.crossVectors(c.rb, impulse), -k * this.invI);
  }

  private solve(c: Contact): void {
    const [speed, side] = this.tmp;
    this.speedAt(c, speed);
    const before = c.push;
    c.push = Math.max(0, before + (c.want - speed.dot(c.n)) * c.mass);
    this.shove(c, c.n, c.push - before);

    this.speedAt(c, side);
    side.addScaledVector(c.n, -side.dot(c.n)).multiplyScalar(-c.sideMass);
    const old = speed.copy(c.drag);
    c.drag.add(side).clampLength(0, c.push * c.grip);
    this.shove(c, side.copy(c.drag).sub(old), 1);
  }

  private note(contacts: Contact[]): void {
    for (const [i, body] of this.bodies.entries())
      for (const table of [true, false]) {
        const mine = contacts.filter((c) => c.a === body && !c.b === table);
        const push = mine.reduce((sum, c) => sum + c.push, 0);
        if (push < 0.55 || this.time - body.lastHit < 0.045) continue;
        body.lastHit = this.time;
        const hardest = mine.reduce((x, y) => (y.push > x.push ? y : x));
        this.hits.push({ at: this.time, die: i as 0 | 1, table, power: Math.min(1, push / 7), spot: hardest.ra.clone().add(body.p) });
      }
  }

  still(): boolean {
    return this.bodies.every((b) => b.v.lengthSq() < 0.004 && b.w.lengthSq() < 0.03 && b.p.y < this.size * 0.51 && flatness(b.q) > 0.9995);
  }
}

const clamp = (x: number, m: number): number => Math.min(m, Math.max(-m, x));

/** The die's own axis that points up. */
function upAxis(q: Quaternion): Vector3 {
  const up = UP.clone().applyQuaternion(q.clone().invert());
  const [x, y, z] = [Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)];
  return x > y && x > z ? new Vector3(Math.sign(up.x), 0, 0) : y > z ? new Vector3(0, Math.sign(up.y), 0) : new Vector3(0, 0, Math.sign(up.z));
}

/** 1 when a face lies exactly flat. */
const flatness = (q: Quaternion): number => upAxis(q).applyQuaternion(q).y;

/** The turn of the painted faces that brings `normal` to the top of a die resting at `rest`. */
export function faceTurn(rest: Quaternion, normal: Vector3): Quaternion {
  const up = upAxis(rest);
  // Through a third axis when the face is on the far side, so the cube still lands on itself.
  if (normal.dot(up) < -0.5) return new Quaternion().setFromAxisAngle(new Vector3(up.y, up.z, up.x).normalize(), Math.PI);
  return new Quaternion().setFromUnitVectors(normal, up);
}

const spread = (random: () => number, by: number): number => (random() - 0.5) * 2 * by;

/** Any way up, all equally likely. */
function anyTurn(random: () => number): Quaternion {
  const [u, a, b] = [random(), random() * Math.PI * 2, random() * Math.PI * 2];
  const [low, high] = [Math.sqrt(1 - u), Math.sqrt(u)];
  return new Quaternion(low * Math.sin(a), low * Math.cos(a), high * Math.sin(b), high * Math.cos(b));
}

function attempt(size: number, random: () => number): Table {
  // Both come in along -z and cross over a little, so that they meet around the middle.
  const cross = random() < 0.5 ? 1 : -1;
  const starts = [0, 1].map((i) => {
    const side = (i ? 1 : -1) * cross;
    const v = new Vector3(-side * (0.8 + random() * 0.7), 1.6 + spread(random, 0.6), -(6.5 + random() * 1.2 + i * 0.9));
    return {
      p: new Vector3(side * (0.55 + random() * 0.2), 2.4 + random() * 0.35, i * 0.6),
      q: anyTurn(random),
      v,
      // Mostly head over heels, the way a hand lets go.
      w: new Vector3(-(6 + random() * 6), spread(random, 5), spread(random, 3)),
    };
  });
  return new Table(size, starts);
}

/**
 * Works out one good throw. It comes from the +z side and ends with the pair side by side around the origin.
 * Most random throws end badly placed, so it tries several; it pauses after each so a phone can spread the work.
 */
export function* findTumble(size: number, random: () => number = Math.random): Generator<void, Tumble> {
  let best: { table: Table; score: number } | null = null;
  for (let tries = 0; tries < 60; tries++) {
    const table = attempt(size, random);
    yield;
    for (let n = 0; table.time < LONGEST && !(n % 8 === 0 && table.still()); n++) table.step(n);
    if (!table.still()) continue;
    const [a, b] = table.bodies;
    const gap = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) / size;
    // The whole throw may be turned to lay the pair across the view, but it must still come from the front.
    const turned = Math.abs(lineUp(a.p, b.p));
    const met = table.hits.some((h) => !h.table);
    const score = Math.max(0, gap - 2.1) + Math.max(0, 1.12 - gap) * 4 + Math.max(0, turned - 0.75) * 2 + Math.max(0, table.time - 1.6) * 2 + Math.max(0, 1 - table.time) * 2 + (met ? 0 : 0.25);
    if (!best || score < best.score) best = { table, score };
    if (score === 0) break;
  }
  if (!best) throw new Error('no throw came to rest');
  return played(best.table, size);
}

/** The same without the pauses. */
export function finish(search: Generator<void, Tumble>): Tumble {
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
  }
}

/** The turn about the vertical that lays the pair from left to right, whichever die is on the left. */
function lineUp(a: Vector3, b: Vector3): number {
  const angle = Math.atan2(b.z - a.z, b.x - a.x);
  return angle > Math.PI / 2 ? angle - Math.PI : angle < -Math.PI / 2 ? angle + Math.PI : angle;
}

/** When the last movement anyone could see is over; the physics itself still trembles for a while after that. */
function atRest({ bodies }: Table): number {
  const [p, q] = [new Vector3(), new Quaternion()];
  const moves = (body: Body, n: number) => p.fromArray(body.path, n * 7).distanceTo(body.p) > 0.012 || q.fromArray(body.path, n * 7 + 3).angleTo(body.q) > 0.035;
  let n = bodies[0].path.length / 7 - 1;
  while (n > 0 && !bodies.some((b) => moves(b, n))) n--;
  return (n + 1) * STEP * KEEP;
}

function played(table: Table, size: number): Tumble {
  const [a, b] = table.bodies;
  const middle = a.p.clone().add(b.p).multiplyScalar(0.5).setY(0);
  // Not quite level: two dice in a perfect row look placed, not thrown.
  const yaw = new Quaternion().setFromAxisAngle(UP, lineUp(a.p, b.p) * 0.8);
  const place = (p: Vector3): Vector3 => p.sub(middle).applyQuaternion(yaw);
  const duration = Math.min(table.time, atRest(table) + SETTLE);
  const rest = table.bodies.map((body) => {
    const flat = new Quaternion().setFromUnitVectors(upAxis(body.q).applyQuaternion(body.q), UP).multiply(body.q);
    return { position: place(body.p.clone()).setY(size / 2), turn: flat.premultiply(yaw) };
  });
  const frame = STEP * KEEP;
  const [p2, q2] = [new Vector3(), new Quaternion()];
  return {
    duration,
    rest,
    hits: table.hits.filter((h) => h.at < duration).map((h) => ({ ...h, spot: place(h.spot) })),
    pose(i, t, position, turn) {
      const { path } = table.bodies[i];
      const last = path.length / 7 - 1;
      const f = Math.min(last, Math.max(0, t / frame));
      const n = Math.min(last - 1, Math.floor(f));
      const k = f - n;
      position.fromArray(path, n * 7).lerp(p2.fromArray(path, (n + 1) * 7), k);
      turn.fromArray(path, n * 7 + 3).slerp(q2.fromArray(path, (n + 1) * 7 + 3), k);
      place(position);
      turn.premultiply(yaw);
      // The last breath of it closes the hair's width to lying exactly flat.
      const end = Math.min(1, Math.max(0, (t - duration + SETTLE) / SETTLE));
      if (end > 0) {
        position.lerp(rest[i].position, end);
        turn.slerp(rest[i].turn, end);
      }
    },
  };
}
