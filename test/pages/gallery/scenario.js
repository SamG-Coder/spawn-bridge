export default {
  sizes: { desktop: { width: 1280, height: 720 } },

  async run({ page, shot }) {
    await page.find("Pressed 0");
    await page.wait(500);
    await shot("gallery");
  },
};
