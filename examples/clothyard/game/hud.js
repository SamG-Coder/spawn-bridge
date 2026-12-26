// Everything that lies over the picture: plain HTML, as on any page.

import { aimAt } from "./shoot/flight.js";
import { KINDS } from "./shoot/marks.js";
import { ARROWS } from "./round.js";

const at = (id) => document.getElementById(id);
const PINS = [40, 60, 80];
/** How high the bow has to point for each pin. Worked out once, without any wind. */
const LIFTS = PINS.map((far) => aimAt([0, 0, 0], [0, 0, -far], [0, 0])[1]);

/** Changes a text only if it is another one. Most frames change nothing. */
function say(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export class Hud {
  #calling = 0;
  #pins = [...document.querySelectorAll(".pin")];
  #tags = new Map();

  constructor() {
    at("quiver").replaceChildren(...Array.from({ length: ARROWS }, () => document.createElement("i")));
  }

  show(isShown) {
    at("hud").hidden = !isShown;
    at("menu").hidden = isShown;
  }

  update(round, { wind, heading, camera, isAiming }, seconds) {
    const { now, arrows, score } = round;
    say(at("where"), `${now.distance} m`);
    say(at("what"), `Mark ${now.index + 1} of ${round.plan.stands.length}: ${KINDS[now.kind].name}`);
    say(at("score"), String(score));
    say(at("speed"), `${Math.hypot(...wind).toFixed(1)} m/s`);
    // Up means away from the archer.
    const turn = Math.atan2(wind[0], -wind[1]) - heading;
    at("vane").style.transform = `rotate(${((turn * 180) / Math.PI).toFixed(0)}deg)`;
    [...at("quiver").children].forEach((arrow, index) => arrow.classList.toggle("gone", index >= arrows));
    at("sight").style.opacity = isAiming ? "1" : "0";
    this.#placePins(camera, now.distance);
    this.#calling -= seconds;
    if (this.#calling < 0) at("call").classList.remove("is-shown");
  }

  /** The pins say where to hold for a distance. They lie below the dot, because the bow has to point higher. */
  #placePins(camera, distance) {
    const scale = window.innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    this.#pins.forEach((pin, index) => {
      pin.style.transform = `translateY(${(Math.tan(LIFTS[index]) * scale).toFixed(1)}px)`;
      pin.style.opacity = PINS[index] <= distance + 22 && distance > 30 ? "1" : "0";
    });
  }

  call(text) {
    say(at("call"), text);
    at("call").classList.add("is-shown");
    this.#calling = 1.3;
  }

  /** Names over the heads of friends. `places` are `{ id, text, x, y }` in shares of the display. */
  tag(places) {
    const gone = new Set(this.#tags.keys());
    for (const { id, text, x, y } of places) {
      gone.delete(id);
      let tag = this.#tags.get(id);
      if (!tag) {
        tag = document.createElement("div");
        tag.className = "tag";
        at("tags").append(tag);
        this.#tags.set(id, tag);
      }
      say(tag, text);
      const [left, top] = [Math.round(x * innerWidth), Math.round(y * innerHeight)];
      tag.style.transform = `translate(${left}px, ${top}px) translateX(-50%)`;
    }
    for (const id of gone) {
      this.#tags.get(id).remove();
      this.#tags.delete(id);
    }
  }

  board(rows) {
    at("top").replaceChildren(
      ...rows.slice(0, 5).map(({ rank, name, value }) => {
        const line = document.createElement("li");
        line.textContent = `${rank}. ${name}  ${value}`;
        return line;
      }),
    );
  }

  company(count) {
    const names = count === 1 ? "One friend is" : `${count} friends are`;
    say(at("company"), count === 0 ? "" : `${names} in this wood with you.`);
  }

  story(text, button) {
    say(at("story"), text);
    say(at("play"), button);
    at("play").disabled = false;
  }
}
