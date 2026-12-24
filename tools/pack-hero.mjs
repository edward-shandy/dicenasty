/**
 * Packs a hero: a rigged, animated GLB with face morphs. `node tools/pack-hero.mjs in.glb out.glb [keep]`
 *
 * On the board a hero is a hundred pixels tall, so this thins the meshes (to `keep` of their triangles), adds one
 * closed shell of the whole figure for the outline, the rim light and the shadow (see three/hero.ts), and compresses
 * everything with EXT_meshopt_compression. tools/pack-glb.mjs is for models that don't move.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as Encoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier as Simplifier } from 'meshoptimizer/simplifier';

const [input, output, keep = '0.45'] = process.argv.slice(2);
const EXT = 'EXT_meshopt_compression';
const SHELL_TRIANGLES = 5_500;
await Promise.all([Encoder.ready, Simplifier.ready]);

const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const source = readFileSync(input);
const jsonLength = source.readUInt32LE(12);
const gltf = JSON.parse(source.subarray(20, 20 + jsonLength));
const bin = source.subarray(28 + jsonLength);
const align = (x) => (x + 3) & ~3;
const bytesOf = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

// ---------------------------------------------------------------- reading

function readView(index, offset, Type, width, count) {
  const view = gltf.bufferViews[index];
  const bytes = width * Type.BYTES_PER_ELEMENT;
  const stride = view.byteStride ?? bytes;
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (offset ?? 0);
  const out = new Type(count * width);
  for (let i = 0; i < count; i++) out.set(new Type(bin.buffer.slice(start + i * stride, start + i * stride + bytes)), i * width);
  return out;
}

function read(index) {
  const a = gltf.accessors[index];
  const Type = ARRAY[a.componentType];
  const width = WIDTH[a.type];
  const out = a.bufferView === undefined ? new Type(a.count * width) : readView(a.bufferView, a.byteOffset, Type, width, a.count);
  if (a.sparse) {
    const { count, indices, values } = a.sparse;
    const at = readView(indices.bufferView, indices.byteOffset, ARRAY[indices.componentType], 1, count);
    const v = readView(values.bufferView, values.byteOffset, Type, width, count);
    for (let i = 0; i < count; i++) for (let k = 0; k < width; k++) out[at[i] * width + k] = v[i * width + k];
  }
  return out;
}

// ---------------------------------------------------------------- writing

const accessors = [];
const views = [];
const chunks = [];
let size = 0;
let unpacked = 0;

function put(data) {
  const at = size;
  chunks.push([at, data]);
  size = align(size + data.length);
  return at;
}

function addPacked(data, count, stride, mode, filter, accessor) {
  const extension = { buffer: 0, byteOffset: put(data), byteLength: data.length, byteStride: stride, count, mode, ...(filter && { filter }) };
  views.push({ buffer: 1, byteOffset: unpacked, byteLength: count * stride, ...(mode === 'ATTRIBUTES' && accessor.target !== 'animation' && { byteStride: stride }), extensions: { [EXT]: extension } });
  unpacked = align(unpacked + count * stride);
  const { target, ...rest } = accessor;
  accessors.push({ bufferView: views.length - 1, count, ...rest });
  return accessors.length - 1;
}

function addPlain(index) {
  const { componentType, count, type, min, max, normalized } = gltf.accessors[index];
  const data = bytesOf(read(index));
  views.push({ buffer: 0, byteOffset: put(data), byteLength: data.length });
  accessors.push({ bufferView: views.length - 1, componentType, count, type, ...(min && { min, max }), ...(normalized && { normalized }) });
  return accessors.length - 1;
}

function bounds(p) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  p.forEach((x, i) => {
    min[i % 3] = Math.min(min[i % 3], x);
    max[i % 3] = Math.max(max[i % 3], x);
  });
  return { min, max };
}

/** One vertex attribute, `count` vertices long, in the smallest form that still looks right. */
const WRITE = {
  POSITION: (q, count) => addPacked(Encoder.encodeVertexBuffer(Encoder.encodeFilterExp(q, count, 12, 12, 'SharedComponent'), count, 12), count, 12, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC3', ...bounds(q) }),
  NORMAL(q, count) {
    const four = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) four.set(q.subarray(i * 3, i * 3 + 3), i * 4);
    return addPacked(Encoder.encodeVertexBuffer(Encoder.encodeFilterOct(four, count, 4, 8), count, 4), count, 4, 'ATTRIBUTES', 'OCTAHEDRAL', { componentType: 5120, normalized: true, type: 'VEC3' });
  },
  TEXCOORD_0(q, count) {
    if (!q.every((x) => x >= 0 && x <= 1)) return addPacked(Encoder.encodeVertexBuffer(bytesOf(q), count, 8), count, 8, 'ATTRIBUTES', null, { componentType: 5126, type: 'VEC2' });
    return addPacked(Encoder.encodeVertexBuffer(bytesOf(Uint16Array.from(q, (x) => Math.round(x * 65_535))), count, 4), count, 4, 'ATTRIBUTES', null, { componentType: 5123, normalized: true, type: 'VEC2' });
  },
  /** Four floats, 0..1. */
  COLOR_0: (q, count) => addPacked(Encoder.encodeVertexBuffer(bytesOf(Uint16Array.from(q, (x) => Math.min(65_535, Math.max(0, Math.round(x * 65_535))))), count, 8), count, 8, 'ATTRIBUTES', null, { componentType: 5123, normalized: true, type: 'VEC4' }),
  JOINTS_0: (q, count) => addPacked(Encoder.encodeVertexBuffer(Uint8Array.from(q), count, 4), count, 4, 'ATTRIBUTES', null, { componentType: 5121, type: 'VEC4' }),
  WEIGHTS_0(q, count) {
    const out = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      let sum = 0;
      let big = 0;
      for (let k = 0; k < 4; k++) {
        out[i * 4 + k] = Math.round(q[i * 4 + k] * 255);
        sum += out[i * 4 + k];
        if (out[i * 4 + k] > out[i * 4 + big]) big = k;
      }
      out[i * 4 + big] += 255 - sum;
    }
    return addPacked(Encoder.encodeVertexBuffer(out, count, 4), count, 4, 'ATTRIBUTES', null, { componentType: 5121, normalized: true, type: 'VEC4' });
  },
};

