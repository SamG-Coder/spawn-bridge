// Putting together shaders of Spawn's form, and finding what Spawn refuses in them.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fields, overPart, overPixels, placed, shape } from "../../testing/card/entry.js";
import { fits } from "../../testing/card/fits.js";
import { link, parse, pool } from "../../testing/card/link.js";
import { files } from "../pages/card/files.js";

const FILE = `
enable subgroups;
// a comment with fn wrong() {}
struct aThing { x: f32, y: array<vec4f, 4> }
var<storage, read> aList: array<aThing>;
var<storage, read_write> aOut: array<u32>;
var<uniform> aOne: aThing;
var<workgroup> aCount: atomic<u32>;
const aN = array<f32, 2>(1.0, 2.0);
fn aUse(i: u32) -> f32 { if (i > 1u) { return aN[0]; } return aList[i].x + textureLoad(aPicture, vec2u(0), 0).x; }
@compute @workgroup_size(8, 8)
fn aGo(@builtin(global_invocation_id) id: vec3u) { aOut[id.x] = u32(aUse(id.x)); }
fn aUnused() -> f32 { return aOne.x; }
`;
const nothing = { enables: new Set(), textures: {}, samplers: {} };

test("declarations are found with their kinds and names", () => {
  const { found, enables } = parse(FILE);
  const names = ["aThing", "aList", "aOut", "aOne", "aCount", "aN", "aUse", "aGo", "aUnused"];
  assert.deepEqual(found.map((it) => it.name), names);
  assert.deepEqual(enables, ["enable subgroups;"]);
  assert.equal(found[2].access, "read_write");
  assert.equal(found[7].stage, "compute");
});

test("a shader holds only what its entry point reaches", () => {
  const textures = { aPicture: { format: "rg32uint" } };
  const samplers = { repeatSampler: "sampler" };
  const { code, bindings } = link({ entries: ["aGo"], ...pool({ "a.js": FILE }), textures, samplers });
  assert.ok(!code.includes("aUnused") && !code.includes("aOne") && !code.includes("subgroups"));
  const bound = bindings.map((it) => `${it.kind} ${it.name}${it.writes ? " writes" : ""}`).sort();
  assert.deepEqual(bound, ["buffer aList", "buffer aOut writes", "texture aPicture"]);
  assert.match(code, /@binding\(0\) var aPicture: texture_2d<u32>;/);
});

test("a buffer is written only by the passes of the file that says so", () => {
  const { names, homes } = pool({
    "a.js": "var<storage, read_write> b: array<u32>; @compute @workgroup_size(1) fn fill() { b[0] = 1u; }",
    "b.js": "var<storage, read> b: array<u32>; fn ask() -> u32 { return b[0]; }",
  });
  const share = { ...nothing, names };
  assert.equal(link({ entries: ["fill"], own: homes.get("a.js"), ...share }).bindings[0].writes, true);
  assert.equal(link({ entries: ["ask"], own: homes.get("b.js"), ...share }).bindings[0].writes, false);
});

test("a field with the name of a texture does not ask for it", () => {
  const given = "struct aGiven { aX: vec4f }\nfn aGive() -> aGiven { var g: aGiven; g.aX = vec4f(1.0); return g; }";
  const { bindings } = link({ ...nothing, entries: ["aGive"], ...pool({ "a.js": given }), textures: { aX: {} } });
  assert.equal(bindings.length, 0);
});

const declared = (text) => parse(text).found[0];

test("the fields of a struct and the shape of a function are read", () => {
  const output = declared("struct VertexOutput { @builtin(position) to: vec4f, uv: vec2f, m: mat2x2<f32>, who: u32 }");
  assert.deepEqual(fields(output).map((it) => it.type), ["vec4f", "vec2f", "mat2x2<f32>", "u32"]);
  assert.match(placed(output), /@location\(0\) {2}uv: vec2f/);
  assert.match(placed(output), /@location\(2\) {2}@interpolate\(flat, either\) who: u32/);
  assert.deepEqual(shape(declared("fn a(x: vec2<f32>, y: array<vec4f, 2>) -> vec4f { return y[0]; }")).gives, "vec4f");
});

