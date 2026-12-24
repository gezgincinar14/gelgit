// Masa: sabit bakış, tek bir basılı tahta ve üstündeki ahşap parçalar. Kuralları bilmez.
import * as T from '../vendor/three.js';
import { TILES, CHARACTERS } from './data.js';
import { Kit, GLAZE, MATTE, rnd, FIGURE, die, dieRotation } from './models.js';
import { houseCanvas } from './art.js';
import { layout, paintGround, paintCell } from './board.js';

const V = T.Vector3;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const ratio = Math.min(devicePixelRatio, 2.5);
  renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); const camera = new T.PerspectiveCamera(22, 1, 5, 200); const TABLE = '#d3dad3'; scene.background = new T.Color(TABLE);
  const sun = new T.DirectionalLight('#fff6e8', 2.3); sun.position.set(-7, 18, 5); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 }); sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  scene.add(sun, new T.HemisphereLight('#ffffff', '#b9b3a4', 1.7));

  // ---------- tahta ----------
  const board = new T.Group(); scene.add(board); const shade = new T.ShadowMaterial({ color: '#1f2f36', opacity: 0.26 });
  let L = null; let U = 100; let ctx = null; let tex = null; let printed = []; let lots = []; let tall = false; let marks = []; const rims = [];
  const tokens = []; const fx = new Set(); let mode = 'home'; let rect = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  function build(cellW, cellD) {
    board.traverse((o) => { o.geometry?.dispose(); }); board.clear(); tex?.dispose(); rims.length = 0; printed = []; lots = TILES.map(() => ({ key: '', g: null }));
    L = layout(tall, cellW, cellD); const cv = document.createElement('canvas'); U = Math.min(260, 4096 / Math.max(L.width, L.depth), Math.max(110, (rect.w * ratio * 1.15) / L.width));
    cv.width = Math.round(L.width * U); cv.height = Math.round(L.depth * U); ctx = cv.getContext('2d'); paintGround(ctx, L, U); TILES.forEach((_, i) => print(i, null));
    tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const face = new T.Mesh(new T.PlaneGeometry(L.width, L.depth).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex })); face.userData.face = true;
    const slab = new Kit().box(L.width + 0.04, 0.3, L.depth + 0.04, '#e8e1cf', { p: [0, -0.16, 0], bevel: 0.2, jitter: 0 }).build(); slab.children[0].receiveShadow = false;
    const over = new T.Mesh(new T.PlaneGeometry(L.width, L.depth).rotateX(-Math.PI / 2), shade); over.position.y = 0.006; over.receiveShadow = true;
    const table = new T.Mesh(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), shade); table.position.y = -0.31; table.receiveShadow = true;
    board.add(face, slab, over, table);
    // Seçili kareyi saran ince karton çerçeve
    const hw = L.w / 2 - 0.1; const hd = L.d / 2 - 0.1; const e = 0.1;
    for (let i = 0; i < TILES.length; i++) { const k = new Kit(); for (const s of [-1, 1]) k.box(hw * 2 + e, 0.05, e, '#f2b63a', { p: [0, 0.03, s * hd], jitter: 0 }).box(e, 0.05, hd * 2 + e, '#f2b63a', { p: [s * hw, 0.03, 0], jitter: 0 }); const g = k.build(); g.position.set(L.cells[i].x, 0, L.cells[i].z); g.visible = false; board.add(g); rims.push(g); }
  }
  function print(i, info) { const key = JSON.stringify(info); if (printed[i] === key) return; printed[i] = key; paintCell(ctx, L, U, i, info); if (tex) tex.needsUpdate = true; }
  function setLot(i, x) {
    print(i, x); if (!x) return; const key = `${x.level}/${x.owner}`; const o = lots[i]; if (o.key === key) return; o.key = key; if (o.g) { board.remove(o.g); o.g = null; }
    if (x.level && x.owner !== null) { o.g = house(x.level, x.owner); o.g.position.set(L.cells[i].x + L.w * 0.25, 0.03, L.cells[i].z + L.d / 2 - 0.24); board.add(o.g); }
  }
  // Kartondan kesilmiş bina, oyuncuya dönük durur
  const cards = {};
  function house(level, owner) {
    const id = `${level}/${owner}`; if (!cards[id]) { const m = new T.CanvasTexture(houseCanvas(level, CHARACTERS[owner].color)); m.colorSpace = T.SRGBColorSpace; m.anisotropy = 8; cards[id] = new T.MeshBasicMaterial({ map: m, alphaTest: 0.5, side: T.DoubleSide }); }
    const m = new T.Mesh(new T.PlaneGeometry(0.78, 1.17).translate(0, 0.585, 0), cards[id]); m.rotation.x = -1; m.castShadow = true; return m;
  }
  // Oyuncu pulu: üstünde karakterin resmi basılı kalın ahşap disk
  function disc(char) {
    const g = new Kit().cyl(0.37, 0.37, 0.15, CHARACTERS[char].color, { p: [0, 0.075, 0], seg: 48, jitter: 0 }).build(MATTE); const c = document.createElement('canvas'); c.width = c.height = 220; const x = c.getContext('2d'); x.fillStyle = '#fbfaf4'; x.fillRect(0, 0, 220, 220); x.globalAlpha = 0.35; x.fillStyle = CHARACTERS[char].color; x.fillRect(0, 0, 220, 220); x.globalAlpha = 1; x.drawImage(api.portraits[char], 0, 0);
    const m = new T.CanvasTexture(c); m.colorSpace = T.SRGBColorSpace; m.anisotropy = 8; const top = new T.Mesh(new T.CircleGeometry(0.31, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: m })); top.position.y = 0.152; g.add(top); return g;
  }
  const after = (p, i) => tokens.filter((k, q) => q > p && k.g.visible && k.pos === i).length;
  // Pul karenin sağında durur, soldaki fiyat hep okunur
  const stand = (p, i) => { const c = L.cells[i]; return new V(c.x + L.w / 2 - 0.54 - after(p, i) * 0.4, 0.01 + p * 0.004, c.z + L.d / 2 - 0.6); };

  // ---------- bakış ----------
  function resize() {
    const w = innerWidth; const h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h;
    const home = mode === 'home'; tall = !home && rect.w / rect.h < 1; const pitch = home ? 0.95 : tall ? 1.32 : 1.25; const yaw = home ? 0.3 : 0; const k = rect.h / rect.w / Math.sin(pitch);
    const clamp = T.MathUtils.clamp; const cw = home ? 2.2 : tall ? 2 : clamp((1.8 * 4 + 0.35) / k / 6 - 0.06, 1.9, 2.6); const cd = tall ? clamp((8.35 * k - 0.35) / 6, 1.55, 2.2) : 1.8;
    const id = `${tall}/${cw.toFixed(2)}/${cd.toFixed(2)}`; if (id !== board.userData.id) { board.userData.id = id; build(cw, cd); api.onRebuild?.(); }
    camera.setViewOffset(w, h, w / 2 - (rect.x + rect.w / 2), h / 2 - (rect.y + rect.h / 2), w, h);
    const t = new V(); let dist = 60; const look = () => { camera.position.set(t.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, t.z + Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(t); camera.updateMatrixWorld(); };
    if (home) { dist = (rect.w < rect.h * 1.3 ? 34 : 30) * (rect.w < 700 ? 1.25 : 1); look(); wake(); return; }
    const probe = new T.PerspectiveCamera(22, w / h, 1, 300); let lo = 10; let hi = 160; const q = new V();
    for (let n = 0; n < 26; n++) {
      dist = (lo + hi) / 2; look(); probe.position.copy(camera.position); probe.quaternion.copy(camera.quaternion); probe.updateMatrixWorld(); let x = 0; let a = 9; let b = -9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { q.set((sx * L.width) / 2, sz > 0 ? -0.3 : 0, (sz * L.depth) / 2).project(probe); x = Math.max(x, Math.abs(q.x)); a = Math.min(a, q.y); b = Math.max(b, q.y); }
      t.z -= ((a + b) / 2) * dist * 0.2; if (x > rect.w / w || (b - a) / 2 > rect.h / h) lo = dist; else hi = dist;
    }
    dist = hi; look(); tokens.forEach((o, p) => { if (!o.busy) o.g.position.copy(stand(p, o.pos)); }); wake();
  }
  addEventListener('resize', () => api.onResize?.());

  // ---------- dokunma ----------
  const ray = new T.Raycaster(); let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || mode !== 'game' || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 12) return;
    ray.setFromCamera(new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); const p = ray.intersectObjects(board.children.filter((o) => o.userData.face), false)[0]?.point;
    const i = p ? L.cells.findIndex((c) => Math.abs(p.x - c.x) < L.w / 2 && Math.abs(p.z - c.z) < L.d / 2) : -1; if (i >= 0) api.onPick?.(i);
  });

  // ---------- çizim: yalnızca bir şey kımıldadığında ----------
  let queued = false;
  function wake() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function frame(now) {
    queued = false;
    for (const o of fx) { const t = Math.min(1, Math.max(0, (now - o.at) / o.ms)); o.step(t); if (t === 1) { fx.delete(o); o.done(); } }
    rims.forEach((r, i) => { r.visible = marks.includes(i); });
    renderer.render(scene, camera); if (fx.size) wake();
  }
  function tween(ms, step) { return new Promise((done) => { if (ms < 20 || document.hidden) { step(1); wake(); done(); return; } fx.add({ at: performance.now(), ms, step, done }); wake(); }); }

  const dice = [die(), die()]; dice.forEach((d) => { d.visible = false; scene.add(d); });
  const coin = new T.CylinderGeometry(0.2, 0.2, 0.07, 28); const gold = new T.MeshStandardMaterial({ color: '#e6ad3c', roughness: 0.6 });
  const bank = () => new V(0, 1, -L.depth / 2 - 1);
  const api = {
    portraits: [],
    setMode(m, r) { mode = m; rect = r; marks = []; resize(); if (m === 'home') { tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0; dice.forEach((d) => { d.visible = false; }); lots.forEach((_, i) => setLot(i, TILES[i].d === undefined ? null : { owner: null, level: 0, price: TILES[i].price })); } wake(); },
    setRect(r) { rect = r; resize(); },
    setPlayers(list) {
      tokens.forEach((k) => scene.remove(k.g)); tokens.length = 0;
      list.forEach((q, p) => { const g = disc(q.char); g.position.copy(stand(p, q.pos)); scene.add(g); tokens.push({ g, pos: q.pos, busy: false }); }); wake();
    },
    // info: [{owner, level, price}], owner karakter numarasıdır
    sync(info, state) {
      info.forEach((x, i) => setLot(i, x)); state.players.forEach((q, p) => { const k = tokens[p]; if (!k) return; k.pos = q.pos; k.g.visible = !q.out; if (!k.busy) k.g.position.copy(stand(p, q.pos)); }); wake();
    },
    mark(list) { marks = list; wake(); },
    async walk(p, path, ms, onStep) {
      const k = tokens[p]; k.busy = true;
      for (const i of path) { const a = k.g.position.clone(); k.pos = i; const b = stand(p, i); await tween(ms, (t) => { k.g.position.lerpVectors(a, b, ease(t)); k.g.position.y += Math.sin(t * Math.PI) * 0.6; }); onStep?.(i); }
      k.busy = false; tokens.forEach((o, q) => o.g.position.copy(stand(q, o.pos))); wake();
    },
    async roll(values, ms, onHit) {
      await Promise.all(dice.map((d, i) => {
        const z = tall ? L.depth / 2 + 0.95 : 0; const y = tall ? 0.17 : 0.48; // telefonda zarlar tahtanın önündeki boş masaya düşer
        const end = new V(i ? 0.75 : -0.75, y, z + (rnd() - 0.5) * 0.3); const start = new V(i ? 4 : 3, 4, z + 0.6); const q = dieRotation(values[i], (rnd() - 0.5) * 0.7); const ax = new V(rnd() - 0.5, 0.2, rnd() - 0.5).normalize(); const spin = new T.Quaternion(); d.visible = true; let hits = 0;
        return tween(ms + i * 90, (t) => {
          const u = 1 - (1 - t) ** 1.8; d.position.lerpVectors(start, end, u); const seg = [[0, 0.42, 3], [0.42, 0.74, 0.8], [0.74, 1, 0.2]]; const n = Math.max(0, seg.findIndex((s) => t <= s[1])); const s = seg[n]; const v = (t - s[0]) / (s[1] - s[0]);
          d.position.y = end.y + (n === 0 ? s[2] * (1 - v * v) : 4 * s[2] * v * (1 - v)); if (n > hits) { hits = n; onHit?.(n); } spin.setFromAxisAngle(ax, (1 - u) * 13); d.quaternion.copy(q).premultiply(spin);
        });
      }));
    },
    hideDice() { dice.forEach((d) => { d.visible = false; }); wake(); },
    // Ödeme: birkaç jeton ödeyenden alana gider. null banka demektir.
    async pay(from, to, amount, ms) {
      const at = (p) => (p === null ? bank() : tokens[p].g.position.clone().setY(0.5)); const a = at(from); const b = at(to); const n = Math.min(4, 1 + Math.floor(amount / 80));
      await Promise.all(Array.from({ length: n }, async (_, i) => { const m = new T.Mesh(coin, gold); m.castShadow = true; m.position.copy(a); m.visible = false; scene.add(m); await tween(1 + i * ms * 0.13, () => {}); m.visible = true; await tween(ms, (t) => { m.position.lerpVectors(a, b, ease(t)); m.position.y += Math.sin(t * Math.PI) * 1.2; }); scene.remove(m); })); wake();
    },
    async rise(i, x, ms) { setLot(i, x); const { g } = lots[i]; if (g) await tween(ms, (t) => { g.position.y = (1 - ease(t)) * 1.6; }); else await tween(ms * 0.4, () => {}); },
    async sink(p, ms) { const k = tokens[p]; k.busy = true; await tween(ms * 0.5, (t) => { k.g.rotation.z = ease(t) * 1.5; k.g.position.y = Math.sin(t * Math.PI) * 0.3 + t * 0.3; }); await tween(ms * 0.5, () => {}); k.g.visible = false; k.busy = false; },
  };

  // Oyuncu resimleri aynı taşlardan çekilir
  const S = 220; renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0, 0); const sc = new T.Scene(); const l = new T.DirectionalLight('#fff3e2', 2.4); l.position.set(-2, 3, 4); sc.add(l, new T.HemisphereLight('#ffffff', '#b5a58c', 1.7)); const pc = new T.PerspectiveCamera(24, 1, 0.1, 20);
  api.portraits = CHARACTERS.map((q, i) => { const o = FIGURE[i](q.color).build(GLAZE); const y = [0.66, 0.5, 0.67, 0.6][i]; o.rotation.y = 0.3; sc.add(o); pc.position.set(0, y + 0.12, [1.85, 2.45, 1.9, 2.15][i]); pc.lookAt(0, y, 0); renderer.render(sc, pc); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(canvas, 0, 0); sc.remove(o); return c; });
  resize(); return api;
}
