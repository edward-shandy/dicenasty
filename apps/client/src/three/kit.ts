import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Kenney CC0 models used by the board, as `<kit>/<model>` paths under `public/models`. */
export const KIT_MODELS = [
  'pirate/palm-bend',
  'pirate/palm-straight',
  'pirate/palm-detailed-bend',
  'pirate/palm-detailed-straight',
  'pirate/patch-sand',
  'pirate/patch-sand-foliage',
  'pirate/patch-grass-foliage',
  'pirate/rocks-sand-a',
  'pirate/rocks-sand-b',
  'pirate/rocks-a',
  'pirate/ship-small',
  'pirate/ship-medium',
  'pirate/boat-row-small',
  'pirate/structure-platform-dock-small',
  'pirate/barrel',
  'pirate/chest',
  'suburban/building-type-a',
  'suburban/building-type-b',
  'suburban/building-type-c',
  'suburban/building-type-d',
  'suburban/building-type-f',
  'suburban/building-type-h',
  'suburban/building-type-j',
  'suburban/building-type-m',
  'suburban/building-type-o',
  'suburban/building-type-r',
  'suburban/building-type-s',
  'suburban/building-type-t',
  'suburban/building-type-u',
  'suburban/tree-large',
  'suburban/tree-small',
  'commercial/building-l',
  'commercial/building-skyscraper-a',
  'commercial/detail-parasol-a',
  'wonders/pyramids',
  'wonders/machu-picchu',
  'wonders/great-wall',
  'wonders/moai',
] as const;

export type KitModel = (typeof KIT_MODELS)[number];

const loaded = new Map<string, THREE.Object3D>();

let loading: Promise<void> | null = null;

/** Loads every kit model once; a model that fails to load falls back to the hand-built one. */
export function preloadKit(): Promise<void> {
  loading ??= loadAll();
  return loading;
}

async function loadAll(): Promise<void> {
  const loader = new GLTFLoader();
  const base = `${import.meta.env.BASE_URL}models/`;
  await Promise.all(
    KIT_MODELS.map(async (name) => {
      try {
        const gltf = await loader.loadAsync(`${base}${name}.glb`);
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        loaded.set(name, gltf.scene);
      } catch (err) {
        console.warn(`Model ${name} failed to load`, err);
      }
    }),
  );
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
