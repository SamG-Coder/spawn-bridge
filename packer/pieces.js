// Cuts files into pieces small enough for Spawn's store.
//
// What is in a file decides where it is cut, not how far along it is. Two files that share a long run of bytes share
// the pieces inside it, wherever that run lies. So a new version of a large file only costs what is new about it.

const MIB = 2 ** 20;
/** Fewest bytes in a piece, unless the file ends. */
export const LEAST = MIB;
/** Most bytes in a piece. The store takes 25 MiB, and packing may add a little to what is packed already. */
export const MOST = 24 * MIB;
/** The same for scripts in the game's folder. Spawn never finishes loading one of several megabytes. */
export const MOST_IN_SCRIPT = MIB / 2;
/** A cut lies where the running hash is below this: after another 2 MiB on average. */
const LIMIT = 2 ** 32 / (2 * MIB);

/** A random number for each value of a byte, the same ones forever (Mulberry32). */
const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let state = Math.imul(byte + 1, 0x6d2b79f5);
  state = Math.imul(state ^ (state >>> 15), state | 1);
  state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
  return state ^ (state >>> 14);
});

/** Splits bytes into pieces, in order and without gaps. None is longer than `most`. An empty file has none. */
export function pieces(bytes, most = MOST) {
  const found = [];
  for (let start = 0; start < bytes.length; ) {
    const end = start + lengthOf(bytes.subarray(start), most);
    found.push(bytes.subarray(start, end));
    start = end;
  }
  return found;
}

function lengthOf(bytes, longest) {
  const most = Math.min(bytes.length, longest);
  let hash = 0;
  for (let at = LEAST; at < most; at += 1) {
    // Every step pushes older bytes further out, so the hash knows only the last 32.
    hash = ((hash << 1) + TABLE[bytes[at]]) >>> 0;
    if (hash < LIMIT) return at + 1;
  }
  return most;
}
