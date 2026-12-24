// Üç boyutlu modeller. Hepsi kodla kurulur, dışarıdan model ya da doku kullanılmaz.
import * as T from '../vendor/three.js';

let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * rnd();

// Nesne uzayında ince gürültü: düz renkler taş, sıva ve ahşap gibi görünür.
function grain(mat, scale, strength) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj;
      float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float gr = n3(vObj*${scale.toFixed(1)})*.6 + n3(vObj*${(scale * 3.1).toFixed(1)})*.4;
      diffuseColor.rgb *= ${(1 - strength / 2).toFixed(2)} + ${strength.toFixed(2)}*gr;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (gr-.5)*.3, .05, 1.);');
  };
  mat.customProgramCacheKey = () => `g${scale}/${strength}`;
  return mat;
}
export const MATTE = grain(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }), 9, 0.42);
export const EARTH = grain(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 5, 0.6);
export const GLAZE = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 });
export const LAMP = new T.MeshStandardMaterial({ color: '#40351f', emissive: '#ffb347', emissiveIntensity: 0.25, roughness: 0.4 });

// Parça toplayıcı: birçok küçük geometriyi köşe renkleriyle tek ağda birleştirir.
export class Kit {
  constructor() { this.parts = []; this.lamps = []; }
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, jitter = 0.05, dark = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const size = Array.isArray(s) ? s : [s, s, s];
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...size)));
    if (color === 'lamp') { this.lamps.push(strip(g)); return this; }
    const c = new T.Color(color); const k = 1 + (rnd() - 0.5) * 2 * jitter;
    const n = g.attributes.position.count; const arr = new Float32Array(n * 3);
    let lo = Infinity; let hi = -Infinity; const y = g.attributes.position;
    if (dark) for (let i = 0; i < n; i++) { lo = Math.min(lo, y.getY(i)); hi = Math.max(hi, y.getY(i)); }
    for (let i = 0; i < n; i++) {
      const d = dark ? k * (1 - dark * (1 - (y.getY(i) - lo) / (hi - lo || 1))) : k;
      arr[i * 3] = c.r * d; arr[i * 3 + 1] = c.g * d; arr[i * 3 + 2] = c.b * d;
    }
    g.setAttribute('color', new T.BufferAttribute(arr, 3)); this.parts.push(strip(g));
    return this;
  }
  box(w, h, d, color, o = {}) { return this.add(new T.RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * (o.bevel ?? 0.14)), color, o); }
  cyl(a, b, h, color, o = {}) { return this.add(new T.CylinderGeometry(a, b, h, o.seg ?? 20), color, o); }
  ball(r, color, o = {}) { return this.add(new T.SphereGeometry(r, 24, 16), color, o); }
  cone(r, h, color, o = {}) { return this.add(new T.ConeGeometry(r, h, o.seg ?? 20), color, o); }
  tube(points, r, color, o = {}) {
    return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((q) => new T.Vector3(...q))), 20, r, 8), color, o);
  }
  put(kit, { p = [0, 0, 0], r = 0, s = 1 } = {}) {
    const m = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(0, r, 0)), new T.Vector3(s, s, s));
    kit.parts.forEach((g) => this.parts.push(g.clone().applyMatrix4(m))); kit.lamps.forEach((g) => this.lamps.push(g.clone().applyMatrix4(m)));
    return this;
  }
  build(mat = MATTE) {
    const g = new T.Group();
    const make = (list, m) => { if (!list.length) return; const x = new T.Mesh(T.mergeGeometries(list), m); x.castShadow = true; x.receiveShadow = m !== LAMP; g.add(x); };
    make(this.parts, mat); make(this.lamps, LAMP);
    return g;
  }
}
function strip(g) { Object.keys(g.attributes).forEach((k) => { if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); }); return g; }

// ---------- yapılar ----------
const WOOD = '#8a5c36'; const BEAM = '#5b3a22'; const PLASTER = '#efe2c6'; const STONE = '#a59c8c';

