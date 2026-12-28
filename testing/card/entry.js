// The entry points around the functions of a game's files. Spawn's engine writes such lines by itself: a file only has
// `fn vertex`, and functions that take a `Pixel` or a `VertexOutput`.

const FIELD = /((?:@\w+(?:\s*\([^()]*\))?\s*)*)(\w+)\s*:\s*([^,}]+)/g;
/** Stands for a comma inside of angle brackets, which does not end a field. */
const HIDDEN = "\u0001";

/** The fields of a struct: { name, type, marks }. */
export function fields(struct) {
  const body = struct.text.slice(struct.text.indexOf("{") + 1, struct.text.lastIndexOf("}"));
  const safe = body.replace(/<[^<>]*(<[^<>]*>)*[^<>]*>/g, (it) => it.replaceAll(",", HIDDEN));
  return [...safe.matchAll(FIELD)].map(([, marks, name, type]) => ({
    name, type: type.trim().replaceAll(HIDDEN, ","), marks: marks.trim(),
  }));
}

/** What a function takes and gives: { takes: [type], gives }. */
export function shape(fn) {
  const text = fn.text.replace(/@\w+(\s*\([^()]*\))?/g, " ");
  const [, inside, gives = ""] = /fn\s+\w+\s*\(([\s\S]*?)\)\s*(?:->\s*([^{]+))?\{/.exec(text);
  const takes = inside.split(/,(?![^<]*>)/).map((it) => it.split(":")[1]?.trim()).filter(Boolean);
  return { takes, gives: gives.trim() };
}

const colour = (format) => (/uint$/.test(format) ? "vec4u" : "vec4f");
/** A target always takes four numbers here, whatever its format keeps. */
const PADDED = {
  ...{ vec2u: "vec4u(it, 0u, 0u)", u32: "vec4u(it, 0u, 0u, 0u)" },
  ...{ vec3f: "vec4f(it, 1.0)", vec2f: "vec4f(it, 0.0, 0.0)", f32: "vec4f(it, 0.0, 0.0, 0.0)" },
};

/** How the result of a function gets to the targets of its pass. `targets` are the { name, format } of the colours. */
function outcome(fn, targets, structs) {
  const { gives } = shape(fn);
  if (gives === "bool") return { head: "", gives: "", body: (from) => `if (!${fn.name}(${from})) { discard; }` };
  const struct = structs(gives);
  const call = (from) => `let it = ${fn.name}(${from});`;
  if (!struct) {
    const body = (from) => `${call(from)} return ${PADDED[gives] ?? "it"};`;
    return { head: "", gives: `-> @location(0) ${colour(targets[0].format)}`, body };
  }
  const all = fields(struct);
  const parts = all.map(({ name, type, marks }) => {
    const place = targets.findIndex((it) => it.name === name);
    if (!marks && place < 0) throw new Error(`${fn.name} gives ${name}, which is no target of its pass`);
    return `${marks || `@location(${place})`} ${name}: ${type}`;
  });
  return {
    head: `struct EntryOut { ${parts.join(", ")} }\n`,
    gives: "-> EntryOut",
    body: (from) => `${call(from)} return EntryOut(${all.map(({ name }) => `it.${name}`).join(", ")});`,
  };
}

/** WGSL for a pass over all pixels. */
export function overPixels(fn, targets, structs) {
  const out = outcome(fn, targets, structs);
  return `${out.head}struct Pixel { uv: vec2f, px: vec2u, layer: u32 }
struct EntryCorner { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn vertexEntry(@builtin(vertex_index) i: u32) -> EntryCorner {
  let uv = vec2f(vec2u(i << 1u, i) & vec2u(2u));
  return EntryCorner(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}
@fragment fn fragmentEntry(c: EntryCorner) ${out.gives} {
  ${out.body("Pixel(c.uv, vec2u(c.at.xy), 0u)")}
}
`;
}

/** WGSL for a part of the picture with corners of its own. */
export function overPart(vertex, fn, targets, structs) {
  const out = outcome(fn, targets, structs);
  const given = ["VertexInput(i)", "Thing(0u)", "j"].slice(0, shape(vertex).takes.length).join(", ");
  return `${out.head}struct VertexInput { vertexIndex: u32 }
struct Thing { row: u32 }
@vertex fn vertexEntry(@builtin(vertex_index) i: u32, @builtin(instance_index) j: u32) -> VertexOutput {
  return vertex(${given});
}
@fragment fn fragmentEntry(c: VertexOutput) ${out.gives} { ${out.body("c")} }
`;
}

/** The struct `VertexOutput` with its places. Whole numbers cannot be blended between corners. */
export function placed(struct) {
  let place = 0;
  const lines = fields(struct).map(({ name, type, marks }) => {
    if (marks.includes("builtin")) return `${marks} ${name}: ${type}`;
    const flat = /[iu]32|\d[iu]\b/.test(type) && !marks.includes("interpolate") ? "@interpolate(flat, either) " : "";
    return `@location(${place++}) ${marks} ${flat}${name}: ${type}`;
  });
  return `struct VertexOutput { ${lines.join(", ")} }`;
}
