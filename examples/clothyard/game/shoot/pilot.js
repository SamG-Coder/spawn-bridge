// Shoots by itself, for the picture behind the menu, for films and for tests. It is good, but not perfect.

import { aimAt } from "./flight.js";
import { middleOf } from "./marks.js";

export class Pilot {
  /** `error` is in radians: how far it may miss what it aims at. */
  constructor(random, error = 0.0035) {
    this.random = random;
    this.error = error;
    this.next();
  }

  /** Makes up its mind about the next shot. */
  next() {
    this.wait = 0.5 + this.random() * 0.4;
    this.off = [this.random() - 0.5, this.random() - 0.5].map((value) => value * 2 * this.error);
  }

  /** Moves the aim, draws, and lets go. `eye` is where arrows start from. */
  step(aim, { stand, height, wind, time, eye }, seconds) {
    if (!aim.isAllowed) return;
    // A moving mark is not there any more when the arrow arrives.
    const flight = stand.distance / 51;
    const at = middleOf(stand, height, time + flight + 0.1);
    if (stand.kind === "boar") {
      at[0] += Math.cos(stand.heading) * 0.2;
      at[2] += Math.sin(stand.heading) * 0.2;
    }
    const [turn, tilt] = aimAt(eye, at, wind);
    const goal = [turn - stand.heading + this.off[0], tilt + this.off[1]];
    goal[0] = Math.atan2(Math.sin(goal[0]), Math.cos(goal[0]));
    const quick = 1 - Math.exp(-seconds * 5);
    aim.turn += (goal[0] - aim.turn) * quick;
    aim.tilt += (goal[1] - aim.tilt) * quick;
    this.wait -= seconds;
    if (this.wait < 0) aim.pull();
    if (aim.held > 1.5) {
      aim.turn = goal[0];
      aim.tilt = goal[1];
      aim.release();
      this.next();
    }
  }
}
