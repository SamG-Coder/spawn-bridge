// Pictures as numbers, in other sizes.

import assert from "node:assert/strict";
import { test } from "node:test";
import { levelsOf, resized, smaller } from "../../bridge/three/texels.js";

const noise = (texels) => Uint8Array.from({ length: texels * 4 }, (_, n) => (n * 7919 + (n >> 3) * 31) % 256);

test("a picture of one colour keeps it in every size", () => {
  const even = new Uint8Array(300 * 200 * 4).map((_, n) => [12, 130, 250, 77][n % 4]);
  for (const level of levelsOf(resized(even, 300, 200, 128), 128, true)) {
    level.forEach((value, n) => assert.ok(Math.abs(value - [12, 130, 250, 77][n % 4]) <= 1));
  }
});

test("new texels lie between the old ones around them", () => {
  const [width, height, side] = [100, 60, 64];
  const bytes = noise(width * height);
  const result = resized(bytes, width, height, side);
  const mix = (a, b, share) => a * (1 - share) + b * share;
  for (const [x, y] of [[0, 0], [63, 63], [17, 40], [5, 63]]) {
    const across = ((x + 0.5) * width) / side - 0.5 + width;
    const down = ((y + 0.5) * height) / side - 0.5 + height;
    const at = (column, row) => bytes[((Math.floor(row) % height) * width + (Math.floor(column) % width)) * 4 + 1];
    const upper = mix(at(across, down), at(across + 1, down), across % 1);
    const lower = mix(at(across, down + 1), at(across + 1, down + 1), across % 1);
    assert.equal(result[(y * side + x) * 4 + 1], Math.floor(mix(upper, lower, down % 1) + 0.5));
  }
});

test("colours are mixed as light, numbers as they are", () => {
  const two = Uint8Array.from([0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0]);
  assert.deepEqual([...smaller(two, 2, 2, true)], [188, 188, 188, 128]);
  assert.deepEqual([...smaller(two, 2, 2, false)], [128, 128, 128, 128]);
});
