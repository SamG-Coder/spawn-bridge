// What the press writes is read again as it was, as exactly as it promises.

import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { opened } from "../../bridge/files/press/file.js";
import { core } from "../../bridge/files/press/core.js";
import { Helpers } from "../../bridge/files/press/helpers.js";
import { pressPicture, readPressed } from "../../bridge/files/press/pressed.js";
import { bare } from "../../packer/bare.js";
import { readPng } from "../../packer/press/png.js";
import { modelFrom, pressModel } from "../../packer/press/press.js";
import { ownerOf, Search } from "../../packer/traces.js";
import { ball, dice, glb, knot, land, pictures } from "../shapes.js";

/** Numbers of a corner, and by how much each may be off. */
const [STEPS, UV_STEP] = [2 ** 16, 2 ** -14];

const longest = ({ positions }) => {
  const columns = [0, 1, 2].map((k) => positions.filter((_, at) => at % 3 === k));
  return Math.max(...columns.map((column) => Math.max(...column) - Math.min(...column)));
};

/** Every triangle as the numbers of its corners, beginning with the same corner whatever its order in the file was. */
function triangles({ indices, positions }, step) {
  const place = (corner) => [0, 1, 2].map((k) => Math.round(positions[3 * corner + k] / step)).join(" ");
  const all = [];
  for (let at = 0; at < indices.length; at += 3) {
    const corners = [...indices.subarray(at, at + 3)];
    const names = corners.map(place);
    const first = names.indexOf([...names].sort()[0]);
    const turned = [0, 1, 2].map((k) => corners[(first + k) % 3]);
    all.push({ corners: turned, name: turned.map(place).join(", ") });
  }
  return all;
}

/** Looks for each triangle of `before` in `after`, and compares all numbers of its corners. */
function compare(before, after, step) {
  assert.equal(after.indices.length, before.indices.length);
  const found = Map.groupBy(triangles(after, step), ({ name }) => name);
  for (const { name, corners } of triangles(before, step)) {
    const isSame = (it) => corners.every((corner, k) => isClose(before, corner, after, it.corners[k], step));
    const same = found.get(name)?.find((it) => !it.isTaken && isSame(it));
    assert.ok(same, `the triangle ${name} is there, and all of its corners`);
    same.isTaken = true;
  }
}

function isClose(before, one, after, other, step) {
  const pairs = (list, columns) =>
    Array.from({ length: columns }, (_, k) => [before[list][columns * one + k], after[list][columns * other + k]]);
  const off = (list, columns) => Math.max(...pairs(list, columns).map(([a, b]) => Math.abs(a - b)));
  if (off("positions", 3) > step * 0.501) return false;
  if (before.uvs && off("uvs", 2) > UV_STEP * 0.501) return false;
  if (before.colors && off("colors", before.colors.length / (before.positions.length / 3)) > 0.502 / 255) return false;
  // Less than a quarter of a degree.
  return !before.normals || pairs("normals", 3).reduce((sum, [a, b]) => sum + a * b, 0) > Math.cos(Math.PI / 720);
}

/** Triangles that have nothing to do with each other, some of them without any area. */
function chaos() {
  const chance = dice(4);
  const positions = Float32Array.from({ length: 900 }, () => chance() * 7 - 3);
  const indices = Uint32Array.from({ length: 3000 }, () => Math.floor(chance() * 300));
  const colors = Float32Array.from({ length: 1200 }, chance);
  return { positions, normals: null, uvs: null, colors, indices };
}

test("meshes come back with the same triangles", async () => {
  const shapes = { ball: ball(24), land: land(40), knot: knot(100), chaos: chaos() };
  const meshes = Object.entries(shapes).map(([name, shape]) => ({ name, ...shape }));
  for (const mesh of meshes) {
    const step = 2 ** Math.floor(Math.log2(longest(mesh) / STEPS));
    const { meshes: [back] } = await readPressed(await pressModel({ meshes: [mesh] }));
    assert.equal(back.name, mesh.name);
    assert.equal(back.triangles, mesh.indices.length / 3);
    compare(mesh, back, step);
  }
  // Neither a longer step nor the other meshes of a file change what belongs together.
  const file = await pressModel({ meshes }, { step: 0.01 });
  const { meshes: back } = await readPressed(file);
  back.forEach((mesh, index) => compare(meshes[index], mesh, 2 ** -7));
});

