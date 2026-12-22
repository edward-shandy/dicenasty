import * as THREE from 'three';

type Disposable = { dispose(): void };

/**
 * Lets go of everything a finished board drew. Models, materials and textures are shared by all matches, and each
 * one remembers every renderer that used it until it is disposed: without this, no old board ever leaves memory.
 * Shared things stay usable; the next board uploads them again.
 */
export function release(root: THREE.Object3D, extra: Iterable<Disposable> = []): void {
  const seen = new Set<Disposable>(extra);
  const keep = (value: unknown): void => {
    if (value instanceof THREE.Texture) seen.add(value);
  };
  root.traverse((o) => {
    const { geometry, material } = o as Partial<THREE.Mesh>;
    if (geometry) seen.add(geometry);
    for (const m of material ? [material].flat() : []) seen.add(m);
  });
  for (const thing of [...seen]) {
    if (!(thing instanceof THREE.Material)) continue;
    Object.values(thing).forEach(keep);
    if (thing instanceof THREE.ShaderMaterial) for (const u of Object.values(thing.uniforms)) keep(u.value);
  }
  for (const thing of seen) thing.dispose();
}