/** Four 0..1 floats per vertex, whatever the file has. */
function readColor(index, count) {
  const a = gltf.accessors[index];
  const width = WIDTH[a.type];
  const q = read(index);
  const scale = a.componentType === 5126 ? 1 : a.componentType === 5121 ? 1 / 255 : 1 / 65_535;
  return Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 < width ? q[(i >> 2) * width + (i % 4)] * scale : 1));
}

function writePrimitive(indices, attributes, targets) {
  const [remap, unique] = Encoder.reorderMesh(indices, true, true);
  const count = attributes.POSITION.length / 3;
  const ordered = (a, width) => {
    const out = new a.constructor(unique * width);
    for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < width; k++) out[remap[i] * width + k] = a[i * width + k];
    return out;
  };
  const small = Uint16Array.from(indices);
  return {
    attributes: Object.fromEntries(Object.entries(attributes).map(([name, a]) => [name, WRITE[name](ordered(a, a.length / count), unique)])),
    indices: addPacked(Encoder.encodeIndexBuffer(bytesOf(small), small.length, 2), small.length, 2, 'TRIANGLES', null, { componentType: 5123, type: 'SCALAR' }),
    ...(targets && { targets: targets.map((t) => ({ POSITION: WRITE.POSITION(ordered(t, 3), unique) })) }),
  };
}

// ---------------------------------------------------------------- meshes

const EYES = /Eye|Brow|Mouth/;
/** Parts inside others, which would show through as dark patches. */
const INSIDE = /HairBack|Lining|Body_00|Face_00|Blade/;
const THIN = /Gold|Piping|Clasp|Tassel|Cord|Handle/;
const linear = (hex) => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);
const INK = linear(0x3a1230);
const INK_COAT = linear(0xa84a74);

const shell = { POSITION: [], NORMAL: [], JOINTS_0: [], WEIGHTS_0: [], COLOR_0: [] };
const shellIndices = [];
let before = 0;
let after = 0;

