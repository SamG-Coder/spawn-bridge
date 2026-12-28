// Turns the scene of a game into the numbers that the card knows: triangles and their trees, things, materials, lamps.
// Nothing here talks to the card.

import { movedBox, rowsBack, rowsOf, unit } from "./matrix.js";
import { LAMP } from "./lamps.js";
import { CLEAR, CORNERS, FACE, THING } from "./rays.js";
import { MATERIAL } from "./surface.js";
import { LEAF, NODE, treeOf } from "./tree.js";

const NONE = 0xffffffff;
/** Glass, if a material does not say how much it bends light. */
const GLASS = 1.5;

/** Points a reference into a tree that has been moved to another place: `nodes` and `faces` lie before it. */
const moved = (ref, nodes, faces) => (ref & LEAF ? (ref + faces * 16) >>> 0 : ref + nodes);

/** One mesh by itself: its triangles in the order of its tree. */
export function meshOf({ positions, indices, normals, uvs }, name = "") {
  const index = indices ?? Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  const count = index.length / 3;
  if (!count || !Number.isInteger(count)) throw new Error(`the mesh ${name} has no whole triangles`);
  const point = (corner) => positions.subarray(3 * index[corner], 3 * index[corner] + 3);
  const boxes = new Float32Array(6 * count);
  for (let face = 0; face < count; face++) {
    const [a, b, c] = [0, 1, 2].map((corner) => point(3 * face + corner));
    for (let axis = 0; axis < 3; axis++) {
      boxes[6 * face + axis] = Math.min(a[axis], b[axis], c[axis]);
      boxes[6 * face + axis + 3] = Math.max(a[axis], b[axis], c[axis]);
    }
  }
  if (!boxes.every(Number.isFinite)) throw new Error(`the mesh ${name} has a corner that is nowhere`);
  const tree = treeOf(boxes);
  const faces = new Float32Array(count * FACE);
  const corners = new Uint32Array(count * CORNERS);
  tree.order.forEach((face, place) => {
    const [a, b, c] = [0, 1, 2].map((corner) => point(3 * face + corner));
    const [one, other] = [b, c].map((it) => [it[0] - a[0], it[1] - a[1], it[2] - a[2]]);
    faces.set([...a, 0, ...one, 0, ...other, 0], place * FACE);
    const flat = unit([
      one[1] * other[2] - one[2] * other[1],
      one[2] * other[0] - one[0] * other[2],
      one[0] * other[1] - one[1] * other[0],
    ]);
    for (let corner = 0; corner < 3; corner++) {
      const i = index[3 * face + corner];
      const way = normals ? unit([normals[3 * i], normals[3 * i + 1], normals[3 * i + 2]]) : flat;
      const uv = uvs ? [uvs[2 * i], uvs[2 * i + 1]] : [0, 0];
      corners.set([packedWay(way), packedHalves(uv)], place * CORNERS + 2 * corner);
    }
  });
  return { ...tree, faces, corners, count };
}

/** A way in 32 bits, as `tracedUnpackWay` in view.js reads it. */
export function packedWay([x, y, z]) {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const p = [x / size, y / size];
  const side = (it) => (it >= 0 ? 1 : -1);
  const [u, v] = z >= 0 ? p : [(1 - Math.abs(p[1])) * side(p[0]), (1 - Math.abs(p[0])) * side(p[1])];
  const [a, b] = [u, v].map((it) => Math.round(Math.max(-1, Math.min(1, it)) * 32767) & 0xffff);
  return (a | (b << 16)) >>> 0;
}

const float = new Float32Array(1);
const bits = new Uint32Array(float.buffer);

/** A number in 16 bits. What is too small for that is nothing, and what is too large is as large as possible. */
function half(value) {
  float[0] = value;
  const sign = (bits[0] >>> 16) & 0x8000;
  const power = ((bits[0] >>> 23) & 255) - 112;
  if (power <= 0) return sign;
  if (power >= 31) return sign | 0x7bff;
  return sign | Math.min(((power << 10) | ((bits[0] >>> 13) & 1023)) + ((bits[0] >>> 12) & 1), 0x7bff);
}
const packedHalves = ([a, b]) => (half(a) | (half(b) << 16)) >>> 0;

