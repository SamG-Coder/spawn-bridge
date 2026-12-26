// What the game wants done later: tasks, timers and frames.

/** What becomes of an error nobody has caught. Filled in by `page.js`. */
export const trouble = { report() {} };

/** Calls something of the game's, whose errors must not stop anything of ours. */
export function attempt(task, ...details) {
  try {
    task(...details);
  } catch (error) {
    trouble.report(error);
  }
}

const tasks = [];
let isPlanned = false;

/**
 * Stands in for the browser's `queueMicrotask`. Everything the game waits for goes through it, so a frame can be
 * brought to its end at once: see `finish()`.
 */
export function queueTask(task) {
  tasks.push(task);
  if (isPlanned) return;
  isPlanned = true;
  queueMicrotask(() => {
    isPlanned = false;
    finish();
  });
}

/** Does every task there is, and those that come from them, until none is left. */
export function finish() {
  for (let task = tasks.shift(); task; task = tasks.shift()) attempt(task);
}

/** What was asked of the next frame, by number. */
let requests = new Map();
let latest = 0;

export function requestAnimationFrame(callback) {
  latest += 1;
  requests.set(latest, callback);
  return latest;
}

export function cancelAnimationFrame(number) {
  requests.delete(number);
}

/** A new frame has begun, at `now` milliseconds on the page's clock. Returns whether the game had asked for it. */
export function runFrame(now) {
  const due = requests;
  requests = new Map();
  for (const callback of due.values()) attempt(callback, now);
  finish();
  return due.size > 0;
}
