// Cutting up what is written in CSS.

/** Splits a text at every `mark` that is not inside brackets or quotes. */
export function splitOutside(text, mark) {
  const pieces = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quote) {
      if (letter === "\\") at += 1;
      else if (letter === quote) quote = "";
    } else if (letter === '"' || letter === "'") quote = letter;
    else if (letter === "(" || letter === "[") depth += 1;
    else if (letter === ")" || letter === "]") depth -= 1;
    else if (letter === mark && depth === 0) {
      pieces.push(text.slice(start, at));
      start = at + 1;
    }
  }
  pieces.push(text.slice(start));
  return pieces;
}

/** The words of a value, where `rgb(1 2 3)` is one word. */
export function words(text) {
  return splitOutside(text.trim().replace(/\s+/g, " "), " ").filter(Boolean);
}

/** The parts of a list that is separated by commas. */
export function listed(text) {
  return splitOutside(text, ",").map((part) => part.trim());
}

/** A number as short as the eye allows. */
export function rounded(number) {
  return Math.round(number * 1e5) / 1e5;
}

/** `strokeDashoffset` is `stroke-dashoffset` in a style sheet. Custom properties keep their names. */
export function hyphenated(key) {
  return key.startsWith("--") ? key : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
