// The best results of everybody who plays the game, in whichever room.
//
// Spawn has leaderboards, but does not let a game read them. So every result goes into a table of the game's own first.

/** Seconds before asking again for something that failed. After a quiet time, Spawn has to wake the table up first. */
const PAUSES = [1, 4];

const RESULT = "bridge/things/result";
const TOP = "bridge/things/top";

/** What Spawn is to do, by the property that has it done. It does one thing of each kind at a time. */
const lines = { [RESULT]: [], [TOP]: [] };

/** The thing of whoever plays here, which carries those properties. */
let mine = null;

/** Gets in line. Promises what the property says when its job is done. */
function ask(kind, fields) {
  return new Promise((resolve, reject) => lines[kind].push({ fields, isBegun: false, resolve, reject }));
}

/** Asks until `read` can make something of the answer. */
async function insist(kind, fields, read) {
  for (const pause of PAUSES) {
    try {
      return read(await ask(kind, fields));
    } catch {
      await new Promise((done) => setTimeout(done, pause * 1000));
    }
  }
  return read(await ask(kind, fields));
}

on("frame", () => {
  for (const [kind, line] of Object.entries(lines)) {
    const [job] = line;
    const state = mine?.[kind];
    if (!job || !state?.done) continue;
    if (!job.isBegun) {
      job.isBegun = true;
      Object.assign(state, job.fields, { done: false });
      continue;
    }
    line.shift();
    if (state.error) job.reject(new Error(`${kind}: ${state.error}`));
    else job.resolve(state.rows);
  }
});

/** Tells which thing belongs to whoever plays here. In another room it is another one, which has to begin anew. */
export function enter(thing) {
  if (thing === mine) return;
  mine = thing;
  for (const [kind, [job]] of Object.entries(lines)) {
    // Spawn gives new properties only to those who have never played before.
    if (thing) thing[kind] ??= { done: true };
    if (job) job.isBegun = false;
  }
}

export const boards = {
  /** Hands in a result. Only the best of each player counts. */
  submit(board, value) {
    spawn({ "bridge/things/mark": { board, value }, player: me });
    // A result that gets lost on its way is no reason to bother anybody.
    insist(RESULT, { board, value, name: me.name || "Guest" }, () => {}).catch(console.warn);
  },

  /** The best results as `{ rank, name, value, me }`, best first, at most 50. */
  async top(board) {
    const rows = await insist(TOP, { board }, JSON.parse);
    return rows.map(({ place, name, value, mine }) => ({ rank: place, name, value, me: Boolean(mine) }));
  },
};
