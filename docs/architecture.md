# Architecture

## The way of a game

```text
index.html ─┐
scripts     ├─► packer ─► a folder with ─► the stand, or Spawn
styles      │             boot.js
assets     ─┘             bridge/   a page made of Spawn's parts
                          game/     your scripts, nearly unchanged
                          files/    your files, in pieces
```

The game does not know about any of it. It is handed a `window` that behaves like the real one.

## What the packer writes

| File | |
| --- | --- |
| `boot.js` | Runs first. Calls `start()` with the page and your entry scripts |
| `world.yml`, `you.yml` | Tell Spawn what is in a room, and what a player owns |
| `world.config.yaml` | Name, description, leaderboards. Written once, then yours |
| `database.sql` | The table of results. Only with `boards` |
| `bridge/` | This project's [`bridge/`](../bridge), its licence, and four files made for your game: `content.js`, `version.js`, `files/listing.js` and `written.txt` |
| `game/` | Your scripts |
| `files/` | Your files, with `store: "folder"` |

Do not edit these files. The next run replaces them. Use [`overrides`](configuration.md#overrides).

## The bridge

| Folder | |
| --- | --- |
| [`start.js`](../bridge/start.js) | Opens the page, runs the game |
| [`player.js`](../bridge/player.js) | Finds the things of the player |
| [`page/names.js`](../bridge/page/names.js) | Every name of the browser that your scripts can use |
| [`page/page.js`](../bridge/page/page.js) | Builds the page, and runs its frames |
| `page/browser/` | The window: clock, tasks, storage, sound, fullscreen |
| `page/dom/` | The document: nodes, elements, events, reading HTML |
| `page/style/` | CSS: reading, matching, the cascade, working out values |
| `page/motion/` | Transitions, keyframes and `element.animate()` |
| `page/input/` | What the player does |
| `page/boxes/` | Turns styled elements into Spawn's boxes |
| [`page/picture.js`](../bridge/page/picture.js) | Paints canvases behind the boxes |
| [`page/stage.js`](../bridge/page/stage.js) | The canvas that is shown without a copy |
| `files/` | `fetch` |
| `net/` | The room, the leaderboards and the shop |
| `gpu/` | The card that listens, for WebGPU games |
| `three/`, `traced/` | Renderers, only in games whose settings ask for one: for [Three.js](three.md), and one that [follows rays](traced.md) |
| `things/` | One small file for each property that lies on a thing of Spawn's |

Things know nothing about pages, the DOM knows nothing about boxes, and styles know nothing about either: they are
connected in `page.js`, which hands the functions of one to the other (`layout`, `watchers`, `trouble`).

## Starting

1. Spawn runs `boot.js`, which calls `start()`.
2. `page.open()` reads the styles and builds the document. Nothing of the game has run yet.
3. In every frame, `player.js` looks for the two things of the player: the one that everybody in the room receives, and
   the one with what is [saved](files.md#who-receives-it). They come a moment after the room.
4. As soon as they are there, stored values can be read, and the game's scripts run, one after the other.
5. `DOMContentLoaded` and `load` are sent.

If anything goes wrong until then, the player reads what.

## A frame

Spawn calls `on("frame")` and says when this picture will be seen. `page.turn()` then

1. moves the page's clock there
2. notices whether the display has changed
3. runs whatever has been waiting, then transitions and animations
4. runs what the game has asked of `requestAnimationFrame`, and **every task that follows from it**
5. works out the styles of elements that changed, and only of those
6. paints the canvases
7. brings the boxes up to date

Point 4 is why a game's code gets a `queueMicrotask` from the bridge. The frame can be brought to its end at once, and
what the game has drawn is on the screen in the same frame.

Events of the player do not wait for a frame. They are handed on while the browser is still handling them, because
fullscreen, sound and invitations are only allowed then.

## Styles

`style/sheet.js` reads rules, `style/reach.js` sorts them by what they are about, so that for an element only a few have
to be looked at. `style/look.js` works out values, and remembers which variables they came from. When a class, an
attribute or a state changes, `style/restyle.js` finds out which elements that can matter to.

`boxes/dialect.js` then says it in the words that Spawn's boxes know. Most properties are the same. Where one box cannot
do it, `boxes/extras.js` adds further ones: sliders, outlines, ticks, inline SVG.

`boxes/tree.js` keeps one box for each element and changes only what differs.

## Boxes that fade over a canvas

When a box with others in it becomes transparent, a browser fades them as one. Spawn fades each by itself, so that one
would shine through the other. `boxes/veil.js` therefore lays a piece of the picture behind *over* the boxes instead,
which looks the same. This is why `picture.js` has to know its own colours (`bridgeScreen`).

## New versions while people play

Spawn exchanges single files of a running game. A program with a state of its own does not survive that. So the packer
writes a `version.js` that differs when anything does. When `start.js` sees another version, it reloads the room.

## The stand

`testing/stand/engine.js` puts Spawn's names (`spawn`, `having`, `on`, `me`, `files` …) onto an ordinary page, as far as
the bridge uses them. Boxes become `<div>`s in `boxes.js`, other players are other tabs (`others.js`), and the table of
results is SQLite in memory (`results.js`).

It checks nothing that Spawn would forbid. That is what `spawn preview --check` is for.

## The card

`testing/card/` runs files with passes and shaders on an ordinary page. `gather.js` takes them apart and `link.js` puts
together the WGSL of each entry point from one space of names, as Spawn does. `entry.js` writes the lines around it,
`store.js` keeps buffers and textures, and `plain.js` runs the passes. `fits.js` uses the first two in Node.js, to look for
what Spawn refuses.
