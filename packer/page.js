// Takes a game's page apart: what is on it, what it looks like and which scripts it runs.

import path from "node:path";
import { readStyles, resolveStyles } from "./styles.js";

const COMMENT = /<!--[\s\S]*?-->/g;
const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const STYLE = /<style\b([^>]*)>([\s\S]*?)<\/style\s*>|<link\b([^>]*)>/gi;
const BODY = /<body\b([^>]*)>([\s\S]*?)(?:<\/body\s*>|$)/i;
/** Attributes that name a file which the page shows or plays. */
const FILE = /<(?:img|audio|source)\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi;

const ATTRIBUTE = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** All attributes of a tag as an object. */
const attributesOf = (html, name) => {
  const [, text = ""] = new RegExp(`<${name}\\b([^>]*)>`, "i").exec(html) ?? [];
  return Object.fromEntries([...text.matchAll(ATTRIBUTE)].map(([, key, a, b, c]) => [key, a ?? b ?? c ?? ""]));
};

const attribute = (text, name) => new RegExp(`\\b${name}\\s*=\\s*["']?([^"'\\s>]+)`, "i").exec(text ?? "")?.[1] ?? null;

/**
 * Reads a page. `name` is that of the file, and `load(name)` returns the bytes of one beside it. Returns
 *
 * - `body` and `styles` as texts, and `outermost`, the attributes of `<html>` and `<body>`,
 * - `entries`, the names of the scripts in the order they run,
 * - `imports`, the names that modules may import and the files behind them, from the page's import map,
 * - `inline`, the scripts that are written into the page, by the names they get,
 * - `files`, the names of everything else that the page and its styles ask for.
 */
export function readPage(name, load) {
  const html = load(name).toString("utf8").replace(COMMENT, "");
  const [files, inline, entries, imports] = [new Set(), new Map(), [], {}];
  for (const [, attributes, code] of html.matchAll(SCRIPT)) {
    const [address, type] = [attribute(attributes, "src"), attribute(attributes, "type")];
    if (type?.toLowerCase() === "importmap") {
      Object.assign(imports, importsIn(code, name));
      continue;
    }
    if (type && !/^(module|text\/javascript|application\/javascript)$/i.test(type)) {
      throw new Error(`${name} has a <script type="${type}">, which means nothing on Spawn`);
    }
    if (address && /^(https?:)?\/\//.test(address)) {
      throw new Error(
        `${name} loads ${address}: games on Spawn load nothing from elsewhere. Put a copy beside the page`,
      );
    }
    const entry = address ? path.posix.normalize(address.replace(/^\//, "")) : `inline-${inline.size + 1}.js`;
    if (!address) inline.set(entry, code);
    entries.push(entry);
  }
  const page = html.replace(SCRIPT, "");
  const styles = [...page.matchAll(STYLE)].map((found) => stylesOf(found, name, load, files));
  const body = (BODY.exec(page)?.[2] ?? page).replace(STYLE, "").trim();
  for (const [, address] of body.matchAll(FILE)) if (!address.startsWith("data:")) files.add(address);
  const outermost = { html: attributesOf(page, "html"), body: attributesOf(page, "body") };
  return { body, styles: styles.filter(Boolean).join("\n"), outermost, entries, imports, inline, files };
}

/** What a page says about names such as "three". */
function importsIn(code, name) {
  const { imports = {} } = JSON.parse(code);
  for (const [word, address] of Object.entries(imports)) {
    if (!/^(https?:)?\/\//.test(address)) continue;
    throw new Error(`${name} has "${word}" from ${address}: games on Spawn load nothing from elsewhere. Copy it here`);
  }
  return imports;
}

function stylesOf([, attributes, css, link], name, load, files) {
  if (css !== undefined) return within(attribute(attributes, "media"), resolveStyles(css, name, load, files));
  if (attribute(link, "rel")?.toLowerCase() !== "stylesheet") return "";
  return within(attribute(link, "media"), readStyles(attribute(link, "href"), load, files));
}

const within = (media, css) => (media && media !== "all" ? `@media ${media} {\n${css}\n}` : css);
