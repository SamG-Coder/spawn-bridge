// Hands work to workers, so that the page has its hands free: `asks("mesh", bytes)` promises what this work gives.
//
// Now and then Spawn's server answers with the error 400 when it is asked for a script, and a moment later it has it.
// So a worker that never began is begun again. Where a page has no workers at all, or they fall silent, the page does
// the same work itself.

/** So many workers there are at most. Two threads of the computer stay free for the page and the card. */
const MOST = 4;
const FREE = 2;
/** Milliseconds before each time that a worker is begun again. */
const AGAIN = [300, 1500, 5000];
/** Milliseconds without an answer after which nobody waits for a worker any more. */
const SILENCE = 60_000;
/** Milliseconds without work after which they go, for they keep memory. */
const IDLE = 3000;

const after = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));

export class Helpers {
  #works;
  #begin;
  #count;
  #pauses;
  /** Each has a `worker`, the `work` that it does, whether it `answers`, and how often it was begun. */
  #helpers = [];
  /** Work that nobody does yet, in the order in which it was asked for. */
  #waiting = [];
  #isAlone = false;
  #idle = 0;

  /**
   * `works` are what the page can do itself: each promises `[result, memory]`. `begin` gives a new worker that does the
   * same, or fails where there are none. `count` says how many there are at most.
   */
  constructor(works, begin, { count, pauses = AGAIN } = {}) {
    this.#works = works;
    this.#begin = begin;
    const threads = globalThis.navigator?.hardwareConcurrency ?? MOST + FREE;
    this.#count = count ?? Math.min(Math.max(threads - FREE, 1), MOST);
    this.#pauses = pauses;
  }

  /** Whether the page does everything itself, because there are no workers. */
  get isAlone() {
    return this.#isAlone;
  }

  /** Promises the result of a work. */
  asks(what, of) {
    clearTimeout(this.#idle);
    if (this.#isAlone) return this.#does(what, of);
    return new Promise((done, fails) => {
      this.#waiting.push({ what, of, done, fails });
      this.#give();
    });
  }

  /** They go until somebody asks again. */
  leave() {
    clearTimeout(this.#idle);
    for (const { worker, silence } of this.#helpers) {
      clearTimeout(silence);
      worker?.terminate();
    }
    this.#helpers = [];
  }

  /** Everybody who has nothing to do gets what has waited longest. New ones are only begun when there is work. */
  #give() {
    while (this.#waiting.length > 0 && !this.#isAlone) {
      let helper = this.#helpers.find((it) => it.worker && !it.work);
      if (!helper) {
        if (this.#helpers.length >= this.#count) return;
        helper = { worker: null, work: null, answers: false, begun: 0, silence: 0 };
        this.#helpers.push(helper);
        if (!this.#starts(helper)) return;
      }
      helper.work = this.#waiting.shift();
      helper.silence = setTimeout(() => this.#giveUp("a worker is silent"), SILENCE);
      helper.worker.postMessage({ what: helper.work.what, of: helper.work.of });
    }
  }

  #starts(helper) {
    try {
      helper.worker = this.#begin();
    } catch (error) {
      this.#giveUp(error.message);
      return false;
    }
    helper.worker.onmessage = ({ data }) => this.#hear(helper, data);
    helper.worker.onerror = (event) => {
      event.preventDefault?.();
      this.#lose(helper, event.message);
    };
    return true;
  }

  #hear(helper, { result, failed }) {
    const { work } = helper;
    if (!work) return;
    clearTimeout(helper.silence);
    Object.assign(helper, { work: null, answers: true });
    this.#give();
    if (this.#helpers.every((it) => !it.work)) this.#idle = setTimeout(() => this.leave(), IDLE);
    if (failed === undefined) return void work.done(result);
    // Perhaps it only had too little memory. If it is the work itself, the page says why.
    this.#does(work.what, work.of).then(work.done, work.fails);
  }

  /** A worker that never answered may not have arrived. One that did, and then breaks, will break again. */
  async #lose(helper, reason) {
    clearTimeout(helper.silence);
    helper.worker.terminate();
    helper.worker = null;
    if (helper.work) this.#waiting.unshift(helper.work);
    helper.work = null;
    if (helper.answers || helper.begun >= this.#pauses.length) return void this.#giveUp(reason);
    helper.begun += 1;
    await after(this.#pauses[helper.begun - 1]);
    if (this.#helpers.includes(helper) && this.#starts(helper)) this.#give();
  }

  /** The page does everything from now on, beginning with what they still had to do. */
  #giveUp(reason) {
    if (this.#isAlone) return;
    console.log(`the page does the work of its workers: ${reason ?? "they do not begin"}`);
    this.#isAlone = true;
    const left = [...this.#helpers.map(({ work }) => work).filter(Boolean), ...this.#waiting.splice(0)];
    this.leave();
    for (const { what, of, done, fails } of left) this.#does(what, of).then(done, fails);
  }

  async #does(what, of) {
    return (await this.#works[what](of))[0];
  }
}
