// Reads models in GLB, the form of glTF that is one file: its triangles, the pictures on them, and where they stand.

const LETTERS = "glTF";
const [JSON_CHUNK, BYTES_CHUNK] = [0x4e4f534a, 0x004e4942];

/** Kinds of numbers: how to read them, and by what whole ones are divided when they stand for 0 to 1. */
const NUMBERS = {
  5120: { size: 1, read: "getInt8", most: 127 },
  5121: { size: 1, read: "getUint8", most: 255 },
  5122: { size: 2, read: "getInt16", most: 32767 },
  5123: { size: 2, read: "getUint16", most: 65535 },
  5125: { size: 4, read: "getUint32", most: 1 },
  5126: { size: 4, read: "getFloat32", most: 1 },
};
const COLUMNS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Extensions that change how the file is read, and that are understood. */
const KNOWN = new Set(["KHR_mesh_quantization"]);
/** What a model may have besides, and what is not taken over. */
const LEFT_OUT = ["animations", "skins", "cameras"];

/** How triangles follow from a list of corners, by the kind of drawing: apart, as a strip, and as a fan. */
const TRIANGLES = {
  4: (corners) => corners,
  5: (corners) => threes(corners, (k) => (k % 2 === 0 ? [k, k + 1, k + 2] : [k + 1, k, k + 2])),
  6: (corners) => threes(corners, (k) => [k + 1, k + 2, 0]),
};

function threes(corners, which) {
  const count = Math.max(corners.length - 2, 0);
  return Uint32Array.from(Array.from({ length: count }, (_, k) => which(k)).flat(), (at) => corners[at]);
}

/**
 * Returns `meshes`, one for each part with its own material, `images` as they are in the file, `materials` as glTF has
 * them, `nodes` with the meshes that stand there, and `missing`, which says in words what has not been read.
 */
export function readGlb(bytes) {
  const { json, buffer } = chunksOf(bytes);
  const missing = new Set(LEFT_OUT.filter((name) => json[name]?.length > 0));
  for (const name of json.extensionsRequired ?? []) {
    if (!KNOWN.has(name)) throw new Error(`the model needs ${name}, which is not understood. Export it without`);
  }
  const view = (index) => viewOf(json, buffer, index);
  const [meshes, own] = [[], []];
  for (const [index, { name = `mesh ${index}`, primitives }] of (json.meshes ?? []).entries()) {
    own[index] = [];
    for (const primitive of primitives) {
      const mesh = meshOf(json, view, primitive, missing);
      if (!mesh) continue;
      own[index].push(meshes.length);
      meshes.push({ name, material: primitive.material ?? null, ...mesh });
    }
  }
  const images = (json.images ?? []).map(({ name = "", bufferView, uri }) => {
    if (bufferView === undefined) throw new Error(`the picture ${name || uri} lies in a file of its own`);
    const { bytes: all, at, length } = view(bufferView);
    return { name, bytes: all.subarray(at, at + length) };
  });
  const { textures = [], materials = [] } = json;
  return { meshes, images, textures, materials, nodes: nodesOf(json, own), missing: [...missing] };
}

function chunksOf(bytes) {
  if (bytes.toString("latin1", 0, 4) !== LETTERS || bytes.readUInt32LE(4) !== 2) {
    throw new Error("this is not a GLB of version 2");
  }
  const chunks = {};
  for (let at = 12; at + 8 <= bytes.length; at += 8 + bytes.readUInt32LE(at)) {
    chunks[bytes.readUInt32LE(at + 4)] ??= bytes.subarray(at + 8, at + 8 + bytes.readUInt32LE(at));
  }
  if (!chunks[JSON_CHUNK]) throw new Error("this GLB has no description in it");
  return { json: JSON.parse(chunks[JSON_CHUNK].toString("utf8")), buffer: chunks[BYTES_CHUNK] };
}

function viewOf({ bufferViews, buffers }, buffer, index) {
  const { buffer: which = 0, byteOffset: at = 0, byteLength: length, byteStride: stride } = bufferViews[index];
  if (which !== 0 || buffers[0].uri !== undefined || !buffer) throw new Error("the model has bytes in other files");
  return { bytes: buffer, at, length, stride };
}

/** All numbers of an accessor, whole ones as what they stand for if it says so. */
function numbersOf({ accessors }, view, index, Kind = Float32Array) {
  const { bufferView, byteOffset = 0, componentType, count, type, normalized, sparse } = accessors[index];
  if (sparse) throw new Error("the model has sparse accessors, which are not understood. Export it without");
  const [columns, { size, read, most }] = [COLUMNS[type], NUMBERS[componentType]];
  const numbers = new Kind(columns * count);
  // Without a view all of them are zero.
  if (bufferView === undefined) return numbers;
  const { bytes, at, stride = columns * size } = view(bufferView);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let n = 0; n < count; n += 1) {
    for (let k = 0; k < columns; k += 1) {
      const value = data[read](at + byteOffset + n * stride + k * size, true);
      numbers[n * columns + k] = normalized ? Math.max(value / most, -1) : value;
    }
  }
  return numbers;
}

function meshOf(json, view, { attributes, indices, mode = 4, targets }, missing) {
  if (!TRIANGLES[mode]) {
    missing.add("points and lines");
    return null;
  }
  if (targets) missing.add("morph targets");
  const { POSITION, NORMAL, TEXCOORD_0, COLOR_0, ...others } = attributes;
  for (const name of Object.keys(others)) missing.add(name);
  const read = (index) => (index === undefined ? null : numbersOf(json, view, index));
  const [positions, normals, uvs, colors] = [POSITION, NORMAL, TEXCOORD_0, COLOR_0].map(read);
  if (!positions) return null;
  const corners = positions.length / 3;
  const all = indices === undefined
    ? Uint32Array.from({ length: corners }, (_, k) => k)
    : numbersOf(json, view, indices, Uint32Array);
  return { positions, normals, uvs, colors, indices: TRIANGLES[mode](all) };
}

/** Everything that stands in the scene and has meshes, with the matrix that brings it there, column after column. */
function nodesOf({ nodes = [], scenes = [], scene = 0 }, meshes) {
  const found = [];
  const children = new Set(nodes.flatMap(({ children: own = [] }) => own));
  const roots = scenes[scene]?.nodes ?? nodes.map((_, index) => index).filter((index) => !children.has(index));
  const visit = (index, above, depth) => {
    if (depth > nodes.length) throw new Error("a node of the model stands in itself");
    const { name = "", mesh, children: below = [] } = nodes[index];
    const matrix = multiplied(above, matrixOf(nodes[index]));
    if (mesh !== undefined && meshes[mesh].length > 0) found.push({ name, meshes: meshes[mesh], matrix });
    for (const child of below) visit(child, matrix, depth + 1);
  };
  for (const root of roots) visit(root, IDENTITY, 0);
  return found;
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function matrixOf({ matrix, translation = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale = [1, 1, 1] }) {
  if (matrix) return matrix;
  const turn = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0],
  ];
  return [...turn.flatMap((column, k) => column.map((value) => value * scale[k])), ...translation, 1];
}

/** Two matrices, of which the second is applied first. */
function multiplied(a, b) {
  const at = (column, row) => [0, 1, 2, 3].reduce((sum, k) => sum + a[4 * k + row] * b[4 * column + k], 0);
  return Array.from({ length: 16 }, (_, n) => at(n >> 2, n & 3));
}
