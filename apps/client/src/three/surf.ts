import * as THREE from 'three';
import { sound } from '../audio/sound';
import { release } from './release';
import { FINE, LIGHT, SPAN, SurfSim } from './surf-sim';
import { BOARD_HALF, BOARD_ROUND, GRAVITY, SEA_Y, SWELL_DIR, SWELL_SPEED, optics, seaAt, setSurf } from './water';

/**
 * Draws what surf-sim.ts works out: the water that runs up the board's wall and the spray torn off its top.
 * Every drop is thrown with the speed the water had there, falls at the sea's own gravity, is slowed by the air
 * and blown along by the wind, and leaves a little foam where it lands.
 */

/** Seconds between two set waves. */
const REST = [9, 17] as const;
const DROPS = 900;
const ROWS = 7;
/** How far the climbing sheet stands from the tiles: just clear of the stone foot and the gold rail. */
const SHEET = 0.03;
/** Top of the rail; drops that come down inside of it land on the board. */
const RAIL = 0.1;
const WIND = SWELL_DIR.clone().multiplyScalar(0.22);

/** Where set waves come from. Most come with the swell; some roll in from another storm, toward the sides that face the viewer. */
const COURSES = [
  { x: -1, z: 0, dx: 0.94, dz: 0.34, share: 0.3 },
  { x: 0, z: 1, dx: 0.2, dz: -0.98, share: 0.42 },
  { x: 1, z: 0, dx: -0.96, dz: -0.24, share: 0.28 },
];

export class Surf {
  readonly group = new THREE.Group();
  private readonly sim: SurfSim;
  private readonly map: THREE.DataTexture;
  private readonly sheet: THREE.DataTexture;
  private readonly spray: THREE.Points;
  private readonly pos: THREE.BufferAttribute;
  private readonly vel: THREE.BufferAttribute;
  /** Size, opacity and kind (0 a drop, 1 mist). */
  private readonly look: THREE.BufferAttribute;
  private readonly life = new Float32Array(DROPS);
  private readonly scale = { value: 600 };
  private free = 0;
  private flying = 0;
  private next = 2.5;
  private last = -1;
  private owed = 0;
  private heard = -9;

