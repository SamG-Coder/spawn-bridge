// Stands in for Spawn's engine in an ordinary browser, so that a packed game runs without Spawn and without an account.
//
// It knows what the bridge uses and nothing else: `docs/testing.md` lists what is the same and what is not.

import { openStage } from "./boxes.js";
import { Others } from "./others.js";
import { openPicture } from "./picture.js";
import { loadProperties, runJobs, stepRoom } from "./properties.js";
import { having, remove, Thing, world } from "./things.js";
import { standThree } from "./three.js";

const { room: roomName, player: playerName, properties, tools, you } = JSON.parse(
  document.querySelector("#facts").textContent,
);
const [stage, picture] = ["#stage", "#picture"].map((name) => document.querySelector(name));

/** Spawn tells a frame when its picture will be seen, which is a little later than now. */
const LEAD = 0.02;

const listeners = { frame: [], gpu: [], step: [] };
const start = performance.now();

const me = { id: `player:${playerName}`, name: playerName, guest: playerName === "" };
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
  room: { name: roomName, maxPlayers: null, rejoin: () => location.reload() },
  files: { bytes: loadBytes },
  open: (address) => console.info(`the game wants to open ${address}`),
  mainCamera: null,
  standThree,
});

async function loadBytes(name) {
  const answer = await fetch(`/${name}`);
  return answer.ok ? answer.arrayBuffer() : null;
}

/**
 * What Spawn keeps for a player is kept by the browser here, under the name of the player: the bytes on these
 * properties, by the names of the drawers they go to.
 */
const KEPT = { save: "bridge/things/save", own: "bridge/things/own" };
const drawer = (name) => `spawn-bridge ${name} ${playerName}`;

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
