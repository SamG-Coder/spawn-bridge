# Changelog

All changes that matter to games. Versions follow [Semantic Versioning](https://semver.org). Before 1.0, a new minor
version may break things, and says so here.

## 0.1.0

The first public version.

- **Bridge**: DOM, CSS, 2D canvas, images, SVG, sound, storage, files, mouse, touch, keyboard, gamepads, fullscreen and
  pointer lock on Spawn's engine.
- **Multiplayer**: `window.host.room` for the people in a room, `window.host.boards` for leaderboards.
- **WebGPU**: a card that records what a game asks for, for games that bring the drawing part themselves.
- **Packer**: `init`, `pack`, files in the game's folder or in Spawn's store.
- **Testing**: `stand` plays a packed game without Spawn, `try` compares it with the original.
