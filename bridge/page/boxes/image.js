// `<img>`: a box with the picture as its background.

/** Where a picture lies in a box of another shape, and how large it is there, by `object-fit`. */
const FITS = { fill: "100% 100%", contain: "contain", cover: "cover", none: "auto", "scale-down": "contain" };

export const isImage = (element) => element.localName === "img";

/** The style that a picture adds to its box. As long as nothing has arrived it only takes up the room it is told to. */
export function imageStyle(element) {
  const { look } = element.appearance;
  const { address, naturalWidth, naturalHeight } = element;
  let style = look.get("display", "inline") === "inline" ? "display:inline-block;" : "";
  const sides = ["width", "height"].filter((side) => look.get(side, "auto") === "auto");
  if (naturalWidth > 0) style += `aspect-ratio:${naturalWidth}/${naturalHeight};`;
  // If neither side is given, the attributes say how large it is, or the picture itself.
  if (sides.length === 2) style += `width:${element.width}px;`;
  if (sides.length === 2 && naturalWidth === 0) style += `height:${element.height}px;`;
  if (!address) return style;
  const fit = FITS[look.get("object-fit", "fill")] ?? FITS.fill;
  return `${style}background:url("${address}") ${look.get("object-position", "center")}/${fit} no-repeat;`;
}
