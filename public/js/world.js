// Sahne: deniz, takımada, ışık, kamera ve bütün hareketler. Kuralları bilmez.
import * as T from '../vendor/three.js';
import { TILES, DISTRICTS, CHARACTERS } from './data.js';
import { Kit, MATTE, EARTH, GLAZE, LAMP, rnd, stall, workshop, tower, LOT, SPOT, FIGURE, lighthouse, pine, bush, die, dieRotation } from './models.js';

const N = TILES.length; const V = T.Vector3;
const LAND_Y = { coast: 0.34, hill: 0.62, other: 0.46 };
const kindOf = (i) => (TILES[i].d === undefined ? 'other' : DISTRICTS[TILES[i].d].terrain);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const i = Math.floor(x); const j = Math.floor(z); const f = smooth(0, 1, x - i); const g = smooth(0, 1, z - j);
  return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g;
}

export function createWorld(canvas) {
  const small = matchMedia('(max-width:860px)').matches; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const full = new URLSearchParams(location.search).get('kalite') === 'tam'; // hız düşünce çözünürlüğü kısma
  let ratio = Math.min(devicePixelRatio, small ? 1.75 : 2); renderer.setPixelRatio(ratio);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); const camera = new T.PerspectiveCamera(32, 1, 1, 160);
  scene.fog = new T.Fog('#c9d8d4', 45, 110);
  const sun = new T.DirectionalLight('#ffe0b0', 3.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1536 : 3072);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004;
  const sky = new T.HemisphereLight('#cfe6f5', '#8a7a58', 1.1); scene.add(sun, sun.target, sky);

  // Gökyüzü yalnızca yansımalar için kullanılır
  const dome = new T.Mesh(new T.SphereGeometry(80, 24, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { night: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); vec3 c = mix(vec3(.95,.78,.58), vec3(.32,.52,.78), smoothstep(0.,.6,d.y)); c = mix(c, vec3(.16,.22,.2), step(d.y,0.)); c += vec3(6.,4.6,3.)*pow(max(dot(d, normalize(vec3(-.6,.62,.5))),0.),90.); gl_FragColor = vec4(c,1.); }' }));
  const envScene = new T.Scene(); envScene.add(dome); const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.02).texture; scene.environmentIntensity = 0.42;

  let ring = []; let tall = false; let isleR = [5.4, 3.5]; let boardGroup = null; let rect = { x: 0, y: 0, w: 1, h: 1 };
  const islets = []; const tokens = []; const fx = new Set(); const board = new T.Group(); scene.add(board);
  let players = []; let marks = []; let mode = 'home'; let focusAt = null;

  // ---------- deniz ----------
  const distTex = new T.DataTexture(new Uint8Array(256 * 256 * 4), 256, 256, T.RGBAFormat); distTex.magFilter = distTex.minFilter = T.LinearFilter;
  const water = new T.Mesh(new T.PlaneGeometry(260, 260, 1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, uniforms: { t: { value: 0 }, dist: { value: distTex }, night: { value: 0 }, high: { value: 0 }, haze: { value: 40 }, fogC: { value: scene.fog.color } },
    vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix*vec4(position,1.); w = q.xyz; gl_Position = projectionMatrix*viewMatrix*q; }',
    fragmentShader: `varying vec3 w; uniform float t, night, high, haze; uniform sampler2D dist; uniform vec3 fogC;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float wave(vec2 p){ return n(p*.55+vec2(t*.22,t*.1))*1.1 + n(p*1.4-vec2(t*.3,-t*.16))*.5 + n(p*3.6+vec2(-t*.45,t*.5))*.2 + n(p*8.+t*.7)*.07; }
      void main(){
        vec2 p = w.xz; float far = length(w-cameraPosition); float e = .06;
        float a = wave(p); vec3 nn = normalize(vec3((a-wave(p+vec2(e,0)))/e*.2, 1., (a-wave(p+vec2(0,e)))/e*.2));
        nn = normalize(mix(nn, vec3(0,1,0), smoothstep(30.,100.,far)*.8));
        vec3 v = normalize(cameraPosition-w); float fr = .03+.75*pow(1.-max(dot(nn,v),0.),4.);
        vec2 uv = (p+24.)/48.; float d = (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) ? 1. : texture2D(dist, uv).r;
        float edge = smoothstep(0.,.1,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))); d = mix(1.,d,edge);
        vec3 shallow = mix(vec3(.10,.52,.50), vec3(.03,.13,.20), night), deep = mix(vec3(.008,.135,.19), vec3(.004,.022,.055), night);
        vec3 c = mix(shallow, deep, smoothstep(.02,.62,d)) * (.82+.3*a);
        vec3 L = normalize(mix(vec3(-.6,.62,.5), vec3(.45,.6,-.55), night)); vec3 r = reflect(-v,nn);
        vec3 skyc = mix(mix(vec3(.80,.72,.60), vec3(.34,.53,.70), smoothstep(0.,.7,r.y)), vec3(.05,.08,.17), night);
        c = mix(c, skyc, fr);
        c += mix(vec3(1.,.82,.55)*1.3, vec3(.5,.62,.9)*.4, night)*pow(max(dot(r,L),0.), mix(170.,60.,night));
        float lace = n(p*4.+t*.35)*.6 + n(p*9.-t*.5)*.4;
        float shore = smoothstep(.13,.0,d-.02*sin(t*1.1+p.x)); float roll = smoothstep(.75,1.,sin(d*42.+t*1.25+n(p*1.2)*3.))*smoothstep(.36,.08,d);
        float foam = clamp(smoothstep(.42,.72,lace+shore*.55-.12)*shore + roll*smoothstep(.45,.75,lace)*.6, 0., 1.);
        c = mix(c, mix(vec3(.93,.96,.93), vec3(.36,.45,.58), night), foam*.85);
        float al = mix(mix(.5,.7,high), .98, smoothstep(.02,.4,d)); al = max(al, foam);
        c = mix(c, fogC, smoothstep(haze*1.45,haze*3.4,far));
        gl_FragColor = vec4(c, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  water.renderOrder = 2; scene.add(water);
  const seabed = new T.Mesh(new T.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#0c3d45', roughness: 1 })); seabed.position.y = -1.6; scene.add(seabed);
  let tideY = -0.12; let tideGoal = -0.12; let night = 0; let nightGoal = 0;

  // ---------- kara parçaları ----------
  function terrain(rx, rz, height, paint, rings = 18, seg = 56) {
    const pos = []; const col = []; const idx = []; const c = new T.Color();
    for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2; const k = i / rings; const wob = 1 + 0.12 * (noise(Math.cos(a) * 2.2 + rx * 9.1, Math.sin(a) * 2.2 + rz * 3.7) - 0.5) * 2;
      const x = Math.cos(a) * rx * 1.7 * k * wob; const z = Math.sin(a) * rz * 1.7 * k * wob; const q = k * 1.7;
      const y = height(x, z, q); pos.push(x, y, z); c.set(paint(x, z, q, y)); const s = 0.9 + 0.2 * hash(i * 3.1, j * 1.7); col.push(c.r * s, c.g * s, c.b * s);
      if (i < rings) { const p = i * seg + j; const r = i * seg + ((j + 1) % seg); idx.push(p, r, p + seg, r, r + seg, p + seg); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, EARTH); m.receiveShadow = m.castShadow = true; return m;
  }
  const drop = (q, h, from = 0.86) => h - (h + 1.7) * smooth(from, 1.62, q);

  const signs = new Map();
  function paintSign(i, info) {
    const s = signs.get(i); if (!s) return;
    const key = JSON.stringify(info); if (s.key === key) return; s.key = key;
    const x = s.ctx; const t = TILES[i]; const W = 512; const H = 208; const land = t.d !== undefined;
    x.fillStyle = '#f2e6cb'; x.fillRect(0, 0, W, H);
    for (let k = 0; k < 26; k++) { x.fillStyle = `rgba(120,85,40,${0.03 + 0.05 * hash(k, i)})`; x.fillRect(0, hash(i, k) * H, W, 1 + 5 * hash(k, 3)); }
    x.fillStyle = land ? `#${new T.Color(DISTRICTS[t.d].color).multiplyScalar(0.5).getHexString()}` : '#1d4258'; x.fillRect(0, 0, W, land ? 112 : H); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, (land ? 112 : H) - 6, W, 8);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 5; x.shadowOffsetY = 3;
    let f = land ? 112 : 124; do x.font = `800 ${f}px Sofia`; while (x.measureText(t.name).width > W - 22 && (f -= 4)); x.fillText(t.name, W / 2, land ? 57 : H / 2 + 4);
    x.shadowColor = 'transparent';
    if (land) {
      const mine = info.owner !== null; x.fillStyle = '#2a211a'; x.font = '800 100px Sofia'; const cx = mine ? W / 2 + 46 : W / 2 + 22; x.fillText(info.price, cx, 162);
      const tw = x.measureText(info.price).width;
      if (mine) { const im = api.portraits[info.owner]; x.fillStyle = CHARACTERS[info.owner].color; x.beginPath(); x.arc(cx - tw / 2 - 66, 154, 48, 0, 7); x.fill(); if (im) x.drawImage(im, cx - tw / 2 - 110, 110, 88, 88); if (info.partner !== null) { x.fillStyle = CHARACTERS[info.partner].color; x.beginPath(); x.arc(W - 40, 164, 32, 0, 7); x.fill(); const q = api.portraits[info.partner]; if (q) x.drawImage(q, W - 70, 134, 60, 60); } } else { const g = x.createRadialGradient(cx - tw / 2 - 44, 144, 3, cx - tw / 2 - 36, 154, 28); g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#f0c8b8'); g.addColorStop(1, '#a8705f'); x.fillStyle = g; x.beginPath(); x.arc(cx - tw / 2 - 38, 154, 26, 0, 7); x.fill(); }
    }
    s.tex.needsUpdate = true;
  }

  function buildBoard() {
    board.clear(); islets.length = 0; signs.clear(); marks = [];
    const a = tall ? 7.1 : 13; const b = tall ? 12.6 : 8.1; const e = 2 / 2.9; const pts = []; const M = 3000;
    for (let k = 0; k <= M; k++) { const t = Math.PI / 2 + (k / M) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t); pts.push([a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]); }
    const len = [0]; for (let k = 1; k <= M; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    let k = 0; ring = TILES.map((_, i) => { while (len[k] < (len[M] * i) / N) k++; return new V(pts[k][0], LAND_Y[kindOf(i)], pts[k][1]); });
    const size = tall ? 0.9 : 0.97;

    ring.forEach((c, i) => {
      const g = new T.Group(); g.position.set(c.x, 0, c.z); g.userData.i = i; const t = TILES[i]; const h = c.y; const col = t.d === undefined ? null : DISTRICTS[t.d].color;
      const grass = kindOf(i) === 'hill';
      g.add(terrain(size, size, (x, z, q) => drop(q, h) + (q > 0.9 && q < 1.5 ? (noise(x * 5 + i, z * 5) - 0.5) * 0.16 : 0) - (t.kind === 'whirl' && q < 0.7 ? 0.9 * (1 - q / 0.7) : 0), (x, z, q, y) => (y < -0.28 ? '#4c5a55' : q > 0.98 ? (grass ? (q < 1.12 ? '#8d8573' : '#7a7566') : '#e2c48c') : grass ? '#7f9a55' : '#dcc291'), 16, 44));
      const kit = new Kit();
      if (col) for (let j = 0; j < 26; j++) { const an = (j / 26) * 6.283; kit.box(0.2, 0.09, 0.13, col, { p: [Math.sin(an) * size * 0.86, h + 0.01, Math.cos(an) * size * 0.86], r: [0, an, 0], jitter: 0.14, bevel: 0.35 }); }
      else for (let j = 0; j < 16; j++) { const an = j * 0.3927 + rnd() * 0.2; kit.ball(0.07 + rnd() * 0.05, '#9d978a', { p: [Math.sin(an) * size * 0.88, h, Math.cos(an) * size * 0.88], s: [1.2, 0.7, 1], jitter: 0.2 }); }
      if (t.d !== undefined) for (let j = 0; j < 4; j++) { const an = 2.2 + j * 0.62; if (grass) kit.put(bush(0.5), { p: [Math.sin(an) * size * 0.68, h, Math.cos(an) * size * 0.68] }); else kit.ball(0.05, '#b9ad99', { p: [Math.sin(an) * size * 0.7, h, Math.cos(an) * size * 0.7], jitter: 0.2 }); }
      // Tabela
      kit.box(1.78, 0.78, 0.07, '#5b3a22', { p: [0, h + 0.2, size * 0.9], r: [-0.62, 0, 0], bevel: 0.3 });
      g.add(kit.build());
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 208; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
      const face = new T.Mesh(new T.PlaneGeometry(1.68, 0.683), new T.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 })); face.rotation.x = -0.62; face.position.set(0, h + 0.232, size * 0.9 + 0.024); g.add(face); signs.set(i, { ctx: cv.getContext('2d'), tex, face });
      const slot = new T.Group(); slot.position.set(0, h, -0.3); if (t.d === undefined) slot.add(SPOT[t.kind]().build(t.kind === 'bottle' || t.kind === 'diver' ? GLAZE : MATTE)); g.add(slot);
      const halo = new T.Mesh(new T.RingGeometry(size * 0.93, size * 1.12, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); halo.position.y = h + 0.07; halo.renderOrder = 4; g.add(halo);
      islets.push({ g, slot, halo, h, size, level: -1, flag: null, flagKey: '' }); board.add(g);
    });

    // Adacıkları bağlayan tahta köprüler
    const br = new Kit();
    ring.forEach((c, i) => { const n = ring[(i + 1) % N]; const d = Math.hypot(n.x - c.x, n.z - c.z); const yaw = Math.atan2(n.x - c.x, n.z - c.z); const from = (size * 0.95) / d; for (let j = 0; j < 7; j++) { const t = from + (1 - 2 * from) * ((j + 0.5) / 7); br.box(0.46, 0.05, ((1 - 2 * from) * d) / 7.6, '#94683e', { p: [c.x + (n.x - c.x) * t, c.y + (n.y - c.y) * t - 0.06 * Math.sin(((j + 0.5) / 7) * Math.PI) + 0.02, c.z + (n.z - c.z) * t], r: [0, yaw, 0], jitter: 0.22 }); } for (const s of [-1, 1]) br.tube([[0, 0.02], [0.5, -0.08], [1, 0.02]].map(([t, y]) => { const u = from + (1 - 2 * from) * t; return [c.x + (n.x - c.x) * u + Math.cos(yaw) * 0.24 * s, c.y + (n.y - c.y) * u + y + 0.12, c.z + (n.z - c.z) * u - Math.sin(yaw) * 0.24 * s]; }), 0.014, '#cdb98c'); });
    board.add(br.build());

    // Orta ada
    isleR = tall ? [3.7, 6.1] : [6.6, 3.7]; const [rx, rz] = isleR; const hx = tall ? 0 : -rx * 0.42; const hz = tall ? -rz * 0.42 : -rz * 0.25;
    const H = (x, z) => { const q = Math.hypot(x / rx, z / rz); const hill = 1.5 * Math.exp(-(((x - hx) / 1.9) ** 2 + ((z - hz) / 1.35) ** 2)); return drop(q, 0.5 + hill + (noise(x * 0.9, z * 0.9) - 0.5) * 0.22 * smooth(1, 0.6, q), 0.9); };
    api.plaza = tall ? new V(0, 0.62, rz * 0.4) : new V(rx * 0.44, 0.62, 0.5); const pz = api.plaza;
    const flat = (x, z) => { const m = smooth(2.1, 1.5, Math.hypot(x - pz.x, z - pz.z)); return H(x, z) * (1 - m) + 0.55 * m; };
    board.add(terrain(rx, rz, (x, z) => flat(x, z), (x, z, q, y) => (y < -0.2 ? '#4c5a55' : q > 0.93 ? '#e2c48c' : y > 1.55 ? '#7f8f58' : noise(x * 1.6, z * 1.6) > 0.55 ? '#6f8f48' : '#7f9f52'), 44, 110));
    const kit = new Kit();
    kit.cyl(1.55, 1.62, 0.12, '#8f8674', { p: [pz.x, 0.58, pz.z], seg: 48 });
    for (let r = 0; r < 5; r++) { const n = 8 + r * 8; for (let j = 0; j < n; j++) { const an = (j / n) * 6.283; const R = 0.17 + r * 0.31; kit.box((6.283 * R) / n * 0.94, 0.05, 0.28, r === 4 ? '#8c5f45' : '#c4b99f', { p: [pz.x + Math.sin(an) * R, 0.64, pz.z + Math.cos(an) * R], r: [0, an, 0], jitter: 0.12, bevel: 0.3 }); } }
    kit.put(lighthouse(), { p: [hx, H(hx, hz) - 0.08, hz], s: 0.92 });
    const homes = tall ? [[-1.9, 0.2, 0.5], [1.8, -0.2, -0.4], [-2.2, 1.6, 0.8], [2.1, -1.8, -0.8], [-1.9, -3.6, 0.6], [0.6, 5, 0.1]] : [[-0.5, 1.7, 0.2], [-2.1, 1.85, -0.15], [-4.6, 0.9, 0.7], [0.2, -1.9, 0.1], [1.7, -2.15, -0.2], [-5, -0.7, 1.1]];
    homes.forEach(([x, z, r], j) => { kit.put((j === 3 ? tower : workshop)(['#b8492f', '#a8432c', '#c25a38'][j % 3]), { p: [x, flat(x, z) - 0.03, z], r, s: 0.92 }); });
    for (let j = 0, made = 0; j < 400 && made < 34; j++) { const x = (rnd() * 2 - 1) * rx * 0.9; const z = (rnd() * 2 - 1) * rz * 0.9; if (Math.hypot(x / rx, z / rz) > 0.86 || Math.hypot(x - pz.x, z - pz.z) < 2 || Math.hypot(x - hx, z - hz) < 0.85 || homes.some((o) => Math.hypot(x - o[0], z - o[1]) < 0.75)) continue; kit.put(made % 3 ? pine(0.8 + rnd() * 0.7) : bush(1 + rnd()), { p: [x, flat(x, z) - 0.03, z] }); made++; }
    for (let j = 0; j < 9; j++) { const an = (j / 9) * 6.283 + 0.2; const x = pz.x + Math.sin(an) * 1.75; const z = pz.z + Math.cos(an) * 1.75; kit.cyl(0.02, 0.028, 0.5, '#2d3336', { p: [x, 0.8, z], seg: 8 }).add(new T.SphereGeometry(0.06, 12, 8), 'lamp', { p: [x, 1.08, z] }); }
    board.add(kit.build()); beam.position.set(hx, H(hx, hz) + 2.94, hz);

    const data = distTex.image.data;
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 48 - 24; const z = (j / 255) * 48 - 24; let d = (Math.hypot(x / rx, z / rz) - 1.16) * Math.min(rx, rz);
      for (const c of ring) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - size * 1.14);
      const o = (j * 256 + i) * 4; data[o] = data[o + 1] = data[o + 2] = Math.min(255, Math.max(0, d / 4) * 255); data[o + 3] = 255;
    }
    distTex.needsUpdate = true;
  }

  const beam = new T.Group();
  for (const s of [0, Math.PI]) { const g = new T.CylinderGeometry(1.5, 0.12, 13, 24, 1, true); g.rotateZ(-Math.PI / 2); g.translate(6.6, 0, 0); g.rotateY(s); beam.add(new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float f; void main(){ f = 1.-length(position.xz)/13.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float f; uniform float k; void main(){ gl_FragColor = vec4(vec3(1.,.86,.55)*pow(max(f,0.),1.6)*k*.24, 1.); }' }))); }
  scene.add(beam);
  const lamp = new T.PointLight('#ffb765', 0, 9, 1.6); scene.add(lamp);

  // ---------- kamera ----------
  const cam = { target: new V(), dist: 40, yaw: 0, pitch: 0.86 }; const user = { yaw: 0, zoom: 1 };
  let fit = { target: new V(), dist: 40, pitch: 0.86 };
  const place = (c, target, dist, yaw, pitch) => { c.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist); c.lookAt(target); };
  function resize() {
    const w = innerWidth; const h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h;
    const was = tall; tall = mode === 'game' ? rect.w / rect.h < 1 : false;
    if (was !== tall || !islets.length) { buildBoard(); api.onRebuild?.(); }
    camera.setViewOffset(w, h, w / 2 - (rect.x + rect.w / 2), h / 2 - (rect.y + rect.h / 2), w, h);
    if (mode === 'home') { fit = { target: new V(-1.2, 0.8, 0), dist: Math.max(17, (17 * 0.9) / (rect.w / h)), pitch: 0.34 }; return; }
    const pitch = tall ? 1.0 : 0.84; const probe = new T.PerspectiveCamera(32, w / h, 1, 200); let lo = 10; let hi = 120; const q = new V(); let mid = 0; const target = new V();
    for (let k = 0; k < 24; k++) {
      const d = (lo + hi) / 2; let x = 0; let y0 = 9; let y1 = -9; target.set(0, 0, mid); place(probe, target, d, 0, pitch); probe.updateMatrixWorld();
      for (const c of ring) for (const [dx, dy, dz] of [[1.1, 0, 0], [-1.1, 0, 0], [0, 1.6, -0.3], [0, 0, 1.4]]) { q.set(c.x + dx, c.y + dy, c.z + dz).project(probe); x = Math.max(x, Math.abs(q.x)); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      mid -= ((y1 + y0) / 2) * d * 0.35; if (x > rect.w / w || (y1 - y0) / 2 > rect.h / h) lo = d; else hi = d;
    }
    fit = { target: new V(0, 0, mid), dist: hi, pitch };
  }
  addEventListener('resize', () => api.onResize?.());

  // ---------- parmak, fare ----------
  const ray = new T.Raycaster(); let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: user.yaw, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag || mode !== 'game') return; const dx = e.clientX - drag.x; if (Math.abs(dx) + Math.abs(e.clientY - drag.y) > 8) drag.moved = true; if (drag.moved) user.yaw = T.MathUtils.clamp(drag.yaw - dx * 0.003, -0.55, 0.55); });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved && mode === 'game') { ray.setFromCamera(new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); const hit = ray.intersectObjects(islets.map((x) => x.g), true)[0]; let o = hit?.object; while (o && o.userData.i === undefined) o = o.parent; if (o) api.onPick?.(o.userData.i); }
    drag = null;
  });
  canvas.addEventListener('wheel', (e) => { if (mode !== 'game') return; e.preventDefault(); user.zoom = T.MathUtils.clamp(user.zoom * (1 + e.deltaY * 0.0008), 0.5, 1.1); }, { passive: false });

  // ---------- canlandırma ----------
  function tween(ms, step) {
    return new Promise((done) => { if (ms < 20 || document.hidden) { step(1); done(); return; } const o = { at: performance.now(), ms, step, done }; fx.add(o); });
  }
  const dice = [die(), die()]; dice.forEach((d) => { d.visible = false; scene.add(d); });
  const stand = (p, i) => { const c = ring[i]; const many = players.length; const s = (p - (many - 1) / 2) * 0.42; return new V(c.x + s, c.y + 0.02, c.z + 0.16 - Math.abs(s) * 0.12); };
  let last = performance.now(); let slow = 0; let clock = 0; let stopped = false;
  function frame(now) {
    if (stopped) return; requestAnimationFrame(frame); if (document.hidden) return;
    const gap = Math.min(0.1, (now - last) / 1000); last = now; clock += calm ? 0 : gap;
    if (gap > 0.034) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 45 && !full && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); slow = 0; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }
    for (const o of fx) { const t = Math.min(1, (now - o.at) / o.ms); if (t >= 0) o.step(t); if (t === 1) { fx.delete(o); o.done(); } }
    draw(gap);
  }
  function draw(gap) {
    const f = 1 - Math.exp(-gap * 3.2);
    tideY += (tideGoal - tideY) * (1 - Math.exp(-gap * 1.1)); water.position.y = tideY + (calm ? 0 : Math.sin(clock * 0.8) * 0.018);
    night += (nightGoal - night) * (1 - Math.exp(-gap * 0.7));
    sun.color.set('#ffdca8').lerp(new T.Color('#9db8f0'), night); sun.intensity = 3.5 - night * 2.3; sun.position.set(-13 + night * 23, 20, 11 - night * 20); sky.intensity = 1.1 - night * 0.6; scene.environmentIntensity = 0.42 - night * 0.3;
    scene.fog.color.set('#c5d3cc').lerp(new T.Color('#0d1930'), night); scene.background = scene.fog.color; LAMP.emissiveIntensity = 0.35 + night * 3.2; lamp.intensity = night * 9; if (api.plaza) lamp.position.set(api.plaza.x, 2.2, api.plaza.z);
    const u = water.material.uniforms; u.t.value = clock; u.haze.value = Math.max(24, cam.dist); scene.fog.near = u.haze.value * 1.45; scene.fog.far = u.haze.value * 3.4; u.night.value = night; u.high.value = smooth(-0.12, 0.24, tideY);
    beam.rotation.y = clock * 0.35; beam.children.forEach((m) => { m.material.uniforms.k.value = 0.12 + night * 1.1; });
    islets.forEach((x, i) => { const on = marks.includes(i); x.halo.material.opacity += ((on ? 0.75 + 0.25 * Math.sin(clock * 5) : 0) - x.halo.material.opacity) * 0.2; if (x.flag) { const c = x.flag.geometry.attributes.position; for (let v = 0; v < c.count; v++) { const q = c.getX(v); c.setZ(v, Math.sin(q * 9 - clock * 5 + i) * 0.05 * q * 2); } c.needsUpdate = true; } });
    tokens.forEach((k, p) => { if (!k.busy) { k.g.position.lerp(stand(p, k.pos), f); k.g.rotation.y += (0 - k.g.rotation.y) * f; k.g.children[0].scale.y = k.active ? 1 + Math.abs(Math.sin(clock * 3.4)) * 0.045 : 1; } });
    let goal = fit; if (mode === 'home') { goal = { ...fit }; cam.yaw += ((calm ? 0.4 : 0.4 + Math.sin(clock * 0.07) * 0.7) - cam.yaw) * f; } else { cam.yaw += (user.yaw - cam.yaw) * f * 1.6; if (focusAt) goal = { target: new V().copy(fit.target).lerp(focusAt, tall ? 0.62 : 0.55), dist: fit.dist * (tall ? 0.62 : 0.66), pitch: fit.pitch - 0.14 }; }
    cam.target.lerp(goal.target, f); cam.dist += (goal.dist * (mode === 'game' ? user.zoom : 1) - cam.dist) * f; cam.pitch += (goal.pitch - cam.pitch) * f;
    place(camera, cam.target, cam.dist, cam.yaw, cam.pitch); renderer.render(scene, camera);
  }

  const pearl = new T.SphereGeometry(0.1, 16, 12); const pearlMat = new T.MeshPhysicalMaterial({ color: '#fde6dc', roughness: 0.22, clearcoat: 1, metalness: 0.05 });
  const api = {
    portraits: [], props: {}, plaza: null,
    render: () => draw(0.5),
    setMode(m, r) { mode = m; rect = r; user.yaw = 0; user.zoom = 1; focusAt = null; resize(); if (m === 'home') { nightGoal = 0; tideGoal = -0.12; tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; players = []; dice.forEach((d) => { d.visible = false; }); marks = []; islets.forEach((_, i) => { paintSign(i, { owner: null, partner: null, price: TILES[i].price }); setLot(i, 0, null); }); } },
    setRect(r) { rect = r; resize(); },
    settle() { tideY = tideGoal; night = nightGoal; },
    snap() { cam.target.copy(fit.target); cam.dist = fit.dist; cam.pitch = fit.pitch; cam.yaw = mode === 'home' ? 0.4 : 0; tideY = tideGoal; night = nightGoal; },
    setPlayers(list) {
      tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; players = list;
      list.forEach((q, p) => { const g = new T.Group(); const body = FIGURE[q.char](CHARACTERS[q.char].color).build(GLAZE); body.scale.setScalar(1); g.add(body); g.scale.setScalar(1.2); g.position.copy(stand(p, q.pos)); scene.add(g); tokens.push({ g, pos: q.pos, busy: false, active: false }); });
    },
    // info: [{owner, partner, level, price, union}] , owner karakter numarasıdır
    sync(info, state) {
      info.forEach((x, i) => { paintSign(i, x ?? {}); if (x) setLot(i, x.level, x.owner, x.union); });
      state.players.forEach((q, p) => { const k = tokens[p]; if (!k) return; k.pos = q.pos; k.g.visible = !q.out; k.active = state.turn === p && state.phase !== 'over'; });
      this.tide(state.tide === 'high'); nightGoal = smooth(11, 17, state.round);
    },
    tide(high) { tideGoal = high ? 0.24 : -0.12; },
    mark(list) { marks = list; },
    focus(p) { focusAt = p === null ? null : tokens[p] ? stand(p, tokens[p].pos) : null; },
    async walk(p, path, ms, onStep) {
      const k = tokens[p]; k.busy = true;
      for (const i of path) {
        const a = k.g.position.clone(); const b = stand(p, i); const yaw = Math.atan2(b.x - a.x, b.z - a.z); k.pos = i; focusAt = b;
        await tween(ms, (t) => { const e = ease(t); k.g.position.lerpVectors(a, b, e); k.g.position.y += Math.sin(t * Math.PI) * 0.55; const turn = Math.atan2(Math.sin(yaw - k.g.rotation.y), Math.cos(yaw - k.g.rotation.y)); k.g.rotation.y += turn * 0.35; const q = t > 0.85 ? 1 - (t - 0.85) * 1.1 : 1 + Math.sin(t * Math.PI) * 0.08; k.g.children[0].scale.set(2 - q, q, 2 - q); });
        k.g.children[0].scale.set(1, 1, 1); onStep?.(i);
      }
      k.busy = false;
    },
    async roll(values, ms, onHit) {
      focusAt = api.plaza.clone(); const pz = api.plaza;
      await Promise.all(dice.map((d, i) => {
        const end = new V(pz.x + (i ? 0.52 : -0.5) + (rnd() - 0.5) * 0.3, 0.98, pz.z + (rnd() - 0.5) * 0.7); const start = new V(pz.x + (i ? 2.2 : 1.4), 3.6, pz.z + 3.4); const q = dieRotation(values[i], rnd() * 6.28); const ax = new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); const spin = new T.Quaternion(); d.visible = true; let hits = 0;
        return tween(ms + i * 110, (t) => {
          const u = 1 - (1 - t) ** 1.7; d.position.lerpVectors(start, end, u); let y; const seg = [[0, 0.38, 2.6], [0.38, 0.66, 0.95], [0.66, 0.85, 0.34], [0.85, 1, 0.08]];
          const n = seg.findIndex((s) => t <= s[1]); const s = seg[Math.max(0, n)]; const v = (t - s[0]) / (s[1] - s[0]); y = n === 0 ? s[2] * (1 - v * v) : 4 * s[2] * v * (1 - v);
          d.position.y = end.y + Math.max(0, y); if (n > hits) { hits = n; onHit?.(n); }
          spin.setFromAxisAngle(ax, (1 - u) * 17); d.quaternion.copy(q).premultiply(spin);
        });
      }));
    },
    hideDice() { dice.forEach((d) => { d.visible = false; }); },
    showDice(values) { dice.forEach((d, i) => { if (d.visible) return; d.visible = true; d.position.set(api.plaza.x + (i ? 0.5 : -0.5), 0.98, api.plaza.z); d.quaternion.copy(dieRotation(values[i], i + 0.4)); }); },
    // İnciler ödeyenden alana uçar; null banka, yani deniz feneridir
    async pay(from, to, amount, ms) {
      const at = (p) => (p === null ? beam.position.clone() : tokens[p].g.position.clone().setY(tokens[p].g.position.y + 0.9)); const a = at(from); const b = at(to); const n = Math.min(14, 3 + Math.round(amount / 30));
      await Promise.all(Array.from({ length: n }, async (_, i) => {
        const m = new T.Mesh(pearl, pearlMat); m.castShadow = true; m.position.copy(a); scene.add(m); const w = new V((rnd() - 0.5) * 0.6, rnd() * 0.5, (rnd() - 0.5) * 0.6); m.visible = false;
        await tween(1 + i * 34 * (ms / 700), () => {}); m.visible = true;
        await tween(ms, (t) => { const e = ease(t); m.position.lerpVectors(a, b, e).addScaledVector(w, Math.sin(t * 3.14)); m.position.y += Math.sin(t * Math.PI) * 2.1; }); scene.remove(m);
      }));
    },
    async rise(i, x, ms) { setLot(i, x.level, x.owner, x.union); paintSign(i, x); const { slot } = islets[i]; await tween(ms, (t) => { const c = 1.9; const u = t - 1; const s = 1 + (c + 1) * u ** 3 + c * u ** 2; slot.scale.set(1, Math.max(0.01, s), 1); }); slot.scale.set(1, 1, 1); },
    lookAt(i) { focusAt = ring[i].clone(); },
    async sink(p, ms) { const k = tokens[p]; k.busy = true; const y = k.g.position.y; await tween(ms, (t) => { k.g.position.y = y - t * 2.4; k.g.rotation.z = t * 0.9; k.g.rotation.y += 0.05; }); k.g.visible = false; k.busy = false; },
    dispose() { stopped = true; },
  };
  const COLOR = (d) => new T.Color(DISTRICTS[d].color).lerp(new T.Color('#8a4a34'), 0.35);
  function setLot(i, level, owner, union) {
    const x = islets[i]; const t = TILES[i]; if (t.d === undefined) return;
    if (x.level !== level) { x.level = level; x.slot.children.slice().forEach((c) => { x.slot.remove(c); c.traverse?.((m) => m.geometry?.dispose()); }); const k = level ? [stall, workshop, tower][level - 1](COLOR(t.d)) : LOT[t.d](); const g = k.build(); g.scale.setScalar([0.95, 0.95, 0.92, 0.95][level]); x.slot.add(g); }
    const key = `${owner}/${!!union}`; if (x.flagKey === key) return; x.flagKey = key;
    if (x.pole) { x.g.remove(x.pole); x.pole = null; x.flag = null; }
    if (owner !== null && owner !== undefined) {
      const c = CHARACTERS[owner].color; const k = new Kit(); k.cyl(0.018, 0.024, 1.5, '#5b3a22', { p: [0, 0.75, 0], seg: 8 }).ball(0.04, union ? '#ffd24a' : '#d9b04a', { p: [0, 1.52, 0] }); const g = k.build();
      const cloth = new T.PlaneGeometry(0.62, 0.36, 10, 1); cloth.translate(0.31, 0, 0); x.flag = new T.Mesh(cloth, new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: 0.8 })); x.flag.position.y = 1.3; x.flag.castShadow = true; g.add(x.flag);
      if (union) { const c2 = new T.PlaneGeometry(0.5, 0.14, 10, 1); c2.translate(0.25, 0, 0); const m = new T.Mesh(c2, new T.MeshStandardMaterial({ color: '#ffd24a', side: T.DoubleSide })); m.position.y = 1.02; g.add(m); }
      g.position.set(-x.size * 0.72, x.h, -0.28); x.g.add(g); x.pole = g;
    }
  }

  // Karakter ve eşya resimleri aynı modellerden çekilir
  function photos() {
    const S = 220; renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0, 0); const sc = new T.Scene(); sc.environment = scene.environment; sc.environmentIntensity = 0.55; const l = new T.DirectionalLight('#ffe6c4', 3); l.position.set(-2, 3, 4); const rim = new T.DirectionalLight('#8fc4ff', 1.6); rim.position.set(3, 2, -3); sc.add(l, rim, new T.HemisphereLight('#dcecff', '#a08a68', 1)); const c = new T.PerspectiveCamera(24, 1, 0.1, 20);
    const shoot = (obj, y, d, yaw) => { sc.add(obj); obj.rotation.y = yaw; c.position.set(0, y + 0.12, d); c.lookAt(0, y, 0); renderer.render(sc, c); const o = document.createElement('canvas'); o.width = o.height = S; o.getContext('2d').drawImage(canvas, 0, 0); sc.remove(obj); return o; };
    api.portraits = CHARACTERS.map((q, i) => shoot(FIGURE[i](q.color).build(GLAZE), [0.66, 0.5, 0.67, 0.6][i], [1.75, 2.35, 1.8, 2.05][i], 0.28)); api.props.shell = shoot(SPOT.diver().build(GLAZE), 0.16, 3.1, 0); api.props.bottle = shoot(SPOT.bottle().build(GLAZE), 0.2, 3.1, 0);
    renderer.setClearColor(0, 1);
  }
  photos(); resize(); requestAnimationFrame(frame);
  return api;
}
