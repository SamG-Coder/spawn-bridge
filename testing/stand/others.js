// The other players: tabs and frames of the same browser that show the same game.
//
// Spawn sends whatever changes on a thing to everybody in the room. Here a `BroadcastChannel` does.

import { kinds, remove, Thing, world } from "./things.js";

/** Milliseconds between two signs of life, and after how many without one somebody counts as gone. */
const BEAT = 1000;
const PATIENCE = 4000;

export class Others {
  #channel;
  #me;
  /** What was last sent about our things, by their ids. */
  #sent = new Map();
  /** Everybody else, by id, with the time of their last sign of life. */
  #heard = new Map();

  constructor(name, me) {
    this.#me = me;
    this.#channel = new BroadcastChannel(`spawn-bridge ${name}`);
    this.#channel.onmessage = ({ data }) => this.#hear(data);
    this.#say({ kind: "hello" });
    setInterval(() => this.#beat(), BEAT);
    addEventListener("pagehide", () => this.#say({ kind: "bye" }));
  }

  /** Sends whatever has changed on our things since the last frame, except on those that are for us alone. */
  send() {
    for (const thing of world) {
      if (!thing.isOurs || !thing.player || thing.isPrivate) continue;
      const shared = sharedOf(thing);
      const text = JSON.stringify(shared);
      if (Object.keys(shared).length === 0 || this.#sent.get(thing.id) === text) continue;
      this.#sent.set(thing.id, text);
      this.#say({ kind: "thing", id: thing.id, shared });
    }
  }

  #say(words) {
    this.#channel.postMessage({ ...words, player: { ...this.#me } });
  }

  #beat() {
    this.#say({ kind: "here" });
    for (const [id, moment] of this.#heard) if (performance.now() - moment > PATIENCE) this.#forget(id);
  }

  #hear({ kind, id, shared, player }) {
    if (kind === "bye") {
      this.#forget(player.id);
      return;
    }
    const isNew = !this.#heard.has(player.id);
    this.#heard.set(player.id, performance.now());
    // Whoever has just come knows nothing yet.
    if (isNew || kind === "hello") this.#sent.clear();
    if (kind !== "thing") return;
    const known = [...world].find((thing) => thing.id === id);
    if (!known) new Thing({ ...shared, player }, { id, isOurs: false });
    else for (const [name, value] of Object.entries(shared)) Object.assign(known[name], value);
  }

  #forget(id) {
    this.#heard.delete(id);
    for (const thing of world) if (!thing.isOurs && thing.player?.id === id) remove(thing);
  }
}

/** What others may know of a thing. Boxes and everything else that is local stay here. */
function sharedOf(thing) {
  const names = thing.properties.filter((name) => !kinds.get(name).local && !kinds.get(name).job);
  return Object.fromEntries(names.filter((name) => !isHands(name)).map((name) => [name, plain(thing[name])]));
}

/** Keys that are held change all the time, and nobody asks about those of somebody else. */
const isHands = (name) => Object.values(kinds.get(name).schema).includes("button");

/** Typed arrays become objects in JSON, but everybody expects lists. */
function plain(value) {
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, field]) => [name, ArrayBuffer.isView(field) ? [...field] : field]),
  );
}
