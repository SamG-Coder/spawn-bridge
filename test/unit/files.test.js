// Files of the game that do not arrive at once.

import assert from "node:assert/strict";
import { test } from "node:test";
import { written } from "../../packer/archives.js";
import { zip } from "../../packer/zip.js";
import "./engine.js";

const { fetch } = await import("../../bridge/files/store.js");
const { folder, listing } = await import("../../bridge/files/listing.js");

const BYTES = Buffer.from("a file of the game");
const ARCHIVE = zip(BYTES);
/** What the script with an archive exports. */
const [, letters] = /"([^"]*)"/.exec(written(ARCHIVE));
const SCRIPT = { packed: letters.replaceAll("\\\n", "") };

/** Real milliseconds for each half second that a test lets pass: unpacking takes its own time, on any computer. */
const REAL = 3;

/**
 * Lets a file be loaded whose tries end like `tries`, one after the other, each a function. Returns a way to let
 * seconds pass, which says what has become of it by then, or as soon as something has.
 */
function begin(t, place, tries) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1e12 });
  const next = () => (tries.length > 1 ? tries.shift() : tries[0])();
  const address = place === "folder" ? "files/a.js" : "cdn/a.zip";
  if (place === "folder") folder[address] = next;
  else t.mock.method(files, "bytes", next);
  listing["a.txt"] = [[address, ARCHIVE.length, BYTES.length]];
  let state = "waits";
  fetch("a.txt").then((answer) => answer.text()).then((text) => (state = text), (error) => (state = error.message));
  return async (seconds) => {
    for (let count = 0; count <= seconds * 2 && state === "waits"; count += 1) {
      if (count > 0) t.mock.timers.tick(500);
      for (const since = performance.now(); performance.now() - since < REAL; ) await new Promise(setImmediate);
    }
    return state;
  };
}

const refused = () => Promise.reject(new Error("400"));
const never = () => new Promise(() => {});
const text = BYTES.toString();

test("a file that is refused or damaged is asked for again", async (t) => {
  const damaged = Uint8Array.from(ARCHIVE).fill(7, 40, 50);
  const pass = begin(t, "store", [refused, async () => null, async () => damaged, async () => ARCHIVE]);
  assert.equal(await pass(1), "waits");
  assert.equal(await pass(25), text);
});

test("a file in the folder of the game as well", async (t) => {
  const pass = begin(t, "folder", [refused, refused, async () => SCRIPT]);
  assert.equal(await pass(15), text);
});

test("the game hears of a file that never comes, also where a second try does not end", async (t) => {
  await t.test("in the store", async (t) => {
    const pass = begin(t, "store", [refused]);
    assert.equal(await pass(20), "waits");
    assert.equal(await pass(15), "cdn/a.zip did not arrive");
  });
  await t.test("in the folder", async (t) => {
    const pass = begin(t, "folder", [refused, never]);
    assert.equal(await pass(15), "waits");
    assert.equal(await pass(10), "files/a.js did not arrive");
  });
});

test("a slow line is no reason to give up", async (t) => {
  const pass = begin(t, "folder", [never]);
  assert.equal(await pass(300), "waits");
});
