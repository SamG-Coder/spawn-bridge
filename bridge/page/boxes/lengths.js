// Lengths the way browsers put them on the display.

/** Lines are drawn with whole pixels of the display. Thin ones are never left out. */
export function inWholePixels(value) {
  return value.replace(/[\d.]+px/g, (length) => {
    const pixels = parseFloat(length) * devicePixelRatio;
    return `${(pixels > 0 ? Math.max(Math.floor(pixels), 1) : 0) / devicePixelRatio}px`;
  });
}
