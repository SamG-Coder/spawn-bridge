# Contributing

Bug reports, fixes and reports of games that work (or do not) are all welcome.

## Reporting a problem

Please say what the game does in the browser, what it does through the bridge, and whether it also happens in the
[stand](docs/testing.md#the-stand). The smallest page that shows it is worth more than any description.

## Working on the code

```sh
git clone https://github.com/SamG-Coder/spawn-bridge.git
cd spawn-bridge
npm run check          # syntax, line lengths, links in the documentation
npm test               # unit tests, a second or two
npm run test:browser   # tests in a real browser, about ten seconds
npm run example        # plays the example in the stand
```

There is nothing to install. The browser tests use the Chrome, Edge or Chromium that is on your computer. If yours is
somewhere unusual, say where in `BROWSER_PATH`.

Only `packer/press/core` is different: it is Rust, and what comes out of it lies in the repository. Whoever changes it
needs `cargo` with the target `wasm32-unknown-unknown`, and builds it with `node packer/press/core/build.js`.

### Where things are

| Folder | Runs in | What is in it |
| --- | --- | --- |
| `bridge/` | Spawn's engine | Everything that is copied into a game |
| `packer/` | Node.js | Reads a game and writes the folder for Spawn |
| `testing/` | Node.js | The browser driver, scenarios and the stand's server |
| `testing/card/` | a browser | Draws Spawn's passes and shaders on an ordinary page, except `server.js` and `fits.js` |
| `testing/stand/` | a browser | The stand-in for Spawn's engine, except `server.js` and `results.js` |
| `bin/` | Node.js | The command line |
| `test/` | both | Tests, and the pages they use |

[Architecture](docs/architecture.md) explains how the parts of the bridge fit together.

### Rules

1. **No dependencies.** Neither in the bridge nor in the tools.
2. **What every browser does is right.** The bridge copies browsers. It does not improve on them, and it does not guess
   what a game may have wanted.
3. **Nothing about a single game.** Whatever only one game needs belongs in that game's
   [overrides](docs/configuration.md#overrides).
4. **No way around Spawn's rules.** The bridge uses what the engine offers to every game. What it keeps from games is
   off limits.
5. **Say why.** A comment tells what the code cannot: why it is done like this. Above all when the engine is the reason.
6. **Every file begins by saying what it is for**, and no line is longer than 120 characters. `npm run check` looks.

### What a change needs

- A test that fails without it. Whatever needs no display goes to `test/unit`, everything else to `test/browser`.
- A line in the [changelog](CHANGELOG.md) if games can notice it.
- The documentation, if it says something else now.
- If it is about something the stand cannot show, such as shaders, a look in a private preview on Spawn. Please write in
  the pull request what you have seen there, or that you could not try it.

### Adding a name of the browser

Say a game needs `ResizeObserver`:

1. Write it in the fitting folder below `bridge/page/`.
2. Export it from `bridge/page/names.js`, where scripts of games get their names from.
3. Add it to `NAMES` in `packer/adapt.js`, so that the packer imports it. A test compares the two lists.
4. Add it to the table in [Compatibility](docs/compatibility.md).

## Licence

By contributing you agree that your work is published under the [MIT licence](LICENSE).
