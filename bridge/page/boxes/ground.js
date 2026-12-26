// What lies behind everything on the page. In browsers the background of the page is that of its `<html>`, or of its
// `<body>` if that has none, and it covers the whole display, however little there is on the page.

const PAPER = "background:#ffffff;";
const NONE = "background:none;";
const PROPERTIES = [
  ...["background", "background-color", "background-image", "background-size", "background-position"],
  "background-repeat",
];

const isPainted = (look) => /^(?!none|transparent)./.test(look.get("background") ?? "") || hasMore(look);
const hasMore = (look) => Boolean(look.get("background-color") || look.get("background-image"));

const styleFrom = (look) =>
  PROPERTIES.filter((property) => look.get(property))
    .map((property) => `${property}:${look.get(property)};`)
    .join("");

/** The margin of what is on the page must not push the ground away from the edge of the display. */
const wholeDisplay = (look) => `min-height:100%;${look.get("display") === "block" ? "display:flow-root;" : ""}`;

export const isPage = ({ localName }) => localName === "html" || localName === "body";

/** What the box of `<html>` or `<body>` needs besides its own style. `isOpen` says that a picture lies behind it. */
export function groundStyle(element, isOpen) {
  const page = element.localName === "html" ? element : element.parentElement;
  const isWhole = element === page;
  const size = isWhole ? wholeDisplay(page.appearance.look) : "";
  if (isOpen) return size + NONE;
  if (isPainted(page.appearance.look)) return size;
  if (!isWhole) return NONE;
  const look = page.children.find(({ localName }) => localName === "body")?.appearance?.look;
  return size + PAPER + (look ? styleFrom(look) : "");
}
