// What lies over the edges of the display: a notch, round corners, a keyboard, and on phones Spawn's own buttons.

/** How far a button of Spawn may stand from the right edge and still take the whole edge for itself, in pixels. */
const BESIDE = 1;

/**
 * How many pixels the page keeps free at each edge, by the variables that say so in the style sheet. `--rail` is
 * the width of Spawn's own buttons at the right edge. What a sheet asks with `env()` is answered by the same variables.
 */
export function edgesOf({ width, height, safeArea, cutouts }) {
  const [left, top, across, down] = safeArea ?? [0, 0, width, height];
  const rail = (cutouts ?? []).filter(([x, , wide]) => x + wide >= width - BESIDE).map(([, , wide]) => wide);
  return {
    "--safe-top": `${top}px`,
    "--safe-right": `${width - left - across}px`,
    "--safe-bottom": `${height - top - down}px`,
    "--safe-left": `${left}px`,
    "--rail": `${Math.max(0, ...rail)}px`,
  };
}
