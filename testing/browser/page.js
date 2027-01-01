// A page in the browser, and somebody who plays there: they look, press, drag and write.

import fs from "node:fs";
import path from "node:path";

/** How long a press lasts, in milliseconds. Games look at what is held once in a frame, and a shorter one gets lost. */
const PRESS = 120;
/** Steps of a finger or a mouse on its way. */
const STEPS = 12;
const FRAME = 16;

const wait = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));

/** Keys whose `key` is another word than their `code`, with what they write. */
const KEYS = {
  Space: { key: " ", text: " " },
  Enter: { key: "Enter", text: "\r" },
  ShiftLeft: { key: "Shift" },
  ControlLeft: { key: "Control" },
};

/** Numbers of keys that the browser itself does something with. */
const NUMBERS = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39 };

export class Page {
  /** Everything that has gone wrong on the page: errors nobody caught, and what was written with `console.error`. */
  errors = [];
  /** Everything else that was written to the console. */
  messages = [];
  #wire;
  #session;
  #target;
  #touch = false;
  /** The frames in it that come from other addresses, by their sessions. Spawn runs every game in one. */
  #frames = new Map();
  /** What a server is to refuse, as `{ part, left, status }`. */
  #refused = [];

  constructor(wire, session, target) {
    this.#wire = wire;
    this.#session = session;
    this.#target = target;
    wire.listen(session, (method, params) => this.#hear(method, params));
  }

  /** The addresses of the frames in it that come from elsewhere. */
  get frames() {
    return [...this.#frames.values()];
  }

  send(method, params) {
    return this.#wire.send(method, params, this.#session);
  }

  /**
   * Says it to the page and to every frame in it that comes from elsewhere. Spawn runs every game in one, with a
   * processor of its own, so a brake or a profile that only the page hears of says nothing about the game. Returns the
   * answers, without those of frames that do not know the question.
   */
  async everywhere(method, params) {
    const sessions = [this.#session, ...this.#frames.keys()];
    const answers = await Promise.allSettled(sessions.map((session) => this.#wire.send(method, params, session)));
    return answers.filter(({ status }) => status === "fulfilled").map(({ value }) => value);
  }

  async prepare({ width, height, scale, touch, language }) {
    this.#touch = touch;
    await Promise.all([this.send("Page.enable"), this.#watch(this.#session)]);
    await this.resize({ width, height, scale });
    await this.send("Emulation.setLocaleOverride", { locale: language });
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    if (touch) await this.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  }

  async resize({ width, height, scale = 1 }) {
    this.width = width;
    this.height = height;
    const metrics = { width, height, deviceScaleFactor: scale, mobile: this.#touch };
    await this.send("Emulation.setDeviceMetricsOverride", metrics);
  }

  /** Listens to a page or a frame, and to every frame that comes into it. */
  async #watch(session) {
    const ask = (method, params) => this.#wire.send(method, params, session);
    const how = { autoAttach: true, waitForDebuggerOnStart: false, flatten: true };
    await Promise.all([ask("Runtime.enable"), ask("Log.enable"), ask("Target.setAutoAttach", how)]);
  }

  #hear(method, params) {
    if (method === "Target.attachedToTarget") {
      const { sessionId, targetInfo } = params;
      if (targetInfo.type !== "iframe") return;
      this.#frames.set(sessionId, targetInfo.url);
      this.#wire.listen(sessionId, (inner, details) => this.#hear(inner, details));
      // It may be gone again before it answers.
      this.#watch(sessionId).catch(() => {});
    } else if (method === "Target.detachedFromTarget") {
      this.#frames.delete(params.sessionId);
    } else if (method === "Runtime.exceptionThrown") {
      const { text, exception } = params.exceptionDetails;
      this.errors.push(exception?.description ?? text);
    } else if (method === "Runtime.consoleAPICalled") {
      const words = params.args.map(({ value, description }) => value ?? description ?? "").join(" ");
      (params.type === "error" ? this.errors : this.messages).push(words);
    } else if (method === "Fetch.requestPaused") {
      // The page may be gone before it gets an answer.
      this.#answer(params).catch(() => {});
    } else if (method === "Log.entryAdded" && params.entry.level === "error") {
      // The browser also tells of what was refused on purpose.
      if (this.#refused.some(({ part }) => params.entry.url?.includes(part))) return;
      this.errors.push(`${params.entry.text} ${params.entry.url ?? ""}`.trim());
    }
  }

  /**
   * Has the next requests for a file fail, as servers do now and then: whatever has `part` in its address is answered
   * with the error `status`, so many `times`. After that it arrives. Returns an object whose `left` says how many times
   * are still to come. Files of frames from elsewhere always arrive.
   */
  async refuse(part, { times = 2, status = 400 } = {}) {
    const refusal = { part, left: times, status };
    this.#refused.push(refusal);
    // What the browser has kept would not be asked for at all.
    await this.send("Network.setCacheDisabled", { cacheDisabled: true });
    await this.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    return refusal;
  }

  async #answer({ requestId, request }) {
    const refusal = this.#refused.find(({ part, left }) => left > 0 && request.url.includes(part));
    if (!refusal) return this.send("Fetch.continueRequest", { requestId });
    refusal.left -= 1;
    return this.send("Fetch.fulfillRequest", { requestId, responseCode: refusal.status });
  }

  /** Goes to an address, and waits until everything it names has been loaded. */
  async goto(address) {
    const { errorText } = await this.send("Page.navigate", { url: address });
    if (errorText) throw new Error(`${address}: ${errorText}`);
    await this.until("document.readyState === 'complete'");
  }

  /**
   * Runs a script on the page. Returns what it returns, as far as JSON can say it. With `frame`, a part of the address
   * of one of the `frames`, it runs in there.
   */
  async evaluate(script, { frame } = {}) {
    const isMeant = ([, address]) => address.includes(frame);
    const inner = frame === undefined ? this.#session : [...this.#frames].find(isMeant)?.[0];
    if (!inner) throw new Error(`the page has no frame from ${frame}`);
    const expression = typeof script === "function" ? `(${script})()` : script;
    const how = { expression, awaitPromise: true, returnByValue: true };
    const answer = await this.#wire.send("Runtime.evaluate", how, inner);
    const { exceptionDetails, result } = answer;
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  /** Waits until a script on the page returns something true, and returns that. */
  async until(script, patience = 15_000) {
    const end = Date.now() + patience;
    for (;;) {
      // While a page is being exchanged for another one there is nobody to ask.
      const value = await this.evaluate(script).catch(() => undefined);
      if (value) return value;
      if (Date.now() > end) throw new Error(`waited ${patience / 1000} s for ${script}`);
      await wait(50);
    }
  }

  wait = wait;

  /**
   * The middle of the smallest element that says something, or that a selector finds if it begins with `css=`. Works on
   * ordinary pages and in the stand, but not on Spawn, whose boxes are no elements.
   */
  async find(words, patience) {
    return this.until(`(${findOnPage})(${JSON.stringify(words)})`, patience).catch((error) => {
      throw error.message.startsWith("waited") ? new Error(`nothing on the page says "${words}"`) : error;
    });
  }

  /** Whether the page says something right now. */
  async says(words) {
    return Boolean(await this.evaluate(`(${findOnPage})(${JSON.stringify(words)})`));
  }

  /** Presses a place `[x, y]`, or the element that `find()` finds, with a finger on a phone and the mouse elsewhere. */
  async press(place, duration = PRESS) {
    const [x, y] = await this.#placeOf(place);
    await this.#down(x, y);
    await wait(duration);
    await this.#up(x, y);
    await wait(FRAME);
  }

  /** Drags from one place to another. */
  async drag(from, to, duration = 200) {
    const [[x, y], [toX, toY]] = [await this.#placeOf(from), await this.#placeOf(to)];
    await this.#down(x, y);
    for (let step = 1; step <= STEPS; step += 1) {
      await wait(duration / STEPS);
      await this.#move(x + ((toX - x) * step) / STEPS, y + ((toY - y) * step) / STEPS, true);
    }
    await wait(FRAME);
    await this.#up(toX, toY);
  }

  /** Moves the mouse somewhere without pressing it. */
  async point(place) {
    const [x, y] = await this.#placeOf(place);
    await this.#move(x, y, false);
  }

  /** Turns the wheel of the mouse. */
  async wheel(place, deltaY) {
    const [x, y] = await this.#placeOf(place);
    await this.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY });
  }

  /** Holds a key for a while, by its `code`: "KeyW", "Space", "ArrowUp". */
  async key(code, duration = PRESS) {
    const known = KEYS[code];
    const letter = /^(?:Key|Digit)(.)$/.exec(code)?.[1].toLowerCase();
    const number = NUMBERS[code] ?? letter?.toUpperCase().charCodeAt(0);
    const details = { code, key: known?.key ?? letter ?? code, windowsVirtualKeyCode: number };
    const text = known?.text ?? letter;
    await this.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...details });
    await wait(duration);
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...details });
  }

  /** Writes into whatever has the focus. */
  async type(text) {
    await this.send("Input.insertText", { text });
    await wait(FRAME * 2);
  }

  /** Takes a picture as PNG. With a `file` it is written there as well. */
  async screenshot(file = undefined) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    const bytes = Buffer.from(data, "base64");
    if (file) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    return bytes;
  }

  async close() {
    await this.#wire.send("Target.closeTarget", { targetId: this.#target });
  }

  async #placeOf(place) {
    return typeof place === "string" ? this.find(place) : place;
  }

