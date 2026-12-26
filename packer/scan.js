// Cuts JavaScript into tokens: just enough to tell a name in the code from the same letters in a text or a comment.

const NAME = /[\p{ID_Start}$_#][\p{ID_Continue}$\u200c\u200d]*/uy;
const NUMBER = /(?:0[xXbBoO][\da-fA-F_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)n?/y;
const SPACE = /\s+/y;
const LINE_COMMENT = /\/\/[^\n]*/y;
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//y;
const STRING = /"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'/y;
const REGEX = /\/(?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y;
const SIGN = /=>|\?\.(?!\d)|\.\.\.|[\s\S]/y;
/** What a template says up to its end or up to the next `${`. */
const TEMPLATE = /(?:[^`\\$]|\\[\s\S]|\$(?!\{))*/y;

/** After these words a slash begins a regular expression. After every other name it divides. */
const BEFORE_REGEX = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "do", "else"]);

/**
 * Every token of a script that is neither space nor comment, as `{ kind, text, start, end, isFirst }`. `kind` is
 * "name", "number", "string", "template", "regex" or "sign", and `isFirst` says that a line begins with it.
 */
export function scan(code) {
  const tokens = [];
  /** For each open bracket whether it is the `${` of a template. */
  const open = [];
  let at = 0;
  let isFirst = true;

  const take = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(code);
    return found ? found[0] : null;
  };
  const add = (kind, text) => {
    tokens.push({ kind, text, start: at, end: at + text.length, isFirst });
    at += text.length;
    isFirst = false;
  };
  const skip = (text) => {
    if (text.includes("\n")) isFirst = true;
    at += text.length;
  };
  /** Reads a template from after its backtick, or from after the bracket that ends something put into it. */
  const readTemplate = (before) => {
    at += before.length;
    const text = take(TEMPLATE);
    const isOver = code[at + text.length] !== "$";
    at -= before.length;
    if (!isOver) open.push(true);
    add("template", `${before}${text}${isOver ? "`" : "${"}`);
  };

  while (at < code.length) {
    const gap = take(SPACE) ?? take(LINE_COMMENT) ?? take(BLOCK_COMMENT);
    if (gap) {
      skip(gap);
      continue;
    }
    const letter = code[at];
    if (letter === "`") readTemplate("`");
    else if (letter === "}" && open.pop()) readTemplate("}");
    else if (letter === '"' || letter === "'") add("string", take(STRING) ?? letter);
    else if (letter === "/" && canBeginRegex(tokens.at(-1)) && take(REGEX)) add("regex", take(REGEX));
    else if (take(NAME)) add("name", take(NAME));
    else if (take(NUMBER)) add("number", take(NUMBER));
    else {
      if (letter === "{") open.push(false);
      add("sign", take(SIGN));
    }
  }
  return tokens;
}

function canBeginRegex(before) {
  if (!before) return true;
  if (before.kind === "name") return BEFORE_REGEX.has(before.text);
  if (before.kind === "template") return before.text.endsWith("${");
  return before.kind === "sign" && ![")", "]", "}"].includes(before.text);
}

/** What a token of the kind "string" says. */
export function textOf({ text }) {
  return text.slice(1, -1).replace(/\\(.)/g, "$1");
}