test("a mesh without anything, and one with a single place, are no trouble", async () => {
  const nothing = { positions: new Float32Array(0), indices: new Uint32Array(0) };
  const point = { positions: new Float32Array(9).fill(5), indices: Uint32Array.of(0, 1, 2) };
  const { meshes } = await readPressed(await pressModel({ meshes: [nothing, point] }));
  assert.equal(meshes[0].positions.length, 0);
  assert.deepEqual([...meshes[1].positions.subarray(0, 3)], [5, 5, 5]);
  assert.deepEqual([meshes[1].normals, meshes[1].uvs, meshes[1].colors], [null, null, null]);
});

test("numbers that do not belong together are refused", async () => {
  const mesh = ball(4);
  const refused = (change, words) => assert.rejects(pressModel({ meshes: [{ ...mesh, ...change }] }), words);
  await refused({ indices: Uint32Array.of(0, 1, 9999) }, /a corner that is not there/);
  await refused({ indices: Uint32Array.of(0, 1) }, /three indices/);
  await refused({ indices: [0, 1, 2] }, /has to be a Uint32Array/);
  await refused({ colors: new Uint8Array(3 * 45) }, /"colors" has to be a Float32Array/);
  await refused({ uvs: new Float32Array(3) }, /"uvs" needs 2/);
  await refused({ positions: mesh.positions.map((v, k) => (k === 7 ? NaN : v)) }, /infinite/);
  const picture = { width: 6, height: 4, texels: new Uint8Array(96) };
  await assert.rejects(pressModel({ pictures: [picture] }), /multiples of 4/);
  await assert.rejects(readPressed(Buffer.from("something else")), /was not pressed/);
  const file = await pressModel({ meshes: [mesh] });
  await assert.rejects(readPressed(file.subarray(0, file.length - 9)), /not complete/);
});

/** By how much the numbers of texels are off, as the root of the mean square. */
function off(before, after, channels) {
  let sum = 0;
  before.forEach((value, at) => (sum += at % 4 < channels ? (value - after[at]) ** 2 : 0));
  return Math.sqrt((sum * 4) / before.length / channels);
}

test("pictures come back with all levels, as blocks and as texels", async () => {
  const [spots, slopes] = pictures(64);
  const file = await pressModel({ pictures: [spots, slopes, { ...spots, use: "data" }] });
  const [asBlocks, asTexels] = [await readPressed(file, { blocks: true }), await readPressed(file)];
  const formats = ({ pictures: all }) => all.map(({ format }) => format);
  assert.deepEqual(formats(asBlocks), ["bc7-rgba-unorm-srgb", "bc5-rg-unorm", "bc7-rgba-unorm"]);
  assert.deepEqual(formats(asTexels), ["rgba8unorm-srgb", "rgba8unorm", "rgba8unorm"]);
  const { levels } = asBlocks.pictures[0];
  assert.deepEqual(levels.map(({ width }) => width), [64, 32, 16, 8, 4, 2, 1]);
  assert.deepEqual(levels.map(({ bytes }) => bytes.length), [4096, 1024, 256, 64, 16, 16, 16]);
  assert.deepEqual([levels[0].bytesPerRow, levels[0].rows], [256, 16]);
  const [color, normal, data] = asTexels.pictures.map((picture) => picture.levels[0].bytes);
  assert.ok(off(spots.texels, color, 3) < 2, `colours are off by ${off(spots.texels, color, 3)}`);
  assert.ok(off(spots.texels, data, 3) < 2);
  assert.ok(off(slopes.texels, normal, 3) < 3, `normals are off by ${off(slopes.texels, normal, 3)}`);
  assert.deepEqual((await pressPicture(spots)).levels[0].bytes, levels[0].bytes);
});

async function levelsFrom(picture) {
  const { pictures: [{ levels }] } = await readPressed(await pressModel({ pictures: [picture] }));
  return levels;
}

