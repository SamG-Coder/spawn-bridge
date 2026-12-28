// Puts together the WGSL of one entry point. All files share one space of names, as in Spawn's engine, so that a file
// can use whatever another one declares. Only what an entry point really reaches goes into its shader. Buffers and
// textures get their bindings here.

/** Names that may mean something in the pool. No fields: those come after a dot, or before a colon. */
const WORD = /(?<![.\w])[A-Za-z_]\w*(?!\w|\s*:)|(?<=\bcase\s+)[A-Za-z_]\w*/g;
const KINDS = new Set(["fn", "struct", "const", "alias", "var", "override"]);

/** WGSL without its comments. Lines stay where they are. */
const bare = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, (it) => it.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, "");

/** The declarations of a file: { kind, name, text, space, access, type, stage, words }. */
export function parse(source) {
  const text = bare(source);
  const found = [];
  const enables = [];
  let at = 0;
  while (at < text.length) {
    if (/[\s;]/.test(text[at])) {
      at++;
      continue;
    }
    const enable = /^(enable|requires|diagnostic)\b[^;]*;/.exec(text.slice(at, at + 200));
    if (enable) {
      enables.push(enable[0]);
      at += enable[0].length;
      continue;
    }
    const start = at;
    let depth = 0;
    // A declaration ends with the brace of its body, or with a semicolon outside of all brackets.
    for (; at < text.length; at++) {
      const sign = text[at];
      if ("({[".includes(sign)) depth++;
      if (")}]".includes(sign)) depth--;
      if (depth === 0 && (sign === ";" || sign === "}")) break;
    }
    const body = text.slice(start, ++at);
    found.push(declaration(body.replace(/;$/, "")));
  }
  return { found, enables };
}

function declaration(text) {
  const head = text.replace(/@\w+(\s*\([^()]*(\([^()]*\)[^()]*)*\))?/g, " ").trim();
  const [, kind, space, access] = /^(\w+)\s*(?:<\s*(\w+)\s*(?:,\s*(\w+)\s*)?>)?/.exec(head) ?? [];
  if (!KINDS.has(kind)) throw new Error(`this is no declaration: ${text.slice(0, 120)}`);
  const [, name, rest] = /^\w+\s*(?:<[^>]*>)?\s*(\w+)([\s\S]*)$/.exec(head);
  const type = kind === "var" ? rest.replace(/^\s*:/, "").split("=")[0].trim() : undefined;
  const stage = /@(vertex|fragment|compute)\b/.exec(text)?.[1];
  const words = new Set(text.match(WORD));
  words.delete(name);
  return { kind, name, text, space, access, type, stage, words };
}

/** Buffers may be declared in several files: written in the one that fills them, only read in the others. */
export const isBuffer = (it) => it.kind === "var" && (it.space === "uniform" || it.space === "storage");

/**
 * All declarations by their names, and for each file the buffers that it declares itself: those count for its own
 * passes. Everywhere else a buffer is only read. Any other name that comes twice is a mistake: Spawn takes one of the
 * two without a word.
 */
export function pool(files) {
  const names = new Map();
  const homes = new Map();
  const enables = new Set();
  for (const [file, source] of Object.entries(files)) {
    const { found, enables: more } = parse(source);
    more.forEach((it) => enables.add(it));
    homes.set(file, new Map(found.filter(isBuffer).map((it) => [it.name, it])));
    for (const it of found) {
      const other = names.get(it.name);
      if (other && !(isBuffer(it) && isBuffer(other))) {
        throw new Error(`${it.name} is declared in ${other.file} and in ${file}`);
      }
      if (!other || it.access !== "read_write") names.set(it.name, { ...it, file });
    }
  }
  return { names, homes, enables };
}

/** Everything that some words reach. `own` are declarations that count before those of the pool. */
export function reach(words, names, own = new Map()) {
  const seen = new Set();
  const list = [];
  const look = (word) => {
    if (seen.has(word)) return;
    seen.add(word);
    const it = own.get(word) ?? names.get(word);
    if (!it) return;
    it.words.forEach(look);
    list.push(it);
  };
  words.forEach(look);
  return { list, seen };
}

const isDepth = (format) => format.startsWith("depth");
const isWhole = (format) => /uint$/.test(format);

/** How a texture is declared in WGSL. */
export function textureType({ format = "rgba8unorm", dimension }) {
  const shape = dimension === "2d-array" ? "2d_array" : dimension === "3d" ? "3d" : "2d";
  if (isDepth(format)) return `texture_depth_${shape}`;
  return `texture_${shape}<${isWhole(format) ? "u32" : "f32"}>`;
}

/**
 * The shader for some entry points: { code, bindings }. A binding is { name, kind: "buffer" | "texture" | "sampler",
 * writes }. `extra` is WGSL that only this shader has.
 */
export function link({ entries, extra = "", own = new Map(), names, enables, textures, samplers }) {
  const start = new Set([...entries, ...(bare(extra).match(WORD) ?? [])]);
  const { list, seen } = reach(start, names, own);
  const lines = [...enables].filter((it) => isNeeded(it, list));
  const bindings = [];
  const bind = (kind, name, text, writes = false) => {
    lines.push(`@group(0) @binding(${bindings.length}) ${text};`);
    bindings.push({ name, kind, writes });
  };
  for (const name of Object.keys(textures)) {
    if (seen.has(name)) bind("texture", name, `var ${name}: ${textureType(textures[name])}`);
  }
  for (const name of Object.keys(samplers)) {
    if (seen.has(name)) bind("sampler", name, `var ${name}: ${samplers[name]}`);
  }
  for (const it of list) {
    if (isBuffer(it)) {
      bind("buffer", it.name, it.text, it.access === "read_write");
    } else {
      lines.push(it.kind === "fn" || it.kind === "struct" ? it.text : `${it.text};`);
    }
  }
  return { code: `${lines.join("\n")}\n${extra}`, bindings };
}

/** Subgroups and half precision are only asked for by shaders that use them. */
function isNeeded(enable, list) {
  if (/subgroups/.test(enable)) return list.some((it) => /\bsubgroup|quad(Swap|Broadcast)/.test(it.text));
  if (/f16/.test(enable)) return list.some((it) => /\bf16\b|\bvec\dh\b/.test(it.text));
  return true;
}
