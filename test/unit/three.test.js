// What `bridge/three/` works out before the graphics card has anything to do.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";
import * as THREE from "../pages/three/vendor/three.module.min.js";

const { isSeen, moveSphere, multiply, planesOf } = await import("../../bridge/three/cull.js");
const { deeper } = await import("../../bridge/three/frame.js");
const { List } = await import("../../bridge/three/list.js");
const { NUMBERS, numbersOf } = await import("../../bridge/three/materials.js");
const { buffers, FRAME, shader } = await import("../../bridge/three/scene.js");
const { cut, direction, half, layOut, PIECE, versionOf, WORDS } = await import("../../bridge/three/shapes.js");
const { levelsOf, resized } = await import("../../bridge/three/texels.js");

const near = (one, other, most = 1e-3) => assert.ok(Math.abs(one - other) < most, `${one} is not ${other}`);

test("numbers of 16 bits", () => {
  assert.deepEqual([0, 1, -2, 0.5, 65504].map(half), [0, 0x3c00, 0xc000, 0x3800, 0x7bff]);
  assert.equal(half(1e9), 0x7bff);
});

test("directions survive being folded into one word", () => {
  for (const way of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, -1, 0], [0.6, -0.48, -0.64]]) {
    const word = direction(...way);
    let [x, y] = [(word << 16) >> 16, word >> 16].map((part) => part / 32767);
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const length = Math.hypot(x, y, z);
    [x, y, z].forEach((part, index) => near(part / length, way[index]));
  }
});

test("triangles are cut into pieces of the same length", () => {
  const geometry = new THREE.SphereGeometry(1, 20, 10);
  const { indices, ranges } = cut(geometry);
  assert.equal(indices.length % PIECE, 0);
  assert.deepEqual(ranges, [{ first: 0, pieces: Math.ceil(geometry.index.count / PIECE), material: 0 }]);
  assert.deepEqual([...indices.slice(0, geometry.index.count)], [...geometry.index.array]);
  assert.ok(indices.slice(geometry.index.count).every((index) => index === 0));
});

test("each material of a geometry has pieces of its own", () => {
  const { ranges } = cut(new THREE.BoxGeometry());
  const found = ranges.map(({ first, material }) => [first / PIECE, material]);
  assert.deepEqual(found, [0, 1, 2, 3, 4, 5].map((n) => [n, n]));
  const some = new THREE.PlaneGeometry();
  some.setDrawRange(3, 3);
  assert.deepEqual([...cut(some).indices.slice(0, 4)], [2, 3, 1, 0]);
});

test("corners lie where the shader looks for them", () => {
  const geometry = new THREE.PlaneGeometry(2, 4);
  geometry.setAttribute("wind", new THREE.Float32BufferAttribute(new Array(16).fill(0.5), 4));
  const { corners } = layOut(geometry);
  const floats = new Float32Array(corners.buffer);
  assert.equal(corners.length, 4 * WORDS);
  assert.deepEqual([...floats.slice(WORDS, WORDS + 3)], [1, 2, 0]);
  assert.deepEqual([...floats.slice(WORDS + 4, WORDS + 6)], [1, 1]);
  assert.deepEqual([...corners.slice(WORDS + 6, WORDS + 10)], [0x3c003c00, 0x3c003c00, 0x38003800, 0x38003800]);
  const before = versionOf(geometry);
  geometry.attributes.position.needsUpdate = true;
  assert.ok(versionOf(geometry) > before);
});

test("only what a camera sees is drawn", () => {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const planes = planesOf(multiply(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements));
  const sees = (...ball) => isSeen(planes, ball, 0);
  assert.ok(sees(0, 0, -10, 1));
  assert.ok(!sees(0, 0, 10, 1));
  assert.ok(!sees(0, 0, -200, 1));
  assert.ok(!sees(20, 0, -10, 1));
  assert.ok(sees(20, 0, -10, Infinity));
  const balls = new Float64Array(4);
  const place = new THREE.Matrix4().makeScale(2, 3, 1).setPosition(5, 0, 0);
  moveSphere(balls, 0, new THREE.Sphere(new THREE.Vector3(1, 0, 0), 1), place.elements);
  assert.deepEqual([...balls.slice(0, 3)], [7, 0, 0]);
  assert.ok(balls[3] >= 3);
});

test("depth goes from 0 to 1", () => {
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 100);
  const m = deeper(camera.projectionMatrix.elements);
  for (const [away, wanted] of [[1, 0], [100, 1]]) near((m[10] * -away + m[14]) / away, wanted);
});

test("lists are in order, near or far things first", () => {
  for (const [isFarFirst, wanted] of [[false, [1, 2, 3]], [true, [3, 2, 1]]]) {
    const list = new List(isFarFirst);
    for (const [distance, thing] of [[30, 3], [1, 1], [8, 2]]) list.add(distance, 0, thing, thing * 1000, 2);
    assert.equal(list.count, 6);
    const pieces = [...list.sorted(PIECE).slice(0, 12)];
    assert.deepEqual(pieces, wanted.flatMap((thing) => [thing, thing * 1000, thing, thing * 1000 + PIECE]));
  }
});

test("the numbers of the shader and ours are as many", () => {
  assert.equal(numbersOf(new THREE.MeshStandardMaterial()).length, NUMBERS);
  assert.equal(buffers.threeFrame.length, FRAME);
  const [, frame] = /struct ThreeFrame \{([\s\S]*?)\n {2}\}/.exec(shader);
  const sizes = { mat4x4f: 16, vec4f: 4, vec3f: 3, f32: 1, "array<ThreeSun, 3>": 24 };
  const all = [...frame.matchAll(/: (array<ThreeSun, 3>|\w+)/g)].reduce((sum, [, type]) => sum + sizes[type], 0);
  // What is left over at the end is filled up to a multiple of four.
  assert.equal(all, FRAME);
});

test("pictures get another size, and smaller copies", () => {
  const checks = Uint8Array.from({ length: 16 * 4 }, (_, index) => ((index >> 2) % 2 ? 255 : 0));
  assert.equal(resized(checks, 4, 4, 8).length, 8 * 8 * 4);
  const levels = levelsOf(checks, 4, false);
  assert.deepEqual(levels.map(({ length }) => length), [64, 16, 4]);
  assert.equal(levels[2][0], 128);
  // Light is mixed, not what the screen holds: half of white is brighter than 128.
  assert.equal(levelsOf(checks, 4, true)[1][0], 188);
});
