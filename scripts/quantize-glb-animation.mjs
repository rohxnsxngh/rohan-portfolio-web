/**
 * Shrinks the animation data in a .glb without changing how it moves.
 *
 * Run after optimize-glb-animation.mjs. Two changes, both glTF 2.0 core:
 *
 * 1. Rotation keyframes go from float32 to normalized int16. The spec allows
 *    normalized SHORT for rotation outputs and Three's GLTFLoader decodes it.
 *    Quantization error is 1/32767 per component, about 0.003 degrees, far
 *    below anything visible. Translation and scale stay float32: the core spec
 *    has no integer form for them.
 * 2. min/max are dropped from animation output accessors. The spec requires
 *    bounds only on sampler inputs (and POSITION); on the outputs they were 17
 *    significant digits each, over half the file's JSON.
 *
 * The binary chunk is rebuilt so every bufferView stays 4-byte aligned and no
 * dead bytes are left behind.
 *
 * Usage: node scripts/quantize-glb-animation.mjs <in.glb> <out.glb>
 */
import { readFile, writeFile } from 'node:fs/promises';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const FLOAT = 5126;
const SHORT = 5122;

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: quantize-glb-animation.mjs <in.glb> <out.glb>');
  process.exit(1);
}

const src = await readFile(inPath);
if (src.readUInt32LE(0) !== GLB_MAGIC) throw new Error('not a glb');
const jsonLen = src.readUInt32LE(12);
if (src.readUInt32LE(16) !== CHUNK_JSON) throw new Error('first chunk is not JSON');
const gltf = JSON.parse(src.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen;
if (src.readUInt32LE(binStart + 4) !== CHUNK_BIN) throw new Error('second chunk is not BIN');
const bin = src.subarray(binStart + 8, binStart + 8 + src.readUInt32LE(binStart));

// Which accessors are sampler outputs, and which of those animate rotation.
const outputs = new Set();
const rotations = new Set();
for (const anim of gltf.animations ?? []) {
  for (const ch of anim.channels) {
    const out = anim.samplers[ch.sampler].output;
    outputs.add(out);
    if (ch.target.path === 'rotation') rotations.add(out);
  }
}

// A rotation accessor is rewritten in place only if it owns its bufferView
// outright; otherwise shrinking the view would corrupt a neighbour.
const viewUsers = new Map();
gltf.accessors.forEach((a, i) => {
  if (a.bufferView === undefined) return;
  viewUsers.set(a.bufferView, [...(viewUsers.get(a.bufferView) ?? []), i]);
});

const replaced = new Map(); // bufferView index -> new bytes
let quantized = 0;
let worstLength = 0;
for (const i of rotations) {
  const a = gltf.accessors[i];
  if (a.componentType !== FLOAT || a.type !== 'VEC4' || a.sparse) continue;
  const users = viewUsers.get(a.bufferView);
  const view = gltf.bufferViews[a.bufferView];
  if (users.length !== 1 || view.byteStride) continue;
  const n = a.count * 4;
  const off = bin.byteOffset + view.byteOffset + (a.byteOffset ?? 0);
  const f = new Float32Array(bin.buffer.slice(off, off + n * 4));
  const q = new Int16Array(n);
  // Normalize each key first so a key a hair off unit length can't clamp
  // unevenly at +/-1 and bend the rotation.
  let maxOff = 0;
  for (let k = 0; k < n; k += 4) {
    const len = Math.hypot(f[k], f[k + 1], f[k + 2], f[k + 3]) || 1;
    maxOff = Math.max(maxOff, Math.abs(len - 1));
    for (let c = 0; c < 4; c++) q[k + c] = Math.round(Math.max(-1, Math.min(1, f[k + c] / len)) * 32767);
  }
  worstLength = Math.max(worstLength, maxOff);
  replaced.set(a.bufferView, Buffer.from(q.buffer));
  a.componentType = SHORT;
  a.normalized = true;
  a.byteOffset = 0;
  quantized++;
}

for (const i of outputs) {
  delete gltf.accessors[i].min;
  delete gltf.accessors[i].max;
}

// Rebuild BIN with 4-byte alignment. Only single-buffer glbs are supported.
if (gltf.buffers.length !== 1) throw new Error('expected exactly one buffer');
const parts = [];
let cursor = 0;
gltf.bufferViews.forEach((view, i) => {
  const bytes = replaced.get(i) ?? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  const pad = (4 - (cursor % 4)) % 4;
  if (pad) { parts.push(Buffer.alloc(pad)); cursor += pad; }
  view.byteOffset = cursor;
  view.byteLength = bytes.length;
  parts.push(bytes);
  cursor += bytes.length;
});
const tail = (4 - (cursor % 4)) % 4;
if (tail) parts.push(Buffer.alloc(tail));
const newBin = Buffer.concat(parts);
gltf.buffers[0].byteLength = newBin.length;

let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

const header = Buffer.alloc(12);
header.writeUInt32LE(GLB_MAGIC, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + newBin.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(CHUNK_JSON, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(newBin.length, 0); bh.writeUInt32LE(CHUNK_BIN, 4);
const out = Buffer.concat([header, jh, jsonBuf, bh, newBin]);
await writeFile(outPath, out);

console.log(`quantized ${quantized}/${rotations.size} rotation channels ` +
  `(worst source key off unit length by ${worstLength.toFixed(4)}); ` +
  `json ${jsonLen} -> ${jsonBuf.length} B, bin ${bin.length} -> ${newBin.length} B, ` +
  `file ${src.length} -> ${out.length} B`);
