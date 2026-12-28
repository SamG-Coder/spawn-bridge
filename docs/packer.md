# The packer

What happens to your code on its way to Spawn. As little as possible: scripts are not minified, bundled or reordered,
and lines keep their order, so an error on Spawn can be found in your source.

## The page

Out of the HTML the packer takes

- the `<body>`, without scripts and comments
- the attributes of `<html>` and `<body>`
- every style sheet, in order. `@import` is resolved, and `media` attributes become `@media`
- every script, in order. Scripts written into the page become files of their own

Pictures in CSS are written into the style sheet, because Spawn's boxes load nothing by themselves. Fonts are
loaded when the page opens.

`async`, `defer` and `type="module"` make no difference: all scripts run as modules, one after the other. **A plain
script therefore does not make global variables.** If one of your scripts relies on what another one has declared with
`var`, bundle them, or put it on `window`.

An address on another server stops the packer. Put a copy of the file beside your page.

## Names of the browser

There is no `document` on Spawn, so each script gets one:

```js
import { document, window } from "../bridge/page/names.js";
```

The packer reads the script to find out which names it uses. It knows strings, comments, templates and regular
expressions, and leaves alone what the script declares for itself.

One thing can go wrong: if a function has a parameter called `location`, and the script uses the browser's `location`
nowhere, the import is there but unused. That is harmless.

## Other changes

| In your script | On Spawn | Why |
| --- | --- | --- |
| `Math.random` | `chance` from the bridge | Spawn's own gives the same numbers on every device |
| `import.meta.url` | the address of the script below `https://game.invalid/` | There is no `import.meta`. `fetch` knows the address. Nothing is ever loaded from there |
| `typeof WebAssembly.instantiateStreaming === "function"` | `false` | It needs a real answer of the browser |
| `webkitAudioContext` | `AudioContext` | |

`import.meta` for anything else, such as `import.meta.env`, stops the packer. Build tools replace it.

## Imports

`import "./other.js"` and `import("./other.js")` are followed. Both need a relative path with its ending.

A bare name such as `import "three"` needs an import map in the page that says which file is behind it. The file has to
lie beside the page. Without one the packer stops: there is no `node_modules` on Spawn. You can also bundle first:

```sh
npx esbuild src/main.js --bundle --format=esm --outfile=dist/main.js
```

An `import()` whose address is put together while the game runs cannot be found. Import such a file somewhere by its
name.

## Scripts that wait

In a browser, a module may wait before it goes on:

```js
const level = await loadLevel();
start(level);
```

Spawn compiles modules in its own way, and there the second line would not wait for the first. So the packer puts such
a script into a function:

```js
export const ready = (async () => {
  const level = await loadLevel();
  start(level);
})();
```

and `boot.js` waits for `ready`. Imports stay outside.

This works for scripts of the page. A script that waits **and exports something** stops the packer, because others would
read its exports too early. Put what waits into a function, and call it from the script of the page:

```js
// before
export const level = await loadLevel();

// after
export let level;
export async function prepare() {
  level = await loadLevel();
}
```

## Workers

Spawn's server only finds the script of a worker whose whole name stands in the call. The packer writes it there, if
your script begins the worker in one of these ways:

```js
new Worker(new URL("./sums.js", import.meta.url), { type: "module" });
new Worker("sums.js", { type: "module" });
```

The first is seen from the script, the second from the folder of the page, as in every browser. What it imports is
followed. All of it goes into the folder `workers`, as it is: nothing stands in for the browser there. So a worker cannot
`fetch` the files of the game. Let the page load them, and hand the worker their bytes. A name that is put together
while the game runs cannot be found, and such a worker does not begin.

What the packer makes of this has been tested in the stand, not yet on Spawn itself.

Be ready for a worker that does not come: [`helpers.js`](../bridge/files/press/helpers.js) begins it again, and does its
work on the page if that is no use.

## Files

See [Files](files.md) for where they end up. Pieces are named after what is in them, so the same file always has the
same name, and a changed one another.

## What tells of you

Everybody can read what lies on Spawn. Files know more about their makers than one thinks: a compiler writes the paths
of its sources into a `.wasm`, a paint program the name of its owner into a picture. So `pack` looks through all files
of the game and through the folder for Spawn, and says where it has found one of these:

- a folder of this computer, such as `C:\Users\…`, `/Users/…` or `/home/…/`
- your name on this computer and the computer's own, and the name and the mail address in git's settings
- keys and tokens that can be told by their beginning, such as those of AWS, GitHub, Google, npm, OpenAI, Slack and
  Stripe, private keys, and passwords in addresses

With `store: "store"` nothing is uploaded then. Names are the exception: they are only said, because many makers want
theirs in the game. With `"folder"` you still have it in your hands: do not `git push`.

```text
  game_bg.wasm, byte 103412: the folder of a user, "C:\Us…", and 41 more
  git, the next commit: the mail address in git's settings, "me@…"
```

`spawn-bridge traces` only looks and sends nothing, and `spawn-bridge traces <folder>` does so with any folder. It ends
with the exit code 1 if there is something, so it can be a step before `git push`.

| Found | What helps |
| --- | --- |
| Folders in a `.wasm` of Rust | Build with `RUSTFLAGS="--remap-path-prefix=<folder>=src"`, for your folder and that of cargo |
| Folders and names of functions in a `.wasm` | [`bare`](configuration.md#bare) takes the names out. Texts of the program itself stay |
| Names in pictures and sounds | Save them without what programs call metadata |
| Your mail address in commits | `git config user.email` in the clone, with an address that everybody may read |
| A key | Take it out, and make a new one if it has been anywhere already. A game cannot keep a secret |
| Something that everybody may read, such as your name under "made by" | [`allow`](configuration.md#allow) |

It cannot find everything: neither names shorter than four letters, nor passwords that look like any other word, nor
what is packed inside of a file, as in a `.zip`.

## What is removed

`bridge/written.txt` lists every file that the packer has written. The next run removes those that it does not write any
more, and no others. It never touches anything outside of the folder.

## The same every time

The same game gives the same files, byte by byte, on every system. So the clone's history shows what has really changed,
and `version.js` only differs when something does.
