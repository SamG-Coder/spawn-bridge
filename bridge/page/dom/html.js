// Turns HTML into nodes, and nodes into HTML. Of all that browsers guess when something is not closed, this only knows
// the usual: lists, paragraphs and tables.

import { Fragment, Text } from "./node.js";

const COMMENT = /<!--.*?-->/;
const END = /<\/(?:[\w-]+)\s*>/;
/** The name of the element, its attributes, and whether it ends at once. */
const START = /<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/;
const WORDS = /[^<]+/;
const TOKEN = new RegExp([COMMENT, END, START, WORDS].map(({ source }) => source).join("|"), "gs");
const ATTRIBUTE = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const ENTITY = /&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi;
const NAMED = {
  ...{ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" },
  ...{ copy: "©", times: "×", middot: "·", hellip: "…", mdash: "—", ndash: "–", larr: "←", rarr: "→" },
};
/** Elements that never hold anything. */
const EMPTY = new Set(["br", "hr", "img", "input", "link", "meta", "source", "wbr"]);
/** What ends by itself when one of these begins inside it. */
const ENDED_BY = {
  li: /^li$/,
  p: /^(p|div|ul|ol|dl|h[1-6]|section|article|header|footer|main|form|table|pre|hr|blockquote)$/,
  dt: /^d[td]$/,
  dd: /^d[td]$/,
  tr: /^tr$/,
  td: /^(t[dhr])$/,
  th: /^(t[dhr])$/,
  option: /^option$/,
};
/** HTML does not care how a name is written, but drawings do. */
const DRAWN = ["linearGradient", "radialGradient", "clipPath", "textPath", "foreignObject"];
const NAMES = new Map(DRAWN.map((name) => [name.toLowerCase(), name]));
const ESCAPED = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Reads HTML into a fragment. `create` makes an element from its name. */
export function parse(html, create) {
  const root = new Fragment();
  const open = [root];
  for (const [token, name, attributes, closed] of html.matchAll(TOKEN)) {
    if (name) {
      const lower = name.toLowerCase();
      while (ENDED_BY[open.at(-1).localName]?.test(lower)) open.pop();
      const element = create(NAMES.get(lower) ?? lower);
      for (const [, key, ...quoted] of attributes.matchAll(ATTRIBUTE)) {
        element.setAttribute(key, unescape(quoted.find((value) => value !== undefined) ?? ""));
      }
      adopt(open.at(-1), element);
      if (!closed && !EMPTY.has(element.localName)) open.push(element.content ?? element);
    } else if (token.startsWith("</")) {
      close(open, token.slice(2, -1).trim().toLowerCase());
    } else if (!token.startsWith("<!")) {
      adopt(open.at(-1), new Text(unescape(token)));
    }
  }
  return root;
}

/** Goes back to what is around the nearest open element of a name. An end without a beginning means nothing. */
function close(open, name) {
  // What a template holds hangs in a fragment of its own, which has no name.
  const at = open.findLastIndex(({ localName }) => (localName ?? "template").toLowerCase() === name);
  if (at > 0) open.length = at;
}

/** Hangs up a node that nobody can have seen yet, so nobody needs to be told. */
function adopt(parent, child) {
  child.parentNode = parent;
  parent.childNodes.push(child);
}

function unescape(text) {
  return text.replace(ENTITY, (whole, hex, decimal, name) => {
    if (name) return NAMED[name] ?? whole;
    return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal));
  });
}

const escape = (text) => text.replace(/[&<>"]/g, (letter) => ESCAPED[letter]);

/** Writes a node down as HTML. */
export function serialize(node) {
  if (!node.isElement) return escape(node.nodeValue ?? "");
  const name = node.localName;
  const attributes = node.attributes.map(({ name: key, value }) => ` ${key}="${escape(value)}"`).join("");
  if (EMPTY.has(name)) return `<${name}${attributes}>`;
  return `<${name}${attributes}>${node.childNodes.map(serialize).join("")}</${name}>`;
}