/** All meshes one after another, behind `room` nodes that are kept free. Returns the arrays, and `at` for each mesh. */
export function joined(meshes, room) {
  const sum = (of) => meshes.reduce((all, it) => all + of(it), 0);
  const nodes = new Uint32Array(room * NODE + sum((it) => it.nodes.length));
  const faces = new Float32Array(sum((it) => it.faces.length));
  const corners = new Uint32Array(sum((it) => it.corners.length));
  let [node, face] = [room, 0];
  const at = meshes.map((mesh) => {
    const root = moved(mesh.root, node, face);
    nodes.set(mesh.nodes, node * NODE);
    for (let i = node * NODE + 3; i < node * NODE + mesh.nodes.length; i += 8) nodes[i] = moved(nodes[i], node, face);
    faces.set(mesh.faces, face * FACE);
    corners.set(mesh.corners, face * CORNERS);
    node += mesh.nodes.length / NODE;
    face += mesh.count;
    return { root, box: mesh.box };
  });
  return { nodes, faces, corners, at };
}

/**
 * All things as numbers, and the tree over those that are there. `meshes` and `materials` know what lies at which
 * number, and `before` has the places of the picture before.
 */
export function thingsOf(things, meshes, materials, before = null) {
  const numbers = new Float32Array(Math.max(things.length, 1) * THING);
  const whole = new Uint32Array(numbers.buffer);
  const boxes = [];
  const shown = [];
  things.forEach(({ mesh, material, place, isShown = true }, i) => {
    const [its, look] = [meshes.get(mesh), materials.get(material)];
    if (!its) throw new Error(`thing ${i} has the mesh ${String(mesh)}, which is not among the meshes`);
    if (!look) throw new Error(`thing ${i} has the material ${String(material)}, which is not among the materials`);
    const back = rowsBack(place);
    const rows = rowsOf(place);
    if (back) numbers.set(back, i * THING);
    numbers.set(rows, i * THING + 12);
    numbers.set(before ? before.subarray(i * THING + 12, i * THING + 24) : rows, i * THING + 24);
    whole.set([its.root, look.number, look.isClear ? CLEAR : 0, 0], i * THING + 36);
    if (!back || !isShown) return;
    shown.push(i);
    boxes.push(...movedBox(its.box, place));
  });
  if (shown.length === 0) return { numbers, nodes: new Uint32Array(0), root: NONE, box: null };
  const tree = treeOf(new Float32Array(boxes), 1);
  const named = (ref) => (ref & LEAF ? (LEAF | (shown[tree.order[(ref & 0x7fffffff) >>> 4]] * 16) | 1) >>> 0 : ref);
  for (let i = 3; i < tree.nodes.length; i += 8) tree.nodes[i] = named(tree.nodes[i]);
  return { numbers, nodes: tree.nodes, root: named(tree.root), box: tree.box };
}

/** All materials as numbers. `layers` knows in which layer the picture of each lies. */
export function materialsOf(materials, layers) {
  const numbers = new Float32Array(Math.max(materials.length, 1) * MATERIAL);
  materials.forEach((it, i) => {
    const { colour = [0.8, 0.8, 0.8], roughness = 0.6, metal = 0, glow = [0, 0, 0] } = it;
    const { transmission = 0, ior = GLASS, picture, repeat = 1 } = it;
    const layer = picture ? layers.get(picture) : -1;
    numbers.set([...colour, roughness, ...glow, metal, transmission, ior, layer, repeat], i * MATERIAL);
  });
  return numbers;
}

/** All lamps as numbers. `spread` are the angles, in degrees, up to which a lamp shines in full and at all. */
export function lampsOf(lamps) {
  const numbers = new Float32Array(Math.max(lamps.length, 1) * LAMP);
  const cosine = (degrees) => Math.cos((degrees * Math.PI) / 180);
  lamps.forEach(({ at, radius = 0.03, light, towards, spread = [40, 60], isShown = true }, i) => {
    // Without a way it shines all around.
    const [inner, outer] = towards ? spread.map(cosine) : [-2, -3];
    const way = towards ? unit(towards) : [0, -1, 0];
    numbers.set([...at, radius, ...light, Number(isShown), ...way, outer, Math.max(inner, outer + 1e-4)], i * LAMP);
  });
  return numbers;
}

/** Where the probes of a box lie: { start, step, count: [x, y, z], all }, at most so many of them. */
export function gridOf(box, most) {
  const sides = [0, 1, 2].map((axis) => Math.max(box[axis + 3] - box[axis], 0.1));
  const countOf = (step) => sides.map((side) => Math.max(Math.ceil(side / step), 2));
  let step = Math.max(Math.cbrt((sides[0] * sides[1] * sides[2]) / most), 0.2);
  while (countOf(step).reduce((a, b) => a * b, 1) > most) step *= 1.05;
  const count = countOf(step);
  // In the middle of the box, so that none lies in an outer wall.
  const start = sides.map((side, axis) => box[axis] + (side - (count[axis] - 1) * step) / 2);
  return { start, step, count, all: count[0] * count[1] * count[2] };
}
