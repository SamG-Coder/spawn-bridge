// Looks for what Spawn refuses in files with passes and shaders, without a card and without Spawn. Spawn says little of
// it: a pass that it cannot run is left out, for good. The figures were measured there in December 2026.

import { gather, partsOf, SAMPLERS, listOf } from "./gather.js";
import { link, parse } from "./link.js";
import { grown } from "./store.js";

/** What a shader may have: storage buffers of its own, and bytes for each pixel of all its targets. */
const BUFFERS = 8;
const BYTES = 32;
/** Bytes that a target counts for, by the rules of WebGPU. */
const COUNTED = {
  ...{ r8unorm: 1, rg8unorm: 2, rgba8unorm: 8, bgra8unorm: 8, "rgba8unorm-srgb": 8, "bgra8unorm-srgb": 8 },
  ...{ r16float: 2, rg16float: 4, rgba16float: 8, rgba16uint: 8, rg11b10ufloat: 8, rgb10a2unorm: 8 },
  ...{ r32uint: 4, r32float: 4, rg32uint: 8, rg32float: 8, rgba32uint: 16, rgba32float: 16, depth32float: 0 },
};
/** Spawn binds textures of floats as such that can be filtered. These cannot, so whatever reads one is never drawn. */
const UNFILTERED = ["r32float", "rg32float", "rgba32float"];
const isWhole = (format) => /[us]int$/.test(format);
const isCompressed = (format) => /^(bc|etc|eac|astc)/.test(format);

/** Gives scripts of a game what they know on Spawn, as far as they need it to be loaded in Node.js. */
export function feign({ size = [1280, 720] } = {}) {
  const nothing = () => {};
  globalThis.on ??= nothing;
  globalThis.canvas ??= { width: size[0], height: size[1], making: 0 };
  globalThis.gpu ??= {
    ...{ features: new Set(), limits: {}, writeBuffer: nothing, writeTexture: nothing },
    readBuffer: async (array) => array,
  };
}

/**
 * Looks through files, { "name.js": module }. Returns what is `wrong`, in words, and the shader with the `most` storage
 * buffers: { count, label }.
 */
export function fits(files) {
  let found;
  try {
    found = gather(files);
  } catch (error) {
    return { wrong: [error.message], most: { count: 0, label: "" } };
  }
  const wrong = Object.entries(found.textures).flatMap(([name, it]) => troublesOf(name, it));
  const shaders = found.passes.flatMap((pass) => shadersOf(pass, found, wrong));
  const most = { count: 0, label: "" };
  for (const { label, buffers, reads } of shaders) {
    if (buffers.length > most.count) Object.assign(most, { count: buffers.length, label });
    if (buffers.length > BUFFERS) wrong.push(`${label} has ${buffers.length} storage buffers: ${buffers.join(", ")}`);
    for (const name of reads) {
      const { format } = found.textures[name] ?? {};
      if (UNFILTERED.includes(format)) wrong.push(`${label} reads ${name}, and Spawn cannot bind ${format}`);
    }
  }
  for (const { label, target } of found.passes) {
    const bytes = listOf(target).map((name) => COUNTED[found.textures[name]?.format ?? "rgba8unorm"] ?? 0);
    const sum = bytes.reduce((a, b) => a + b, 0);
    if (sum <= BYTES || target === "display") continue;
    wrong.push(`${label} has targets of ${sum} bytes a pixel, ${BYTES} may be`);
  }
  wrong.push(...circlesOf(found.passes, shaders).map((it) => `passes wait for each other: ${it.join(", ")}`));
  return { wrong: [...new Set(wrong)], most };
}

function troublesOf(name, { source, size, format = "rgba8unorm" }) {
  const wrong = [];
  // An empty source is filled by scripts, once the card has told what it can do.
  if (isCompressed(format)) wrong.push(`${name} is declared as ${format}: set that in on("gpu"), if the card has it`);
  if (source && (isWhole(format) || UNFILTERED.includes(format))) {
    wrong.push(`${name} has a source and the format ${format}: put such numbers into a buffer`);
  }
  if (!ArrayBuffer.isView(source) || source.byteLength === 0) return wrong;
  const texels = listOf(grown(size)).reduce((a, b) => a * b, 1);
  if (source.length < texels) {
    wrong.push(`${name} has ${source.length} numbers for ${texels} texels: Spawn would wait for the others`);
  }
  return wrong;
}

/** The shaders of a pass: { label, pass, buffers, reads, writes }. */
function shadersOf(pass, { parts, pool, textures }, wrong) {
  const { names, homes, enables } = pool;
  const isDisplay = pass.target === "display";
  const fn = isDisplay ? undefined : names.get(pass.shader);
  const drawn = pass.target === undefined ? [] : partsOf(pass, parts);
  if (!fn && drawn.length === 0) wrong.push(`${pass.label}: nobody has ${pass.shader}`);
  const ways = drawn.map(({ part, name }) => [`${pass.label} of ${part.file}`, [name, "vertex"], part.own]);
  if (fn) ways.unshift([pass.label, [pass.shader], homes.get(fn.file)]);
  return ways.map(([label, entries, own]) => {
    const { code, bindings } = link({ entries, own, names, enables, textures, samplers: SAMPLERS });
    if (/\btextureStore\b/.test(code)) wrong.push(`${label} uses textureStore, which Spawn has not taken so far`);
    const storage = new Set(parse(code).found.filter((it) => it.space === "storage").map((it) => it.name));
    const of = (test) => bindings.filter(test).map((it) => it.name);
    return {
      ...{ label, pass, buffers: of((it) => storage.has(it.name)), reads: of((it) => !it.writes) },
      writes: [...of((it) => it.writes), ...(isDisplay ? [] : listOf(pass.target))],
    };
  });
}

/** Spawn orders passes by what they read and write. One that reads its own target finds there what it left. */
function circlesOf(passes, shaders) {
  const of = (pass, kind) => new Set(shaders.filter((it) => it.pass === pass).flatMap((it) => it[kind]));
  const known = passes.map((pass) => ({ label: pass.label, reads: of(pass, "reads"), writes: of(pass, "writes") }));
  const feeds = (other, it) => [...other.writes].some((name) => it.reads.has(name) && !it.writes.has(name));
  const after = (it) => known.filter((other) => other !== it && feeds(other, it));
  const before = new Map(known.map((it) => [it, after(it)]));
  const reach = (from) => {
    const seen = new Set();
    const waiting = [...before.get(from)];
    while (waiting.length > 0) {
      const it = waiting.pop();
      if (seen.has(it)) continue;
      seen.add(it);
      waiting.push(...before.get(it));
    }
    return seen;
  };
  const reached = new Map(known.map((it) => [it, reach(it)]));
  const told = new Set();
  return known.flatMap((it) => {
    if (told.has(it) || !reached.get(it).has(it)) return [];
    const circle = known.filter((other) => reached.get(it).has(other) && reached.get(other).has(it));
    circle.forEach((other) => told.add(other));
    return [circle.map(({ label }) => label)];
  });
}
