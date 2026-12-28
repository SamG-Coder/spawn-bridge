# Notes on Spawn's engine

What we have found out while bringing games to Spawn, and what the bridge does about it.

**This is not Spawn's documentation.** It describes what we saw with version 7 of the engine at the end of 2026
(`engine: core: 2`). It can be wrong, and it can change. Spawn's own reference comes with every clone of a game.

## Scripts

- **`room.maxPlayers` has to be a line of its own with a plain number.** It is read before anything runs.
- **Some names of exports belong to the engine**, `attributes` among them. A module of yours that exports one of them
  is taken for something else.
- **An error that a script throws while it is loaded** does not reach whoever has imported the script.
- **An `await` outside of functions does not hold back what comes after it.** See
  [Scripts that wait](packer.md#scripts-that-wait).
- **`Math.random()` gives the same numbers on every device.** `crypto.getRandomValues` gives real chance.
- **`performance.now()` is the clock of the room**, the same for everybody.
- **Outside of `on("frame")` the time zone is UTC.**
- **Notes such as "… is a value at the top of the file" are harmless** here. The engine says that such a value is not
  shared with other players, and the bridge does not want it to be.
- Names in shaders and names of files share one space. The bridge's own begin with `bridge`.
- **Not there** (December 2026): `fetch`, `MessageChannel`, `requestIdleCallback`, `indexedDB`, `caches`, `ImageDecoder`,
  `CompressionStream`. To wait for a moment, a script has only `setTimeout`.
- **Timers of a page that nobody sees come about once a second**, as in every browser. Work that is cut into pieces with
  a timer between them then takes minutes. Do not take such a gap for a slow picture.
- `performance.now()` stands still while a script runs. `Date.now()` goes on, so measure your own work with that.
- Only `console.error` leaves the frame of the game. `log`, `info` and `warn` do not.
- `gpu`'s limits, files and stored values answer when the player's thing is there, about a second after the scripts.

## Files

- `files.bytes()` did not find `.txt` and `.md` files of the game's folder in a private preview. The bridge therefore
  keeps files there as scripts.
- The store turns pictures and sounds into formats of its own choice. Zip archives come back as they were.
- The store takes files up to 25 MiB.
- An uploaded file is there for good, until somebody deletes it with `spawn upload delete`.

## Boxes

- They understand a large part of CSS, with a style as a text.
- They are `border-box`, white and without margins if you do not say otherwise.
- There are no form controls apart from a text field.
- They draw above everything else, whatever the camera sees.
- Lists can be scrolled by a script, but do not move by themselves.
- Names of common fonts are replaced by fonts that Spawn has.
- `press`, `scroll` and text fields are properties of a box.

## Players and rooms

- A player's thing comes a moment after the room. It is another one in another room.
- **Whatever lies on a player's thing is sent to everybody in the room**, unless it says `private: true` in `you.yml`.
  So nothing large belongs there, and nothing that others should not read.
- Things with `per: player` are kept, 4 MB for each player.
- **Numbers are there at once when somebody comes back. Texts are not**, because Spawn reads them before others may.
  So the bridge stores bytes: a text would seem to be empty, and the game would begin anew.
- What is new in `you.yml` reaches only those who have never played before. Everybody else needs it added by a script.
- `me.name` may come late, and others may not see it. The bridge writes it onto the player's thing.
- `room.join("private")` leads into a room whose name nobody can guess, `room.join("main")` back to the common one, and
  `page.invited` says who has invited this player. That is what the reference says. We have not tried it.
- A change takes around 90 ms to reach the others, sometimes 200 ms.
- An account is one player, no matter in how many windows. Guests may be alone in the build room.

## Windows of Spawn's

- `open("spawn:invite")`, `open("spawn:buy/hat")` and `open("spawn:signin")` work only while a press is being handled.
- `me.owns` has the names of everything that a player has bought, the latest first, and a name twice if it was bought
  twice. `me.guest` says that somebody has no account.

## Leaderboards

- Games cannot read them, so the bridge keeps a table as well.
- Only the room may hand in a result. The player leaves a mark, and a rule of the room takes it from there.
- A table that nobody has asked for a while takes a few seconds for the first answer.
- We have seen rooms and leaderboards work only in the build room and in the published game, not in a private preview.

## Passes and shaders

For those who bring a [renderer](webgpu.md).

- Passes run in an order that follows from what they read and write. A buffer that a compute pass declares as
  `read_write` counts as written. Declare what is only read as `read`, or passes wait for each other in a circle.
- A pass is left out when nothing that it reads has changed. One that has to run with every picture reads `camera.time`.
- The engine draws some frames twice, and leaves others out. Whatever builds on the last picture has to notice.
- It may run a pass with the numbers of one frame and the buffers of another. Let counts be upper bounds, let the
  buffers say how much is real, and do what is due only once a few times over.
- A shader is compiled when something first needs it. Until then whatever would have used it is left out, without a
  word. Draw everything once behind a curtain.
- A texture is cleared when the first pass of a frame draws to it, and one texture cannot be copied to another. What has
  to last needs a texture of its own.
- Parts of a pass are drawn in the order of the names of their files, and those with a `discard` after all others.
- A shader sees only as much of a buffer as the card allows, and nobody says so: 128 MB on many phones.
- `gpu.readBuffer` does not fail. When memory is short, it returns nothing, or what was there before.
- There are no cube textures.
- **About eight shaders are made at a time** (seen in December 2026), in the order in which passes first ask: when
  `times` is above 0 for the first time and all that the pass reads is there. Passes that share a target are made
  together, as soon as one of them runs. Nothing is kept until the next visit. `bridge/gpu/order.js` makes use of it.
- **What is told in one picture only can be lost**, because pictures are left out. Say a cut of the camera or a change of
  the light in three pictures, and keep on the card what has to add up exactly.
- **`gpu.readBuffer(array)` writes the answer into that very array.** So keep nothing of your own in it, do not compare
  the answer with it, and do not send it back: what stands there is what the card said last.
- `gpu.writeBuffer(array, start, count, other)` takes `other` away, and its memory with it. Give it a copy if you still
  need it. A view into a larger array leaves the larger one whole.
- **8 storage buffers** may be a shader's own. `limits` says 9, and the ninth is refused. 13 uniforms and 36 textures
  were tried and work.
- The targets of a pass may have 32 bytes for a pixel together: two of `rgba32uint`, and three are refused. `rgba8unorm`
  counts for 8.
- **A texture with a `source` is bound as one of floats that can be filtered**, whatever its format says. So nothing can
  read one of `r32float`, `rg32float`, `rgba32float` or of whole numbers. Put such numbers into a buffer.
- **An empty `source` has to have no byte at all.** With a single one the engine waits for the others for ever, and
  leaves out every pass that reads the texture.
- Compressed formats are refused in `textures`. Declare an empty 2D array of `rgba8unorm`. In `on("gpu")`, if
  `gpu.features` has the compression, set `size`, `format`, `mipLevelCount` and a new empty `source`, and fill it with
  `gpu.writeTexture(texture.source, …)`. BC5 and BC7 worked like that.
- We have not found a way for a compute pass to write into a texture. Write into a buffer, or draw with a pass.
- The engine clears a depth to 1, so nearer has to be less.
- Subgroups and `f16` compile and run where the card has them. `float32-filterable` is not there.
- **WGSL is taken from every file in the folder**, also from files that nothing imports. If two have a function of the
  same name, one of them wins, and nobody says which. `npx spawn-bridge card files.js --check` finds that, and most of
  the above: see [the card](testing.md#the-card).
- Copies are kept of what is written to buffers and textures, for clips of the last half minute. With large data that
  takes a lot of memory. A texture whose `source` is a `DataView` is left out.
- iPhones and iPads close a page that wants too much memory, in every browser, and load it again a few times. A game that
  reached 1.5 GB on its card was closed. `page.lowMemory` and `page.ended` tell of small devices, and of a phone that has
  just closed the page. Halving the sides of large textures there saves three quarters of what they take.

## Threads

- `new Worker("file.js", { type: "module" })` works. The path counts from the game's folder.
- The path has to stand in the call itself. A constant in its place is refused.
- **Now and then the server refuses the file of a worker with the error 400** (seen in a preview in December 2026). The
  worker then only sends `error`. Have a way to do its work without it, and start another one a little later.
- A `WebAssembly.Module` does not get through `postMessage`, and nobody says so: the message is just never heard. Send the
  bytes of the code, and compile them in the thread.

## Starting

- Whatever the engine only needs sometimes, such as how to lay out a grid, it loads when something first needs it. Over
  a slow line this waits behind everything that the game is loading. So use it once before you load anything large.
- What is imported while a game runs is put together by Spawn's server when somebody first asks for it. Now and then the
  answer is the error 400, mostly right after an update. The engine tries again for its own files, but not for an
  `import()` of the game: that fails, and another try never ends. Once, after an error for a file of the engine,
  the `import()` of the game was never even asked for. `late()` in `bridge/files/late.js` joins the room anew,
  which helps.

## Working with a preview

- `spawn preview` runs until you stop it, and takes over every file that changes.
- `spawn preview --check` only compiles. Do it before every push.
- A push to `main` brings the build room up to date. Publishing is a separate step.
