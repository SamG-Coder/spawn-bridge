// A browser of its own for a test: with an empty profile, and gone without a trace when the test is over.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findBrowser } from "./find.js";
import { Page } from "./page.js";
import { Wire } from "./wire.js";

/** How long a browser may take to start, in milliseconds. */
const PATIENCE = 30_000;

const ALWAYS = [
  ...["--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-extensions"],
  ...["--disable-background-networking", "--disable-sync", "--disable-component-update", "--mute-audio"],
  // Several pages play at the same time, and only one of them can be in front.
  ...["--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
  ...["--disable-backgrounding-occluded-windows", "--autoplay-policy=no-user-gesture-required"],
  // So that pictures have the same colours and the same size on every computer.
  ...["--force-color-profile=srgb", "--hide-scrollbars", "--force-device-scale-factor=1"],
  // Computers without a graphics card, such as those of GitHub, then draw WebGL with the processor.
  "--enable-unsafe-swiftshader",
];

export class Browser {
  #process;
  #profile;
  #wire;

  /**
   * Starts a browser.
   *
   * - `isShown` opens a window that one can watch. Otherwise nothing is to be seen.
   * - `language` is what the browser asks for, such as "de" or "zh-CN".
   * - `flags` are further words on its command line.
   */
  static async open({ isShown = false, language = "en-US", flags = [] } = {}) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-"));
    const words = [...ALWAYS, `--user-data-dir=${profile}`, `--lang=${language}`, ...flags];
    if (!isShown) words.push("--headless=new");
    // The sandbox of the browser does not work inside the containers that tests often run in.
    if (process.env.CI && process.platform === "linux") words.push("--no-sandbox");
    const child = spawn(findBrowser(), [...words, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    try {
      return new Browser(child, profile, await Wire.open(await addressOf(child)), language);
    } catch (error) {
      child.kill();
      throw error;
    }
  }

  constructor(child, profile, wire, language) {
    this.#process = child;
    this.#profile = profile;
    this.#wire = wire;
    this.language = language;
  }

  /**
   * Opens a page. `width` and `height` are in CSS pixels, `scale` is how many real ones there are for each, and with
   * `touch` the page is on a phone.
   */
  async page({ width = 1280, height = 720, scale = 1, touch = false } = {}) {
    const { targetId } = await this.#wire.send("Target.createTarget", { url: "about:blank", newWindow: true });
    const { sessionId } = await this.#wire.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this.#wire, sessionId, targetId);
    await page.prepare({ width, height, scale, touch, language: this.language });
    return page;
  }

  /** Ends the browser, and removes everything it has written. */
  async close() {
    const isGone = new Promise((done) => this.#process.once("exit", done));
    await this.#wire.send("Browser.close").catch(() => this.#process.kill());
    await isGone;
    this.#wire.close();
    // Its helpers let go of their files a moment later.
    fs.rmSync(this.#profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

/** The browser says on its error output where it can be talked to. */
function addressOf(child) {
  return new Promise((done, fail) => {
    let words = "";
    const timer = setTimeout(() => fail(new Error(`the browser did not start:\n${words}`)), PATIENCE);
    child.once("error", fail);
    child.once("exit", (code) => fail(new Error(`the browser ended with ${code}:\n${words}`)));
    child.stderr.on("data", (part) => {
      words += part;
      const [, address] = /DevTools listening on (ws:\S+)/.exec(words) ?? [];
      if (!address) return;
      clearTimeout(timer);
      done(address);
    });
  });
}