for (const mesh of gltf.meshes) {
  mesh.primitives = mesh.primitives.map((p) => {
    const material = gltf.materials[p.material].name;
    let indices = Uint32Array.from(read(p.indices));
    const attributes = {};
    for (const [name, index] of Object.entries(p.attributes)) if (WRITE[name]) attributes[name] = name === 'COLOR_0' ? readColor(index, gltf.accessors[index].count) : read(index);
    const count = attributes.POSITION.length / 3;
    before += indices.length / 3;

    if (!EYES.test(material) && !INSIDE.test(material)) {
      const base = shell.POSITION.length / 3;
      const width = THIN.test(material + mesh.name) ? 0.6 : 1;
      const ink = /HaoriTop/.test(material) ? INK_COAT : INK;
      for (const name of ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0']) for (const x of attributes[name]) shell[name].push(x);
      // The outline's colour, and how thick it is.
      for (let i = 0; i < count; i++) shell.COLOR_0.push(...ink, width);
      for (const i of indices) shellIndices.push(i + base);
    }

    // Faces keep every triangle: they are what people look at, and small already.
    if (!p.targets && indices.length > 900) {
      const uv = attributes.TEXCOORD_0 ?? new Float32Array(count * 2);
      // Painted parts keep their pattern in the corners, so colour counts as much as shape.
      const colour = attributes.COLOR_0;
      const guide = new Float32Array(count * 8);
      for (let i = 0; i < count; i++) {
        guide.set(attributes.NORMAL.subarray(i * 3, i * 3 + 3), i * 8);
        guide.set(uv.subarray(i * 2, i * 2 + 2), i * 8 + 3);
        if (colour) for (let k = 0; k < 3; k++) guide[i * 8 + 5 + k] = Math.sqrt(colour[i * 4 + k]);
      }
      const target = Math.floor((indices.length * Number(keep)) / 3) * 3;
      [indices] = Simplifier.simplifyWithAttributes(indices, attributes.POSITION, 3, guide, 8, [0.4, 0.4, 0.4, 1.2, 1.2, 1, 1, 1], null, target, 0.02);
    }
    after += indices.length / 3;
    return { ...p, ...writePrimitive(indices, attributes, p.targets?.map((t) => read(t.POSITION))) };
  });
}

{
  const position = Float32Array.from(shell.POSITION);
  const [indices] = Simplifier.simplify(Uint32Array.from(shellIndices), position, 3, SHELL_TRIANGLES * 3, 0.05);
  gltf.materials.push({ name: 'Shell' });
  const skinned = gltf.nodes.find((n) => n.skin !== undefined);
  gltf.meshes.push({
    name: 'Shell',
    primitives: [{ ...writePrimitive(indices, { POSITION: position, NORMAL: Float32Array.from(shell.NORMAL), JOINTS_0: Uint8Array.from(shell.JOINTS_0), WEIGHTS_0: Float32Array.from(shell.WEIGHTS_0), COLOR_0: Float32Array.from(shell.COLOR_0) }), material: gltf.materials.length - 1 }],
  });
  gltf.nodes.push({ name: 'Shell', mesh: gltf.meshes.length - 1, skin: skinned.skin });
  // Next to the other meshes, so whatever holds them holds the shell too.
  const id = gltf.nodes.length - 1;
  const parent = gltf.nodes.find((n) => n.children?.includes(gltf.nodes.indexOf(skinned)));
  (parent?.children ?? gltf.scenes[gltf.scene ?? 0].nodes).push(id);
  console.log(`triangles ${before} -> ${after}, shell ${indices.length / 3}`);
}

// ---------------------------------------------------------------- skeleton, animation, pictures

for (const skin of gltf.skins) skin.inverseBindMatrices = addPlain(skin.inverseBindMatrices);

for (const animation of gltf.animations) {
  const samplers = [];
  const times = new Map();
  animation.channels = animation.channels.filter((channel) => {
    const { path } = channel.target;
    const sampler = animation.samplers[channel.sampler];
    const values = read(sampler.output);
    const width = WIDTH[gltf.accessors[sampler.output].type];
    // A bone that never moves or grows needs no track for it.
    if (path !== 'rotation' && path !== 'weights' && values.every((x, i) => Math.abs(x - values[i % width]) < 1e-5)) return false;
    if (!times.has(sampler.input)) times.set(sampler.input, addPlain(sampler.input));
    let out;
    if (path === 'rotation') {
      const count = values.length / 4;
      out = addPacked(Encoder.encodeVertexBuffer(Encoder.encodeFilterQuat(values, count, 8, 12), count, 8), count, 8, 'ATTRIBUTES', 'QUATERNION', { componentType: 5122, normalized: true, type: 'VEC4', target: 'animation' });
    } else out = addPlain(sampler.output);
    channel.sampler = samplers.push({ input: times.get(sampler.input), output: out, interpolation: sampler.interpolation }) - 1;
    return true;
  });
  animation.samplers = samplers;
}

for (const image of gltf.images) {
  const view = gltf.bufferViews[image.bufferView];
  const data = new Uint8Array(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength));
  views.push({ buffer: 0, byteOffset: put(data), byteLength: data.length });
  image.bufferView = views.length - 1;
}

Object.assign(gltf, { accessors, bufferViews: views, buffers: [{ byteLength: size }, { byteLength: unpacked, extensions: { [EXT]: { fallback: true } } }] });
for (const key of ['extensionsUsed', 'extensionsRequired']) gltf[key] = [...new Set([...(gltf[key] ?? []), EXT])];

const text = Buffer.from(JSON.stringify(gltf));
const textSize = align(text.length);
const glb = Buffer.alloc(28 + textSize + size);
glb.write('glTF', 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(textSize, 12);
glb.write('JSON', 16);
glb.fill(0x20, 20, 20 + textSize);
text.copy(glb, 20);
glb.writeUInt32LE(size, 20 + textSize);
glb.write('BIN\0', 24 + textSize);
for (const [at, data] of chunks) glb.set(data, 28 + textSize + at);
writeFileSync(output, glb);
console.log(`${(source.length / 1024).toFixed(0)} -> ${(glb.length / 1024).toFixed(0)} KB`);
