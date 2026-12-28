// Puts everything together: the page, the player, the room and the game.
//
// The packer writes a `boot.js` that calls `start()` with what it knows about the game. `docs/architecture.md` tells
// what happens in which order.

import { fetch } from "./files/store.js";
import * as results from "./net/boards.js";
import * as people from "./net/room.js";
import { openShop } from "./net/shop.js";
import { window } from "./page/browser/window.js";
import * as page from "./page/page.js";
import { Player } from "./player.js";
import { version } from "./version.js";

const player = new Player({
  arrives(thing) {
    people.enter(thing);
    results.enter(thing);
  },
  settles: page.remember,
});

/**
 * Starts a game.
 *
 * - `content` is the page: `{ body, styles, outermost, query }`, taken from the game's own by the packer.
 * - `run()` loads and starts the game's own code. It is called once there is a player.
 * - `prepare()` is awaited before that, for games that have to load something for their card.
 * - `notFor` has a sentence for each kind of device that cannot play the game: see `page/browser/device.js`.
 * - `three` is what draws the scenes of Three.js, if the game has any, and `traced` the renderer that follows rays.
 * - `goods` are the things for sale, if there are any: see `net/shop.js`.
 * - Everything else goes to `page.open()`: `card`, `decode`, `isBusy` and `farewell`.
 *
 * The game finds the room and the leaderboards in `window.host`, as `room` and `boards`, and `three`, `traced` and
 * `shop` if they are there. In a browser there is no such thing, which is how a game can tell.
 */
export function start({ content, run, prepare = () => {}, notFor = {}, three, traced, goods, ...options }) {
  const shop = goods && openShop(goods);
  const extras = Object.entries({ three, traced, shop }).filter(([, it]) => it);
  window.host = { room: people.together, boards: results.boards, ...Object.fromEntries(extras) };
  page.open({ ...content, fetch, ...options });
  // Where it stands does not matter: the page is drawn flat onto the display.
  spawn({ camera: 1, at: [1, 0, 0, 0], rotation: [0, 0, 0], "bridge/things/eye": true });
  const words = notFor[window.device.kind];
  // Nothing of the game is loaded where nobody can play it.
  const begin = () => (words ? page.sayInstead(words) : Promise.resolve().then(prepare).then(run).then(page.arrived));
  on("frame", (now) => frame(now, begin));
}

/** The version that runs here. */
let running = null;

function frame(now, begin) {
  if (running !== null && running !== version) {
    // Spawn exchanges single files under a running game, but this one is only whole with all of them: it starts anew.
    running = version;
    room.rejoin();
  }
  if (!player.find(now)) return;
  page.turn(now, { canvas });
  if (running !== null) return;
  running = version;
  Promise.resolve().then(begin).catch(page.giveUp);
}
