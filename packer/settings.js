// Reads and checks what a game says about itself in `spawn-bridge.config.js`.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SETTINGS_FILE = "spawn-bridge.config.js";

const isText = (value) => typeof value === "string";
const isTexts = (value) => Array.isArray(value) && value.every(isText);

/** Settings of the renderer for Three.js: texels along the side of a picture, and of the one with the shadows. */
const THREE = {
  texture: (value) => [128, 256, 512, 1024, 2048].includes(value),
  shadow: (value) => Number.isInteger(value) && value >= 256 && value <= 8192,
};

const isThree = (value) =>
  typeof value === "object" && Object.entries(value).every(([name, size]) => THREE[name]?.(size) ?? false);

/** Things for sale. Their names end up in an address, and Spawn counts in whole Spoins. */
const GOODS = {
  name: (value) => isText(value) && value !== "",
  price: (value) => Number.isInteger(value) && value > 0,
  once: (value) => typeof value === "boolean",
};

const isThing = (thing) =>
  typeof thing === "object" &&
  ["name", "price"].every((field) => field in thing) &&
  Object.entries(thing).every(([field, value]) => GOODS[field]?.(value) ?? false);

const isShop = (value) =>
  typeof value === "object" &&
  Object.entries(value).every(([id, thing]) => /^[a-z][\w-]*$/i.test(id) && isThing(thing));

const isRefusal = (value) =>
  typeof value === "object" &&
  Object.entries(value).every(([kind, words]) => ["phone", "tablet", "computer"].includes(kind) && isText(words));

/** Every setting: what it is without being said, what it has to be, and how to say so. */
const SETTINGS = {
  page: { otherwise: "index.html", check: isText, wants: "the name of an HTML file" },
  out: { otherwise: undefined, check: isText, wants: "the folder of a clone of your Spawn game" },
  name: { otherwise: "My game", check: isText, wants: "a text" },
  description: { otherwise: "", check: isText, wants: "a text" },
  assets: { otherwise: [], check: isTexts, wants: "a list of files and folders beside the page" },
  store: {
    otherwise: "folder",
    check: (value) => ["folder", "store"].includes(value),
    wants: '"folder" or "store"',
  },
  styles: { otherwise: [], check: isTexts, wants: "a list of CSS files beside the page" },
  overrides: { otherwise: null, check: isText, wants: "a folder" },
  things: {
    otherwise: "bridge/things/",
    check: (value) => /^[a-z][a-z\d]*$/.test(value),
    wants: 'a short word in small letters, such as "my"',
  },
  keep: { otherwise: [], check: isTexts, wants: "a list of files and folders among the assets" },
  allow: {
    otherwise: [],
    check: (value) => isTexts(value) && value.every((word) => word.length > 2),
    wants: "a list of words with three letters or more that others may read",
  },
  bare: { otherwise: false, check: (value) => typeof value === "boolean", wants: "true or false" },
  options: { otherwise: null, check: isText, wants: "the name of a module in the overrides" },
  three: {
    otherwise: false,
    check: (value) => typeof value === "boolean" || isThree(value),
    wants: "true, or an object such as { texture: 1024, shadow: 4096 }",
  },
  traced: { otherwise: false, check: (value) => typeof value === "boolean", wants: "true or false" },
  query: { otherwise: "", check: (value) => /^(\?.*)?$/.test(value), wants: 'a text such as "?debug"' },
  players: {
    otherwise: 8,
    check: (value) => Number.isInteger(value) && value > 0,
    wants: "how many people fit into one room",
  },
  boards: {
    otherwise: {},
    check: (value) => typeof value === "object" && value !== null && !Array.isArray(value),
    wants: "an object such as { wins: { name: \"Wins\" } }",
  },
  notFor: { otherwise: {}, check: isRefusal, wants: 'an object such as { phone: "Please play this on a computer." }' },
  shop: { otherwise: {}, check: isShop, wants: 'an object such as { hat: { name: "Straw hat", price: 20 } }' },
};

/** Fills in what is missing. Throws when something cannot be meant that way. */
export function complete(said, folder) {
  for (const name of Object.keys(said)) {
    if (name in SETTINGS) continue;
    throw new Error(`there is no setting "${name}". There are ${Object.keys(SETTINGS).join(", ")}`);
  }
  const settings = {};
  for (const [name, { otherwise, check, wants }] of Object.entries(SETTINGS)) {
    const value = said[name] ?? otherwise;
    if (value !== null && value !== otherwise && !check(value)) throw new Error(`"${name}" has to be ${wants}`);
    settings[name] = value;
  }
  if (settings.three && settings.traced) throw new Error('"three" and "traced" draw the same place: take one of them');
  const at = (name) => path.resolve(folder, name);
  return {
    ...settings,
    folder: path.resolve(folder),
    page: at(settings.page),
    out: settings.out && at(settings.out),
    overrides: settings.overrides && at(settings.overrides),
  };
}

/** Reads the settings of the game in a folder. */
export async function readSettings(folder) {
  const file = path.resolve(folder, SETTINGS_FILE);
  if (!fs.existsSync(file)) throw new Error(`${file} is not there. \`spawn-bridge init\` writes one`);
  const { default: said } = await import(pathToFileURL(file).href);
  if (typeof said !== "object" || said === null) throw new Error(`${file} has to \`export default { … }\``);
  return complete(said, folder);
}
