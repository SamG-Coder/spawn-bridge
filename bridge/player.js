// Looks for the things of whoever plays: the common one, which everybody in the room receives, and the one with what
// the game has saved, which nobody else does. They come a moment after the room does, and are others in another room.

import { isOwn } from "./page/browser/kept.js";

const COMMON = ["bridge/things/keys", "bridge/things/save", "bridge/things/room"];
const OWN = ["bridge/things/own"];

/** Seconds to wait for the second one if nothing says that there has to be one. Spawn may not give it to everybody. */
const PATIENCE = 2;

const isOurs = (thing, names) => thing !== null && thing.player === me && names.every((name) => thing[name]);
const ours = (names) => [...having(...names)].findLast((thing) => thing.player === me) ?? null;

export class Player {
  #arrives;
  #settles;
  #common = null;
  #own = null;
  /** Since when the common thing is there, and whether the game has got what is saved. */
  #since = 0;
  #isSettled = false;

  /**
   * `arrives(common)` hears of every other common thing, and of null while there is none. `settles(common, own)` hears
   * where what is saved lies. `own` is null if there is no such thing.
   */
  constructor({ arrives, settles }) {
    this.#arrives = arrives;
    this.#settles = settles;
  }

  /** Looks for both, in the frame of the second `now`. Returns whether the game can go on. */
  find(now) {
    if (!isOurs(this.#common, COMMON)) {
      this.#common = null;
      // As long as the room's clock stands still, nobody can say when they came.
      if (!me || !time.now) return false;
      this.#common = ours(COMMON);
      this.#arrives(this.#common);
      [this.#own, this.#since, this.#isSettled] = [null, now, false];
      if (!this.#common) return false;
    }
    if (isOurs(this.#own, OWN)) return true;
    this.#own = ours(OWN);
    const isTooLate = !this.#isSettled && !isOwn(this.#common) && now - this.#since > PATIENCE;
    if (this.#own || isTooLate) {
      this.#settles(this.#common, this.#own);
      this.#isSettled = true;
    }
    return this.#isSettled;
  }
}