test("the results of a function go to the targets of their names", () => {
  const structs = () => declared("struct aBoth { far: vec4f, near: vec2f }");
  const targets = [{ name: "near", format: "rg16float" }, { name: "far", format: "rgba16float" }];
  const code = overPixels(declared("fn aPaint(p: Pixel) -> aBoth { var it: aBoth; return it; }"), targets, structs);
  assert.match(code, /struct EntryOut \{ @location\(1\) far: vec4f, @location\(0\) near: vec2f \}/);
  const vertex = declared("fn vertex(v: VertexInput, k: Thing) -> VertexOutput { return VertexOutput(vec4f(0.0)); }");
  const keeps = declared("fn keep(c: VertexOutput) -> bool { return true; }");
  assert.match(overPart(vertex, keeps, targets, () => undefined), /if \(!keep\(c\)\) \{ discard; \}/);
});

const lone = (more, name = "a.js") => fits({ [name]: more }).wrong.join("\n");

test("files that Spawn takes pass", () => {
  assert.deepEqual(fits(files), { wrong: [], most: { count: 1, label: "sums" } });
});

test("a name that is there twice is found", () => {
  const shader = "fn aX() {}";
  assert.match(fits({ "a.js": { shader }, "b.js": { shader } }).wrong[0], /a\.js and in b\.js/);
  const buffers = { aB: new Uint32Array(0) };
  assert.match(fits({ "a.js": { buffers }, "b.js": { buffers } }).wrong[0], /aB of b\.js is there twice/);
});

test("too many storage buffers are found, and uniforms do not count", () => {
  const all = Array.from({ length: 9 }, (_, i) => `aB${i}`);
  const file = (names) => ({
    textures: { aT: { size: [4, 4] } },
    passes: [{ label: "sums", shader: "aSum", target: "aT" }],
    shader: `var<uniform> aU: vec4f; ${names.map((it) => `var<storage, read> ${it}: array<f32>;`).join("\n")}
      fn aSum(p: Pixel) -> vec4f { return aU + ${names.map((it) => `${it}[0]`).join(" + ")}; }`,
  });
  assert.equal(lone(file(all.slice(1))), "");
  assert.match(lone(file(all)), /sums has 9 storage buffers: aB0, /);
});

test("targets with too many bytes are found, and textures that cannot be bound", () => {
  const passes = [{ label: "far", shader: "aFar", target: ["aA", "aB", "aC"] }];
  const wide = { size: [4, 4], format: "rgba32uint" };
  const shader = `struct aAll { aA: vec4u, aB: vec4u, aC: vec4u }
    fn aFar(p: Pixel) -> aAll { var it: aAll; return it; }`;
  assert.match(lone({ passes, shader, textures: { aA: wide, aB: wide, aC: wide } }), /48 bytes a pixel, 32 may be/);
  const reads = {
    textures: { aA: { size: [4, 4], format: "r32float" }, aB: { size: [4, 4] } },
    passes: [{ label: "reads", shader: "aRead", target: "aB" }],
    shader: "fn aRead(p: Pixel) -> vec4f { return textureLoad(aA, p.px, 0); }",
  };
  assert.match(lone(reads), /reads reads aA, and Spawn cannot bind r32float/);
  assert.match(lone({ textures: { aS: { source: new Uint8Array(1), size: [2, 2] } } }), /1 numbers for 4 texels/);
  assert.equal(lone({ textures: { aS: { source: new Uint8Array(0), size: [2, 2] } } }), "");
});

test("passes that wait for each other are found, but not one that reads its own target", () => {
  const pass = (name) => ({ label: name, shader: `a${name}`, target: `aT${name}` });
  const file = (one, two) => ({
    textures: { aTA: { size: [4, 4] }, aTB: { size: [4, 4] } },
    passes: [pass("A"), pass("B")],
    shader: `fn aA(p: Pixel) -> vec4f { return textureLoad(${one}, p.px, 0); }
      fn aB(p: Pixel) -> vec4f { return textureLoad(${two}, p.px, 0); }`,
  });
  assert.match(lone(file("aTB", "aTA")), /passes wait for each other: A, B/);
  assert.equal(lone(file("aTA", "aTA")), "");
});

test("a pass that nobody has a function for is found", () => {
  assert.match(lone({ textures: { aT: {} }, passes: [{ label: "x", shader: "aX", target: "aT" }] }), /nobody has aX/);
});
