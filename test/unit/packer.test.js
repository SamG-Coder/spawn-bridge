// How a game is taken apart and put into the folder of a Spawn game.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { listingModule, pack as packFiles, readListing } from "../../packer/archives.js";
import { filesIn, Folder } from "../../packer/folder.js";
import { gather } from "../../packer/modules.js";
import { pack } from "../../packer/pack.js";
import { readPage } from "../../packer/page.js";
import { LEAST, MOST, MOST_IN_SCRIPT, pieces } from "../../packer/pieces.js";
import { complete } from "../../packer/settings.js";
import { zip } from "../../packer/zip.js";
import "./engine.js";

const { unpack } = await import("../../bridge/files/store.js");

/** An empty folder, with some files in it. */
function folderWith(t, files = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-unit-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

const read = (folder, name) => fs.readFileSync(path.join(folder, name), "utf8");
const loader = (files) => (name) => Buffer.from(files[name] ?? assert.fail(`${name} was asked for`));

test("pieces are put together to the same file, and stay the same around a change", () => {
  const file = randomBytes(9 * LEAST);
  const before = pieces(file);
  assert.deepEqual(Buffer.concat(before), file);
  assert.ok(before.every(({ length }) => length <= MOST));
  const changed = Buffer.concat([randomBytes(100), file]);
  const known = new Set(before.map((piece) => piece.toString("latin1")));
  assert.ok(pieces(changed).filter((piece) => known.has(piece.toString("latin1"))).length >= before.length - 2);
  assert.deepEqual(pieces(Buffer.alloc(0)), []);
});

test("the bridge unpacks what the packer has packed", async () => {
  const bytes = Buffer.from("A lantern, and another lantern. ".repeat(50));
  const archive = zip(bytes);
  assert.ok(archive.length < bytes.length);
  assert.deepEqual(Buffer.from(await unpack(new Uint8Array(archive))), bytes);
  assert.deepEqual(zip(bytes), archive);
});

test("a file knows its pieces, and how to load them", () => {
  const { listing, archives } = packFiles([["a.bin", Buffer.from("abc")]], "folder");
  const [[address, , size]] = listing["a.bin"];
  assert.match(address, /^files\/[\da-f]{16}\.js$/);
  assert.equal(size, 3);
  assert.ok(archives.has(address));
  assert.ok(listingModule(listing).includes(`() => import("../../${address}")`));
  const [[stored]] = packFiles([["a.bin", Buffer.from("abc")]], "store").listing["a.bin"];
  assert.match(stored, /^cdn\/value\.[\da-f]{64}\.zip$/);
});

test("a page is taken apart", () => {
  const page = readPage(
    "index.html",
    loader({
      "index.html": `<!doctype html><html lang="en"><head>
        <link rel="stylesheet" href="css/main.css"><style media="print">p { color: red }</style>
        <script type="module" src="./src/main.js"></script></head>
        <body class="dark" data-a='b'><!-- gone --><p>Hello</p><img src="a.png"><script>go()</script></body></html>`,
      "css/main.css": '@import "more.css" (width > 10px); body { background: url(../a.gif) }',
      "css/more.css": "@font-face { font-family: X; src: url('x.woff2?v=1') }",
      "a.gif": "GIF",
    }),
  );
  assert.equal(page.body, '<p>Hello</p><img src="a.png">');
  assert.deepEqual(page.outermost, { html: { lang: "en" }, body: { class: "dark", "data-a": "b" } });
  assert.deepEqual(page.entries, ["src/main.js", "inline-1.js"]);
  assert.equal(page.inline.get("inline-1.js"), "go()");
  assert.deepEqual([...page.files].sort(), ["a.png", "css/x.woff2"]);
  assert.match(page.styles, /@media \(width > 10px\) \{\n@font-face/);
  assert.match(page.styles, /url\("data:image\/gif;base64,R0lG"\)/);
  assert.match(page.styles, /@media print/);
});

test("pictures that are written into the styles stay as they are", () => {
  const drawn = "url(\"data:image/svg+xml,%3Csvg fill='url(%23g)'/%3E\")";
  const css = `a { background: ${drawn}, url( 'b.gif' ), url(b.gif) }`;
  const { styles } = readPage("index.html", loader({ "index.html": `<style>${css}</style>`, "b.gif": "GIF" }));
  const gif = 'url("data:image/gif;base64,R0lG")';
  assert.ok(styles.includes(`a { background: ${drawn}, ${gif}, ${gif} }`));
});

test("nothing is loaded from elsewhere", () => {
  const page = '<script src="https://example.com/a.js"></script>';
  assert.throws(() => readPage("index.html", loader({ "index.html": page })), /nothing from elsewhere/);
});

test("settings are checked", () => {
  assert.throws(() => complete({ nmae: "x" }, "."), /no setting "nmae"/);
  assert.throws(() => complete({ players: 0 }, "."), /"players" has to be/);
  assert.throws(() => complete({ store: "cloud" }, "."), /"store" has to be/);
  assert.equal(complete({}, "/games/a").page, path.resolve("/games/a/index.html"));
});

test("a folder is swept of its own old files, and of nothing else", (t) => {
  const root = folderWith(t, { "mine.js": "mine" });
  const first = new Folder(root);
  first.write("a.js", "a");
  first.write("b.js", "b");
  first.finish();
  // Nobody can make the packer remove something outside of its folder.
  fs.appendFileSync(path.join(root, "bridge/written.txt"), "../outside.js\nmine.js/../../outside.js\n");
  const outside = path.join(path.dirname(root), "outside.js");
  fs.writeFileSync(outside, "");
  t.after(() => fs.rmSync(outside, { force: true }));
  const second = new Folder(root);
  second.write("a.js", "a");
  second.finish();
  assert.deepEqual(filesIn(root), ["a.js", "bridge/written.txt", "mine.js"]);
  assert.ok(fs.existsSync(outside));
});

const GAME = {
  "index.html": '<body><p id="a">Hi</p><script type="module" src="main.js"></script></body>',
  "main.js": 'import { b } from "./b.js";\ndocument.title = b;\n',
  "b.js": 'export const b = "b";\n',
  "data/level.json": "{}",
};

test("a whole game is packed, the same way every time", async (t) => {
  const [game, out] = [folderWith(t, GAME), folderWith(t)];
  const settings = complete({ name: "A: game", out, assets: ["data"], players: 4 }, game);
  assert.deepEqual((({ scripts, files }) => [scripts, files])(await pack(settings)), [2, 1]);
  assert.match(read(out, "boot.js"), /^room\.maxPlayers = 4;$/m);
  assert.match(read(out, "boot.js"), /await \(await late\(\(\) => import\("\.\/game\/main\.js"\)\)\)\.ready;/);
  assert.match(read(out, "world.config.yaml"), /^name: "A: game"$/m);
  assert.match(read(out, "bridge/files/listing.js"), /"data\/level\.json"/);
  assert.match(read(out, "bridge/LICENSE.txt"), /^MIT License$/m);
  const version = read(out, "bridge/version.js");
  await pack(settings);
  assert.equal(read(out, "bridge/version.js"), version);
  fs.writeFileSync(path.join(game, "b.js"), 'export const b = "c";\n');
  await pack(settings);
  assert.notEqual(read(out, "bridge/version.js"), version);
});

test("leaderboards bring their table and their rule", async (t) => {
  const [game, out] = [folderWith(t, GAME), folderWith(t)];
  await pack(complete({ out, boards: { wins: { name: "Wins" } } }, game));
  assert.match(read(out, "world.yml"), /^tools: \[boot, bridge\/things\/ranks\]$/m);
  assert.match(read(out, "world.config.yaml"), /^ {2}wins: \{ name: "Wins", direction: desc \}$/m);
  assert.match(read(out, "database.sql"), /CREATE TABLE results/);
});

test("a new game on Spawn has settings of its own, so the author hears of missing leaderboards", async (t) => {
  const mine = 'name: "New"\nengine:\n  core: 2\n';
  const [game, out] = [folderWith(t, GAME), folderWith(t, { "world.config.yaml": mine })];
  const heard = [];
  await pack(complete({ out, boards: { wins: { name: "Wins" } } }, game), (words) => heard.push(words));
  assert.equal(read(out, "world.config.yaml"), mine);
  assert.match(heard.join("\n"), /^leaderboards:\n {2}wins: \{ name: "Wins", direction: desc \}$/m);
});

test("things for sale are written where Spawn finds them, and the author hears of what is missing", async (t) => {
  const shop = { hat: { name: 'Hat, "straw"', price: 20 }, tea: { name: "Tea", price: 5, once: false } };
  const [game, out, heard] = [folderWith(t, GAME), folderWith(t), []];
  const packed = (goods) => pack(complete({ out, shop: goods }, game), (words) => heard.push(words));
  await packed(shop);
  const lines = 'sell:\n  hat: { name: "Hat, \\"straw\\"", price: 20, once: true }\n  tea: { name: "Tea", price: 5 }\n';
  assert.ok(read(out, "world.config.yaml").endsWith(lines));
  assert.ok(read(out, "boot.js").includes(`  goods: ${JSON.stringify(shop)},\n`));
  assert.deepEqual(heard, []);
  await packed({ ...shop, tea: { name: "Tea", price: 50 } });
  assert.match(heard.join("\n"), /^sell:\n {2}tea: \{ name: "Tea", price: 50, once: true \}$/m);
  for (const wrong of [{ hat: 20 }, { "a hat": shop.hat }, { hat: { name: "Hat", price: 1.5 } }, { hat: {} }]) {
    assert.throws(() => complete({ shop: wrong }, game), /"shop" has to be/);
  }
});

test("a sentence for devices that cannot play goes to where the game begins", async (t) => {
  const [game, out] = [folderWith(t, GAME), folderWith(t)];
  await pack(complete({ out, notFor: { phone: 'Not on a "phone".' } }, game));
  assert.match(read(out, "boot.js"), /^ {2}notFor: \{"phone":"Not on a \\"phone\\"\."\},$/m);
  assert.throws(() => complete({ notFor: { watch: "No." } }, game), /"notFor" has to be/);
});

test("overrides win over the bridge", async (t) => {
  const [game, out] = [folderWith(t, { ...GAME, "over/bridge/page/picture.js": "// ours\n" }), folderWith(t)];
  await pack(complete({ out, overrides: "over" }, game));
  assert.equal(read(out, "bridge/page/picture.js"), "// ours\n");
});

test("whoever writes down by themselves what a player has hears of the thing for saves", async (t) => {
  const you = "you:\n  per: player\n  bridge/things/save: {}\n";
  const [game, out, heard] = [folderWith(t, { ...GAME, "over/you.yml": you }), folderWith(t), []];
  await pack(complete({ out }, game), (words) => heard.push(words));
  assert.deepEqual(heard, []);
  await pack(complete({ out, overrides: "over" }, game), (words) => heard.push(words));
  assert.match(heard.join("\n"), /^own:\n {2}per: player\n {2}private: true\n {2}bridge\/things\/own: \{\}$/m);
});

test("a game with an older bridge keeps the names of its things", async (t) => {
  const [game, out] = [folderWith(t, GAME), folderWith(t)];
  await pack(complete({ out, things: "my", boards: { wins: { name: "Wins" } } }, game));
  assert.match(read(out, "you.yml"), /^ {2}mysave: \{\}$/m);
  assert.match(read(out, "world.yml"), /^tools: \[boot, myranks\]$/m);
  assert.match(read(out, "mysave.js"), /schema = \{ data: "u8\[\]" \}/);
  assert.match(read(out, "you.yml"), /^own:\n {2}per: player\n {2}private: true\n {2}myown: \{\}$/m);
  assert.match(read(out, "bridge/page/browser/kept.js"), /SAVE = "mysave"/);
  const texts = filesIn(out).filter((name) => name !== "bridge/written.txt");
  assert.ok(texts.every((name) => !name.includes("things/") && !read(out, name).includes("bridge/things/")));
  assert.throws(() => complete({ things: "My things" }, game), /"things" has to be/);
});

test("files beside the page's folder get the names that the game asks for", async (t) => {
  const files = Object.fromEntries(Object.entries(GAME).map(([name, text]) => [`page/${name}`, text]));
  const [game, out] = [folderWith(t, { ...files, "levels/1.json": "{}" }), folderWith(t)];
  await pack(complete({ page: "page/index.html", out, assets: ["../levels"] }, game));
  assert.match(read(out, "bridge/files/listing.js"), /^ {2}"levels\/1\.json": /m);
});

test("files that are kept have the archives of the last run", () => {
  const before = packFiles([["a.bin", Buffer.from("old")], ["b.bin", Buffer.from("b")]], "store").listing;
  assert.deepEqual(readListing(listingModule(before)), before);
  const { listing, archives } = packFiles(
    [["a.bin", Buffer.from("new")], ["b.bin", Buffer.from("c")]],
    "store",
    { "a.bin": before["a.bin"] },
  );
  assert.deepEqual(listing["a.bin"], before["a.bin"]);
  assert.notDeepEqual(listing["b.bin"], before["b.bin"]);
  assert.equal(archives.size, 1);
});

test("what cannot run says why", async (t) => {
  const out = folderWith(t);
  const packWith = (files) => pack(complete({ out }, folderWith(t, { ...GAME, ...files })));
  await assert.rejects(packWith({ "main.js": 'import * as three from "three";' }), /bundle the game first/);
  await assert.rejects(packWith({ "main.js": 'import "../secret.js";' }), /outside the page's folder/);
  await assert.rejects(packWith({ "main.js": 'import "./missing.js";' }), /missing\.js is missing/);
});

test("an import map says which file is behind a name", () => {
  const map = '<script type="importmap">{ "imports": { "three": "./vendor/three.js", "lib/": "/lib/" } }</script>';
  const { imports } = readPage("index.html", loader({ "index.html": map }));
  const files = {
    "game/main.js": 'import { a } from "three";\nimport "lib/b.js";\n',
    "vendor/three.js": "export const a = 1;\n",
    "lib/b.js": "1;\n",
  };
  const { scripts } = gather(["game/main.js"], (name) => files[name], imports);
  assert.deepEqual([...scripts.keys()].sort(), Object.keys(files).sort());
  assert.match(scripts.get("game/main.js"), /from "\.\.\/vendor\/three\.js";\nimport "\.\.\/lib\/b\.js"/);
  assert.throws(() => gather(["game/main.js"], (name) => files[name]), /no import map/);
  const far = map.replace("./vendor", "https://example.com");
  assert.throws(() => readPage("index.html", loader({ "index.html": far })), /nothing from elsewhere/);
});

test("scripts that hold files stay short enough for Spawn to load", () => {
  const { listing } = packFiles([["a.bin", randomBytes(MOST_IN_SCRIPT * 2.5)]], "folder");
  assert.deepEqual(listing["a.bin"].map(([, , size]) => size / MOST_IN_SCRIPT), [1, 1, 0.5]);
});

test("the renderer for Three.js is only there for games that want it", async (t) => {
  const page = { "index.html": '<script type="module" src="a.js"></script>', "a.js": "1;\n" };
  const [game, plain, deep] = [folderWith(t, page), folderWith(t), folderWith(t)];
  await pack(complete({ out: plain }, game));
  await pack(complete({ out: deep, three: { texture: 1024 } }, game));
  assert.ok(!filesIn(plain).some((name) => name.startsWith("bridge/three/")));
  assert.match(read(deep, "bridge/three/settings.js"), /size = 1024;[\s\S]*shadow = 2048;/);
  assert.match(read(deep, "bridge/page/picture.js"), /isClear: true/);
  assert.match(read(deep, "world.yml"), /bridge\/three\/scene, boot\]/);
  assert.throws(() => complete({ three: { texture: 500 } }, game), /"three" has to be/);
});

test("the renderer that follows rays is only there for games that want it", async (t) => {
  const page = { "index.html": '<script type="module" src="a.js"></script>', "a.js": "1;\n" };
  const [game, plain, lit] = [folderWith(t, page), folderWith(t), folderWith(t)];
  await pack(complete({ out: plain }, game));
  await pack(complete({ out: lit, traced: true }, game));
  assert.ok(!filesIn(plain).some((name) => name.startsWith("bridge/traced/")));
  assert.ok(!filesIn(lit).some((name) => name.startsWith("bridge/three/")));
  assert.match(read(lit, "boot.js"), /import { isBusy, traced } from "\.\/bridge\/traced\/index\.js";/);
  assert.match(read(lit, "boot.js"), /  isBusy,\n  traced,\n/);
  assert.match(read(lit, "bridge/page/picture.js"), /tracedShown/);
  // Whatever the files import has to be there as well.
  for (const name of filesIn(lit).filter((it) => it.startsWith("bridge/traced/"))) {
    for (const [, from] of read(lit, name).matchAll(/ from "(\..+)";/g)) {
      assert.ok(filesIn(lit).includes(path.posix.join(path.posix.dirname(name), from)), `${name} imports ${from}`);
    }
  }
  assert.throws(() => complete({ three: true, traced: true }, game), /take one of them/);
});

test("names in WebAssembly files are taken out for games that want it", async (t) => {
  const wasm = Buffer.from("\0asm\x01\0\0\0\0\x07\x04name\x07\0", "latin1");
  const game = folderWith(t, { "index.html": "<body></body>", "a.wasm": wasm });
  const packed = (said) => pack({ ...complete({ assets: ["a.wasm"], ...said }, game), out: path.join(game, "out") });
  const [as, without] = [await packed({}), await packed({ bare: true })];
  assert.ok(without.bytes < as.bytes);
  assert.deepEqual(fs.readFileSync(path.join(game, "a.wasm")), wasm);
});
