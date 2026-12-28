// Puts everything together: the page, the player, the room and the game.
//
// The packer writes a `boot.js` that calls `start()` with what it knows about the game. `docs/architecture.md` tells
// what happens in which order.

import { fetch } from "./files/store.js";
import * as results from "./net/boards.js";
import * as people from "./net/room.js";
import { window } from "./page/browser/window.js";
import * as page from "./page/page.js";
import { version } from "./version.js";

const KEYS = "bridge/things/keys";
const SAVE = "bridge/things/save";
const ROOM = "bridge/things/room";

/** The thing of whoever plays here. It comes a moment after the room does, and is another one in another room. */
let mine = null;

function find() {
  if (mine?.player === me && mine[KEYS] && mine[SAVE] && mine[ROOM]) return true;
  mine = null;
  // As long as the room's clock stands still, nobody can say when they came.
  if (!me || !time.now) return false;
  for (const thing of having("bridge/things/keys", "bridge/things/save", "bridge/things/room")) {
    if (thing.player === me) mine = thing;
  }
  if (mine) page.remember(mine);
  people.enter(mine);
  results.enter(mine);
  return mine !== null;
}

/**
 * Starts a game.
 *
 * - `content` is the page: `{ body, styles, outermost, query }`, taken from the game's own by the packer.
 * - `run()` loads and starts the game's own code. It is called once there is a player.
 * - `prepare()` is awaited before that, for games that have to load something for their card.
 * - `three` is what draws the scenes of Three.js, if the game has any, and `traced` the renderer that follows rays.
 * - Everything else goes to `page.open()`: `card`, `decode`, `isBusy` and `farewell`.
 *
 * The game finds the room and the leaderboards in `window.host`, as `room` and `boards`, and one of the renderers
 * if it is there.
 * In a browser there is no such thing, which is how a game can tell.
 */
export function start({ content, run, prepare = () => {}, three, traced, ...options }) {
  window.host = { room: people.together, boards: results.boards, ...(three && { three }), ...(traced && { traced }) };
  page.open({ ...content, fetch, ...options });
  // Where it stands does not matter: the page is drawn flat onto the display.
  spawn({ camera: 1, at: [1, 0, 0, 0], rotation: [0, 0, 0], "bridge/things/eye": true });
  on("frame", (now) => frame(now, prepare, run));
}

/** The version that runs here. */
let running = null;

function frame(now, prepare, run) {
  if (running !== null && running !== version) {
    // Spawn exchanges single files under a running game, but this one is only whole with all of them: it starts anew.
    running = version;
    room.rejoin();
  }
  if (!find()) return;
  page.turn(now, { canvas });
  if (running !== null) return;
  running = version;
  Promise.resolve().then(prepare).then(run).then(page.arrived).catch(page.giveUp);
}
