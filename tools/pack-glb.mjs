// Packs GLB models for the web: about a quarter of the size, with no visible difference. Cloudflare doesn't compress
// .glb files on the way out, so what is in the file is what a phone downloads.
// Usage: node tools/pack-glb.mjs <in_dir> <out_dir> [name ...]   (files that are already packed are copied as they are)
//
// Positions, normals and indices use EXT_meshopt_compression. Positions stay plain floats once decoded, because the
// surface shaders read them. The islands' vertex colours are stored as 8-bit sRGB, which keeps the dark tones; `world.ts` turns them back
// into linear light after loading.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder as M } from 'meshoptimizer';

const [from, to, ...only] = process.argv.slice(2);
/** 12 bits over an island about 3 units wide is a step of 0.0007, still far below a pixel. */
const POSITION_BITS = 12;
const EXT = 'EXT_meshopt_compression';
const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const align = (n) => (n + 3) & ~3;
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

function read(file) {
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + n).toString());
  const bin = b.subarray(28 + n);
  /** Accessor values without padding, as a typed array of `count × width`. */
  const get = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = ARRAY[a.componentType];
    const w = WIDTH[a.type];
    const stride = v.byteStride ?? w * T.BYTES_PER_ELEMENT;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out = new T(a.count * w);
    const view = new DataView(bin.buffer, bin.byteOffset + start);
    const method = { Int8Array: 'getInt8', Uint8Array: 'getUint8', Int16Array: 'getInt16', Uint16Array: 'getUint16', Uint32Array: 'getUint32', Float32Array: 'getFloat32' }[T.name];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) out[k * w + c] = view[method](k * stride + c * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  return { json, get };
}

const toSrgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

function pack(file, out) {
  const { json, get } = read(file);
  if (json.extensionsUsed?.includes(EXT)) {
    writeFileSync(out, readFileSync(file));
    return;
  }
  if (json.images?.some((i) => i.bufferView !== undefined) || json.animations || json.skins) throw new Error(`${file}: only static models with external textures`);
  const accessors = [];
  const views = [];
  const chunks = [];
  let size = 0;
  let raw = 0;

  /** Adds one compressed stream: `data` decodes to `count` items of `stride` bytes. */
  const add = (data, count, stride, mode, filter, accessor) => {
    views.push({
      buffer: 1,
      byteOffset: raw,
      byteLength: count * stride,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      target: mode === 'ATTRIBUTES' ? 34962 : 34963,
      extensions: { [EXT]: { buffer: 0, byteOffset: size, byteLength: data.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } },
    });
    chunks.push(data);
    size = align(size + data.length);
    raw = align(raw + count * stride);
    accessors.push({ bufferView: views.length - 1, count, ...accessor });
    return accessors.length - 1;
  };

  for (const mesh of json.meshes)
    for (const p of mesh.primitives) {
      const count = json.accessors[p.attributes.POSITION].count;
      const index = Uint32Array.from(get(p.indices));
      // Ordering triangles and vertices by locality is what makes the streams small.
      const [remap, unique] = M.reorderMesh(index, true, true);
      const order = (a, w) => {
        const o = new a.constructor(unique * w);
        for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < w; c++) o[remap[i] * w + c] = a[i * w + c];
        return o;
      };
      const attributes = {};

      const pos = order(get(p.attributes.POSITION), 3);
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i++) {
        min[i % 3] = Math.min(min[i % 3], pos[i]);
        max[i % 3] = Math.max(max[i % 3], pos[i]);
      }
      attributes.POSITION = add(M.encodeVertexBuffer(M.encodeFilterExp(pos, unique, 12, POSITION_BITS, 'SharedComponent'), unique, 12), unique, 12, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC3', min, max });

      const normal = order(get(p.attributes.NORMAL), 3);
      const n4 = new Float32Array(unique * 4);
      for (let i = 0; i < unique; i++) {
        const l = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
        for (let c = 0; c < 3; c++) n4[i * 4 + c] = normal[i * 3 + c] / l;
      }
      attributes.NORMAL = add(M.encodeVertexBuffer(M.encodeFilterOct(n4, unique, 4, 8), unique, 4), unique, 4, 'ATTRIBUTES', 'OCTAHEDRAL', { componentType: 5120, normalized: true, type: 'VEC3' });

      if (p.attributes.COLOR_0 !== undefined) {
        const color = order(get(p.attributes.COLOR_0), 4);
        if (!(color instanceof Uint16Array)) throw new Error(`${file}: expected 16-bit RGBA vertex colours`);
        const srgb = Uint8Array.from(color, (x, i) => Math.round((i % 4 === 3 ? x / 65535 : toSrgb(x / 65535)) * 255));
        attributes.COLOR_0 = add(M.encodeVertexBuffer(srgb, unique, 4), unique, 4, 'ATTRIBUTES', undefined, { componentType: 5121, normalized: true, type: 'VEC4' });
      }

      if (p.attributes.TEXCOORD_0 !== undefined) {
        const uv = order(get(p.attributes.TEXCOORD_0), 2);
        // Floats that stay inside the texture fit 16 bits; anything that tiles is kept as it is.
        const floats = uv instanceof Float32Array;
        const fits = !floats || uv.every((x) => x >= 0 && x <= 1);
        const data = floats && fits ? Uint16Array.from(uv, (x) => Math.round(x * 65535)) : uv;
        const stride = fits ? 4 : 8;
        attributes.TEXCOORD_0 = add(M.encodeVertexBuffer(bytes(data), unique, stride), unique, stride, 'ATTRIBUTES', undefined, fits ? { componentType: 5123, normalized: true, type: 'VEC2' } : { componentType: 5126, type: 'VEC2' });
      }

      const wide = unique > 65535;
      const idx = wide ? index : Uint16Array.from(index);
      p.indices = add(M.encodeIndexBuffer(bytes(idx), idx.length, wide ? 4 : 2), idx.length, wide ? 4 : 2, 'TRIANGLES', undefined, { componentType: wide ? 5125 : 5123, type: 'SCALAR' });
      p.attributes = attributes;
    }

  json.accessors = accessors;
  json.bufferViews = views;
  json.buffers = [{ byteLength: size }, { byteLength: raw, extensions: { [EXT]: { fallback: true } } }];
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), EXT])];
  json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), EXT])];

  const text = Buffer.from(JSON.stringify(json));
  const jsonLength = align(text.length);
  const glb = Buffer.alloc(28 + jsonLength + size, 0);
  glb.write('glTF', 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(jsonLength, 12);
  glb.write('JSON', 16);
  glb.fill(0x20, 20, 20 + jsonLength);
  text.copy(glb, 20);
  glb.writeUInt32LE(size, 20 + jsonLength);
  glb.write('BIN\0', 24 + jsonLength);
  let at = 28 + jsonLength;
  for (const c of chunks) {
    glb.set(c, at);
    at = align(at - 28 - jsonLength + c.length) + 28 + jsonLength;
  }
  writeFileSync(out, glb);
}

await M.ready;
mkdirSync(to, { recursive: true });
for (const f of readdirSync(from).filter((n) => n.endsWith('.glb') && (!only.length || only.includes(n.slice(0, -4))))) {
  const before = readFileSync(join(from, f)).length;
  pack(join(from, f), join(to, f));
  const after = readFileSync(join(to, f)).length;
  console.log(`== ${f}: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB`);
}
