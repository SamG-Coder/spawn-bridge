// The graphics card that only listens.

import assert from "node:assert/strict";
import { test } from "node:test";
import { happen } from "./engine.js";

const { Card } = await import("../../bridge/gpu/card.js");
const { Copy, Pool } = await import("../../bridge/gpu/memory.js");

/** A card, and everything its ear has heard. */
async function cardWithEar() {
  const heard = [];
  const ear = {
    wrote: (buffer, offset, bytes) => heard.push(["wrote", buffer.label, offset, [...bytes]]),
    submitted: (steps) => heard.push(["submitted", steps]),
  };
  const card = new Card(ear, { features: ["timestamp-query"], limits: { maxBufferSize: 1000 } });
  const promise = card.gpu.requestAdapter();
  happen("gpu");
  const adapter = await promise;
  return { heard, card, adapter, device: await adapter.requestDevice() };
}

test("a card says what it can do", async () => {
  const { adapter, device, card } = await cardWithEar();
  assert.deepEqual([...adapter.features].sort(), ["texture-compression-bc", "timestamp-query"]);
  assert.equal(device.limits.maxBufferSize, 1000);
  assert.equal(device.limits.maxBindGroups, 4);
  assert.equal(card.gpu.getPreferredCanvasFormat(), "bgra8unorm");
});

test("what is written reaches the ear", async () => {
  const { heard, device } = await cardWithEar();
  const buffer = device.createBuffer({ label: "a", size: 8, usage: 0 });
  device.queue.writeBuffer(buffer, 4, new Uint16Array([1, 2, 3]), 1, 2);
  const filled = device.createBuffer({ label: "b", size: 4, usage: 0, mappedAtCreation: true });
  new Uint8Array(filled.getMappedRange()).set([9, 8]);
  filled.unmap();
  assert.deepEqual(heard, [
    ["wrote", "a", 4, [2, 0, 3, 0]],
    ["wrote", "b", 0, [9, 8, 0, 0]],
  ]);
});

test("a pass is written down draw by draw", async () => {
  const { heard, device } = await cardWithEar();
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({ label: "world", colorAttachments: [] });
  const pipeline = device.createRenderPipeline({ label: "p", vertex: { module: {} } });
  const buffer = device.createBuffer({ label: "a", size: 8, usage: 0 });
  pass.setPipeline(pipeline);
  pass.setIndexBuffer(buffer, "uint16", 2);
  pass.drawIndexed(6, 3, 0, 1, 5);
  pass.end();
  device.queue.submit([encoder.finish()]);
  const [[, [step]]] = heard;
  assert.deepEqual([step.kind, step.label], ["render", "world"]);
  const [draw] = step.draws;
  assert.equal(draw.pipeline, pipeline);
  assert.deepEqual([draw.kind, draw.count, draw.copies, draw.base, draw.firstCopy], ["indexed", 6, 3, 1, 5]);
  assert.deepEqual(draw.indices, { buffer, format: "uint16", offset: 2 });
});

test("a pool gives every buffer a place of its own", () => {
  const pool = new Pool(null);
  const [a, b, c] = [8, 4, 6].map((size) => ({ size }));
  assert.deepEqual([pool.start(a), pool.start(b), pool.start(a)], [0, 8, 0]);
  pool.free(a);
  assert.equal(pool.start(c), 0);
});

test("a copy knows what is new", () => {
  const copy = new Copy(8);
  assert.equal(copy.news(), null);
  copy.write(2, new Uint8Array([1]));
  copy.write(4, new Uint8Array([2]));
  assert.deepEqual(copy.news(), [2, new Uint8Array([1, 0, 2])]);
  assert.equal(copy.news(), null);
});
