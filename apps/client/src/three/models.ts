import * as THREE from 'three';
import type { Level, TokenId } from '@dicenasty/engine';
import { TOKEN_COLOR, TOKEN_EMOJI } from '../format';
import { kit, paintRoofs, type KitModel, type RoofSwatch } from './kit';
import { emojiTexture } from './textures';
import { available, paint, prop, type WONDERS } from './world';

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

/** Every cached material, for `release`. */
export const cachedMaterials = (): Iterable<THREE.Material> => mats.values();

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

/** A Wonder grows with its owner's collection: size per stage, 1 to 4 Wonders held. */
const STAGE_SCALE = [0, 0.9, 0.97, 1.05, 1.14];

/** The monument on an owned Wonder tile, built up to `stage` and marked in the owner's colour. */
export function wonder(id: (typeof WONDERS)[number], stage: number, ownerColor: string): THREE.Group {
  // Without its model, a flag still shows who owns the tile.
  if (!available(id)) return building(0, ownerColor);
  const g = new THREE.Group();
  const model = prop(id, (m) => {
    m.traverse((o) => {
      const [, from] = /^t([234])$/.exec(o.name) ?? (o.name === 'owner3' ? ['', '3'] : []);
      if (from) o.visible = stage >= Number(from);
      o.castShadow = o.receiveShadow = true;
    });
    paint(m, 'owner', ownerColor);
    paint(m, 'owner3', ownerColor);
  });
  const size = new THREE.Group().add(model);
  size.scale.setScalar(STAGE_SCALE[stage]);
  // Face the viewer's corner of the board.
  size.rotation.y = Math.PI / 4;
  g.add(size);
  return g;
}

/** Player piece: gold coin base, a ring in the player's colour and an emoji character billboard. In 2v2 it stands in a hoop of the team's colour. */
/** Puts a hero's picture on a piece in place of the explorer's face: a cardboard cut-out with a white edge. */
export function standee(piece: THREE.Object3D, url: string): void {
  const face = piece.getObjectByName('face');
  if (!(face instanceof THREE.Sprite)) return;
  const image = new Image();
  image.onload = () => {
    const [w, h, edge] = [320, 480, 7];
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const ctx = c.getContext('2d')!;
    const draw = (x: number, y: number) => ctx.drawImage(image, edge + x, edge + y, w - edge * 2, h - edge);
    for (let i = 0; i < 20; i++) draw(Math.cos((i / 20) * Math.PI * 2) * edge, Math.sin((i / 20) * Math.PI * 2) * edge);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    draw(0, 0);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    face.material = new THREE.SpriteMaterial({ map, depthWrite: false });
    face.scale.set(0.72, 1.08, 1);
    face.position.y = 0.6;
  };
  image.src = url;
}

export function token(id: TokenId, team?: string): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.07, 24), mat(GOLD, { metal: 0.55, rough: 0.35 }), 0, 0.035, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 24), mat(TOKEN_COLOR[id]), 0, 0.04, 0));
  if (team) {
    const hoop = mesh(new THREE.TorusGeometry(0.255, 0.032, 10, 36), mat(team, { rough: 0.3 }), 0, 0.034, 0);
    hoop.rotation.x = Math.PI / 2;
    g.add(hoop);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(TOKEN_EMOJI[id]), depthWrite: false }));
  sprite.scale.set(0.5, 0.5, 0.5);
  sprite.position.y = 0.32;
  sprite.name = 'face';
  g.add(sprite);
  return g;
}
