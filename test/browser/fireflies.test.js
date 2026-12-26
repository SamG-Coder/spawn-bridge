// The example, from the packer to two players in one room.

import assert from "node:assert/strict";
import { test } from "node:test";
import { stand } from "./helpers.js";

const START = "Light the lantern";

test("fireflies", async (t) => {
  const { open } = await stand(t, "examples/fireflies", START);
  const [ada, ben] = await Promise.all([open({}, "?player=Ada"), open({}, "?player=Ben")]);

  const people = (page) =>
    page.evaluate(`import("/bridge/net/room.js").then(({ together }) =>
      together.people().map(({ id, name }) => [name, id === together.me(), Boolean(together.look(id))]))`);

  await t.test("both see each other, in the same order", async () => {
    await ada.wait(500);
    const [first, second] = await Promise.all([people(ada), people(ben)]);
    assert.deepEqual(first.map(([name]) => name).sort(), ["Ada", "Ben"]);
    assert.deepEqual(first.map(([name]) => name), second.map(([name]) => name));
    assert.deepEqual(first.find(([, isMe]) => isMe)[0], "Ada");
  });

  await t.test("a lantern shines for the others", async () => {
    await ada.press(START);
    await ada.press([200, 200]);
    await ben.wait(300);
    const [, , shines] = (await people(ben)).find(([name]) => name === "Ada");
    assert.equal(shines, true);
  });

  await t.test("results get onto the board", async () => {
    await ada.key("Escape");
    await ada.find("1. Ada");
  });

  await t.test("whoever leaves is gone", async () => {
    await ada.close();
    await ben.wait(1000);
    assert.deepEqual((await people(ben)).map(([name]) => name), ["Ben"]);
  });

  assert.deepEqual(ben.errors, []);
});
