// Chance that can be repeated: the same seed gives the same numbers everywhere.

export function chance(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export const between = (random, from, to) => from + (to - from) * random();

/** The number of a day, which is the seed of its wood. Everybody in the world has the same one. */
export const today = (now = Date.now()) => Math.floor(now / 86_400_000);
