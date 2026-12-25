// Akşam limanı: kareler, orta ada ve su. Yalnızca biçim kurar, oyun durumunu bilmez.
import * as T from '../vendor/three.js';
import { TILES, DISTRICTS } from './data.js';
import { Kit, MATTE, EARTH, GLAZE, rnd, workshop, SPOT, lighthouse, pine, bush } from './models.js';

export const W = 2.06; export const D = 1.9; const LABEL = 0.86;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const i = Math.floor(x); const j = Math.floor(z); const f = smooth(0, 1, x - i); const g = smooth(0, 1, z - j);
  return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g;
}
function texture(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

// Halka: telefonda 4x8, geniş ekranda 8x4. Yol her ikisinde de Fener'den başlar.
export function ring(tall) {
  return TILES.map((_, i) => {
    const [a, b] = i < 8 ? [0, 7 - i] : i < 11 ? [i - 7, 0] : i < 18 ? [3, i - 10] : [20 - i, 7]; const [c, r] = tall ? [a, b] : [7 - b, 3 - a];
    return { c, r, x: (c - (tall ? 1.5 : 3.5)) * W, z: (r - (tall ? 3.5 : 1.5)) * D };
  });
}

function water(tall, isle) {
  const size = 60; const k = 1024 / size;
  const map = texture(1024, 1024, (x) => {
    x.fillStyle = '#1d5668'; x.fillRect(0, 0, 1024, 1024); x.translate(512, 512); const [hw, hd] = tall ? [1.5 * W, 3.5 * D] : [3.5 * W, 1.5 * D];
    x.globalAlpha = 0.075; x.lineJoin = 'round';
    for (let i = 16; i >= 0; i--) { const g = i * 0.075; x.strokeStyle = x.fillStyle = i > 7 ? '#3f8a92' : '#8fcfc2'; x.beginPath(); x.ellipse(0, 0, (isle.rx + g + 0.1) * k, (isle.rz + g + 0.1) * k, 0, 0, 7); x.fill(); x.lineWidth = (W + g * 2) * k; x.strokeRect(-hw * k, -hd * k, hw * 2 * k, hd * 2 * k); }
  });
  const bump = texture(256, 256, (x) => { const d = x.createImageData(256, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = (noise(i / 11, j / 19) + noise(i / 4.5 + 9, j / 7.5) * 0.5) * 150; d.data[o + 3] = 255; } x.putImageData(d, 0, 0); }); bump.colorSpace = T.NoColorSpace ?? ''; bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.repeat.set(4, 4);
  const m = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new T.MeshPhysicalMaterial({ map, roughness: 0.28, bumpMap: bump, bumpScale: 1, clearcoat: 0.5, clearcoatRoughness: 0.15 })); m.position.y = -0.12; m.receiveShadow = true; return m;
}

const ground = (d, i) => texture(128, 118, (x, w, h) => {
  const c = new T.Color(d === undefined ? '#d9c08f' : DISTRICTS[d].color).lerp(new T.Color(d === undefined ? '#d9c08f' : '#d8c79a'), 0.35).convertLinearToSRGB(); const im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let q = 0; q < w; q++) { const n = 255 * (0.86 + 0.2 * noise(q / 6.5 + i * 7, j / 6.5) + 0.09 * hash(q, j)); const o = (j * w + q) * 4; im.data[o] = c.r * n; im.data[o + 1] = c.g * n; im.data[o + 2] = c.b * n; im.data[o + 3] = 255; }
  x.putImageData(im, 0, 0);
});

