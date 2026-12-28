// How scripts of a game are fitted into Spawn.

import assert from "node:assert/strict";
import { test } from "node:test";
import { adapt, NAMES } from "../../packer/adapt.js";
import { declaredIn } from "../../packer/declared.js";
import { gather } from "../../packer/modules.js";
import { scan } from "../../packer/scan.js";
import { waits } from "../../packer/waiting.js";

/** The names that a script gets from the bridge. */
const imported = (code) => /^import \{ (.*) \} from "(.*)";\n/.exec(adapt(code, "main.js").text)?.[1] ?? "";
const kinds = (code) => scan(code).map(({ kind }) => kind);

test("tokens tell texts, comments and expressions from code", () => {
  assert.deepEqual(kinds("a = /x\\/[/]y/g.test('b')"), [
    ...["name", "sign", "regex", "sign", "name", "sign", "string", "sign"],
  ]);
  assert.deepEqual(kinds("a / b / c"), ["name", "sign", "name", "sign", "name"]);
  assert.deepEqual(kinds("`a ${b + `c ${d}`} e`"), [
    ...["template", "name", "sign", "template", "name", "template", "template"],
  ]);
  assert.deepEqual(kinds("1e3 + .5 // window\n/* document */"), ["number", "sign", "number"]);
});

test("declared names are those of the outermost level", () => {
  const code = `
    import a, { b, c as d } from "./x.js";
    import * as e from "./y.js";
    const { f, g: h, ...i } = {}, [j] = [], k = () => { const inner = 1; };
    export function l(parameter) { var hidden; }
    export class M {}
    let n
    const o = function p() {};
  `;
  assert.deepEqual([...declaredIn(scan(code))].sort(), [..."Mabdefhijklno"].sort());
});

test("only free names come from the bridge", () => {
  assert.equal(imported("window.a = document.b;"), "document, window");
  assert.equal(imported("const document = 1; document;"), "");
  assert.equal(imported("a.window; a?.document; ({ location: 1 }); 'fetch'; // self"), "");
  assert.equal(imported("b = c ? window : 0; ({ fetch })"), "fetch, window");
  assert.equal(imported("Math.random() + Math.max(1, 2)"), "chance");
});

test("the way to the bridge depends on where a script lies", () => {
  assert.match(adapt("fetch()", "main.js").text, /from "\.\.\/bridge\/page\/names\.js"/);
  assert.match(adapt("fetch()", "a/b/main.js").text, /from "\.\.\/\.\.\/\.\.\/bridge\/page\/names\.js"/);
});

test("imports and files are found", () => {
  const code = `import "./a.js"; export { b } from './b.js'; export * from "./c.js"; import("./d.js");
    new URL('code_bg.wasm', import.meta.url); x = { from: "./no.js" };`;
  const { imports, files, text } = adapt(code, "pkg/code.js");
  assert.deepEqual(imports, ["./a.js", "./b.js", "./c.js", "./d.js"]);
  assert.deepEqual(files, ["code_bg.wasm"]);
  assert.match(text, /new URL\('code_bg\.wasm', "https:\/\/game\.invalid\/pkg\/code\.js"\)/);
});

test("WebAssembly is loaded without a stream", () => {
  const { text } = adapt("if (typeof WebAssembly.instantiateStreaming === 'function') {}", "main.js");
  assert.equal(text, "if (false) {}");
});

test("import.meta means nothing apart from its address", () => {
  assert.throws(() => adapt("import.meta.env.MODE", "main.js"), /import\.meta\.url/);
});

test("waiting outside of functions is noticed", () => {
  for (const code of [
    "await a();",
    "const b = await a();",
    "if (c) { await a(); }",
    "for await (const d of e) {}",
    "f = [await a()];",
    "const g = async () => {}; await g();",
  ]) {
    assert.equal(waits(scan(code)), true, code);
  }
  for (const code of [
    "async function a() { await b(); }",
    "const a = async () => { if (c) { await b(); } };",
    "const a = async () => await b();",
    "call(async () => { await b(); });",
    "class A { async b() { await c(); } }",
    "a.await; 'await'",
  ]) {
    assert.equal(waits(scan(code)), false, code);
  }
});

test("a script that waits runs in one piece", () => {
  const { text } = adapt('import { a } from "./a.js";\nconst b = await a();\nconsole.log(b);\n', "main.js");
  const [head, body] = text.split("export const ready = (async () => {");
  assert.match(head, /import \{ a \} from "\.\/a\.js";/);
  assert.match(body, /const b = await a\(\);\nconsole\.log\(b\);/);
  assert.throws(() => adapt("export const a = await b();", "main.js"), /exports something as well/);
});

test("the bridge has every name that the packer promises", async () => {
  await import("./engine.js");
  const names = await import("../../bridge/page/names.js");
  for (const name of [...NAMES, "chance"]) assert.ok(name in names, name);
  // The other way round, a name that nobody promises would never be used.
  assert.deepEqual(Object.keys(names).filter((name) => !NAMES.has(name) && name !== "chance"), []);
});

test("workers are found by their whole name, and get their scripts as they are", () => {
  const files = {
    "src/main.js": `const a = new Worker(new URL("./far/work.js", import.meta.url), { type: "module" });
      const b = new Worker('own.js', { type: "module" }); import "./far/sums.js"; new Worker(anything);`,
    "src/far/work.js": 'import { sum } from "./sums.js"; self.onmessage = () => postMessage(sum() + Math.random());',
    "src/far/sums.js": "export const sum = () => performance.now();",
    "own.js": "",
  };
  const { scripts, workers, files: others } = gather(["src/main.js"], (name) => files[name]);
  const main = scripts.get("src/main.js");
  assert.ok(main.includes('new Worker("workers/src/far/work.js", { type: "module" })'), main);
  assert.ok(main.includes('new Worker("workers/own.js", { type: "module" })'));
  assert.ok(main.includes("new Worker(anything)"));
  assert.deepEqual([...scripts.keys()].sort(), ["src/far/sums.js", "src/main.js"]);
  assert.deepEqual([...workers.keys()].sort(), ["own.js", "src/far/sums.js", "src/far/work.js"]);
  assert.deepEqual(others, []);
  // What stands in for the browser needs a page.
  assert.match(scripts.get("src/far/sums.js"), /^import \{ performance \}/);
  assert.equal(workers.get("src/far/sums.js"), files["src/far/sums.js"]);
  assert.equal(workers.get("src/far/work.js"), files["src/far/work.js"]);
});
