// 페이지마다 공유 그림(1200x630 PNG)을 그린다. 화면에 쓰는 시계 숫자를 그대로 크게 찍는다.
import { deflateSync } from 'node:zlib';
import { BAR, SEG, clock } from './app.js';

const W = 1200, H = 630;
const COLORS = [[255, 182, 56], [20, 17, 11], [240, 165, 41], [213, 221, 216], [163, 33, 27], [255, 246, 227]];
const [BULB, GLASS, DIM, ENAMEL, RED, PAPER] = COLORS.keys();

// "M3 2h14l-3 3H6z" 같은 짧은 경로를 꼭짓점 목록으로 바꾼다.
function points(path) {
  const out = []; let x = 0, y = 0;
  for (const [, op, args] of path.matchAll(/([MhvHVlLz])([^MhvHVlLz]*)/g)) {
    const [a, b] = (args.match(/-?[\d.]+/g) || []).map(Number);
    if (op === 'M' || op === 'L') [x, y] = [a, b]; else if (op === 'h') x += a; else if (op === 'v') y += a; else if (op === 'H') x = a; else if (op === 'V') y = a; else if (op === 'l') { x += a; y += b; } else continue;
    out.push([x, y]);
  }
  return out;
}

const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, body) => { const b = Buffer.alloc(body.length + 12); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, body.length + 8)), body.length + 8); return b; };

export function drawOg(verdict, seconds) {
  const px = new Uint8Array((W + 1) * H), bg = { ok: BULB, move: ENAMEL, no: RED, check: ENAMEL, mix: GLASS }[verdict];
  const put = (x, y, w, h, c) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) px.fill(c, j * (W + 1) + 1 + Math.max(0, x), j * (W + 1) + 1 + Math.min(W, x + w)); };
  const poly = (pts, c) => { // 가로줄마다 안쪽을 채운다
    for (let y = Math.floor(Math.min(...pts.map((p) => p[1]))); y <= Math.max(...pts.map((p) => p[1])); y++) {
      const cuts = pts.flatMap(([x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length], m = y + .5; return (y1 <= m) !== (y2 <= m) ? [x1 + ((m - y1) * (x2 - x1)) / (y2 - y1)] : []; }).sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) put(Math.round(cuts[i]), y, Math.round(cuts[i + 1]) - Math.round(cuts[i]), 1, c);
    }
  };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); put(cx - w, cy + y, w * 2, 1, c); } };
  put(0, 0, W, H, bg);
  if (seconds) {
    const text = clock(seconds), k = 13, wide = (text.length * 22 - 12) * k, top = (H - 36 * k) / 2; let x = (W - wide) / 2;
    for (const c of text) {
      if (c === ':') { put(x + 2 * k, top + 10 * k, 4 * k, 4 * k, GLASS); put(x + 2 * k, top + 23 * k, 4 * k, 4 * k, GLASS); x += 10 * k; continue; }
      for (const [name, d] of Object.entries(BAR)) if (SEG[c].includes(name) || bg === BULB) poly(points(d).map(([a, b]) => [x + a * k, top + b * k]), SEG[c].includes(name) ? GLASS : DIM);
      x += 22 * k;
    }
  } else if (verdict === 'no') { disc(600, 315, 210, PAPER); disc(600, 315, 160, RED); poly([[470, 220], [505, 185], [730, 410], [695, 445]], PAPER); }
  else { // 용기 두 개: 확인이 필요하거나 용기마다 다른 이름
    const ink = bg === GLASS ? BULB : GLASS; poly([[330, 170], [610, 170], [570, 460], [370, 460]], ink); poly([[670, 250], [870, 250], [870, 460], [670, 460]], ink); put(370, 230, 200, 26, bg); put(700, 300, 140, 26, bg);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 3, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(COLORS.flat())), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}
