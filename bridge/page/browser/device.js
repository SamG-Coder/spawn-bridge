// What kind of device the player has, and whether the game has a window of its own there.
//
// Spawn hides the browser's name from games. It does tell the platform and how many fingers the display can feel, and
// both are there from the start, unlike the answers of `matchMedia`.

const { platform = "", maxTouchPoints = 0 } = globalThis.navigator ?? {};

/** The shorter side, in CSS pixels, from which on a display belongs to a tablet. The largest phones have about 480. */
const TABLET = 600;

/** Who made a platform, and "phone", "tablet" or "computer". `shorter` is the shorter side of the display. */
export function deviceOf(platform, fingers, shorter) {
  if (/^iP(hone|od)/.test(platform)) return { maker: "apple", kind: "phone" };
  // Tablets of Apple call themselves computers, but none of its computers feels fingers.
  if (/^iPad/.test(platform) || (/^Mac/.test(platform) && fingers > 1)) return { maker: "apple", kind: "tablet" };
  if (/^Mac/.test(platform)) return { maker: "apple", kind: "computer" };
  if (/^Win/.test(platform)) return { maker: "windows", kind: "computer" };
  if (/Android|Linux (arm|aarch)/i.test(platform) && fingers > 0) {
    return { maker: "android", kind: shorter >= TABLET ? "tablet" : "phone" };
  }
  return { maker: /CrOS|Linux/.test(platform) ? "linux" : "unknown", kind: "computer" };
}

/** An installed app has no browser around it. */
const OWN_WINDOW = ["standalone", "minimal-ui", "fullscreen"].map((mode) => matchMedia(`(display-mode: ${mode})`));
const { width = Infinity, height = Infinity } = globalThis.screen ?? {};
const { maker, kind } = deviceOf(platform, maxTouchPoints, Math.min(width, height));

export const device = {
  /** "apple", "android", "windows", "linux" or "unknown". */
  maker,
  /** "phone", "tablet" or "computer". */
  kind,
  /** A phone or a tablet: played with fingers, and short of memory. */
  isHandheld: kind !== "computer",
  /** Fingers that the display can feel. Many computers can as well. */
  fingers: maxTouchPoints,
  /** Whether it is an installed app instead of a tab of a browser. The answer is right a moment after the start. */
  get isApp() {
    return OWN_WINDOW.some(({ matches }) => matches);
  },
};

const NAMES = { apple: { phone: "iPhone", tablet: "iPad", computer: "Macintosh" }, android: "Linux; Android" };
const name = NAMES[maker]?.[kind] ?? NAMES[maker] ?? platform;

/** Games look for a few words in this. */
export const userAgent = `Mozilla/5.0 (${name}) spawn-bridge${kind === "phone" ? " Mobile" : ""}`;
export { platform };
