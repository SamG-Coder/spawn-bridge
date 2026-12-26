// `localStorage` and `sessionStorage`.
//
// Behind the first are the bytes of a text on the thing of whoever plays, which Spawn keeps for them in every room.

const SAVE = "bridge/things/save";

/** The thing of whoever plays, and who that is. */
let thing = null;
let player = null;

/** What the game has stored since the page was opened. Null stands for what it has removed. */
const news = new Map();

/** Takes over the thing of whoever plays. In another room, or after a lost connection, it is another one. */
export function remember(mine) {
  if (player !== null && player !== mine.player) {
    // The game still has what belongs to whoever was here before. A new page starts with the right things.
    thing = null;
    room.rejoin();
    return;
  }
  thing = mine;
  player = mine.player;
  // What was stored here is newer than what is written on a thing that only comes now.
  if (news.size > 0) write();
}

/** Everything that is kept for the player, by name. */
function read() {
  const text = new TextDecoder().decode(Uint8Array.from(thing?.[SAVE]?.data ?? []));
  try {
    return JSON.parse(text || "{}");
  } catch {
    // Somebody may be able to repair it.
    return { unreadable: text };
  }
}

/** What there is by now: what was kept, and what has changed since. */
function all() {
  const values = { ...read(), ...Object.fromEntries(news) };
  return new Map(Object.entries(values).filter(([, value]) => value !== null));
}

/** Changes a part of what is kept. The rest stays as it is by now: the same player may have the game open twice. */
function write() {
  if (thing?.[SAVE]) thing[SAVE].data = new TextEncoder().encode(JSON.stringify(Object.fromEntries(all())));
}

function change(name, value) {
  news.set(name, value);
  write();
}

/** What browsers have for storing texts by name. */
class Storage {
  #values;
  #change;

  constructor(values, change) {
    this.#values = values;
    this.#change = change;
  }

  get length() {
    return this.#values().size;
  }

  key(index) {
    return [...this.#values().keys()][index] ?? null;
  }

  getItem(name) {
    return this.#values().get(String(name)) ?? null;
  }

  setItem(name, value) {
    this.#change(String(name), String(value));
  }

  removeItem(name) {
    this.#change(String(name), null);
  }

  clear() {
    for (const name of [...this.#values().keys()]) this.#change(name, null);
  }
}

export const localStorage = new Storage(all, change);

/** Lasts as long as the page is open, as in a browser. */
const session = new Map();
export const sessionStorage = new Storage(
  () => session,
  (name, value) => (value === null ? session.delete(name) : session.set(name, value)),
);