test("smaller levels add up light, and forget colours that nobody sees", async () => {
  const texels = Uint8Array.from({ length: 64 }, (_, at) => {
    const isWhite = (at >> 2) % 2 === 0;
    // White that is seen beside black that is seen, and in the lower half red beside green that is clear.
    if (at < 32) return at % 4 === 3 ? 255 : isWhite ? 255 : 0;
    return isWhite ? [255, 0, 0, 255][at % 4] : [0, 255, 0, 0][at % 4];
  });
  const levels = await levelsFrom({ texels, width: 4, height: 4 });
  const [, half] = levels;
  const [grey, , red] = [0, 4, 8].map((at) => [...half.bytes.subarray(at, at + 4)]);
  // The mean of light is 188 in sRGB. That of the numbers would be 128.
  assert.ok(Math.abs(grey[0] - 188) < 4 && grey[3] > 250, `${grey}`);
  assert.ok(red[0] > 245 && red[1] < 10 && Math.abs(red[3] - 128) < 4, `${red}`);
});

test("sides need not be powers of two", async () => {
  const texels = new Uint8Array(4 * 20 * 12).fill(77);
  const levels = await levelsFrom({ texels, width: 20, height: 12, use: "data" });
  assert.deepEqual(levels.map(({ width, height }) => [width, height]), [[20, 12], [10, 6], [5, 3], [2, 1], [1, 1]]);
  for (const { bytes } of levels) assert.ok(bytes.every((value) => Math.abs(value - 77) <= 1));
});

/** A PNG whose rows are all written with the same filter. */
function png({ width, height, bits = 8, kind = 6, rows, others = [] }) {
  const chunk = (name, bytes) => {
    const own = Buffer.concat([Buffer.from(name), bytes]);
    const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(bytes.length);
    check.writeUInt32BE(crc32(own));
    return Buffer.concat([length, own, check]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([bits, kind], 8);
  const packed = deflateSync(Buffer.from(rows.flat()));
  const chunks = [chunk("IHDR", head), ...others.map(([name, bytes]) => chunk(name, Buffer.from(bytes)))];
  const end = [chunk("IDAT", packed), chunk("IEND", Buffer.alloc(0))];
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), ...chunks, ...end]);
}

test("PNGs are read, with every filter and every kind of texel", () => {
  // One row for each filter: as it is, from the left, from above, from both, and from the nearest of three.
  const rows = [[0, 10, 20, 30, 40], [1, 1, 1, 1, 1], [2, 1, 1, 1, 1], [3, 5, 5, 5, 5], [4, 1, 2, 3, 4]];
  const { texels } = readPng(png({ width: 4, height: 5, kind: 0, rows }));
  const greys = [...texels].filter((_, at) => at % 4 === 0);
  assert.deepEqual(greys.slice(0, 12), [10, 20, 30, 40, 1, 2, 3, 4, 2, 3, 4, 5]);
  assert.deepEqual(greys.slice(12), [6, 9, 11, 13, 7, 11, 14, 18]);
  const small = readPng(png({ width: 4, height: 1, bits: 2, kind: 0, rows: [[0, 0b00011011]] }));
  assert.deepEqual([...small.texels].filter((_, at) => at % 4 === 0), [0, 85, 170, 255]);
  const others = [["PLTE", [1, 2, 3, 4, 5, 6]], ["tRNS", [9]]];
  const palette = readPng(png({ width: 2, height: 1, bits: 1, kind: 3, rows: [[0, 0b01000000]], others }));
  assert.deepEqual([...palette.texels], [1, 2, 3, 9, 4, 5, 6, 255]);
  const wide = readPng(png({ width: 1, height: 1, bits: 16, kind: 4, rows: [[0, 200, 7, 100, 7]] }));
  assert.deepEqual([...wide.texels], [200, 200, 200, 100]);
});

const rowsOf = ({ texels, width, height }) =>
  Array.from({ length: height }, (_, y) => [0, ...texels.subarray(4 * width * y, 4 * width * (y + 1))]);

