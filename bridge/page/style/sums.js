// The arithmetic of CSS. An amount is an object from units to numbers: `{ px: 12, "%": 50 }` is 12 pixels more than
// half.

import { rounded } from "./text.js";

const plain = (amount) => amount[""] ?? 0;

/** Works out `calc()`, `min()`, `max()`, `clamp()`, `round()` or `mod()`. `value` works out a single part. */
export function calculate(name, parts, value) {
  const terms = splitAtCommas(parts).map((term) => readSum(term, value));
  if (terms.includes(null)) return null;
  switch (name) {
    case "min":
      return terms.reduce((a, b) => (size(a) <= size(b) ? a : b));
    case "max":
      return terms.reduce((a, b) => (size(a) >= size(b) ? a : b));
    case "clamp":
      return calculated("max", terms[0], calculated("min", terms[1], terms[2]));
    case "round":
      return roundedDown(terms);
    case "mod":
      return each(terms[0], (number) => number - Math.floor(number / size(terms[1])) * size(terms[1]));
    default:
      return terms[0];
  }
}

function calculated(name, a, b) {
  const isFirst = name === "min" ? size(a) <= size(b) : size(a) >= size(b);
  return isFirst ? a : b;
}

/** The style sheet only ever rounds down. */
function roundedDown(terms) {
  const [amount, step] = terms.slice(-2);
  return each(amount, (number) => Math.floor(number / size(step)) * size(step));
}

function each(amount, change) {
  return Object.fromEntries(Object.entries(amount).map(([unit, number]) => [unit, change(number)]));
}

/** For comparing amounts, which only makes sense when they have the same unit. */
function size(amount) {
  return Object.values(amount)[0] ?? 0;
}

function splitAtCommas(parts) {
  const terms = [[]];
  for (const part of parts) {
    if (part === ",") terms.push([]);
    else if (part !== " ") terms.at(-1).push(part);
  }
  return terms;
}

/** Reads `a + b * c`. Names such as `down` in `round(down, …)` count as nothing. */
function readSum(parts, value) {
  let sum = {};
  let product = null;
  let sign = 1;
  let operator = "";
  for (const part of parts) {
    if (typeof part === "string") {
      if (part === "+" || part === "-") {
        sum = add(sum, product, sign);
        product = null;
        sign = part === "+" ? 1 : -1;
      } else if (part === "*" || part === "/") operator = part;
      continue;
    }
    const factor = value(part);
    if (factor === null) return null;
    if (product === null) product = factor;
    else if (operator === "*") product = multiply(product, factor);
    else if (operator === "/") product = multiply(product, { "": 1 / plain(factor) });
    else {
      // `a -b` without a space after the sign reads as two numbers side by side.
      sum = add(sum, product, sign);
      product = factor;
      sign = 1;
    }
    operator = "";
  }
  return add(sum, product, sign);
}

function add(sum, amount, sign) {
  const total = { ...sum };
  for (const unit in amount) total[unit] = (total[unit] ?? 0) + sign * amount[unit];
  return total;
}

/** One of the two is always a number without a unit. */
function multiply(a, b) {
  const [amount, times] = "" in b ? [a, plain(b)] : [b, plain(a)];
  return each(amount, (number) => number * times);
}

/** An amount the way CSS writes it. */
export function written(amount) {
  const terms = Object.entries(amount).map(([unit, number]) => `${rounded(number)}${unit}`);
  if (terms.length === 0) return "0";
  return terms.length === 1 ? terms[0] : `calc(${terms.join(" + ")})`;
}
