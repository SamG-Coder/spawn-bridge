// `<input>` and `<textarea>`: sliders, boxes to tick, and fields to write in.

import { changes } from "./changes.js";
import { HTMLElement } from "./html_element.js";

/** Kinds of input that hold something else than text. */
const OTHERS = new Set(["range", "checkbox"]);

export class HTMLInputElement extends HTMLElement {
  #value = null;
  #isChecked = null;

  get type() {
    if (this.localName === "textarea") return "textarea";
    return this.getAttribute("type") ?? "text";
  }

  set type(type) {
    this.setAttribute("type", type);
  }

  /** Whether somebody can write in it. */
  get isField() {
    return !OTHERS.has(this.type);
  }

  get value() {
    return this.#value ?? this.getAttribute("value") ?? this.#unsaid;
  }

  set value(value) {
    const before = this.value;
    this.#value = String(this.type === "range" ? this.nearest(Number(value)) : (value ?? ""));
    if (this.#value !== before) changes.value(this);
  }

  /** What it holds as long as nobody has said anything. */
  get #unsaid() {
    if (this.type === "range") return String(this.nearest((this.min + this.max) / 2));
    if (this.type === "checkbox") return "on";
    return this.localName === "textarea" ? this.textContent : "";
  }

  get checked() {
    return this.#isChecked ?? this.hasAttribute("checked");
  }

  set checked(checked) {
    this.#isChecked = Boolean(checked);
    changes.value(this);
    changes.state(this, "checked");
  }

  get valueAsNumber() {
    return Number(this.value);
  }

  get min() {
    return Number(this.getAttribute("min") ?? 0);
  }

  set min(min) {
    this.setAttribute("min", min);
  }

  get max() {
    return Number(this.getAttribute("max") ?? 100);
  }

  set max(max) {
    this.setAttribute("max", max);
  }

  get step() {
    return Number(this.getAttribute("step") ?? 1);
  }

  set step(step) {
    this.setAttribute("step", step);
  }

  get placeholder() {
    return this.getAttribute("placeholder") ?? "";
  }

  set placeholder(words) {
    this.setAttribute("placeholder", words);
  }

  get maxLength() {
    return Number(this.getAttribute("maxlength") ?? Infinity);
  }

  set maxLength(length) {
    this.setAttribute("maxlength", length);
  }

  /** Marks everything in a field. Spawn's fields keep that to themselves, so nothing happens. */
  select() {}

  /** The value a slider would settle on: on one of its steps and within its ends. */
  nearest(value) {
    const { min, max } = this;
    const step = this.step || 1;
    const steps = Math.round((Math.min(Math.max(value, min), max) - min) / step);
    const decimals = (String(step).split(".")[1] ?? "").length;
    return Number(Math.min(min + steps * step, max).toFixed(Math.max(decimals, 6)));
  }
}
