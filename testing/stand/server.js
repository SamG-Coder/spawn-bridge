// Serves a packed game together with the stand-in for Spawn.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { filesIn } from "../../packer/folder.js";
import { Results } from "./results.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const CONFIG = "world.config.yaml";

const TYPES = {
  ...{ ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".html": "text/html" },
  ...{ ".json": "application/json", ".txt": "text/plain", ".png": "image/png", ".wasm": "application/wasm" },
  ...{ ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" },
};

/** The lines of a game's own files are read, not guessed: this knows as much YAML as the packer writes. */
function readTools(folder) {
  const [, names = ""] = /^tools:\s*\[([^\]]*)\]/m.exec(fs.readFileSync(path.join(folder, "world.yml"), "utf8")) ?? [];
  return names.split(",").map((name) => name.trim()).filter((name) => name && name !== "boot");
}

/** The things that every player has: their properties by name, and whether they are for their player alone. */
function readPlayer(folder) {
  const blocks = fs.readFileSync(path.join(folder, "you.yml"), "utf8").split(/^(?=\w+:)/m);
  return blocks.filter((block) => /^ {2}per: player$/m.test(block)).map((block) => ({
    isPrivate: /^ {2}private: true$/m.test(block),
    properties: Object.fromEntries(
      [...block.matchAll(/^ {2}(\S+\/\S+):\s*\{(.*)\}/gm)].map(([, name, fields]) => [name, readFields(fields)]),
    ),
  }));
}

const FIELD = /(\w+):\s*("(?:[^"\\]|\\.)*"|[^,]+)/g;
const readFields = (text) =>
  Object.fromEntries([...text.matchAll(FIELD)].map(([, name, value]) => [name, JSON.parse(value)]));

/** What is for sale. Spawn finds it in the same file, whatever the game believes. */
function readGoods(folder) {
  const [, lines = ""] = /^sell:\n((?: .*\n?)*)/m.exec(fs.readFileSync(path.join(folder, CONFIG), "utf8")) ?? [];
  const things = [...lines.matchAll(/^ {2}([\w-]+):\s*\{(.*)\}/gm)];
  return Object.fromEntries(things.map(([, id, fields]) => [id, readFields(fields)]));
}

function pageFor(folder, address) {
  const properties = filesIn(path.join(folder, "bridge", "things")).map((name) => `bridge/things/${name.slice(0, -3)}`);
  const facts = {
    room: address.searchParams.get("room") ?? "main",
    player: address.searchParams.get("player") ?? "Ada",
    invited: address.searchParams.get("invited"),
    properties: [...properties, "bridge/page/boxes/box", "bridge/page/boxes/veil", "bridge/page/picture"],
    tools: readTools(folder),
    you: readPlayer(folder),
    sells: readGoods(folder),
  };
  const page = fs.readFileSync(path.join(HERE, "stand.html"), "utf8");
  return page.replace("{{facts}}", () => JSON.stringify(facts).replaceAll("<", "\\u003c"));
}

/** Finds a file in a folder. Addresses that lead out of it find nothing. */
function fileIn(folder, name) {
  const file = path.resolve(folder, name);
  const isInside = file.startsWith(path.resolve(folder) + path.sep);
  return isInside && fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
}

async function readAll(request) {
  const parts = [];
  for await (const part of request) parts.push(part);
  return Buffer.concat(parts).toString("utf8");
}

/** Serves the files of a folder. The original page of a game is served like that, to compare it with the packed one. */
export async function serveFolder(folder, port = 0) {
  return listen((request, response) => sendFile(response, folder, new URL(request.url, "http://localhost")), port);
}

/** Answers with a file of a folder. */
export function sendFile(response, folder, { pathname }) {
  const name = decodeURIComponent(pathname.slice(1)) || "index.html";
  const file = fileIn(folder, name.endsWith("/") ? `${name}index.html` : name);
  if (!file && name === "favicon.ico") {
    // Browsers ask for it by themselves, and nobody misses it.
    response.writeHead(204).end();
    return;
  }
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  const type = TYPES[path.extname(file)] ?? "application/octet-stream";
  response.writeHead(200, { "content-type": type, "cache-control": "no-store" });
  fs.createReadStream(file).pipe(response);
}

/**
 * Serves the packed game in `folder`. `?player=Name` and `?room=name` say who plays, and where. Returns the `address`
 * and a way to `close()` it.
 */
export async function serveStand(folder, port = 0) {
  const results = new Results(folder);
  return listen(async (request, response) => {
    const address = new URL(request.url, "http://localhost");
    if (address.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html" }).end(pageFor(folder, address));
    } else if (address.pathname === "/stand/job" && request.method === "POST") {
      const answer = await results.run(JSON.parse(await readAll(request)));
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer));
    } else if (address.pathname.startsWith("/stand/")) {
      sendFile(response, HERE, { pathname: address.pathname.slice("/stand".length) });
    } else {
      sendFile(response, folder, address);
    }
  }, port);
}

/** Only this computer can reach the server. */
export async function listen(answer, port) {
  const server = http.createServer((request, response) => {
    Promise.resolve(answer(request, response)).catch((error) => {
      console.error(error);
      response.writeHead(500).end();
    });
  });
  await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
  return {
    address: `http://127.0.0.1:${server.address().port}/`,
    close() {
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    },
  };
}
