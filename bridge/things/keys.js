// Every key and mouse button that a game may listen to. The property lies on the thing of whoever plays.
//
// The page hears of presses by itself (see `../page/input/heard.js`). This claims them for the game, so that the
// browser does nothing of its own with them, like scrolling. Tab and F3 belong to Spawn.

/** Keys, by the `code` of a `KeyboardEvent`. */
const KEYS = [
  ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => "Key" + letter),
  ...[..."0123456789"].map((digit) => "Digit" + digit),
  ...[..."0123456789"].map((digit) => "Numpad" + digit),
  ...["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
  ...["Space", "Enter", "NumpadEnter", "Escape", "Backspace", "Delete", "Home", "End", "PageUp", "PageDown"],
  ...["ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft"],
  ...["Comma", "Period", "Slash", "Backslash", "Semicolon", "Quote", "BracketLeft", "BracketRight"],
  ...["Minus", "Equal", "Backquote", "NumpadAdd", "NumpadSubtract"],
];

/** Mouse buttons, in the order of `MouseEvent.button`. */
const BUTTONS = ["Mouse0", "Mouse1", "Mouse2"];

const all = [...KEYS, ...BUTTONS];
export const schema = Object.fromEntries(all.map((name) => [name, "button"]));
export const starts = Object.fromEntries(all.map((name) => [name, name]));
