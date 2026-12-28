# Pressed models and pictures

A model in GLB holds its corners as plain numbers, which gzip does not make much smaller. `spawn-bridge press` makes a
file of it that takes a sixth to a tenth of what gzip does, and that a game reads in a few milliseconds. Pictures become
blocks that the graphics card takes as they are, which saves three quarters of its memory.

- [Pressing](#pressing)
- [Reading it in the game](#reading-it-in-the-game)
- [How exact it is](#how-exact-it-is)
- [Figures](#figures)
- [What is not taken over](#what-is-not-taken-over)
- [The file](#the-file)
- [How it works](#how-it-works)

> **Not tried on Spawn yet.** All of this is tested in Node.js, in a browser, and in the [stand](testing.md#the-stand).
> In a private preview nobody has looked at it so far.

## Pressing

```sh
spawn-bridge press art/tower.glb                  # writes art/tower.press
spawn-bridge press art/bark.png --use normal      # a picture alone, here one of normals
spawn-bridge press --reader src/press             # copies the scripts that read such files into the game
```

| Option | Default | |
| --- | --- | --- |
| `--out <file>` | beside the source | What to write |
| `--step <number>` | the longest side divided by 65536 | [How exact](#how-exact-it-is) places have to be, in units of the model |
| `--use <word>` | `color` | What a picture holds: `color`, `data` or `normal` |
| `--reader <folder>` | | Copy the reader into this folder of the game |

PNG is read by the packer. For JPEG, WebP and all else it begins the browser on your computer, hidden, as the tests do.

If your models are made by a script, hand their numbers over and leave the GLB out:

```js
import { pressModel } from "spawn-bridge/press";

const file = await pressModel({
  meshes: [{ name: "hill", positions, normals, uvs, colors, indices }],
  pictures: [{ name: "grass", use: "color", width: 512, height: 512, texels }],
});
```

`positions` and `indices` are needed, all else is not. They are typed arrays, `indices` a `Uint32Array` and the others
`Float32Array`. Colours have three or four numbers from 0 to 1, and `texels` four bytes for each texel. Whatever else a
mesh, a picture or the model says is kept, as long as JSON can say it.

## Reading it in the game

The reader is a folder of scripts that becomes part of your game. It needs nothing of the bridge, so the game also runs
in the browser as before. List the pressed files under [`assets`](configuration.md#assets).

```js
import { readPressed } from "./press/pressed.js";

const bytes = await fetch("art/tower.press").then((answer) => answer.arrayBuffer());
const { meshes, pictures, materials, nodes } = await readPressed(bytes, {
  // Whether the card takes blocks. Phones mostly do not, and get plain texels.
  blocks: card.features.has("texture-compression-bc"),
});
```

| | |
| --- | --- |
| `meshes` | `positions`, `normals`, `uvs`, `colors` and `indices` as typed arrays, `null` for those that are not there, with the `name` and the number of the `material` |
| `pictures` | `format` as WebGPU calls it, `width`, `height`, and `levels` from the largest to a single texel. Each has `width`, `height`, `bytes`, `bytesPerRow` and `rows`, as `queue.writeTexture` wants them |
| `materials` | As glTF has them. The `index` of a texture is that of a picture here |
| `nodes` | What stands in the scene: the numbers of its `meshes`, and a `matrix` that brings them there, column after column |

With Three.js:

```js
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
```

A normal map in blocks only has x and y. The shader works out z as `sqrt(1 - x * x - y * y)`. In plain texels it is there
already.

`pressPicture({ texels, width, height, use })` makes blocks while the game runs, for pictures that it paints itself or
that it loads as small JPEG files. It returns the same as a picture of `readPressed`.

**Beside the page.** The work is done by up to four [workers](packer.md#workers), which go again after three seconds
without any. If one does not arrive it is begun again three times, and if none comes the page does the work itself, a
few milliseconds at a time.

The reader adds 206 KiB of scripts to a game for the page, and as much again for the workers. With gzip that is about
80 KiB each. For a single small model it is not worth it.

## How exact it is

| | Off by at most |
| --- | --- |
| Places | Half a step along each axis. A step is a power of two: `--step`, or the next smaller one |
| Normals | A quarter of a degree |
| Coordinates | 1/32768, an eighth of a texel in a picture of 4096 |
| Colours | 1/510 |

A mesh has at most a million steps along each axis. One that is larger than that gets longer steps, and so do coordinates
that go over more than 64.

All meshes of a file have the same steps, which begin at whole ones. So corners that meet still do. Triangles come in
another order, and corners that are the same become one. No triangle is lost, not even one without any area.

Pictures lose a little, as blocks always do: see below. Alpha of a picture that is opaque everywhere comes back as 254 or
255.

## Figures

Measured with `node test/press-figures.js` in Node.js 24, on one thread of a desktop computer. The models are made by
reckoning: a ball, a rough land with colours, a knot. Raw is what the typed arrays hold. gzip is what a server makes of
that, at its best.

| Mesh | Triangles | Raw | gzip | Pressed | Bytes for a triangle | Pressing | Reading |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ball | 16,384 | 454 KiB | 120 KiB | 21 KiB | 1.3 | 11 ms | 5 ms |
| Land | 131,072 | 4,374 KiB | 2,237 KiB | 244 KiB | 1.9 | 130 ms | 63 ms |
| Knot | 32,768 | 913 KiB | 453 KiB | 46 KiB | 1.4 | 21 ms | 10 ms |

These are smooth and regular. With flat sides, so that each triangle has corners of its own, and a seam at every
fiftieth one, the same three take 1.7 to 1.8 bytes for a triangle. Models that were scanned will take more.

| Picture, 1024 x 1024 | Raw, all levels | gzip of the largest | Pressed | gzip of it | Off by, of 255 | Pressing | Largest as texels |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Colours with grain | 5,461 KiB | 1,895 KiB | 1,365 KiB | 1,016 KiB | 0.7 | 115 ms | 8 ms |
| Normals | 5,461 KiB | 2,817 KiB | 1,365 KiB | 1,204 KiB | 1.0 | 53 ms | 14 ms |

Off by is the root of the mean square. A good JPEG is smaller than blocks. What blocks save is memory of the card, and the
time to unpack and shrink a picture. If the way to players counts more, load a JPEG and use `pressPicture`.

## What is not taken over

`press` says what a model had besides: animations, skins, morph targets, cameras, points and lines, tangents, and second
sets of coordinates or colours. Wrapping and filters of textures are not read either.

It stops at models that it would misunderstand: those with an extension that is required, such as Draco or meshopt, with
sparse accessors, or with bytes in other files. Export them without. Pictures need sides that are multiples of four, and
PNGs that come in passes (Adam7) have to be saved without.

Files are read by the version that has made them. Press them anew when the bridge changes, and copy the reader again.

## The file

Numbers are written with their lowest byte first.

| Bytes | |
| --- | --- |
| 4 | The letters `SBP1` |
| 4 | Length of the head |
| | The head, in JSON: `meshes`, `pictures`, and all else. Each of those has `part`: where its bytes begin after the head, and how many there are |
| | The parts |

The part of a picture has the blocks of all levels, one after the other: BC7 for `color` and `data`, BC5 for `normal`.
Colours are added up as light for the smaller levels, and count as much as they are seen. Normals keep their length.

The part of a mesh begins with eleven words: triangles, corners, a word with what there is and how many bits it has, then
as floats the smallest place and the step, and the smallest coordinates and their steps. One stream of a range coder
follows, with all triangles and then all corners.

## How it works

Triangles are written from neighbour to neighbour. Most begin at an edge of an earlier one, and their third corner is
guessed as the fourth of a parallelogram. When all places are known, a normal is guessed from the triangles around it,
and coordinates go on from one triangle to the next as the places do. Only what is off is written, by a coder that learns
how often each case comes.

`packer/press/core` has this in Rust, for both ways. `core.js` is what comes out as WebAssembly, in letters: the same
file presses in Node.js and reads in the game, so both reckon the same to the last bit.
