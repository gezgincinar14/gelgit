// Üç boyutlu modeller. Hepsi kodla kurulur, dışarıdan model ya da doku kullanılmaz.
import * as T from '../vendor/three.js';

let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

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
export const MATTE = grain(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 12, 0.14);
export const GLAZE = grain(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.4 }), 14, 0.16);
// Parça toplayıcı: birçok küçük geometriyi köşe renkleriyle tek ağda birleştirir.
export class Kit {
  constructor() { this.parts = []; }
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, jitter = 0.05, dark = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const size = Array.isArray(s) ? s : [s, s, s];
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...size)));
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
    kit.parts.forEach((g) => this.parts.push(g.clone().applyMatrix4(m)));
    return this;
  }
  build(mat = MATTE) {
    const g = new T.Group();
    const x = new T.Mesh(T.mergeGeometries(this.parts), mat); x.castShadow = x.receiveShadow = true; g.add(x);
    return g;
  }
}
function strip(g) { Object.keys(g.attributes).forEach((k) => { if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); }); return g; }

// ---------- karakterler ----------
// Boyalı minyatür: gözler parlak birer boncuk
const eye = (k, x, y, z, r = 0.05) => { for (const s of [-1, 1]) k.ball(r * 0.62, '#15110f', { p: [s * x, y, z + r * 0.45], jitter: 0 }).ball(r * 0.15, '#ffffff', { p: [s * x + r * 0.2, y + r * 0.24, z + r * 1.0], jitter: 0 }); };
const base = (k, color) => k.cyl(0.3, 0.33, 0.07, '#3a2a1e', { p: [0, 0.035, 0], seg: 36 }).cyl(0.3, 0.3, 0.035, color, { p: [0, 0.08, 0], seg: 36, jitter: 0 });
export const FIGURE = [
  // Martı: kaptan kasketi ve düğmeli ceket
  (c) => { const k = new Kit(); base(k, c); for (const s of [-1, 1]) k.cyl(0.018, 0.018, 0.12, '#e58a2b', { p: [s * 0.08, 0.15, 0], seg: 8 }).ball(0.06, '#e58a2b', { p: [s * 0.08, 0.11, 0.05], s: [0.9, 0.35, 1.4] }).ball(0.13, '#8fa1ad', { p: [s * 0.2, 0.42, -0.04], s: [0.45, 1.35, 1.05], r: [0.25, 0, s * 0.18] }); k.ball(0.22, '#fbfaf6', { p: [0, 0.41, 0], s: [0.95, 1.15, 0.95], jitter: 0 }).ball(0.205, '#2c4a63', { p: [0, 0.37, 0], s: [1.04, 0.95, 1.05] }); for (let i = 0; i < 3; i++) k.ball(0.018, '#e8bd4a', { p: [0, 0.3 + i * 0.08, 0.205 + (i === 1 ? 0.012 : 0)] }); k.ball(0.17, '#fbfaf6', { p: [0, 0.73, 0.01], jitter: 0 }); eye(k, 0.075, 0.76, 0.14, 0.042); k.cone(0.05, 0.2, '#f0a02c', { p: [0, 0.69, 0.24], r: [1.72, 0, 0] }).cyl(0.19, 0.165, 0.09, '#fbfaf6', { p: [0, 0.89, 0] }).cyl(0.166, 0.17, 0.05, '#1d2f45', { p: [0, 0.845, 0] }).ball(0.12, '#1d2f45', { p: [0, 0.83, 0.12], s: [1.1, 0.12, 0.85] }).ball(0.026, '#e8bd4a', { p: [0, 0.86, 0.17] }); return k; },
  // Yengeç: kaşı kalkık, kısa boylu
  (c) => { const k = new Kit(); base(k, c); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.tube([[s * 0.15, 0.27, -0.08 + i * 0.09], [s * 0.29, 0.3, -0.1 + i * 0.11], [s * 0.3, 0.1, -0.12 + i * 0.13]], 0.024, '#b3261f'); k.tube([[s * 0.2, 0.33, 0.06], [s * 0.36, 0.4, 0.1], [s * 0.34, 0.56, 0.12]], 0.04, '#b3261f').ball(0.11, '#bf3d2b', { p: [s * 0.34, 0.63, 0.12], s: [0.9, 1, 0.6] }).cone(0.05, 0.17, '#bf3d2b', { p: [s * 0.39, 0.77, 0.12], r: [0, 0, -s * 0.12] }).cone(0.036, 0.13, '#bf3d2b', { p: [s * 0.27, 0.74, 0.12], r: [0, 0, s * 0.3] }); k.cyl(0.026, 0.032, 0.17, '#bf3d2b', { p: [s * 0.09, 0.5, 0.09], seg: 10 }); } k.ball(0.25, '#bf3d2b', { p: [0, 0.32, 0], s: [1.12, 0.72, 0.85] }).ball(0.2, '#f0c9a0', { p: [0, 0.27, 0.06], s: [1.05, 0.6, 0.85] }); eye(k, 0.09, 0.61, 0.09, 0.066); k.box(0.12, 0.025, 0.03, '#4a1712', { p: [0.1, 0.71, 0.13], r: [0, 0, 0.35] }).box(0.12, 0.025, 0.03, '#4a1712', { p: [-0.09, 0.69, 0.13] }).tube([[-0.08, 0.34, 0.22], [0, 0.31, 0.24], [0.1, 0.36, 0.21]], 0.011, '#4a1712'); return k; },
  // Kedi: kuyruğu dik, fularlı
  (c) => { const k = new Kit(); base(k, c); k.ball(0.2, '#c97a36', { p: [0, 0.3, 0], s: [0.95, 1.2, 0.9] }).ball(0.14, '#fbe9d0', { p: [0, 0.29, 0.08], s: [0.85, 1.2, 0.8] }); for (const s of [-1, 1]) k.ball(0.06, '#fbe9d0', { p: [s * 0.09, 0.12, 0.13], s: [1, 0.7, 1.4] }).ball(0.05, '#c97a36', { p: [s * 0.15, 0.32, 0.1], s: [0.8, 2, 0.9], r: [0.3, 0, -s * 0.2] }).cone(0.08, 0.17, '#c97a36', { p: [s * 0.13, 0.87, 0], r: [0, 0, -s * 0.22], seg: 12 }).cone(0.045, 0.11, '#f2b8a4', { p: [s * 0.128, 0.86, 0.035], r: [0.1, 0, -s * 0.22], seg: 12 }).ball(0.06, '#fbe9d0', { p: [s * 0.045, 0.6, 0.17], s: [1, 0.8, 0.8] }); k.tube([[0, 0.18, -0.16], [0.16, 0.2, -0.3], [0.24, 0.45, -0.3], [0.16, 0.66, -0.27], [0.22, 0.76, -0.25]], 0.036, '#c96f27').ball(0.21, '#c97a36', { p: [0, 0.67, 0.01], s: [1.08, 0.92, 0.95] }); eye(k, 0.085, 0.7, 0.165, 0.05); k.ball(0.024, '#8a3a2a', { p: [0, 0.635, 0.225], s: [1.2, 0.8, 0.8] }); for (let i = -1; i < 2; i++) k.box(0.025, 0.1, 0.03, '#b85e1e', { p: [i * 0.055, 0.83, 0.1], r: [-0.7, 0, 0] }); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.box(0.15, 0.007, 0.007, '#fff8ec', { p: [s * 0.17, 0.61 - i * 0.035, 0.18], r: [0, -s * 0.4, s * (0.1 - i * 0.2)] }); k.add(new T.TorusGeometry(0.135, 0.042, 10, 28), '#1f8579', { p: [0, 0.5, 0.01], r: [Math.PI / 2, 0, 0] }).cone(0.09, 0.15, '#1f8579', { p: [0.02, 0.42, 0.17], r: [Math.PI - 0.2, 0, 0], seg: 4 }); return k; },
  // Ahtapot: yuvarlak gözlüklü muhasebeci
  (c) => { const k = new Kit(); base(k, c); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; const w = 0.06 * (i % 2 ? 1 : -1); k.tube([[Math.sin(a) * 0.1, 0.36, Math.cos(a) * 0.1], [Math.sin(a) * 0.22, 0.2, Math.cos(a) * 0.22], [Math.sin(a + w) * 0.29, 0.12, Math.cos(a + w) * 0.29], [Math.sin(a + w * 5) * 0.36, 0.17, Math.cos(a + w * 5) * 0.36]], 0.042, '#66528f'); } k.ball(0.25, '#75609f', { p: [0, 0.62, -0.02], s: [0.98, 1.14, 0.98] }).ball(0.17, '#75609f', { p: [0, 0.4, 0] }); for (let i = 0; i < 7; i++) k.ball(0.028, '#b795ec', { p: [Math.sin(i * 1.9) * 0.15, 0.8 + (i % 3) * 0.03, -0.02 + Math.cos(i * 1.9) * 0.15], s: [1, 0.5, 1] }); eye(k, 0.095, 0.6, 0.195, 0.055); for (const s of [-1, 1]) k.add(new T.TorusGeometry(0.08, 0.012, 8, 28), '#d9a936', { p: [s * 0.095, 0.6, 0.245] }); k.box(0.04, 0.012, 0.012, '#d9a936', { p: [0, 0.61, 0.25] }).tube([[-0.05, 0.465, 0.18], [0, 0.45, 0.19], [0.06, 0.47, 0.18]], 0.01, '#4a2f86').box(0.11, 0.07, 0.03, '#b8402c', { p: [-0.05, 0.38, 0.185], r: [0, 0, 0.35] }).box(0.11, 0.07, 0.03, '#b8402c', { p: [0.05, 0.38, 0.185], r: [0, 0, -0.35] }).ball(0.026, '#8f2a1c', { p: [0, 0.38, 0.2] }); return k; },
];

// ---------- zar ----------
const SPOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const SIDES = [3, 4, 1, 6, 2, 5]; // +x -x +y -y +z -z
export function die() {
  const mats = SIDES.map((n) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#f5ecd8'; x.fillRect(0, 0, 128, 128);
    for (const i of SPOTS[n]) { const px = 32 + (i % 3) * 32; const py = 32 + Math.floor(i / 3) * 32; const g = x.createRadialGradient(px - 3, py - 4, 2, px, py, 13); g.addColorStop(0, n === 1 ? '#7d1c12' : '#0d1c26'); g.addColorStop(1, n === 1 ? '#b8402c' : '#27424f'); x.fillStyle = g; x.beginPath(); x.arc(px, py, n === 1 ? 17 : 12, 0, 7); x.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return new T.MeshPhysicalMaterial({ map: t, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  });
  const m = new T.Mesh(new T.RoundedBoxGeometry(0.95, 0.95, 0.95, 5, 0.15), mats); m.castShadow = true;
  return m;
}
const NORMAL = { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
export function dieRotation(n, yaw) {
  return new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(...NORMAL[n]), new T.Vector3(0, 1, 0)));
}
