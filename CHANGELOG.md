# Changelog

All changes that matter to games. Versions follow [Semantic Versioning](https://semver.org). Before 1.0, a new minor
version may break things, and says so here.

## Unreleased

- **Three.js**: `three: true` in the settings brings a renderer that takes the scenes of Three.js and draws them with
  Spawn's engine. See [Three.js](docs/three.md).
- **A renderer that follows rays**: `traced: true` in the settings brings one that takes triangles, materials, lamps, a
  sun and a camera, and draws shadows, mirrors, glass and light around corners. It runs on the plain card. On Spawn only
  an earlier form of it was tried. See [the renderer](docs/traced.md) and
  `examples/lamplit`.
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
- **Games with one 2D canvas run much faster**: if it fills the display and is asked for with `{ alpha: false }`, the card
  shows it as it is, without a copy in every frame.
- The browser driver can ask the frame in which Spawn runs a game: `page.everywhere()`.
- Fixed: buttons on phones often did nothing. Browsers make a click of a finger only if it has hardly moved. A finger that
  is lifted over the button it came down on now presses it, however far it has strayed in between.
- Fixed: no button answered any more once the page had called `preventDefault()` on a press of its canvas.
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
- **What a player saves is not sent to the others in the room any more.** It lies on a thing that only its player
  receives. Saves of older versions move there by themselves, in two visits. Do not go back to an older bridge after
  that. A `you.yml` of your own needs the new thing: the packer tells the lines. See [Files](docs/files.md#saving).
- **Things for sale**: `shop` in the settings, and `window.host.shop` in the game. Players pay in Spawn's own window. The
  stand has one that takes no money. Not tried on Spawn yet. See [Things for sale](docs/shop.md).
- **Seeing others move**: `room.track()` shows numbers such as places and angles, and moves those of the others smoothly.
  Other versions of the game and players who are gone are left out.
- **Private rooms**: `room.goPrivate()`, `room.isPrivate()`, `room.isInvited()` and `room.leave()`. Not tried on Spawn yet.
  See [Multiplayer](docs/multiplayer.md#a-place-of-ones-own).
- Names of players are one line of plain text, without signs that turn around what follows them.
- **Sound that a game makes itself**, sample by sample, works with `createScriptProcessor()`: emulators, synthesizers and
  programs in WebAssembly. See [Compatibility](docs/compatibility.md#sound).
- `notFor` in the settings is a sentence for phones, tablets or computers on which a game cannot be played. Nothing of
  the game is loaded there.
- Files that arrive damaged are asked for again. A file in the game's folder that Spawn refuses once, and then never
  sends, ends in an error the game can tell of, not in waiting for ever.
- **`spawn-bridge try --against <folder>`** compares a game with an earlier version of it instead of the browser.
- Scenarios can have files refused at first (`refuses`, `page.refuse()`), to see that a game goes on.
- Calling `preventDefault()` on `pointerup` or `pointercancel` no longer sends the next touch to the previous target.

- **The card**: `spawn-bridge card` draws passes and shaders that were written for Spawn on an ordinary page, and with
  `--check` finds what Spawn would refuse, without a graphics card. See [Testing](docs/testing.md#the-card).
- **For renderers**: `bridge/gpu/pace.js` gives slower cards fewer pixels, `bridge/gpu/order.js` lets the shaders come
  first without which there is no picture. See [WebGPU](docs/webgpu.md#which-shaders-first).
- **The packer looks for traces of you and your computer** before anything is uploaded: folders, names, the mail address
  of git, keys and tokens. With `store: "store"` it stops if it finds more than a name. `spawn-bridge traces` only
  looks, and the setting `allow` lets words through. See [What tells of you](docs/packer.md#what-tells-of-you).
- The setting `bare: true` takes names, notes and tables for debuggers out of `.wasm` files.
- **Pressed models and pictures**: `spawn-bridge press model.glb` makes a small file of meshes and textures, and
  `--reader` copies the scripts into the game that read it. See [Pressed models and pictures](docs/press.md).
- **Workers**: `new Worker(new URL("./sums.js", import.meta.url), { type: "module" })` works. See
  [Workers](docs/packer.md#workers).

## 0.1.0

The first public version.

- **Bridge**: DOM, CSS, 2D canvas, images, SVG, sound, storage, files, mouse, touch, keyboard, gamepads, fullscreen and
  pointer lock on Spawn's engine.
- **Multiplayer**: `window.host.room` for the people in a room, `window.host.boards` for leaderboards.
- **WebGPU**: a card that records what a game asks for, for games that bring the drawing part themselves.
- **Packer**: `init`, `pack`, files in the game's folder or in Spawn's store.
- **Testing**: `stand` plays a packed game without Spawn, `try` compares it with the original.
