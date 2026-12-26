// Which names a module declares for all of itself. Those must not be imported on top.

const OPENING = new Set(["{", "[", "("]);
const CLOSING = new Set(["}", "]", ")"]);

/** The names that a module declares or imports at its outermost level. */
export function declaredIn(tokens) {
  const names = new Set();
  let depth = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    depth += turnOf(token);
    if (depth > 0 || token.kind !== "name" || tokens[index - 1]?.text === ".") continue;
    if (token.text === "function" || token.text === "class") readFunction(tokens, index, names);
    else if (token.text === "import") readImport(tokens, index, names);
    else if (["const", "let", "var"].includes(token.text)) readVariables(tokens, index + 1, names);
  }
  return names;
}

/** How much deeper it goes after a token. Templates open a bracket with `${` and close it with `}`. */
function turnOf({ kind, text }) {
  if (kind === "template") return (text.endsWith("${") ? 1 : 0) - (text.startsWith("}") ? 1 : 0);
  if (kind !== "sign") return 0;
  return OPENING.has(text) ? 1 : CLOSING.has(text) ? -1 : 0;
}

function readFunction(tokens, index, names) {
  // Only a declaration gives its name to the module: `const a = function b() {}` keeps `b` to itself.
  const before = tokens[index - 1];
  const isStatement = !before || before.kind !== "sign" || [";", "}"].includes(before.text) || tokens[index].isFirst;
  const name = tokens[index + 1]?.text === "*" ? tokens[index + 2] : tokens[index + 1];
  if (isStatement && name?.kind === "name") names.add(name.text);
}

/** Reads `import a, { b, c as d } from "…"` and `import * as e from "…"`. */
function readImport(tokens, index, names) {
  if (["(", "."].includes(tokens[index + 1]?.text)) return;
  for (let at = index + 1; tokens[at] && tokens[at].kind !== "string"; at += 1) {
    const { kind, text } = tokens[at];
    if (kind === "name" && text !== "from" && text !== "as" && tokens[at + 1]?.text !== "as") names.add(text);
  }
}

/** Reads everything that one `const`, `let` or `var` declares. */
function readVariables(tokens, start, names) {
  let at = start;
  while (tokens[at]) {
    at = readTarget(tokens, at, names);
    at = endOfValue(tokens, at);
    if (tokens[at]?.text !== ",") return;
    at += 1;
  }
}

/** Reads a name, or a pattern such as `{ a, b: c = 1, ...d }`. Returns where it ends. */
function readTarget(tokens, start, names) {
  if (tokens[start].kind === "name") {
    names.add(tokens[start].text);
    return start + 1;
  }
  let depth = 0;
  let at = start;
  do {
    const token = tokens[at];
    depth += turnOf(token);
    // Behind a colon comes the name it gets here, and behind `=` a value that may use other names. Those are taken for
    // declared as well, which leaves out an import at worst where a pattern has a default from the page.
    if (token.kind === "name" && tokens[at + 1]?.text !== ":") names.add(token.text);
    at += 1;
  } while (depth > 0 && tokens[at]);
  return at;
}

/** Where the value of a variable ends: at a comma, a semicolon, or a line that cannot belong to it any more. */
function endOfValue(tokens, start) {
  let depth = 0;
  for (let at = start; tokens[at]; at += 1) {
    const token = tokens[at];
    if (depth === 0) {
      if (token.text === "," || token.text === ";") return at;
      if (at > start && token.isFirst && token.kind === "name" && endsSomething(tokens[at - 1])) return at;
    }
    depth += turnOf(token);
    if (depth < 0) return at;
  }
  return tokens.length;
}

const endsSomething = ({ kind, text }) => kind !== "sign" || CLOSING.has(text);
