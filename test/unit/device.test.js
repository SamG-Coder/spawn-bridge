// Tells devices apart by what Spawn says of them.

import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.matchMedia ??= () => ({ matches: false });
const { deviceOf } = await import("../../bridge/page/browser/device.js");

test("devices are told apart without the name of the browser", () => {
  const cases = [
    [["iPhone", 5, 390], "apple", "phone"],
    [["iPad", 5, 768], "apple", "tablet"],
    [["MacIntel", 5, 820], "apple", "tablet"],
    [["MacIntel", 0, 900], "apple", "computer"],
    [["Linux armv81", 5, 412], "android", "phone"],
    [["Linux aarch64", 10, 800], "android", "tablet"],
    [["Linux x86_64", 10, 900], "linux", "computer"],
    [["Win32", 10, 1080], "windows", "computer"],
    [["", 0, Infinity], "unknown", "computer"],
  ];
  for (const [told, maker, kind] of cases) assert.deepEqual(deviceOf(...told), { maker, kind }, told.join());
});
