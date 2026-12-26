// The parts of the bridge that need no display.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { window } = await import("../../bridge/page/names.js");
const { MOST, pack, unpack } = await import("../../bridge/net/letter.js");
const { nameOf } = await import("../../bridge/files/store.js");
const { fits, parseSelectors } = await import("../../bridge/page/style/selectors.js");
const { declarations, parseSheet } = await import("../../bridge/page/style/sheet.js");
const { expanded } = await import("../../bridge/page/style/shorthands.js");

const { document } = window;

/** An element with some HTML in it. */
function holder(html) {
  const element = document.createElement("div");
  element.innerHTML = html;
  return element;
}

const matches = (element, selector) => parseSelectors(selector).some((one) => fits(element, one));

test("letters keep their bytes", () => {
  for (const length of [0, 1, 4, 5, MOST]) {
    const bytes = Uint8Array.from({ length }, (_, index) => index % 251);
    assert.deepEqual(unpack([...pack(bytes, 7)]), length ? bytes : null);
  }
  assert.notEqual(pack(new Uint8Array(3), 1)[0], pack(new Uint8Array(3), 2)[0]);
});

test("addresses become the names of files", () => {
  assert.equal(nameOf("./a/../b/c.json?v=2#x"), "b/c.json");
  assert.equal(nameOf("https://game.invalid/pkg/a.wasm"), "pkg/a.wasm");
  assert.equal(nameOf("/a.png"), "a.png");
});

test("HTML is read as browsers read it", () => {
  const list = holder("<ul><li>One<li class=b>Two &amp; &#51;</ul><p>a<br>b</p><!-- no --><input disabled>");
  assert.equal(list.innerHTML, '<ul><li>One</li><li class="b">Two &amp; 3</li></ul><p>a<br>b</p><input disabled="">');
  assert.equal(holder("a</b>c").textContent, "ac");
  const gradient = holder('<svg viewBox="0 0 1 1"><linearGradient id="g"></linearGradient></svg>');
  assert.equal(gradient.querySelector("linearGradient").id, "g");
});

test("nodes can be moved and changed", () => {
  const box = holder("<b>1</b><i>2</i>");
  const [first, second] = box.children;
  box.insertBefore(second, first);
  first.after("!");
  assert.equal(box.textContent, "21!");
  first.remove();
  assert.equal(box.innerHTML, "<i>2</i>!");
  second.classList.toggle("on");
  second.dataset.someThing = "x";
  second.style.fontSize = "2px";
  assert.equal(second.getAttribute("class"), "on");
  assert.equal(second.getAttribute("data-some-thing"), "x");
  assert.equal(second.style.cssText, "font-size: 2px;");
});

test("events go down and up again", () => {
  const outer = holder("<button>x</button>");
  const [inner] = outer.children;
  const heard = [];
  outer.addEventListener("ping", () => heard.push("down"), true);
  outer.addEventListener("ping", () => heard.push("up"));
  inner.addEventListener("ping", () => heard.push("once"), { once: true });
  const { Event } = window;
  inner.dispatchEvent(new Event("ping", { bubbles: true }));
  inner.dispatchEvent(new Event("ping"));
  assert.deepEqual(heard, ["down", "once", "up"]);
  inner.addEventListener("stop", (event) => event.preventDefault());
  assert.equal(inner.dispatchEvent(new Event("stop", { cancelable: true })), false);
});

test("selectors find what they are about", () => {
  const [one, two, three] = holder('<p class="a b">1</p><p id="c" data-x="yes no">2</p><p>3</p>').children;
  const about = (element, right, wrong) => {
    for (const selector of right) assert.ok(matches(element, selector), selector);
    for (const selector of wrong) assert.ok(!matches(element, selector), selector);
  };
  about(one, ["p.a.b", "div > p", ":first-child", ":not(.c)", ":is(i, .a)"], [".a .b", "p + p", ":last-child"]);
  about(two, ["#c", ".a + p", ".a ~ p", "[data-x~=no]", "[data-x^=yes]", "[data-x*='s n']"], ["[data-x=yes]", "p.a"]);
  about(three, [".a ~ p", ":nth-child(odd)", ":nth-child(3)", ":nth-last-child(1)"], [".a + p", ":only-child"]);
});

test("a rule nobody knows does not spoil the others", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const { rules, keyframes } = parseSheet(`
    @charset "utf-8"; a:unheard-of { color: red } b { color: blue }
    @layer x { i { color: green } } @supports (display: grid) { u { color: gray } }
    @keyframes k { from { opacity: 0 } 50%, to { opacity: 1 } }`);
  assert.equal(rules.length, 3);
  assert.equal(warn.mock.callCount(), 1);
  assert.deepEqual(keyframes.get("k").map(({ offset }) => offset), [0, 0.5, 1]);
});

test("declarations are taken apart, and so is font", () => {
  assert.deepEqual(declarations('content: "a;b"; --x: 1 !important'), [
    { property: "content", value: '"a;b"', important: false },
    { property: "--x", value: "1", important: true },
  ]);
  assert.deepEqual(Object.fromEntries(expanded("font", 'italic 700 16px / 1.2 "A B", serif')), {
    "font-style": "italic",
    "font-weight": "700",
    "font-size": "16px",
    "line-height": "1.2",
    "font-family": '"A B", serif',
  });
  assert.deepEqual(expanded("font", "inherit")[0], ["font-style", "inherit"]);
});

test("the edges of the display are known", () => {
  const [{ value }] = declarations("padding: calc(1px + env(safe-area-inset-top, 20px)) 0");
  assert.equal(value, "calc(1px + var(--safe-top, 0px)) 0");
});

test("what is stored can be read and removed", () => {
  const { localStorage } = window;
  localStorage.setItem("a", 1);
  localStorage.setItem("b", "2");
  assert.equal(localStorage.getItem("a"), "1");
  localStorage.removeItem("a");
  assert.equal(localStorage.getItem("a"), null);
  assert.deepEqual([localStorage.length, localStorage.key(0)], [1, "b"]);
  localStorage.clear();
  assert.equal(localStorage.length, 0);
});
