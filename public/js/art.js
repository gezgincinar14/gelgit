// Tahtanın baskısı: kare resimleri ve kıyı çizimi. Hepsi 100x100'lük kutuda düz boya ve mürekkep çizgisidir.
import { TILES, DISTRICTS } from './data.js';

export const INK = '#1f2f36'; export const SEA = '#8fbcbd';
const W = '#fbfaf4'; const R = '#c4553f'; const G = '#6f8f4a'; const Y = '#e0a63c'; const B = '#4f86a0'; const P = '#8a6aa6'; const T = '#a9764a'; const S = '#d9d3c0';
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const star = (x, y, r) => `${Array.from({ length: 10 }, (_, i) => { const a = i * 0.6283 - 1.571; const q = i % 2 ? r * 0.45 : r; return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('')}Z`;
// Her parça: [yol, boya]. Boya yoksa yalnızca çizgi.
const ART = {
  'Ağ Evi': [['M12 22C36 38 64 38 88 22L78 82C62 92 38 92 22 82Z', W], ['M31 31L40 88M50 34V89M69 31L60 88M16 44C38 56 62 56 84 44M19 63C40 73 60 73 81 63'], [ring(12, 20, 8), R], [ring(50, 33, 8), R], [ring(88, 20, 8), R]],
  Kovalı: [['M24 38C22 2 78 2 76 38'], ['M18 38H82L73 88H27Z', B], ['M18 38C18 28 82 28 82 38C82 47 18 47 18 38Z', W], ['M23 62H77']],
  Mangal: [['M30 60L20 92M70 60L80 92M50 64V84'], ['M12 42H88C86 68 68 72 50 72S14 68 12 42Z', R], ['M8 42H92'], ['M32 30C24 22 40 18 32 8M50 30C42 22 58 18 50 8M68 30C60 22 76 18 68 8']],
  Asmalı: [[ring(34, 46, 12), P], [ring(58, 46, 12), P], [ring(46, 64, 12), P], [ring(68, 64, 12), P], [ring(56, 82, 12), P], ['M50 34C52 22 50 16 58 8'], ['M50 28C28 34 16 22 14 10C32 6 48 12 50 28Z', G]],
  Şırahane: [['M22 16H78C92 40 92 62 78 88H22C8 62 8 40 22 16Z', T], ['M16 34H84M16 70H84'], ['M44 48H56V60H64V68H50'], ['M58 76C52 84 54 90 58 90S64 84 58 76Z', P]],
  Zeytinli: [['M10 84C34 74 62 52 88 14'], ['M40 66C18 66 14 50 16 42C34 40 44 50 40 66Z', G], ['M62 44C40 40 40 26 44 18C60 20 68 30 62 44Z', G], ['M60 48C80 44 90 54 92 62C76 70 64 62 60 48Z', G], ['M52 62C64 60 70 72 64 82C52 88 42 78 52 62Z', '#55643a']],
  Tuzla: [['M8 84L38 26C42 18 50 18 54 26L70 58L74 52C77 47 81 47 84 52L94 84Z', W], ['M30 52L40 60L52 48L62 60'], ['M4 84H96'], ['M20 12L24 20M12 24L20 26M80 24L86 18']],
  Köpüklü: [['M4 62C22 62 22 18 54 18C78 18 84 40 70 50C64 40 50 44 52 56C54 72 80 74 96 66V90H4Z', B], ['M4 78C20 70 34 86 52 78S82 86 96 78'], [ring(82, 20, 6), W], [ring(92, 36, 4), W]],
  Sedefli: [['M50 88C40 88 36 82 36 82C8 66 6 40 16 28C30 8 70 8 84 28C94 40 92 66 64 82C64 82 60 88 50 88Z', '#e8b9a6'], ['M46 82L22 28M48 82L38 16M52 82L62 16M54 82L78 28']],
  Fırıldak: [['M50 46V96'], ['M50 44L50 8L78 22Z', P], ['M50 44L86 44L72 72Z', Y], ['M50 44L50 80L22 66Z', P], ['M50 44L14 44L28 16Z', Y], [ring(50, 44, 6), W]],
  Uçurtma: [['M56 6L86 36L46 66L26 28Z', P], ['M56 6L46 66M26 28L86 36'], ['M46 66C30 72 44 82 28 84S24 96 10 94'], ['M34 72L30 82L42 80Z', Y], ['M22 82L16 92L28 92Z', Y]],
  Uğultu: [['M8 36H60C80 36 80 12 64 12C54 12 52 24 60 26'], ['M4 54H78C98 54 96 80 80 78C70 76 72 64 80 64'], ['M16 72H50C64 72 62 92 50 90C44 88 44 80 50 80']],
  Yelkenci: [['M50 8V72'], ['M54 12C78 28 84 48 84 62H54Z', W], ['M46 22C28 36 20 50 18 62H46Z', Y], ['M8 72H92C88 88 76 92 66 92H32C20 92 12 86 8 72Z', T]],
  Halatlı: [['M14 60C14 38 86 38 86 60V72C86 94 14 94 14 72Z', S], ['M14 60C14 80 86 80 86 60M14 66C14 86 86 86 86 66'], ['M34 60C34 52 66 52 66 60S34 68 34 60Z', T], ['M66 58C78 40 52 34 64 10']],
  Kaptanlar: [['M50 6V94M6 50H94M19 19L81 81M81 19L19 81'], ['M50 20A30 30 0 1 1 49.9 20ZM50 34A16 16 0 1 0 50.1 34Z', T], [ring(50, 50, 7), Y]],
  Rasathane: [['M16 56C16 14 84 14 84 56Z', B], ['M46 26L56 24L60 56H44Z', INK], ['M10 56H90V88H10Z', W], ['M42 88V68H58V88']],
  Kuyruklu: [['M58 62L6 10M50 72L4 36M70 52L38 6'], [star(68, 66, 27), Y]],
  Samanyolu: [[star(34, 38, 26), Y], [star(74, 26, 14), W], [star(70, 72, 19), Y], [star(24, 80, 10), W]],
  Fener: [['M38 34H62L70 90H30Z', W], ['M36 48H64L66 62H34Z', R], ['M32 76H68L70 90H30Z', R], ['M38 18H62V34H38Z', Y], ['M32 34H68'], ['M34 18L50 4L66 18Z', R], ['M28 24L8 16M28 30L8 34M72 24L92 16M72 30L92 34']],
  Şişe: [['M20 88C8 80 6 72 14 62L48 28L42 22L54 10L78 34L66 46L60 40L38 80C32 90 26 92 20 88Z', '#9cc7ae'], ['M54 10L62 2L86 26L78 34Z', T], ['M22 74L44 50L50 56L30 80Z', W], ['M8 94C24 86 34 98 52 92S80 98 94 90']],
  İskele: [['M8 56H92L82 80H20Z', B], ['M24 34H74V56H24Z', W], ['M50 12H62V34H50Z', R], ['M32 42H40V48H32ZM46 42H54V48H46ZM60 42H68V48H60Z', INK], ['M4 88C18 80 30 96 46 88S78 96 96 88']],
};

