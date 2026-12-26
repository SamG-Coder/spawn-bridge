// What `spawn-bridge try` plays: the menu, a drawn bow, and the menu again.

export default {
  /** The wood stands still, and it is always the same one. */
  query: "?calm",

  async run({ page, shot }) {
    await page.find("Take up the bow");
    await page.wait(1500);
    await shot("menu");
    await page.press("Take up the bow");
    await page.wait(800);
    await shot("round");
    await page.key("Escape");
    await page.find("Shoot again");
  },
};
