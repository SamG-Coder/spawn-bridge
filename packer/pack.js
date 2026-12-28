// Packs a game that was made for the browser, so that it runs on Spawn.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WORKERS } from "./adapt.js";
import { listingModule, pack as packFiles, readListing, upload, written } from "./archives.js";
import { bare, isWasm } from "./bare.js";
import { filesIn, Folder } from "./folder.js";
import { gather } from "./modules.js";
import { readPage } from "./page.js";
import { readStyles } from "./styles.js";
import { isName, ownerOf, Search, sentence } from "./traces.js";
import * as world from "./world.js";

const BRIDGE = fileURLToPath(new URL("../bridge", import.meta.url));
const LICENCE = fileURLToPath(new URL("../LICENSE", import.meta.url));

/** So many bytes in the folder of a game are a reason to think about the store. */
const HEAVY = 4 * 2 ** 20;

/**
 * Packs the game that `settings` describes (see `settings.js`) into the folder `settings.out`. `say(words)` hears what
 * is worth knowing on the way. Returns what has been packed, in numbers, and the `traces` of you and your computer that
 * are in it. With such traces nothing is uploaded, unless they are only names.
 */
export async function pack(settings, say = () => {}) {
  if (!settings.out) throw new Error('say in "out" where the clone of your Spawn game is');
  const root = path.dirname(settings.page);
  const load = (name) => loadFrom(root, name);
  const page = readPage(path.basename(settings.page), load);
  const { scripts, workers, files } = gather(
    page.entries,
    (name) => page.inline.get(name) ?? load(name).toString("utf8"),
    page.imports,
  );
  const styles = [page.styles, ...settings.styles.map((name) => readStyles(name, load, page.files))].join("\n");
  const assets = new Set([...page.files, ...files, ...settings.assets.flatMap((name) => expand(root, name))]);
  const loadAsset = (name) => {
    const bytes = load(name);
    return settings.bare && isWasm(bytes) ? bare(bytes) : bytes;
  };
  const named = [...assets].sort().map((name) => [nameOf(name), loadAsset(name)]);
  const { listing, archives } = packFiles(named, settings.store, keptFor(settings, root));

  const out = new Folder(settings.out);
  const rename = (text) => text.replaceAll(world.THINGS, settings.things);
  for (const [name, file] of bridgeFor(settings)) {
    out.write(rename(`bridge/${name}`), rename(read(path.join(BRIDGE, file))));
  }
  if (settings.three) out.write("bridge/three/settings.js", world.threeScript(settings.three));
  // Whoever passes the bridge on has to pass on its licence.
  out.write("bridge/LICENSE.txt", read(LICENCE));
  for (const [name, text] of scripts) out.write(`game/${name}`, text);
  for (const [name, text] of workers) out.write(`${WORKERS}${name}`, text);
  out.write("bridge/content.js", world.contentScript({ ...page, styles, query: settings.query }));
  out.write("bridge/files/listing.js", listingModule(listing));
  if (settings.store === "folder") for (const [address, archive] of archives) out.write(address, written(archive));
  writeWorld(out, page, settings, say);
  if (settings.overrides) {
    for (const name of filesIn(settings.overrides)) out.write(name, read(path.join(settings.overrides, name)));
  }
  if (!read(path.join(settings.out, "you.yml")).includes(`${settings.things}own:`)) {
    say("you.yml of the overrides has no thing for its player alone, so everybody in the room receives what is saved.");
    say(`Add these lines to it:\n${world.ownBlock(settings.things)}`);
  }
  out.write("bridge/version.js", world.versionScript(out.version()));
  out.finish();

  const bytes = [...archives.values()].reduce((sum, { length }) => sum + length, 0);
  const traces = tracesIn(settings, named);
  if (settings.store === "store") {
    const grave = traces.filter(({ what }) => !isName(what));
    if (grave.length > 0) throw new Error(`nothing was uploaded, because others could read this:\n${listed(grave)}`);
    await upload(archives, settings.out, path.join(settings.folder, ".spawn-bridge", "stored.txt"), say);
  } else if (bytes > HEAVY) {
    const size = (bytes / 2 ** 20).toFixed(1);
    say(`the files take ${size} MiB in the game's folder. With store: "store" they load faster`);
  }
  return { scripts: scripts.size, files: assets.size, bytes, traces };
}

/** What tells of you or of your computer in the files of a game, which are given as they were, and in its folder. */
function tracesIn({ allow, folder, out }, named) {
  const search = new Search(ownerOf(folder, out), allow);
  const isPiece = (name) => name.startsWith("files/");
  return [...named.flatMap(([name, bytes]) => search.file(name, bytes)), ...search.folder(out, isPiece)];
}

export const listed = (traces) => traces.map((trace) => `  ${sentence(trace)}`).join("\n");

/** The files of the bridge that a game needs: the names they get, and where they are. */
function bridgeFor(settings) {
  const files = new Map(filesIn(BRIDGE).map((name) => [name, name]));
  // The reader of pressed files is copied into the game itself: see `packer/press`.
  for (const name of files.keys()) if (name.startsWith("files/press/")) files.delete(name);
  for (const renderer of world.RENDERERS) {
    if (settings[renderer]) {
      // It says what lies behind the page: with Three.js, for example, the page's own canvases on the scene.
      files.set("page/picture.js", `${renderer}/picture.js`).delete(`${renderer}/picture.js`);
    } else {
      for (const name of files.keys()) if (name.startsWith(`${renderer}/`)) files.delete(name);
    }
  }
  return files;
}

function writeWorld(out, page, settings, say) {
  const hasBoards = Object.keys(settings.boards).length > 0;
  out.write("boot.js", world.bootScript({ ...settings, entries: page.entries }));
  out.write("world.yml", world.worldFile(settings.things, hasBoards, Boolean(settings.three)));
  out.write("you.yml", world.playerFile(settings.things, hasBoards));
  if (hasBoards) out.write("database.sql", world.DATABASE);
  const config = out.offer("world.config.yaml", world.configFile(settings));
  if (hasBoards && !/^leaderboards:/m.test(config)) {
    say("world.config.yaml was there already, and has no leaderboards. Add these lines to it:");
    say(world.boardLines(settings.boards).join("\n"));
  }
  const unsold = world.shopLines(world.unsold(settings.shop, config));
  if (unsold.length > 0) {
    say("world.config.yaml was there already, and does not sell this for this price. Spawn goes by that file:");
    say(unsold.join("\n"));
  }
}

/** Addresses that lead out of the page's folder count from that folder, here as in `bridge/files/store.js`. */
const nameOf = (name) => name.replace(/^(\.\.\/)+/, "");

/** What the last run has written down about the files that shall stay as they are in Spawn's store. */
function keptFor({ store, keep, out }, root) {
  const file = path.join(out, "bridge/files/listing.js");
  if (store !== "store" || keep.length === 0 || !fs.existsSync(file)) return {};
  const names = new Set(keep.flatMap((name) => expand(root, name)).map(nameOf));
  return Object.fromEntries(Object.entries(readListing(read(file))).filter(([name]) => names.has(name)));
}

/** Text files get the same line ends on every system, so that they always have the same fingerprint. */
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function loadFrom(root, name) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) throw new Error(`${file} is missing`);
  return fs.readFileSync(file);
}

/** A file, or every file in a folder and below. */
function expand(root, name) {
  const place = path.join(root, name);
  if (!fs.existsSync(place)) throw new Error(`"assets" names ${name}, but ${place} is missing`);
  if (fs.statSync(place).isFile()) return [name];
  return filesIn(place).map((file) => path.posix.join(name, file));
}
