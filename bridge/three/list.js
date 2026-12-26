// The pieces that one part of the picture draws in a frame, in the order it draws them.

/** So many entries can be told apart within one distance. */
const ENTRIES = 2 ** 20;
/** Distances are sorted in steps of this many to a unit. */
const FINE = 64;
/** Nothing is farther away than this many steps. */
const FAR = 2 ** 28;

export class List {
  #keys = new Float64Array(256);
  #entries = new Uint32Array(256 * 3);
  #length = 0;
  #pieces = new Uint32Array(1024);
  /** How many pieces there are. */
  count = 0;

  /** `isFarFirst` is for what can be seen through. The other way round, less is drawn that something hides later. */
  constructor(isFarFirst = false) {
    this.isFarFirst = isFarFirst;
  }

  clear() {
    this.#length = 0;
    this.count = 0;
  }

  /** Adds `pieces` of the same thing, which lie in the indices one after another from `first` on. */
  add(distance, order, thing, first, pieces) {
    if (this.#length === this.#keys.length) this.#grow();
    const steps = Math.min(Math.max(Math.round(distance * FINE), 0), FAR - 1);
    const far = this.isFarFirst ? FAR - 1 - steps : steps;
    this.#keys[this.#length] = (order * FAR + far) * ENTRIES + this.#length;
    this.#entries.set([thing, first, pieces], this.#length * 3);
    this.#length += 1;
    this.count += pieces;
  }

  #grow() {
    const [keys, entries] = [this.#keys, this.#entries];
    this.#keys = new Float64Array(keys.length * 2);
    this.#entries = new Uint32Array(entries.length * 2);
    this.#keys.set(keys);
    this.#entries.set(entries);
  }

  /** All pieces in their order: for each its thing and the first of its indices. Good until the next call. */
  sorted(size) {
    if (this.#pieces.length < this.count * 2) this.#pieces = new Uint32Array(this.count * 3);
    const keys = this.#keys.subarray(0, this.#length).sort();
    let at = 0;
    for (const key of keys) {
      const entry = (((key % ENTRIES) + ENTRIES) % ENTRIES) * 3;
      const [thing, first, pieces] = [this.#entries[entry], this.#entries[entry + 1], this.#entries[entry + 2]];
      for (let piece = 0; piece < pieces; piece += 1) {
        this.#pieces[at++] = thing;
        this.#pieces[at++] = first + piece * size;
      }
    }
    return this.#pieces;
  }
}
