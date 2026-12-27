// Packs the game's files, and brings them to where the bridge finds them.
//
// A Spawn game's Git repository takes nothing but text. Small games keep their files there, as scripts with nothing but
// letters in them ("folder"). Everything else goes to the store beside it ("store"), which takes nothing above 25 MiB
// and turns sounds and pictures into formats of its own choice. A zip archive it hands back exactly as it was.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { MOST_IN_SCRIPT, pieces } from "./pieces.js";
import { zip } from "./zip.js";

const run = promisify(execFile);

/** Uploads at the same time. */
const AT_ONCE = 6;
/** How often to try an upload. Copies of Spawn's tool that start at the same moment sometimes trip over each other. */
const TRIES = 3;
const STORE = "https://www.spawn.co/";

export const fingerprint = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * Packs files, given as pairs of a name and its bytes. Returns the listing for `bridge/files/store.js`, and the
 * archives by their addresses. `kept` is a listing of files that are in the store already and stay as they are there.
 */
export function pack(files, place, kept = {}) {
  const [listing, archives] = [{}, new Map()];
  const most = place === "folder" ? MOST_IN_SCRIPT : undefined;
  for (const [name, bytes] of files) {
    if (name in listing) throw new Error(`two files would both be ${name}`);
    if (name in kept) {
      listing[name] = kept[name];
      continue;
    }
    listing[name] = pieces(bytes, most).map((piece) => {
      const archive = zip(piece);
      const mark = fingerprint(archive);
      const address = place === "store" ? `cdn/value.${mark}.zip` : `files/${mark.slice(0, 16)}.js`;
      archives.set(address, archive);
      return [address, archive.length, piece.length];
    });
  }
  return { listing, archives };
}

const isInFolder = (address) => address.startsWith("files/");

/** The module in which the bridge looks files up. */
export function listingModule(listing) {
  const lines = Object.entries(listing).map(([name, known]) => {
    return `  ${JSON.stringify(name)}: ${JSON.stringify(known)},\n`;
  });
  const addresses = new Set(Object.values(listing).flatMap((known) => known.map(([address]) => address)));
  const loaders = [...addresses].filter(isInFolder).map((address) => {
    return `  ${JSON.stringify(address)}: () => import(${JSON.stringify(`../../${address}`)}),\n`;
  });
  return [
    "// Where the game's files are. Written by the packer. Do not edit.\n\n",
    "/** For each file its pieces: the address, the bytes there, and the bytes when unpacked. */\n",
    `export const listing = {\n${lines.join("")}};\n\n`,
    "/** How to load the pieces that lie in the game's own folder, by their addresses. */\n",
    `export const folder = {\n${loaders.join("")}};\n`,
  ].join("");
}

/** The listing that such a module holds, without the files that lie in the folder. */
export function readListing(text) {
  const lines = [...text.matchAll(/^ {2}("(?:[^"\\]|\\.)*"): (\[.*\]),$/gm)];
  const known = lines.map(([, name, archives]) => [JSON.parse(name), JSON.parse(archives)]);
  return Object.fromEntries(known.filter(([, archives]) => !archives.some(([address]) => isInFolder(address))));
}

/** An archive in letters, as a script. Those reach the game wherever it runs, unlike text files. */
export function written(archive) {
  const lines = archive.toString("base64").replace(/.{1,110}/g, "$&\\\n");
  return `// A file of the game. Written by the packer of spawn-bridge.\nexport const packed = "\\\n${lines}";\n`;
}

/**
 * Sends every archive that is not there yet to the store of the game in the folder `out`. What is there is written down
 * in `notes`, because asking for hundreds of them takes a while.
 */
export async function upload(archives, out, notes, say) {
  const stored = new Set(fs.existsSync(notes) ? fs.readFileSync(notes, "utf8").split("\n") : []);
  const waiting = [...archives].filter(([address]) => !stored.has(address));
  if (waiting.length === 0) return;
  const size = waiting.reduce((sum, [, { length }]) => sum + length, 0);
  say(`bringing ${waiting.length} archives to Spawn's store, ${Math.ceil(size / 1024)} KiB`);
  const folder = path.dirname(notes);
  fs.mkdirSync(folder, { recursive: true });
  const troubles = new Set();
  const work = async () => {
    for (let next = waiting.pop(); next; next = waiting.pop()) {
      const [address, archive] = next;
      const trouble = await bring(address, archive, { folder, out });
      if (trouble) troubles.add(trouble);
      else stored.add(address);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  fs.writeFileSync(notes, [...stored].filter(Boolean).sort().join("\n"));
  if (troubles.size > 0) throw new Error([...troubles].join("\n"));
}

/** Hands an archive to Spawn's own tool, which has to be signed in. Returns what went wrong, or null. */
async function bring(address, archive, { folder, out }) {
  const file = path.join(folder, path.basename(address));
  fs.writeFileSync(file, archive);
  let words = "";
  for (let round = 0; round < TRIES; round += 1) {
    if (await isStored(address)) return null;
    try {
      await run("spawn", ["upload", path.resolve(file)], { cwd: out });
    } catch (error) {
      if (error.code === "ENOENT") return "Spawn's tool is not there. Is `spawn` on the PATH?";
      words = error.stderr?.trim() || error.message;
    }
  }
  return (await isStored(address)) ? null : `${address} was not taken: ${words}`;
}

/** Asks the store whether it has an archive. */
async function isStored(address) {
  try {
    return (await fetch(STORE + address, { method: "HEAD", signal: AbortSignal.timeout(20_000) })).ok;
  } catch {
    return false;
  }
}
