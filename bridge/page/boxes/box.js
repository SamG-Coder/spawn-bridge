// One of Spawn's boxes. It is only told what is new to it: every word costs time.

/** Marks a box as this device's own: nobody else in the room gets to hear of it. */
export const schema = "bool";
export const local = true;

const BOX = "bridge/page/boxes/box";

export class Box {
  /** The thing in Spawn's world. */
  thing;
  #style;
  #text;
  #children = [];

  /** `abilities` are what Spawn's boxes can do besides showing something: `scroll` and `textInput`. */
  constructor(style, text = undefined, abilities = {}) {
    this.#style = style;
    this.#text = text;
    const words = text === undefined ? {} : { text };
    this.thing = spawn({ [BOX]: true, at: [0, 0, 0, 0], size: [0, 0, 0], style, ...words, ...abilities });
  }

  set style(style) {
    if (style !== this.#style) this.thing.style = this.#style = style;
  }

  set text(text) {
    if (text !== this.#text) this.thing.text = this.#text = text;
  }

  /** Takes over words that somebody has typed into the box, so that they are not sent back to it. */
  heard(text) {
    this.#text = text;
  }

  /** Other boxes, in the order in which they are laid out. */
  set children(boxes) {
    const isSame = boxes.length === this.#children.length && boxes.every((box, at) => box === this.#children[at]);
    if (isSame) return;
    this.#children = boxes;
    this.thing.children = boxes.map((box) => box.thing);
  }

  holds(box) {
    return this.#children.includes(box);
  }

  destroy() {
    destroy(this.thing);
  }
}
