// The typeface, twice: once for light letters and once for dark ones.
//
// Browsers draw light letters a little bolder than their outline, because they look thinner than dark ones. Spawn
// always draws letters in white and colours them later, so dark words would come out too bold. Letters that are made of
// coloured layers are drawn exactly along their outline, whatever their colour: so dark words are set in a copy of the
// typeface that says of every letter that it is such a layer.

import { rgbOf } from "../style/colors.js";
import { remembering } from "../style/remembered.js";

/** Below this brightness, from 0 to 1, words count as dark. */
const DARK = 0.5;

/** The name of the copy for a name in the style sheet. */
const inkName = (family) => `${family} Ink`;

/** Every family that has a copy. */
const families = new Set();

/** Loads a typeface of the style sheet and its copy for dark words. */
export async function load({ "font-family": name, src, "font-weight": weight = "400", "font-style": style }, fetch) {
  const family = name.replace(/["']/g, "");
  const [, address] = /url\(["']?([^"')]+)["']?\)/.exec(src);
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`the typeface ${address} is not there`);
  const file = await answer.arrayBuffer();
  const [low, high = low] = weight.split(" ");
  const details = { weight: `${low} ${high}`, style: style ?? "normal" };
  const faces = [new FontFace(family, file, details)];
  if (hasPlainTables(file)) {
    faces.push(new FontFace(inkName(family), withLayers(file), details));
    families.add(family);
  }
  for (const face of faces) document.fonts.add(await face.load());
}

/** Whether a file is TrueType or OpenType. The packed kinds, WOFF and WOFF2, show dark words a little too bold. */
const hasPlainTables = (file) => [0x00010000, 0x4f54544f, 0x74727565].includes(new DataView(file).getUint32(0));

/** The families a look asks for, with the right copy for the colour of its words. */
export function inkFamily(look) {
  const wanted = look.fontFamily;
  if (!isDark(look.color)) return wanted;
  return wanted.replace(/^\s*(?:"([^"]+)"|'([^']+)'|([\w-]+))/, (whole, double, single, plain) => {
    const family = double ?? single ?? plain;
    return families.has(family) ? `"${inkName(family)}"` : whole;
  });
}

/** Whether a colour is closer to black than to white. */
const isDark = remembering((color) => {
  const [red, green, blue] = rgbOf(color);
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < DARK;
});

/** A copy of a TrueType file in which every glyph is a coloured layer of itself, in the colour of the words. */
function withLayers(file) {
  const tables = readTables(file);
  const count = view(tables.find(({ tag }) => tag === "maxp").bytes).getUint16(4);
  tables.push({ tag: "COLR", bytes: layers(count) }, { tag: "CPAL", bytes: palette() });
  return writeTables(new DataView(file).getUint32(0), tables);
}

/** The table that says which layers a glyph has: one for each, which is the glyph itself. */
function layers(count) {
  const HEAD = 14;
  const [GLYPH, LAYER] = [6, 4];
  const WORDS_COLOR = 0xffff;
  const table = new DataView(new ArrayBuffer(HEAD + count * (GLYPH + LAYER)));
  table.setUint16(2, count);
  table.setUint32(4, HEAD);
  table.setUint32(8, HEAD + count * GLYPH);
  table.setUint16(12, count);
  for (let glyph = 0; glyph < count; glyph += 1) {
    table.setUint16(HEAD + glyph * GLYPH, glyph);
    table.setUint16(HEAD + glyph * GLYPH + 2, glyph);
    table.setUint16(HEAD + glyph * GLYPH + 4, 1);
    table.setUint16(HEAD + count * GLYPH + glyph * LAYER, glyph);
    table.setUint16(HEAD + count * GLYPH + glyph * LAYER + 2, WORDS_COLOR);
  }
  return new Uint8Array(table.buffer);
}

/** A palette with a single white, which nothing uses but every file with layers must have. */
function palette() {
  const table = new DataView(new ArrayBuffer(18));
  [1, 1, 1].forEach((one, index) => table.setUint16(2 + index * 2, one));
  table.setUint32(8, 14);
  table.setUint32(14, 0xffffffff);
  return new Uint8Array(table.buffer);
}

const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Where the list of tables begins in a file, and how long each entry is. */
const LIST = 12;
const ENTRY = 16;

function readTables(file) {
  const from = new DataView(file);
  return Array.from({ length: from.getUint16(4) }, (_, index) => {
    const entry = LIST + index * ENTRY;
    const tag = String.fromCharCode(...new Uint8Array(file, entry, 4));
    return { tag, bytes: new Uint8Array(file, from.getUint32(entry + 8), from.getUint32(entry + 12)) };
  });
}

function writeTables(kind, tables) {
  tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const starts = [];
  let size = LIST + tables.length * ENTRY;
  for (const { bytes } of tables) {
    starts.push(size);
    size += Math.ceil(bytes.length / 4) * 4;
  }
  const file = new Uint8Array(size);
  const to = view(file);
  const power = Math.floor(Math.log2(tables.length));
  to.setUint32(0, kind);
  to.setUint16(4, tables.length);
  to.setUint16(6, ENTRY << power);
  to.setUint16(8, power);
  to.setUint16(10, tables.length * ENTRY - (ENTRY << power));
  tables.forEach(({ tag, bytes }, index) => {
    const entry = LIST + index * ENTRY;
    file.set(bytes, starts[index]);
    [...tag].forEach((letter, at) => to.setUint8(entry + at, letter.charCodeAt(0)));
    to.setUint32(entry + 4, checksum(to, starts[index], bytes.length));
    to.setUint32(entry + 8, starts[index]);
    to.setUint32(entry + 12, bytes.length);
  });
  return file.buffer;
}

function checksum(from, start, length) {
  let sum = 0;
  for (let at = 0; at < length; at += 4) sum = (sum + from.getUint32(start + at)) >>> 0;
  return sum;
}
