# Compatibility

What of a browser is there. If something is missing from these tables, assume that it does not work, and try it in the
[stand](testing.md#the-stand).

## What a game can draw with

| | |
| --- | --- |
| HTML and CSS | yes, as below |
| `<canvas>` with `getContext("2d")` | yes. The browser's own, through an `OffscreenCanvas` |
| `<canvas>` with `getContext("webgpu")` | recorded only: see [WebGPU](webgpu.md) |
| Three.js | yes, with the bridge's renderer in place of `WebGLRenderer`: see [Three.js](three.md) |
| `<canvas>` with `webgl`, `webgl2` or `bitmaprenderer` | no: `getContext` returns `null` |
| WebAssembly | yes |

**All canvases lie behind the page.** Spawn draws one picture behind all boxes, and the bridge paints every canvas of
the page onto it. So a canvas cannot cover text or a box, and what a canvas is in cannot clip it. For most games, which
have one canvas with an interface on top, that is what they want anyway. Behind transparent canvases only the plain
colour of the page is painted, no gradient or picture.

## HTML

| | |
| --- | --- |
| Text and structure: `div`, `span`, `p`, `h1` to `h6`, `ul`, `ol`, `section`, … | yes |
| `button`, `label` | yes |
| `input` for text, `textarea` | yes, one line for `input` |
| `input type="range"`, `input type="checkbox"` | yes |
| `img` | yes: PNG, JPEG, WebP, SVG and whatever else the browser reads |
| inline `svg` | yes, as one picture. CSS works in it, events on its parts do not |
| `audio`, `new Audio()` | from the beginning, `loop` and `volume`. No `controls`, no seeking |
| `table` | as rows of equal columns |
| `template` | yes |
| `select`, `input type="radio"`, `dialog`, `details` that open, `video`, `iframe` | no |

Several spaces and line breaks, implied end tags and entities are read as in browsers.

## CSS

| | |
| --- | --- |
| Selectors | names, classes, ids, attributes (`=`, `~=`, `^=`, `$=`, `*=`), all combinators, `:is` `:where` `:not` `:has`, `:nth-child` and relatives, `:hover` `:active` `:focus` `:focus-visible` `:focus-within`, `:disabled` `:enabled` `:checked` `:empty` `:root` |
| Pseudo-elements | `::before`, `::after`, `::placeholder` |
| Cascade | specificity, order, `!important`, inheritance, variables with `var()` and `@property` |
| Values | `calc`, `min`, `max`, `clamp`, `px` `em` `rem` `%` `vw` `vh` `vmin` `vmax` and their `d`, `s` and `l` forms, `ch`, container units |
| Layout | block and inline, flex, grid with areas and `subgrid`, `position` absolute, fixed and relative, `aspect-ratio`, `gap`, `overflow` |
| Look | backgrounds with gradients and pictures, borders, corners, shadows, `outline`, `opacity`, `filter`, `clip-path`, `transform`, `z-index` |
| Text | `@font-face`, sizes, weights, spacing, `text-overflow`, `text-wrap: balance`, `text-shadow`, counters |
| Motion | `transition`, `@keyframes`, `element.animate()` |
| Conditions | `@media`, `@container` |
| Display edges | `env(safe-area-inset-…)`, and `--rail`, the width of Spawn's buttons at the right edge of phones |

Good to know:

- `@supports` and `@layer`: the rules inside always count, and layers have no order.
- **Containers are taken for as large as the display**, in `@container` and in container units.
- `position: sticky` and `float` are not there.
- A rule with a selector the bridge does not know is left out, and the console says which.
- `<link>` and `<style>` are read when the game is packed. Style sheets that scripts add later do nothing. Changing
  `element.style` and classes works, of course.

### Known differences in looks

- **Fonts.** Names of fonts that the system brings, such as Georgia or Arial, become fonts that Spawn has. Bring your
  own with `@font-face` if it matters.
- Sliders have no filled part, and tick boxes are drawn in the browser's usual blue.
- Controls in the middle of a line of text sit a few pixels off.
- Table columns are all equally wide. Use a grid for better ones, or the setting `styles`.
- An `outline` lies above an `::after` of the same element.

## The document

Finding, making and changing elements works as usual: `getElementById`, `querySelector(All)`, `createElement`,
`append`, `before`, `replaceWith`, `remove`, `cloneNode`, `innerHTML`, `insertAdjacentHTML`, `textContent`, `classList`,
`dataset`, `attributes`, `hidden`, `style`, `closest`, `matches`, `focus`, `click`, `addEventListener`,
`dispatchEvent`, `getBoundingClientRect`, `offsetWidth` and relatives, `scrollTop`, `scrollIntoView`, `getComputedStyle`.

**Measuring looks at the last frame.** A browser works out the layout anew when you ask for a size right after changing
something. Here the answer is what was drawn last. Ask again in the next `requestAnimationFrame`.

Not there: `MutationObserver`, `ResizeObserver`, `IntersectionObserver`, `Range`, selections, shadow DOM, custom
elements.

## The window

| | |
| --- | --- |
| `requestAnimationFrame`, `setTimeout`, `setInterval`, `queueMicrotask`, `performance.now()` | yes |
| `innerWidth`, `innerHeight`, `devicePixelRatio`, `matchMedia`, the event `resize` | yes |
| `location.search`, `location.reload()` | yes. The rest of the address means nothing |
| `navigator.language`, `getGamepads`, `maxTouchPoints`, `platform` | yes. `vibrate` does nothing |
| `navigator.userAgent` | made up from the platform: it has `iPhone`, `iPad`, `Android` and `Mobile` where they belong. See [`window.device`](input.md#which-device-it-is) |
| `document.hidden`, `visibilitychange` | yes |
| `fetch`, `Request`, `Response`, `Blob`, `URLSearchParams` | as told in [Files](files.md) |
| `createImageBitmap`, `Image` | yes |
| `AudioContext` | the browser's own, with `createScriptProcessor` as [below](#sound). No `AudioWorklet` |
| `fullscreen`, pointer lock | yes: see [Input](input.md#filling-the-display-and-catching-the-mouse) |
| `alert`, `confirm`, `prompt`, `history`, `open` | no |
| `Worker` | with `{ type: "module" }`, and only as [described here](packer.md#workers) |
| `WebSocket`, `XMLHttpRequest`, `indexedDB`, `FileReader` | no |

Whatever is not about a page, such as `Map`, `Intl`, `TextDecoder` or `Uint8Array`, comes from Spawn's engine.

Scripts of a game do not see the window as their global scope. `window.score = 1` works, and `window.score` reads it,
but plain `score` does not find it. Modules rarely do that.

### Storage

`localStorage` is kept by Spawn for each player, on all of their devices. `sessionStorage` lasts as long as the page is
open.

- Everything together is written with every change, so store little and rarely: settings and progress, not a world, and
  not in every frame.
- Values are there before your game starts.
- Nobody else in the room receives them. See [Files](files.md#who-receives-it).
- The game may be open twice. The bridge keeps names apart that are changed in different windows. For the same name, the
  last one wins.
- What players have stored on your own site does not come along to Spawn.

### Sound

`AudioContext` is the one of the browser. Players hear it after their first press, as everywhere.

Emulators, synthesizers and many programs in WebAssembly make their sound themselves, block by block. That works with
`context.createScriptProcessor(size, inputs, outputs)`, whether they set `onaudioprocess` or listen for `audioprocess`.
SDL in Emscripten uses it by itself.

- The game is asked for sound once in a frame, for as much as is missing to 0.06 seconds ahead. After a frame that took
  too long it is up to 0.2 seconds, and slowly less again.
- `inputBuffer` is always silent, so effects and microphones do not work this way.
- While the page is hidden there are no frames, and so no sound either. Browsers would go on.
- `AudioWorklet` is not supported. We have not tried whether Spawn lets a game load one.

A game on Spawn plays its sound in blocks like these. The method itself has only been tried in the stand.

### Time

`performance.now()` and the time that `requestAnimationFrame` hands over are the page's own clock, which stands still
while the engine is busy. For the time of day, use `Date`.

### Random numbers

In Spawn's engine `Math.random()` gives the same numbers on every device. That would surprise a game, so the packer
puts real chance in its place.
