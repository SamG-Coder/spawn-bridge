// Gamepads. Spawn hands on everything a browser knows about them, but their times are on the clock of the page around
// the game. How far that clock is ahead shows whenever a gamepad has just moved.

import { clock } from "../browser/clock.js";

/** The most that the time of a gamepad has ever been ahead of the present. */
let ahead = -Infinity;

/** A gamepad as the browser describes it, with its time on the clock of the page. */
export class Gamepad {
  constructor({ connected, axes, buttons, vibrationActuator, timestamp }) {
    ahead = Math.max(ahead, timestamp - performance.now());
    Object.assign(this, { connected, axes, buttons, vibrationActuator, timestamp: clock.at(timestamp - ahead) });
  }
}

/** Every gamepad there is. */
export function getGamepads() {
  const pads = [];
  for (const pad of navigator.getGamepads()) if (pad) pads.push(new Gamepad(pad));
  return pads;
}
