# WebGPU

If your game uses Three.js, read [Three.js](three.md) instead: that renderer is finished. If you have no renderer yet and
want lamplight, shadows and mirrors, there is [one that follows rays](traced.md).

Spawn's engine owns the graphics card. Games cannot ask for a device of their own. So a game with a WebGPU renderer
cannot simply run, and no bridge can change that by itself.

What this project has is the first half: a **card that listens**. Your game gets a `navigator.gpu` that looks complete,
makes its buffers, textures and pipelines, and submits its frames. Nothing is drawn. Everything the game says is written
down and handed to an **ear**, which you write. The ear says it again in the words of Spawn's engine.

This is work, from days to weeks depending on your renderer. If yours is small, writing its shaders for Spawn directly
may be quicker.

## Overview

```text
your game ──► Card (bridge/gpu/card.js) ──► your ear ──► Spawn's buffers, textures, passes and shaders
                                              ▲
                                              └── bridge/gpu/memory.js and ready.js help with it
```

You bring, in the folder of your [overrides](configuration.md#overrides):

1. `options.js`, with the card and its ear
2. `bridge/page/picture.js`, which shows the finished picture behind the page
3. Files with your passes and shaders, as Spawn's reference describes them

## The card

```js
// spawn/options.js
import { Card } from "./bridge/gpu/card.js";
import { ready } from "./bridge/gpu/ready.js";
import { ear } from "./gpu/ear.js";

export default {
  card: new Card(ear, { features: ["timestamp-query"], limits: { maxTextureDimension2D: 4096 } }),
  isBusy: () => !ready.shaders,
};
```

Set `overrides: "spawn"` and `options: "options.js"` in the settings.

- `features` are what the game is told the card can do, because your ear stands in for it. Compression of textures is
  added by itself, depending on the real card.
- `limits` replace those that every card has.

## The ear

Methods that you leave out do nothing, so you can begin with one of them.

| Method | When |
| --- | --- |
| `wrote(buffer, offset, bytes)` | The game has written to a buffer, or filled a new one |
| `painted(texture, level, layer, bytes, bytesPerRow)` | It has written to a texture |
| `pasted(texture, picture)` | It has copied a decoded picture into a texture |
| `submitted(steps)` | It has submitted a list of commands |
| `gone(resource)` | It has destroyed a buffer or a texture |
| `finished()` | It waits for `queue.onSubmittedWorkDone()`. Return a promise |
| `times(size)` | It reads a buffer. Return an `ArrayBuffer` of this size |

`bytes` are always a copy: the memory of WebAssembly can move at any time.

Buffers, textures, pipelines and bind groups are plain objects that remember their description, with the names of the
WebGPU specification: `buffer.label`, `texture.format`, `pipeline.desc` and so on. **Give everything a `label`** in your
game. It is how your ear tells them apart.

Begin like this, and read what your game says in one frame:

```js
export const ear = {
  submitted(steps) {
    for (const { kind, label, draws, dispatches } of steps) {
      console.log(kind, label, draws?.length ?? dispatches?.length ?? "");
    }
  },
};
```

## The steps

`submitted` gets a list. Each step has a `kind`:

| `kind` | Fields |
| --- | --- |
| `"render"` | `label`, `desc` (what the game passed to `beginRenderPass`), `draws`, and `place`, `size`, `scissor` if they were set |
| `"compute"` | `label`, `dispatches` |
| `"clear buffer"` | `buffer`, `offset`, `size` |
| `"copy buffer"` | `from`, `start`, `to`, `offset`, `size` |
| `"fill texture"` | `from`, `to`, `size`, as in `copyBufferToTexture` |
| `"copy texture"` | `from`, `to`, `size`, as in `copyTextureToTexture` |

Each entry of `draws` has what was bound at that moment:

| Field | |
| --- | --- |
| `kind` | `"draw"`, `"indexed"`, `"draw indirect"`, `"indirect"` (indexed) or `"bundle"` |
| `pipeline`, `groups`, `immediates` | The pipeline, the bind groups by their index, and immediate data |
| `vertices` | `{ buffer, offset }` by slot |
| `indices` | `{ buffer, format, offset }` or `null` |
| `count`, `copies`, `first`, `firstCopy` | The numbers of `draw` |
| `count`, `copies`, `first`, `base`, `firstCopy` | The numbers of `drawIndexed` |
| `arguments`, `offset` | Where indirect numbers lie |
| `bundle` | `{ label, draws }`, for a bundle |

An entry of `dispatches` has `pipeline`, `groups`, `immediates` and `groups3`, the three numbers of
`dispatchWorkgroups`.

## Saying it to Spawn

Spawn has no command buffers. Every pass is declared in a file of its own, and the engine runs them in an order that it
works out from what they read and write. So the usual way is:

1. For each pass of your renderer, write a twin: a file with the pass and its shader.
2. In `wrote`, send the bytes to a buffer that the twin declares. `bridge/gpu/memory.js` has `send()`, `Copy` (which
   remembers what is new) and `Pool` (which puts many small buffers into a large one).
3. In `submitted`, find out which twins have to run, and give them their numbers.

[Notes on Spawn's engine](spawn-notes.md#passes-and-shaders) lists what is different from WebGPU. Read them before you
begin: they are what cost us the most time.

`bridge/gpu/ready.js` has `ready.shaders`, which becomes true when nothing is being compiled any more. Call its
`begin()` when your ear first draws something. As long as `isBusy()` returns true the page stands still, so show
something that says so.

## Which shaders first

Whoever comes for the first time has no shader yet, and the engine makes only some at a time, in the order in which
passes first ask. `bridge/gpu/order.js` lets the longest go first, and asks for those that can wait when there is a
picture:

```js
import { Order } from "../bridge/gpu/order.js";

export const order = new Order(["mirrors", "soft mirrors"]); // the longest that can wait, by the labels of their passes

export const passes = [
  { label: "light", shader: "myLight", target: "myLit" }, // long, but without it there is no picture
  { label: "sky", shader: "mySky", target: "mySky", times: order.late() }, // short: a moment later
  { label: "mirrors", shader: "myMirrors", target: "myMirror", times: order.last("mirrors") },
  { label: "plain mirrors", shader: "myPlain", target: "myOther", times: order.until("mirrors") }, // stands in for it
];
```

In each picture that can be seen, call `order.asks(areMade)`, where `areMade` says that nothing is being compiled. A pass
that has to run only once must not be late.

## Slower cards

`bridge/gpu/pace.js` gives a slower card fewer pixels, and gives them back when it can. It goes by the time from picture
to picture, and knows a slow card from a page that has much to do:

```js
import { Pace } from "../bridge/gpu/pace.js";

const pace = new Pace();
on("frame", () => {
  const size = pace.size([canvas.width, canvas.height]); // the size of your inner picture
  // … draw, and enlarge it to the display in your last pass
  pace.ticks(performance.now(), { hides: cameraMoves, loads: filesStillCome, own: millisecondsOfTheGame });
});
```

A second of slow pictures is enough to go down, at once as far as needed. It goes up by a try, only while the view moves,
and later each time the try fails. If your renderer can also do with less work for each pixel, say so with `lean` and
`left`, as described in the file.

## The picture

`bridge/page/picture.js` paints 2D canvases. Yours takes its place and shows what your last pass has drawn. It has to:

- export `paint()`, which is called once in each frame. If nothing but the card draws, this is all it has to do:
  `export { findCanvases as paint } from "./canvases.js"`. That keeps the ground of the page from covering the picture
- have two functions in its shader, or in that of your last pass, `bridgeScreen(place: vec2f) -> vec3f` and `bridgeScreenLight(place: vec2f) -> vec3f`.
  They return the colour of the picture at a place in pixels, as the screen holds it and as light. Boxes that fade as
  one need them

A game that uses 2D canvases as well begins with a copy of the [original](../bridge/page/picture.js).

## Testing it

The stand does not run shaders. Use it for everything around the picture. Your twins can be drawn without Spawn by
[the card](testing.md#the-card), which also finds what Spawn would refuse. A private preview has the last word.
Compare the two at the same moment of the game, with a game that can hold still: see
[Testing](testing.md#a-game-that-never-looks-the-same-twice).
