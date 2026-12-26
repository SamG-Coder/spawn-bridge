// Reads the paths of drawings that consist of straight lines and parts of circles.

/** How far a part of an arc may bulge, in units of its drawing, for browsers to take it for a straight line. */
const FLAT = 0.5;
/** The largest part of a circle that browsers draw in one go. */
const THIRD = (2 * Math.PI) / 3;

/** A straight piece, from one point to another. */
class Straight {
  constructor(start, end) {
    this.start = start;
    this.end = end;
    this.length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  }

  /** How long browsers think it is. */
  measured() {
    return this.length;
  }

  /** The piece between two shares of its length. */
  between(from, to) {
    return new Straight(this.#at(from), this.#at(to));
  }

  #at(share) {
    return this.start.map((start, axis) => start + (this.end[axis] - start) * share);
  }
}

/** A part of a circle, which begins at the angle `from` and goes on for `turn`, clockwise if that is positive. */
class Arc {
  constructor(center, radius, from, turn) {
    Object.assign(this, { center, radius, from, turn });
    this.length = Math.abs(turn) * radius;
  }

  get start() {
    return this.#at(this.from);
  }

  get end() {
    return this.#at(this.from + this.turn);
  }

  /**
   * How long browsers think it is where a drawing gives its paths a length of their own. They halve an arc until its
   * parts are flat enough and add up the chords of those, which comes to less than its length.
   */
  measured(scale) {
    const count = Math.ceil(Math.abs(this.turn) / THIRD);
    const turn = this.turn / count;
    let length = 0;
    for (let index = 0; index < count; index += 1) length += this.#chords(this.from + index * turn, turn, FLAT * scale);
    return length;
  }

  #chords(from, turn, flat) {
    const middle = from + turn / 2;
    const [across, down] = [Math.abs(Math.cos(middle)), Math.abs(Math.sin(middle))];
    const bulge = this.radius * (1 - Math.cos(turn / 2)) * Math.max(across, down);
    if (bulge <= flat) return 2 * this.radius * Math.sin(Math.abs(turn) / 2);
    return this.#chords(from, turn / 2, flat) + this.#chords(middle, turn / 2, flat);
  }

  /** The piece between two shares of its length. */
  between(from, to) {
    return new Arc(this.center, this.radius, this.from + this.turn * from, this.turn * (to - from));
  }

  #at(angle) {
    return [this.center[0] + this.radius * Math.cos(angle), this.center[1] + this.radius * Math.sin(angle)];
  }
}

/** The part of a circle that `A radius radius 0 isLarge isClockwise x y` means. */
function arcBetween([x0, y0], [x1, y1], radius, isLarge, isClockwise) {
  const chord = Math.hypot(x1 - x0, y1 - y0);
  const away = Math.sqrt(Math.max(radius ** 2 - (chord / 2) ** 2, 0)) * (isLarge === isClockwise ? -1 : 1);
  const center = [(x0 + x1) / 2 - (away * (y1 - y0)) / chord, (y0 + y1) / 2 + (away * (x1 - x0)) / chord];
  const [from, to] = [[x0, y0], [x1, y1]].map(([x, y]) => Math.atan2(y - center[1], x - center[0]));
  const around = 2 * Math.PI;
  const turn = (((to - from) % around) + around) % around;
  return new Arc(center, radius, from, isClockwise ? turn : turn - around);
}

/**
 * The unbroken lines of a path, each as a list of its pieces. `place(x, y)` says where a point of the drawing lies, and
 * `scale` how large its units are there. Drawings that move only use absolute coordinates.
 */
export function readPath(text, place, scale) {
  const lines = [];
  let [x, y] = [0, 0];
  const go = (toX, toY, piece) => {
    lines.at(-1).push(piece(place(x, y), place(toX, toY)));
    [x, y] = [toX, toY];
  };
  const straight = (start, end) => new Straight(start, end);
  for (const [, command, rest] of text.matchAll(/([MHVA])([^MHVA]*)/g)) {
    const numbers = rest.match(/-?(\d+\.?\d*|\.\d+)/g).map(Number);
    if (command === "M") {
      lines.push([]);
      [x, y] = numbers;
    } else if (command === "H") go(numbers[0], y, straight);
    else if (command === "V") go(x, numbers[0], straight);
    else {
      const [radius, , , isLarge, isClockwise, toX, toY] = numbers;
      go(toX, toY, (start, end) => arcBetween(start, end, radius * scale, isLarge, isClockwise));
    }
  }
  return lines;
}
