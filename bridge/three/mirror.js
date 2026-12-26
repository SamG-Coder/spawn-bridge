// A list of numbers in our memory and on the graphics card. Only what has changed is sent.

export class Mirror {
  #start = Infinity;
  #end = 0;

  /** `buffer` is the array that a file exports as one of its `buffers`. */
  constructor(buffer) {
    this.buffer = buffer;
    this.numbers = new buffer.constructor(1024);
    this.isWhole = buffer instanceof Uint32Array;
  }

  /** Writes numbers. Those that were there already are not news. */
  write(start, values, length = values.length) {
    this.#hold(start + length);
    const { numbers, isWhole } = this;
    for (let index = 0; index < length; index += 1) {
      const value = isWhole ? values[index] : Math.fround(values[index]);
      const at = start + index;
      if (numbers[at] === value) continue;
      numbers[at] = value;
      if (at < this.#start) this.#start = at;
      if (at >= this.#end) this.#end = at + 1;
    }
  }

  #hold(size) {
    if (size <= this.numbers.length) return;
    const longer = new this.numbers.constructor(Math.max(size, this.numbers.length * 2));
    longer.set(this.numbers);
    this.numbers = longer;
  }

  send() {
    const [start, end] = [this.#start, this.#end];
    if (start >= end) return;
    [this.#start, this.#end] = [Infinity, 0];
    // The engine keeps what it gets, so it gets a copy.
    gpu.writeBuffer(this.buffer, start, end - start, this.numbers.slice(start, end));
  }
}
