import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLOW, StarShow } from './dice';

/** How long a double holds the stage. */
export const GM_DOUBLE_MS = 2_600;
const SIGIL_MS = 1_900;
const BOLTS = 6;
const BOLT_MS = 420;
/** Corners of one lightning bolt, from the sky to the table. */
const JOINTS = 12;
/** When the fireworks around the crown go off, after the double. */
const FIREWORKS = [260, 560, 860, 1_200, 1_560];

const color = (c: string) => new THREE.Color(c);

/**
 * The game master's show, a step above the Dynasty Star's: five ribbons in every colour behind the dice, a golden seal
 * that opens under them, lightning where they land, and for a double a pillar of light, a crown and fireworks.
 */
export class GmShow extends StarShow {
  private readonly seals: THREE.Mesh[] = [];
  private readonly bolts: THREE.Mesh[] = [];
  private readonly pillar: THREE.Mesh;
  private readonly crown = new THREE.Group();
  private fired = FIREWORKS.length;
  private struck = -1;

  constructor(centre: THREE.Vector3) {
    super(centre, {
      sparks: 900,
      colours: ['#ffd15a', '#fff3c4', '#ff5d8a', '#4fd0ff', '#8affb0', '#c08bff', '#ffffff'].map(color),
      ribbons: [
        { colour: color('#ffc23f'), width: 0.1, off: 0 },
        { colour: color('#ff4f7d'), width: 0.045, off: 0.2 },
        { colour: color('#38b8ff'), width: 0.045, off: -0.2 },
        { colour: color('#6dff9e'), width: 0.03, off: 0.32 },
        { colour: color('#b26bff'), width: 0.03, off: -0.32 },
      ],
      rings: ['#fff6d0', '#ffc23f', '#ff5d8a', '#4fd0ff', '#b26bff'],
    });

    // Two layers turn against each other.
    for (const inner of [false, true]) {
      const seal = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...GLOW, blending: THREE.NormalBlending, map: sealTexture(inner), color: inner ? '#ffd76a' : '#ff9f1a' }));
      seal.rotation.x = -Math.PI / 2;
      seal.position.copy(centre).setY(inner ? 0.045 : 0.035);
      seal.visible = false;
      this.seals.push(seal);
      this.group.add(seal);
    }

    for (let i = 0; i < BOLTS; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(JOINTS * 6), 3));
      geo.setIndex(Array.from({ length: JOINTS - 1 }, (_, k) => [k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2]).flat());
      const bolt = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...GLOW, color: i % 2 ? '#ffe28a' : '#cfeaff', side: THREE.DoubleSide }));
      bolt.frustumCulled = false;
      bolt.visible = false;
      this.bolts.push(bolt);
      this.group.add(bolt);
    }

    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 9, 40, 1, true), new THREE.MeshBasicMaterial({ ...GLOW, map: pillarTexture(), side: THREE.DoubleSide }));
    this.pillar.position.copy(centre).setY(4.5);
    this.pillar.visible = false;
    this.group.add(this.pillar);

    this.crown.add(...crownParts());
    this.crown.visible = false;
    this.group.add(this.crown);
  }

  override land(): void {
    super.land();
    this.struck = -1;
  }

  override supernova(): void {
    super.supernova();
    this.fired = 0;
  }

  override update(now: number, dice: readonly THREE.Object3D[], camera: THREE.Camera, scale: number): void {
    if (!this.group.visible) return;
    const since = now - this.landedAt;
    const burst = now - this.burstAt;
    const royal = burst < GM_DOUBLE_MS;

    const open = royal ? Math.min(1, (GM_DOUBLE_MS - burst) / 500) : Math.min(1, since / 260, (SIGIL_MS - since) / 600);
    this.seals.forEach((seal, i) => {
      seal.visible = open > 0 && !this.flying;
      const grow = 1 - (1 - Math.min(1, since / 420)) ** 3;
      seal.scale.setScalar((i ? 2.5 : 3.9) * (0.35 + 0.65 * grow) * (royal ? 1.12 : 1));
      seal.rotation.z = (i ? -1 : 1) * now * 0.0007;
      (seal.material as THREE.MeshBasicMaterial).opacity = Math.max(0, open);
    });

    this.strike(since, camera);

    this.pillar.visible = royal;
    if (royal) {
      const rise = Math.min(1, burst / 220);
      const fade = Math.min(1, (GM_DOUBLE_MS - burst) / 700);
      this.pillar.scale.set(0.35 + rise * 0.95, 1, 0.35 + rise * 0.95);
      this.pillar.rotation.y = now * 0.0012;
      (this.pillar.material as THREE.MeshBasicMaterial).opacity = 0.34 * rise * fade * (0.9 + 0.1 * Math.sin(now * 0.03));
    }

    this.crown.visible = royal && burst > 180;
    if (this.crown.visible) {
      const k = Math.min(1, (burst - 180) / 620);
      // Overshoots a little, then hovers.
      const pop = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      const away = Math.min(1, (GM_DOUBLE_MS - burst) / 320);
      this.crown.scale.setScalar(Math.max(0.001, pop * away));
      this.crown.position.copy(this.centre).setY(2.15 + (1 - k) * 1.6 + Math.sin(now * 0.004) * 0.05);
      this.crown.rotation.y = now * 0.0022 + (1 - k) * 5;
    }

    while (this.fired < FIREWORKS.length && burst >= FIREWORKS[this.fired]) this.firework(this.fired++);
    super.update(now, dice, camera, scale);
  }

  protected override lingers(now: number): boolean {
    return now - this.landedAt < SIGIL_MS || now - this.burstAt < GM_DOUBLE_MS;
  }

  /** Bolts come down one after another around the dice, each with a splash of sparks. */
  private strike(since: number, camera: THREE.Camera): void {
    this.bolts.forEach((bolt, i) => {
      const t = since - i * 75;
      bolt.visible = t >= 0 && t < BOLT_MS && !this.flying;
      if (!bolt.visible) return;
      if (this.struck < i) {
        this.struck = i;
        const angle = (i / BOLTS) * Math.PI * 2 + Math.random() * 0.6;
        const foot = this.centre.clone().add(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(1.15 + Math.random() * 0.5));
        this.shape(bolt, foot.setY(0.04), camera);
        for (let n = 0; n < 16; n++) this.spark(foot, new THREE.Vector3().randomDirection().setY(0.5 + Math.random()).multiplyScalar(1 + Math.random() * 1.6), 650, 0.15);
      }
      const k = t / BOLT_MS;
      (bolt.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (k > 0.3 && k < 0.42 ? 0.25 : 1);
    });
  }

  private shape(bolt: THREE.Mesh, foot: THREE.Vector3, camera: THREE.Camera): void {
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const spots = bolt.geometry.attributes.position as THREE.BufferAttribute;
    const lean = (Math.random() - 0.5) * 1.6;
    for (let j = 0; j < JOINTS; j++) {
      const up = j / (JOINTS - 1);
      const jag = j ? (Math.random() - 0.5) * 0.5 : 0;
      const p = foot.clone().addScaledVector(side, lean * up + jag).setY(foot.y + up * 6);
      const w = 0.018 + up * 0.045;
      spots.setXYZ(j * 2, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
      spots.setXYZ(j * 2 + 1, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
    }
    spots.needsUpdate = true;
  }

  private firework(i: number): void {
    const angle = i * 2.4 + 0.6;
    const at = this.centre.clone().add(new THREE.Vector3(Math.cos(angle) * 1.5, 1.9 + (i % 3) * 0.45, Math.sin(angle) * 1.5));
    for (let n = 0; n < 95; n++) this.spark(at, new THREE.Vector3().randomDirection().multiplyScalar(1.5 + Math.random() * 0.7), 1_150, 0.2);
  }
}

/** A golden crown with a cut stone on every point. */
function crownParts(): THREE.Mesh[] {
  const gold: THREE.BufferGeometry[] = [];
  const stones: THREE.BufferGeometry[] = [];
  const points = 7;
  for (const [r, y, w] of [[0.5, 0, 0.055], [0.51, 0.17, 0.035]]) gold.push(new THREE.TorusGeometry(r, w, 8, 44).rotateX(Math.PI / 2).translate(0, y, 0));
  gold.push(new THREE.CylinderGeometry(0.51, 0.5, 0.17, 44, 1, true).translate(0, 0.085, 0));
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const tall = i % 2 ? 0.36 : 0.48;
    gold.push(new THREE.ConeGeometry(0.19, tall, 4, 1).scale(1, 1, 0.22).rotateX(0.16).translate(0, 0.17 + tall / 2, 0.53).rotateY(a));
    stones.push(new THREE.OctahedronGeometry(0.075).translate(0, 0.21 + tall, 0.56).rotateY(a));
    stones.push(new THREE.OctahedronGeometry(0.05).translate(0, 0.085, 0.53).rotateY(a + Math.PI / points));
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#ffb92e', metalness: 0.85, roughness: 0.2, emissive: '#b06a00', emissiveIntensity: 0.7, side: THREE.DoubleSide });
  const stone = new THREE.MeshStandardMaterial({ color: '#ff3f74', roughness: 0.05, emissive: '#ff2f6a', emissiveIntensity: 1.3, flatShading: true });
  return [new THREE.Mesh(mergeGeometries(gold.map((g) => (g.index ? g.toNonIndexed() : g))), metal), new THREE.Mesh(mergeGeometries(stones), stone)];
}

function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Half of the royal seal: the outer band with its marks, or the star and crowns inside it. */
const sealTexture = (inner: boolean): THREE.CanvasTexture =>
  paint(512, 512, (ctx) => {
    ctx.translate(256, 256);
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 10;
    const circle = (r: number, width: number) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    if (!inner) {
      circle(240, 5);
      circle(204, 2.5);
      for (let i = 0; i < 48; i++) {
        ctx.save();
        ctx.rotate((i / 48) * Math.PI * 2);
        if (i % 4) ctx.fillRect(-1.5, -230, 3, i % 2 ? 12 : 18);
        else {
          // A pip count, 1 to 6 and round again: these are dice after all.
          const n = ((i / 4) % 6) + 1;
          for (let k = 0; k < n; k++) {
            ctx.beginPath();
            ctx.arc(((k % 3) - (Math.min(n, 3) - 1) / 2) * 9, -226 + Math.floor(k / 3) * 9, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      return;
    }
    circle(236, 4);
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    for (const turn of [0, 1, 2]) {
      ctx.save();
      ctx.rotate((turn * Math.PI) / 6);
      ctx.strokeRect(-166, -166, 332, 332);
      ctx.restore();
    }
    circle(120, 2.5);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.beginPath();
      [[-20, -134], [-25, -160], [-10, -148], [0, -168], [10, -148], [25, -160], [20, -134]].forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  });

/** Streaks of light, bright at the table and gone at the top. */
const pillarTexture = (): THREE.CanvasTexture =>
  paint(256, 256, (ctx) => {
    const tints = ['255 226 140', '255 255 255', '255 150 190', '140 215 255', '255 200 90'];
    for (let i = 0; i < 44; i++) {
      const tall = 120 + ((i * 53) % 136);
      const light = ctx.createLinearGradient(0, 256, 0, 256 - tall);
      light.addColorStop(0, `rgb(${tints[i % tints.length]} / 0.55)`);
      light.addColorStop(1, `rgb(${tints[i % tints.length]} / 0)`);
      ctx.fillStyle = light;
      ctx.fillRect((i * 97) % 256, 256 - tall, 2 + ((i * 7) % 9), tall);
    }
  });
