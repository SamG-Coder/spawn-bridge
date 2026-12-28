// A scenario that compares a game with an earlier version of it.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { pack } from "../../packer/pack.js";
import { readSettings } from "../../packer/settings.js";
import { play, readScenario } from "../../testing/index.js";

const GAME = fileURLToPath(new URL("../pages/letters", import.meta.url));

test("two versions of a game are compared, although a file is refused at first", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const [before, out, into] = ["before", "after", "pictures"].map((name) => path.join(folder, name));
  const settings = { ...(await readSettings(GAME)), out };
  await pack(settings);
  await pack({ ...settings, out: before });
  const scenario = await readScenario(path.join(GAME, "scenario.js"));

  const same = await play(scenario, settings, { into, against: before });
  assert.deepEqual(same, { results: [{ size: "small", name: "letters", share: 0, isGood: true }], troubles: [] });

  const script = path.join(before, "game/letters.js");
  fs.writeFileSync(script, fs.readFileSync(script, "utf8").replace("bytes`", "bytes are here by now`"));
  const { results, troubles } = await play(scenario, settings, { into, against: before });
  assert.ok(results[0].share > 0 && !results[0].isGood);
  assert.deepEqual(troubles, []);
  assert.ok(fs.statSync(path.join(into, "small.png")).size > 1000);

  // Without an earlier version it is the browser that counts, and there the page has no answer to a file that fails.
  const { troubles: lacks } = await play(scenario, settings, { into });
  assert.match(lacks.join("\n"), /^small, browser: nothing on the page says/m);
});
