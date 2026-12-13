import * as THREE from 'three';
import { waveHeight } from './water';

/** Something boats steer around: a circle (island) or the board's square. */
export type Obstacle = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'square'; half: number };

const SEA_MIN = 7.5;
const SEA_MAX = 17;
const CRUISE = 0.75;
const MAX_TURN = 0.55;
const WAKE_EVERY = 0.12;
const WAKE_LIFE = 2.2;

interface Sailor {
  group: THREE.Group;
  pos: THREE.Vector2;
  heading: number;
  speed: number;
  target: THREE.Vector2;
  retarget: number;
  wakeTimer: number;
  size: number;
  /** Low-passed steering direction, so a sudden push doesn't swing the bow back and forth. */
  steer: THREE.Vector2;
  /** Smoothed turn rate (rad/s), used for banking. */
  yawRate: number;
}

interface Foam {
  mesh: THREE.Mesh;
  age: number;
}

/** Vector from the nearest point of a centred square to `p`; zero inside the square. */
function squareAway(p: THREE.Vector2, half: number): THREE.Vector2 {
  const nearest = new THREE.Vector2(THREE.MathUtils.clamp(p.x, -half, half), THREE.MathUtils.clamp(p.y, -half, half));
  const away = p.clone().sub(nearest);
  return away.lengthSq() > 1e-9 ? away : p.clone().normalize().multiplyScalar(1e-3);
}

const ringTexture = (() => {
  let tex: THREE.CanvasTexture | null = null;
  return () => {
    if (tex) return tex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    tex = new THREE.CanvasTexture(c);
    return tex;
  };
})();

/**
 * Boats that steer like little ships: they wander between random spots at sea, turn with a limited rate,
 * slow down in tight turns, keep clear of islands, the board and each other, ride the same waves the
 * water shader draws, and leave a fading foam wake.
 */
export class Fleet {
  private readonly sailors: Sailor[] = [];
  private readonly foam: Foam[] = [];
  private readonly foamGeo = new THREE.PlaneGeometry(1, 1);

  constructor(
    private readonly scene: THREE.Scene,
    private readonly obstacles: Obstacle[],
  ) {}

  add(group: THREE.Group, angle: number, size: number): void {
    const r = (SEA_MIN + SEA_MAX) / 2;
    const pos = new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
    const heading = angle + Math.PI / 2;
    const steer = new THREE.Vector2(Math.cos(heading), Math.sin(heading));
    const sailor: Sailor = { group, pos, heading, speed: CRUISE, target: pos.clone(), retarget: 0, wakeTimer: 0, size, steer, yawRate: 0 };
    this.keepOut(sailor);
    this.pickTarget(sailor);
    this.sailors.push(sailor);
  }

  private pickTarget(s: Sailor): void {
    for (let tries = 0; tries < 20; tries++) {
      const a = Math.atan2(s.pos.y, s.pos.x) + (Math.random() - 0.3) * 1.6;
      const r = SEA_MIN + Math.random() * (SEA_MAX - SEA_MIN);
      const t = new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      if (this.clearance(t) > 1.2) {
        s.target.copy(t);
        break;
      }
    }
    s.retarget = 8 + Math.random() * 10;
  }

  /** Distance from a point to the nearest obstacle edge. */
  private clearance(p: THREE.Vector2): number {
    let best = Infinity;
    for (const o of this.obstacles) {
      if (o.kind === 'circle') best = Math.min(best, Math.hypot(p.x - o.x, p.y - o.z) - o.r);
      else best = Math.min(best, squareAway(p, o.half).length());
    }
    return best;
  }

  /** Push away from nearby obstacles and boats; stronger the closer they are. */
  private avoidance(s: Sailor): THREE.Vector2 {
    const push = new THREE.Vector2();
    const look = s.pos.clone().add(new THREE.Vector2(Math.cos(s.heading), Math.sin(s.heading)).multiplyScalar(1.5));
    for (const p of [s.pos, look]) {
      for (const o of this.obstacles) {
        let away: THREE.Vector2;
        let gap: number;
        if (o.kind === 'circle') {
          away = new THREE.Vector2(p.x - o.x, p.y - o.z);
          gap = away.length() - o.r;
        } else {
          // Away from the nearest point of the square: continuous around its corners, unlike picking an axis.
          away = squareAway(p, o.half);
          gap = away.length();
        }
        if (gap < 2.4) push.add(away.normalize().multiplyScalar((2.4 - Math.max(gap, 0)) * 1.8));
      }
    }
    for (const other of this.sailors) {
      if (other === s) continue;
      const away = s.pos.clone().sub(other.pos);
      const gap = away.length() - (s.size + other.size) / 2;
      if (gap < 1.5) push.add(away.normalize().multiplyScalar((1.5 - Math.max(gap, 0)) * 1.2));
    }
    // Stay inside the sea ring.
    const r = s.pos.length();
    if (r > SEA_MAX) push.add(s.pos.clone().normalize().multiplyScalar(-(r - SEA_MAX)));
    return push;
  }

