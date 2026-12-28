// Zip archives with a single file. The same bytes always make the same archive, whenever and wherever that happens.

import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

const NAME = Buffer.from("piece");
/** The first day that a zip archive can say, in its own way of writing dates. */
const DATE = 0x21;
const DEFLATE = 8;
const VERSION = 20;

/** What both the head of the file and its entry in the directory say. */
function facts(bytes, packed) {
  const block = Buffer.alloc(26);
  block.writeUInt16LE(VERSION, 0);
  block.writeUInt16LE(DEFLATE, 4);
  block.writeUInt16LE(DATE, 8);
  block.writeUInt32LE(crc32(bytes), 10);
  block.writeUInt32LE(packed.length, 14);
  block.writeUInt32LE(bytes.length, 18);
  block.writeUInt16LE(NAME.length, 22);
  return block;
}

export function zip(bytes) {
  const packed = deflateRawSync(bytes, { level: 9 });
  const common = facts(bytes, packed);
  const head = Buffer.concat([Buffer.from("PK\x03\x04"), common, NAME]);
  const made = Buffer.alloc(2);
  made.writeUInt16LE(VERSION);
  // Behind the common facts come the notes, the disk, the attributes and the place of the file: all of them zero.
  const entry = Buffer.concat([Buffer.from("PK\x01\x02"), made, common, Buffer.alloc(14), NAME]);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(entry.length, 12);
  end.writeUInt32LE(head.length + packed.length, 16);
  return Buffer.concat([head, packed, entry, end]);
}

/** What is in an archive that `zip` has made. The bridge has a function of its own for this, in `files/store.js`. */
export function unzip(archive) {
  const start = 30 + NAME.length;
  return inflateRawSync(archive.subarray(start, start + archive.readUInt32LE(18)));
}
