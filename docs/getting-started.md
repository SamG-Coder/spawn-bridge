# Getting started

From a game that runs in the browser to one that runs on Spawn.

## What you need

- [Node.js](https://nodejs.org) 22.13 or newer
- Chrome, Edge or Chromium for the testing tools
- For the last steps an account on [Spawn](https://www.spawn.co), Spawn's own command `spawn`, and `git`

Everything up to "Bring it to Spawn" works without an account.

## 1. Have a game that is a plain web page

The packer begins at an `index.html` and follows it: scripts, style sheets, pictures. All of them have to be files on
your disk, and scripts may import each other only by relative paths.

If your game uses packages from npm, TypeScript or a framework, build it first and use the folder that comes out, often
called `dist`. If it runs when you serve that folder with any plain web server, it is right.

## 2. Install and configure

In the folder of your game:

```sh
npm install --save-dev github:SamG-Coder/spawn-bridge
npx spawn-bridge init
```

This writes `spawn-bridge.config.js`:

```js
export default {
  name: "My game",
  page: "index.html",
  // A clone of your game's repository on Spawn.
  out: "../my-game-on-spawn",
  // Files and folders beside the page that the game loads while it runs.
  assets: [],
};
```

- If the page is in another folder, say so: `page: "dist/index.html"`.
- List in `assets` whatever your scripts `fetch` or load as pictures or sounds while they run, such as
  `["levels", "sounds/theme.mp3"]`. Names are seen from the folder of the page. What the HTML and the CSS name, and
  what a script names with `new URL("…", import.meta.url)`, is found without that.

[Configuration](configuration.md) has all settings.

## 3. Play it in the stand

```sh
npx spawn-bridge stand
```

The stand is a stand-in for Spawn's engine that runs in your browser. Open the address it prints. Add `?player=Ben` for
a second player.

If something is wrong here, it will be wrong on Spawn as well, and here it is much easier to look at. The console of
the browser says what the bridge did not understand. [Troubleshooting](troubleshooting.md) has the usual reasons.

## 4. Compare it with the original

Write a scenario, a little script that plays your game. `scenario.js`:

```js
export default {
  async run({ page, shot }) {
    await page.find("Start");
    await shot("menu");
    await page.press("Start");
    await page.wait(500);
    await shot("game");
  },
};
```

```sh
npx spawn-bridge try scenario.js
```

This plays it in the browser and through the bridge, on a desktop and on an emulated phone, and says how much the
pictures differ. They end up side by side in `.spawn-bridge/pictures`. [Testing](testing.md) tells more, for example how
to keep a game still that never looks the same twice.

Add `.spawn-bridge` to your `.gitignore`.

## 5. Bring it to Spawn

Create a game on Spawn, sign in with Spawn's own command, and clone the game's repository to the folder that you named
in `out`. Spawn tells you the exact line for that. How accounts, signing in and creating games work is up to Spawn and
changes now and then: `spawn --help` and Spawn's site are the places to look.

```sh
npx spawn-bridge pack
```

This fills the clone. The packer only ever removes files that it has written itself. Before the first time, look at what
is in the clone: a new game on Spawn comes with scripts of its own, and `boot.js`, `world.yml` and `you.yml` are
replaced. Remove other scripts of the starting game that you do not want.

In the clone:

```sh
spawn preview --check    # Spawn reads everything once
spawn preview            # a private room with your files
```

Leave the preview running: every time you pack, it shows the new version.

When it is right, commit and push the clone. That brings it to the build room of your game. **Players see it when you
publish it** on Spawn, and not before.

## 6. Make it at home there

- [Multiplayer](multiplayer.md): everybody who opens your game is in a room already. A few lines let them see each other.
- [Files](files.md): with more than a few megabytes of files, `store: "store"` makes the game load faster.
- Pictures and texts for the game's page are up to you and Spawn. The packer writes `world.config.yaml` only once and
  leaves it to you from then on.
