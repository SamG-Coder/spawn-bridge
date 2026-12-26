// Friends in the same wood. Everybody shoots at the same marks, and sees the arrows of the others arrive.
//
// Nobody sends the way of an arrow. How it was loosed is enough: it flies by the same rules everywhere.

const VERSION = 1;
const SIZE = 25;
/** Seconds between two looks at the room. */
const PAUSE = 1 / 12;

const room = () => window.host?.room;

/** Where somebody stands, where they look, their points, and the last arrow they have loosed. */
export function written({ stand, turn, tilt, drawn, score, shot }) {
  const view = new DataView(new ArrayBuffer(SIZE));
  view.setUint8(0, VERSION);
  view.setUint8(1, stand);
  view.setInt16(2, turn * 8000);
  view.setInt16(4, tilt * 8000);
  view.setUint8(6, drawn * 255);
  view.setUint16(7, score);
  view.setUint16(9, shot.number);
  view.setUint8(11, shot.stand);
  view.setFloat32(12, shot.turn);
  view.setFloat32(16, shot.tilt);
  view.setUint8(20, shot.drawn * 255);
  return new Uint8Array(view.buffer);
}

/** The same again, or null if somebody plays another version. */
export function read(bytes) {
  if (bytes.byteLength !== SIZE || bytes[0] !== VERSION) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, SIZE);
  return {
    stand: view.getUint8(1),
    turn: view.getInt16(2) / 8000,
    tilt: view.getInt16(4) / 8000,
    drawn: view.getUint8(6) / 255,
    score: view.getUint16(7),
    shot: {
      number: view.getUint16(9),
      stand: view.getUint8(11),
      turn: view.getFloat32(12),
      tilt: view.getFloat32(16),
      drawn: view.getUint8(20) / 255,
    },
  };
}

export class Friends {
  /** Everybody else, as `{ id, name, stand, turn, score }`. */
  all = [];
  #wait = 0;
  /** The number of the last arrow that we know of somebody. */
  #known = new Map();

  /** `own` is what others may see, and `onShot(shot, id)` is called for every arrow of somebody else. */
  step(own, seconds, onShot) {
    this.#wait -= seconds;
    if (!room() || this.#wait > 0) return;
    this.#wait = PAUSE;
    room().show(written(own));
    this.all = [];
    for (const { id, name } of room().people()) {
      const bytes = id === room().me() ? null : room().look(id);
      const shown = bytes && read(bytes);
      if (!shown) continue;
      this.all.push({ id, name, ...shown });
      const { number } = shown.shot;
      // What they shot before we came is not news.
      if (this.#known.has(id) && this.#known.get(id) !== number && number > 0) onShot(shown.shot, id);
      this.#known.set(id, number);
    }
  }
}

/** The best results of everybody, or nothing where there are no boards. */
export async function bestOfAll() {
  try {
    return (await window.host?.boards.top("points")) ?? [];
  } catch {
    return [];
  }
}

export const handIn = (score) => window.host?.boards.submit("points", score);