export function harbor(tall) {
  const root = new T.Group(); const cells = ring(tall); const kit = new Kit(); const labels = []; const long = tall ? 4.5 : 5.3; const cross = tall ? 1.42 : 1.3;
  const isle = tall ? { rx: cross, rz: long } : { rx: long, rz: cross }; const at = (a, b) => (tall ? [b, a] : [a, b]); // a: adanın boyu, b: eni
  root.add(water(tall, isle)); const side = new T.MeshStandardMaterial({ color: '#8d8478', roughness: 0.9 });
  cells.forEach((c, i) => {
    const t = TILES[i]; const top = new T.MeshStandardMaterial({ map: ground(t.d, i), roughness: 0.9 });
    const slab = new T.Mesh(new T.BoxGeometry(W - 0.03, 0.6, D - 0.03), [side, side, top, side, side, side]); slab.position.set(c.x, -0.2, c.z); slab.castShadow = slab.receiveShadow = true; root.add(slab);
    const lz = c.z + D / 2 - LABEL / 2 - 0.09; kit.box(W - 0.2, 0.09, LABEL, '#e9dcbd', { p: [c.x, 0.13, lz], bevel: 0.35, jitter: 0 });
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 226; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const face = new T.Mesh(new T.PlaneGeometry(W - 0.27, LABEL - 0.07).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, toneMapped: false, color: '#f3e9e0' })); face.position.set(c.x, 0.182, lz); root.add(face); labels.push({ x: cv.getContext('2d'), tex, key: null });
    if (t.d === undefined) { const m = SPOT[t.kind]().build(t.kind === 'bottle' ? GLAZE : MATTE); m.scale.setScalar(t.kind === 'lighthouse' ? 0.62 : 0.78); m.position.set(c.x + 0.12, 0.1, c.z - 0.3); root.add(m); }
    for (let j = 0; j < 3; j++) if (t.d === 1 || t.d === 3 || hash(i, j) > 0.6) kit.put(bush(0.5 + rnd() * 0.4), { p: [c.x + (j === 1 ? 0.82 : -0.82), 0.1, c.z - 0.78 + j * 0.16] });
  });

  // Fenerli ada
  const pos = []; const col = []; const idx = []; const rings = 40; const seg = 110; const c = new T.Color(); const top = -long * (tall ? 0.42 : 0.5); const lean = tall ? 0 : 0.32;
  const H = (x, z) => { const q = Math.hypot(x / isle.rx, z / isle.rz); const [a, b] = tall ? [z, x] : [x, z]; const hill = 1.15 * Math.exp(-(((b - lean) / 0.95) ** 2 + ((a - top) / 1.2) ** 2)); return (0.34 + hill + (noise(x, z) - 0.5) * 0.16) * smooth(1.13, 0.84, q) - 0.4 * smooth(0.95, 1.25, q); };
  for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) {
    const a = (j / seg) * 6.2832; const k = (i / rings) * 1.25 * (1 + 0.09 * (noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5) - 0.5)); const x = Math.cos(a) * isle.rx * k; const z = Math.sin(a) * isle.rz * k; const q = Math.hypot(x / isle.rx, z / isle.rz);
    pos.push(x, H(x, z), z); c.set(q > 0.88 ? '#dcc290' : noise(x * 2, z * 2) > 0.5 ? '#6f8a45' : '#7f9a50'); const s = 0.92 + 0.16 * hash(i, j); col.push(c.r * s, c.g * s, c.b * s);
    if (i < rings) { const p = i * seg + j; const r = i * seg + ((j + 1) % seg); idx.push(p, r, p + seg, r, r + seg, p + seg); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const land = new T.Mesh(g, EARTH); land.receiveShadow = land.castShadow = true; root.add(land);
  const put = (what, a, b, o = {}) => { const [x, z] = at(a, b); kit.put(what, { ...o, p: [x, H(x, z) - 0.04, z] }); };
  put(lighthouse(), top, lean, { s: tall ? 0.62 : 0.44 }); [[-0.7, -0.62, 0.4], [-0.35, 0.62, -0.3], [0.45, -0.5, 0.2]].forEach(([a, b, r], j) => put(workshop(['#b8492f', '#a8432c', '#c25a38'][j]), a * (tall ? 1 : 1.5), b * (tall ? 1 : 0.7), { r, s: 0.72 }));
  const pz = tall ? 2.1 : 2.7;
  for (let j = 0, n = 0; j < 500 && n < 24; j++) { const b = (rnd() * 2 - 1) * cross * 0.86; const a = (rnd() * 2 - 1) * long * 0.9; if (Math.hypot(b / cross, a / long) > 0.84 || Math.abs(a - pz) < 1.35 || Math.abs(a + 0.2) < 1.1 || Math.hypot(b - lean, a - top) < 0.6) continue; put(n % 3 ? pine(0.55 + rnd() * 0.4) : bush(0.8), a, b); n++; }
  const [px, pw] = at(pz, 0); kit.cyl(1.12, 1.18, 0.12, '#8f8674', { p: [px, 0.34, pw], seg: 48 });
  for (let r = 0; r < 4; r++) { const n = 7 + r * 7; for (let j = 0; j < n; j++) { const an = (j / n) * 6.283; const q = 0.16 + r * 0.28; kit.box((6.283 * q) / n * 0.94, 0.05, 0.25, r === 3 ? '#9c6a4b' : '#cfc3a6', { p: [px + Math.sin(an) * q, 0.4, pw + Math.cos(an) * q], r: [0, an, 0], jitter: 0.1, bevel: 0.3 }); } }
  root.add(kit.build());
  for (const [a, b] of [[pz, 0], [-0.4, 0]]) { const [x, z] = at(a, b); const l = new T.PointLight('#ffb15e', 8, 6, 1.7); l.position.set(x, 1.6, z); root.add(l); }
  return { root, cells, labels, plaza: new T.Vector3(px, 0.42, pw) };
}

// Etiket: ad ve fiyat. Sahipliyse zemin sahibinin rengi, sayı o anki kira olur.
export function paintLabel(l, i, price, color) {
  const key = `${price}/${color}`; if (l.key === key) return; l.key = key; const { x } = l; const one = TILES[i].d === undefined;
  x.fillStyle = color ?? '#f6ead2'; x.fillRect(0, 0, 512, 226); x.fillStyle = color ? '#fff' : '#2a1c12'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let f = 104; do x.font = `800 ${f}px Alegreya`; while (x.measureText(TILES[i].name).width > 470 && (f -= 3)); x.fillText(TILES[i].name, 256, one ? 118 : 64);
  if (!one) { x.font = '800 100px Alegreya'; x.fillText(price, 256, 166); } l.tex.needsUpdate = true;
}
