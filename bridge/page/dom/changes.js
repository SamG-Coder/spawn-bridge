// What becomes of a change to the page. The document reports, the styles and the boxes listen.

/** Filled in by `style/restyle.js`: the document itself knows nothing about looks. */
export const changes = {
  /** An attribute has another value. `before` and `after` are null where there is none. */
  attribute() {},
  /** A property written into an element's own style has changed. */
  inline() {},
  /** The children of an element are others, or in another order. */
  children() {},
  /** A node has been taken off the page, with everything in it. */
  gone() {},
  /** Words have changed. */
  text() {},
  /** What a control holds has changed, or a picture has arrived. */
  value() {},
  /** The pointer, the focus or a press has come to an element or left it. `name` is the pseudo-class. */
  state() {},
};
