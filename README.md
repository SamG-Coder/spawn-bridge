# spawn-bridge

Runs web games on [Spawn](https://www.spawn.co) without rewriting them, and tests them without Spawn.

[![Checks](https://github.com/SamG-Coder/spawn-bridge/actions/workflows/checks.yml/badge.svg)](https://github.com/SamG-Coder/spawn-bridge/actions/workflows/checks.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

> **Unofficial.** This project is not made, endorsed or supported by Spawn. It uses only what Spawn's engine offers to
> every game. When the engine changes, the bridge may need a change as well.

![The example game Fireflies in a private preview on Spawn](docs/fireflies.png)

*The [example](examples/fireflies), an ordinary web page, running in Spawn's own engine.*

![The example game Clothyard: a drawn bow in an autumn wood](docs/tutorial/wood.jpg)

*[Clothyard](examples/clothyard), an archery game made with Three.js. [Play it on Spawn](https://www.spawn.co/@samgcoder/clothyard),
or read [how it was built](docs/tutorial.md).*

## The problem

A game on Spawn is a folder of scripts that runs inside Spawn's engine. There is no page: no `document`, no CSS, no
`<canvas>`, no `localStorage`, and `fetch` does not find your files. A game that was made for the browser would have to
be written again.

## What this does

| Part | What it is |
| --- | --- |
| **The bridge** ([`bridge/`](bridge)) | A browser page made of Spawn's own parts: a DOM with CSS, canvases, input, sound, storage and files. Your game talks to it as it would to a browser. |
| **The packer** ([`packer/`](packer)) | Reads your `index.html`, follows its scripts and styles, and writes everything into the clone of your Spawn game. |
| **The testing tools** ([`testing/`](testing)) | A stand-in for Spawn that runs the packed game on your computer without an account, a small driver for the Chrome or Edge you already have, and a command that compares the game in the browser with the game through the bridge, picture by picture. |

There is nothing to install besides Node.js: the project has no dependencies.

## Try it in a minute

You need [Node.js](https://nodejs.org) 22.13 or newer.

```sh
git clone https://github.com/SamG-Coder/spawn-bridge.git
cd spawn-bridge
npm run example
```

Open the address it prints. Open it again with `?player=Ben` at the end for a second player in the same room.

## Use it for your game

```sh
npm install --save-dev github:SamG-Coder/spawn-bridge
npx spawn-bridge init     # writes spawn-bridge.config.js
npx spawn-bridge stand    # plays the packed game on this computer
npx spawn-bridge pack     # writes it into the clone of your Spawn game
```

[Getting started](docs/getting-started.md) goes through all of it, up to a preview on Spawn.

## Will my game work?

| Your game draws with | |
| --- | --- |
| HTML and CSS | Yes. See [what is supported](docs/compatibility.md). |
| A 2D canvas | Yes. All canvases lie behind the rest of the page. |
| WebAssembly | Yes, together with any of the others. |
| WebGPU | With work: the bridge records what the game asks for, and [you write the part](docs/webgpu.md) that draws it with Spawn's engine. |
| Three.js | Yes, with a small change: the bridge brings [a renderer](docs/three.md) that takes the same scene. |
| WebGL without Three.js | No. |

Games that use a framework or packages from npm have to be bundled first, with esbuild, Vite or Rollup for example.

## Documentation

**Begin here**

- [Getting started](docs/getting-started.md): from a web game to a preview on Spawn
- [Tutorial](docs/tutorial.md): a Three.js game in ten stages, from the first tree to the published game
- [Configuration](docs/configuration.md): every setting and every command
- [Compatibility](docs/compatibility.md): which HTML, CSS and browser functions work, and what looks different
- [Troubleshooting](docs/troubleshooting.md): messages, and what to do about them
- [Questions and answers](docs/faq.md)

**Guides**

- [Files](docs/files.md): loading assets, and where they are kept
- [Pressed models and pictures](docs/press.md): meshes and textures as small files
- [Input](docs/input.md): mouse, touch, keyboard, gamepads
- [Multiplayer](docs/multiplayer.md): the people in the room, and leaderboards
- [Things for sale](docs/shop.md): selling something for Spoins
- [Testing](docs/testing.md): the stand, scenarios and the browser driver
- [Three.js](docs/three.md): scenes in 3D
- [A renderer that follows rays](docs/traced.md): lamplight, shadows, mirrors and glass, without baking anything
- [WebGPU](docs/webgpu.md): bringing a renderer of your own

**How it works**

- [Architecture](docs/architecture.md): the parts, and what happens in a frame
- [The packer](docs/packer.md): what it changes in your code, and why
- [Notes on Spawn's engine](docs/spawn-notes.md): what we found out the hard way

## State of the project

This is version 0.1. It was taken out of a game that runs on Spawn, and made general. What has been tested, and how:

- The unit tests and the browser tests in [`test/`](test) run on every change.
- The example and a [page with every kind of control](test/pages/gallery) have been played by hand-written steps in a
  private preview on Spawn's real engine: pictures, text, buttons, sliders, tick boxes, text fields, lists, canvas,
  mouse, keyboard and touch emulated by a desktop browser.
- Two players and leaderboards of this general version have been tested in the stand, not yet on Spawn itself, and the
  same goes for `store: "store"`.
- The example has not been tried on a real phone.

Reports from other games are very welcome: [open an issue](https://github.com/SamG-Coder/spawn-bridge/issues).

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) tells how the code is laid out and what a change has to pass.
[CHANGELOG.md](CHANGELOG.md) lists what has changed.

## Licence

[MIT](LICENSE). The bridge is copied into your game: you may use it in games that are closed or sold, as long as the
licence text stays with it. The packer puts it there for you.
