// Mouse, finger or keys: where the archer looks, and how far the bow is drawn.
//
// Hold to draw, let go to loose. A mouse aims all the time, a finger while it is down.

/** Seconds until the bow is fully drawn, and until the arms begin to shake. */
const DRAWING = 0.85;
const TIRED = 3.2;
/** Less than this is no shot: the archer lets the string down again. */
export const LEAST = 0.35;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

export class Aim {
  /** Away from the way to the mark, in radians. */
  turn = 0;
  tilt = 0;
  /** Seconds that the bow has been held, or null. */
  held = null;
  /** Whether anybody plays. Behind the menu the game shoots by itself. */
  isPlayed = false;
  isAllowed = false;
  /** Whether a finger or a button is down. Whoever is too early draws as soon as the arrow is on the string. */
  #isWanted = false;
  #last = null;
  #onLoose;

  constructor(view, onLoose) {
    this.#onLoose = onLoose;
    view.addEventListener("pointerdown", (event) => this.#down(event, view));
    window.addEventListener("pointermove", (event) => this.#move(event));
    window.addEventListener("pointerup", () => this.release());
    window.addEventListener("pointercancel", () => this.cancel());
    window.addEventListener("keydown", ({ code, repeat }) => {
      if (code === "Space" && !repeat && this.isPlayed) this.#isWanted = true;
    });
    window.addEventListener("keyup", ({ code }) => {
      if (code === "Space") this.release();
    });
  }

  get drawn() {
    if (this.held === null) return 0;
    const share = Math.min(this.held / DRAWING, 1);
    return 1 - (1 - share) ** 2;
  }

  /** From 0 to 1: how much the arms shake. */
  get strain() {
    return this.held === null ? 0 : clamp((this.held - TIRED) / 3, 0, 1) + 0.12 * this.drawn;
  }

  pull() {
    if (this.isAllowed && this.held === null) this.held = 0;
  }

  release() {
    const { drawn } = this;
    this.cancel();
    if (drawn >= LEAST && this.isAllowed) this.#onLoose(drawn);
  }

  /** Lets the string down without a shot. */
  cancel() {
    this.#isWanted = false;
    this.#last = null;
    this.held = null;
  }

  step(seconds) {
    if (this.held !== null) this.held += seconds;
    else if (this.#isWanted) this.pull();
  }

  /** Looks ahead again, for the next mark. */
  reset() {
    this.turn = this.tilt = 0;
    this.held = null;
  }

  #down(event, view) {
    if (!this.isPlayed) return;
    this.#isWanted = true;
    this.#last = [event.clientX, event.clientY];
    if (event.pointerType === "mouse" && document.pointerLockElement !== view) {
      // Not every browser allows it, and the game can be played without.
      Promise.resolve(view.requestPointerLock?.()).catch(() => {});
    }
  }

  #move(event) {
    let [across, down] = [event.movementX ?? 0, event.movementY ?? 0];
    if (!document.pointerLockElement) {
      if (!this.#last) return;
      [across, down] = [event.clientX - this.#last[0], event.clientY - this.#last[1]];
      this.#last = [event.clientX, event.clientY];
    }
    if (!this.isAllowed || !this.isPlayed) return;
    // A full display is worth the same angle on every device. Aiming gets finer as the bow is drawn.
    const finer = (event.pointerType === "touch" ? 1.15 : 0.95) * (1 - 0.45 * this.drawn);
    const scale = finer / Math.max(Math.min(window.innerWidth, window.innerHeight), 500);
    this.turn = clamp(this.turn + across * scale, -1.1, 1.1);
    this.tilt = clamp(this.tilt - down * scale, -0.5, 0.75);
  }
}
