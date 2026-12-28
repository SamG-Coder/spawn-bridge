// Serves a folder together with this project's own scripts, so that an ordinary page can draw passes and shaders.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listen, sendFile } from "../stand/server.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
/** Where pages find the scripts of this project, and which of its folders they can reach. */
const OURS = "/spawn-bridge/";
const SHARED = /^\/spawn-bridge\/(bridge|testing)\//;

/**
 * Serves `folder`. With `files`, the name of a module in there that exports `files`, the first page draws them. Without
 * it the folder's own page comes. The folders `bridge` and `testing` of this project lie below `/spawn-bridge/`.
 */
export async function serveCard(folder, { files = null, port = 0 } = {}) {
  return listen((request, response) => {
    const address = new URL(request.url, "http://localhost");
    if (address.pathname === "/" && files) {
      const page = fs.readFileSync(path.join(HERE, "page.html"), "utf8");
      const name = `/${files.split(path.sep).join("/")}`.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
      response.writeHead(200, { "content-type": "text/html" }).end(page.replace("{{files}}", () => name));
    } else if (SHARED.test(address.pathname)) {
      sendFile(response, ROOT, { pathname: address.pathname.slice(OURS.length - 1) });
    } else {
      sendFile(response, folder, address);
    }
  }, port);
}
