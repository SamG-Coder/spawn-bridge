// The property files of the packed game, and what the room does with them.

import { having, kinds } from "./things.js";

/** Rules that the room steps through, by the names of their files. */
const rules = new Map();

/** Loads every file in `bridge/things`, and those of the game that the server knows of. */
export async function loadProperties(names) {
  for (const name of names) {
    const { schema, job, server, local, step } = await import(`/${name}.js`);
    if (schema !== undefined) kinds.set(name, { schema, job, server, local });
    if (step) rules.set(name, step);
  }
}

/** Lets the rules of the room run once. Spawn does that on its own computer, here every page does it for its things. */
export function stepRoom(tools) {
  for (const name of tools) rules.get(name)?.();
}

/** Starts every job whose fields are filled in. The server of the stand has the table. */
export function runJobs(player) {
  for (const [name, { job }] of kinds) {
    if (!job) continue;
    for (const thing of having(name)) {
      const state = thing[name];
      if (thing.isOurs && state.done === false && !state.isRunning) run(name, state, player);
    }
  }
}

async function run(name, state, player) {
  // Nobody else has to know, so it is no field of its own.
  Object.defineProperty(state, "isRunning", { value: true, writable: true, configurable: true });
  const fields = JSON.stringify({ name, player, fields: state });
  const answer = await fetch("/stand/job", { method: "POST", body: fields }).then((reply) => reply.json());
  Object.assign(state, { error: "", ...answer, isRunning: false, done: true });
}
