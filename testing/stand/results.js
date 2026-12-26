// The table with the results of a game: SQLite in memory, where Spawn has a database.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export class Results {
  #folder;
  #database = null;

  constructor(folder) {
    this.#folder = folder;
  }

  async #open() {
    if (this.#database) return this.#database;
    // Only games with leaderboards need it, and Node.js says a word of warning when it is loaded.
    const { DatabaseSync } = await import("node:sqlite");
    this.#database = new DatabaseSync(":memory:");
    this.#database.exec(fs.readFileSync(path.join(this.#folder, "database.sql"), "utf8"));
    return this.#database;
  }

  /** Does what the `job` of a property says, and returns the fields it fills in: `rows` or `error`. */
  async run({ name, player, fields }) {
    const { job } = await import(pathToFileURL(path.join(this.#folder, `${name}.js`)).href);
    if (!job.sql) return {};
    const values = [];
    const sql = job.sql.replace(/\{(\w+)\}/g, (_, field) => {
      values.push(field === "me" ? player.id : fields[field]);
      return "?";
    });
    try {
      return { rows: JSON.stringify((await this.#open()).prepare(sql).all(...values)) };
    } catch (error) {
      return { error: error.message };
    }
  }
}
