// Takes files in Spawn's form apart: their passes, their parts (whatever is drawn with corners of its own), and one
// space of names for all of their WGSL. Both the plain card and the search for what Spawn refuses begin here.

import { isBuffer, parse, pool } from "./link.js";

/** Names that every part has for itself. */
const OWN = new Set(["vertex", "fragment", "overlay", "overlayEncoded", "keep", "VertexOutput"]);
/** The samplers that every shader on Spawn can use. */
export const SAMPLERS = {
  ...{ repeatSampler: "sampler", linearSampler: "sampler", nearestSampler: "sampler" },
  shadowSampler: "sampler_comparison",
};
/** What Spawn tells every shader, as far as it is known here. `number` counts pictures and is not Spawn's. */
export const CAMERA = `
struct Camera { time: f32, dt: f32, display: vec2f, detail: f32, number: u32 }
var<uniform> camera: Camera;
`;
/** Functions that draw to the display, the one that is asked for first in front. */
export const ON_DISPLAY = ["overlayEncoded", "overlay"];

export const listOf = (value) => (value === undefined ? [] : [value].flat());

/** Takes files apart, { "name.js": module }. Returns { buffers, textures, passes, parts, pool }. */
export function gather(files) {
  const all = Object.entries(files);
  const [buffers, textures] = ["buffers", "textures"].map((kind) => once(all, kind));
  const passes = all.flatMap(([file, module]) => listOf(module.passes).map((it) => ({ ...it, file })));
  const sources = { camera: CAMERA };
  const parts = [];
  for (const [file, module] of all) {
    if (module.vertexCount === undefined) sources[file] = module.shader ?? "";
    else parts.push({ file, module, ...parse(module.shader), own: new Map() });
  }
  const names = pool(sources);
  const isPass = new Set(passes.map((it) => it.shader));
  for (const part of parts) share(part, names, isPass);
  // The engine draws parts to the display by itself, after all passes.
  if (!passes.some((it) => it.target === "display") && parts.some(isOnDisplay)) {
    passes.push({ label: "display", shader: "overlay", target: "display" });
  }
  return { buffers, textures, passes, parts, pool: names };
}

const isOnDisplay = ({ own }) => ON_DISPLAY.some((name) => own.has(name));

function once(all, kind) {
  const found = {};
  for (const [file, module] of all) {
    for (const [name, value] of Object.entries(module[kind] ?? {})) {
      if (Object.hasOwn(found, name)) throw new Error(`${name} of ${file} is there twice among the ${kind}`);
      found[name] = value;
    }
  }
  return found;
}

/**
 * A function for a pass with corners, and those that every part has, belong to their part alone. The rest of a part is
 * for everybody.
 */
function share(part, { names, homes, enables }, isPass) {
  homes.set(part.file, new Map(part.found.filter(isBuffer).map((it) => [it.name, it])));
  for (const it of part.found) {
    const isOwn = OWN.has(it.name) || (isPass.has(it.name) && !/:\s*Pixel\b/.test(it.text));
    const other = names.get(it.name);
    if (isOwn) part.own.set(it.name, it);
    else if (isBuffer(it)) {
      part.own.set(it.name, it);
      if (!other) names.set(it.name, { ...it, file: part.file });
    } else if (other) throw new Error(`${it.name} is declared in ${other.file} and in ${part.file}`);
    else names.set(it.name, { ...it, file: part.file });
  }
  part.enables.forEach((it) => enables.add(it));
}

/** The parts that a pass draws: { part, name }, by the names of their files. `name` is the function with the colour. */
export function partsOf(pass, parts) {
  const wanted = pass.target === "display" ? ON_DISPLAY : [pass.shader];
  return parts
    .map((part) => ({ part, name: wanted.find((it) => part.own.has(it)) }))
    .filter(({ name }) => name)
    .sort((a, b) => (a.part.file < b.part.file ? -1 : 1));
}
