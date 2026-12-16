// Draws the menu bar icons (desktop/assets/trayTemplate.png and @2x) from the logo's shapes: three rounded squares
// and a plus, on a 64-unit grid like ui/public/icon.svg. macOS "template" images use only alpha (black + alpha):
// the system tints them for light and dark menu bars. Run: node desktop/scripts/tray-icons.mjs
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets");

// Shapes in logo units. Squares: x, y, size, radius, alpha. Plus: centre and arm length, stroke width.
const squares = [
  [14, 14, 16, 4, 1],
  [34, 14, 16, 4, 0.55],
  [14, 34, 16, 4, 0.55],
];
const plus = { cx: 42, cy: 42, arm: 6, w: 4 };
const VIEW = { x: 11, y: 11, size: 42 }; // crop around the glyphs

function inRoundRect(x, y, [rx, ry, s, r]) {
  const dx = Math.max(rx + r - x, 0, x - (rx + s - r));
  const dy = Math.max(ry + r - y, 0, y - (ry + s - r));
  return x >= rx && x <= rx + s && y >= ry && y <= ry + s && dx * dx + dy * dy <= r * r;
}
function inCapsule(x, y, ax, ay, bx, by, r) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  const px = ax + t * vx - x, py = ay + t * vy - y;
  return px * px + py * py <= r * r;
}
function alphaAt(x, y) {
  const { cx, cy, arm, w } = plus;
  if (inCapsule(x, y, cx, cy - arm, cx, cy + arm, w / 2) || inCapsule(x, y, cx - arm, cy, cx + arm, cy, w / 2)) return 1;
  for (const s of squares) if (inRoundRect(x, y, s)) return s[4];
  return 0;
}

function render(px) {
  const SS = 4; // 4×4 supersampling for smooth edges
  const rgba = Buffer.alloc(px * px * 4);
  for (let j = 0; j < px; j++)
    for (let i = 0; i < px; i++) {
      let a = 0;
      for (let sj = 0; sj < SS; sj++)
        for (let si = 0; si < SS; si++) a += alphaAt(VIEW.x + ((i + (si + 0.5) / SS) / px) * VIEW.size, VIEW.y + ((j + (sj + 0.5) / SS) / px) * VIEW.size);
      rgba[(j * px + i) * 4 + 3] = Math.round((a / (SS * SS)) * 255);
    }
  return png(px, px, rgba);
}

// ---- minimal PNG encoder (RGBA, 8-bit) ----
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

writeFileSync(path.join(OUT, "trayTemplate.png"), render(18));
writeFileSync(path.join(OUT, "trayTemplate@2x.png"), render(36));
console.log(`wrote ${OUT}/trayTemplate.png and @2x`);
