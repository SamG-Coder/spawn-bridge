// Compares pictures and lays them out on sheets. The browser does the work, so nothing has to be installed for it.

/** Differences of a colour channel up to this are noise: edges of letters are drawn a little differently each time. */
const NOISE = 24;

const addressOf = (png) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

/**
 * Compares two pictures. Returns the `share` of pixels that differ, from 0 to 1, and a `picture` as PNG in which those
 * are red. `noise` is by how much a colour channel may differ, from 0 to 255.
 */
export async function compare(page, before, after, { noise = NOISE } = {}) {
  const details = JSON.stringify([addressOf(before), addressOf(after), noise]);
  const { share, address } = await page.evaluate(`(${compareOnPage})(...${details})`);
  return { share, picture: Buffer.from(address.split(",")[1], "base64") };
}

/** Lays pictures out beside each other. `pictures` are `{ png, label }`, and `across` says how many are in a row. */
export async function sheet(page, pictures, { across = 2, width = 640 } = {}) {
  const items = pictures.map(({ png, label }) => ({ address: addressOf(png), label }));
  const address = await page.evaluate(`(${sheetOnPage})(...${JSON.stringify([items, across, width])})`);
  return Buffer.from(address.split(",")[1], "base64");
}

/** Turns a picture of any kind that browsers know, such as JPEG, into a PNG with the same colours. */
export async function pngOf(page, bytes) {
  const letters = JSON.stringify(Buffer.from(bytes).toString("base64"));
  const address = await page.evaluate(`(${pngOnPage})(${letters})`);
  return Buffer.from(address.split(",")[1], "base64");
}

// These run on a page, so they must not use anything from around them.

async function compareOnPage(before, after, noise) {
  const load = async (address) => {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    return picture;
  };
  const pictures = await Promise.all([before, after].map(load));
  const width = Math.max(...pictures.map((picture) => picture.width));
  const height = Math.max(...pictures.map((picture) => picture.height));
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const [first, second] = pictures.map((picture) => {
    pen.clearRect(0, 0, width, height);
    pen.drawImage(picture, 0, 0);
    return pen.getImageData(0, 0, width, height);
  });
  let count = 0;
  for (let at = 0; at < first.data.length; at += 4) {
    const difference = (channel) => Math.abs(first.data[at + channel] - second.data[at + channel]);
    const differs = [0, 1, 2, 3].some((channel) => difference(channel) > noise);
    if (differs) count += 1;
    // What is the same stays to be seen, but pale.
    const pale = 192 + (first.data[at] + first.data[at + 1] + first.data[at + 2]) / 12;
    second.data.set(differs ? [220, 0, 0, 255] : [pale, pale, pale, 255], at);
  }
  pen.putImageData(second, 0, 0);
  return { share: count / (width * height), address: canvas.toDataURL("image/png") };
}

async function sheetOnPage(items, across, width) {
  const [GAP, LINE] = [16, 28];
  const pictures = await Promise.all(
    items.map(async ({ address }) => {
      const picture = new Image();
      picture.src = address;
      await picture.decode();
      return picture;
    }),
  );
  const heights = pictures.map((picture) => Math.round((picture.height * width) / picture.width));
  const rows = [];
  for (let at = 0; at < items.length; at += across) rows.push(Math.max(...heights.slice(at, at + across)));
  const canvas = document.createElement("canvas");
  canvas.width = across * (width + GAP) + GAP;
  canvas.height = rows.reduce((sum, height) => sum + height + LINE + GAP, GAP);
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#1c1f24";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = "#ffffff";
  pen.font = "16px sans-serif";
  items.forEach(({ label }, index) => {
    const [column, row] = [index % across, Math.floor(index / across)];
    const x = GAP + column * (width + GAP);
    const y = GAP + rows.slice(0, row).reduce((sum, height) => sum + height + LINE + GAP, 0);
    pen.fillText(label, x, y + 18);
    pen.drawImage(pictures[index], x, y + LINE, width, heights[index]);
  });
  return canvas.toDataURL("image/png");
}

async function pngOnPage(letters) {
  const bytes = Uint8Array.from(atob(letters), (letter) => letter.charCodeAt(0));
  const picture = await createImageBitmap(new Blob([bytes]), { colorSpaceConversion: "none" });
  const { width, height } = picture;
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d").drawImage(picture, 0, 0);
  return canvas.toDataURL("image/png");
}
