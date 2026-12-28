// Numbers that players show to each other all the time, above all where they are. Signs come 15 times a second at most,
// and some of them late. So what somebody sees of the others is a little behind, and moves from one sign to the next.

/** Milliseconds between two signs while something changes, and while nothing does. */
const [QUICK, SLOW] = [66, 500];
/** Milliseconds that the others are seen behind their latest signs. A sign that comes later than this makes a jerk. */
const BEHIND = 150;
/** Milliseconds without any sign after which somebody counts as gone. Their page may be hidden, or their line dead. */
const SILENT = 10_000;
/** By how much two clocks may drift apart, as a share of the time. */
const DRIFT = 0.01;
/** Signs that are remembered of somebody. Two are needed, and a few more when several come at once. */
const MANY = 32;

/** Bytes before the numbers: two for the version, two for how many they are, and eight for when they were shown. */
const HEAD = 12;

function write(version, time, numbers, more) {
  const end = HEAD + 4 * numbers.length;
  const bytes = new Uint8Array(end + more.length);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, version, true);
  view.setUint16(2, numbers.length, true);
  view.setFloat64(4, time, true);
  numbers.forEach((number, index) => view.setFloat32(HEAD + 4 * index, number, true));
  bytes.set(more, end);
  return bytes;
}

/** Reads a sign as a whole or not at all: it was written on the device of somebody else. */
function read(bytes, version) {
  if (bytes.length < HEAD) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const [count, time] = [view.getUint16(2, true), view.getFloat64(4, true)];
  const end = HEAD + 4 * count;
  if (view.getUint16(0, true) !== version || bytes.length < end || !Number.isFinite(time)) return null;
  const numbers = Array.from({ length: count }, (_, index) => view.getFloat32(HEAD + 4 * index, true));
  return numbers.every(Number.isFinite) ? { time, numbers, more: bytes.slice(end) } : null;
}

/** The short way round from one angle to another. */
const turn = (from, to) => to - from - 2 * Math.PI * Math.round((to - from) / (2 * Math.PI));

/** What is known of one of the others. */
class Somebody {
  /** The bytes that were read last. The room hands out the same ones until they change. */
  bytes = null;
  more = null;
  heard = -Infinity;
  #signs = [];
  /** By how much their clock is behind ours, together with the way of the fastest sign. */
  #lead = Infinity;

  hears(bytes, version, now) {
    this.bytes = bytes;
    const sign = read(bytes, version);
    if (!sign) {
      this.#signs = [];
      return;
    }
    const last = this.#signs.at(-1);
    if (last?.numbers.length !== sign.numbers.length) this.#signs = [];
    else if (sign.time <= last.time) return;
    // Whoever stands still shows it rarely. They have not been on their way since the last sign, but only just now.
    else if (sign.time - last.time > 2 * QUICK) this.#signs.push({ ...last, time: sign.time - QUICK });
    this.#signs.push(sign);
    this.#signs.splice(0, this.#signs.length - MANY);
    const slack = Number.isFinite(this.heard) ? DRIFT * (now - this.heard) : 0;
    this.#lead = Math.min(now - sign.time, this.#lead + slack);
    this.heard = now;
    this.more = sign.more;
  }

  isThere(now) {
    return this.#signs.length > 0 && now - this.heard < SILENT;
  }

  /** The numbers at this moment. Those with the indices in `angles` turn the short way round. */
  at(now, angles) {
    const time = now - this.#lead - BEHIND;
    while (this.#signs.length > 1 && this.#signs[1].time <= time) this.#signs.shift();
    const [from, to] = this.#signs;
    if (!to || time <= from.time) return [...from.numbers];
    const share = (time - from.time) / (to.time - from.time);
    return from.numbers.map((number, index) => {
      const way = angles.includes(index) ? turn(number, to.numbers[index]) : to.numbers[index] - number;
      return number + share * way;
    });
  }
}

const NOTHING = new Uint8Array(0);

export class Track {
  #room;
  #version;
  #angles;
  #clock;
  /** What was shown last, and when. */
  #shown = null;
  #then = -Infinity;
  #others = new Map();

  /**
   * `room` is that of `room.js`. Whoever shows another `version` is not seen: change it whenever the numbers get
   * another meaning. `angles` are the indices of numbers that are angles, in radians.
   */
  constructor(room, { version = 1, angles = [], clock = Date.now } = {}) {
    [this.#room, this.#version, this.#angles, this.#clock] = [room, version, angles, clock];
  }

  /** Shows these numbers to the others, and some bytes for everything else. Call it in every frame. */
  show(numbers, more = NOTHING) {
    const now = this.#clock();
    const isSame = (list, before) => list.length === before.length && list.every((one, index) => one === before[index]);
    const isOld = this.#shown && isSame(numbers, this.#shown.numbers) && isSame(more, this.#shown.more);
    if (now - this.#then < (isOld ? SLOW : QUICK)) return;
    this.#then = now;
    this.#shown = { numbers: [...numbers], more: more.slice() };
    this.#room.show(write(this.#version, now, numbers, more));
  }

  /** Shows nothing any more. The others see at once that this player is gone. */
  hide() {
    [this.#shown, this.#then] = [null, -Infinity];
    this.#room.show(NOTHING);
  }

  /** Everybody else who shows something, as `{ id, name, numbers, more }`, with the numbers of this moment. */
  others() {
    const now = this.#clock();
    const people = this.#room.people().filter(({ id }) => id !== this.#room.me());
    for (const id of this.#others.keys()) if (!people.some((one) => one.id === id)) this.#others.delete(id);
    return people.flatMap(({ id, name }) => {
      const bytes = this.#room.look(id);
      if (!bytes) {
        this.#others.delete(id);
        return [];
      }
      if (!this.#others.has(id)) this.#others.set(id, new Somebody());
      const one = this.#others.get(id);
      if (bytes !== one.bytes) one.hears(bytes, this.#version, now);
      return one.isThere(now) ? [{ id, name, numbers: one.at(now, this.#angles), more: one.more }] : [];
    });
  }
}
