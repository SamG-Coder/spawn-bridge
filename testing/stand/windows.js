// Stands in for the windows that Spawn lays over a game: the one in which players buy something, and the one in which
// they sign in. No money is needed here, and the window says so.

/** What a press can be. Spawn opens its windows only while the browser is handling one. */
const PRESS = /^(pointer|mouse|touch|key|click)/;
/** Events that end at a window, because the game lies behind it. */
const EVENTS = [
  ...["pointerdown", "pointermove", "pointerup", "mousedown", "mousemove", "mouseup", "click", "dblclick"],
  ...["contextmenu", "keydown", "keyup", "wheel"],
];
const LOOK =
  "margin: auto; max-width: 320px; padding: 20px; border: 0; border-radius: 12px; background: #ffffff; " +
  "color: #1c1f24; font: 16px sans-serif; text-align: center;";

/**
 * Returns Spawn's `open(address)` for whoever plays. `sells` are the things in `world.config.yaml`, and `buys(id)`
 * hears of what has been bought.
 */
export function windowsFor({ me, sells, buys }) {
  const kinds = {
    buy(id) {
      const thing = sells[id];
      if (!thing) return console.error(`world.config.yaml does not sell "${id}"`);
      if (me.guest) return kinds.signin();
      if (thing.once && me.owns.includes(id)) return console.error(`"${id}" is sold once, and ${me.name} has it`);
      show(`${thing.name} for ${thing.price} Spoins`, "This is the stand: nothing is paid.", "Buy", () => buys(id));
    },
    signin() {
      show("Sign in", "This is the stand: you go on as Ada.", "Sign in", () => {
        const words = new URLSearchParams(location.search);
        words.set("player", "Ada");
        location.search = words;
      });
    },
  };
  return function open(address) {
    const [, kind, detail] = /^spawn:(\w+)\/?(.*)$/.exec(address) ?? [];
    if (!Object.hasOwn(kinds, kind ?? "")) {
      console.info(`the game wants to open ${address}`);
    } else if (!PRESS.test(globalThis.event?.type)) {
      console.error(`Spawn opens ${address} only while a press is being handled`);
    } else {
      kinds[kind](detail);
    }
  };
}

function show(title, words, yes, act) {
  const place = document.createElement("dialog");
  place.setAttribute("style", LOOK);
  for (const kind of EVENTS) place.addEventListener(kind, (event) => event.stopPropagation());
  const line = (tag, text) => place.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
  line("h3", title);
  line("p", words);
  line("button", yes).onclick = () => {
    place.close();
    act();
  };
  line("button", "Not now").onclick = () => place.close();
  place.onclose = () => place.remove();
  document.body.append(place);
  place.showModal();
}