test("a GLB is read, pressed and read again", async () => {
  const [spots, slopes] = pictures(16);
  const images = [spots, slopes].map((picture) => png({ width: 16, height: 16, rows: rowsOf(picture) }));
  const [one, two] = [{ name: "ball", material: 0, ...ball(12) }, { name: "land", ...land(20) }];
  const bytes = glb({
    meshes: [one, two],
    images,
    textures: [{ source: 0 }, { source: 1 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1 } }],
    nodes: [
      { translation: [1, 2, 3], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [2, 2, 2], children: [1] },
      { name: "ball", mesh: 0, translation: [5, 0, 0] },
      { mesh: 1 },
    ],
    skins: [{}],
  });
  const { model, missing } = await modelFrom(bytes);
  assert.deepEqual(missing, ["skins"]);
  const back = await readPressed(await pressModel(model));
  const step = 2 ** Math.floor(Math.log2(longest(two) / STEPS));
  [one, two].forEach((mesh, index) => compare(mesh, back.meshes[index], step));
  assert.deepEqual(back.meshes.map(({ name, material }) => [name, material]), [["ball", 0], ["land", null]]);
  assert.deepEqual(back.pictures.map(({ use }) => use), ["color", "normal"]);
  assert.equal(back.materials[0].normalTexture.index, 1);
  assert.deepEqual(back.nodes.map(({ name, meshes }) => [name, meshes]), [["ball", [0]], ["", [1]]]);
  // Five to the right on a table that was turned a quarter to the left and is twice as large: ten up from its place.
  assert.deepEqual(back.nodes[0].matrix.slice(12, 15).map((value) => Math.round(value * 1e6) / 1e6), [1, 12, 3]);
});

test("a GLB that cannot be read says why", async () => {
  const other = glb({ meshes: [ball(4)], extensionsRequired: ["KHR_draco_mesh_compression"] });
  await assert.rejects(modelFrom(other), /needs KHR_draco/);
  await assert.rejects(modelFrom(Buffer.from("{}".padEnd(20))), /not a GLB/);
});

test("the core tells of nobody, and is as small as it can be", () => {
  const wasm = Buffer.from(core, "base64");
  assert.deepEqual(new Search(ownerOf(import.meta.dirname)).file("core.wasm", wasm), []);
  assert.deepEqual(bare(wasm), wasm);
});

/** A worker that answers after `isThere` says that it has arrived. */
function workersWith(isThere) {
  let count = 0;
  const begin = () => {
    count += 1;
    const own = { number: count, terminate() {} };
    own.postMessage = ({ of }) => setTimeout(() => own.answer(of));
    own.answer = (of) => {
      const data = of === "bad" ? { failed: "no" } : { result: `worker ${of}` };
      if (isThere(own.number)) own.onmessage({ data });
      else own.onerror({ message: "400" });
    };
    return own;
  };
  return { begin, count: () => count };
}

const page = { do: async (of) => (of === "bad" ? Promise.reject(new Error("bad work")) : [`page ${of}`, []]) };

test("work is done beside the page, even if a worker only arrives the third time", async (t) => {
  t.mock.method(console, "log", () => {});
  const crew = workersWith((number) => number > 2);
  const helpers = new Helpers(page, crew.begin, { count: 1, pauses: [1, 1, 1] });
  const answers = await Promise.all([1, 2, 3].map((of) => helpers.asks("do", of)));
  assert.deepEqual(answers, ["worker 1", "worker 2", "worker 3"]);
  assert.equal(crew.count(), 3);
  await assert.rejects(helpers.asks("do", "bad"), /bad work/);
  helpers.leave();
});

test("the page does the work where no worker comes", async (t) => {
  t.mock.method(console, "log", () => {});
  const never = new Helpers(page, workersWith(() => false).begin, { count: 2, pauses: [1] });
  assert.deepEqual(await Promise.all([1, 2, 3].map((of) => never.asks("do", of))), ["page 1", "page 2", "page 3"]);
  const nowhere = new Helpers(page, () => new globalThis.NoWorker());
  assert.equal(await nowhere.asks("do", 1), "page 1");
  assert.ok(never.isAlone && nowhere.isAlone);
});

test("a head keeps its places", async () => {
  const file = await pressModel({ meshes: [{ name: "ä", ...ball(4) }], nodes: [{ meshes: [0] }] });
  const [mesh] = opened(file).meshes;
  assert.equal(mesh.name, "ä");
  assert.equal(mesh.part.length + mesh.part.byteOffset, file.byteOffset + file.length);
});
