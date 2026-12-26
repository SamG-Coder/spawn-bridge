// What the page can do with the display it is on: fill it, keep the mouse to itself, and paint behind the interface.
// Spawn may end the first two at any time, so what counts is always what it says now.

export const screen = {
  /** `context(canvas, kind)` gives a canvas something to paint with. Filled in when the page opens. */
  context: () => null,

  /** Whether the page fills the display. */
  get isFilled() {
    return Boolean(document.fullscreenElement);
  },

  /** Fills the display, unless the player's browser refuses. Then everything stays as it is. */
  fill() {
    return document.documentElement.requestFullscreen().catch(() => {});
  },

  unfill() {
    return document.exitFullscreen();
  },

  /** Whether the page has the mouse to itself. */
  get isLocked() {
    return Boolean(document.pointerLockElement);
  },

  lock(options) {
    return canvas.requestPointerLock(options);
  },

  unlock() {
    document.exitPointerLock();
  },
};
