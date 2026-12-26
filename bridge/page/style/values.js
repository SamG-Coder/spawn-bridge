// Works out what values come to: variables, units and sums. Spawn's boxes only have to understand pixels and percent.

import { remembering } from "./remembered.js";
import { calculate, written } from "./sums.js";

/** A number with its unit. */
const NUMBER = /([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)/;
/** A name, which a bracket may follow. */
const NAME = /(--[\w-]+|[a-z_-][\w-]*)(\()?/;
const STRING = /"[^"]*"|'[^']*'/;
const TOKEN = new RegExp([/\s+/, NUMBER, NAME, STRING, /#\w+/, /./].map(({ source }) => source).join("|"), "giy");
const SUMS = new Set(["calc", "min", "max", "clamp", "round", "mod"]);

/**
 * Reads a value once, so that it can be worked out any number of times. The result is a list of parts:
 * plain text, `{ value, unit }`, `{ name, inside }` for functions and `{ variable, otherwise }`.
 */
export const compile = remembering((text) => readParts(tokens(text)));

function tokens(text) {
  const list = [];
  TOKEN.lastIndex = 0;
  for (let token = TOKEN.exec(text); token; token = TOKEN.exec(text)) list.push(token);
  return list.reverse();
}

/** Takes tokens from the end of `rest` up to the bracket that closes the ones we are in. */
function readParts(rest) {
  const parts = [];
  while (rest.length > 0) {
    const [text, number, unit, name, bracket] = rest.pop();
    if (text === ")") return parts;
    if (number !== undefined) parts.push({ value: Number(number), unit: unit.toLowerCase() });
    else if (name === "url") parts.push(`url(${readUrl(rest)})`);
    else if (name === "var" && bracket) parts.push(readVariable(rest));
    else if (bracket) parts.push({ name, inside: readParts(rest) });
    else if (text === "(") parts.push({ name: "", inside: readParts(rest) });
    else parts.push(/^\s/.test(text) ? " " : text);
  }
  return parts;
}

function readUrl(rest) {
  let address = "";
  for (;;) {
    const [text] = rest.pop();
    if (text === ")") return address;
    address += text;
  }
}

function readVariable(rest) {
  const inside = readParts(rest);
  const comma = inside.indexOf(",");
  const variable = inside.find((part) => typeof part === "string" && part.startsWith("--"));
  return { variable, otherwise: comma < 0 ? null : inside.slice(comma + 1) };
}

/** The names of all variables a value asks for itself. */
export function asksFor(parts, names = new Set()) {
  for (const part of parts) {
    if (part.variable) names.add(part.variable);
    asksFor(part.inside ?? part.otherwise ?? [], names);
  }
  return names;
}

/**
 * Puts variables into a value and leaves everything else as it was written, which is all that happens to the value of a
 * custom property. Returns null if a variable is missing.
 */
export function substitute(parts, variables) {
  let text = "";
  for (const part of parts) {
    let piece = part;
    if (part.variable) {
      piece = variables[part.variable] ?? (part.otherwise && substitute(part.otherwise, variables));
      if (piece === null || piece === undefined) return null;
    } else if (part.inside) {
      const inside = substitute(part.inside, variables);
      if (inside === null) return null;
      piece = `${part.name}(${inside})`;
    } else if (part.unit !== undefined) piece = `${part.value}${part.unit}`;
    text += piece;
  }
  return text.trim();
}

/**
 * Works out a value. `measure` knows how many pixels each unit has and what the variables are. Returns null if a
 * variable is missing.
 */
export function resolve(parts, measure) {
  let text = "";
  for (const part of parts) {
    const piece = resolvePart(part, measure);
    if (piece === null) return null;
    text += piece;
  }
  return text;
}

function resolvePart(part, measure) {
  if (typeof part === "string") return part;
  if (part.unit !== undefined) return written(measured(part, measure));
  if (part.variable) {
    const inside = partsOf(part, measure);
    return inside && resolve(inside, measure);
  }
  if (part.name === "" || SUMS.has(part.name)) {
    const sum = quantity(part, measure);
    return sum && written(sum);
  }
  const inside = resolve(part.inside, measure);
  return inside === null ? null : `${part.name}(${inside})`;
}

/** What stands for a variable: its value, or what the style sheet says to use otherwise. */
function partsOf({ variable, otherwise }, measure) {
  const value = measure.variables[variable];
  return value === undefined || value === null ? otherwise : compile(String(value));
}

/** The amount a single part of a sum comes to: an object from units to numbers. Null if a variable is missing. */
export function quantity(part, measure) {
  if (part.unit !== undefined) return measured(part, measure);
  if (part.variable) {
    const inside = partsOf(part, measure);
    return inside && calculate("calc", inside, (one) => quantity(one, measure));
  }
  return calculate(part.name || "calc", part.inside, (one) => quantity(one, measure));
}

/** Lengths in pixels, everything else in its own unit. */
function measured({ value, unit }, measure) {
  const pixels = measure.units[unit];
  return pixels === undefined ? { [unit]: value } : { px: value * pixels };
}
