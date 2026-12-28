// The page of `spawn-bridge card files.js`: draws those files on a canvas as large as the window, and says in a corner
// how many milliseconds the card needs for each pass, or what is wrong.

import { openCard } from "./open.js";

const [canvas, words] = ["canvas", "pre"].map((name) => document.querySelector(name));
const say = (text) => {
  words.textContent = text;
};
/** Milliseconds until the times are written anew. */
const OFTEN = 500;

function fit() {
  canvas.width = Math.round(innerWidth * devicePixelRatio);
  canvas.height = Math.round(innerHeight * devicePixelRatio);
}

fit();
try {
  const address = new URLSearchParams(location.search).get("files") ?? document.body.dataset.files;
  const plain = await openCard({ canvas, load: async () => (await import(address)).files });
  addEventListener("resize", () => {
    fit();
    plain.size = [canvas.width, canvas.height];
  });
  let [last, told] = [performance.now(), 0];
  const draw = (now) => {
    plain.frame(now / 1000, Math.max(now - last, 0) / 1000);
    last = now;
    if (now - told > OFTEN) {
      told = now;
      const lines = Object.entries(plain.times).map(([label, took]) => `${took.toFixed(2).padStart(6)} ms  ${label}`);
      say([...lines, ...plain.errors.slice(0, 5)].join("\n"));
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
} catch (error) {
  say(error.message);
  console.error(error);
}
