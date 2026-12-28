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

## Loading many files, and saying how far it is

Load files at the same time, and count their bytes as they arrive. This works in browsers and on Spawn alike:

```js
/** `tell(done, total)` hears of the bytes whenever some have arrived. */
async function loadAll(addresses, tell) {
  const answers = await Promise.all(addresses.map((address) => fetch(address)));
  const total = answers.reduce((sum, { headers }) => sum + Number(headers.get("content-length")), 0);
  let done = 0;
  const loadOne = async ({ body }) => {
    const parts = [];
    const reader = body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value);
      tell((done += part.value.length), total);
    }
    return new Blob(parts);
  };
  return Promise.all(answers.map(loadOne));
}
```

The bytes are those of your files, not of the archives they travel in. A browser counts packed bytes if your server
compresses them, so do not wait for `done` to be `total`.

**When a piece does not arrive**, or arrives damaged, the bridge asks for it again, up to five times within half a
minute. Then reading fails with an error. Catch it and tell the player: nobody else does. In the folder of the game a
piece that was refused once may never come at all on Spawn, so there the error comes after 20 seconds in which nothing
else has arrived either.

## Devices that cannot play

If a game cannot be played on a phone, [`notFor`](configuration.md#notfor) says so there before anything is loaded. For
everything else that a game needs, throw an error in `prepare()` of the [options](configuration.md#options). Players
read its message:

```js
export default {
  async prepare() {
    if (!gpu.features.has("shader-f16")) throw new Error("This game needs a newer graphics card.");
  },
};
```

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

### Who receives it

Everybody in a room receives whatever lies on the thing of a player there. That is how players see each other, and it
costs the others' lines as much as the player's own. So what is saved lies on a second thing, `own` in `you.yml`, which
Spawn sends to nobody but its player.

Games that were packed with an older bridge have their saves on the common thing. They move by themselves:

1. The next time somebody plays, their save is copied to the new thing. The old copy stays.
2. The time after that, the copy has come back from Spawn, so it has arrived. The old one is removed.

Whatever happens in between, one of the two is there. Two things to know:

- **Do not go back to an older bridge** once people have played with this one. It would find nothing.
- A save of more than 1 MB stays on the common thing until it is smaller, because there would be two of it for a while.

If a `you.yml` lies in your [overrides](configuration.md#overrides), it needs the new thing too. The packer tells you
the lines. Without them everything stays as it was, and the game begins two seconds later.

The move was tried in tests and in the [stand](testing.md#the-stand), not on Spawn yet.

### How much Spawn keeps, and where

| | How much | Who has it |
| --- | --- | --- |
| Everything on the things of a player | 4 MB, says Spawn | The player on every device. For a guest, this browser |
| `storage.write(name, bytes)`, `storage.read(name)` | 96 MB went in and came out | This device |

A guest who signs in takes along what is kept, says Spawn, if the account has nothing yet.

The second pair is Spawn's own and not part of the bridge. Your scripts can call it, but neither a plain browser nor the
stand has it. It suits large things that can be made again, such as files that have been unpacked. Ask with
`typeof storage` before you use it.
