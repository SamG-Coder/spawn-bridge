// Spawn's engine compiles a shader when something first needs it. Until then it leaves out whatever would have used it,
// without a word. So in the beginning every part draws something and every pass runs, whether the game asks for it or
// not, and the game has to wait until nothing is being compiled any more.

/** Frames without a shader in the making after which all are there. It takes the engine some to hear of new ones. */
const CALM = 30;

/**
 * Frames in which something that is due only once is done over again. The engine takes over new numbers and decides
 * which passes run at moments of its own, so that a pass may meet the numbers of another frame.
 */
export const AGAIN = 3;

export const ready = {
  /** Whether every shader can be used. */
  shaders: false,
};

/** Such frames since the game first drew something. */
let calm = 0;
let hasBegun = false;

/** Something is being drawn. */
export function begin() {
  hasBegun = true;
}

on("frame", () => {
  if (ready.shaders || !hasBegun) return;
  calm = canvas.making ? 0 : calm + 1;
  ready.shaders = calm > CALM;
});
