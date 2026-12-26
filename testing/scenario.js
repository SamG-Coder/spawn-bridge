// Plays a game by itself, in the browser and as Spawn would show it, and compares what is to be seen.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Browser } from "./browser/browser.js";
import { compare, sheet } from "./images.js";
import { serveFolder, serveStand } from "./stand/server.js";

/** The displays that a scenario is played on when it does not say. */
export const SIZES = {
  desktop: { width: 1280, height: 720 },
  phone: { width: 390, height: 844, scale: 2, touch: true },
};

/** The share of pixels that may differ between the original and the bridge. Letters are never quite the same. */
const TOLERANCE = 0.02;

/** Reads a scenario: a module that exports `{ query, sizes, tolerance, language, players, run }`. */
export async function readScenario(file) {
  const { default: scenario } = await import(pathToFileURL(path.resolve(file)).href);
  if (typeof scenario?.run !== "function") {
    throw new Error(`${file} has to export default { async run({ page, shot }) {} }`);
  }
  return { sizes: SIZES, tolerance: TOLERANCE, language: "en-US", players: 1, ...scenario };
}

/**
 * Plays a scenario on every one of its displays. Returns a list of `{ size, name, share, isGood }`, one for each
 * picture, and `troubles`, everything that went wrong on the way. The pictures end up in the folder `into`.
 */
export async function play(scenario, settings, { into, isShown = false, say = () => {} }) {
  const browser = await Browser.open({ isShown, language: scenario.language });
  const query = settings.query ?? "";
  const original = await serveFolder(path.dirname(settings.page));
  const [results, troubles] = [[], []];
  try {
    const desk = await browser.page();
    for (const [size, display] of Object.entries(scenario.sizes)) {
      say(`playing on ${size}`);
      // Each display gets a stand of its own, so that nobody finds the results of an earlier round there.
      const stand = await serveStand(settings.out);
      const places = {
        browser: () => original.address + path.basename(settings.page) + query,
        bridge: (player) => `${stand.address}?player=${encodeURIComponent(player)}`,
      };
      const [before, after] = await Promise.all(
        Object.entries(places).map(async ([name, addressFor]) => {
          const { shots, errors } = await playOnce(browser, scenario, display, addressFor, { size, place: name });
          troubles.push(...errors.map((error) => `${size}, ${name}: ${error}`));
          return shots;
        }),
      );
      await stand.close();
      const pictures = [];
      for (const [name, png] of before) {
        const other = after.get(name);
        if (!other) continue;
        const { share, picture } = await compare(desk, png, other);
        results.push({ size, name, share, isGood: share <= scenario.tolerance });
        const words = `${(share * 100).toFixed(2)} % differ`;
        pictures.push({ png, label: `${name}: browser` }, { png: other, label: `${name}: bridge` });
        pictures.push({ png: picture, label: `${name}: ${words}` });
      }
      if (pictures.length > 0) save(into, `${size}.png`, await sheet(desk, pictures, { across: 3, width: 420 }));
    }
  } finally {
    await Promise.all([browser.close(), original.close()]);
  }
  return { results, troubles };
}

/** Plays a scenario in one place. With several `players` each has a page of their own. */
async function playOnce(browser, scenario, display, addressFor, { size, place }) {
  const names = ["Ada", "Ben", "Cleo", "Dev", "Eve", "Finn", "Gus", "Hana"].slice(0, scenario.players);
  const shots = new Map();
  const pages = [];
  try {
    for (const name of names) {
      const page = await browser.page(display);
      pages.push(page);
      await page.goto(addressFor(name));
    }
    const shot = async (name, page = pages[0]) => shots.set(name, await page.screenshot());
    await scenario.run({ page: pages[0], pages, shot, size, place });
    return { shots, errors: pages.flatMap(({ errors }) => errors) };
  } catch (error) {
    // Whatever was to be seen when it went wrong usually tells why.
    if (pages[0]) shots.set("failed", await pages[0].screenshot().catch(() => Buffer.alloc(0)));
    return { shots, errors: [error.message, ...pages.flatMap(({ errors }) => errors)] };
  } finally {
    await Promise.all(pages.map((page) => page.close().catch(() => {})));
  }
}

function save(folder, name, bytes) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, name), bytes);
}
