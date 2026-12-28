# Changelog

All changes that matter to games. Versions follow [Semantic Versioning](https://semver.org). Before 1.0, a new minor
version may break things, and says so here.

## Unreleased

- **Three.js**: `three: true` in the settings brings a renderer that takes the scenes of Three.js and draws them with
  Spawn's engine. See [Three.js](docs/three.md).
- **A renderer that follows rays**: `traced: true` in the settings brings one that takes triangles, materials, lamps, a
  sun and a camera, and draws shadows, mirrors, glass and light around corners. It runs on the plain card. On Spawn only
  an earlier form of it was tried. See [the renderer](docs/traced.md).
- **A tutorial**: [a Three.js game in ten stages](docs/tutorial.md), and the game itself, `examples/clothyard`.
- **Import maps**: `import "three"` works if the page says which file is behind the name.
- **Games with an older bridge of their own can move here** without losing what players have saved: `things` in the
  settings says how their properties are called, `keep` spares players from loading files again.
- Assets may lie beside the folder of the page: `"../levels"`.
- Options: `prepare()` is awaited before the game runs, and an empty `farewell` leaves the words after a crash to the
  page. A game that only draws with its card no longer has to write a `picture.js` of its own from scratch.
- Pictures that are written into a style sheet may name parts of themselves, as in `url(#g)`.
- The packer says which lines a `world.config.yaml` that was there already needs for the leaderboards.
- The browser driver draws WebGL on computers without a graphics card, too.
- Fixed: with `store: "folder"`, files of several megabytes never finished loading on Spawn.
- Fixed: a script that used `innerWidth`, `innerHeight` or `devicePixelRatio` without `window.` stopped on Spawn.
- Fixed: nothing on the page could be clicked when the body had `overflow: hidden` and everything in it was fixed or
  absolute. The body then has no height, and hid it all from the mouse.
- Fixed: a canvas without a size in CSS covered the whole display. It now is as large as its `width` and `height`.
- `window.device` tells phones, tablets and computers apart, who made them, and whether the game is an installed app.
  `navigator` has a `platform`, a `userAgent` and the real `maxTouchPoints`. See [Player input](docs/input.md).
- Fixed: large pictures of Three.js games took so long to prepare that Spawn stopped the game on some iPads. It takes a
  fraction of the time now, and many pictures are spread over several frames.
- Fixed: over a slow line a page with a grid stayed dark until most of the game had arrived.
- Fixed: a game stayed an empty screen if Spawn's server answered with an error when it was asked for the game's script.
  The page now starts anew by itself. See `bridge/files/late.js`.
- Files that do not arrive are asked for five times within half a minute, instead of three times within six seconds.
- Calling `preventDefault()` on `pointerup` or `pointercancel` no longer sends the next touch to the previous target.

- **The card**: `spawn-bridge card` draws passes and shaders that were written for Spawn on an ordinary page, and with
  `--check` finds what Spawn would refuse, without a graphics card. See [Testing](docs/testing.md#the-card).
- **For renderers**: `bridge/gpu/pace.js` gives slower cards fewer pixels, `bridge/gpu/order.js` lets the shaders come
  first without which there is no picture. See [WebGPU](docs/webgpu.md#which-shaders-first).

## 0.1.0

The first public version.

- **Bridge**: DOM, CSS, 2D canvas, images, SVG, sound, storage, files, mouse, touch, keyboard, gamepads, fullscreen and
  pointer lock on Spawn's engine.
- **Multiplayer**: `window.host.room` for the people in a room, `window.host.boards` for leaderboards.
- **WebGPU**: a card that records what a game asks for, for games that bring the drawing part themselves.
- **Packer**: `init`, `pack`, files in the game's folder or in Spawn's store.
- **Testing**: `stand` plays a packed game without Spawn, `try` compares it with the original.
