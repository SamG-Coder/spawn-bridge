// `localStorage` and `sessionStorage`.
//
// Behind the first are the bytes of a text on a thing of whoever plays, which Spawn keeps for them in every room.

import { bytesOf, holds, placeOf, textOf } from "./kept.js";

/** What the bytes lie on, whether that is for the player alone, and who that is. */
let place = null;
let isAlone = false;
let player = null;

/** What the game has stored since the page was opened. Null stands for what it has removed. */
const news = new Map();

/**
 * Takes over the things of whoever plays: the common one, and `own`, which nobody else receives, or null if there is
 * none. In another room, or after a lost connection, they are others.
 */
export function remember(common, own) {
  const isSomebodyElse = player !== null && player !== common.player;
  // It has come so late that the game has begun without what is saved there.
  const isLate = place !== null && !isAlone && holds(own);
  const next = isSomebodyElse ? null : placeOf(common, own);
  if (isSomebodyElse || isLate) {
    // The game still has what belongs to whoever was here before. A new page starts with the right things.
    place = null;
    room.rejoin();
    return;
  }
  place = next;
  isAlone = own !== null;
  player = common.player;
  // What was stored here is newer than what is written on a thing that only comes now.
  if (news.size > 0) write();
}

/** Everything that is kept for the player, by name. */
function read() {
  const text = textOf(place?.data);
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
  if (place) place.data = bytesOf(JSON.stringify(Object.fromEntries(all())));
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
