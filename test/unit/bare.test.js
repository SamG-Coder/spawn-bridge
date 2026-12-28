// Names and notes are taken out of WebAssembly files, and nothing else.

import assert from "node:assert/strict";
import { test } from "node:test";
import { bare, isWasm } from "../../packer/bare.js";
import { complete } from "../../packer/settings.js";

const text = (words) => [words.length, ...Buffer.from(words)];
const section = (number, content) => [number, content.length, ...content];
const note = (name, content) => section(0, [...text(name), ...content]);

/** A program with one function, `answer`, which gives 42. */
const HEAD = [...Buffer.from("\0asm"), 1, 0, 0, 0];
const TYPES = section(1, [1, 0x60, 0, 1, 0x7f]);
const FUNCTIONS = section(3, [1, 0]);
const EXPORTS = section(7, [1, ...text("answer"), 0, 0]);
const CODE = section(10, [1, 4, 0, 0x41, 42, 0x0b]);

test("names and notes go, the program and what a loader needs stay", async () => {
  const names = note("name", [1, 9, 1, 0, ...text("secret")]);
  const debugging = note(".debug_line", [1, 2, 3]);
  const loader = note("dylink.0", [1, 2, 0, 0]);
  // This length is written with more bytes than it needs, as some compilers do.
  const producers = [0, 0x8b, 0x80, 0, ...text("producers"), 0];
  const file = Buffer.from([HEAD, TYPES, FUNCTIONS, loader, EXPORTS, debugging, CODE, names, producers].flat());
  const small = bare(file);
  assert.deepEqual([...small], [HEAD, TYPES, FUNCTIONS, loader, EXPORTS, CODE].flat());
  const { instance } = await WebAssembly.instantiate(small);
  assert.equal(instance.exports.answer(), 42);
  assert.deepEqual(bare(small), small);
});

test("what is no WebAssembly is known, and a file that breaks off is not packed", () => {
  assert.ok(isWasm(Buffer.from(HEAD)));
  assert.ok(!isWasm(Buffer.from("asm")));
  assert.throws(() => bare(Buffer.from([...HEAD, 1, 9, 1])), /not complete/);
  assert.throws(() => complete({ bare: "yes" }, "."), /"bare" has to be/);
});
