// The folder of the Spawn game: a clone of its repository.

import fs from "node:fs";
import path from "node:path";
import { fingerprint } from "./archives.js";

/** Says what the packer has written, so that the next run can tell its own old files from everybody else's. */
const NOTES = "bridge/written.txt";

/** A folder that is being filled. */
export class Folder {
  #root;
  /** Everything that belongs there by its name, and the fingerprint of what it says. */
  #written = new Map();
  #before;

  constructor(root) {
    this.#root = root;
    const notes = path.join(root, NOTES);
    this.#before = fs.existsSync(notes) ? fs.readFileSync(notes, "utf8").split("\n").filter(Boolean) : [];
  }

  has(name) {
    return fs.existsSync(path.join(this.#root, name));
  }

  /** Writes a file, unless it says the same already: whoever plays from the folder loads anew whatever changes. */
  write(name, text) {
    this.#written.set(name, fingerprint(text));
    this.#put(name, text);
  }

  /** Writes a file that belongs to the author from then on. Returns what it says: nothing happens if there is one. */
  offer(name, text) {
    if (!this.has(name)) this.#put(name, text);
    return fs.readFileSync(path.join(this.#root, name), "utf8");
  }

  #put(name, text) {
    const file = path.join(this.#root, name);
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === text) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }

  /** What tells everything written so far from any other version of it. */
  version() {
    const all = [...this.#written].sort(([a], [b]) => (a < b ? -1 : 1));
    return fingerprint(JSON.stringify(all)).slice(0, 16);
  }

  /** Removes what an earlier run has written and this one has not. Files of anybody else are never touched. */
  finish() {
    for (const name of this.#before) {
      if (this.#written.has(name) || !this.#isInside(name)) continue;
      fs.rmSync(path.join(this.#root, name), { force: true });
    }
    this.#put(NOTES, `${[...this.#written.keys()].sort().join("\n")}\n`);
  }

  /** The notes are a file like any other, so they are not trusted to stay in the folder. */
  #isInside(name) {
    const way = path.relative(this.#root, path.resolve(this.#root, name));
    return way !== "" && !way.startsWith("..") && !path.isAbsolute(way);
  }
}

/** All files in a folder and below, by their names below it, with slashes on every system. */
export function filesIn(folder) {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
}
