// How long each pass takes on the card, as far as the browser tells. Every piece of work gets two moments, and the
// answer comes a few pictures later.

/** Moments that can be told in one picture. */
const MOMENTS = 2048;
/** Nanoseconds in a millisecond. */
const NANO = 1e6;

export class Clock {
  #isBusy = false;
  /** For each piece of work whose it is. Its two moments lie at the same place. */
  #used = [];

  /** Null if the card cannot tell. */
  static of(device) {
    return device.features.has("timestamp-query") ? new Clock(device) : null;
  }

  constructor(device) {
    const { QUERY_RESOLVE, COPY_SRC, COPY_DST, MAP_READ } = GPUBufferUsage;
    const size = 8 * MOMENTS;
    this.set = device.createQuerySet({ type: "timestamp", count: MOMENTS });
    this.buffer = device.createBuffer({ size, usage: QUERY_RESOLVE | COPY_SRC });
    this.copy = device.createBuffer({ size, usage: COPY_DST | MAP_READ });
  }

  /** A picture begins. */
  begin() {
    if (!this.#isBusy) this.#used = [];
  }

  /** What a pass has to be given for its moments, or nothing. */
  stamps(whose) {
    if (this.#isBusy || 2 * this.#used.length >= MOMENTS) return undefined;
    const at = 2 * this.#used.push(whose) - 2;
    return { querySet: this.set, beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 };
  }

  /** The picture is over. Promises [whose, milliseconds] for all pieces, or null if the last answer is still coming. */
  async end(queue, encoder) {
    if (this.#isBusy) return null;
    encoder.resolveQuerySet(this.set, 0, MOMENTS, this.buffer, 0);
    encoder.copyBufferToBuffer(this.buffer, 0, this.copy, 0, this.buffer.size);
    queue.submit([encoder.finish()]);
    this.#isBusy = true;
    const used = this.#used;
    await this.copy.mapAsync(GPUMapMode.READ);
    const all = new BigInt64Array(this.copy.getMappedRange());
    const took = used.map((whose, i) => [whose, Math.max(Number(all[2 * i + 1] - all[2 * i]), 0) / NANO]);
    this.copy.unmap();
    this.#isBusy = false;
    return took;
  }
}
