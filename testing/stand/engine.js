// Stands in for Spawn's engine in an ordinary browser, so that a packed game runs without Spawn and without an account.
//
// It knows what the bridge uses and nothing else: `docs/testing.md` lists what is the same and what is not.

import { openStage } from "./boxes.js";
import { Others } from "./others.js";
import { openPicture } from "./picture.js";
import { loadProperties, runJobs, stepRoom } from "./properties.js";
import { having, remove, Thing, world } from "./things.js";
import { standThree } from "./three.js";
import { windowsFor } from "./windows.js";

const { room: roomName, player: playerName, invited, properties, tools, you, sells } = JSON.parse(
  document.querySelector("#facts").textContent,
);
const [stage, picture] = ["#stage", "#picture"].map((name) => document.querySelector(name));

/** Spawn tells a frame when its picture will be seen, which is a little later than now. */
const LEAD = 0.02;

const listeners = { frame: [], gpu: [], step: [] };
const start = performance.now();

/** What Spawn keeps for a player is kept by the browser here, under the name of the player. */
const drawer = (name) => `spawn-bridge ${name} ${playerName}`;

const me = { id: `player:${playerName}`, name: playerName, guest: playerName === "" };
/** What the player has bought, the latest first. Others do not hear of it. */
Object.defineProperty(me, "owns", { value: JSON.parse(localStorage.getItem(drawer("owns")) ?? "[]") });
function buys(id) {
  me.owns.unshift(id);
  localStorage.setItem(drawer("owns"), JSON.stringify(me.owns));
}
const time = { now: 0, scale: 1 };
const canvas = {
  get width() {
    return innerWidth;
  },
  get height() {
    return innerHeight;
  },
  safeArea: null,
  cutouts: [],
  making: 0,
  requestPointerLock: (options) => stage.requestPointerLock(options),
};

/** Spawn makes a room when somebody first goes there. The kind "private" gets a name that nobody can guess. */
function join(kind) {
  const words = new URLSearchParams(location.search);
  words.set("room", kind === "private" ? `private-${crypto.randomUUID()}` : kind);
  words.delete("invited");
  location.search = words;
}

/** The names that Spawn gives to every file of a game. */
Object.assign(globalThis, {
  me,
  time,
  canvas,
  having,
  spawn: (fields) => new Thing(fields),
  destroy: remove,
  on: (event, react) => (listeners[event] ??= []).push(react),
  changed: () => [],
  room: { name: roomName, maxPlayers: null, join, rejoin: () => location.reload() },
  page: { invited },
  files: { bytes: loadBytes },
  open: windowsFor({ me, sells, buys }),
  mainCamera: null,
  standThree,
});

async function loadBytes(name) {
  const answer = await fetch(`/${name}`);
  return answer.ok ? answer.arrayBuffer() : null;
}

/** The properties whose bytes are kept, by the names of the drawers they go to. */
const KEPT = { save: "bridge/things/save", own: "bridge/things/own" };

/** The things of whoever plays. */
function arrive() {
  const things = you.map(({ properties, isPrivate }) => new Thing({ ...properties, player: me }, { isPrivate }));
  for (const [name, property] of Object.entries(KEPT)) {
    for (const thing of things) {
      if (thing[property]) thing[property].data = JSON.parse(localStorage.getItem(drawer(name)) ?? "[]");
    }
  }
  return things;
}

const kept = new Map();
function keep(things) {
  for (const [name, property] of Object.entries(KEPT)) {
    const thing = things.find((one) => one[property]);
    if (!thing) continue;
    const data = JSON.stringify([...thing[property].data]);
    if (data === kept.get(name)) continue;
    kept.set(name, data);
    localStorage.setItem(drawer(name), data);
  }
}

/** Errors in a frame of Spawn's end up in its log, and the next frame comes all the same. */
function tell(event, ...details) {
  for (const react of listeners[event]) {
    try {
      react(...details);
    } catch (error) {
      console.error(error);
    }
  }
}

// Spawn does not let the browser scroll anything by itself.
addEventListener("wheel", (event) => event.preventDefault(), { passive: false });
openStage(stage);
await loadProperties(properties);
const others = new Others(roomName, me);
const drawPicture = await openPicture(picture);
await import("/boot.js");
const mine = arrive();
let last = performance.now();

requestAnimationFrame(function frame(now) {
  time.now = Date.now() / 1000;
  tell("frame", now / 1000 + LEAD, Math.max(now - last, 0) / 1000);
  last = now;
  stepRoom(tools);
  runJobs(me);
  keep(mine);
  others.send();
  drawPicture();
  requestAnimationFrame(frame);
});

/** For scenarios and for the console of the browser. */
globalThis.stand = { world, start, mine };
