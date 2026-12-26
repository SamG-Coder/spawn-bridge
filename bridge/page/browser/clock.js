// The page's own time, in milliseconds.
//
// Spawn tells a frame when its picture will be seen, a browser tells it when it began. The game counts on the latter:
// it knows by itself how much later a picture is seen, and it places every press in time. The events that Spawn hands
// on carry the real time already.

/** How much of the way the measured lead moves to a new value in a frame: little, so that motion stays even. */
const FOLLOW = 0.05;

/** How far ahead of the present the times lie that Spawn gives. */
let lead = null;
/** For how long the page has stood still so far. */
let lost = 0;
/** When the last frame came, on Spawn's clock. */
let last = 0;
/** When that happened which the page is being told about between two frames, if it is. */
let happened = null;

export const clock = {
  /** When the current frame began. */
  now: 0,

  /** What `performance.now()` says on the page. */
  present: () => happened ?? performance.now() - lost,

  /** The page's time for a moment on Spawn's clock. */
  at: (moment) => moment - lost,
};

/** A frame begins whose picture will be seen at `seen`. */
export function begin(seen) {
  last = performance.now();
  const ahead = seen - last;
  lead = lead === null ? ahead : lead + (ahead - lead) * FOLLOW;
  clock.now = Math.max(clock.now, seen - lead - lost);
}

/**
 * Does something about what happened at a moment on Spawn's clock. That moment is the present as long as it takes:
 * between two frames Spawn's own `performance.now()` tells the time of another clock.
 */
export function during(moment, act) {
  happened = clock.at(moment);
  act();
  happened = null;
}

/** A frame comes in which the page must not go on. No time passes on it. */
export function hold() {
  const present = performance.now();
  lost += present - last;
  last = present;
}
