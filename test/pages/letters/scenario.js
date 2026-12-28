// Waits for the letters, one of which the server refuses at first.

export default {
  sizes: { small: { width: 400, height: 300 } },
  tolerance: 0.0001,
  refuses: { "data/two.txt": 1 },

  async run({ page, shot }) {
    await page.find("so has the second", 5000);
    await page.find("69 of 69 bytes");
    await page.wait(200);
    await shot("letters");
  },
};
