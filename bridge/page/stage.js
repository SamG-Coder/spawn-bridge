// A canvas that the card can show without anybody copying it.
//
// Spawn reads only the canvases that were there when the game began. So there is one from the start. The first canvas
// of the page that says it lets nothing shine through, `getContext("2d", { alpha: false })`, is painted on this one. If
// it fills the display, `picture.js` shows it as it is. Otherwise it is laid on the glass like all the others.

export const stage = new OffscreenCanvas(1, 1);
// The engine gives up on a canvas that it finds without a pen.
stage.getContext("2d", { alpha: false });

let isTaken = false;

/** Gives the stage to a canvas of the page, or null if it is not for this one. */
export function takeStage(canvas, options) {
  if (isTaken || options?.alpha !== false || options.willReadFrequently || !canvas.isConnected) return null;
  isTaken = true;
  return stage;
}
