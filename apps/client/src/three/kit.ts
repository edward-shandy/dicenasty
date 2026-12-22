import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finishDownload } from './downloads';
import { loadGLB } from './loader';

/** Kenney CC0 buildings, as `<kit>/<model>` paths under `public/models`. */
export const BUILDINGS = [
  'suburban/building-type-f',
  'suburban/building-type-r',
  'commercial/building-l',
  'commercial/building-skyscraper-a',
] as const;

/** Built in Blender by tools/blender/wonders.py. */
export const WONDERS = [
  'wonders/pyramids',
  'wonders/machu-picchu',
  'wonders/great-wall',
  'wonders/moai',
] as const;

export type KitModel = (typeof BUILDINGS | typeof WONDERS)[number];

const loaded = new Map<string, THREE.Object3D>();

const jobs = new Map<KitModel, Promise<void>>();

/** Loads each model once; until it's here, or when it fails, the board uses the hand-built one. */
export async function preloadKit(names: readonly KitModel[]): Promise<void> {
  await Promise.all(
    names.map((name) => {
      let job = jobs.get(name);
      if (!job) jobs.set(name, (job = load(name)));
      return job;
    }),
  );
}

async function load(name: KitModel): Promise<void> {
  try {
    const gltf = await loadGLB(`${name}.glb`);
    loaded.set(name, joinByMaterial(gltf.scene));
  } catch (err) {
    console.warn(`Model ${name} failed to load`, err);
    // The next match may have better luck.
    jobs.delete(name);
  }
  finishDownload(`${name}.glb`);
}

/** How many of the models are here; the board redraws its buildings when this has grown. */
export const kitCount = (): number => loaded.size;

/** One mesh per material: a Wonder is made of dozens of small parts, and each would cost a phone two draw calls a frame. */
function joinByMaterial(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.Material;
    const source = o.geometry as THREE.BufferGeometry;
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(source.index);
    for (const [name, width] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      const from = source.getAttribute(name);
      const to = new THREE.BufferAttribute(new Float32Array(from ? from.count * width : source.getAttribute('position').count * width), width);
      // The packed files store some values as small integers; read them back as plain numbers.
      if (from) for (let i = 0; i < from.count; i++) for (let c = 0; c < width; c++) to.setComponent(i, c, from.getComponent(i, c));
      geometry.setAttribute(name, to);
    }
    parts.set(material, [...(parts.get(material) ?? []), geometry.applyMatrix4(o.matrixWorld)]);
  });
  const group = new THREE.Group();
  for (const [material, geometries] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * A copy of a kit model scaled so its footprint (widest side) is `size`, standing on y = 0 and centred.
 * Returns null when the model isn't loaded.
 */
export function kit(name: KitModel, size: number): THREE.Group | null {
  const source = loaded.get(name);
  if (!source) return null;
  const model = source.clone(true);
  const box = new THREE.Box3().setFromObject(model);
  const dims = box.getSize(new THREE.Vector3());
  const scale = size / Math.max(dims.x, dims.z, 1e-6);
  const centre = box.getCenter(new THREE.Vector3());
  model.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
  model.scale.setScalar(scale);
  const wrap = new THREE.Group();
  wrap.add(model);
  return wrap;
}

/**
 * Kenney city colormaps keep roof colours as 64px-wide swatches in the row at y 128–255;
 * models paint their roofs from the first (green) swatch, so copying another swatch over it recolours every roof.
 */
export type RoofSwatch = 'green' | 'yellow' | 'orange' | 'red' | 'blue' | 'sky' | 'purple' | 'pink';
const SWATCH_X: Record<RoofSwatch, number> = { green: 0, yellow: 64, orange: 128, red: 192, blue: 256, sky: 320, purple: 384, pink: 448 };
const roofMaterials = new Map<string, THREE.Material>();

/** Repaints a kit model's roofs with one of the colormap's swatches (materials are cached per swatch). */
export function paintRoofs(root: THREE.Object3D, swatch: RoofSwatch): void {
  if (swatch === 'green') return;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial) || !o.material.map) return;
    const key = `${o.material.uuid}|${swatch}`;
    let material = roofMaterials.get(key);
    if (!material) {
      const source = o.material.map;
      const image = source.image as CanvasImageSource & { width: number; height: number };
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const k = image.width / 512;
      ctx.drawImage(image, SWATCH_X[swatch] * k, 128 * k, 64 * k, 128 * k, 0, 128 * k, 64 * k, 128 * k);
      // clone() shares the image Source, so the copy needs its own or every roof would change together.
      const map = source.clone();
      map.source = new THREE.TextureSource(canvas);
      map.needsUpdate = true;
      material = o.material.clone();
      (material as THREE.MeshStandardMaterial).map = map;
      roofMaterials.set(key, material);
    }
    o.material = material;
  });
}
