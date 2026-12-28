// Spawn has two extra shaders for boxes that need more than most: one for those with a `clip-path`, and one for round
// boxes with dashed borders. It compiles each when it sees the first of them, which takes a second or two, and until
// then it paints rings whole and dashes as a line. So there is one of both from the start, too small and too pale to be
// seen. They lie in front of everything, because boxes that are covered do not count.
//
// How to lay out a grid is a small file that Spawn asks for when it sees the first one. By then the game may be loading
// everything it has, and over a slow line its first page would stay dark until the file has had its turn.

import { Box } from "./box.js";

const HIDDEN = "display:block;position:fixed;left:0;top:0;z-index:1000;opacity:0.01;pointer-events:none;";

const KINDS = [
  "width:1px;height:1px;background:#000000;clip-path:polygon(0 0,100% 0,0 100%);",
  "box-sizing:border-box;width:4px;height:4px;border:1px dashed #000000;border-radius:50%;",
  "display:grid;width:1px;height:1px;",
];

export function sendForerunners() {
  for (const kind of KINDS) new Box(HIDDEN + kind);
}