  async #down(x, y) {
    if (this.#touch) return this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await this.#move(x, y, false);
    const press = { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 };
    return this.send("Input.dispatchMouseEvent", press);
  }

  #move(x, y, isDown) {
    if (this.#touch) return this.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    const held = isDown ? { button: "left", buttons: 1 } : { button: "none", buttons: 0 };
    return this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, ...held });
  }

  #up(x, y) {
    if (this.#touch) return this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const release = { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 };
    return this.send("Input.dispatchMouseEvent", release);
  }
}

/** Runs on the page, so it must not use anything from around it. */
function findOnPage(words) {
  const isSelector = words.startsWith("css=");
  const all = [...document.body.querySelectorAll(isSelector ? words.slice(4) : "*:not(script, style)")];
  const isField = (element) => /^(input|textarea|select)$/.test(element.localName);
  const textOf = (element) => (isField(element) ? element.value : element.textContent);
  const says = (element) => textOf(element).replace(/\s+/g, " ").trim().includes(words);
  const places = all
    .filter((element) => isSelector || says(element))
    .map((element) => element.getBoundingClientRect())
    .filter(({ width, height }) => width > 0 && height > 0)
    .sort((a, b) => a.width * a.height - b.width * b.height);
  const [place] = places;
  return place ? [place.left + place.width / 2, place.top + place.height / 2] : null;
}
