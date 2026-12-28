// A game that reads pressed files, in the browser and packed for Spawn: beside the page, and on it where workers fail.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pack } from "../../packer/pack.js";
import { copyReader, pressFile } from "../../packer/press/files.js";
import { complete } from "../../packer/settings.js";
import { Browser, serveFolder, serveStand } from "../../testing/index.js";
import { ball, glb, land } from "../shapes.js";

const SCRIPT = `// Reads a model and says what is in it.
import { pressPicture, readPressed } from "./press/pressed.js";
const say = (words) => (document.getElementById("words").textContent = words);
const sum = (list) => list.reduce((all, value) => (Math.imul(all, 31) + Math.round(value * 1000)) | 0, 7);
const bytes = await fetch("model.press").then((answer) => answer.arrayBuffer());
const { meshes, pictures, nodes } = await readPressed(bytes);
const marks = meshes.map(({ positions, normals, uvs, indices }) => [positions, normals, uvs, indices].map(sum));
const levels = pictures.map(({ format, levels: [first, ...others] }) => [format, sum(first.bytes), others.length]);
const texels = new Uint8Array(64).fill(200);
const own = await pressPicture({ texels, width: 4, height: 4 });
window.found = { marks, levels, nodes, own: sum(own.levels[0].bytes) };
const mark = sum([...JSON.stringify(window.found)].map((letter) => letter.charCodeAt(0)));
say("Read " + meshes.length + " meshes, " + mark);
`;
const PAGE = '<!doctype html><p id="words">Reading</p><script type="module" src="main.js"></script>';
/** What the reader writes to the console when it does without workers. */
const ALONE = "the page does the work of its workers";

/** A picture in JPEG, made by the browser, for the way of pictures that are no PNG. */
async function jpeg(page) {
  const address = await page.evaluate(`(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 32, height: 16 });
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#c86432";
    pen.fillRect(0, 0, 32, 16);
    return canvas.toDataURL("image/jpeg", 1);
  })()`);
  return Buffer.from(address.split(",")[1], "base64");
}

test("pressed files in a browser", async (t) => {
  const game = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-pressed-"));
  const browser = await Browser.open();
  const servers = [];
  t.after(async () => {
    await Promise.all([browser.close(), ...servers.map((server) => server.close())]);
    fs.rmSync(game, { recursive: true, force: true });
  });
  const images = [await jpeg(await browser.page())];
  const material = { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } };
  const meshes = [{ material: 0, ...ball(24) }, land(40)];
  const model = { meshes, images, textures: [{ source: 0 }], materials: [material] };
  const at = (name) => path.join(game, name);
  fs.writeFileSync(at("model.glb"), glb(model));
  fs.writeFileSync(at("index.html"), PAGE);
  fs.writeFileSync(at("main.js"), SCRIPT);
  await pressFile(at("model.glb"), {}, () => {});
  copyReader(at("press"));
  const out = at("out");
  await pack({ ...complete({ assets: ["model.press"] }, game), out });

  /** What a page has read, and whether it did so alone. `before` runs before its own scripts. */
  const read = async (address, words, before = "") => {
    const page = await browser.page();
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: before });
    await page.goto(address);
    await page.find(words);
    const [found, said] = await Promise.all(["window.found", "document.body.innerText"].map((it) => page.evaluate(it)));
    return { found, said, isAlone: JSON.stringify(page.messages).includes(ALONE), errors: page.errors };
  };

  servers.push(await serveFolder(game));
  const original = await read(servers[0].address, "Read 2 meshes");

  await t.test("the browser reads the same as Node.js", async () => {
    assert.ok(!original.isAlone);
    assert.deepEqual(original.found.levels.map(([format, , count]) => [format, count]), [["rgba8unorm-srgb", 5]]);
    const { readPressed } = await import("../../bridge/files/press/pressed.js");
    const sum = (list) => list.reduce((all, value) => (Math.imul(all, 31) + Math.round(value * 1000)) | 0, 7);
    const { meshes: own, pictures: [picture] } = await readPressed(fs.readFileSync(at("model.press")));
    const marks = own.map(({ positions, normals, uvs, indices }) => [positions, normals, uvs, indices].map(sum));
    assert.deepEqual(original.found.marks, marks);
    // The colour that was painted, as closely as a JPEG has it.
    const [red, green, blue] = picture.levels[0].bytes;
    assert.ok([red - 200, green - 100, blue - 50].every((off) => Math.abs(off) <= 4), `${[red, green, blue]}`);
  });

  await t.test("the packed game does, with a worker of its own", async () => {
    servers.push(await serveStand(out));
    // The game's window is one of the bridge, so only its words can be read from here: the same mark of all numbers.
    const { isAlone, errors } = await read(servers[1].address, original.said.trim());
    assert.ok(!isAlone);
    assert.deepEqual(errors, []);
    assert.ok(fs.existsSync(path.join(out, "workers/press/worker.js")));
  });

  await t.test("the page reads the same without workers", async () => {
    const never = 'globalThis.Worker = class { constructor() { throw new Error("no workers here"); } };';
    const alone = await read(servers[0].address, "Read 2 meshes", never);
    assert.ok(alone.isAlone);
    assert.deepEqual(alone.found, original.found);
  });
});
