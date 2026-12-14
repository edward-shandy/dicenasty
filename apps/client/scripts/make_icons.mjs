// Draws the app icon (a cream die showing three, red pip in the middle, on lagoon teal) as PNGs and an .ico.
// Pure Node, the same approach as Chef Intern: shapes are tested per pixel with 4x4 supersampling and written with zlib.
//
// Usage: node apps/client/scripts/make_icons.mjs

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SEA = [11, 109, 143];
const SEA_DEEP = [8, 82, 112];
const CREAM = [255, 246, 226];
const GOLD = [224, 169, 59];
const INK = [29, 43, 79];
const RED = [227, 0, 27];

const inRound = (x, y, x0, y0, x1, y1, r) => {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return Math.hypot(x - cx, y - cy) <= r && x >= x0 && x <= x1 && y >= y0 && y <= y1;
};

// The design on a 1 x 1 square; returns the colour at (x, y), or null for the transparent corners.
function colourAt(x, y, rounded) {
  if (rounded && !inRound(x, y, 0, 0, 1, 1, 0.22)) return null;
  const pips = [
    [0.355, 0.355, INK],
    [0.5, 0.5, RED],
    [0.645, 0.645, INK],
  ];
  for (const [px, py, colour] of pips) if (Math.hypot(x - px, y - py) <= 0.068) return colour;
  if (inRound(x, y, 0.2, 0.2, 0.8, 0.8, 0.13)) return CREAM;
  if (inRound(x, y, 0.16, 0.16, 0.84, 0.84, 0.16)) return GOLD;
  // A darker band under the die reads as its shadow on the water.
  if (inRound(x, y, 0.18, 0.24, 0.86, 0.9, 0.16)) return SEA_DEEP;
  return SEA;
}

function png(size, rounded) {
  const samples = 4;
  const rows = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let px = 0; px < size; px++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const colour = colourAt((px + (sx + 0.5) / samples) / size, (py + (sy + 0.5) / samples) / size, rounded);
          if (!colour) continue;
          r += colour[0];
          g += colour[1];
          b += colour[2];
          a += 1;
        }
      }
      const offset = 1 + px * 4;
      row[offset] = a ? r / a : 0;
      row[offset + 1] = a ? g / a : 0;
      row[offset + 2] = a ? b / a : 0;
      row[offset + 3] = (a / (samples * samples)) * 255;
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const out = (name) => new URL(`../public/${name}`, import.meta.url);

// iOS rounds the corners itself and wants a square; the manifest icons carry their own rounding.
for (const [name, size, rounded] of [
  ['apple-touch-icon.png', 180, false],
  ['icon-192.png', 192, true],
  ['icon-512.png', 512, true],
  ['icon-maskable-512.png', 512, false],
  ['favicon-32.png', 32, true],
]) {
  writeFileSync(out(name), png(size, rounded));
  console.log(`wrote public/${name}`);
}

// favicon.ico for browsers and link-preview bots that ask for /favicon.ico directly: PNGs at 16, 32 and 48 px.
const sizes = [16, 32, 48];
const images = sizes.map((size) => png(size, true));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((size, i) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0);
  entry.writeUInt8(size, 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(images[i].length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return entry;
});
writeFileSync(out('favicon.ico'), Buffer.concat([header, ...entries, ...images]));
console.log('wrote public/favicon.ico');
