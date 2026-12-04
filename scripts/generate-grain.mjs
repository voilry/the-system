/**
 * THE SYSTEM — the background grain tile.
 *
 * design.md 4.4: "The background is a vertical gradient from space-lift
 * (top) to space (bottom), with an optional very soft ember radial glow
 * behind the Core at 6 to 12% opacity, and a faint film grain at 3 to 4%
 * opacity."
 *
 * The grain is a tile of per-pixel noise. It is drawn once as a repeating
 * pattern over the background, so it has to be a square tile that can be
 * repeated without a seam. Random noise has no structure, so the edges do
 * not have to match anything: the tile is noise all the way to its border.
 *
 * The tile is white with a random alpha. The background is near black, so
 * white noise at a low opacity is the grain: it lifts the black by a level
 * or two, unevenly, the way film grain does.
 *
 * The file is generated, not drawn by hand, so it can be regenerated at any
 * time and always comes out the same:
 *
 *   node scripts/generate-grain.mjs
 *
 * The seed is fixed on purpose. A grain that changes every build would
 * make every build different for no reason.
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const SIZE = 64;
const SEED = 0x5e57ed;
/**
 * The highest alpha a pixel gets.
 *
 * The view draws the tile at 3.5%, so the tile's own alpha is what decides
 * how loud the grain is. The alpha is squared, so most pixels are almost
 * clear and a few are bright: a veil of white would lift the black
 * evenly, and grain is not even.
 */
const MAX_ALPHA = 255;

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', 'assets', 'grain.png');

/** A small deterministic generator, so the tile is always the same. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8); // eight bits a channel
  header.writeUInt8(6, 9); // truecolour with alpha
  header.writeUInt8(0, 10); // deflate
  header.writeUInt8(0, 11); // the default filter
  header.writeUInt8(0, 12); // no interlacing

  // Every row is prefixed with its filter byte. Filter 0 keeps the bytes
  // as they are; the noise is random anyway, so a cleverer filter would
  // not make the file any smaller.
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const random = mulberry32(SEED);
const pixels = Buffer.alloc(SIZE * SIZE * 4);
for (let i = 0; i < SIZE * SIZE; i += 1) {
  pixels[i * 4] = 255;
  pixels[i * 4 + 1] = 255;
  pixels[i * 4 + 2] = 255;
  pixels[i * 4 + 3] = Math.floor(random() * random() * MAX_ALPHA);
}

const png = encodePng(SIZE, SIZE, pixels);
writeFileSync(target, png);
process.stdout.write(`wrote ${target} (${SIZE}x${SIZE}, ${png.length} bytes)\n`);
