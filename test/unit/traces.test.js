// What must not go to Spawn: whoever makes the game, and their computer. All names, keys and folders here are invented.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pack as packFiles, written } from "../../packer/archives.js";
import { pack } from "../../packer/pack.js";
import { complete } from "../../packer/settings.js";
import { isName, Search, sentence } from "../../packer/traces.js";

const OWNER = {
  names: { "the name in git's settings": ["Orla Quillfeather"], "the name of the user": ["quillfeather"] },
  computer: "OAK-TABLE-7",
  mails: ["orla@quill.owl", "1+orla@users.noreply.github.com"],
  folders: ["D:\\making\\owlgame", "/srv/owl/clone"],
};
/** Put together here, so that no search for keys, whoever may run it, finds one in this file. */
const letters = (count) => "aB3dE5gH1jK2mN4pQ6rS7tU8vW9xY0z".repeat(9).slice(0, count);

const search = new Search(OWNER);
const kinds = (text, name = "game/main.js") => search.file(name, text).map(({ what }) => what);

function folderWith(t, files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-traces-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

test("folders of the computer are found, however they are written", () => {
  const user = "the folder of a user";
  const lines = ['"C:\\\\Users\\\\pim\\\\a.js"', "// c:/users/pim/a.js", "/Users/pim/a", "/home/pim/a", "/c/Users/pim"];
  for (const line of lines) {
    assert.deepEqual(kinds(`run();\nload(${line})`), [user], line);
  }
  assert.deepEqual(kinds("see file:///home/pim/a.js", "notes.txt"), [user]);
  assert.deepEqual(kinds('"E:\\\\work\\\\tools\\\\a.js"'), ["a path of a drive"]);
  assert.deepEqual(kinds("E:\\work\\tools\\a.js", "notes.txt"), ["a path of a drive"]);
  for (const line of ['"D:/making/owlgame/a.js"', "/d/making/owlgame", "/srv/owl/clone"]) {
    assert.deepEqual(kinds(line), ["a folder of this computer"], line);
  }
});

test("names, the computer's too, and the mail address are found", () => {
  assert.deepEqual(kinds("// by quillfeather"), ["the name of the user"]);
  assert.deepEqual(kinds("const QUILLFEATHER_2 = 1"), ["the name of the user"]);
  assert.deepEqual(kinds("Orla  Quillfeather"), ["the name in git's settings"]);
  assert.deepEqual(kinds("oak-table-7"), ["the name of this computer"]);
  assert.deepEqual(kinds("ORLA@quill.owl"), ["the mail address in git's settings"]);
  assert.deepEqual(kinds("1+orla@users.noreply.github.com"), []);
  assert.deepEqual(search.file("art/quillfeather.png", "").map(({ place }) => place), ["its name"]);
});

test("keys and tokens are found, and never shown", () => {
  const keys = [
    `AKIA${"Q7".repeat(8)}`,
    `AIza${letters(35)}`,
    `ghp_${letters(36)}`,
    `sk-${letters(48)}`,
    `sk_live_${letters(24)}`,
    `xoxb-${letters(30)}`,
    `eyJ${letters(20)}.eyJ${letters(30)}.${letters(40)}`,
    `-----BEGIN ${"RSA "}PRIVATE KEY-----`,
    `postgres://owl:${letters(12)}@db.example.org/`,
  ];
  for (const key of keys) {
    const found = search.file("game/a.js", `const a = 1;\n  use("${key}");`);
    assert.deepEqual(found.map(({ what, place }) => [what, place]), [["a key or a token", "line 2, letter 8"]], key);
    assert.ok(!sentence(found[0]).includes(key.slice(0, 5)));
  }
});

test("what only looks like it is left alone", () => {
  const harmless = [
    'fetch("https://example.com/Users/pim/a"); fetch("https://www.example.com/home/pim/a")',
    '"/home/web_user/a"; "/home/runner/work/a"; "C:\\\\Users\\\\Public\\\\a"; "/home/<name>/a"; `/Users/${name}/a`',
    "const a={b:/word/gi.test(c),d:/one/two/i}; `Plan A:\\nMove\\nJump`; e ? f:/ab/g.exec(h)",
    ".sk-folding-cube-with-a-very-long-name-1 {}",
    'open("https://example.com:8080/a@b"); `https://${user}:${word}@example.com`',
    "quillfeathers and sharpquillfeather",
  ];
  for (const text of harmless) assert.deepEqual(kinds(text), [], text);
  const short = new Search({ names: { "the name of the user": ["max", "root"] } });
  assert.deepEqual(short.file("a.js", "Math.max(1, 2); root.max"), []);
});

test("files of numbers are looked through as well", () => {
  const around = (text, how) => Buffer.concat([Buffer.alloc(100), Buffer.from(text, how), Buffer.alloc(9, 200)]);
  const [first] = search.file("game.wasm", around("a None valueC:\\Users\\pim\\.cargo\\x.rs"));
  assert.deepEqual([first.what, first.place], ["the folder of a user", "byte 112"]);
  assert.deepEqual(kinds(around("panicked/home/pim/x.rs"), "game.wasm"), ["the folder of a user"]);
  assert.deepEqual(kinds(around("Orla Quillfeather", "utf16le"), "a.mp3"), ["the name in git's settings"]);
  // Four letters in the middle of numbers are chance.
  const pim = new Search({ names: { "the name of the user": ["pimo"] } });
  assert.deepEqual(pim.file("a.png", around("pimo")), []);
  assert.equal(pim.file("a.png", around("Artist: pimo")).length, 1);
});

test("allowed words are let through, and more of one kind are counted", () => {
  const allowing = new Search(OWNER, ["Quillfeather", "/home/pim/"]);
  assert.deepEqual(allowing.file("a.js", "quillfeather /home/pim/a"), []);
  assert.equal(allowing.file("a.js", "orla@quill.owl").length, 1);
  assert.equal(search.file("a.js", "quillfeather, quillfeather\nquillfeather")[0].more, 2);
  assert.throws(() => complete({ allow: ["a"] }, "."), /"allow" has to be/);
});

test("pieces that the packer has written are opened", (t) => {
  const { archives } = packFiles([["a.txt", Buffer.from("made by quillfeather")]], "folder");
  const [[address, archive]] = [...archives];
  const folder = folderWith(t, { [address]: written(archive), "b.js": "" });
  assert.deepEqual(search.folder(folder).map(({ file }) => file), [address]);
});

test("the packer says what it has found, and uploads nothing then", async (t) => {
  const game = folderWith(t, {
    "index.html": '<body><script src="main.js"></script></body>',
    "main.js": 'load("/home/pim/a.txt");',
    "a.txt": "E:\\work\\tools\\a.txt",
  });
  const settings = { ...complete({ assets: ["a.txt"] }, game), out: path.join(game, "out") };
  const { traces } = await pack(settings);
  assert.deepEqual(traces.map(({ file }) => file).sort(), ["a.txt", "game/main.js"]);
  await assert.rejects(pack({ ...settings, store: "store" }), /nothing was uploaded[^]*a\.txt, line 1/);
  assert.ok(!fs.existsSync(path.join(game, ".spawn-bridge/stored.txt")));
});

test("a name alone is no reason to stop, as in \"made by\"", () => {
  const whats = (text) => search.file("a.txt", text).map(({ what }) => [what, isName(what)]);
  assert.deepEqual(whats("Made by Orla Quillfeather"), [["the name in git's settings", true]]);
  assert.deepEqual(whats(OWNER.mails[0]), [["the mail address in git's settings", false]]);
  assert.deepEqual(whats("/home/pim/a.txt"), [["the folder of a user", false]]);
});

test("commits tell who made them", (t) => {
  const clone = folderWith(t, { "a.js": "a", "secret.txt": "quillfeather", ".gitignore": "secret.txt" });
  const git = (...words) => execFileSync("git", ["-C", clone, ...words], { stdio: "ignore" });
  git("init");
  git("config", "user.name", "Orla Quillfeather");
  git("config", "user.email", OWNER.mails[0]);
  git("add", "a.js");
  git("commit", "--no-verify", "--no-gpg-sign", "-m", "First");
  const places = new Set(search.commits(clone).map(({ place }) => place));
  assert.deepEqual([...places], ["commits not pushed yet", "the next commit"]);
  // Git does not send what it ignores.
  assert.deepEqual(search.folder(clone), []);
});
