# Changelog

All changes that matter to games. Versions follow [Semantic Versioning](https://semver.org). Before 1.0, a new minor
version may break things, and says so here.

## Unreleased

- **Three.js**: `three: true` in the settings brings a renderer that takes the scenes of Three.js and draws them with
  Spawn's engine. See [Three.js](docs/three.md).
- **A tutorial**: [a Three.js game in ten stages](docs/tutorial.md), and the game itself, `examples/clothyard`.
- **Import maps**: `import "three"` works if the page says which file is behind the name.
- The packer says which lines a `world.config.yaml` that was there already needs for the leaderboards.
- The browser driver draws WebGL on computers without a graphics card, too.
- Fixed: with `store: "folder"`, files of several megabytes never finished loading on Spawn.
- Fixed: a script that used `innerWidth`, `innerHeight` or `devicePixelRatio` without `window.` stopped on Spawn.
- Fixed: nothing on the page could be clicked when the body had `overflow: hidden` and everything in it was fixed or
  absolute. The body then has no height, and hid it all from the mouse.
- Fixed: a canvas without a size in CSS covered the whole display. It now is as large as its `width` and `height`.

## 0.1.0

The first public version.

- **Bridge**: DOM, CSS, 2D canvas, images, SVG, sound, storage, files, mouse, touch, keyboard, gamepads, fullscreen and
  pointer lock on Spawn's engine.
- **Multiplayer**: `window.host.room` for the people in a room, `window.host.boards` for leaderboards.
- **WebGPU**: a card that records what a game asks for, for games that bring the drawing part themselves.
- **Packer**: `init`, `pack`, files in the game's folder or in Spawn's store.
- **Testing**: `stand` plays a packed game without Spawn, `try` compares it with the original.
