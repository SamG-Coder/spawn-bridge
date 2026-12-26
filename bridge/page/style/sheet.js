// Reads a style sheet.

import { parseSelectors } from "./selectors.js";
import { expanded } from "./shorthands.js";
import { splitOutside } from "./text.js";

const COMMENTS = /\/\*.*?\*\//gs;
/** Rules without anything in braces. The packer has put everything that is imported where it belongs already. */
const LONE_WORDS = /@(?:charset|import|namespace|layer)[^;{]*;/g;

/**
 * Reads the text of a style sheet into its rules, keyframes (by name), registered custom properties (by name), counter
 * styles (by name) and typefaces.
 */
export function parseSheet(text) {
  const sheet = { rules: [], keyframes: new Map(), properties: new Map(), counters: new Map(), faces: [] };
  readRules(text.replace(COMMENTS, "").replace(LONE_WORDS, ""), [], sheet);
  return sheet;
}

function readRules(text, conditions, sheet) {
  for (const [head, body] of blocks(text)) {
    const [, kind, about] = /^@([\w-]+)\s*(.*)$/s.exec(head) ?? [];
    if (!kind) addRule(head, body, conditions, sheet);
    else if (kind === "supports" || (kind === "layer" && body)) readRules(body, conditions, sheet);
    else if (kind === "media" || kind === "container") readRules(body, [...conditions, { kind, about }], sheet);
    else if (kind === "keyframes") sheet.keyframes.set(about, readKeyframes(body));
    else if (kind === "font-face") sheet.faces.push(asObject(body));
    else if (kind === "property") sheet.properties.set(about, asObject(body));
    else if (kind === "counter-style") sheet.counters.set(about, asObject(body));
  }
}

function addRule(head, body, conditions, sheet) {
  try {
    const [selectors, order] = [parseSelectors(head), sheet.rules.length];
    sheet.rules.push({ selectors, declarations: declarations(body), conditions, order });
  } catch (error) {
    // As in every browser, a rule for something unknown counts for nothing, and the others go on.
    console.warn(`left out the styles for "${head}": ${error.message}`);
  }
}

/** Frames in the order of their time, which runs from 0 to 1. */
function readKeyframes(text) {
  const frames = [];
  for (const [head, body] of blocks(text)) {
    for (const at of head.split(",").map((one) => one.trim())) {
      const offset = at === "from" ? 0 : at === "to" ? 1 : parseFloat(at) / 100;
      frames.push({ offset, declarations: declarations(body) });
    }
  }
  return frames.sort((a, b) => a.offset - b.offset);
}

/** What browsers know about the edges of the display. Here variables say it: see `browser/edges.js`. */
const EDGE = /env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,[^()]*)?\)/g;

/** Reads what is between the braces of a rule, or in a `style` attribute. */
export function declarations(text) {
  const list = [];
  for (const one of splitOutside(text, ";")) {
    const colon = one.indexOf(":");
    if (colon < 0) continue;
    const [value, important] = one.slice(colon + 1).split(/\s*!\s*important\s*$/);
    const property = one.slice(0, colon).trim();
    for (const [name, said] of expanded(property, value.trim().replace(EDGE, "var(--safe-$1, 0px)"))) {
      list.push({ property: name, value: said, important: important !== undefined });
    }
  }
  return list;
}

function asObject(text) {
  return Object.fromEntries(declarations(text).map(({ property, value }) => [property, value]));
}

/** Every `head { body }` on the outermost level. */
function* blocks(text) {
  let depth = 0;
  let quote = "";
  let start = 0;
  let open = 0;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quote) {
      if (letter === quote) quote = "";
    } else if (letter === '"' || letter === "'") quote = letter;
    else if (letter === "{") {
      if (depth === 0) open = at;
      depth += 1;
    } else if (letter === "}") {
      depth -= 1;
      if (depth > 0) continue;
      yield [text.slice(start, open).trim(), text.slice(open + 1, at)];
      start = at + 1;
    }
  }
}
