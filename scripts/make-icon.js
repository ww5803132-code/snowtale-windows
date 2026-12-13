// 从 macOS .icns 提取 PNG 并合成 Windows .ico（无需图像库：icns 内多数条目本身就是 PNG 数据）
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const icnsPath = path.join(root, 'assets', 'AppIcon.icns');
const buf = fs.readFileSync(icnsPath);
if (buf.toString('ascii', 0, 4) !== 'icns') throw new Error('not an icns file');

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_SIZE_BY_TYPE = {
  icp4: 16, icp5: 32, icp6: 64, ic07: 128, ic08: 256, ic09: 512, ic10: 1024,
  ic11: 32, ic12: 64, ic13: 256, ic14: 512, // @2x 变体，像素尺寸更大
};

const found = new Map();
let off = 8;
while (off + 8 <= buf.length) {
  const type = buf.toString('ascii', off, off + 4);
  const len = buf.readUInt32BE(off + 4);
  if (len < 8 || off + len > buf.length) break;
  const data = buf.subarray(off + 8, off + len);
  const isPng = data.subarray(0, 8).equals(PNG_SIG);
  if (isPng) {
    // 用真实像素尺寸（取 IHDR）
    const px = data.readUInt32BE(16);
    found.set(type, { px, data });
  } else if (!found.has(type)) {
    console.log(`skip non-PNG chunk ${type} (${len} bytes)`);
  }
  off += len;
}

if (found.size === 0) throw new Error('no PNG chunks inside icns');

const entries = [...found.entries()].map(([type, v]) => ({ type, px: v.px, data: v.data }));
entries.sort((a, b) => a.px - b.px);
console.log('PNG entries:', entries.map((e) => `${e.type}=${e.px}px`).join(', '));

// 输出供托盘/窗口使用的 PNG（最优尺寸）
function pick(target) {
  let best = entries[0];
  for (const e of entries) if (Math.abs(e.px - target) < Math.abs(best.px - target)) best = e;
  return best;
}
fs.mkdirSync(path.join(root, 'assets', 'icons'), { recursive: true });
for (const target of [16, 32, 48, 64, 128, 256]) {
  const e = pick(target);
  fs.writeFileSync(path.join(root, 'assets', 'icons', `icon-${target}.png`), e.data);
}

// 合成 ico：Windows 要求单边 <= 256，因此只用 <=256 的条目
const icoEntries = entries.filter((e) => e.px <= 256).sort((a, b) => a.px - b.px);
const dirSize = 6 + 16 * icoEntries.length;
let offset = dirSize;
const dirParts = [];
const imgParts = [];
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(icoEntries.length, 4);
dirParts.push(icoHeader);

for (const e of icoEntries) {
  const d = Buffer.alloc(16);
  d.writeUInt8(e.px >= 256 ? 0 : e.px, 0);
  d.writeUInt8(e.px >= 256 ? 0 : e.px, 1);
  d.writeUInt8(0, 2);
  d.writeUInt8(0, 3);
  d.writeUInt16LE(1, 4);
  d.writeUInt16LE(32, 6);
  d.writeUInt32LE(e.data.length, 8);
  d.writeUInt32LE(offset, 12);
  dirParts.push(d);
  imgParts.push(e.data);
  offset += e.data.length;
}
const ico = Buffer.concat([...dirParts, ...imgParts]);
fs.writeFileSync(path.join(root, 'assets', 'icon.ico'), ico);
console.log(`wrote assets/icon.ico (${icoEntries.length} sizes, ${ico.length} bytes)`);
