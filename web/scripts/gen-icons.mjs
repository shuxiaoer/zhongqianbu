// 生成 PWA 图标：纯 Node 实现（zlib 手写 PNG），无第三方依赖。
// 产物：public/icons/icon-192.png、icon-512.png、apple-touch-icon.png（180）。
// 设计：墨色底 + 白色圆角日历卡 + 珊瑚色「今日」高亮条。
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

// ---- 最小 PNG 编码 ----
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ---- 绘制 ----
const INK = [0x15, 0x16, 0x1a, 0xff]; // 墨色底
const CARD = [0xfa, 0xfa, 0xf8, 0xff]; // 白卡
const ACCENT = [0xe0, 0x52, 0x3c, 0xff]; // 珊瑚高亮

function insideRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r + (Math.abs(dx) + Math.abs(dy) < r ? 0 : r);
}

function draw(size, cardOut) {
  const s = size;
  const img = Buffer.alloc(s * s * 4);
  // 底
  for (let i = 0; i < s * s; i++) {
    img[i * 4] = INK[0];
    img[i * 4 + 1] = INK[1];
    img[i * 4 + 2] = INK[2];
    img[i * 4 + 3] = INK[3];
  }
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= s || y >= s) return;
    const i = (y * s + x) * 4;
    img[i] = c[0];
    img[i + 1] = c[1];
    img[i + 2] = c[2];
    img[i + 3] = c[3];
  };

  // 白色圆角日历卡
  for (let y = cardOut.y0; y <= cardOut.y1; y++) {
    for (let x = cardOut.x0; x <= cardOut.x1; x++) {
      if (insideRoundedRect(x, y, cardOut.x0, cardOut.y0, cardOut.x1, cardOut.y1, cardOut.r)) {
        set(x, y, CARD);
      }
    }
  }
  // 珊瑚「今日」条
  const barY0 = Math.round(cardOut.y0 + (cardOut.y1 - cardOut.y0) * 0.55);
  const barY1 = Math.round(barY0 + (cardOut.y1 - cardOut.y0) * 0.22);
  const barR = Math.round((barY1 - barY0) / 2);
  for (let y = barY0; y <= barY1; y++) {
    for (let x = cardOut.x0; x <= cardOut.x1; x++) {
      if (insideRoundedRect(x, y, cardOut.x0, barY0, cardOut.x1, barY1, barR)) set(x, y, ACCENT);
    }
  }
  return encodePNG(s, s, img);
}

mkdirSync(root, { recursive: true });

function proportions(size) {
  return {
    x0: Math.round(size * 0.18),
    x1: Math.round(size * 0.82),
    y0: Math.round(size * 0.27),
    y1: Math.round(size * 0.66),
    r: Math.round(size * 0.075),
  };
}

for (const s of [192, 512]) {
  writeFileSync(join(root, `icon-${s}.png`), draw(s, proportions(s)));
}
writeFileSync(join(root, "apple-touch-icon.png"), draw(180, proportions(180)));

console.log("icons written to", root);