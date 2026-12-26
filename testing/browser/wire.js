// Talks to a browser in the DevTools protocol.

/** One connection to a browser, which all of its pages share. */
export class Wire {
  #socket;
  #latest = 0;
  /** Questions without an answer, by number. */
  #open = new Map();
  /** Who wants to hear of the events of a page, by its session. */
  #listeners = new Map();

  static async open(address) {
    const socket = new WebSocket(address);
    await new Promise((done, fail) => {
      socket.onopen = done;
      socket.onerror = () => fail(new Error("the browser does not answer"));
    });
    return new Wire(socket);
  }

  constructor(socket) {
    this.#socket = socket;
    socket.onmessage = ({ data }) => this.#hear(JSON.parse(data));
    socket.onclose = () => {
      for (const { fail } of this.#open.values()) fail(new Error("the browser is gone"));
      this.#open.clear();
    };
  }

  /** Asks the browser, or one of its pages if there is a `session`, to do something. Promises its answer. */
  send(method, params = {}, session = undefined) {
    this.#latest += 1;
    const id = this.#latest;
    return new Promise((done, fail) => {
      this.#open.set(id, { done, fail, method });
      this.#socket.send(JSON.stringify({ id, method, params, sessionId: session }));
    });
  }

  /** Calls `react(method, params)` for every event of a session. */
  listen(session, react) {
    this.#listeners.set(session, react);
  }

  #hear({ id, result, error, method, params, sessionId }) {
    if (id === undefined) {
      this.#listeners.get(sessionId)?.(method, params);
      return;
    }
    const question = this.#open.get(id);
    this.#open.delete(id);
    if (error) question?.fail(new Error(`${question.method}: ${error.message}`));
    else question?.done(result);
  }

  close() {
    this.#socket.close();
  }
}
