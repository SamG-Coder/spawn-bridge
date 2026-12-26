// What `spawn-bridge try` plays: the menu, a round, and the menu again.

export default {
  /** The game stands still, so that every fly is in the same place in both pictures. */
  query: "?calm",

  async run({ page, shot }) {
    await page.find("Light the lantern");
    await page.wait(400);
    await shot("menu");
    await page.press("Light the lantern");
    await page.find("Caught");
    await page.wait(400);
    await shot("round");
    await page.press([page.width / 2, page.height / 2]);
    await page.key("Escape");
    await page.find("Your best");
  },
};