// Kiremitler tek tek sıra halinde bindirilir.
function roof(k, w, d, h, y, color, x = 0, z = 0) {
  const slope = Math.atan2(h, d / 2); const len = Math.hypot(h, d / 2); const rows = Math.max(3, Math.round(len / 0.1)); const cols = Math.max(4, Math.round(w / 0.12));
  for (const side of [1, -1]) for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const t = (i + 0.5) / rows; const zz = side * (d / 2) * (1 - t) * 1.12;
    k.box(w / cols * 0.96, 0.035, (len / rows) * 1.35, color, { p: [x - w / 2 + (j + 0.5) * (w / cols), y + h * t + 0.02, z + zz], r: [side * slope, 0, 0], jitter: 0.16, bevel: 0.3 });
  }
  k.cyl(0.035, 0.035, w * 1.04, color, { p: [x, y + h + 0.04, z], r: [0, 0, Math.PI / 2], seg: 8 });
}
function gable(k, w, d, h, y, color, x = 0, z = 0) {
  // Üçgen alın: iki uçta dik duvar
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(0.05, h / 5, d * 0.94 * (1 - (i + 0.5) / 5), color, { p: [x + s * (w / 2 - 0.06), y + (h * (i + 0.5)) / 5, z], bevel: 0.05 });
}
function windowAt(k, x, y, z, r = 0, s = 1) {
  k.box(0.15 * s, 0.19 * s, 0.04, BEAM, { p: [x, y, z], r: [0, r, 0] });
  k.add(new T.BoxGeometry(0.1 * s, 0.14 * s, 0.05), 'lamp', { p: [x, y, z], r: [0, r, 0] });
}
function crate(k, x, y, z, s = 0.13) { k.box(s, s, s, WOOD, { p: [x, y + s / 2, z], r: [0, rnd() * 2, 0], jitter: 0.15 }); }
function barrel(k, x, y, z) { k.cyl(0.055, 0.055, 0.15, WOOD, { p: [x, y + 0.075, z], seg: 12 }); k.cyl(0.062, 0.062, 0.02, '#4a4a4a', { p: [x, y + 0.05, z], seg: 12 }); k.cyl(0.062, 0.062, 0.02, '#4a4a4a', { p: [x, y + 0.11, z], seg: 12 }); }