export function drawArt(x, name, px, py, size) {
  x.save(); x.translate(px, py); x.scale(size / 100, size / 100); x.lineWidth = 4.2; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INK;
  for (const [d, fill] of ART[name]) { const p = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(p, 'evenodd'); } x.stroke(p); }
  x.restore();
}
export function artUrl(name) {
  const c = document.createElement('canvas'); c.width = c.height = 200; drawArt(c.getContext('2d'), name, 12, 12, 176); return c.toDataURL();
}

// Karton bina: her kat ayrı bir sıra pencere, üçüncü katta bayrak
export function houseCanvas(level, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const x = c.getContext('2d'); x.lineWidth = 11; x.lineJoin = 'round'; x.strokeStyle = INK;
  const box = (l, t, w, h, f) => { x.fillStyle = f; x.fillRect(l, t, w, h); x.strokeRect(l, t, w, h); }; const f = 82; const base = 374; const top = base - level * f;
  if (level === 3) { x.beginPath(); x.moveTo(128, top - 40); x.lineTo(128, 12); x.stroke(); x.fillStyle = '#e0a63c'; x.beginPath(); x.moveTo(128, 12); x.lineTo(190, 32); x.lineTo(128, 52); x.closePath(); x.fill(); x.stroke(); }
  for (let i = 0; i < level; i++) { const y = base - (i + 1) * f; box(34, y, 188, f, i % 2 ? '#fbfaf4' : color); for (const q of [58, 156]) box(q, y + 22, 42, 40, i % 2 ? color : '#fbfaf4'); }
  box(108, base - 58, 40, 58, INK); x.fillStyle = INK; x.beginPath(); x.moveTo(12, top); x.lineTo(128, top - 66); x.lineTo(244, top); x.closePath(); x.fill(); x.stroke();
  return c;
}

export const bandOf = (i) => (TILES[i].d === undefined ? INK : DISTRICTS[TILES[i].d].color);
