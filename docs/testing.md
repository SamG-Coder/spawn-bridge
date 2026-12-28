# Testing

Four tools, each of which can be used without the others:

1. **The stand** plays a packed game in your browser, without Spawn.
2. **`spawn-bridge try`** plays a scenario in the browser and through the bridge, and compares the pictures.
3. **The browser driver** opens the Chrome, Edge or Chromium on your computer and plays any page.
4. **The card** draws passes and shaders that were written for Spawn on an ordinary page.

They need no account, no connection and no packages.

## The stand

```sh
npx spawn-bridge stand
```

It packs the game into `.spawn-bridge/stand` and serves it together with a small stand-in for Spawn's engine.

| Address | |
| --- | --- |
| `/` | Plays as Ada in the room "main" |
| `/?player=Ben` | Plays as Ben. Open as many tabs as you like |
| `/?player=` | Plays as a guest, without a name |
| `/?room=other` | Another room |
| `/?room=other&invited=Ada` | The same, for somebody whom Ada has invited |

Only your own computer can reach it. After a change, start it again: it packs only once.

### What it can and cannot tell you

| | In the stand | On Spawn |
| --- | --- | --- |
| Your scripts, the DOM, CSS, input | the same code | the same code |
| Boxes | elements of the browser with the same styles | Spawn's own. Lines may break elsewhere by a pixel |
| 2D canvases | yes | yes |
| Whole boxes that fade over a canvas | faded by the browser | faded by a shader |
| Shaders, WebGPU | **no**, but see [the card](#the-card) | yes |
| Other players | tabs of the same browser, at once | over the network, after about 90 ms |
| Leaderboards | in memory, gone when the stand stops | kept |
| `localStorage` | kept by your browser, by the name of the player | kept by Spawn |
| Things [for sale](shop.md) | a window that takes no money. Kept by your browser | Spawn's window, for Spoins |
| Things that are for their player alone | not sent to the others | the same |
| Who may change what | everybody everything | strict |
| Spawn's own page around the game | no | yes |

So the stand is where you find nearly all mistakes, and a private preview on Spawn is where you make sure. Look at every
new version of your game there before you publish it.

## Scenarios

A scenario plays your game. It is a module with one object:

```js
export default {
  query: "?calm",

  async run({ page, shot, size, place }) {
    await page.find("Light the lantern");
    await shot("menu");
    await page.press("Light the lantern");
    await page.find("Caught");
    await shot("round");
  },
};
```

```sh
npx spawn-bridge try scenario.js
```

```text
playing on desktop
playing on phone
same     desktop, menu: 0.11 %
same     desktop, round: 0.00 %
same     phone, menu: 0.31 %
same     phone, round: 0.00 %
pictures are in …/.spawn-bridge/pictures
```

For each display there is one picture with every shot three times: the browser, the bridge, and what differs in red.

![A menu and a round in the browser, through the bridge, and the difference between the two](comparison.png)

| Field | Default | |
| --- | --- | --- |
| `run({ page, pages, shot, size, place })` | | Plays. `size` is the name of the display, `place` is `"browser"` or `"bridge"` |
| `query` | that of the settings | The end of the address in both places |
| `sizes` | desktop 1280 × 720, phone 390 × 844 | `{ name: { width, height, scale, touch } }` |
| `tolerance` | `0.02` | The share of pixels that may differ |
| `language` | `"en-US"` | What the browser asks for |
| `players` | `1` | How many people play, at most 8 |
| `refuses` | `{}` | Files that the server refuses at first, and how often: see [below](#a-server-that-refuses-files) |

`shot(name, page)` takes a picture, of the first player if you do not say. Errors on the page, and whatever it writes
with `console.error`, count as trouble.

### A game that never looks the same twice

Pictures can only be compared if both show the same moment. Give your game a word in its address that makes it hold
still, as the [example](../examples/fireflies/game/main.js) does with `?calm`: no chance, no running clock. It takes a
few lines and pays off in every test you will ever write.

### Several players

```js
export default {
  players: 2,
  async run({ pages: [ada, ben], shot, place }) {
    if (place === "browser") return; // there is nobody else in a plain browser
    await ada.press("Light the lantern");
    await ben.find("Ada");
    await shot("ben sees ada", ben);
  },
};
```

### Two versions of a game

After a change to a game that runs on Spawn already, the question is what looks different from before. Every `stand` and
`try` packs into `.spawn-bridge/stand`. Copy that folder before the change, and compare with it afterwards:

```sh
npx spawn-bridge try scenario.js
cp -r .spawn-bridge/stand .spawn-bridge/before
# … change something …
npx spawn-bridge try scenario.js --against .spawn-bridge/before
```

Both then play in the stand, side by side. Each `shot(name)` is one moment, and the picture shows it before, after, and
what differs. `place` is `"bridge"` in both. This also works for a new version of the bridge.

### A server that refuses files

Now and then a server answers with an error, and Spawn's does so mostly right after an update. Does your game go on?

```js
export default {
  refuses: { "levels/1.json": 2, "game/main.js": 1 },
  async run({ page }) {
    await page.find("Level 1");
  },
};
```

The first two times the file is answered with the error 400, and the script once. Then both arrive. Names are those of
your game. Through the bridge it is the first piece of the file that is refused. The bridge asks again by itself, a
browser does not: there it is your game that has to. `page.refuse()` does the same in the middle of a scenario.

### In automated checks

`try` ends with the exit code 1 if anything is wrong. [This project's own workflow](../.github/workflows/checks.yml)
runs the example on every change. Machines without a graphics card are fine, because nothing here needs one.

Compare the browser with the bridge **on the same machine**, as `try` does. Pictures that were taken on another computer
differ in every letter.

## The browser driver

For tests of your own, with Node's test runner or any other:

```js
import { Browser } from "spawn-bridge/testing";

const browser = await Browser.open();
try {
  const page = await browser.page({ width: 390, height: 844, scale: 2, touch: true });
  await page.goto("http://localhost:4173/");
  await page.press("Start");
  await page.key("KeyW", 500);
  await page.screenshot("after-start.png");
  if (page.errors.length > 0) throw new Error(page.errors.join("\n"));
} finally {
  await browser.close();
}
```

It takes the first of Edge, Chrome and Chromium that it finds. `BROWSER_PATH` names another one. Every browser begins
with an empty profile, which is deleted in the end, so it never touches your own.

### `Browser`

| | |
| --- | --- |
| `Browser.open({ isShown, language, flags })` | Starts one. `isShown` opens a window, `flags` go to its command line |
| `browser.page({ width, height, scale, touch })` | Opens a page |
| `browser.close()` | Ends it |

### `Page`

| | |
| --- | --- |
| `goto(address)` | Goes there, and waits until it is loaded |
| `find(words, patience)` | Waits for an element that says this, and returns its middle `[x, y]`. `"css=…"` takes a selector |
| `says(words)` | Whether the page says this right now |
| `press(place, duration)` | Presses words, a selector or `[x, y]`: with a finger if the page has `touch`, else with the mouse |
| `drag(from, to, duration)` | Drags |
| `point(place)` | Moves the mouse |
| `wheel(place, deltaY)` | Turns the wheel |
| `key(code, duration)` | Holds a key, by its `code` |
| `type(text)` | Writes into what has the focus |
| `wait(milliseconds)` | Waits |
| `until(script, patience)` | Waits until a script on the page returns something true |
| `evaluate(script, { frame })` | Runs a script on the page, or in a frame from another address |
| `refuse(part, { times, status })` | Answers requests with `part` in the address with an error (400) a few times (2), then lets them through |
| `resize({ width, height, scale })` | Changes the display |
| `screenshot(file)` | Returns a PNG, and writes it if you name a file |
| `errors`, `messages` | What went wrong, and what else was written to the console |
| `frames` | Addresses of frames that come from elsewhere |
| `close()` | Closes it |

`find` works on ordinary pages and in the stand. On Spawn itself there are no elements to find, so give places as
`[x, y]` there.

### Looking into a packed game

In the stand, the game's own `document` can be reached through the bridge:

```js
const score = await page.evaluate(`
  import("/bridge/page/browser/window.js").then(({ window }) => window.document.querySelector("#score").textContent)
`);
```

### Pictures

| | |
| --- | --- |
| `compare(page, before, after, { noise })` | Returns the `share` of pixels that differ, and a `picture` with them in red |
| `sheet(page, pictures, { across, width })` | Lays `{ png, label }` out in rows, as one PNG |

Both use a `page` to paint on. Any page will do.

### Servers

| | |
| --- | --- |
| `serveFolder(folder, port)` | Serves files |
| `serveStand(folder, port)` | Serves a packed game in the stand |

Both return `{ address, close() }`. The port 0 takes a free one, so several tests can run at the same time.

## The card

For those who write a [renderer](webgpu.md) in the form of Spawn's engine: files that export `buffers`, `textures`,
`passes`, `vertexCount` and `shader`. The card runs the same files on an ordinary page with WebGPU.

```sh
npx spawn-bridge card files.js            # draws them, and says how long each pass takes
npx spawn-bridge card files.js --check    # only looks for what Spawn refuses, without a graphics card
npx spawn-bridge card                     # serves a page of your own beside the card
```

`files.js` is a module of yours. The passes run in the order in which it names them:

```js
import * as light from "./light.js";
import * as show from "./show.js";

export const files = { "light.js": light, "show.js": show };
```

On a page of your own, for example in a test:

```js
const { openCard } = await import("/spawn-bridge/testing/card/open.js");
const card = await openCard({ size: [1280, 720], load: async () => (await import("/files.js")).files });
await card.paced(now, dt);                   // one picture. `now` and `dt` are seconds
const { bytes } = await card.picture();      // or picture("myTexture")
```

| | |
| --- | --- |
| `openCard({ canvas, size, load })` | Without a `canvas` the picture stays on the card. `gpu`, `on` and `canvas` are there before `load()` |
| `frame(now, dt)` | Draws one picture |
| `paced(now, dt, { rests })` | The same in short strips, with a rest after each, for a computer that somebody is working at |
| `picture(name, layer)` | What the display or a texture holds: `{ width, height, format, bytes }` |
| `times`, `longest`, `longestOf` | Milliseconds for each pass, and for the longest piece of work |
| `errors`, `backward()` | What the browser has refused, and passes that read what only a later one writes |

`--check`, or `fits(files)` from `spawn-bridge/testing`, finds a name that is declared twice, a shader with more than 8
storage buffers, targets with more than 32 bytes for a pixel, passes that wait for each other in a circle, and textures
that Spawn cannot bind. Spawn itself leaves such a pass out and says little.

It imitates only what a renderer declares by itself. Spawn's own cameras, lights and things are not there, and
`fn vertex` gets no thing. Whether Spawn draws the same can only be seen in a private preview.

Without a graphics card the processor can do its work: slowly, but enough for small pictures in automated checks. See
[the test of the card](../test/browser/card.test.js), which opens the browser with
`["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"]`.

## Rendering, and tests that need a graphics card

Some advice from games that draw with WebGPU:

- Test on your own computer first. Machines for automated checks usually have no graphics card, and a software renderer
  gives other pictures and takes minutes.
- `Browser.open({ flags: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] })` helps where WebGPU is not on.
- Wait for something the game says, not for a number of seconds. Shaders take as long as they take.
- Keep tests of rules apart from tests of pictures. The first run anywhere, in a second.
- Do not play public rooms with a script. Use a private preview, which nobody else sees.
