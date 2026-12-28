// Plays a game by itself, in the browser and as Spawn would show it, or in two versions of what Spawn would show, and
// compares what is to be seen.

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

/** Reads a scenario: a module that exports `{ query, sizes, tolerance, language, players, refuses, run }`. */
export async function readScenario(file) {
  const { default: scenario } = await import(pathToFileURL(path.resolve(file)).href);
  if (typeof scenario?.run !== "function") {
    throw new Error(`${file} has to export default { async run({ page, shot }) {} }`);
  }
  return { sizes: SIZES, tolerance: TOLERANCE, language: "en-US", players: 1, refuses: {}, ...scenario };
}

/**
 * Plays a scenario on every one of its displays. Returns a list of `{ size, name, share, isGood }`, one for each
 * picture, and `troubles`, everything that went wrong on the way. The pictures end up in the folder `into`.
 *
 * The packed game in `settings.out` is compared with the original in the browser. If `against` names a folder with a
 * game that was packed before, it is compared with that one instead.
 */
export async function play(scenario, settings, { into, against = null, isShown = false, say = () => {} }) {
  const browser = await Browser.open({ isShown, language: scenario.language });
  const original = against ? null : await serveFolder(path.dirname(settings.page));
  const inBrowser = original && {
    place: "browser",
    label: "browser",
    addressFor: () => original.address + path.basename(settings.page) + (settings.query ?? ""),
    nameOf: (name) => name,
  };
  const [results, troubles] = [[], []];
  try {
    const desk = await browser.page();
    for (const [size, display] of Object.entries(scenario.sizes)) {
      say(`playing on ${size}`);
      // Each display gets a stand of its own, so that nobody finds the results of an earlier round there.
      const builds = against ? { before: against, after: settings.out } : { bridge: settings.out };
      const stands = await Promise.all(Object.entries(builds).map((build) => openStand(...build)));
      const places = inBrowser ? [inBrowser, ...stands] : stands;
      const [before, after] = await Promise.all(
        places.map(async (place) => {
          const { shots, errors } = await playOnce(browser, scenario, display, place, size);
          troubles.push(...errors.map((error) => `${size}, ${place.label}: ${error}`));
          return shots;
        }),
      );
      await Promise.all(stands.map(({ close }) => close()));
      const pictures = [];
      for (const [name, png] of before) {
        const other = after.get(name);
        if (!other) continue;
        const { share, picture } = await compare(desk, png, other);
        results.push({ size, name, share, isGood: share <= scenario.tolerance });
        const words = `${(share * 100).toFixed(2)} % differ`;
        const [first, second] = places.map(({ label }) => `${name}: ${label}`);
        pictures.push({ png, label: first }, { png: other, label: second });
        pictures.push({ png: picture, label: `${name}: ${words}` });
      }
      if (pictures.length > 0) save(into, `${size}.png`, await sheet(desk, pictures, { across: 3, width: 420 }));
    }
  } finally {
    await Promise.all([browser.close(), original?.close()]);
  }
  return { results, troubles };
}

/** A packed game to play in. Its files have other names there: `nameOf` says how the first piece of one is called. */
async function openStand(label, folder) {
  const { address, close } = await serveStand(folder);
  // Another run may have packed something else into the same folder.
  const file = pathToFileURL(path.join(folder, "bridge/files/listing.js"));
  const { listing } = await import(`${file.href}?${Date.now()}`);
  return {
    place: "bridge",
    label,
    addressFor: (player) => `${address}?player=${encodeURIComponent(player)}`,
    nameOf: (name) => listing[name]?.[0][0] ?? `/game/${name}`,
    close,
  };
}

/** Plays a scenario in one place. With several `players` each has a page of their own. */
async function playOnce(browser, scenario, display, { place, addressFor, nameOf }, size) {
  const names = ["Ada", "Ben", "Cleo", "Dev", "Eve", "Finn", "Gus", "Hana"].slice(0, scenario.players);
  const shots = new Map();
  const pages = [];
  try {
    for (const name of names) {
      const page = await browser.page(display);
      pages.push(page);
      for (const [name, times] of Object.entries(scenario.refuses)) await page.refuse(nameOf(name), { times });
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
