// Sahne: akşam ışığı, taşlar, zarlar ve oyuncuyu izleyen kamera. Kuralları bilmez.
import * as T from '../vendor/three.js';
import { TILES, CHARACTERS } from './data.js';
import { Kit, MATTE, GLAZE, LAMP, rnd, stall, workshop, tower, LOT, SPOT, FIGURE, die, dieRotation } from './models.js';
import { harbor, paintLabel, W, D } from './harbor.js';

const V = T.Vector3; const FOV = 24; const TAN = Math.tan((FOV / 2) * Math.PI / 180);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2); const clamp = T.MathUtils.clamp;

export function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 2); const full = new URLSearchParams(location.search).get('kalite') === 'tam'; // hız düşünce çözünürlüğü kısma
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene(); scene.background = new T.Color('#1d5668'); const camera = new T.PerspectiveCamera(FOV, 1, 1, 160);
  // Batan güneş, serin gökyüzü ve yalnızca yansımalarda görünen parlak ufuk
  const E = new T.Scene(); E.add(new T.Mesh(new T.SphereGeometry(60, 16, 12), new T.MeshBasicMaterial({ color: '#3b3a55', side: T.BackSide }))); const glow = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ color: new T.Color(3.4, 1.8, 1), side: T.DoubleSide })); glow.position.set(-30, 26, 10); glow.lookAt(0, 0, 0); E.add(glow);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(E, 0.05).texture; scene.environmentIntensity = 0.65; LAMP.emissiveIntensity = 3;
  const sun = new T.DirectionalLight('#ffb886', 2.3); sun.position.set(-11, 10, 4); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 }); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; scene.add(sun, new T.HemisphereLight('#9a9fd0', '#6b513a', 1.05));

  let board = null; let tall = null; const lots = TILES.map(() => ({ key: '', g: null })); let rims = []; let marks = [];
  const tokens = []; const fx = new Set(); let mode = 'home'; let rect = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  function build() {
    if (board) { scene.remove(board.root); board.root.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { m?.map?.dispose(); }); }); }
    board = harbor(tall); scene.add(board.root); lots.forEach((o) => { o.key = ''; o.g = null; });
    const mat = new T.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false });
    rims = board.cells.map((c) => { const g = new T.Group(); for (const s of [-1, 1]) { const a = new T.Mesh(new T.BoxGeometry(W, 0.06, 0.07), mat); a.position.set(0, 0.13, s * (D / 2 - 0.035)); const b = new T.Mesh(new T.BoxGeometry(0.07, 0.06, D), mat); b.position.set(s * (W / 2 - 0.035), 0.13, 0); g.add(a, b); } g.position.set(c.x, 0, c.z); g.visible = false; board.root.add(g); return g; });
    TILES.forEach((_, i) => setLot(i, null));
  }
  function setLot(i, x) {
    const t = TILES[i]; const owner = x?.owner ?? null; const color = owner === null ? null : CHARACTERS[owner].color; paintLabel(board.labels[i], i, x?.price ?? t.price, color); if (t.d === undefined) return;
    const level = x?.level ?? 0; const key = `${level}/${owner}`; const o = lots[i]; if (o.key === key) return; o.key = key; if (o.g) { board.root.remove(o.g); o.g.children.forEach((m) => m.geometry.dispose()); }
    const c = board.cells[i]; o.g = (level ? [stall, workshop, tower][level - 1](color) : LOT[t.d]()).build(); o.g.scale.setScalar([0.8, 0.86, 0.8, 0.52][level]); o.g.position.set(c.x + (level ? 0.1 : 0.32), 0.1, c.z - (level === 3 ? 0.2 : 0.3)); board.root.add(o.g); renderer.shadowMap.needsUpdate = true;
  }
  const SEAT = [[-0.66, -0.2], [0.72, -0.2], [-0.24, 0], [0.32, 0]];
  const stand = (p, i) => { const n = tokens.filter((k, q) => q < p && k.g.visible && k.pos === i).length; const c = board.cells[i]; return new V(c.x + SEAT[n][0], 0.1, c.z + SEAT[n][1]); };
  const settle = () => { tokens.forEach((k, p) => { if (!k.busy) k.g.position.copy(stand(p, k.pos)); }); wake(true); };

  // ---------- kamera ----------
  const cam = { x: 0, z: 0, d: 30, pitch: 0.86, yaw: 0 }; let goal = { ...cam }; let whole = { ...cam }; let eye = null; let wide = false; const pan = { x: 0, z: 0 };
  function aim() {
    if (mode === 'home') goal = { x: tall ? 0.2 : 0, z: tall ? -1.9 : 0.4, d: tall ? 33 : 25, pitch: 0.56, yaw: tall ? 0.25 : 0.35 };
    else if (!tall || wide || !eye) goal = { ...whole };
    else { const k = rect.w / innerHeight; goal = { x: clamp(eye.x * 0.75 + pan.x, -2.4, 2.4), z: clamp(eye.z + 0.25 + pan.z, -5.6, 5.6), d: 4.15 / (2 * TAN * k), pitch: 0.86, yaw: 0 }; }
    wake();
  }
  function place(c, q) { c.position.set(q.x + Math.sin(q.yaw) * Math.cos(q.pitch) * q.d, Math.sin(q.pitch) * q.d, q.z + Math.cos(q.yaw) * Math.cos(q.pitch) * q.d); c.lookAt(q.x, 0, q.z); c.updateMatrixWorld(); }
  function resize() {
    const w = innerWidth; const h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h;
    if (tall !== w / h < 1) { tall = w / h < 1; build(); api.onRebuild?.(); }
    camera.setViewOffset(w, h, w / 2 - (rect.x + rect.w / 2), h / 2 - (rect.y + rect.h / 2), w, h);
    // Bütün tahtayı gösteren uzaklık
    const probe = new T.PerspectiveCamera(FOV, w / h, 1, 200); const q = new V(); let lo = 10; let hi = 120; whole = { x: 0, z: 0, d: 40, pitch: tall ? 1.08 : 0.98, yaw: 0 }; const hw = (tall ? 2 : 4) * W + 0.1; const hd = (tall ? 4 : 2) * D + 0.1;
    for (let n = 0; n < 26; n++) {
      whole.d = (lo + hi) / 2; place(probe, whole); let x = 0; let a = 9; let b = -9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { q.set(sx * hw, sz < 0 ? 0.9 : -0.3, sz * hd).project(probe); x = Math.max(x, Math.abs(q.x)); a = Math.min(a, q.y); b = Math.max(b, q.y); }
      whole.z -= ((a + b) / 2) * whole.d * 0.15; if (x > rect.w / w || (b - a) / 2 > rect.h / h) lo = whole.d; else hi = whole.d;
    }
    whole.d = hi; settle(); aim();
  }
  addEventListener('resize', () => api.onResize?.());

  // ---------- dokunma: basınca kare bilgisi, sürükleyince tahtada gezinme ----------
  const ray = new T.Raycaster(); let down = null;
  const floor = (e) => { ray.setFromCamera(new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); const { origin: o, direction: r } = ray.ray; const k = (0.15 - o.y) / r.y; return [o.x + r.x * k, o.z + r.z * k]; };
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, px: pan.x, pz: pan.z, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || mode !== 'game' || !tall || wide || !eye) return; const dx = e.clientX - down.x; const dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 10) down.moved = true; if (!down.moved) return;
    const k = 4.15 / rect.w; pan.x = clamp(down.px - dx * k, -4, 4); pan.z = clamp(down.pz - dy * k * 1.3, -12, 12); aim(); cam.x = goal.x; cam.z = goal.z;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down && !down.moved && mode === 'game') { const [x, z] = floor(e); const i = board.cells.findIndex((c) => Math.abs(x - c.x) < W / 2 && Math.abs(z - c.z) < D / 2); if (i >= 0) api.onPick?.(i); } down = null;
  });

  // ---------- çizim: yalnızca bir şey kımıldarken ----------
  let queued = false; let last = 0; let slow = 0;
  function wake(shadow) { if (shadow) renderer.shadowMap.needsUpdate = true; if (!queued) { queued = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    queued = false; const gap = clamp((now - last) / 1000, 0.001, 0.25); if (now - last > 40) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 30 && !full && ratio > 1) { ratio = Math.max(1, ratio * 0.8); slow = 0; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }
    if (fx.size) renderer.shadowMap.needsUpdate = true;
    for (const o of fx) { const t = clamp((now - o.at) / o.ms, 0, 1); o.step(t); if (t === 1) { fx.delete(o); o.done(); } }
    const f = 1 - Math.exp(-gap * 4); let off = 0; for (const k of Object.keys(cam)) { const d = goal[k] - cam[k]; cam[k] += d * f; off = Math.max(off, Math.abs(d)); } if (off < 0.004) Object.assign(cam, goal);
    rims.forEach((r, i) => { r.visible = marks.includes(i); }); place(camera, cam); renderer.render(scene, camera);
    if (fx.size || off >= 0.004) { queued = true; last = now; requestAnimationFrame(frame); }
  }
  function tween(ms, step) { return new Promise((done) => { if (ms < 20 || document.hidden) { step(1); wake(true); done(); return; } fx.add({ at: performance.now(), ms, step, done }); wake(true); }); }
  const turn = (g, to, k) => { g.rotation.y += Math.atan2(Math.sin(to - g.rotation.y), Math.cos(to - g.rotation.y)) * k; };

  // Zarlar telefonda oyuncunun yanına konan ahşap tepside, geniş ekranda adanın meydanında yuvarlanır
  const dice = [die(), die()]; const tray = new T.Group(); const wood = new Kit().cyl(1.18, 1.1, 0.12, '#6f4a2e', { p: [0, 0.06, 0], seg: 56, jitter: 0 }).cyl(1.02, 1.02, 0.02, '#2f5a57', { p: [0, 0.125, 0], seg: 56, jitter: 0 }); wood.add(new T.TorusGeometry(1.1, 0.075, 12, 64), '#8a5c36', { p: [0, 0.14, 0], r: [Math.PI / 2, 0, 0], jitter: 0 }); const plate = wood.build(); tray.add(plate, ...dice); tray.visible = false;
  tray.traverse((o) => { o.renderOrder = 10; }); plate.children[0].onBeforeRender = (r) => r.clearDepth(); // tepsi hep en önde durur, fener onu delmez
  scene.add(tray);
  const coin = new T.CylinderGeometry(0.13, 0.13, 0.05, 24).rotateX(1.1); const gold = new T.MeshStandardMaterial({ color: '#ffc65c', roughness: 0.35, metalness: 0.3, emissive: '#6b3d08' });

  const api = {
    portraits: [], bottle: null,
    setMode(m, r) { mode = m; rect = r; marks = []; eye = null; wide = false; pan.x = pan.z = 0; if (m === 'home') { tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; tray.visible = false; if (board) TILES.forEach((_, i) => setLot(i, null)); } resize(); if (m === 'home') Object.assign(cam, goal); wake(true); },
    setRect(r) { rect = r; resize(); },
    setPlayers(list) { tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; list.forEach((q) => { const g = FIGURE[q.char](CHARACTERS[q.char].color).build(GLAZE); g.scale.setScalar(0.95); scene.add(g); tokens.push({ g, pos: q.pos, busy: false }); }); settle(); },
    // info: [{owner, level, price}], owner karakter numarasıdır
    sync(info, state) { info.forEach((x, i) => setLot(i, x)); state.players.forEach((q, p) => { const k = tokens[p]; if (k) { k.pos = q.pos; k.g.visible = !q.out; } }); settle(); },
    mark(list) { marks = list; wake(); },
    follow(i) { const c = board.cells[i]; pan.x = pan.z = 0; wide = false; eye = { x: c.x, z: c.z }; aim(); },
    overview() { wide = !wide; aim(); return wide; },
    async walk(p, path, ms, onStep) {
      const k = tokens[p]; k.busy = true;
      for (const i of path) {
        const a = k.g.position.clone(); k.pos = i; const b = stand(p, i); const yaw = Math.atan2(b.x - a.x, b.z - a.z); api.follow(i);
        await tween(ms, (t) => { k.g.position.lerpVectors(a, b, ease(t)); k.g.position.y += Math.sin(t * Math.PI) * 0.5; turn(k.g, yaw, 0.25); }); onStep?.(i);
      }
      const r = k.g.rotation.y; await tween(160, (t) => { k.g.rotation.y = r * (1 - t); }); k.busy = false; settle();
    },
    async roll(values, ms, onHit) {
      if (tall) tray.position.set(goal.x + 0.1, 1, goal.z + 1.9); else tray.position.copy(board.plaza); plate.visible = tall; tray.visible = true; const y0 = tall ? 0.61 : 0.5;
      await Promise.all(dice.map((d, i) => {
        const end = new V(i ? 0.5 : -0.5, y0, (rnd() - 0.5) * 0.3); const start = new V(i ? 2.6 : 1.4, 3.4, 2.6); const q = dieRotation(values[i], (rnd() - 0.5) * 0.8); const ax = new V(rnd() - 0.5, 0.2, rnd() - 0.5).normalize(); const spin = new T.Quaternion(); let hits = 0;
        return tween(ms + i * 90, (t) => {
          const u = 1 - (1 - t) ** 1.8; d.position.lerpVectors(start, end, u); const seg = [[0, 0.42, 2.6], [0.42, 0.74, 0.7], [0.74, 1, 0.18]]; const n = Math.max(0, seg.findIndex((s) => t <= s[1])); const s = seg[n]; const v = (t - s[0]) / (s[1] - s[0]);
          d.position.y = end.y + (n === 0 ? s[2] * (1 - v * v) : 4 * s[2] * v * (1 - v)); if (n > hits) { hits = n; onHit?.(n); } spin.setFromAxisAngle(ax, (1 - u) * 13); d.quaternion.copy(q).premultiply(spin);
        });
      }));
    },
    hideDice() { if (tray.visible) { tray.visible = false; wake(true); } },
    // Ödeme: jetonlar ödeyenden yukarı kalkar, alana iner. null banka demektir.
    async pay(from, to, amount, ms) {
      const spot = (p) => tokens[p].g.position.clone().setY(1.1); const one = spot(from ?? to); const far = one.clone().add(new V(0, 2.6, -1.4)); const a = from === null ? far : one; let b = to === null ? far : spot(to); if (tall && from !== null && to !== null && a.distanceTo(b) > 4) b = a.clone().add(b.clone().sub(a).setLength(4)); const n = Math.min(5, 1 + Math.floor(amount / 60));
      await Promise.all(Array.from({ length: n }, async (_, i) => { const m = new T.Mesh(coin, gold); m.position.copy(a); m.visible = false; scene.add(m); await tween(1 + i * ms * 0.13, () => {}); m.visible = true; await tween(ms, (t) => { m.position.lerpVectors(a, b, ease(t)); m.position.y += Math.sin(t * Math.PI) * 0.9; m.rotation.y = t * 5; }); scene.remove(m); })); wake(true);
    },
    async rise(i, x, ms) { api.follow(i); setLot(i, x); const { g } = lots[i]; if (!g || !x.level) { await tween(ms * 0.5, () => {}); return; } const s = g.scale.x; await tween(ms, (t) => { const u = t - 1; g.scale.set(s, s * Math.max(0.02, 1 + 2.6 * u ** 3 + 1.6 * u ** 2), s); }); },
    async sink(p, ms) { const k = tokens[p]; k.busy = true; await tween(ms * 0.6, (t) => { k.g.position.y = 0.1 - t * 0.9; k.g.rotation.z = t * 0.5; }); await tween(ms * 0.4, () => {}); k.g.visible = false; k.busy = false; },
  };

  // Oyuncu ve şişe resimleri aynı modellerden çekilir
  const S = 220; renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0, 0); const sc = new T.Scene(); sc.environment = scene.environment; const l = new T.DirectionalLight('#ffe9cc', 2.6); l.position.set(-2, 3, 4); sc.add(l, new T.HemisphereLight('#ffffff', '#a08a68', 1.3)); const pc = new T.PerspectiveCamera(FOV, 1, 0.1, 20);
  const shoot = (o, y, d, yaw) => { o.rotation.y = yaw; sc.add(o); pc.position.set(0, y + 0.12, d); pc.lookAt(0, y, 0); renderer.render(sc, pc); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(canvas, 0, 0); sc.remove(o); return c.toDataURL(); };
  api.portraits = CHARACTERS.map((q, i) => shoot(FIGURE[i](q.color).build(GLAZE), [0.66, 0.5, 0.67, 0.6][i], [1.85, 2.45, 1.9, 2.15][i], 0.3)); api.bottle = shoot(SPOT.bottle().build(GLAZE), 0.2, 3.1, 0);
  return api;
}
