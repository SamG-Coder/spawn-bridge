// Bytes as Spawn can send them: a list of whole numbers. The first of them tells how many bytes there are, and is
// another one for every letter, so that a look at it is enough to know whether something has changed.

/** Bits for the length. */
const LENGTH = 13;

/** The most bytes in a letter. Everybody in the room gets all of them again whenever one changes. */
export const MOST = 2 ** LENGTH - 1;

export function pack(bytes, number) {
  const words = new Uint32Array(1 + Math.ceil(bytes.length / 4));
  words[0] = ((number << LENGTH) | bytes.length) >>> 0;
  new Uint8Array(words.buffer, 4).set(bytes);
  return words;
}

/** The bytes of a letter, or null when it does not say anything. */
export function unpack(letter) {
  const words = Uint32Array.from(letter);
  const length = words[0] & MOST;
  return length ? new Uint8Array(words.buffer, 4, length) : null;
}
