// Writes pictures as PNG, with nothing but what Node brings.

import { crc32, deflateSync } from "node:zlib";

/** `pixels` are red, green, blue and alpha. Without `alpha` that part is left out, which makes small files smaller. */
export function png({ data, width, height }, alpha = true) {
  const size = alpha ? 4 : 3;
  const rows = Buffer.alloc(height * (width * size + 1));
  let to = 0;
  for (let y = 0; y < height; y += 1) {
    // Every row begins with its filter. 2 keeps the difference to the row above, which is smaller.
    rows[to++] = 2;
    for (let x = 0; x < width; x += 1) {
      for (let part = 0; part < size; part += 1) {
        const at = (y * width + x) * 4 + part;
        rows[to++] = data[at] - (y > 0 ? data[at - width * 4] : 0);
      }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND")]);
}

function chunk(name, data = Buffer.alloc(0)) {
  const body = Buffer.concat([Buffer.from(name, "latin1"), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
}
