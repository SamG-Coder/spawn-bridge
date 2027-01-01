# Troubleshooting

First look at the same game in the [stand](testing.md#the-stand) with the console of the browser open. Nearly
everything shows there.

## Messages of the packer

**`… imports "three", which is not a file of the game. Bundle the game first`**
There are no packages on Spawn. Build your game with esbuild, Vite or Rollup, and let `page` name the page that comes
out.

**`… loads https://…: games on Spawn load nothing from elsewhere`**
Download the script, style sheet or font, put it beside your page, and use that.

**`… waits with await outside of every function and exports something as well`**
See [Scripts that wait](packer.md#scripts-that-wait).

**`import.meta.…`**
Only `import.meta.url` can be packed. The rest belongs to build tools: pack what they have built.

**`"assets" names …, but … is missing`**
Names are seen from the folder of the *page*, not from that of the settings.

**`there is no setting "…"`**
Probably a typo. The message lists all settings.

**`Spawn's tool is not there. Is spawn on the PATH?`**
`store: "store"` needs Spawn's own command, signed in. Use `store: "folder"` as long as you only want to try.

**`nothing was uploaded, because others could read this: …`**
The files tell of you or of your computer. See [What tells of you](packer.md#what-tells-of-you).

## The game does not start

**The page shows the text of an error.** That is the first thing that went wrong. The console has the whole of it.

**`… is not defined`** The name is not part of the bridge: see [Compatibility](compatibility.md). Check for it before
you use it (`if ("ResizeObserver" in window)`), or [add it](../CONTRIBUTING.md#adding-a-name-of-the-browser).

**One of my scripts does not find what another one has declared.** All scripts are modules here. See
[The packer](packer.md#the-page).

**`Cannot read properties of null`, right after the start** Often a canvas that was asked for `webgl`. See
[Compatibility](compatibility.md#what-a-game-can-draw-with).

**A file does not load, status 404** List it in [`assets`](configuration.md#assets).

**"The game has stopped"** WebAssembly has crashed. After that nothing in its memory can be trusted, so the bridge ends
the game. The console says where.

**On an iPhone or iPad the page loads, disappears and loads again.** It takes too much memory. See
[the notes on Spawn](spawn-notes.md).

## It looks wrong

**Something is not styled at all.** Look for `left out the styles for "…"` in the console. If nothing is there, the
style sheet may be added by a script. Sheets have to be in the page when it is packed.

**The letters look different on Spawn than in the stand.** Bring the font along with `@font-face`.

**My canvas does not cover the text.** It cannot: see
[Compatibility](compatibility.md#what-a-game-can-draw-with).

**My 2D game is slow on Spawn.** Use one canvas that fills the display, and ask for it with
`getContext("2d", { alpha: false })`. The card then shows it as it is. With several canvases, or one that is
transparent, the bridge has to copy everything once more in each frame, which can cost as much as the game itself.

**The canvas is black or missing.** Something in the page may cover it. A full-size element with a background lies
above the canvas even if it comes first in the HTML.

**A size is 0 or old.** Sizes are those of the last frame. Ask again in `requestAnimationFrame`.

## It does not hear me

**Nothing happens on a phone.** Probably the game listens to `touchstart`. Use `pointerdown`.

**Fullscreen, sound or the invitation do not work.** They have to be asked for in the listener of a press itself, not
after an `await` or in a timer.

**A key does nothing.** Tab and F3 belong to Spawn. If a text field has the focus, keys go there.

## Playing together

**I am alone.** `window.host` is only there through the bridge. In the stand, both tabs need a different `?player=`. On
Spawn you need two accounts.

**`top()` fails in a preview.** There may be no table there. Try it in the build room of your game.

## On Spawn, but not in the stand

- Does `spawn preview --check` say anything?
- Is the clone packed anew, and is the preview still running?
- Is a script of the game that Spawn gave you at the beginning still in the clone?

**A script of the game throws an error while it loads, and nobody says so.** In the stand, players read the error. On
Spawn we have seen the engine keep it to itself: the page appears, but nothing on it works. So look at the stand first.

**The page starts anew a second or two after it has appeared.** Spawn's server answered with the error 400 when it was
asked for the game's script, and the bridge has joined the room again. This happens now and then, mostly right after an
update. If it goes on, look at the errors in the browser's console.

If you find something that only happens there, please
[tell us](https://github.com/SamG-Coder/spawn-bridge/issues). It belongs in the [notes](spawn-notes.md).
