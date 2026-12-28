// Trees of boxes for rays: whatever a ray meets among all triangles it also meets through the tree.

import assert from "node:assert/strict";
import { test } from "node:test";
import { movedBox, placeAt, rowsBack, rowsOf } from "../../bridge/traced/matrix.js";
import { LEAF, NODE, treeOf } from "../../bridge/traced/tree.js";

/** The same chance each time. */
function chance(seed) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function boxes(count, next = chance(7), size = 0.1) {
  return Float32Array.from({ length: count }).fill(0).reduce((all) => {
    const low = [next(), next(), next()];
    return [...all, ...low, ...low.map((it) => it + size * next())];
  }, []);
}

/** Everything that a ray meets, in order. */
function met(all, start, way, looks) {
  const passes = (at, from) => {
    let [near, far] = [0, Infinity];
    for (let axis = 0; axis < 3; axis++) {
      const [a, b] = [0, 1].map((side) => (from[at + axis + side * (looks ? 4 : 3)] - start[axis]) / way[axis]);
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near <= far;
  };
  if (!looks) return Array.from({ length: all.length / 6 }, (_, i) => i).filter((i) => passes(6 * i, all));
  const found = [];
  const floats = new Float32Array(looks.nodes.buffer);
  const waiting = [[looks.root, 0]];
  let deepest = 0;
  while (waiting.length > 0) {
    const [ref, depth] = waiting.pop();
    deepest = Math.max(deepest, depth);
    if (ref & LEAF) {
      for (let i = 0; i < (ref & 15); i++) found.push(looks.order[((ref & 0x7fffffff) >>> 4) + i]);
      continue;
    }
    for (const side of [0, 8]) {
      if (passes(ref * NODE + side, floats)) waiting.push([looks.nodes[ref * NODE + side + 3], depth + 1]);
    }
  }
  const isMet = (i) => met(all.slice(6 * i, 6 * i + 6), start, way).length > 0;
  return { found: found.filter(isMet).sort((a, b) => a - b), deepest };
}

test("a ray finds through the tree what it finds without", () => {
  const next = chance(3);
  for (const count of [1, 2, 5, 100, 700]) {
    const all = new Float32Array(boxes(count, next));
    const tree = treeOf(all);
    assert.deepEqual([...tree.order].sort((a, b) => a - b), Array.from({ length: count }, (_, i) => i));
    for (let i = 0; i < 30; i++) {
      const [start, way] = [[next(), next(), -1], [next() - 0.5, next() - 0.5, 1]];
      assert.deepEqual(met(all, start, way, tree).found, met(all, start, way));
    }
  }
});

test("a tree is never deeper than the stack of a ray, even if all lies in one place", () => {
  const same = new Float32Array(6 * 5000).fill(1);
  assert.ok(met(same, [1, 1, 0], [1e-9, 1e-9, 1], treeOf(same)).deepest <= 34);
  // Each thing is far larger than the one before, so that every good cut takes away only one.
  const uneven = new Float32Array(Array.from({ length: 6 * 90 }, (_, i) => (i % 6 < 3 ? 0 : 1.4 ** Math.floor(i / 6))));
  assert.ok(met(uneven, [0.1, 0.1, -1], [1e-9, 1e-9, 1], treeOf(uneven)).deepest <= 34);
});

test("a place and the way back from it cancel each other", () => {
  const place = placeAt([1, 2, 3], 0.7, [2, 1, 0.5]);
  const go = (rows, p) => [0, 4, 8].map((i) => rows[i] * p[0] + rows[i + 1] * p[1] + rows[i + 2] * p[2] + rows[i + 3]);
  const back = go(rowsBack(place), go(rowsOf(place), [0.3, -4, 5]));
  back.forEach((it, i) => assert.ok(Math.abs(it - [0.3, -4, 5][i]) < 1e-9));
  assert.equal(rowsBack(placeAt([0, 0, 0], 0, [1, 0, 1])), null);
  assert.deepEqual(movedBox([-1, 0, -1, 1, 2, 1], placeAt([5, 0, 0], 0, [2, 1, 1])), [3, 0, -1, 7, 2, 1]);
});
