// How the traced renderer turns a scene into numbers, and whether Spawn's engine would take its shaders.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gridOf, joined, lampsOf, materialsOf, meshOf, packedWay, thingsOf } from "../../bridge/traced/scene.js";
import { LAMP } from "../../bridge/traced/lamps.js";
import { CORNERS, FACE, THING } from "../../bridge/traced/rays.js";
import { MATERIAL } from "../../bridge/traced/surface.js";
import { LEAF, NODE } from "../../bridge/traced/tree.js";
import { feign, fits } from "../../testing/card/fits.js";

const BRIDGE = fileURLToPath(new URL("../../bridge/traced", import.meta.url));
const SAME = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x, y, z) => [...SAME.slice(0, 12), x, y, z, 1];

/** So many triangles side by side, each in its own metre. */
function row(count) {
  const positions = new Float32Array(9 * count);
  for (let i = 0; i < count; i++) positions.set([i, 0, 0, i + 0.5, 0, 0, i, 0.5, 0], 9 * i);
  return { positions };
}

test("a mesh keeps its triangles, and its corners get the way they face", () => {
  const mesh = meshOf(row(1), "row");
  assert.equal(mesh.count, 1);
  assert.deepEqual([...mesh.faces.slice(0, FACE)], [0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0]);
  // Without normals the triangle's own: towards z.
  assert.equal(mesh.corners[0], packedWay([0, 0, 1]));
  assert.equal(mesh.corners.length, CORNERS);
  assert.throws(() => meshOf({ positions: new Float32Array(6) }, "bad"), /bad has no whole triangles/);
  const nowhere = { positions: new Float32Array([0, 0, 0, 1, 0, NaN, 0, 1, 0]) };
  assert.throws(() => meshOf(nowhere, "lost"), /lost has a corner that is nowhere/);
});

test("meshes lie one behind the other, with every reference moved along", () => {
  const meshes = [meshOf(row(1)), meshOf(row(20))];
  const { nodes, faces, at: places } = joined(meshes, 5);
  assert.equal(faces.length, 21 * FACE);
  // A single triangle is a leaf by itself, at the front.
  assert.equal(places[0].root, (LEAF | 1) >>> 0);
  assert.equal(places[1].root, 5);
  // All leaves of the second mesh together have its twenty triangles, behind the one of the first.
  const found = [];
  const waiting = [places[1].root];
  while (waiting.length > 0) {
    const ref = waiting.pop();
    if (ref & LEAF) {
      const first = (ref & 0x7fffffff) >>> 4;
      for (let i = 0; i < (ref & 15); i++) found.push(first + i);
    } else waiting.push(nodes[ref * NODE + 3], nodes[ref * NODE + 11]);
  }
  assert.deepEqual(found.sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => 1 + i));
});

test("things know where they are, where they were, and what they are made of", () => {
  const meshes = new Map([["row", { root: 7, box: [0, 0, 0, 1, 1, 1] }]]);
  const materials = new Map([["wood", { number: 0 }], ["glass", { number: 1, isClear: true }]]);
  const things = [
    { mesh: "row", material: "wood", place: at(1, 2, 3) },
    { mesh: "row", material: "glass", place: at(9, 0, 0), isShown: false },
    { mesh: "row", material: "glass", place: at(-4, 0, 0) },
  ];
  const first = thingsOf(things, meshes, materials);
  const whole = new Uint32Array(first.numbers.buffer);
  assert.deepEqual([...whole.slice(36, 39)], [7, 0, 0]);
  assert.deepEqual([...whole.slice(2 * THING + 36, 2 * THING + 39)], [7, 1, 1]);
  // The one that is hidden is not in the tree.
  assert.deepEqual([...first.box], [-4, 0, 0, 2, 3, 4]);
  const leaves = [first.nodes[3], first.nodes[11]].map((ref) => (ref & 0x7fffffff) >>> 4);
  assert.deepEqual(leaves.sort(), [0, 2]);
  things[0].place = at(1, 5, 3);
  const { numbers } = thingsOf(things, meshes, materials, first.numbers);
  assert.deepEqual([numbers[12 + 7], numbers[24 + 7]], [5, 2]);
  assert.throws(() => thingsOf([{ mesh: "none", material: "wood", place: SAME }], meshes, materials), /mesh none/);
  assert.throws(() => thingsOf([{ mesh: "row", material: "tin", place: SAME }], meshes, materials), /material tin/);
});

test("materials and lamps have what nobody says", () => {
  const picture = {};
  const numbers = materialsOf([{}, { colour: [1, 0, 0], picture, metal: 1 }], new Map([[picture, 4]]));
  assert.deepEqual([numbers[7], numbers[8], numbers[9], numbers[10]], [0, 0, 1.5, -1]);
  assert.deepEqual([numbers[MATERIAL], numbers[MATERIAL + 7], numbers[MATERIAL + 10]], [1, 1, 4]);
  const spot = { at: [0, 0, 0], light: [1, 1, 1], towards: [0, -2, 0] };
  const lamps = lampsOf([{ at: [1, 2, 3], light: [5, 5, 5] }, spot]);
  // One without a way lights whatever is around it: no cosine is as small as these.
  assert.ok(lamps[11] < -1 && lamps[12] < -1);
  assert.deepEqual([...lamps.slice(LAMP + 8, LAMP + 11)], [0, -1, 0]);
  assert.ok(Math.abs(lamps[LAMP + 11] - 0.5) < 1e-6);
});

test("probes fill a room, and there are never too many of them", () => {
  for (const box of [[-2, 0, -2, 2, 3, 2], [0, 0, 0, 100, 4, 80], [0, 0, 0, 0.1, 0.1, 0.1]]) {
    const { start, step, count, all } = gridOf(box, 4096);
    assert.ok(all <= 4096 && all >= 8);
    count.forEach((many, axis) => {
      assert.ok(start[axis] + (many - 1) * step - box[axis + 3] <= step, "the last one is close to the box");
      const [before, behind] = [start[axis] - box[axis], box[axis + 3] - start[axis] - (many - 1) * step];
      assert.ok(Math.abs(before - behind) < 1e-9, "as much room at one end as at the other");
    });
  }
});

test("Spawn's engine has nothing against the passes and their shaders", async () => {
  feign();
  const { files } = await import(pathToFileURL(path.join(BRIDGE, "files.js")).href);
  const { wrong, most } = fits(files);
  assert.deepEqual(wrong, []);
  assert.ok(most.count <= 8);
});