export function stall(color) {
  const k = new Kit();
  for (const x of [-0.36, 0.36]) for (const z of [-0.2, 0.2]) k.cyl(0.022, 0.026, z < 0 ? 0.66 : 0.56, BEAM, { p: [x, z < 0 ? 0.33 : 0.28, z], seg: 8 });
  k.box(0.8, 0.05, 0.3, WOOD, { p: [0, 0.27, 0.12] }).box(0.76, 0.24, 0.04, WOOD, { p: [0, 0.13, 0.24], dark: 0.3 });
  for (let i = 0; i < 8; i++) k.box(0.108, 0.025, 0.56, i % 2 ? '#f3ead7' : color, { p: [-0.378 + i * 0.108, 0.63, 0.02], r: [0.2, 0, 0], jitter: 0.03 }).cyl(0.054, 0.054, 0.025, i % 2 ? '#f3ead7' : color, { p: [-0.378 + i * 0.108, 0.55, 0.3], r: [Math.PI / 2, 0, 0], seg: 12 });
  const fruit = ['#d9482b', '#e9a62a', '#7fa33a'];
  for (let b = 0; b < 3; b++) { k.box(0.21, 0.05, 0.2, '#b58650', { p: [-0.25 + b * 0.25, 0.31, 0.12] }); for (let i = 0; i < 9; i++) k.ball(0.034, fruit[b], { p: [-0.31 + b * 0.25 + (i % 3) * 0.06, 0.355 + between(0, 0.015), 0.06 + Math.floor(i / 3) * 0.06], jitter: 0.15 }); }
  crate(k, -0.4, 0, -0.32); crate(k, -0.28, 0, -0.36, 0.11); barrel(k, 0.36, 0, -0.34);
  return k;
}
export function workshop(color) {
  const k = new Kit();
  k.box(0.86, 0.1, 0.66, STONE, { p: [0, 0.05, 0] }).box(0.78, 0.46, 0.58, PLASTER, { p: [0, 0.32, 0], bevel: 0.04, dark: 0.22 });
  for (const x of [-0.38, 0, 0.38]) for (const z of [-0.295, 0.295]) k.box(0.05, 0.48, 0.04, BEAM, { p: [x, 0.33, z] });
  for (const z of [-0.295, 0.295]) k.box(0.82, 0.05, 0.05, BEAM, { p: [0, 0.55, z] });
  gable(k, 0.8, 0.62, 0.32, 0.55, PLASTER); roof(k, 0.96, 0.72, 0.36, 0.54, color);
  k.box(0.2, 0.33, 0.05, WOOD, { p: [-0.19, 0.27, 0.3] }).ball(0.014, '#d9b04a', { p: [-0.13, 0.27, 0.33] });
  windowAt(k, 0.19, 0.36, 0.3, 0, 1.2); windowAt(k, 0.4, 0.36, 0, Math.PI / 2); windowAt(k, -0.4, 0.36, 0, Math.PI / 2);
  k.box(0.13, 0.36, 0.13, '#9b5f48', { p: [0.24, 0.86, -0.13] }).box(0.17, 0.05, 0.17, STONE, { p: [0.24, 1.04, -0.13] });
  crate(k, 0.44, 0, 0.36); barrel(k, 0.3, 0, 0.4);
  return k;
}
export function tower(color) {
  const k = new Kit(); const half = workshop(color);
  k.put(half, { p: [-0.12, 0, 0.04], s: 0.8 });
  k.cyl(0.24, 0.29, 1.15, '#cfc3ab', { p: [0.3, 0.575, -0.12], dark: 0.3, seg: 24 });
  for (let r = 0; r < 9; r++) for (let i = 0; i < 12; i++) if (rnd() > 0.45) { const a = (i / 12) * 6.283 + r * 0.26; const R = 0.288 - r * 0.0055; k.box(0.12, 0.07, 0.03, STONE, { p: [0.3 + Math.sin(a) * R, 0.08 + r * 0.12, -0.12 + Math.cos(a) * R], r: [0, a, 0], jitter: 0.16 }); }
  k.cyl(0.33, 0.27, 0.1, STONE, { p: [0.3, 1.18, -0.12], seg: 24 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.box(0.09, 0.1, 0.06, STONE, { p: [0.3 + Math.sin(a) * 0.29, 1.27, -0.12 + Math.cos(a) * 0.29], r: [0, a, 0], jitter: 0.12 }); }
  k.cyl(0.17, 0.17, 0.26, PLASTER, { p: [0.3, 1.34, -0.12] });
  for (let r = 0; r < 6; r++) k.cyl(0.26 * (1 - (r + 1) / 6.4), 0.27 * (1 - r / 6.4), 0.1, color, { p: [0.3, 1.5 + r * 0.075, -0.12], jitter: 0.12, seg: 20 });
  k.ball(0.035, '#d9b04a', { p: [0.3, 2, -0.12] });
  for (const [a, y] of [[0.3, 0.55], [0.3, 0.92], [1.5, 0.8], [-0.9, 0.75]]) windowAt(k, 0.3 + Math.sin(a) * 0.27, y, -0.12 + Math.cos(a) * 0.27, a, 0.8);
  for (let i = 0; i < 4; i++) k.add(new T.BoxGeometry(0.06, 0.1, 0.02), 'lamp', { p: [0.3 + Math.sin(i * 1.57 + 0.4) * 0.17, 1.35, -0.12 + Math.cos(i * 1.57 + 0.4) * 0.17], r: [0, i * 1.57 + 0.4, 0] });
  return k;
}

// Boş arsaların mahalleye göre süsü
export const LOT = [
  () => { const k = new Kit(); for (const x of [-0.4, 0.4]) k.cyl(0.02, 0.03, 0.62, BEAM, { p: [x, 0.31, 0], seg: 8 }); for (let i = 0; i <= 8; i++) { const x = -0.4 + i * 0.1; k.tube([[x, 0.58 - 0.06 * Math.sin((i / 8) * Math.PI), 0], [x + 0.03, 0.34, 0.05], [x, 0.12, 0.02]], 0.007, '#d8c79c'); } for (let j = 0; j < 5; j++) k.tube([[-0.4, 0.56 - j * 0.1, 0], [0, 0.49 - j * 0.1, 0.05], [0.4, 0.56 - j * 0.1, 0]], 0.007, '#d8c79c'); for (let i = 0; i < 5; i++) k.ball(0.036, '#d9482b', { p: [-0.32 + i * 0.16, 0.1, 0.04] }); return k; },
  () => { const k = new Kit(); for (let r = 0; r < 3; r++) { const z = -0.25 + r * 0.25; k.tube([[-0.42, 0.34, z], [0, 0.31, z], [0.42, 0.34, z]], 0.01, '#6f6a5c'); for (let i = 0; i < 5; i++) { const x = -0.36 + i * 0.18; k.cyl(0.013, 0.02, 0.36, BEAM, { p: [x, 0.18, z], seg: 6 }); for (let l = 0; l < 6; l++) k.ball(0.06, '#5b8b34', { p: [x + between(-0.07, 0.07), 0.33 + between(-0.05, 0.05), z + between(-0.04, 0.04)], s: [1, 0.75, 1], jitter: 0.22 }); for (let l = 0; l < 6; l++) k.ball(0.021, '#67356f', { p: [x + between(-0.03, 0.03), 0.23 - l * 0.014, z + 0.05 + between(-0.015, 0.015)] }); } } return k; },
  () => { const k = new Kit(); for (const [x, z, s] of [[-0.24, 0, 1], [0.2, -0.12, 1.25], [0.16, 0.24, 0.7]]) for (let i = 0; i < 6; i++) k.cyl(0.19 * s * (1 - (i + 1) / 6.5), 0.19 * s * (1 - i / 6.5), 0.055 * s, '#f6f2ea', { p: [x, 0.027 * s + i * 0.052 * s, z], seg: 14, jitter: 0.03 }); k.tube([[-0.05, 0.02, 0.26], [0.02, 0.2, 0.16], [0.08, 0.5, 0]], 0.014, WOOD).box(0.12, 0.02, 0.14, '#7b7f82', { p: [-0.06, 0.03, 0.29], r: [0.4, 0, 0] }); return k; },
  () => { const k = new Kit(); k.cyl(0.03, 0.05, 0.75, '#e9e2d2', { p: [0, 0.37, 0], seg: 10 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; k.box(0.05, 0.42, 0.02, WOOD, { p: [Math.sin(a) * -0.21, 0.76 + Math.cos(a) * 0.21, 0.07], r: [0, 0, a] }).box(0.13, 0.32, 0.012, '#f3ead7', { p: [Math.sin(a) * -0.24 + Math.cos(a) * 0.06, 0.76 + Math.cos(a) * 0.24 + Math.sin(a) * 0.06, 0.075], r: [0, 0, a] }); } k.ball(0.045, '#a06acb', { p: [0, 0.76, 0.09] }); return k; },
  () => { const k = new Kit(); k.add(new T.SphereGeometry(0.3, 24, 10, 0, 6.284, 1.571, 1.571), WOOD, { p: [0, 0.26, 0], s: [1.5, 0.8, 0.62] }); k.add(new T.TorusGeometry(0.3, 0.025, 8, 32), '#f3ead7', { p: [0, 0.26, 0], r: [Math.PI / 2, 0, 0], s: [1.5, 0.62, 1] }); k.cyl(0.018, 0.022, 0.8, BEAM, { p: [0, 0.6, 0], seg: 8 }); const s = new T.BufferGeometry(); s.setAttribute('position', new T.Float32BufferAttribute([0.02, 0.36, 0, 0.44, 0.38, 0.1, 0.02, 0.98, 0, 0.02, 0.98, -0.01, 0.44, 0.38, 0.09, 0.02, 0.36, -0.01, -0.03, 0.4, 0, -0.03, 0.88, 0, -0.32, 0.4, 0.06, -0.32, 0.4, 0.05, -0.03, 0.88, -0.01, -0.03, 0.4, -0.01], 3)); s.computeVertexNormals(); k.add(s, '#f6efdf'); return k; },
  () => { const k = new Kit(); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.tube([[0, 0.46, 0], [Math.sin(a) * 0.12, 0.23, Math.cos(a) * 0.12], [Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24]], 0.018, WOOD); } k.cyl(0.055, 0.075, 0.5, '#c89b3c', { p: [0, 0.6, 0], r: [-0.95, 0.3, 0], seg: 16 }).cyl(0.085, 0.085, 0.05, '#7c5a1e', { p: [0.06, 0.75, 0.2], r: [-0.95, 0.3, 0], seg: 16 }); return k; },
];

export function lighthouse() {
  const k = new Kit(); let y = 0;
  for (let i = 0; i < 7; i++) { const a = 0.52 - i * 0.043; k.cyl(a - 0.043, a, 0.42, i % 2 ? '#c8402b' : '#f4efe4', { p: [0, y + 0.21, 0], seg: 36, jitter: 0.02 }); y += 0.42; }
  k.cyl(0.42, 0.3, 0.12, '#3b4246', { p: [0, y + 0.04, 0], seg: 30 }); for (let i = 0; i < 14; i++) k.cyl(0.01, 0.01, 0.22, '#2d3336', { p: [Math.sin(i * 0.449) * 0.4, y + 0.2, Math.cos(i * 0.449) * 0.4], seg: 6 });
  k.add(new T.TorusGeometry(0.4, 0.013, 8, 40), '#2d3336', { p: [0, y + 0.31, 0], r: [Math.PI / 2, 0, 0] });
  k.add(new T.CylinderGeometry(0.18, 0.18, 0.38, 20), 'lamp', { p: [0, y + 0.29, 0] }); for (let i = 0; i < 8; i++) k.cyl(0.013, 0.013, 0.4, '#2d3336', { p: [Math.sin(i * 0.785) * 0.2, y + 0.29, Math.cos(i * 0.785) * 0.2], seg: 6 });
  for (let i = 0; i < 5; i++) k.cyl(0.29 * (1 - (i + 1) / 5.6), 0.29 * (1 - i / 5.6), 0.075, '#a93322', { p: [0, y + 0.52 + i * 0.065, 0], seg: 28 }); k.ball(0.045, '#d9b04a', { p: [0, y + 0.9, 0] });
  windowAt(k, 0, 0.95, 0.46); windowAt(k, 0, 1.75, 0.38); windowAt(k, 0.34, 1.35, 0.25, 0.94); k.box(0.26, 0.42, 0.08, WOOD, { p: [0, 0.22, 0.5] }).box(0.36, 0.06, 0.2, STONE, { p: [0, 0.02, 0.56] });
  return k;
}
export function pine(s = 1) { const k = new Kit(); k.cyl(0.03, 0.05, 0.3, BEAM, { p: [0, 0.15, 0], seg: 8 }); for (let i = 0; i < 5; i++) { const g = new T.ConeGeometry(0.3 * (1 - i * 0.17), 0.3, 11, 3); const q = g.attributes.position; for (let v = 0; v < q.count; v++) { const n = 1 + (rnd() - 0.5) * 0.3; q.setX(v, q.getX(v) * n); q.setZ(v, q.getZ(v) * n); } g.computeVertexNormals(); k.add(g, '#2f6b45', { p: [0, 0.33 + i * 0.155, 0], r: [0, rnd() * 6, 0], jitter: 0.18, dark: 0.35 }); } const o = new Kit(); return o.put(k, { s }); }
export function bush(s = 1, c = '#4d8240') { const k = new Kit(); for (let i = 0; i < 6; i++) { const r = between(0.08, 0.14); k.ball(r, c, { p: [between(-0.12, 0.12), r * 0.7, between(-0.12, 0.12)], jitter: 0.25, dark: 0.35 }); } const o = new Kit(); return o.put(k, { s }); }

// ---------- özel duraklar ----------
export const SPOT = {
  lighthouse: () => { const k = new Kit(); return k.put(lighthouse(), { p: [0, 0, -0.15], s: 0.42 }).put(bush(0.7), { p: [0.42, 0, -0.1] }).put(bush(0.6), { p: [-0.4, 0, -0.2] }); },
  bottle: () => { const k = new Kit(); const pts = [[0, 0], [0.13, 0], [0.15, 0.05], [0.15, 0.36], [0.05, 0.48], [0.05, 0.62], [0.065, 0.64], [0, 0.64]].map((a) => new T.Vector2(...a)); k.add(new T.LatheGeometry(pts, 24), '#4fa58c', { p: [-0.28, 0.17, -0.08], r: [0.2, 0, -1.25] }); k.cyl(0.045, 0.04, 0.1, '#b48655', { p: [0.36, 0.37, -0.01], r: [0.2, 0, -1.25], seg: 12 }); k.cyl(0.05, 0.05, 0.36, '#f4e7c4', { p: [-0.34, 0.06, 0.26], r: [0, 0.4, Math.PI / 2], seg: 14 }); for (let i = 0; i < 6; i++) k.ball(0.04, '#b9ad99', { p: [between(-0.5, 0.5), 0.01, between(-0.5, 0.4)], s: [1.3, 0.7, 1] }); return k; },
  dock: () => { const k = new Kit(); for (let i = 0; i < 9; i++) k.box(0.115, 0.045, 0.74, WOOD, { p: [-0.5 + i * 0.125, 0.12, 0], jitter: 0.2 }); for (const x of [-0.5, 0, 0.5]) for (const z of [-0.36, 0.36]) k.cyl(0.04, 0.045, 0.42, BEAM, { p: [x, 0.12, z], seg: 10 }); k.box(0.62, 0.2, 0.28, '#28536f', { p: [0, 0.26, -0.05], bevel: 0.45 }).box(0.56, 0.05, 0.25, '#f4efe4', { p: [0, 0.37, -0.05] }).box(0.32, 0.16, 0.18, '#f4efe4', { p: [-0.02, 0.46, -0.05] }).cyl(0.045, 0.045, 0.22, '#c8402b', { p: [0.06, 0.62, -0.05], seg: 14 }).cyl(0.047, 0.047, 0.05, '#2d3336', { p: [0.06, 0.73, -0.05], seg: 14 }); for (let i = 0; i < 3; i++) k.add(new T.BoxGeometry(0.06, 0.06, 0.2), 'lamp', { p: [-0.12 + i * 0.1, 0.47, -0.05] }); return k; },
  diver: () => { const k = new Kit(); const shell = (x, z, s, open) => { for (const up of [0, 1]) for (let i = 0; i < 9; i++) { const a = -1.15 + i * 0.2875; k.add(new T.CapsuleGeometry(0.035 * s, 0.3 * s, 4, 8), up ? '#e3a08e' : '#c98472', { p: [x + Math.sin(a) * 0.17 * s, 0.05 + (up ? 0.17 * s * open : 0), z + Math.cos(a) * 0.17 * s - (up ? 0.03 : 0)], r: [Math.PI / 2 - (up ? open * 0.8 : 0), a, 0], jitter: 0.1 }); } k.ball(0.075 * s, '#fdf6ee', { p: [x, 0.13 * s, z + 0.16 * s], jitter: 0 }); }; shell(0, -0.1, 1.25, 1); shell(-0.42, 0.05, 0.6, 0.3); shell(0.42, 0.02, 0.65, 0.5); return k; },
  whirl: () => { const k = new Kit(); for (let i = 0; i < 9; i++) { const a = i * 0.698; const s = between(0.13, 0.22); k.ball(s, '#5c6a70', { p: [Math.sin(a) * 0.6, 0.03, Math.cos(a) * 0.6], s: [1, between(0.7, 1.5), 1], jitter: 0.2, dark: 0.4 }); } return k; },
  market: () => { const k = new Kit(); k.put(stall('#7a4aa0'), { p: [-0.24, 0, -0.12], r: 0.25, s: 0.75 }).put(stall('#d18a24'), { p: [0.34, 0, -0.2], r: -0.35, s: 0.7 }); for (const x of [-0.62, 0.62]) k.cyl(0.018, 0.022, 0.9, BEAM, { p: [x, 0.45, 0.1], seg: 8 }); k.tube([[-0.62, 0.88, 0.1], [0, 0.68, 0.14], [0.62, 0.88, 0.1]], 0.007, '#2d3336'); for (let i = 1; i < 8; i++) { const x = -0.62 + i * 0.155; k.add(new T.SphereGeometry(0.038, 10, 8), 'lamp', { p: [x, 0.84 - 0.18 * Math.sin((i / 8) * Math.PI), 0.12] }); } return k; },
  toll: () => { const k = new Kit(); k.cyl(0.24, 0.3, 0.1, STONE, { p: [0, 0.05, -0.1] }).cyl(0.03, 0.045, 0.72, '#b98b32', { p: [0, 0.45, -0.1], seg: 14 }).ball(0.055, '#d9b04a', { p: [0, 0.83, -0.1] }).box(0.86, 0.045, 0.05, '#b98b32', { p: [0, 0.76, -0.1], r: [0, 0, 0.12] }); for (const [x, y] of [[-0.4, 0.37], [0.4, 0.47]]) { for (let i = 0; i < 3; i++) k.tube([[x, y + 0.34, -0.1], [x + Math.sin(i * 2.09) * 0.08, y + 0.17, -0.1 + Math.cos(i * 2.09) * 0.08], [x + Math.sin(i * 2.09) * 0.15, y, -0.1 + Math.cos(i * 2.09) * 0.15]], 0.006, '#6d5520'); k.cyl(0.17, 0.09, 0.05, '#d9b04a', { p: [x, y - 0.02, -0.1] }); } for (let i = 0; i < 6; i++) k.ball(0.045, '#fdf1ea', { p: [-0.4 + between(-0.07, 0.07), 0.41 + (i > 3 ? 0.05 : 0), -0.1 + between(-0.07, 0.07)] }); return k; },
};

// ---------- karakterler ----------
const eye = (k, x, y, z, r = 0.05) => { for (const s of [-1, 1]) k.ball(r, '#fffdf8', { p: [s * x, y, z], jitter: 0 }).ball(r * 0.6, '#1c1a1a', { p: [s * x * 0.96, y, z + r * 0.62], jitter: 0 }).ball(r * 0.2, '#ffffff', { p: [s * x * 0.96 + r * 0.2, y + r * 0.28, z + r * 1.12], jitter: 0 }); };
const base = (k, color) => k.cyl(0.3, 0.33, 0.07, '#3a2a1e', { p: [0, 0.035, 0], seg: 36 }).cyl(0.3, 0.3, 0.035, color, { p: [0, 0.08, 0], seg: 36, jitter: 0 });
export const FIGURE = [
  // Martı: kaptan kasketi ve düğmeli ceket
  (c) => { const k = new Kit(); base(k, c); for (const s of [-1, 1]) k.cyl(0.018, 0.018, 0.12, '#e58a2b', { p: [s * 0.08, 0.15, 0], seg: 8 }).ball(0.06, '#e58a2b', { p: [s * 0.08, 0.11, 0.05], s: [0.9, 0.35, 1.4] }).ball(0.13, '#8fa1ad', { p: [s * 0.2, 0.42, -0.04], s: [0.45, 1.35, 1.05], r: [0.25, 0, s * 0.18] }); k.ball(0.22, '#fbfaf6', { p: [0, 0.41, 0], s: [0.95, 1.15, 0.95], jitter: 0 }).ball(0.205, '#27507a', { p: [0, 0.37, 0], s: [1.04, 0.95, 1.05] }); for (let i = 0; i < 3; i++) k.ball(0.018, '#e8bd4a', { p: [0, 0.3 + i * 0.08, 0.205 + (i === 1 ? 0.012 : 0)] }); k.ball(0.17, '#fbfaf6', { p: [0, 0.73, 0.01], jitter: 0 }); eye(k, 0.075, 0.76, 0.14, 0.042); k.cone(0.05, 0.2, '#f0a02c', { p: [0, 0.69, 0.24], r: [1.72, 0, 0] }).cyl(0.19, 0.165, 0.09, '#fbfaf6', { p: [0, 0.89, 0] }).cyl(0.166, 0.17, 0.05, '#1d2f45', { p: [0, 0.845, 0] }).ball(0.12, '#1d2f45', { p: [0, 0.83, 0.12], s: [1.1, 0.12, 0.85] }).ball(0.026, '#e8bd4a', { p: [0, 0.86, 0.17] }); return k; },
  // Yengeç: kaşı kalkık, kısa boylu
  (c) => { const k = new Kit(); base(k, c); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.tube([[s * 0.15, 0.27, -0.08 + i * 0.09], [s * 0.29, 0.3, -0.1 + i * 0.11], [s * 0.3, 0.1, -0.12 + i * 0.13]], 0.024, '#b3261f'); k.tube([[s * 0.2, 0.33, 0.06], [s * 0.36, 0.4, 0.1], [s * 0.34, 0.56, 0.12]], 0.04, '#b3261f').ball(0.11, '#d63a2c', { p: [s * 0.34, 0.63, 0.12], s: [0.9, 1, 0.6] }).cone(0.05, 0.17, '#d63a2c', { p: [s * 0.39, 0.77, 0.12], r: [0, 0, -s * 0.12] }).cone(0.036, 0.13, '#d63a2c', { p: [s * 0.27, 0.74, 0.12], r: [0, 0, s * 0.3] }); k.cyl(0.026, 0.032, 0.17, '#d63a2c', { p: [s * 0.09, 0.5, 0.09], seg: 10 }); } k.ball(0.25, '#d63a2c', { p: [0, 0.32, 0], s: [1.12, 0.72, 0.85] }).ball(0.2, '#f0c9a0', { p: [0, 0.27, 0.06], s: [1.05, 0.6, 0.85] }); eye(k, 0.09, 0.61, 0.09, 0.066); k.box(0.12, 0.025, 0.03, '#4a1712', { p: [0.1, 0.71, 0.13], r: [0, 0, 0.35] }).box(0.12, 0.025, 0.03, '#4a1712', { p: [-0.09, 0.69, 0.13] }).tube([[-0.08, 0.34, 0.22], [0, 0.31, 0.24], [0.1, 0.36, 0.21]], 0.011, '#4a1712'); return k; },
  // Kedi: kuyruğu dik, fularlı
  (c) => { const k = new Kit(); base(k, c); k.ball(0.2, '#e58a3a', { p: [0, 0.3, 0], s: [0.95, 1.2, 0.9] }).ball(0.14, '#fbe9d0', { p: [0, 0.29, 0.08], s: [0.85, 1.2, 0.8] }); for (const s of [-1, 1]) k.ball(0.06, '#fbe9d0', { p: [s * 0.09, 0.12, 0.13], s: [1, 0.7, 1.4] }).ball(0.05, '#e58a3a', { p: [s * 0.15, 0.32, 0.1], s: [0.8, 2, 0.9], r: [0.3, 0, -s * 0.2] }).cone(0.08, 0.17, '#e58a3a', { p: [s * 0.13, 0.87, 0], r: [0, 0, -s * 0.22], seg: 12 }).cone(0.045, 0.11, '#f2b8a4', { p: [s * 0.128, 0.86, 0.035], r: [0.1, 0, -s * 0.22], seg: 12 }).ball(0.06, '#fbe9d0', { p: [s * 0.045, 0.6, 0.17], s: [1, 0.8, 0.8] }); k.tube([[0, 0.18, -0.16], [0.16, 0.2, -0.3], [0.24, 0.45, -0.3], [0.16, 0.66, -0.27], [0.22, 0.76, -0.25]], 0.036, '#c96f27').ball(0.21, '#e58a3a', { p: [0, 0.67, 0.01], s: [1.08, 0.92, 0.95] }); eye(k, 0.085, 0.7, 0.165, 0.05); k.ball(0.024, '#8a3a2a', { p: [0, 0.635, 0.225], s: [1.2, 0.8, 0.8] }); for (let i = -1; i < 2; i++) k.box(0.025, 0.1, 0.03, '#b85e1e', { p: [i * 0.055, 0.83, 0.1], r: [-0.7, 0, 0] }); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.box(0.15, 0.007, 0.007, '#fff8ec', { p: [s * 0.17, 0.61 - i * 0.035, 0.18], r: [0, -s * 0.4, s * (0.1 - i * 0.2)] }); k.add(new T.TorusGeometry(0.135, 0.042, 10, 28), '#1f8579', { p: [0, 0.5, 0.01], r: [Math.PI / 2, 0, 0] }).cone(0.09, 0.15, '#1f8579', { p: [0.02, 0.42, 0.17], r: [Math.PI - 0.2, 0, 0], seg: 4 }); return k; },
  // Ahtapot: yuvarlak gözlüklü muhasebeci
  (c) => { const k = new Kit(); base(k, c); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; const w = 0.06 * (i % 2 ? 1 : -1); k.tube([[Math.sin(a) * 0.1, 0.36, Math.cos(a) * 0.1], [Math.sin(a) * 0.22, 0.2, Math.cos(a) * 0.22], [Math.sin(a + w) * 0.29, 0.12, Math.cos(a + w) * 0.29], [Math.sin(a + w * 5) * 0.36, 0.17, Math.cos(a + w * 5) * 0.36]], 0.042, '#7e57c2'); } k.ball(0.25, '#8f68d2', { p: [0, 0.62, -0.02], s: [0.98, 1.14, 0.98] }).ball(0.17, '#8f68d2', { p: [0, 0.4, 0] }); for (let i = 0; i < 7; i++) k.ball(0.028, '#b795ec', { p: [Math.sin(i * 1.9) * 0.15, 0.8 + (i % 3) * 0.03, -0.02 + Math.cos(i * 1.9) * 0.15], s: [1, 0.5, 1] }); eye(k, 0.095, 0.6, 0.195, 0.055); for (const s of [-1, 1]) k.add(new T.TorusGeometry(0.08, 0.012, 8, 28), '#d9a936', { p: [s * 0.095, 0.6, 0.245] }); k.box(0.04, 0.012, 0.012, '#d9a936', { p: [0, 0.61, 0.25] }).tube([[-0.05, 0.465, 0.18], [0, 0.45, 0.19], [0.06, 0.47, 0.18]], 0.01, '#4a2f86').box(0.11, 0.07, 0.03, '#c8402b', { p: [-0.05, 0.38, 0.185], r: [0, 0, 0.35] }).box(0.11, 0.07, 0.03, '#c8402b', { p: [0.05, 0.38, 0.185], r: [0, 0, -0.35] }).ball(0.026, '#8f2a1c', { p: [0, 0.38, 0.2] }); return k; },
];

// ---------- zar ----------
const SPOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const SIDES = [3, 4, 1, 6, 2, 5]; // +x -x +y -y +z -z
export function die() {
  const mats = SIDES.map((n) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#f5ecd8'; x.fillRect(0, 0, 128, 128);
    for (const i of SPOTS[n]) { const px = 32 + (i % 3) * 32; const py = 32 + Math.floor(i / 3) * 32; const g = x.createRadialGradient(px - 3, py - 4, 2, px, py, 13); g.addColorStop(0, n === 1 ? '#7d1c12' : '#0d1c26'); g.addColorStop(1, n === 1 ? '#c8402b' : '#27424f'); x.fillStyle = g; x.beginPath(); x.arc(px, py, n === 1 ? 17 : 12, 0, 7); x.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return new T.MeshPhysicalMaterial({ map: t, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  });
  const m = new T.Mesh(new T.RoundedBoxGeometry(0.62, 0.62, 0.62, 5, 0.1), mats); m.castShadow = true;
  return m;
}
const NORMAL = { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
export function dieRotation(n, yaw) {
  return new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(...NORMAL[n]), new T.Vector3(0, 1, 0)));
}
