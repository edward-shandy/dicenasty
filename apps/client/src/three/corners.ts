import * as THREE from 'three';
import { TILE_HEIGHT, TILE_RECTS } from './layout';
import { prop, type CORNERS } from './world';

const TILES: Record<(typeof CORNERS)[number], number> = { 'corner-start': 0, 'corner-island': 8, 'corner-festival': 16, 'corner-jet': 24 };

export const JET_TILE = TILES['corner-jet'];

/** One turn of the big wheel, in seconds. */
const WHEEL_TURN = 26;
/** Which way the parked jet points, from +x toward the far side. */
const STAND_HEADING = -2.45;

/** What stands on the four corners. They face the player's seat, and a few parts keep moving. */
export class Corners {
  readonly group = new THREE.Group();
  private wheel: THREE.Object3D | null = null;
  private cabins: { node: THREE.Object3D; angle: number; radius: number }[] = [];
  private radar: THREE.Object3D | null = null;
  private fire: THREE.Object3D | null = null;
  private balloons: THREE.Object3D | null = null;
  private jet: THREE.Object3D | null = null;
  private jetBack = 0;

  constructor() {
    for (const [name, tile] of Object.entries(TILES) as [(typeof CORNERS)[number], number][]) {
      const place = new THREE.Group();
      const rect = TILE_RECTS[tile];
      place.position.set(rect.x, TILE_HEIGHT, rect.z);
      place.rotation.y = Math.PI / 4;
      place.add(
        prop(name, (model) => {
          model.traverse((o) => {
            o.castShadow = o.receiveShadow = true;
          });
          this.take(model);
        }),
      );
      this.group.add(place);
    }
  }

  /** Finds the moving parts of a model once it is here. */
  private take(model: THREE.Group): void {
    const part = (name: string) => model.getObjectByName(name) ?? null;
    this.wheel ??= part('wheel');
    if (this.wheel && !this.cabins.length) {
      const hub = this.wheel.position;
      for (let i = 0; i < 8; i++) {
        const node = part(`cabin${i}`);
        if (!node) continue;
        const [dx, dy] = [node.position.x - hub.x, node.position.y - hub.y];
        this.cabins.push({ node, angle: Math.atan2(dy, dx), radius: Math.hypot(dx, dy) });
      }
    }
    this.radar ??= part('radar');
    this.fire ??= part('fire');
    this.balloons ??= part('balloons');
    this.jet ??= part('jet');
  }

  update(t: number): void {
    if (this.wheel) {
      const turn = (t / WHEEL_TURN) * Math.PI * 2;
      this.wheel.rotation.z = turn;
      for (const { node, angle, radius } of this.cabins) {
        node.position.x = this.wheel.position.x + Math.cos(angle + turn) * radius;
        node.position.y = this.wheel.position.y + Math.sin(angle + turn) * radius;
        // Cabins swing a little behind the wheel.
        node.rotation.z = Math.sin(t * 1.3 + angle * 2) * 0.07;
      }
    }
    if (this.radar) this.radar.rotation.y = t * 1.1;
    if (this.fire) {
      const flicker = Math.sin(t * 11) * 0.5 + Math.sin(t * 17.3 + 1) * 0.3 + Math.sin(t * 29.1) * 0.2;
      this.fire.scale.set(1 + flicker * 0.08, 1 + flicker * 0.2, 1 - flicker * 0.06);
      this.fire.rotation.y = t * 0.8;
    }
    if (this.balloons) this.balloons.rotation.set(Math.sin(t * 0.7) * 0.05, 0, Math.sin(t * 0.9 + 1) * 0.07);
    if (this.jet && this.jetBack) {
      const k = Math.min(1, (performance.now() - this.jetBack) / 420);
      this.jet.visible = true;
      this.jet.scale.setScalar(Math.max(0.01, 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2));
      if (k === 1) this.jetBack = 0;
    }
  }

  /** The jet leaves its stand to carry someone: a copy with its nose along +z and its middle at the origin. */
  takeOff(): THREE.Object3D | null {
    if (!this.jet) return null;
    const plane = this.jet.clone(true);
    plane.position.set(0, 0, 0);
    this.jet.visible = false;
    this.jetBack = 0;
    // On its stand the nose points along the heading, measured from +x; turn that onto +z.
    const nose = new THREE.Group().add(plane);
    nose.rotation.y = -STAND_HEADING - Math.PI / 2;
    return new THREE.Group().add(nose);
  }

  /** …and is back, ready for the next traveller. */
  land(): void {
    if (this.jet) this.jetBack = performance.now();
  }
}