  /** Hard limit behind the steering: a hull never overlaps an island, a pier or the board. */
  private keepOut(s: Sailor): void {
    const hull = s.size * 0.4;
    for (const o of this.obstacles) {
      if (o.kind === 'circle') {
        const dx = s.pos.x - o.x;
        const dz = s.pos.y - o.z;
        const dist = Math.hypot(dx, dz) || 1e-3;
        const min = o.r + hull;
        if (dist < min) s.pos.set(o.x + (dx / dist) * min, o.z + (dz / dist) * min);
      } else {
        const away = squareAway(s.pos, o.half);
        const gap = away.length();
        if (gap < hull) s.pos.add(away.normalize().multiplyScalar(hull - gap));
      }
    }
  }

  update(dt: number, time: number): void {
    dt = Math.min(dt, 0.1);
    for (const s of this.sailors) {
      s.retarget -= dt;
      const toTarget = s.target.clone().sub(s.pos);
      if (toTarget.length() < 1.5 || s.retarget <= 0) this.pickTarget(s);
      const desired = toTarget.normalize().add(this.avoidance(s));
      if (desired.lengthSq() > 1e-6) s.steer.lerp(desired.normalize(), Math.min(1, dt * 1.2)).normalize();
      const want = Math.atan2(s.steer.y, s.steer.x);
      let turn = want - s.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      // Proportional rudder: turns ease in as the bow lines up instead of overshooting left and right.
      const rate = THREE.MathUtils.clamp(turn * 0.9, -MAX_TURN, MAX_TURN) * dt;
      s.heading += rate;
      s.yawRate += (rate / Math.max(dt, 1e-3) - s.yawRate) * Math.min(1, dt * 2);
      // Ease off in sharp turns, like a boat losing way.
      const targetSpeed = CRUISE * (1 - Math.min(Math.abs(turn) / Math.PI, 0.7));
      s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 0.8);
      s.pos.add(new THREE.Vector2(Math.cos(s.heading), Math.sin(s.heading)).multiplyScalar(s.speed * dt));
      this.keepOut(s);

      // Buoyancy: sit on the wave surface and tilt with its slope, plus a bank into the turn.
      const g = s.group;
      const y = waveHeight(s.pos.x, s.pos.y, time);
      const ahead = 0.4 * s.size;
      const fx = Math.cos(s.heading);
      const fz = Math.sin(s.heading);
      const pitchSlope = (waveHeight(s.pos.x + fx * ahead, s.pos.y + fz * ahead, time) - waveHeight(s.pos.x - fx * ahead, s.pos.y - fz * ahead, time)) / (2 * ahead);
      const side = 0.25 * s.size;
      const rollSlope = (waveHeight(s.pos.x - fz * side, s.pos.y + fx * side, time) - waveHeight(s.pos.x + fz * side, s.pos.y - fx * side, time)) / (2 * side);
      g.position.set(s.pos.x, -0.45 + y, s.pos.y);
      g.rotation.set(0, 0, 0);
      g.rotateY(-s.heading);
      g.rotateZ(Math.atan(pitchSlope) * 0.6);
      g.rotateX(Math.atan(rollSlope) * 0.6 - THREE.MathUtils.clamp(s.yawRate * 0.2, -0.12, 0.12));

      s.wakeTimer -= dt;
      if (s.wakeTimer <= 0 && s.speed > 0.2) {
        s.wakeTimer = WAKE_EVERY;
        this.spawnFoam(s.pos.x - fx * s.size * 0.5, s.pos.y - fz * s.size * 0.5, s.size * 0.35, time);
      }
    }

    for (let i = this.foam.length - 1; i >= 0; i--) {
      const f = this.foam[i];
      f.age += dt;
      const k = f.age / WAKE_LIFE;
      if (k >= 1) {
        this.scene.remove(f.mesh);
        this.foam.splice(i, 1);
        continue;
      }
      const base = f.mesh.userData.size as number;
      f.mesh.scale.setScalar(base * (1 + k * 2.5));
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
      f.mesh.position.y = -0.43 + waveHeight(f.mesh.position.x, f.mesh.position.z, time);
    }
  }

  private spawnFoam(x: number, z: number, size: number, time: number): void {
    const m = new THREE.Mesh(this.foamGeo, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, depthWrite: false, opacity: 0.55 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, -0.43 + waveHeight(x, z, time), z);
    m.userData.size = size;
    m.scale.setScalar(size);
    this.scene.add(m);
    this.foam.push({ mesh: m, age: 0 });
  }
}
