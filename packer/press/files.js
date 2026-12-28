// Presses files for a game: `spawn-bridge press`.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pngOf } from "../../testing/images.js";
import { Browser } from "../../testing/index.js";
import { modelFrom, pictureFrom, pressModel } from "./press.js";
import { readPng } from "./png.js";

const READER = fileURLToPath(new URL("../../bridge/files/press", import.meta.url));

/** Presses a model or a picture, and writes the result to `out`, or beside it. */
export async function pressFile(file, { out, step, use = "color" }, say) {
  const bytes = fs.readFileSync(file);
  const { decode, close } = decoder();
  const { dir, name } = path.parse(file);
  const alone = async () => ({ pictures: [{ name, use, ...(await pictureFrom(bytes, decode)) }] });
  try {
    const isModel = /\.glb$/i.test(file);
    const { model, missing } = isModel ? await modelFrom(bytes, decode) : { model: await alone(), missing: [] };
    const pressed = await pressModel(model, { step });
    const target = out ?? path.join(dir, `${name}.press`);
    fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
    fs.writeFileSync(target, pressed);
    say(`wrote ${target}: ${inWords(model)}`);
    const kib = ({ length }) => `${Math.ceil(length / 1024)} KiB`;
    const [before, now, sent] = [bytes, pressed, gzipSync(pressed)].map(kib);
    say(`${before} before, ${now} now, ${sent} on its way to players`);
    if (missing.length > 0) say(`not taken over: ${missing.join(", ")}`);
  } finally {
    await close();
  }
}

/** The browser on this computer reads JPEG and all else that is no PNG. It is only begun if there is such a picture. */
function decoder() {
  let opening = null;
  return {
    async decode(bytes) {
      opening ??= Browser.open();
      const page = await (await opening).page();
      return readPng(await pngOf(page, bytes));
    },
    close: async () => (await opening)?.close(),
  };
}

function inWords({ meshes = [], pictures = [] }) {
  const triangles = meshes.reduce((sum, { indices }) => sum + indices.length / 3, 0);
  const counts = { meshes: meshes.length, triangles, pictures: pictures.length };
  return Object.entries(counts).map(([what, count]) => `${what}: ${count}`).join(", ");
}

/** Copies the scripts that read pressed files into a folder of a game. Returns how many there are. */
export function copyReader(folder) {
  const names = fs.readdirSync(READER);
  fs.mkdirSync(folder, { recursive: true });
  for (const name of names) fs.copyFileSync(path.join(READER, name), path.join(folder, name));
  return names.length;
}
