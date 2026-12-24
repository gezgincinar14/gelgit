// Sahne: masada duran, reçine denizli el yapımı bir maket. Kuralları bilmez.
import * as T from '../vendor/three.js';
import { TILES, DISTRICTS, CHARACTERS } from './data.js';
import { Kit, MATTE, EARTH, GLAZE, LAMP, rnd, stall, workshop, tower, LOT, SPOT, FIGURE, lighthouse, pine, bush, die, dieRotation, woodTexture } from './models.js';

const N = TILES.length; const V = T.Vector3;
const LAND_Y = { coast: 0.32, hill: 0.58, other: 0.42 };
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
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); const camera = new T.PerspectiveCamera(32, 1, 1, 160);
  scene.background = new T.Color('#160d08');
  const sun = new T.DirectionalLight('#fff1dc', 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1536 : 3072);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 }); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; sun.shadow.bias = -0.0004;
  const sky = new T.HemisphereLight('#dfe7ea', '#4a3526', 0.55); scene.add(sun, sun.target, sky);

  // Gökyüzü yalnızca yansımalar için kullanılır
  const envScene = new T.Scene(); const box = (w, h, x, y, z, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); };
  envScene.add(new T.Mesh(new T.SphereGeometry(60, 16, 12), new T.MeshBasicMaterial({ color: '#3a332d', side: T.BackSide })));
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(9, 9, -26 + a * 3.6, 24 + b * 5, 12 - a * 5, [9, 9.6, 10.5]);
  box(30, 14, 28, 18, -8, [1.1, 0.85, 0.6]); box(70, 70, 0, -20, 0, [0.16, 0.1, 0.07]); const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.03).texture; scene.environmentIntensity = 0.6;

  // Yakın çekim maket hissi: odak bandının üstü ve altı yumuşar
  const film = new T.WebGLRenderTarget(4, 4, { samples: 4, type: T.HalfFloatType }); const edge = { value: new T.Vector2(1, 1) };
  const lens = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { img: { value: film.texture }, px: { value: new T.Vector2() }, mid: { value: new T.Vector2(0.5, 0.3) }, amt: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D img; uniform vec2 px, mid; uniform float amt;
      void main(){ float k = smoothstep(mid.y, mid.y+.34, abs(u.y-mid.x))*amt; vec3 c = texture2D(img,u).rgb; float w = 1.;
        if (k > .02) for (int i=0;i<18;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/18.); vec3 q = texture2D(img, u+vec2(cos(a),sin(a))*r*k*px).rgb; c += min(q, vec3(4.)); w += 1.; }
        c /= w; vec2 v = u-.5; c *= 1.-dot(v,v)*.62; gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); lens.frustumCulled = false; const lensScene = new T.Scene(); lensScene.add(lens); const flat2 = new T.PerspectiveCamera();
  function show() { renderer.setRenderTarget(film); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(lensScene, flat2); }
  function sizeFilm() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); film.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)); lens.material.uniforms.px.value.set(0.009 * innerHeight / innerWidth, 0.009); }

  let ring = []; let tall = false; let isleR = [5.4, 3.5]; let boardGroup = null; let rect = { x: 0, y: 0, w: 1, h: 1 };
  const islets = []; const tokens = []; const fx = new Set(); const board = new T.Group(); scene.add(board);
  let players = []; let marks = []; let mode = 'home'; let focusAt = null;

  // ---------- deniz ----------
  const distTex = new T.DataTexture(new Uint8Array(256 * 256 * 4), 256, 256, T.RGBAFormat); distTex.magFilter = distTex.minFilter = T.LinearFilter;
  const water = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, uniforms: { t: { value: 0 }, dist: { value: distTex }, night: { value: 0 }, high: { value: 0 } },
    vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix*vec4(position,1.); w = q.xyz; gl_Position = projectionMatrix*viewMatrix*q; }',
    fragmentShader: `varying vec3 w; uniform float t, night, high; uniform sampler2D dist; 
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float wave(vec2 p){ return n(p*.55+vec2(t*.22,t*.1))*1.1 + n(p*1.4-vec2(t*.3,-t*.16))*.5 + n(p*3.6+vec2(-t*.45,t*.5))*.2 + n(p*8.+t*.7)*.07; }
      // Pencere: dört camlı, kenarları yumuşak bir ışık alanı
      float pane(vec3 r){ vec3 c = normalize(vec3(-.62,.66,.36)); if (dot(r,c)<.2) return 0.; vec3 u = normalize(cross(vec3(0,1,0),c)), v = cross(c,u);
        vec2 q = vec2(dot(r,u),dot(r,v))/dot(r,c); vec2 a = abs(q)/vec2(.34,.42);
        float f = smoothstep(1.06,.94,a.x)*smoothstep(1.06,.94,a.y); return f*(1.-.85*max(smoothstep(.09,.04,a.x),smoothstep(.07,.03,a.y))); }
      void main(){
        vec2 p = w.xz; float e = .05; float a = wave(p);
        vec3 nn = normalize(vec3((a-wave(p+vec2(e,0)))/e*.085, 1., (a-wave(p+vec2(0,e)))/e*.085));
        vec3 v = normalize(cameraPosition-w); float fr = .035+.9*pow(1.-max(dot(nn,v),0.),5.);
        vec2 uv = (p+24.)/48.; float d = texture2D(dist, uv).r;
        vec3 shallow = mix(vec3(.16,.50,.46), vec3(.05,.13,.16), night), mid = mix(vec3(.02,.27,.30), vec3(.01,.06,.10), night), deep = mix(vec3(.004,.10,.15), vec3(.003,.02,.045), night);
        vec3 c = mix(shallow, mid, smoothstep(.0,.2,d)); c = mix(c, deep, smoothstep(.16,.62,d)); c *= .93+.09*a;
        vec3 r = reflect(-v,nn); vec3 room = mix(vec3(.20,.17,.15), vec3(.05,.045,.05), night);
        c = mix(c, room, fr) + pane(r)*mix(vec3(.62,.68,.74), vec3(.05,.07,.11), night)*(.16+fr);
        float lace = n(p*5.+t*.12)*.55 + n(p*13.)*.45; float line = smoothstep(.055,.0,abs(d-.035-.012*sin(t*.7+p.x*1.7)));
        float foam = line*smoothstep(.34,.62,lace) + smoothstep(.03,.0,d)*.5;
        c = mix(c, mix(vec3(.90,.93,.90), vec3(.30,.34,.38), night), clamp(foam,0.,1.)*.8);
        gl_FragColor = vec4(c, clamp(mix(mix(.42,.62,high), .985, smoothstep(.0,.4,d)) + foam*.3, 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  water.renderOrder = 2; scene.add(water);
  // Masa ve tepsi
  const tableTex = woodTexture('#5a3b28', '#1d100a', 5); tableTex.repeat.set(3, 3);
  const desk = new T.Mesh(new T.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tableTex, roughness: 0.55, envMapIntensity: 0.7 })); desk.position.y = -1.75; desk.receiveShadow = true; scene.add(desk);
  const rimTex = woodTexture('#b98a58', '#5d3a1f'); rimTex.repeat.set(0.16, 0.16); const rimMat = new T.MeshPhysicalMaterial({ map: rimTex, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 }); let tray = null;
  // Yuvarlak köşeli çerçeve, halka halinde örülür
  function buildTray(hw, hd, rad) {
    const loop = (g, y) => { const o = []; const r = rad + g; for (const [cx, cz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 14; k++) { const a = (a0 + k / 14) * Math.PI / 2; o.push([cx * (hw - rad) + Math.cos(a) * r, y, cz * (hd - rad) + Math.sin(a) * r]); } return o; };
    const prof = [[0, -1.7], [0, 0.36], [0.05, 0.45], [0.14, 0.49], [0.62, 0.49], [0.72, 0.44], [0.78, 0.34], [0.78, -1.75]]; const pos = []; const uv = []; const idx = []; let run = 0;
    prof.forEach(([g, y], a) => { if (a) run += Math.hypot(g - prof[a - 1][0], y - prof[a - 1][1]); const L = loop(g, y); let along = 0; L.forEach((q, b) => { if (b) along += Math.hypot(q[0] - L[b - 1][0], q[2] - L[b - 1][2]); pos.push(...q); uv.push(along, run * 3); }); });
    const m = 60; for (let a = 0; a < prof.length - 1; a++) for (let b = 0; b < m; b++) { const c = (b + 1) % m; idx.push(a * m + b, (a + 1) * m + b, a * m + c, a * m + c, (a + 1) * m + b, (a + 1) * m + c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const o = new T.Group(); const f = new T.Mesh(g, new T.MeshPhysicalMaterial().copy(rimMat)); f.material.side = T.DoubleSide; f.castShadow = f.receiveShadow = true; o.add(f);
    const floor = new T.Mesh(new T.PlaneGeometry(hw * 2, hd * 2).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#0b3a42', roughness: 1 })); floor.position.y = -1.6; o.add(floor);
    // Ön kenara kazınmış ad
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.font = '700 104px Familjen'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '26px'; x.fillStyle = 'rgba(255,226,180,.55)'; x.fillText('Gelgit', 512, 69); x.fillStyle = '#3a2110'; x.fillText('Gelgit', 512, 66); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const name = new T.Mesh(new T.PlaneGeometry(4, 0.5).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 })); name.position.set(0, 0.497, hd + 0.38); o.add(name); return o;
  }
  let tideY = -0.14; let tideGoal = -0.14; let night = 0; let nightGoal = 0;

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
    const s = signs.get(i); if (!s) return; const key = JSON.stringify(info); if (s.key === key) return; s.key = key;
    const x = s.ctx; const t = TILES[i]; const W = 512; const H = 232; const land = t.d !== undefined; const fit = (text, f, w) => { do x.font = `700 ${f}px Familjen`; while (x.measureText(text).width > w && (f -= 4)); };
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (!land) { x.fillStyle = '#f4f5f0'; x.fillRect(0, 0, W, H); x.fillStyle = '#10262b'; fit(t.name, 150, W - 50); x.fillText(t.name, W / 2, H / 2 + 6); s.tex.needsUpdate = true; return; }
    const mine = info.owner !== null && info.owner !== undefined; const col = `#${new T.Color(DISTRICTS[t.d].color).multiplyScalar(0.8).getHexString()}`; const price = String(info.price);
    x.fillStyle = '#f4f5f0'; x.fillRect(0, 0, W, H); x.fillStyle = col; x.fillRect(0, 0, W, tall ? 64 : 104);
    if (!tall) { x.fillStyle = '#fff'; fit(t.name, 96, W - 30); x.fillText(t.name, W / 2, 57); }
    const cy = tall ? 154 : 172; fit(price, tall ? 176 : 124, mine ? 330 : 470); x.fillStyle = '#10262b'; x.fillText(price, mine ? W / 2 + 74 : W / 2, cy + 4);
    if (mine) { const r = tall ? 74 : 58; const cx = r + 24; x.fillStyle = CHARACTERS[info.owner].color; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); const im = api.portraits[info.owner]; if (im) { x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); x.drawImage(im, cx - r, cy - r, r * 2, r * 2); x.restore(); } x.strokeStyle = '#10262b'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); }
    s.tex.needsUpdate = true;
  }

  function buildBoard() {
    board.clear(); islets.length = 0; signs.clear(); marks = [];
    const a = tall ? 5.7 : 10.6; const b = tall ? 9.9 : 5.9; const e = 2 / 2.9; const pts = []; const M = 3000;
    for (let k = 0; k <= M; k++) { const t = Math.PI / 2 + (k / M) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t); pts.push([a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]); }
    const len = [0]; for (let k = 1; k <= M; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    let k = 0; ring = TILES.map((_, i) => { while (len[k] < (len[M] * i) / N) k++; return new V(pts[k][0], LAND_Y[kindOf(i)], pts[k][1]); });
    const size = tall ? 0.92 : 0.95; const hw = a + 1.75; const hd = b + 1.9; if (tray) scene.remove(tray); tray = buildTray(hw, hd, 2.2); scene.add(tray); water.scale.set(hw * 2 - 0.02, 1, hd * 2 - 0.02); edge.value.set(hw, hd);

    ring.forEach((c, i) => {
      const g = new T.Group(); g.position.set(c.x, 0, c.z); g.userData.i = i; const t = TILES[i]; const h = c.y; const col = t.d === undefined ? null : DISTRICTS[t.d].color;
      const grass = kindOf(i) === 'hill';
      g.add(terrain(size, size, (x, z, q) => drop(q, h) + (q > 0.9 && q < 1.5 ? (noise(x * 5 + i, z * 5) - 0.5) * 0.16 : 0), (x, z, q, y) => (y < -0.28 ? '#4c5a55' : q > 0.98 ? (grass ? (q < 1.12 ? '#877f70' : '#716d62') : '#cdb48a') : grass ? '#73834f' : '#c9b186'), 16, 44));
      const kit = new Kit();
      if (col) for (let j = 0; j < 26; j++) { const an = (j / 26) * 6.283; kit.box(0.2, 0.09, 0.13, col, { p: [Math.sin(an) * size * 0.86, h + 0.01, Math.cos(an) * size * 0.86], r: [0, an, 0], jitter: 0.14, bevel: 0.35 }); }
      else for (let j = 0; j < 16; j++) { const an = j * 0.3927 + rnd() * 0.2; kit.ball(0.07 + rnd() * 0.05, '#9d978a', { p: [Math.sin(an) * size * 0.88, h, Math.cos(an) * size * 0.88], s: [1.2, 0.7, 1], jitter: 0.2 }); }
      if (t.d !== undefined) for (let j = 0; j < 4; j++) { const an = 2.2 + j * 0.62; if (grass) kit.put(bush(0.5), { p: [Math.sin(an) * size * 0.68, h, Math.cos(an) * size * 0.68] }); else kit.ball(0.05, '#b9ad99', { p: [Math.sin(an) * size * 0.7, h, Math.cos(an) * size * 0.7], jitter: 0.2 }); }
      // Tabela
      kit.box(1.7, 0.82, 0.07, '#3b2417', { p: [0, h + 0.2, size * 0.9], r: [-0.62, 0, 0], bevel: 0.3 });
      g.add(kit.build());
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 232; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
      const face = new T.Mesh(new T.PlaneGeometry(1.6, 0.725), new T.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.1 })); face.rotation.x = -0.62; face.position.set(0, h + 0.232, size * 0.9 + 0.024); g.add(face); signs.set(i, { ctx: cv.getContext('2d'), tex, face });
      const slot = new T.Group(); slot.position.set(0, h, -0.3); if (t.d === undefined) slot.add(SPOT[t.kind]().build(t.kind === 'bottle' ? GLAZE : MATTE)); g.add(slot);
      const halo = new T.Mesh(new T.RingGeometry(size * 0.93, size * 1.12, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); halo.position.y = h + 0.07; halo.renderOrder = 4; g.add(halo);
      islets.push({ g, slot, halo, h, size, level: -1, flag: null, flagKey: '' }); board.add(g);
    });

    // Adacıkları bağlayan tahta köprüler
    const br = new Kit();
    ring.forEach((c, i) => { const n = ring[(i + 1) % N]; const d = Math.hypot(n.x - c.x, n.z - c.z); const yaw = Math.atan2(n.x - c.x, n.z - c.z); const from = (size * 0.95) / d; for (let j = 0; j < 7; j++) { const t = from + (1 - 2 * from) * ((j + 0.5) / 7); br.box(0.46, 0.05, ((1 - 2 * from) * d) / 7.6, '#94683e', { p: [c.x + (n.x - c.x) * t, c.y + (n.y - c.y) * t - 0.06 * Math.sin(((j + 0.5) / 7) * Math.PI) + 0.02, c.z + (n.z - c.z) * t], r: [0, yaw, 0], jitter: 0.22 }); } for (const s of [-1, 1]) br.tube([[0, 0.02], [0.5, -0.08], [1, 0.02]].map(([t, y]) => { const u = from + (1 - 2 * from) * t; return [c.x + (n.x - c.x) * u + Math.cos(yaw) * 0.24 * s, c.y + (n.y - c.y) * u + y + 0.12, c.z + (n.z - c.z) * u - Math.sin(yaw) * 0.24 * s]; }), 0.014, '#cdb98c'); });
    board.add(br.build());

    // Orta ada
    isleR = tall ? [2.75, 5.3] : [6.0, 2.5]; const [rx, rz] = isleR; const hx = tall ? 0.1 : -rx * 0.45; const hz = tall ? -rz * 0.45 : -rz * 0.2;
    const H = (x, z) => { const q = Math.hypot(x / rx, z / rz); const hill = 1.5 * Math.exp(-(((x - hx) / 1.5) ** 2 + ((z - hz) / 1.05) ** 2)); return drop(q, 0.5 + hill + (noise(x * 0.9, z * 0.9) - 0.5) * 0.22 * smooth(1, 0.6, q), 0.9); };
    api.plaza = tall ? new V(0, 0.62, rz * 0.42) : new V(rx * 0.46, 0.62, 0.1); const pz = api.plaza;
    const flat = (x, z) => { const m = smooth(2, 1.45, Math.hypot(x - pz.x, z - pz.z)); return H(x, z) * (1 - m) + 0.55 * m; };
    board.add(terrain(rx, rz, (x, z) => flat(x, z), (x, z, q, y) => (y < -0.2 ? '#4c5a55' : q > 0.93 ? '#cdb48a' : noise(x * 1.6, z * 1.6) > 0.55 ? '#5f7444' : '#6f8350'), 44, 110));
    const kit = new Kit();
    kit.cyl(1.55, 1.62, 0.12, '#8f8674', { p: [pz.x, 0.58, pz.z], seg: 48 });
    for (let r = 0; r < 5; r++) { const n = 8 + r * 8; for (let j = 0; j < n; j++) { const an = (j / n) * 6.283; const R = 0.17 + r * 0.31; kit.box((6.283 * R) / n * 0.94, 0.05, 0.28, r === 4 ? '#8c5f45' : '#c4b99f', { p: [pz.x + Math.sin(an) * R, 0.64, pz.z + Math.cos(an) * R], r: [0, an, 0], jitter: 0.12, bevel: 0.3 }); } }
    kit.put(lighthouse(), { p: [hx, H(hx, hz) - 0.08, hz], s: 0.8 });
    const homes = tall ? [[-1.35, -0.2, 0.5], [1.3, -0.5, -0.4], [1.4, -2.7, -0.8], [-1.35, -3.3, 0.6], [0.2, 0.1, 0]] : [[-0.4, 1.15, 0.2], [-1.9, 1.35, -0.15], [-4.4, 0.7, 0.7], [0.1, -1.2, 0.1], [-0.9, 0.1, 0.3]];
    homes.forEach(([x, z, r], j) => { kit.put((j === 3 ? tower : workshop)(['#b8492f', '#a8432c', '#c25a38'][j % 3]), { p: [x, flat(x, z) - 0.03, z], r, s: 0.66 }); });
    for (let j = 0, made = 0; j < 500 && made < 44; j++) { const x = (rnd() * 2 - 1) * rx * 0.9; const z = (rnd() * 2 - 1) * rz * 0.9; if (Math.hypot(x / rx, z / rz) > 0.86 || Math.hypot(x - pz.x, z - pz.z) < 2 || Math.hypot(x - hx, z - hz) < 0.85 || homes.some((o) => Math.hypot(x - o[0], z - o[1]) < 0.6)) continue; kit.put(made % 3 ? pine(0.5 + rnd() * 0.5) : bush(0.7 + rnd() * 0.6), { p: [x, flat(x, z) - 0.03, z] }); made++; }
    for (let j = 0; j < 9; j++) { const an = (j / 9) * 6.283 + 0.2; const x = pz.x + Math.sin(an) * 1.72; const z = pz.z + Math.cos(an) * 1.72; kit.cyl(0.016, 0.022, 0.5, '#2d3336', { p: [x, 0.8, z], seg: 8 }).add(new T.SphereGeometry(0.06, 12, 8), 'lamp', { p: [x, 1.08, z] }); }
    board.add(kit.build()); beam.position.set(hx, H(hx, hz) + 2.54, hz);

    const data = distTex.image.data;
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 48 - 24; const z = (j / 255) * 48 - 24; let d = (Math.hypot(x / rx, z / rz) - 1.16) * Math.min(rx, rz); let sum = Math.exp(-3.5 * d);
      for (const c of ring) sum += Math.exp(-3.5 * (Math.hypot(x - c.x, z - c.z) - size * 1.14));
      d = -Math.log(sum + 1e-12) / 3.5; // yumuşak birleşim, kıyılar arasında dikiş izi kalmaz
      const o = (j * 256 + i) * 4; data[o] = data[o + 1] = data[o + 2] = Math.min(255, Math.max(0, d / 4) * 255); data[o + 3] = 255;
    }
    distTex.needsUpdate = true;
  }

  const beam = new T.Group();
  for (const s of [0, Math.PI]) { const g = new T.CylinderGeometry(1.5, 0.12, 13, 24, 1, true); g.rotateZ(-Math.PI / 2); g.translate(6.6, 0, 0); g.rotateY(s); beam.add(new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float f; void main(){ f = 1.-length(position.xz)/13.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float f; uniform float k; void main(){ gl_FragColor = vec4(vec3(1.,.86,.55)*pow(max(f,0.),1.6)*k*.24, 1.); }' }))); }
  scene.add(beam);
  const DUSK = new T.Color('#8ea6d8'); const lamp = new T.PointLight('#ffb765', 0, 9, 1.6); scene.add(lamp);

  // ---------- kamera ----------
  const cam = { target: new V(), dist: 40, yaw: 0, pitch: 0.86 }; const user = { yaw: 0, zoom: 1 };
  let fit = { target: new V(), dist: 40, pitch: 0.86 };
  const place = (c, target, dist, yaw, pitch) => { c.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist); c.lookAt(target); };
  function resize() {
    const w = innerWidth; const h = innerHeight; sizeFilm(); camera.aspect = w / h;
    const was = tall; tall = mode === 'game' ? rect.w / rect.h < 1 : false;
    if (was !== tall || !islets.length) { buildBoard(); api.onRebuild?.(); }
    camera.setViewOffset(w, h, w / 2 - (rect.x + rect.w / 2), h / 2 - (rect.y + rect.h / 2), w, h);
    if (mode === 'home') { lens.material.uniforms.mid.value.set(small ? 0.78 : 0.5, small ? 0.12 : 0.16); fit = { target: new V(0.2, small ? 2 : 0.5, 0.4), dist: small ? 40 : 23, pitch: 0.42 }; return; }
    const pitch = tall ? 1.05 : 0.88; lens.material.uniforms.mid.value.set(1 - (rect.y + rect.h / 2) / h, rect.h / h / 2 * 0.86); const probe = new T.PerspectiveCamera(32, w / h, 1, 200); let lo = 10; let hi = 120; const q = new V(); let mid = 0; const target = new V();
    for (let k = 0; k < 24; k++) {
      const d = (lo + hi) / 2; let x = 0; let y0 = 9; let y1 = -9; target.set(0, 0, mid); place(probe, target, d, 0, pitch); probe.updateMatrixWorld();
      for (const c of ring) for (const [dx, dy, dz] of tall ? [[1.05, 0, 0], [-1.05, 0, 0], [0, 1.2, -0.3], [0, 0, 1.3]] : [[1.4, 0, 0], [-1.4, 0, 0], [0, 1.5, -0.3], [0, 0, 1.7]]) { q.set(c.x + dx, c.y + dy, c.z + dz).project(probe); x = Math.max(x, Math.abs(q.x)); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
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
    if (slow > 45 && !full && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); slow = 0; sizeFilm(); }
    for (const o of fx) { const t = Math.min(1, (now - o.at) / o.ms); if (t >= 0) o.step(t); if (t === 1) { fx.delete(o); o.done(); } }
    draw(gap);
  }
  function draw(gap) {
    const f = 1 - Math.exp(-gap * 3.2);
    tideY += (tideGoal - tideY) * (1 - Math.exp(-gap * 1.1)); water.position.y = tideY + (calm ? 0 : Math.sin(clock * 0.8) * 0.006);
    night += (nightGoal - night) * (1 - Math.exp(-gap * 0.7));
    sun.color.set('#fff1dc').lerp(DUSK, night); sun.intensity = 3.1 - night * 2.0; sun.position.set(-15, 17, 9); sky.intensity = 0.55 - night * 0.2; scene.environmentIntensity = 0.62 - night * 0.3;
    LAMP.emissiveIntensity = 0.12 + night * 3.4; lamp.intensity = night * 11; if (api.plaza) lamp.position.set(api.plaza.x, 2, api.plaza.z);
    const u = water.material.uniforms; u.t.value = clock; u.night.value = night; u.high.value = smooth(-0.14, 0.2, tideY);
    beam.rotation.y = clock * 0.35; beam.children.forEach((m) => { m.material.uniforms.k.value = night * 0.3; });
    islets.forEach((x, i) => { const on = marks.includes(i); x.halo.material.opacity += ((on ? 0.75 + 0.25 * Math.sin(clock * 5) : 0) - x.halo.material.opacity) * 0.2; if (x.flag) { const c = x.flag.geometry.attributes.position; for (let v = 0; v < c.count; v++) { const q = c.getX(v); c.setZ(v, Math.sin(q * 9 - clock * 5 + i) * 0.05 * q * 2); } c.needsUpdate = true; } });
    tokens.forEach((k, p) => { if (!k.busy) { k.g.position.lerp(stand(p, k.pos), f); k.g.rotation.y += (0 - k.g.rotation.y) * f; k.g.children[0].scale.y = k.active ? 1 + Math.abs(Math.sin(clock * 3.4)) * 0.045 : 1; } });
    let goal = fit; if (mode === 'home') { goal = { ...fit }; cam.yaw += ((calm ? 0.4 : 0.35 + Math.sin(clock * 0.06) * 0.35) - cam.yaw) * f; } else { cam.yaw += (user.yaw - cam.yaw) * f * 1.6; if (focusAt) goal = { target: new V().copy(fit.target).lerp(focusAt, tall ? 0.62 : 0.55), dist: fit.dist * (tall ? 0.6 : 0.62), pitch: fit.pitch - 0.14 }; }
    cam.target.lerp(goal.target, f); cam.dist += (goal.dist * (mode === 'game' ? user.zoom : 1) - cam.dist) * f; cam.pitch += (goal.pitch - cam.pitch) * f;
    place(camera, cam.target, cam.dist, cam.yaw, cam.pitch); show();
  }

  const pearl = new T.SphereGeometry(0.1, 16, 12); const pearlMat = new T.MeshPhysicalMaterial({ color: '#fde6dc', roughness: 0.22, clearcoat: 1, metalness: 0.05 });
  const api = {
    portraits: [], props: {}, plaza: null,
    render: () => draw(0.5),
    setMode(m, r) { mode = m; rect = r; user.yaw = 0; user.zoom = 1; focusAt = null; resize(); if (m === 'home') { nightGoal = 0; tideGoal = -0.14; tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; players = []; dice.forEach((d) => { d.visible = false; }); marks = []; islets.forEach((_, i) => { paintSign(i, { owner: null, partner: null, price: TILES[i].price }); setLot(i, 0, null); }); } },
    setRect(r) { rect = r; resize(); },
    settle() { tideY = tideGoal; night = nightGoal; },
    snap() { cam.target.copy(fit.target); cam.dist = fit.dist; cam.pitch = fit.pitch; cam.yaw = mode === 'home' ? 0.35 : 0; tideY = tideGoal; night = nightGoal; },
    setPlayers(list) {
      tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; players = list;
      list.forEach((q, p) => { const g = new T.Group(); const body = FIGURE[q.char](CHARACTERS[q.char].color).build(GLAZE); body.scale.setScalar(1); g.add(body); g.scale.setScalar(1.15); g.position.copy(stand(p, q.pos)); scene.add(g); tokens.push({ g, pos: q.pos, busy: false, active: false }); });
    },
    // info: [{owner, partner, level, price, union}] , owner karakter numarasıdır
    sync(info, state) {
      info.forEach((x, i) => { paintSign(i, x ?? {}); if (x) setLot(i, x.level, x.owner, x.union); });
      state.players.forEach((q, p) => { const k = tokens[p]; if (!k) return; k.pos = q.pos; k.g.visible = !q.out; k.active = state.turn === p && state.phase !== 'over'; });
      this.tide(state.tide === 'high'); nightGoal = smooth(9, 13, state.round);
    },
    tide(high) { tideGoal = high ? 0.2 : -0.14; },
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
    api.portraits = CHARACTERS.map((q, i) => shoot(FIGURE[i](q.color).build(GLAZE), [0.66, 0.5, 0.67, 0.6][i], [1.85, 2.45, 1.9, 2.15][i], 0.3)); api.props.bottle = shoot(SPOT.bottle().build(GLAZE), 0.2, 3.1, 0);
    renderer.setClearColor(0, 1);
  }
  photos(); resize(); api.snap(); requestAnimationFrame(frame);
  return api;
}
