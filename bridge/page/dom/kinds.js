// The elements that are more than plain ones, by name.

import { queueTask } from "../browser/tasks.js";
import { HTMLAudioElement } from "./audio.js";
import { HTMLCanvasElement } from "./canvas.js";
import { PageEvent, tell } from "./events.js";
import { HTMLElement } from "./html_element.js";
import { HTMLImageElement } from "./image.js";
import { HTMLInputElement } from "./input.js";
import { Fragment } from "./node.js";

/** HTML that is only read, never shown. */
export class HTMLTemplateElement extends HTMLElement {
  content = new Fragment();

  set innerHTML(html) {
    this.content = this.read(html);
  }
}

/** A style sheet that a script adds. The page has all of them from the start, so it arrives at once. */
export class HTMLLinkElement extends HTMLElement {
  set rel(kind) {
    this.setAttribute("rel", kind);
  }

  set href(address) {
    this.setAttribute("href", address);
  }

  arrived() {
    queueTask(() => tell(this, new PageEvent("load", { bubbles: false })));
  }
}

export const KINDS = {
  audio: HTMLAudioElement,
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  input: HTMLInputElement,
  link: HTMLLinkElement,
  template: HTMLTemplateElement,
  textarea: HTMLInputElement,
};
