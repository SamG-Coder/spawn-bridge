# Input

Listen as you would in a browser. The bridge sends the same events to the same elements, and they go down and up the
tree in the same way.

## Mouse and touch

`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `mousedown`, `mousemove`, `mouseup`, `click`, `dblclick`,
`contextmenu`, `wheel`, and `pointerenter`, `pointerleave`, `mouseenter`, `mouseleave`.

They carry `clientX`, `clientY`, `movementX`, `movementY`, `button`, `buttons`, `pointerId`, `pointerType`,
`isPrimary`, `pressure`, `detail` and the keys that are held.

- `:hover` and `:active` follow the pointer.
- As in browsers, a finger stays with the element that it has touched first until it is lifted.
- A finger that is lifted over the button it came down on presses it, even if it has strayed on the way. Browsers send no
  `click` then. This holds for `<button>`, `<a>`, `<label>`, `<summary>` and `role="button"`; a canvas gets its clicks
  from the browser as before.
- **There are no `touchstart` and `touchmove` events.** Use pointer events, which cover the mouse as well.
- `document.elementFromPoint()` is not there. `event.target` is.

## Which device it is

Spawn hides the name of the browser, so `navigator.userAgent` is made up, and `matchMedia("(pointer: coarse)")` answers
only a moment after the start. `window.device` knows from the first line of your code on:

| `device.` | |
| --- | --- |
| `kind` | `"phone"`, `"tablet"` or `"computer"` |
| `maker` | `"apple"`, `"android"`, `"windows"`, `"linux"` or `"unknown"` |
| `isHandheld` | whether it is a phone or a tablet |
| `fingers` | how many fingers the display can feel. Many computers can as well |
| `isApp` | whether it runs as an installed app instead of in a tab. The answer comes a moment after the start |

An iPad calls itself a Mac, and is told apart by its fingers. There is no way to find out whether the page is in Spawn's
own app for phones. In a plain browser there is no `window.device`: write `window.device?.isHandheld`.

## Lists that scroll

An element with `overflow: auto` or `scroll` moves with the wheel and under a finger. When a finger begins to move a
list, whatever it had touched gets a `pointercancel` and no `click`, as in browsers. A list does not glide on when the
finger is lifted.

## Keyboard

`keydown` and `keyup` with `code`, `key` and `repeat`. They go to the element that has the focus, and to the `<body>`
if none has.

- Enter and the space bar press a button that has the focus.
- Tab and F3 belong to Spawn. Do not use them for your game.
- Keys that Spawn's own page or the browser take never arrive.

## Fields

`<input>` for text, and `<textarea>`, are real fields of the browser that lie over the page, so phones show their
keyboard. `input` and `change` events, `value`, `maxlength` and `placeholder` work. Keys that go into a field are not
sent to the game.

`<input type="range">` and `<input type="checkbox">` work with the mouse, with fingers and through their `<label>`.
Other types are treated as text. There is no `<select>` and no `type="radio"`: use buttons.

## Gamepads

`navigator.getGamepads()` works as in browsers, also with rumble where the browser has it. There are no
`gamepadconnected` events: ask in every frame.

## Filling the display, and catching the mouse

`element.requestFullscreen()`, `document.exitFullscreen()`, `document.fullscreenElement`,
`element.requestPointerLock()`, `document.exitPointerLock()` and `document.pointerLockElement` work.

Browsers allow the first two only while a press is being handled. The bridge hands every event on at once, so this
works from a `click` listener. It does not work after an `await`.

Spawn's page can end both at any time. Listen to `fullscreenchange` and `pointerlockchange`, or look at the properties.

## Phones

Everything above works with fingers. Some advice that is true for every game on a phone:

- Games on Spawn are played upright and sideways. `@media (max-aspect-ratio: 1/1)` tells which.
- `env(safe-area-inset-top)` and its siblings know about notches.
- Try it at 390 × 844. The [testing tools](testing.md) do so by default.
