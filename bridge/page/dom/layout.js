// What the document wants to know about where things lie on the screen.

/** Filled in by `boxes/places.js`: the document itself draws nothing. */
export const layout = {
  /** The rectangle around an element, in CSS pixels. All zero for what is not shown. */
  rect: () => new Rect(0, 0, 0, 0),
  /** Whether an element takes part in the page at all: nothing around it is `display: none`. */
  isShown: () => true,
  /** How far an element is scrolled, and how far it can be, in pixels: `{ y, end }`. */
  scroll: () => ({ y: 0, end: 0 }),
  /** Scrolls what is in an element. */
  scrollTo() {},
  /** Scrolls whatever is around an element until it can be seen. */
  reveal() {},
};

/** A rectangle the way browsers report it. */
export class Rect {
  constructor(left, top, width, height) {
    this.left = left;
    this.top = top;
    this.width = width;
    this.height = height;
    this.right = left + width;
    this.bottom = top + height;
  }

  get x() {
    return this.left;
  }

  get y() {
    return this.top;
  }
}
