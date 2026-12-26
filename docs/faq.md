# Questions and answers

**Is this from Spawn?**
No. It is an independent project, and Spawn has neither made nor checked it.

**Is it allowed?**
The bridge uses only what the engine offers to every game, and gets around nothing. What you publish has to follow
Spawn's rules like any other game. Read them, and ask Spawn if you are unsure.

**Do I have to change my game?**
Often not. The usual changes are: pointer events in place of touch events, no WebGL, and fonts of your own.

**Can I use React, Vue, Svelte or Three.js?**
Bundle your game first. Then it depends on what the library needs. Libraries that only build elements have a good
chance, but we have not tested any. Three.js needs WebGL or WebGPU, so it does not work without a renderer of your own.

**Can I use Unity, Godot or another engine?**
Their web exports draw with WebGL. That does not work.

**Can I use TypeScript or Rust?**
Yes. Pack what your build tool has made of it. The bridge was made for a game in Rust.

**Does the same code still run on my own site?**
Yes. The packer writes copies and never changes your files. `window.host` tells whether the game runs through the
bridge.

**How large can my game be?**
We know of no limit of our own. With `store: "store"` files of any size are cut into pieces. What players on phones
can load in a reasonable time is the limit that counts.

**How much slower is it?**
Your own code runs as fast as ever. The page takes some time for what changes in it, more than a browser would. We have
not measured where the limit is. If a great many things move at once, draw them on a canvas.

**Can I charge money for a game that uses this?**
As far as this project is concerned, yes. It is under the [MIT licence](../LICENSE). The packer puts the licence text
beside the bridge, and it has to stay there.

**Do I have to publish my source?**
No. But whatever runs in a browser can be read by whoever plays. That is true for every web game.

**Can I use only the testing tools?**
Yes. `import { Browser, compare } from "spawn-bridge/testing"` works with any web page.

**Why not Playwright or Puppeteer?**
They are excellent, and nothing stops you from using them with the stand. This project needs about a dozen of their
functions, and having no dependencies means that there is nothing to install and nothing to keep up to date.
