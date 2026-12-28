// The game's own files, and the `fetch` that hands them out.
//
// They lie in Spawn's store, or for small games in the game's own folder, as scripts that hold nothing but letters.
// Either way each is cut into pieces that are zip archives: the store changes pictures and sounds to formats of its own
// choice, but an archive it hands back exactly as it was. The packer makes the pieces and writes down in `listing.js`
// where they are.

import { folder, listing } from "./listing.js";

/** Pieces of one file that are loaded at the same time. */
const AHEAD = 4;
/** Seconds before asking again for a piece that did not arrive. Phones are without a connection now and then. */
const PAUSES = [0.4, 1.5, 4, 8, 15];
/**
 * Seconds without any news after which a second try for a script is given up. On Spawn such a try may never end (see
 * `late.js`), and the game has to hear of it at some time. What takes long because the line is slow does bring news.
 */
const SILENCE = 20;

/** What a zip archive says about the only file in it, right at its beginning. */
const HEADER = { packed: 18, name: 26, extra: 28, size: 30 };

/** Unpacks the only file in a zip archive. */
export async function unpack(archive) {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const start = HEADER.size + view.getUint16(HEADER.name, true) + view.getUint16(HEADER.extra, true);
  const { writable, readable } = new DecompressionStream("deflate-raw");
  const writer = writable.getWriter();
  // Whoever reads hears of an archive that is damaged. Here nobody waits.
  writer.write(archive.subarray(start, start + view.getUint32(HEADER.packed, true))).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(readable).arrayBuffer());
}

/** The bytes that a text in base64 stands for. */
export const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** Loads a piece as it is stored: from the folder of the game, or from Spawn's store. */
async function loadArchive(address) {
  if (address in folder) return fromBase64((await folder[address]()).packed);
  return new Uint8Array(await files.bytes(address));
}

const seconds = (count) => new Promise((done) => setTimeout(done, count * 1000));

/** A piece, or null if nothing has arrived, or something that was damaged on its way. */
const tryOnce = async (address) => {
  try {
    const archive = await loadArchive(address);
    return archive.length > 0 ? await unpack(archive) : null;
  } catch {
    return null;
  }
};

/** When a piece has arrived last, whichever it was. */
let news = 0;

/** Comes back when nothing has arrived for a while. */
async function silence() {
  for (const since = Date.now(); Date.now() - Math.max(since, news) < SILENCE * 1000; ) await seconds(1);
  return "silence";
}

async function load([address]) {
  let isScript = false;
  for (const pause of [...PAUSES, null]) {
    const piece = await (isScript ? Promise.race([tryOnce(address), silence()]) : tryOnce(address));
    if (piece instanceof Uint8Array) {
      news = Date.now();
      return piece;
    }
    if (pause === null || piece === "silence") break;
    await seconds(pause);
    isScript = address in folder;
  }
  throw new Error(`${address} did not arrive`);
}

/** Hands out the pieces of a file in their order, like the reader of a stream. */
class Reader {
  constructor(pieces) {
    this.waiting = [...pieces];
    this.coming = [];
  }

  async read() {
    while (this.waiting.length && this.coming.length < AHEAD) {
      const piece = load(this.waiting.shift());
      // Whoever reads hears of a failure when its turn comes, not before.
      piece.catch(() => {});
      this.coming.push(piece);
    }
    const value = await this.coming.shift();
    return { value, done: value === undefined };
  }
}

/** As much of a `Response` as games look at. */
export class Answer {
  #pieces;

  constructor(pieces, url = "") {
    this.#pieces = pieces ?? [];
    this.url = url;
    this.ok = pieces !== undefined;
    this.status = this.ok ? 200 : 404;
    const length = this.#pieces.reduce((sum, [, , bytes]) => sum + bytes, 0);
    this.headers = { get: (name) => (name.toLowerCase() === "content-length" ? String(length) : null) };
    this.body = { getReader: () => new Reader(this.#pieces) };
  }

  async arrayBuffer() {
    const pieces = await Promise.all(this.#pieces.map(load));
    const whole = new Uint8Array(pieces.reduce((sum, { length }) => sum + length, 0));
    let end = 0;
    for (const piece of pieces) {
      whole.set(piece, end);
      end += piece.length;
    }
    return whole.buffer;
  }

  async text() {
    return new TextDecoder().decode(await this.arrayBuffer());
  }

  async json() {
    return JSON.parse(await this.text());
  }

  async blob() {
    return new Blob([await this.arrayBuffer()]);
  }
}

/** What some games wrap an address in. */
export class Request {
  constructor(url) {
    this.url = String(url);
  }
}

/** A file that is written into its own address. */
class Written extends Answer {
  #bytes;

  constructor(address) {
    super([], address);
    const [head, body] = [address.slice(0, address.indexOf(",")), address.slice(address.indexOf(",") + 1)];
    const text = decodeURIComponent(body);
    this.#bytes = head.endsWith(";base64") ? fromBase64(text) : new TextEncoder().encode(text);
  }

  async arrayBuffer() {
    return this.#bytes.slice().buffer;
  }
}

/** The name of a file in the listing: seen from the folder of the page, without detours. */
export function nameOf(address) {
  const path = [];
  for (const step of address.replace(/^https:\/\/game\.invalid/, "").replace(/[?#].*$/, "").split("/")) {
    if (step === "..") path.pop();
    else if (step && step !== ".") path.push(step);
  }
  return path.join("/");
}

/** The game's `fetch`. It knows only the game's own files, whose addresses are relative to the folder of its page. */
export async function fetch(address) {
  const url = String(address?.url ?? address);
  return url.startsWith("data:") ? new Written(url) : new Answer(listing[nameOf(url)], url);
}
