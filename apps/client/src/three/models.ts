import * as THREE from 'three';
import type { Level, TokenId } from '@dicenasty/engine';
import { TOKEN_COLOR, TOKEN_EMOJI } from '../format';
import { kit, paintRoofs, type KitModel, type RoofSwatch } from './kit';
import { emojiTexture } from './textures';

const mats = new Map<string, THREE.MeshStandardMaterial>();

/** Shared flat-shaded material per colour, so hundreds of props stay cheap. */
export function mat(color: string, opts: { metal?: number; rough?: number; emissive?: string } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.metal ?? 0}|${opts.rough ?? 0.8}|${opts.emissive ?? ''}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, metalness: opts.metal ?? 0, roughness: opts.rough ?? 0.8, flatShading: true });
    if (opts.emissive) m.emissive = new THREE.Color(opts.emissive);
    mats.set(key, m);
  }
  return m;
}

export const GOLD = '#e0a93b';
const WALL = '#fff3dc';
const WINDOW = '#5fb7d4';

function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function roof(w: number, h: number, color: string): THREE.Mesh {
  const r = mesh(new THREE.ConeGeometry(w * 0.78, h, 4), mat(color));
  r.rotation.y = Math.PI / 4;
  return r;
}

function house(color: string, w = 0.26, h = 0.2): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, w), mat(WALL), 0, h / 2, 0));
  const r = roof(w, h * 0.8, color);
  r.position.y = h + h * 0.4;
  g.add(r);
  g.add(mesh(new THREE.BoxGeometry(w * 0.3, h * 0.45, 0.01), mat(color), 0, h * 0.22, w / 2 + 0.005));
  return g;
}

/** Owner colours map to the nearest roof swatch of the city kits. */
const OWNER_SWATCH: Record<string, RoofSwatch> = {};
for (const [token, color] of Object.entries(TOKEN_COLOR)) {
  OWNER_SWATCH[color] = ({ corgi: 'orange', cat: 'purple', penguin: 'blue', turtle: 'green' } as Record<string, RoofSwatch>)[token];
}

/** Kit model per building level; null levels stay hand-built. */
const LEVEL_MODEL: Partial<Record<Level, [KitModel, number]>> = {
  1: ['suburban/building-type-r', 0.55],
  2: ['suburban/building-type-f', 0.7],
  3: ['commercial/building-l', 0.55],
  4: ['commercial/building-skyscraper-a', 0.52],
};

/** A small pennant in the owner's colour. */
function pennant(ownerColor: string, height: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, height, 6), mat('#8a6a3a'), 0, height / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.1, 0.01), mat(ownerColor), 0.08, height - 0.06, 0));
  return g;
}

/** The building stack on an owned country, one look per level. */
export function building(level: Level, ownerColor: string): THREE.Group {
  const spec = LEVEL_MODEL[level];
  const model = spec && kit(spec[0], spec[1]);
  if (!model) return handBuilt(level, ownerColor);
  if (level <= 2) {
    // Suburban roofs take the owner's colour straight from the colormap.
    paintRoofs(model, OWNER_SWATCH[ownerColor] ?? 'green');
    return model;
  }
  // Commercial blocks have flat roofs, so ownership shows as a plinth and a rooftop pennant.
  const g = new THREE.Group();
  const top = new THREE.Box3().setFromObject(model).max.y;
  const plinthColor = level === 4 ? mat(GOLD, { metal: 0.6, rough: 0.35 }) : mat(ownerColor);
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.05, 20), plinthColor, 0, 0.025, 0));
  if (level === 4) g.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 20), mat(ownerColor), 0, 0.012, 0));
  model.position.y = 0.05;
  const flag = pennant(ownerColor, 0.26);
  flag.position.y = top + 0.05;
  g.add(model, flag);
  return g;
}

function handBuilt(level: Level, ownerColor: string): THREE.Group {
  const g = new THREE.Group();
  switch (level) {
    case 0: {
      g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), mat('#8a6a3a'), 0, 0.21, 0));
      const flag = mesh(new THREE.BoxGeometry(0.2, 0.12, 0.01), mat(ownerColor), 0.1, 0.35, 0);
      g.add(flag);
      break;
    }
    case 1:
      g.add(house(ownerColor));
      break;
    case 2: {
      const a = house(ownerColor, 0.24, 0.19);
      a.position.x = -0.15;
      const b = house(ownerColor, 0.26, 0.3);
      b.position.x = 0.13;
      g.add(a, b);
      break;
    }
    case 3: {
      g.add(mesh(new THREE.BoxGeometry(0.34, 0.62, 0.3), mat(WALL), 0, 0.31, 0));
      for (let f = 0; f < 4; f++) g.add(mesh(new THREE.BoxGeometry(0.36, 0.045, 0.32), mat(WINDOW, { rough: 0.3 }), 0, 0.12 + f * 0.13, 0));
      g.add(mesh(new THREE.BoxGeometry(0.38, 0.05, 0.34), mat(ownerColor), 0, 0.645, 0));
      break;
    }
    case 4: {
      const gold = mat(GOLD, { metal: 0.6, rough: 0.35 });
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 8), gold, 0, 0.06, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8), mat(WALL), 0, 0.37, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 8), mat(ownerColor), 0, 0.64, 0));
      g.add(mesh(new THREE.ConeGeometry(0.13, 0.36, 8), gold, 0, 0.85, 0));
      g.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), gold, 0, 1.06, 0));
      break;
    }
  }
  return g;
}

