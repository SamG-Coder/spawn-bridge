// The other people here, as `docs/multiplayer.md` describes them to games.
//
// Spawn puts whoever opens the game into a room and gives them a thing there that everybody sees. What a player shows
// to the others is written on it.

import { MOST, pack, unpack } from "./letter.js";

const ROOM = "bridge/things/room";

/** Who this is, for as long as the page is open. Spawn's `Math.random` says the same on every device. */
const [who] = crypto.getRandomValues(new Uint32Array(1));

/** The thing of whoever plays here. */
let mine = null;
/** What it shows. */
let shown = pack(new Uint8Array(0), 0);
let count = 0;
/** The name that is written on it. */
let written = "";

/** What others showed at the last look, by their ids. */
const seen = new Map();

/** Everybody's things, whoever came first first. Those who have only just come have not said yet who they are. */
function everybody() {
  const things = [...having("bridge/things/room")].filter((thing) => thing.player && thing[ROOM].who);
  return things.sort(({ [ROOM]: a }, { [ROOM]: b }) => a.since - b.since || a.who - b.who);
}

/** Spawn does not always tell the others who somebody is, so everybody writes it down as soon as it is known. */
function introduce() {
  if (!mine || !me.name || me.name === written) return;
  written = me.name;
  mine[ROOM].name = written;
}

export const together = {
  /** Everybody here, this player among them, in the same order on every device: whoever came first, first. */
  people() {
    introduce();
    const people = everybody().map(({ player, [ROOM]: card }) => ({
      id: String(card.who),
      name: player.name || card.name || "Guest",
    }));
    for (const id of seen.keys()) if (!people.some((person) => person.id === id)) seen.delete(id);
    return people;
  },

  /** This player's id, or "" while the room is still being found. It is another one after the page was reloaded. */
  me: () => (mine ? String(who) : ""),

  /** Replaces what everybody else can see of this player. */
  show(bytes) {
    if (bytes.length > MOST) throw new RangeError(`a player can show ${MOST} bytes, not ${bytes.length}`);
    count++;
    shown = pack(bytes, count);
    if (mine) mine[ROOM].shown = shown;
  },

  /** What somebody shows right now, or null. The same object until it changes. */
  look(id) {
    const thing = everybody().find(({ [ROOM]: card }) => String(card.who) === id);
    if (!thing) return null;
    const now = thing[ROOM].shown;
    const before = seen.get(id);
    if (before?.head === now[0]) return before.bytes;
    const after = { head: now[0], bytes: unpack(now) };
    seen.set(id, after);
    return after.bytes;
  },

  /** Lets the player invite friends. Works only while a press is being handled. */
  invite: () => open("spawn:invite"),
};

/** Tells which thing belongs to whoever plays here. In another room it is another one. */
export function enter(thing) {
  if (thing === mine) return;
  mine = thing;
  written = "";
  if (thing) Object.assign(thing[ROOM], { who, since: time.now, shown });
}
