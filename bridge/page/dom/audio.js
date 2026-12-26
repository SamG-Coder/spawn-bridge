// `<audio>` and `new Audio()`: a sound that is played from its beginning, over and over if it is told to.

import { attempt } from "../browser/tasks.js";
import { HTMLElement } from "./html_element.js";

/** One context for all of them, made for the first sound: browsers only start one while a press is being handled. */
let context = null;

const shared = () => (context ??= new AudioContext());

export class HTMLAudioElement extends HTMLElement {
  loop = false;
  paused = true;
  #volume = 1;
  #recording = null;
  #source = null;
  #loudness = null;

  get src() {
    return this.getAttribute("src") ?? "";
  }

  set src(address) {
    this.setAttribute("src", address);
    this.#recording = null;
  }

  get volume() {
    return this.#volume;
  }

  set volume(volume) {
    this.#volume = Math.min(Math.max(Number(volume), 0), 1);
    if (this.#loudness) this.#loudness.gain.value = this.#volume;
  }

  get currentTime() {
    return 0;
  }

  /** Only back to the beginning, which is where `play()` starts anyway. */
  set currentTime(_seconds) {
    if (!this.paused) this.play();
  }

  load() {
    this.#recording ??= this.#fetch();
  }

  async play() {
    const audio = shared();
    audio.resume();
    this.paused = false;
    this.load();
    const recording = await this.#recording;
    if (this.paused) return;
    this.#silence();
    this.#loudness = audio.createGain();
    this.#loudness.gain.value = this.#volume;
    this.#loudness.connect(audio.destination);
    this.#source = Object.assign(audio.createBufferSource(), { buffer: recording, loop: this.loop });
    this.#source.connect(this.#loudness);
    this.#source.onended = () => this.#end();
    this.#source.start();
  }

  pause() {
    this.paused = true;
    this.#silence();
  }

  #silence() {
    if (!this.#source) return;
    this.#source.onended = null;
    this.#source.stop();
    this.#source = null;
  }

  #end() {
    this.paused = true;
    this.#source = null;
    attempt(() => this.announce("ended"));
  }

  async #fetch() {
    const answer = await this.ownerDocument.window.fetch(this.src);
    if (!answer.ok) throw new Error(`the sound ${this.src} is not there`);
    return shared().decodeAudioData(await answer.arrayBuffer());
  }
}
