# Files

Your game loads its files as it always has:

```js
const level = await fetch("levels/1.json").then((answer) => answer.json());
const sound = await fetch("sounds/theme.mp3").then((answer) => answer.arrayBuffer());

const picture = new Image();
picture.src = "art/hero.png";
await picture.decode();
```

Addresses are seen from the folder of the page. `./`, `../`, a slash at the beginning and `?v=2` at the end are all
understood. `data:` addresses work too. A file that is not there answers with the status 404.

**Tell the packer about them.** It cannot know what your scripts put together while they run. Files that are neither in
the HTML nor in the CSS belong in [`assets`](configuration.md#assets). A missing file in the stand is nearly always one
that is not listed there.

## What `fetch` can and cannot do

| | |
| --- | --- |
| `ok`, `status`, `url` | yes |
| `arrayBuffer()`, `text()`, `json()`, `blob()` | yes |
| `body.getReader()` | yes, for showing progress |
| `headers.get("content-length")` | yes. Other headers are `null` |
| Options such as `method` or `signal` | ignored |
| Addresses on other servers | no: they answer with 404 |

Games on Spawn have no connection to servers of their own through the bridge.

## WebAssembly

`fetch` and `WebAssembly.instantiate` work. `instantiateStreaming` needs a real answer of the browser, so the packer
makes loaders believe that there is none. The glue code of `wasm-bindgen` and others then takes the other way, which is
just as good. If your own code calls it without asking first, use this:

```js
const bytes = await fetch(new URL("game_bg.wasm", import.meta.url)).then((answer) => answer.arrayBuffer());
const { instance } = await WebAssembly.instantiate(bytes, imports);
```

## Where they are kept

Every file is cut into pieces, and each piece is a zip archive. That sounds like a detour, but it has reasons:

- Spawn's store changes pictures and sounds to formats of its own choice. An archive comes back exactly as it was.
- The store takes nothing above 25 MiB.
- Spawn never finishes loading a script of several megabytes. In the folder, no piece is larger than half a MiB.
- When a file changes a little, most of its pieces stay the same, and only the others are uploaded again. The places
  where it is cut depend on what is in it, not on how far it is from the beginning.

The game notices nothing of it: `fetch` puts them together again.

| `store` | Where the pieces are | Good for |
| --- | --- | --- |
| `"folder"` | In the game's repository, as scripts. A third larger than the archive | Up to about 4 MiB |
| `"store"` | In the store of your Spawn game | Everything above |

With `"store"`, `pack` calls `spawn upload` for every piece that is not there yet, a few at a time. It writes down in
`.spawn-bridge/stored.txt` what has arrived. You can delete that file at any time: the packer then asks the store again.

Uploaded files stay in the store of your game, and whoever knows their address can load them, as with every web page.
**Never pack anything secret.** The packer [looks for some of it](packer.md#what-tells-of-you), but it cannot know
everything.

## Models and pictures for the card

`spawn-bridge press` makes small files of them, which a game reads quickly: see [Pressed models and
pictures](press.md).

## Saving

`localStorage` is kept for each player by Spawn, on all their devices. See
[Compatibility](compatibility.md#storage) for its limits.