/** Fixed model shown on each Wonder tile: the Blender-made GLB, or the hand-built stand-in. */
export function wonder(id: string): THREE.Group {
  return kit(`wonders/${id}` as KitModel, 0.82) ?? handBuiltWonder(id);
}

function handBuiltWonder(id: string): THREE.Group {
  const g = new THREE.Group();
  const sand = mat('#e8c27a');
  const stone = mat('#a7a39a');
  switch (id) {
    case 'pyramids': {
      const p = mesh(new THREE.ConeGeometry(0.34, 0.42, 4), sand, 0, 0.21, 0);
      p.rotation.y = Math.PI / 4;
      const q = mesh(new THREE.ConeGeometry(0.18, 0.22, 4), sand, 0.32, 0.11, 0.08);
      q.rotation.y = Math.PI / 4;
      g.add(p, q);
      break;
    }
    case 'machu-picchu': {
      const green = mat('#6fa85a');
      g.add(mesh(new THREE.ConeGeometry(0.22, 0.55, 6), green, 0.18, 0.27, -0.05));
      [0.3, 0.22, 0.14].forEach((w, i) => g.add(mesh(new THREE.BoxGeometry(w * 1.6, 0.07, w), stone, -0.1, 0.035 + i * 0.07, 0.05)));
      break;
    }
    case 'great-wall': {
      for (let i = 0; i < 3; i++) {
        g.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.12), stone, -0.22 + i * 0.22, 0.07 + i * 0.04, 0));
        g.add(mesh(new THREE.BoxGeometry(0.12, 0.26, 0.16), mat('#8f8a80'), -0.11 + i * 0.22, 0.13 + i * 0.04, 0));
      }
      break;
    }
    case 'moai': {
      const rock = mat('#7d786f');
      g.add(mesh(new THREE.BoxGeometry(0.2, 0.46, 0.18), rock, 0, 0.23, 0));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), rock, 0, 0.3, 0.11));
      g.add(mesh(new THREE.BoxGeometry(0.22, 0.05, 0.2), rock, 0, 0.42, -0.02));
      break;
    }
  }
  return g;
}

/** Player piece: gold coin base, a ring in the player's colour and an emoji character billboard. */
export function token(id: TokenId): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.07, 24), mat(GOLD, { metal: 0.55, rough: 0.35 }), 0, 0.035, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 24), mat(TOKEN_COLOR[id]), 0, 0.04, 0));
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(TOKEN_EMOJI[id]), depthWrite: false }));
  sprite.scale.set(0.5, 0.5, 0.5);
  sprite.position.y = 0.32;
  sprite.name = 'face';
  g.add(sprite);
  return g;
}

const BOATS: KitModel[] = ['pirate/ship-small', 'pirate/ship-medium', 'pirate/boat-row-small'];
const BOAT_SIZE = [1.1, 1.4, 0.5];

/** A boat sailing around the board, bow along +x. */
export function boat(color: string, variant = 0): THREE.Group {
  const i = variant % BOATS.length;
  const model = kit(BOATS[i], BOAT_SIZE[i]);
  if (model) {
    const g = new THREE.Group();
    // Kit ships face +z; turn them to sail along +x like the hand-built boat.
    model.rotation.y = Math.PI / 2;
    model.position.y = -0.08;
    g.add(model);
    return g;
  }
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.14, 0.26), mat('#ffffff'), 0, 0.05, 0));
  g.add(mesh(new THREE.BoxGeometry(0.72, 0.04, 0.27), mat(color), 0, 0.0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5), mat('#8a6a3a'), 0, 0.45, 0));
  const sail = mesh(new THREE.ConeGeometry(0.24, 0.6, 3), mat('#fffdf5'), 0.06, 0.45, 0);
  sail.scale.z = 0.12;
  g.add(sail);
  return g;
}
