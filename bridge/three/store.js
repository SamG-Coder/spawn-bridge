// Everything of a scene that lasts longer than a frame: geometries, materials, and where things are.

import { send, Pool } from "../gpu/memory.js";
import { moveSphere, multiply } from "./cull.js";
import { isKnown, NUMBERS, numbersOf, warn } from "./materials.js";
import { Mirror } from "./mirror.js";
import { buffers } from "./scene.js";
import { layOut, versionOf, WORDS } from "./shapes.js";

/** On many phones a shader reaches no more of a buffer than this. */
const REACH = 128 * 2 ** 20;
/** Bytes of a thing, and numbers. */
const THING = 64;
const PARTS = THING / 4;
/** Frames after which a thing that nobody sees any more loses its place. */
const PATIENCE = 240;

/** A place in a pool, in bytes. */
class Share {
  constructor(size) {
    this.size = size;
  }
}

const corners = new Pool(buffers.threeCorners);
const indices = new Pool(buffers.threeIndices);
const things = new Pool(buffers.threeThings);
const places = new Mirror(buffers.threeThings);
const paints = new Mirror(buffers.threeMaterials);

function put(pool, words) {
  const share = new Share(words.byteLength);
  const start = pool.start(share);
  if (start + share.size > REACH) warn("the scene has more triangles than most phones can hold: 128 MB");
  if (share.size > 0) send(pool.array, start, words);
  return { share, start };
}

const geometries = new Map();

/** Where a geometry lies: `{ ranges, sphere }`, see `shapes.js`. The first indices of its ranges are the pool's. */
export function geometryOf(geometry) {
  const { drawRange, groups } = geometry;
  const version = versionOf(geometry);
  const known = geometries.get(geometry);
  const isSame =
    known?.version === version &&
    known.start === drawRange.start &&
    known.count === drawRange.count &&
    known.groups === groups.length;
  if (isSame) return known;
  if (known) forget(geometry);
  else geometry.addEventListener("dispose", () => forget(geometry));
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const laid = layOut(geometry);
  const corner = put(corners, laid.corners);
  const first = corner.start / 4 / WORDS;
  // Places in the pool begin at a multiple of four bytes, but corners are counted.
  const index = put(indices, laid.indices.map((number) => number + first));
  const ranges = laid.ranges.map((range) => ({ ...range, first: range.first + index.start / 4 }));
  const { start, count } = drawRange;
  const news = { version, start, count, groups: groups.length, ranges, shares: [corner.share, index.share] };
  geometries.set(geometry, news);
  return news;
}

function forget(geometry) {
  const known = geometries.get(geometry);
  if (!known) return;
  corners.free(known.shares[0]);
  indices.free(known.shares[1]);
  geometries.delete(geometry);
}

/** The row of each material, and the frame in which it was last written. */
const materials = new Map();

function rowOf(material, frame) {
  let known = materials.get(material);
  if (!known) {
    const used = new Set([...materials.values()].map(({ row }) => row));
    let row = 0;
    while (used.has(row)) row += 1;
    known = { row, frame: -1 };
    materials.set(material, known);
    material.addEventListener("dispose", () => materials.delete(material));
  }
  if (known.frame !== frame) {
    known.frame = frame;
    paints.write(known.row * NUMBERS, numbersOf(material));
  }
  return known.row;
}

const records = new Map();
const moved = new Float64Array(16);
const numbers = new Float64Array(PARTS);

/** What is remembered of a mesh: where its things are, and the balls around them. */
class Record {
  constructor(size) {
    this.share = new Share(size * THING);
    this.first = things.start(this.share) / THING;
    this.size = size;
    this.spheres = new Float64Array(size * 4);
    this.matrix = new Float64Array(16);
    this.key = [];
  }
}

/**
 * Brings a mesh up to date. Returns its `copies`, the balls around them (`spheres`), the number of its `first` thing,
 * its `ranges` and its `materials`. Things of the second material come after all copies with the first, and so on.
 */
export function recordOf(mesh, frame) {
  const geometry = geometryOf(mesh.geometry);
  const paint = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const copies = mesh.isInstancedMesh ? mesh.count : 1;
  const room = mesh.isInstancedMesh ? Math.max(mesh.instanceMatrix.count, 1) : 1;
  let record = records.get(mesh);
  if (record && record.size !== room * paint.length) {
    things.free(record.share);
    record = null;
  }
  if (!record) records.set(mesh, (record = new Record(room * paint.length)));
  Object.assign(record, { frame, copies, room, ranges: geometry.ranges, materials: paint });
  const rows = paint.map((material) => (isKnown(material) ? rowOf(material, frame) : -1));
  const { instanceMatrix, instanceColor, receiveShadow, frustumCulled } = mesh;
  const versions = [instanceMatrix?.version, instanceColor?.version, geometry.version];
  const key = [copies, receiveShadow, frustumCulled, ...versions, ...rows];
  const { elements } = mesh.matrixWorld;
  const isSame = key.every((part, index) => part === record.key[index]);
  if (isSame && elements.every((part, index) => part === record.matrix[index])) return record;
  record.key = key;
  record.matrix.set(elements);
  place(mesh, record, rows);
  return record;
}

function place(mesh, record, rows) {
  const { instanceMatrix, instanceColor } = mesh;
  const sphere = mesh.geometry.boundingSphere;
  for (let copy = 0; copy < record.copies; copy += 1) {
    let m = mesh.matrixWorld.elements;
    if (instanceMatrix) m = multiply(m, instanceMatrix.array.subarray(copy * 16, copy * 16 + 16), moved);
    moveSphere(record.spheres, copy * 4, sphere, m);
    if (!mesh.frustumCulled) record.spheres[copy * 4 + 3] = Infinity;
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 4; column += 1) numbers[row * 4 + column] = m[column * 4 + row];
    }
    numbers[12] = instanceColor ? instanceColor.getX(copy) : 1;
    numbers[13] = instanceColor ? instanceColor.getY(copy) : 1;
    numbers[14] = instanceColor ? instanceColor.getZ(copy) : 1;
    rows.forEach((row, index) => {
      numbers[15] = Math.max(row, 0) * 2 + Number(mesh.receiveShadow);
      places.write((record.first + index * record.room + copy) * PARTS, numbers);
    });
  }
}

/** Sends what is new, and gives up the places of meshes that have been gone for a while. */
export function sendAll(frame) {
  places.send();
  paints.send();
  if (frame % PATIENCE !== 0) return;
  for (const [mesh, record] of records) {
    if (frame - record.frame < PATIENCE) continue;
    things.free(record.share);
    records.delete(mesh);
  }
}
