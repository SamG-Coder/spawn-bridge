# A renderer that follows rays

Your game hands over a scene: triangles, where they stand, what they are made of, lamps, a sun and a camera. The bridge
follows rays through it on the graphics card. Shadows, mirrors, glass and the light that goes around corners come out of
that, and nothing has to be baked before.

![A room with a table, a mirror, a lamp and a window, drawn by the renderer](lamplit.png)

This is `examples/lamplit`, whose shapes and pictures are made by its own code. Try it on an ordinary page:

```sh
npx spawn-bridge card --game examples/lamplit
```

**What is proven, and what is not.** It runs on the [plain card](testing.md#the-card), which draws files of Spawn's form
in a browser, and the check without a card finds nothing that Spawn refuses. An earlier form of it runs in a game on
Spawn. This general form was not tried there yet.

- [Turning it on](#turning-it-on)
- [The scene](#the-scene)
- [What it cannot do](#what-it-cannot-do)
- [What it costs](#what-it-costs)
- [How it works](#how-it-works)

## Turning it on

In `spawn-bridge.config.js`:

```js
export default {
  traced: true,
};
```

In your game, take the bridge's renderer where there is one, and the plain card everywhere else:

```js
const PLAIN = "/spawn-bridge/testing/card/host.js";
const { traced } = window.host ?? (await import(PLAIN)).host;

const renderer = await traced.renderer({ canvas: document.querySelector("canvas") });
renderer.enter(scene);

function draw() {
  renderer.render({ at: [0, 1.6, 3], towards: [0, 1, 0], field: 55 });
  requestAnimationFrame(draw);
}
draw();
```

`PLAIN` is a constant so that the packer does not look for a file of that name. The canvas has to cover the display.
Text and buttons in HTML lie on top.

| | |
| --- | --- |
| `traced.renderer({ canvas, texture })` | Makes the renderer. There is one for the page. Every picture is brought to `texture` texels along each side, 512 if you say nothing |
| `renderer.enter(scene)` | Takes a scene over. Its meshes and pictures are made ready once, here |
| `renderer.render(camera)` | Draws the scene as it is now. Call it once for each picture |
| `renderer.exposure` | How much of the light the eyes let in. With 0 they open and close by themselves |
| `renderer.pace` | Gives a slower card fewer pixels, see [slower cards](webgpu.md#slower-cards). `null` for always all of them |

The camera is `{ at, towards, up, field, cut }`. `field` is the angle from the lower edge to the upper one, in degrees.
Say `cut: true` in a picture in which the camera has jumped, so that nothing of the last place shines through.

## The scene

```js
const scene = {
  meshes: { ball: { positions, indices, normals, uvs } },
  materials: { brass: { colour: [0.9, 0.66, 0.3], metal: 1, roughness: 0.24 } },
  things: [{ mesh: "ball", material: "brass", place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1] }],
  lamps: [{ at: [0, 2.2, 0], radius: 0.04, light: [40, 34, 25] }],
  sun: { way: [-0.4, 0.4, -0.8], light: [260, 215, 165] },
  sky: { above: [5, 9, 17], edge: [16, 17, 18], ground: [3, 3, 2.5] },
};
```

Metres, with y upwards. Colours are light, not what a colour picker shows: 0.5 on the screen is about 0.21 here.

| | |
| --- | --- |
| `meshes` | Typed arrays: three numbers for each corner in `positions` and `normals`, two in `uvs`, three corners for each triangle in `indices`. All but `positions` may be missing |
| `materials` | `colour`, `roughness` (0.6), `metal` (0 or 1), `glow` (light of its own), `transmission` (1 for glass), `ior` (1.5), `picture` (`{ width, height, data }`, with red, green, blue and alpha as the screen holds them) and `repeat`, how often it lies in one step of `uvs` |
| `things` | A mesh with a material at a place: 16 numbers, column by column, as Three.js and WebGPU have them. `isShown: false` hides it |
| `lamps` | A ball with a `radius` that shines all around, or `towards` a side, within the angles `spread: [40, 60]`. `isShown: false` lights without being seen itself |
| `sun` | `way` goes towards it, `size` is half the angle that it takes in the sky |
| `sky` | Its light straight above, at the horizon, and what comes from below |
| `around` | An even light everywhere, for scenes that shall never be quite dark |
| `within` | `[[x, y, z], [x, y, z]]`: where people are. Light around corners is gathered in this box. Without it, in the whole scene |

Change what you like between two pictures: places, materials, lamps, the sun. Only new meshes, new pictures and more
things than before need another `enter`.

Two things are up to you:

- **Triangles run counter-clockwise** when seen from outside, as in Three.js.
- **Walls need a thickness.** Light is gathered in places on both sides of them, and through a wall like paper some would
  leak. In the example they have 0.2 m.

## What it cannot do

- **Shapes that bend.** A thing moves, turns and grows as a whole. People with joints would have to be cut into pieces.
- Normal maps, pictures of roughness, and pictures with holes, such as leaves. [Pressed pictures](press.md) have to be
  taken apart to plain colours first: the renderer keeps none of them compressed.
- **Glass throws no shadow and gathers no light**, so there are no bright rings behind a tumbler. What glass mirrors is
  only seen on the glass itself, not in a mirror that shows it.
- Fog, smoke, depth of field, motion blur.
- Light around corners is as fine as its grid: 4096 places at most, never closer than 0.2 m. Small things get their dark
  corners from a short ray instead.
- After a lamp goes on or off, the light around corners follows within about a hundred pictures.
- Whatever has just come into view is grainy for a few pictures. Fine specks stay on rough metal that mirrors something
  bright, and a little grain in mirrors.
- The [stand](testing.md) cannot show it. Use the plain card.
- Canvases of the page that are painted in two dimensions are not shown on Spawn with it. Boxes, texts and images are.

## What it costs

Measured in December 2026 on an RTX 5080 with the plain card, `examples/lamplit` with 12,540 triangles, two lamps and a
sun, while the camera walks. Milliseconds on the card for one picture:

| | 1920 × 1080 | 2560 × 1440 |
| --- | --- | --- |
| Finding what is seen | 0.4 | 0.6 |
| Light: lamps, sun, all around | 1.1 | 1.9 |
| Gathering light around corners | 1.4 | 1.4 |
| Mirrors | 1.6 | 2.5 |
| Glass | 0.5 | 0.6 |
| Keeping, smoothing, showing | 1.1 | 1.9 |
| **All** | **6.0** | **9.0** |

Memory on the card: 434 MB and 766 MB. No other card was measured. On a slower one `pace` draws fewer pixels, and on a
very slow one it also gathers less light and leaves out the mirror images on paint and wood.

The shaders took 2 to 7 seconds when they were made for the first time. `isBusy` keeps the page waiting until then.

## How it works

| File | |
| --- | --- |
| [`tree.js`](../bridge/traced/tree.js), [`rays.js`](../bridge/traced/rays.js) | A tree of boxes over the triangles of each mesh, another one over the things, and rays that go down both. The second one is made anew when something moves |
| [`scene.js`](../bridge/traced/scene.js), [`pictures.js`](../bridge/traced/pictures.js) | The scene as numbers and as layers of one texture |
| [`seen.js`](../bridge/traced/seen.js) | The first surface behind each pixel |
| [`lamps.js`](../bridge/traced/lamps.js), [`light.js`](../bridge/traced/light.js) | One ray to the sun, one to a lamp and a short one into the open for each pixel, kept from picture to picture and smoothed among neighbours |
| [`gather.js`](../bridge/traced/gather.js), [`around.js`](../bridge/traced/around.js) | Light around corners: probes in a grid send out rays, a part of them in each picture, and remember what comes back |
| [`follow.js`](../bridge/traced/follow.js), [`mirror.js`](../bridge/traced/mirror.js) | Rays through glass and from one mirror to the next |
| [`whole.js`](../bridge/traced/whole.js), [`eyes.js`](../bridge/traced/eyes.js), [`show.js`](../bridge/traced/show.js) | All of it together, calm edges, eyes that get used to the light, the curve of film |

Look through it for what Spawn would refuse, without a card: `npx spawn-bridge card bridge/traced/files.js --check`.
