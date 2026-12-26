// A small game that knows nothing of Spawn, apart from two lines for playing together.

import { paintFriends, showLantern } from "./friends.js";
import { Swarm } from "./swarm.js";

const BEST = "fireflies.best";
const NAME = "fireflies.name";

const at = (id) => document.getElementById(id);
const canvas = at("meadow");
const pen = canvas.getContext("2d");
const rules = await (await fetch("game/rules.json")).json();

/** With `?calm` nothing happens by chance, so that two pictures of the game can be compared. */
const isCalm = new URLSearchParams(location.search).has("calm");

const swarmOf = (count) => new Swarm(count, rules, isCalm ? (index) => (index * 0.618034) % 1 : Math.random);

let swarm = swarmOf(30);
let isPlaying = false;
let caught = 0;
let left = 0;
let before = performance.now();

function resize() {
  canvas.width = Math.round(window.innerWidth * devicePixelRatio);
  canvas.height = Math.round(window.innerHeight * devicePixelRatio);
}

function start() {
  swarm = swarmOf(Number(at("swarm").value));
  localStorage.setItem(NAME, at("name").value);
  [isPlaying, caught, left] = [true, 0, rules.seconds];
  at("menu").hidden = true;
  at("score").hidden = false;
}

function finish() {
  isPlaying = false;
  if (caught > Number(localStorage.getItem(BEST))) localStorage.setItem(BEST, String(caught));
  window.host?.boards.submit("caught", caught);
  at("menu").hidden = false;
  at("score").hidden = true;
  showBest();
}

async function showBest() {
  at("best").textContent = `Your best: ${localStorage.getItem(BEST) ?? 0}`;
  if (!window.host) return;
  const rows = await window.host.boards.top("caught");
  at("top").replaceChildren(
    ...rows.map(({ rank, name, value }) => {
      const line = document.createElement("li");
      line.textContent = `${rank}. ${name} ${value}`;
      return line;
    }),
  );
}

function frame(now) {
  const seconds = Math.min((now - before) / 1000, 0.1);
  before = now;
  const { innerWidth: width, innerHeight: height } = window;
  if (!isCalm) swarm.move(seconds, width, height);
  if (isPlaying) {
    left -= seconds;
    at("caught").textContent = String(caught);
    at("left").textContent = String(Math.max(0, Math.ceil(left)));
    if (left <= 0 || swarm.flies.length === 0) finish();
  }
  pen.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  pen.fillStyle = at("trails").checked ? "rgba(12, 20, 36, 0.25)" : "#0c1424";
  pen.fillRect(0, 0, width, height);
  swarm.paint(pen, width, height);
  paintFriends(pen, width, height);
  requestAnimationFrame(frame);
}

canvas.addEventListener("pointerdown", (event) => {
  if (!isPlaying) return;
  const { innerWidth: width, innerHeight: height } = window;
  caught += swarm.catchNear(event.clientX, event.clientY, rules.reach, width, height);
  showLantern(event.clientX / width, event.clientY / height);
});
window.addEventListener("resize", resize);
window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && isPlaying) finish();
});
at("start").addEventListener("click", start);
at("name").value = localStorage.getItem(NAME) ?? "";

resize();
showBest();
requestAnimationFrame(frame);
