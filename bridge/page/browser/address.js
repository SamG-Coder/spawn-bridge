// What the address of the page says.

/** The part of an address after the question mark. */
export class URLSearchParams {
  #values = new Map();

  constructor(text = "") {
    for (const pair of text.replace(/^\?/, "").split("&").filter(Boolean)) {
      const [name, value = ""] = pair.split("=").map((part) => decodeURIComponent(part.replace(/\+/g, " ")));
      if (!this.#values.has(name)) this.#values.set(name, value);
    }
  }

  get(name) {
    return this.#values.get(name) ?? null;
  }

  has(name) {
    return this.#values.has(name);
  }

  *[Symbol.iterator]() {
    yield* this.#values;
  }
}