  /** `lite`, for slow devices: a coarser sea worked out half as often, and fewer drops. */
  constructor(private readonly lite: boolean) {
    this.sim = new SurfSim(
      {
        gravity: GRAVITY,
        depth: (x, z) => seaAt(x, z).depth,
        swell: seaAt,
        omega: SWELL_SPEED,
        half: BOARD_HALF,
        round: BOARD_ROUND,
      },
      lite ? LIGHT : FINE,
    );
    const GRID = this.sim.cells;
    this.map = new THREE.DataTexture(new Uint16Array(GRID * GRID * 4), GRID, GRID, THREE.RGBAFormat, THREE.HalfFloatType);
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.map.needsUpdate = true;
    setSurf(this.map, SPAN, (x, z) => this.sim.height(x, z));

    const { wall } = this.sim;
    this.sheet = new THREE.DataTexture(new Float32Array(wall.count * 4), wall.count, 1, THREE.RGBAFormat, THREE.FloatType);
    const ribbon = new THREE.BufferGeometry();
    const at: number[] = [];
    const normal: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= wall.count; i++) {
      const k = i % wall.count;
      for (let r = 0; r <= ROWS; r++) {
        at.push(wall.x[k] + wall.nx[k] * SHEET, r / ROWS, wall.z[k] + wall.nz[k] * SHEET);
        normal.push(wall.nx[k], i, wall.nz[k]);
        if (i < wall.count && r < ROWS) {
          const a = i * (ROWS + 1) + r;
          index.push(a, a + ROWS + 1, a + 1, a + 1, a + ROWS + 1, a + ROWS + 2);
        }
      }
    }
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    ribbon.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    ribbon.setIndex(index);
    const shared = { uTime: optics.uTime, uFoam: optics.uFoam, uSunColor: optics.uSunColor };
    const climbing = new THREE.Mesh(
      ribbon,
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uSheet: { value: this.sheet } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          uniform sampler2D uSheet; varying vec4 vSheet; varying float vUp; varying float vAlong;
          void main() {
            vec4 s = texelFetch(uSheet, ivec2(int(normal.y + 0.5) % ${wall.count}, 0), 0); // level, top, speed, wet
            float reach = max(s.x + (s.y - s.x) * 1.3, s.w) + 0.05;
            float y = mix(s.x - 0.07, reach, position.y);
            // Rising water leans away from the wall, the more so past the rail, which throws it back to sea.
            float out1 = max(y - s.x, 0.0) * 0.06 + 0.2 * pow(max(y - 0.44, 0.0), 1.5) * step(0.001, s.y - s.x);
            vSheet = s; vUp = y; vAlong = normal.y * ${(SPAN / GRID).toFixed(4)};
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x + normal.x * out1, ${SEA_Y.toFixed(2)} + y, position.z + normal.z * out1, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform sampler2D uFoam; uniform vec3 uSunColor; varying vec4 vSheet; varying float vUp; varying float vAlong;
          void main() {
            float tall = max(vSheet.y - vSheet.x, 0.0);
            float up = vUp - vSheet.x;
            float falling = smoothstep(0.3, -0.6, vSheet.z);
            // Foam is carried by the water it floats in, so the pattern stretches as the sheet does and slides back with it.
            float carried = up / max(tall, 0.09);
            float finger = texture2D(uFoam, vec2(vAlong * 0.33, 0.23)).g * 0.6 + texture2D(uFoam, vec2(vAlong * 0.9, 0.61)).g * 0.4;
            float lace = texture2D(uFoam, vec2(vAlong * 0.55, carried * 0.16)).r;
            float fine = texture2D(uFoam, vec2(vAlong * 1.7, carried * 0.3 + 0.6)).r;
            // The top breaks into tongues; as it slows and falls the sheet thins and tears into strands.
            float edge = tall * (0.72 + 0.5 * finger + 0.16 * fine) + 0.01;
            float body = smoothstep(edge, edge - 0.02 - tall * 0.16, up) * smoothstep(0.015, 0.06, tall);
            float strands = smoothstep(0.1, 0.45, lace * 0.6 + fine * 0.55 - (carried * 0.75 - 0.2) * falling);
            float water = body * mix(0.42, 1.0, strands);
            float white = smoothstep(0.1, 0.62, lace * 0.55 + fine * 0.4 + carried * 0.3 + 0.16 * (1.0 - falling) - 0.1);
            // Thick water low on the wall is sea green; the thin, airy top is white, with strands in their own shade.
            vec3 c = mix(vec3(0.27, 0.62, 0.68), vec3(0.96, 0.985, 1.0), white) * mix(0.84, 1.0, smoothstep(0.0, 0.5, fine)) * uSunColor;
            float a = water * mix(0.55, 0.95, white);
            // Wet stone stays dark for a while after the water has gone.
            float damp = smoothstep(vSheet.w + 0.02, vSheet.w - 0.05, vUp - 0.05 * lace) * smoothstep(0.02, 0.12, vSheet.w - vSheet.x) * 0.26 * step(vUp, 0.5);
            gl_FragColor = vec4(mix(vec3(0.05, 0.12, 0.16), c, a / max(a + damp * (1.0 - a), 0.001)), a + damp * (1.0 - a));
            if (gl_FragColor.a < 0.004) discard;
            #include <colorspace_fragment>
          }`,
      }),
    );

    const geometry = new THREE.BufferGeometry();
    const attribute = (name: string): THREE.BufferAttribute => {
      const a = new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    this.pos = attribute('position');
    this.vel = attribute('aVel');
    this.look = attribute('aLook');
    this.spray = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uScale: this.scale },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec3 aVel; attribute vec3 aLook; uniform float uScale; varying vec3 vLook; varying vec3 vStreak;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec2 v = (modelViewMatrix * vec4(aVel, 0.0)).xy;
            float speed = length(v);
            // A flying drop is drawn out along its path, as the eye or a camera sees it.
            float long1 = 1.0 + min(speed * 1.1, 1.3) * (1.0 - aLook.z);
            vStreak = vec3(v / max(speed, 0.001) * vec2(1.0, -1.0), long1);
            vLook = aLook;
            gl_PointSize = max(aLook.x * long1 * uScale / -mv.z, 1.5) * step(0.004, aLook.y);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uFoam; uniform vec3 uSunColor; varying vec3 vLook; varying vec3 vStreak;
          void main() {
            vec2 q = gl_PointCoord - 0.5;
            float a;
            if (vLook.z > 0.5) {
              float n = texture2D(uFoam, gl_PointCoord * 0.16 + vStreak.xy * 0.1).g;
              a = smoothstep(0.5, 0.05, length(q)) * (0.45 + 0.55 * n) * vLook.y;
            } else {
              float along = dot(q, vStreak.xy);
              float across = dot(q, vec2(-vStreak.y, vStreak.x)) * vStreak.z;
              a = smoothstep(0.5, 0.22, length(vec2(along, across))) * vLook.y;
            }
            gl_FragColor = vec4(vec3(0.95, 0.985, 1.0) * uSunColor, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    for (const o of [climbing, this.spray]) o.frustumCulled = false;
    climbing.renderOrder = 1;
    this.spray.renderOrder = 2;
    this.group.add(climbing, this.spray);
  }

  /** `scale`: half the picture's height in device pixels over the tangent of half the view, which turns world sizes into points. */
  update(t: number, scale: number): void {
    this.scale.value = scale;
    if (this.last < 0) this.last = this.sim.time = t;
    // The swell in the grid and the drawn swell share one clock; after a pause both simply carry on. A slow device
    // skips the time it can't keep up with, or the sea would cost it the more the slower it gets.
    const step = this.sim.dt;
    const most = 0.085;
    this.owed += t - this.last;
    if (this.owed > most) {
      this.sim.settle();
      this.owed = most;
    }
    this.last = t;
    if (t > this.next) this.send(t);
    let steps = 0;
    while (this.owed >= step) {
      this.owed -= step;
      this.sim.time = t - this.owed - step;
      this.sim.step();
      this.throwSpray(step);
      this.fly(step);
      steps++;
    }
    if (!steps) return;
    this.sim.write(this.map.image.data as unknown as Uint16Array, THREE.DataUtils.toHalfFloat);
    this.map.needsUpdate = true;
    const { wall } = this.sim;
    const data = this.sheet.image.data as unknown as Float32Array;
    for (let i = 0; i < wall.count; i++) {
      data[i * 4] = wall.level[i];
      data[i * 4 + 1] = wall.top[i];
      data[i * 4 + 2] = wall.speed[i];
      data[i * 4 + 3] = wall.wet[i];
    }
    this.sheet.needsUpdate = true;
    this.spray.visible = this.flying > 0;
    if (this.flying) this.pos.needsUpdate = this.vel.needsUpdate = this.look.needsUpdate = true;
  }

  private send(t: number): void {
    this.next = t + REST[0] + Math.random() * (REST[1] - REST[0]);
    let pick = Math.random();
    const c = COURSES.find((o) => (pick -= o.share) < 0) ?? COURSES[0];
    const along = (Math.random() - 0.5) * BOARD_HALF * 1.1;
    this.strike(c, along, 0.17 + Math.random() * 0.05);
  }

  private strike(c: (typeof COURSES)[number], along: number, amp: number): void {
    const veer = (Math.random() - 0.5) * 0.3;
    this.sim.send(c.x * BOARD_HALF + Math.abs(c.z) * along, c.z * BOARD_HALF + Math.abs(c.x) * along, c.dx - c.dz * veer, c.dz + c.dx * veer, amp, 2.4 + Math.random() * 1.4);
  }

  /** The faster the water leaves the wall, the more of it tears into drops. */
  private throwSpray(dt: number): void {
    const { wall } = this.sim;
    let force = 0;
    for (let i = 0; i < wall.count; i++) {
      const v = wall.speed[i];
      const tall = wall.top[i] - wall.level[i];
      if (v < 0.42 || tall < 0.03) continue;
      force += v * v;
      let n = (v - 0.36) ** 2 * (this.lite ? 70 : 170) * dt + Math.random() - 0.5;
      for (; n > 0.5; n--) {
        const mist = Math.random() < 0.13;
        const up = v * (mist ? 0.75 + Math.random() * 0.3 : 0.8 + Math.random() * 0.5);
        const away = (0.02 + Math.random() * 0.22) * v;
        const aside = (Math.random() - 0.5) * 0.5 * v;
        const size = mist ? 0.18 + Math.random() * 0.24 : 0.016 + 0.045 * Math.random() ** 3;
        this.add(
          wall.x[i] + wall.nx[i] * 0.05 + (Math.random() - 0.5) * 0.1,
          SEA_Y + wall.level[i] + tall * (0.6 + Math.random() * 0.4),
          wall.z[i] + wall.nz[i] * 0.05 + (Math.random() - 0.5) * 0.1,
          wall.nx[i] * away - wall.nz[i] * aside,
          up,
          wall.nz[i] * away + wall.nx[i] * aside,
          size,
          mist ? 0.26 : 0.55 + Math.random() * 0.4,
          mist,
        );
      }
    }
    if (force > 3 && this.last - this.heard > 4) {
      this.heard = this.last;
      sound.splash(Math.min(1, 0.45 + force / 30));
    }
  }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, alpha: number, mist: boolean): void {
    const i = this.free;
    this.free = (i + 1) % DROPS;
    if (this.life[i] <= 0) this.flying++;
    this.life[i] = mist ? 1.5 : 5;
    this.pos.setXYZ(i, x, y, z);
    this.vel.setXYZ(i, vx, vy, vz);
    this.look.setXYZ(i, size, alpha, mist ? 1 : 0);
  }

  private fly(dt: number): void {
    if (!this.flying) return;
    const p = this.pos.array as Float32Array;
    const v = this.vel.array as Float32Array;
    const l = this.look.array as Float32Array;
    for (let i = 0; i < DROPS; i++) {
      if (this.life[i] <= 0) continue;
      const k = i * 3;
      const mist = l[k + 2] > 0.5;
      // Air slows small drops most; mist is nearly carried by the wind.
      const drag = Math.min(1, (mist ? 1.9 : 0.012 / l[k]) * dt);
      v[k] += (WIND.x - v[k]) * drag;
      v[k + 1] += -v[k + 1] * drag - GRAVITY * (mist ? 0.45 : 1) * dt;
      v[k + 2] += (WIND.y - v[k + 2]) * drag;
      p[k] += v[k] * dt;
      p[k + 1] += v[k + 1] * dt;
      p[k + 2] += v[k + 2] * dt;
      this.life[i] -= dt;
      if (mist) {
        l[k] += 0.12 * dt;
        l[k + 1] *= 1 - 1.1 * dt;
      }
      const inside = Math.max(Math.abs(p[k]), Math.abs(p[k + 2])) < BOARD_HALF - 0.05;
      const floor = inside ? RAIL : SEA_Y;
      if (v[k + 1] < 0 && p[k + 1] < floor + (inside ? 0 : this.sim.height(p[k], p[k + 2]))) {
        if (!inside && !mist) this.sim.addFoam(p[k], p[k + 2], l[k] * 7);
        this.life[i] = 0;
      }
      if (this.life[i] <= 0) {
        l[k + 1] = 0;
        this.flying--;
      }
    }
    this.look.needsUpdate = true;
  }

  dispose(): void {
    setSurf(null);
    release(this.group, [this.map, this.sheet]);
  }
}
