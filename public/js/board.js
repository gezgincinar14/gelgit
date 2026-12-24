// Tahtanın yerleşimi ve baskısı. Yol, suyun arasında kıvrılan tek parça bir kıyıdır.
import { TILES, CHARACTERS } from './data.js';
import { drawArt, bandOf, INK, SEA } from './art.js';

const N = TILES.length; const GAP = 0.13; const EDGE = 0.16;
const SNAKE = Array.from({ length: N }, (_, i) => { if (i < 6) return [0, 5 - i]; const r = Math.floor((i - 6) / 3); const k = (i - 6) % 3; return [r % 2 ? 3 - k : 1 + k, r]; });

export function layout(tall, w, d) {
  const cols = tall ? 4 : 6; const rows = tall ? 6 : 4;
  const cells = SNAKE.map(([a, b]) => { const [c, r] = tall ? [a, b] : [5 - b, 3 - a]; return { c, r, x: (c - (cols - 1) / 2) * w, z: (r - (rows - 1) / 2) * d }; });
  return { cells, w, d, width: cols * w + EDGE * 2, depth: rows * d + EDGE * 2 };
}

export function paintGround(x, L, U) {
  const px = (v) => (v + L.width / 2) * U; const pz = (v) => (v + L.depth / 2) * U; const w = L.width * U; const h = L.depth * U;
  x.fillStyle = SEA; x.fillRect(0, 0, w, h);
  // Kıyı karelerin birleşimidir; yalnızca yol komşusu olan kareler birbirine karadan bağlanır
  const rect = (cx, cz, hw, hd, r) => { x.beginPath(); x.roundRect(px(cx - hw), pz(cz - hd), hw * 2 * U, hd * 2 * U, r * U); x.fill(); };
  const links = L.cells.map((c, i) => { const n = L.cells[(i + 1) % N]; return { x: (c.x + n.x) / 2, z: (c.z + n.z) / 2, dx: Math.sign(n.c - c.c), dz: Math.sign(n.r - c.r) }; });
  for (const [grow, color] of [[0.03, INK], [0, '#e6d6ad']]) {
    x.fillStyle = color; L.cells.forEach((c) => rect(c.x, c.z, L.w / 2 - GAP + grow, L.d / 2 - GAP + grow, 0.14));
    links.forEach((k) => rect(k.x, k.z, k.dx ? GAP * 1.8 : L.w * 0.26 + grow, k.dz ? GAP * 1.8 : L.d * 0.26 + grow, 0));
  }
  // Yön okları: tahtada hangi yana gidildiği hep belli
  x.fillStyle = INK; links.forEach((k) => { x.save(); x.translate(px(k.x), pz(k.z)); x.rotate(Math.atan2(k.dz, k.dx)); x.beginPath(); x.moveTo(0.1 * U, 0); x.lineTo(-0.08 * U, -0.14 * U); x.lineTo(-0.08 * U, 0.14 * U); x.fill(); x.restore(); });
}

export function paintCell(x, L, U, i, info) {
  const c = L.cells[i]; const t = TILES[i]; const land = t.d !== undefined; const owned = land && info?.owner !== null && info?.owner !== undefined;
  const w = (L.w - GAP * 2 - 0.1) * U; const h = (L.d - GAP * 2 - 0.1) * U; const x0 = (c.x + L.width / 2) * U - w / 2; const y0 = (c.z + L.depth / 2) * U - h / 2; const u = (v) => v * U; const band = u(0.5);
  const col = owned ? CHARACTERS[info.owner].color : null;
  x.save(); x.beginPath(); x.roundRect(x0, y0, w, h, u(0.09)); x.clip();
  x.fillStyle = '#fbfaf4'; x.fillRect(x0, y0, w, h);
  if (owned) { x.fillStyle = col; x.globalAlpha = 0.34; x.fillRect(x0, y0, w, h); x.globalAlpha = 1; }
  x.fillStyle = bandOf(i); x.fillRect(x0, y0, w, band);
  if (owned) { x.fillStyle = col; const e = u(0.1); x.fillRect(x0, y0 + band, e, h); x.fillRect(x0 + w - e, y0 + band, e, h); x.fillRect(x0, y0 + h - e, w, e); }
  const fit = (s, f, max) => { let k = f; do x.font = `700 ${u(k)}px Familjen`; while (x.measureText(s).width > max && (k -= 0.02) > 0.1); };
  x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#fff'; fit(t.name, 0.38, w - u(0.2)); x.fillText(t.name, x0 + u(0.12), y0 + band * 0.54);
  const free = h - band;
  if (land) {
    const s = Math.min(free * 0.56, w * 0.4); if (!info?.level) { x.globalAlpha = owned ? 0.9 : 1; drawArt(x, t.name, x0 + w - s - u(0.16), y0 + h - s - u(0.16), s); x.globalAlpha = 1; }
    x.fillStyle = INK; if (owned) { x.font = `500 ${u(0.27)}px Familjen`; x.fillText('Kira', x0 + u(0.2), y0 + band + u(0.24)); }
    fit(String(info?.price ?? t.price), 0.43, w * 0.46); x.fillText(String(info?.price ?? t.price), x0 + u(owned ? 0.2 : 0.14), y0 + band + u(owned ? 0.6 : 0.36));
  } else { const s = Math.min(free * 0.86, w * 0.6); drawArt(x, t.name, x0 + w - s - u(0.14), y0 + band + (free - s) / 2, s); }
  x.restore(); x.strokeStyle = INK; x.lineWidth = u(0.028); x.beginPath(); x.roundRect(x0, y0, w, h, u(0.09)); x.stroke();
}
