// `createScriptProcessor()`: sound that a game makes itself, sample by sample. Emulators, synthesizers and most
// programs in WebAssembly play like that.
//
// A browser asks the game for the next block whenever its sound runs short. Spawn plays its sound somewhere else than
// where the game runs, so nothing there can ask. Here every block is a recording of its own that begins exactly where
// the one before ends, and in each frame the game is asked for as many as are missing to a small store. So the sound
// can never fall behind the game for good, however unlike the clocks of picture and sound are.

import { attempt } from "./tasks.js";

/** Samples of a block that browsers allow, and what they get who leave the choice to the browser. */
const SIZES = [256, 512, 1024, 2048, 4096, 8192, 16384];
const CHOICE = 1024;

/** Seconds of sound that lie ready. After a gap there are more, because frames come unevenly, and slowly less again. */
const AHEAD = { least: 0.06, most: 0.2, more: 1.5, less: 0.9995 };

/** Everything that is connected, and therefore heard. */
const heard = new Set();

class Processor {
  /** What the game gets: whatever it connects to this is taken in, but nothing of it can be handed on. */
  node;
  #context;
  #out;
  #channels;
  #silence;
  #targets = new Set();
  #listeners = new Set();
  /** When the next block begins, on the clock of the sound. */
  #next = 0;
  #ahead = AHEAD.least;

  constructor(context, size, inputs, outputs) {
    this.#context = context;
    this.#channels = outputs;
    this.#out = context.createGain();
    this.node = context.createGain();
    this.node.gain.value = 0;
    Object.assign(this.node, {
      bufferSize: size,
      onaudioprocess: null,
      connect: (target, ...details) => {
        this.#out.connect(target, ...details);
        this.#targets.add(target);
        heard.add(this);
        return target;
      },
      disconnect: (...details) => {
        this.#out.disconnect(...details);
        if (details.length > 0) this.#targets.delete(details[0]);
        else this.#targets.clear();
        if (this.#targets.size === 0) heard.delete(this);
      },
      addEventListener: (kind, listener) => kind === "audioprocess" && this.#listeners.add(listener),
      removeEventListener: (_, listener) => this.#listeners.delete(listener),
    });
    this.#silence = context.createBuffer(Math.max(inputs, 1), size, context.sampleRate);
  }

  /** Fills up what has been heard since the last frame. */
  turn() {
    const { state, currentTime: now, sampleRate } = this.#context;
    if (state === "closed") heard.delete(this);
    if (state !== "running") return;
    if (this.#next < now) {
      if (this.#next > 0) this.#ahead = Math.min(this.#ahead * AHEAD.more, AHEAD.most);
      // Blocks begin at whole samples. Between two of them they would be worked out anew, and crackle at their ends.
      this.#next = Math.ceil((now + this.#ahead / 2) * sampleRate) / sampleRate;
    }
    this.#ahead = Math.max(this.#ahead * AHEAD.less, AHEAD.least);
    while (this.#next < now + this.#ahead && heard.has(this)) this.#make();
  }

  #make() {
    const { node } = this;
    const { sampleRate } = this.#context;
    const outputBuffer = this.#context.createBuffer(this.#channels, node.bufferSize, sampleRate);
    const details = { type: "audioprocess", target: node, currentTarget: node, playbackTime: this.#next };
    const event = { ...details, inputBuffer: this.#silence, outputBuffer };
    for (const listener of [node.onaudioprocess, ...this.#listeners]) if (listener) attempt(listener, event);
    const source = this.#context.createBufferSource();
    source.buffer = outputBuffer;
    source.connect(this.#out);
    source.start(this.#next);
    this.#next += node.bufferSize / sampleRate;
  }
}

/** Stands in for the method of a context. */
export function createScriptProcessor(context, size = 0, inputs = 2, outputs = 2) {
  if (size !== 0 && !SIZES.includes(size)) {
    throw new DOMException(`a block has ${SIZES.join(", ")} samples, not ${size}`, "IndexSizeError");
  }
  return new Processor(context, size || CHOICE, inputs, outputs).node;
}

/** A frame has begun: asks games for the sound that is missing by now. */
export function makeSound() {
  for (const processor of [...heard]) processor.turn();
}
