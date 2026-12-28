# Configuration

`spawn-bridge.config.js` lies beside your game and exports one object. Paths are seen from its folder, unless it says
otherwise below.

```js
export default {
  name: "Fireflies",
  description: "Catch fireflies with friends before the lantern goes out",
  page: "dist/index.html",
  out: "../fireflies-on-spawn",
  assets: ["levels", "sounds"],
  store: "store",
  players: 8,
  boards: { caught: { name: "Fireflies caught" } },
};
```

It is a module, so it may compute things. A name that is no setting is an error, so that typos do not go unnoticed.

## Settings

| Setting | Default | |
| --- | --- | --- |
| [`page`](#page) | `"index.html"` | The page of the game |
| [`out`](#out) | | The clone of your Spawn game |
| [`name`, `description`](#name-and-description) | `"My game"`, `""` | What the game is called on Spawn |
| [`assets`](#assets) | `[]` | Files that the game loads while it runs |
| [`store`](#store) | `"folder"` | Where those files are kept |
| [`players`](#players) | `8` | How many people fit into a room |
| [`boards`](#boards) | `{}` | Leaderboards |
| [`shop`](#shop) | `{}` | Things for sale |
| [`notFor`](#notfor) | `{}` | What players read on devices that cannot play the game |
| [`three`](three.md#turning-it-on) | `false` | `true`, or an object with sizes, if the game draws with Three.js |
| [`traced`](traced.md#turning-it-on) | `false` | `true`, if the game draws with the renderer that follows rays |
| [`query`](#query) | `""` | The end of the page's address |
| [`styles`](#styles) | `[]` | More CSS, only for Spawn |
| [`things`](#things) | `"bridge/things/"` | What the names of the bridge's things begin with |
| [`keep`](#keep) | `[]` | Files that stay in the store as they were last time |
| [`allow`](#allow) | `[]` | Words about you that everybody may read |
| [`bare`](#bare) | `false` | `true` takes names and notes out of `.wasm` files |
| [`overrides`](#overrides) | | Files that replace those of the bridge |
| [`options`](#options) | | A module with things for the bridge |

### page

The HTML file. Its folder is the root of your game: all addresses are seen from there. Scripts have to lie in it. Other
files may lie beside it: list them under `assets` as `"../levels"`, and load them as `"../levels/1.json"`.

### out

The folder that is filled. Only `pack` uses it: `stand` and `try` pack into `.spawn-bridge/stand`. `--out` on the
command line wins.

### name and description

Written into `world.config.yaml` if there is none. From then on that file is yours: a change here does nothing.
New games on Spawn come with that file, so there the packer only tells you which lines the leaderboards need.

### assets

A list of files and folders beside the page. Folders are taken with everything below them.

You need this for whatever only your scripts know of. These are found by themselves:

- scripts, and everything they `import`, also with `import("./later.js")`
- style sheets, what they `@import`, and fonts and pictures they name
- the `src` of images in the HTML
- files that a script names with `new URL("file.wasm", import.meta.url)`

### store

- `"folder"` keeps files in the folder of the game, as scripts with letters in them. Needs no upload. Good for a few
  megabytes.
- `"store"` uploads them with `spawn upload`. The command has to be installed and signed in. Each file is only uploaded
  once.

See [Files](files.md).

### players

How many people fit into one room, as a whole number. When a room is full, Spawn opens another.

### boards

Leaderboards by the names that your scripts use for them:

```js
boards: {
  caught: { name: "Fireflies caught" },
  time: { name: "Fastest round", direction: "asc" },
}
```

`name` is what players read. `direction` is what Spawn's own leaderboard goes by: `"desc"` if more is better, `"asc"` if
less is. The table that `window.host.boards.top()` reads always puts the highest first, so for now a board with `"asc"`
is only right on Spawn's own page. See [Multiplayer](multiplayer.md#leaderboards).

### shop

Things that players can buy for Spoins, by the names that your scripts use for them:

```js
shop: {
  hat: { name: "Straw hat", price: 20 },
  tea: { name: "Cup of tea", price: 5, once: false },
}
```

`name` is what players read, `price` a whole number of Spoins. With `once: false` somebody can buy it more than once.
See [Things for sale](shop.md).

### notFor

A sentence for each kind of device on which your game cannot be played: `phone`, `tablet` or `computer`.

```js
notFor: { phone: "This game needs a keyboard. Please open it on a computer." }
```

Players there read it in place of the page, and nothing of the game is loaded. See
[which device it is](input.md#which-device-it-is) for how the bridge tells them apart.

### query

What the game finds in `location.search`, for games that know words such as `?quality=low`.

### styles

CSS files that come after those of the page, for the few things that should look different on Spawn. Names are seen from
the folder of the page.

### things

The bridge keeps what belongs to a player on a thing of Spawn's, in properties such as `bridge/things/save`. With
`things: "my"` that one is called `mysave`, and all others follow.

You need this for one reason: your game is on Spawn already, with a bridge of its own whose properties had such names.
Spawn finds what players have saved by the name. **Never change it once people have played**, or their saves are gone.

### keep

Files and folders among the assets that have not really changed. They keep the archives of the last run, even if their
bytes are different, so that nobody loads them again. This is for files that a build writes a little differently each
time. Only means something with `store: "store"`. Take a name off the list when its file has changed.

### allow

The packer [looks for whatever tells of you](packer.md#what-tells-of-you), and uploads nothing if it finds more than a
name. What begins with one of the words in this list is let through, whether in large or small letters:

```js
allow: ["Orla Quillfeather", "/home/player/"]
```

A word has three letters or more. Allowing a name does not allow a folder or a mail address in which it occurs.

### bare

`true` takes out of all `.wasm` files what does not run: the names of functions, notes of the tools that made them, and
tables for debuggers. The file gets smaller, and says less about how your game was built. What runs stays the same byte
by byte.

The price: when the game crashes, the console then shows `wasm-function[812]` in place of a name. Files on your
computer are not changed, so the numbers can be looked up in the one with names.

### overrides

A folder that is laid over the finished game. A file in it takes the place of the one with the same name:

```text
spawn/
  options.js                  a new file
  bridge/page/picture.js      in place of the bridge's own
```

A `you.yml` of your own has to have [the thing for saves](files.md#who-receives-it) as well.

This is how a game brings its own renderer, and how you can fix something without waiting for a new version of the
bridge.

### options

The name of a module in the overrides, whose default export goes to the bridge:

```js
// spawn/options.js
export default {
  /** What players read when the game has crashed. With an empty text, the page's own `error` listener says it. */
  farewell: "Sorry, that was a bug. Reload the page to go on.",
};
```

| Option | |
| --- | --- |
| `farewell` | The text after a crash. Empty if your page tells players itself |
| `prepare()` | Awaited before the scripts of the game run. If it throws an error, players read its message instead |
| `card` | The graphics card for WebGPU: see [WebGPU](webgpu.md) |
| `decode(picture, …)` | Takes the place of `createImageBitmap` |
| `isBusy()` | Says that the engine is not ready yet for what the game has drawn. The page stands still until it is |

## Commands

```text
spawn-bridge init                 write spawn-bridge.config.js for the game in this folder
spawn-bridge pack                 pack the game into the clone of your Spawn game
spawn-bridge stand                pack it, and play it here without Spawn
spawn-bridge try <scenario.js>    pack it, play a scenario in the browser and through the bridge, and compare
spawn-bridge traces [folder]      look for traces of you and your computer in the game, or in any folder
spawn-bridge press <file>         press a model (.glb) or a picture into a small file for the game
spawn-bridge help                 show this
```

| Option | Default | |
| --- | --- | --- |
| `--game <folder>` | this folder | Where the game and its settings are |
| `--out <folder>` | | Pack into this folder, whatever the settings say |
| `--port <number>` | `4173` | Where the stand is to be found |
| `--into <folder>` | `.spawn-bridge/pictures` | Where the pictures of a scenario go |
| `--against <folder>` | | Compare a scenario with a game that was [packed there before](testing.md#two-versions-of-a-game) |
| `--show` | | Let a scenario be watched |

`press` has options of its own: see [Pressed models and pictures](press.md#pressing).

`traces` packs the game into `.spawn-bridge/stand`, looks through that and through your clone, and ends with the exit
code 1 if it finds something. See [What tells of you](packer.md#what-tells-of-you).

`try` ends with the exit code 1 when a picture differs too much or something went wrong, so it can be a step in your
automated checks.

### From a script of your own

```js
import { pack } from "spawn-bridge/packer";
```

`pack(settings, say)` takes finished settings, with absolute paths. The command line in
[`bin/spawn-bridge.js`](../bin/spawn-bridge.js) shows how to read them from a file.
