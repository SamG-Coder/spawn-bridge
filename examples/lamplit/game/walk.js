// Walking around: W, A, S and D or the arrows, and the mouse, held down, to look.

import { DEEP, WIDE } from "./room.js";

/** Metres a second, how high the eyes are, and how much a pixel of the mouse turns. */
const [SPEED, EYES, TURN] = [1.6, 1.58, 0.0032];
/** Nobody walks through a wall. */
const [ASIDE, AHEAD] = [WIDE - 0.3, DEEP - 0.3];
const KEYS = {
  ...{ KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1] },
  ...{ KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] },
};

export class Walk {
  #held = new Set();
  /** Where one looks: 0 is towards the window. */
  turn = -0.42;
  tilt = -0.2;
  at = [-1.45, EYES, 1.6];

  constructor(window) {
    window.addEventListener("keydown", ({ code }) => this.#held.add(code));
    window.addEventListener("keyup", ({ code }) => this.#held.delete(code));
    window.addEventListener("blur", () => this.#held.clear());
    window.addEventListener("pointermove", ({ buttons, movementX, movementY }) => {
      if (!buttons) return;
      this.turn -= movementX * TURN;
      this.tilt = Math.min(Math.max(this.tilt - movementY * TURN, -1.4), 1.4);
    });
  }

  /** Goes on for so many seconds, and returns the camera. */
  goes(seconds) {
    const [c, s] = [Math.cos(this.turn), Math.sin(this.turn)];
    for (const code of this.#held) {
      const [side, ahead] = KEYS[code] ?? [0, 0];
      this.at[0] += (c * side - s * ahead) * SPEED * seconds;
      this.at[2] += (-s * side - c * ahead) * SPEED * seconds;
    }
    this.at[0] = Math.min(Math.max(this.at[0], -ASIDE), ASIDE);
    this.at[2] = Math.min(Math.max(this.at[2], -AHEAD), AHEAD);
    const [x, y, z] = this.at;
    const level = Math.cos(this.tilt);
    return { at: [x, y, z], towards: [x - s * level, y + Math.sin(this.tilt), z - c * level], field: 58 };
  }
}
