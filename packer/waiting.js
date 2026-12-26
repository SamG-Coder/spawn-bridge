// Scripts that wait at their outermost level, such as `const rules = await load()`.
//
// Browsers do not go on with a module before that is over. Spawn runs the statements of a module one by one and only
// makes those wait that need the value, so everything else happens too early. Inside a function the order is safe.

/** Words before brackets that belong to a statement and not to a function. */
const STATEMENTS = new Set(["if", "for", "while", "switch", "catch", "with", "await"]);

/** Whether there is an `await` that is not inside a function. */
export function waits(tokens) {
  /** For each open bracket whether it is the body of a function, and the token before it. */
  const open = [];
  let closed = null;
  let isAfterArrow = false;
  for (let index = 0; index < tokens.length; index += 1) {
    const { kind, text } = tokens[index];
    const before = tokens[index - 1];
    const isInside = open.some(({ isFunction }) => isFunction);
    if (kind === "name" && text === "await" && before?.text !== "." && !isInside && !isAfterArrow) return true;
    if (kind === "template") {
      if (text.startsWith("}")) open.pop();
      if (text.endsWith("${")) open.push({ isFunction: false, before });
    }
    if (kind !== "sign") continue;
    if (text === "=>") isAfterArrow = open.length === 0;
    else if (text === "(" || text === "[" || text === "{") {
      open.push({ isFunction: text === "{" && isBody(before, closed), before, isAfterArrow });
    } else if (text === ")" || text === "]" || text === "}") {
      closed = open.pop();
      // `async () => { … }` is over, and whatever comes next is not a part of it any more.
      if (open.length === 0 && text === "}") isAfterArrow = false;
    } else if (text === ";" && open.length === 0) isAfterArrow = false;
  }
  return false;
}

/** Whether a brace begins the body of a function. `closed` is the last pair of brackets that has ended before it. */
function isBody(before, closed) {
  if (before?.text === "=>") return true;
  return before?.text === ")" && !STATEMENTS.has(closed?.before?.text);
}

/** Puts everything but the imports of a script into one function. `ready` tells when it is through. */
export function inOnePiece(code, tokens, name) {
  const imports = tokens.flatMap((token, index) => (isImport(tokens, index) ? [importAt(tokens, index)] : []));
  if (tokens.some((token, index) => token.text === "export" && tokens[index - 1]?.text !== ".")) {
    throw new Error(
      `${name} waits with \`await\` outside of every function and exports something as well, which Spawn cannot run ` +
        "in order. Put what waits into a function, and call that from the script of the page",
    );
  }
  let [head, body, at] = ["", "", 0];
  for (const { start, end } of imports) {
    head += `${code.slice(start, end)}\n`;
    body += code.slice(at, start);
    at = end;
  }
  body += code.slice(at);
  const note = '/** Written by the packer: see "Scripts that wait" in docs/packer.md. */';
  return `${head}\n${note}\nexport const ready = (async () => {\n${body}\n})();\n`;
}

const isImport = (tokens, index) =>
  tokens[index].text === "import" && tokens[index].isFirst && !["(", "."].includes(tokens[index + 1]?.text);

function importAt(tokens, index) {
  const last = tokens.findIndex(({ kind }, at) => at > index && kind === "string");
  const end = tokens[last + 1]?.text === ";" ? last + 1 : last;
  return { start: tokens[index].start, end: tokens[end].end };
}
