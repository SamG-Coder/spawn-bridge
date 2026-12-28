// Measures the press on models that are made by reckoning, for the tables in docs/press.md: node test/press-figures.js

import { gzipSync } from "node:zlib";
import { opened } from "../bridge/files/press/file.js";
import { worksWith } from "../bridge/files/press/works.js";
import { pressModel } from "../packer/press/press.js";
import { ball, knot, land, pictures } from "./shapes.js";

/** Rounds of each, of which the quickest counts: other programs only ever make it slower. */
const ROUNDS = 5;
const works = worksWith();
const kib = (bytes) => `${Math.round(bytes / 1024)} KiB`.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const bytesOf = (list) => Buffer.from(list.buffer, list.byteOffset, list.byteLength);
const gzipped = (...lists) => gzipSync(Buffer.concat(lists.map(bytesOf)), { level: 9 }).length;

async function timed(work) {
  let [best, result] = [Infinity, null];
  for (let round = 0; round < ROUNDS; round += 1) {
    const begin = performance.now();
    result = await work();
    best = Math.min(best, performance.now() - begin);
  }
  return [`${Math.round(best)} ms`, result];
}

console.log("| Mesh | Triangles | Raw | gzip | Pressed | Bytes for a triangle | Pressing | Reading |");
for (const [name, mesh] of Object.entries({ Ball: ball(64), Land: land(256), Knot: knot(512) })) {
  const lists = Object.values(mesh).filter(Boolean);
  const [pressing, file] = await timed(() => pressModel({ meshes: [mesh] }));
  const [{ part }] = opened(file).meshes;
  const [reading] = await timed(() => works.mesh(part));
  const raw = lists.reduce((sum, { byteLength }) => sum + byteLength, 0);
  const triangles = mesh.indices.length / 3;
  const sizes = [raw, gzipped(...lists), file.length].map(kib);
  const facts = [...sizes, (file.length / triangles).toFixed(1), pressing, reading];
  console.log(`| ${[name, triangles.toLocaleString("en"), ...facts].join(" | ")} |`);
}

console.log("| Picture | Raw, all levels | gzip | Pressed | gzip of it | Off by | Pressing | As texels again |");
const SIDE = 1024;
for (const picture of pictures(SIDE)) {
  const { name, use, texels } = picture;
  const [pressing, file] = await timed(() => pressModel({ pictures: [picture] }));
  const blocks = opened(file).pictures[0].part.subarray(0, SIDE * SIDE);
  const [reading, [back]] = await timed(() => works.texels({ blocks, use, width: SIDE, height: SIDE }));
  const channels = use === "normal" ? 2 : 3;
  const sum = texels.reduce((all, value, at) => all + (at % 4 < channels ? (value - back[at]) ** 2 : 0), 0);
  const off = Math.sqrt(sum / SIDE / SIDE / channels).toFixed(1);
  const sizes = [(texels.length * 4) / 3, gzipped(texels), file.length, gzipped(file)].map(kib);
  console.log(`| ${[name, ...sizes, off, pressing, reading].join(" | ")} |`);
}
