// Sound that a game makes itself, block by block.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { createScriptProcessor, makeSound } = await import("../../bridge/page/browser/processor.js");

const RATE = 48_000;

/** A stand-in for the browser's sound, with a clock that the test moves. `played` has every block that was started. */
function pretended() {
  const played = [];
  const node = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
  return {
    ...{ played, state: "running", currentTime: 0, sampleRate: RATE, destination: {} },
    createGain: node,
    createBuffer(channels, length) {
      const all = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, numberOfChannels: channels, getChannelData: (channel) => all[channel] };
    },
    createBufferSource: () => ({
      connect() {},
      start(at) {
        played.push({ at, buffer: this.buffer });
      },
    }),
  };
}

function pass(context, seconds, frame = 1 / 60) {
  for (let at = 0; at < seconds; at += frame) {
    makeSound();
    context.currentTime += frame;
  }
}

/** Whether every block begins where the one before ends, to a hundredth of a sample. */
const isWhole = ({ played }) =>
  played.every(({ at }, index) => {
    const before = played[index - 1];
    return !before || Math.abs(before.at + before.buffer.length / RATE - at) < 0.01 / RATE;
  });

/** What is heard is counted, so that every sample has to come once and in its order. */
function counting(context, size = 1024) {
  const node = createScriptProcessor(context, size, 0, 1);
  let count = 0;
  node.onaudioprocess = ({ outputBuffer }) => {
    const samples = outputBuffer.getChannelData(0);
    for (let at = 0; at < samples.length; at += 1) samples[at] = count += 1;
  };
  return node;
}

test("blocks follow each other without a gap, and the delay does not grow", () => {
  const context = pretended();
  const node = counting(context);
  pass(context, 0.5);
  assert.equal(context.played.length, 0, "nobody hears it before it is connected");
  assert.equal(node.connect(context.destination), context.destination);
  pass(context, 60);
  assert.ok(isWhole(context));
  assert.ok(context.played.at(-1).at - context.currentTime < 0.1);
  assert.equal(context.played[1].buffer.getChannelData(0)[0], 1025);
  node.disconnect();
  const { length } = context.played;
  pass(context, 1);
  assert.equal(context.played.length, length);
});

test("after a frame that took too long there is more in store, so that the next such one is not heard", () => {
  const context = pretended();
  const node = counting(context, 256);
  node.connect(context.destination);
  const store = () => context.played.at(-1).at - context.currentTime;
  pass(context, 1);
  const before = store();
  for (let count = 0; count < 4; count += 1) {
    context.currentTime += 0.15;
    pass(context, 0.1);
  }
  assert.ok(store() > before + 0.05);
  context.played.length = 0;
  context.currentTime += 0.12;
  pass(context, 0.5);
  assert.ok(isWhole(context));
  pass(context, 60);
  assert.ok(store() < before + 0.02);
  node.disconnect();
});

test("nothing is asked for while the sound rests, and a listener that fails stops nobody", (t) => {
  t.mock.method(console, "error", () => {});
  const context = pretended();
  const node = createScriptProcessor(context, 0, 0, 2);
  assert.equal(node.bufferSize, 1024);
  const heard = [];
  node.addEventListener("audioprocess", ({ playbackTime, inputBuffer, outputBuffer }) => {
    heard.push([playbackTime, inputBuffer.numberOfChannels, outputBuffer.numberOfChannels]);
    throw new Error("no");
  });
  node.connect(context.destination);
  context.state = "suspended";
  pass(context, 0.1);
  assert.deepEqual(heard, []);
  context.state = "running";
  makeSound();
  assert.deepEqual(heard[0].slice(1), [1, 2]);
  assert.equal(heard[0][0], context.played[0].at);
  context.state = "closed";
  makeSound();
  assert.throws(() => createScriptProcessor(context, 1000), { name: "IndexSizeError" });
});
