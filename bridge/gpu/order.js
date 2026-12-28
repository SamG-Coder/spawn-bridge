// Which shaders are asked for first. Spawn makes about eight at a time, in the order in which passes first ask for
// them, and leaves out, without a word, whatever needs one that is not made yet. Whoever comes for the first time waits
// for all without which there is no picture. So:
//
// - The longest of those go first. All others that run in every picture ask a moment later (`late`).
// - The longest of all that a picture can do without for a while are asked for only when there is one (`last`), a few
//   at a time. Until then a short one can stand in for them (`until`).
//
// No other pass may draw to the targets of the last ones: Spawn makes the shaders of all passes that share a target as
// soon as any of these runs. Passes that run only once must not be late: their one time would be over.

/** Milliseconds after the first picture. They reach into the next one, whatever that one takes. */
const LATER = 150;
/** People play while the last ones are made: one at a time for so many cores. */
const CORES = 4;

const once = () => 1;

export class Order {
  #labels;
  #atOnce;
  #opens = Infinity;
  /** How many of the last have been asked for, and how many are made. */
  #asked = 0;
  #made = 0;

  /** `last` has the labels of the longest, in the order in which one would miss them. */
  constructor(last = [], { cores = globalThis.navigator?.hardwareConcurrency ?? CORES } = {}) {
    this.#labels = last;
    this.#atOnce = Math.max(Math.floor(cores / CORES), 1);
  }

  /** How often a pass runs that lets the longest go before: `times` of a pass, but nothing at the very beginning. */
  late(times = once) {
    return () => {
      const now = performance.now();
      if (this.#opens === Infinity) this.#opens = now + LATER;
      return now < this.#opens ? 0 : times();
    };
  }

  /** The same for one of the last: nothing until it is asked for. */
  last(label, times = once) {
    const place = this.#labels.indexOf(label);
    if (place < 0) throw new Error(`${label} is not among the last`);
    return () => (place < this.#asked ? times() : 0);
  }

  /** And for a short one that stands in for some of them: once in each picture, until these are made. */
  until(...labels) {
    return () => Number(labels.some((label) => this.#labels.indexOf(label) >= this.#made));
  }

  /**
   * To be called for each picture, from the first that can be seen. `areMade` says whether nothing is in the making, as
   * `ready.js` finds out. Then those that were asked for are there, and the next ones are asked for. Returns whether it
   * has asked: the engine takes some pictures to say that something is in the making again.
   */
  asks(areMade) {
    if (!areMade || this.areAllMade) return false;
    this.#made = this.#asked;
    this.#asked = Math.min(this.#asked + this.#atOnce, this.#labels.length);
    return this.#asked > this.#made;
  }

  /** Whether nothing stands in for anything any more. */
  get areAllMade() {
    return this.#made === this.#labels.length;
  }

  /** Where all shaders are made before the first picture, as on the plain card, nothing has to wait. */
  asksAll() {
    this.#asked = this.#labels.length;
    this.#made = this.#asked;
    this.#opens = 0;
  }
}
