import { TILES, DISTRICTS, TERRAIN, LEVELS, CARDS, CHARACTERS, RULES as R } from './data.js';
import { rent, buildCost, buildable, ownedBy, sellValue, netWorth, hasUnion, moon } from './engine.js';
import { createWorld } from './world.js';
import { play, isMuted, toggleMute, ambience } from './audio.js';
import { localSession, onlineSession, savedLocal, savedToken, call } from './session.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'); const sheet = $('#sheet');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (n) => `<span class="num">${n}</span>`;
let world; const faces = [];
const pic = (c) => `<span class="avatar" style="--c:${CHARACTERS[c].color}"><img src="${faces[c]}" alt=""></span>`;
const small = () => matchMedia('(max-width:860px),(max-aspect-ratio:1/1)').matches;

let session = null; let shown = null; let queue = []; let playing = false; let busy = false; let said = '';
const me = { name: localStorage.getItem('gelgit.ad') || '', char: Number(localStorage.getItem('gelgit.karakter')) || 0 };

let toastTimer;
function toast(text) {
  const t = $('#toast'); clearTimeout(toastTimer);
  if (!text) { t.className = ''; return; }
  t.textContent = text; t.className = 'on'; toastTimer = setTimeout(() => { t.className = ''; }, 3500);
}
const guard = (fn) => async () => { try { await fn(); } catch (e) { toast(e.message); } };
const on = (q, fn, el = app) => el.querySelectorAll(q).forEach((b) => b.addEventListener('click', () => guard(() => fn(b))()));

// ---------- giriş ve lobi ----------
const linkCode = () => (new URLSearchParams(location.search).get('oda') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
function home() {
  session = null; shown = null; queue = []; world.setMode('home', stage('home')); const saved = savedLocal();
  app.innerHTML = `<div class="home"><h1>Gelgit</h1>
    <section class="plate"><div class="me"><div class="chars">${CHARACTERS.map((c, i) => `<button data-char="${i}" aria-pressed="${i === me.char}">${pic(i)}${c.kind}</button>`).join('')}</div>
      <input id="ad" type="text" maxlength="14" autocomplete="nickname" value="${esc(me.name)}" placeholder="Adını yaz" aria-label="Adın"></div>
    <form class="join"><label for="kod" style="margin:0">Arkadaşının oda kodu</label><div class="cells">${'<span></span>'.repeat(4)}<input id="kod" type="text" maxlength="4" value="${linkCode()}" autocomplete="off" autocapitalize="characters" spellcheck="false"></div><button class="main" id="gir">Odaya katıl</button></form>
    <div class="row"><button class="grow" id="kur">Oda kur</button><button class="grow" id="bot">Botlarla oyna</button></div>
    ${saved ? '<button id="devam">Yarım kalan oyuna dön</button>' : ''}</section></div>`;
  const remember = () => {
    me.name = $('#ad').value.trim() || CHARACTERS[me.char].name;
    localStorage.setItem('gelgit.ad', $('#ad').value.trim()); localStorage.setItem('gelgit.karakter', me.char);
  };
  const kod = $('#kod'); const cells = app.querySelectorAll('.cells span');
  const paint = () => { kod.value = kod.value.toUpperCase().replace(/[^A-Z]/g, ''); cells.forEach((c, i) => { c.textContent = kod.value[i] || ''; c.className = i === Math.min(3, kod.value.length) ? 'at' : ''; }); };
  kod.addEventListener('input', paint); paint();
  on('[data-char]', (b) => {
    me.char = Number(b.dataset.char);
    app.querySelectorAll('[data-char]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  });
  $('.join').addEventListener('submit', (e) => {
    e.preventDefault(); const c = kod.value;
    guard(async () => {
      if (c.length !== 4) { kod.focus(); throw new Error('Oda kodu dört harflidir. Kodu odayı kuran arkadaşından al.'); }
      remember(); enter(await call({ op: 'join', code: c, ...me, token: savedToken(c) || undefined }));
    })();
  });
  on('#kur', async () => { remember(); enter(await call({ op: 'create', ...me })); });
  on('#bot', () => { remember(); botSetup(); });
  on('#devam', () => startLocal({ resume: saved }));
}

// Sahnenin arayüzden boş kalan alanı
function stage(mode) {
  const w = innerWidth; const h = innerHeight; const s = small(); document.body.dataset.mode = mode;
  if (mode === 'home') return s ? { x: 0, y: 0, w, h: h * 0.42 } : { x: w * 0.36, y: 0, w: w * 0.64, h };
  const top = ($('.bar')?.offsetHeight || 60) + (s ? 14 : 22); const foot = s ? 204 : 152; return { x: s ? 0 : 20, y: s ? 64 : top, w: w - (s ? 0 : 40), h: s ? h - 64 - 150 : h - top - foot };
}

function botSetup() {
  let count = 3; let limit = 15;
  const seg = (id, list, cur) => `<div class="seg">${list.map(([v, t]) => `<button data-${id}="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const draw = () => {
    sheet.innerHTML = `<h2>Botlarla oyna</h2><div><span class="lab">Rakip sayısı</span>${seg('n', [[1, '1'], [2, '2'], [3, '3']], count)}</div><div><span class="lab">Oyun süresi</span>${seg('l', LIMITS, limit)}</div>
      <div class="row"><button class="main grow" id="basla">Oyunu başlat</button><button id="kapat">Vazgeç</button></div>`;
    on('[data-n]', (b) => { count = +b.dataset.n; draw(); }, sheet); on('[data-l]', (b) => { limit = +b.dataset.l; draw(); }, sheet);
    on('#kapat', () => sheet.close(), sheet);
    on('#basla', () => {
      sheet.close();
      const others = [0, 1, 2, 3].filter((c) => c !== me.char).slice(0, count);
      startLocal({ limit, seats: [{ char: me.char, name: me.name }, ...others.map((char) => ({ char, bot: true }))] });
    }, sheet);
  };
  draw(); sheet.showModal();
}
const LIMITS = [[10, '10 tur'], [15, '15 tur'], [0, 'Süresiz']];

function startLocal(opts) {
  session = localSession({ ...opts, onBatch: push });
  shown = session.state; table(); render(); session.kick();
}

function enter(first) {
  history.replaceState(null, '', `?oda=${first.code}`);
  shown = null; queue = [];
  session = onlineSession({
    first,
    onRoom: (room) => { if (room.you < 0) { toast('Odadan çıkarıldın.'); exit(); } else if (!room.state) lobby(room); },
    onBatch: (ev, st) => {
      if (!shown) { shown = st; table(); render(); }
      push(ev, st);
    },
    onError: (text, gone) => { toast(text); if (gone) { history.replaceState(null, '', '/'); home(); } },
  });
  session.begin();
}
async function exit() {
  await session?.leave(); history.replaceState(null, '', location.pathname); home();
}

function lobby(room) {
  if (document.body.dataset.mode !== 'home') world.setMode('home', stage('home'));
  const host = room.you === 0; const link = `${location.origin}/?oda=${room.code}`;
  app.innerHTML = `<div class="home lobby"><h1>Gelgit</h1><section class="plate"><div><span class="lab">Arkadaşların bu kodu yazarak katılır</span><div class="code" aria-label="Oda kodu ${room.code}">${[...room.code].map((c) => `<span>${c}</span>`).join('')}</div></div>
    <button id="paylas">Kodu paylaş</button>
    <div class="seats">${room.seats.map((x, i) => `<div class="seat">${pic(x.char)}<b>${esc(x.name)}${i === room.you ? ' (sen)' : ''}</b>${x.bot ? '<small>bot</small>' : ''}${host && i ? `<button class="plain" data-out="${i}">Çıkar</button>` : ''}</div>`).join('')}
    ${room.seats.length < 4 ? `<div class="seat empty"><b>${4 - room.seats.length} boş yer</b>${host ? '<button class="plain" id="ekle">Bot ekle</button>' : ''}</div>` : ''}</div>
    ${host ? `<div class="seg" role="group" aria-label="Oyun süresi">${LIMITS.map(([v, t]) => `<button data-l="${v}" aria-pressed="${v === room.limit}">${t}</button>`).join('')}</div><button class="main" id="basla" ${room.seats.length < 2 ? 'disabled' : ''}>${room.seats.length < 2 ? 'En az iki oyuncu gerekli' : 'Oyunu başlat'}</button>` : '<p>Odayı kuran oyunu başlatınca masa açılır.</p>'}
    <button class="plain" id="cik">Odadan çık</button></section></div>`;
  on('#paylas', async () => {
    const text = `Gelgit oda kodu: ${room.code}`;
    if (navigator.share) { try { await navigator.share({ title: 'Gelgit', text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${link}`); toast('Kod ve bağlantı kopyalandı.'); } catch { toast(`Kopyalanamadı. Kodu elle gönder: ${room.code}`); }
  });
  on('#ekle', () => session.setup({ add: true })); on('[data-out]', (b) => session.setup({ remove: +b.dataset.out }));
  on('[data-l]', (b) => session.setup({ limit: +b.dataset.l })); on('#basla', () => session.setup({ start: true })); on('#cik', exit);
}

function menu() {
  sheet.innerHTML = `<div class="row"><button class="grow" id="ses">${isMuted() ? 'Sesi aç' : 'Sesi kapat'}</button><button class="grow" id="cik">Oyundan çık</button></div><h2>Nasıl oynanır?</h2><dl>
    <div><dt>Zar at, arsa al</dt><dd>Boş arsaya gelirsen satın alabilirsin. Başkasının arsasına gelirsen kira ödersin.</dd></div>
    <div><dt>Kat çık</dt><dd>Kendi arsana gelince oraya, Fener’den geçince istediğin arsana bir kat çıkarsın. Her kat kirayı artırır.</dd></div>
    <div><dt>Suyu kolla</dt><dd>Su ${R.tideRounds} turda bir yön değiştirir. Yüksekken kıyı, alçakken tepe arsaları 1,5 kat kira alır.</dd></div>
    <div><dt>Kazan</dt><dd>Parası ve arsası biten elenir. Turlar dolunca en varlıklı oyuncu kazanır.</dd></div></dl>
    <p>Bir mahallenin üç arsası da seninse kirası 1,5 katına çıkar. ${R.moonFrom}. turdan sonra bütün kiralar yükselir.${session?.online ? ' Hamle süren 60 saniye, dolarsa senin yerine bot oynar.' : ''}</p>
    <button class="main" id="kapat">Oyuna dön</button>`;
  on('#kapat', () => sheet.close(), sheet);
  on('#ses', (b) => { toggleMute(); b.textContent = isMuted() ? 'Sesi aç' : 'Sesi kapat'; }, sheet);
  on('#cik', () => {
    sheet.innerHTML = `<h2>Oyundan çıkılsın mı?</h2><p>${session.online ? 'Yerini bir bot alır ve geri dönemezsin.' : 'Bu oyun silinir.'}</p><button class="main" id="kal">Oyunda kal</button><button id="evet">Oyundan çık</button>`;
    on('#kal', () => sheet.close(), sheet); on('#evet', () => { sheet.close(); return exit(); }, sheet);
  }, sheet);
  if (!sheet.open) sheet.showModal();
}

// İlk oyunda her kararı bir kez, karşına çıktığı anda anlatır
const TIPS = {
  roll: 'Zar at ve ilerle. Boş arsalar alır, rakiplerinden kira toplarsın.',
  buy: 'Bu arsa boş. Alırsan buraya gelen herkes sana kira öder.',
  build: 'Kat çıkmak kirayı artırır. Kendi arsana gelince ya da Fener’den geçince yapabilirsin.',
  debt: 'Paran yetmedi. Arsa satarak ödeyebilirsin.',
};
const learned = new Set((localStorage.getItem('gelgit.rehber') || '').split(','));
const tip = (k) => (TIPS[k] && !learned.has(k) ? `<p class="tip">${TIPS[k]}</p>` : '');
const learn = (k) => { learned.add(k); localStorage.setItem('gelgit.rehber', [...learned].filter(Boolean).join(',')); };

// ---------- masa ----------
function table() {
  said = ''; app.innerHTML = '<div class="game"><div class="bar"><div class="people"></div><div class="tide"></div><button id="menu">Menü</button><canvas id="mini" width="144" height="200" role="button" aria-label="Bütün tahtayı göster"></canvas></div><section class="panel" aria-live="polite"></section></div>';
  on('#menu', menu); on('#mini', () => world.overview());
  hud(); world.setMode('game', stage('game')); world.setPlayers(shown.players.map((p) => ({ char: p.char, pos: p.pos }))); world.sync(TILES.map((_, i) => lot(shown, i)), shown); ambience();
}
const lot = (s, i) => {
  const l = s.land[i]; if (!l) return null; const char = (p) => (p === null ? null : s.players[p].char);
  return { owner: char(l.owner), level: l.level, union: l.owner !== null && hasUnion(s, i), price: l.owner === null ? TILES[i].price : rent(s, i) };
};

function hud() {
  const s = shown; const high = s.tide === 'high';
  $('.tide').className = `tide ${high ? 'high' : ''}`;
  $('.tide').innerHTML = `<i aria-hidden="true"></i><div><b>${high ? 'Kıyılar pahalı' : 'Tepeler pahalı'}</b>${s.limit ? `Tur ${s.round}/${s.limit}` : `Tur ${s.round}`}${moon(s) > 1 ? `, kiralar ${moon(s).toFixed(1).replace('.', ',')} kat` : ''}</div>`;
  $('.people').innerHTML = s.players.map((p, i) => `<div class="person ${i === s.turn && s.phase !== 'over' ? 'now' : ''} ${p.out ? 'out' : ''}" data-p="${i}" style="--c:${CHARACTERS[p.char].color}">${pic(p.char)}<div><b>${i === session.you ? 'Sen' : esc(p.name)}</b><span class="num">${p.out ? 'Elendi' : p.cash}</span></div></div>`).join('');
}
// Küçük harita: sahipler renkli, oyuncular beyaz nokta
function mini() {
  const x = $('#mini').getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 72, 100); const at = TILES.map((_, i) => (i < 8 ? [0, 7 - i] : i < 11 ? [i - 7, 0] : i < 18 ? [3, i - 10] : [20 - i, 7])); const col = (p) => CHARACTERS[shown.players[p].char].color;
  at.forEach(([c, r], i) => { const o = shown.land[i]?.owner ?? null; x.fillStyle = o === null ? '#e9dcc0' : col(o); x.fillRect(6 + c * 15.5, 6 + r * 11.2, 13.5, 9.2); });
  shown.players.forEach((p, i) => { if (p.out) return; const [c, r] = at[p.pos]; const you = i === shown.turn; x.fillStyle = col(i); x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(12.8 + c * 15.5 + (i % 2 ? 2 : -2), 10.6 + r * 11.2, you ? 5 : 3.5, 0, 7); x.fill(); x.stroke(); });
}
function render() {
  if (!$('.game')) return;
  hud(); mini(); world.sync(TILES.map((_, i) => lot(shown, i)), shown); panel();
}

const mine = () => shown.turn === session.you && shown.phase !== 'over';
const chips = (list, attr, label) => `<div class="chips">${list.map((i) => `<button data-${attr}="${i}" style="--c:${DISTRICTS[TILES[i].d].color}">${label(i)}</button>`).join('')}</div>`;

function panel() {
  const el = $('.panel'); const s = shown; const p = s.players[s.turn]; const t = TILES[p.pos]; const l = s.land[p.pos];
  const picks = mine() && s.phase === 'build' ? buildable(s) : []; world.mark(picks.length ? picks : s.phase === 'over' ? [] : [p.pos]);
  world.hideDice(); if (picks.length !== 1) world.follow(p.pos); else world.follow(picks[0]);
  if (s.phase === 'over') {
    const order = s.players.map((_, i) => i).sort((x, y) => (y === s.winner) - (x === s.winner) || netWorth(s, y) - netWorth(s, x));
    el.innerHTML = `<h2>${s.winner === session.you ? 'Kazandın!' : `${esc(s.players[s.winner].name)} kazandı`}</h2><div class="score">${order.map((i) => `<div class="row">${pic(s.players[i].char)}<b class="grow">${esc(s.players[i].name)}</b>${num(netWorth(s, i))}</div>`).join('')}</div><button class="main" id="yeni">Yeni oyun</button>`;
    on('#yeni', exit); return;
  }
  if (!mine()) {
    el.innerHTML = `<div class="who">${pic(p.char)}<div><h2>${esc(p.name)} oynuyor</h2><p>${said || '&nbsp;'}</p></div></div>`; return;
  }
  const ask = (title, text, acts, kind = '') => `<div class="ask ${kind}"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>${acts}`;
  let html = '';
  if (s.phase === 'roll') html = ask('Sıra sende', said, '<button class="main" data-do="roll">Zar at</button>');
  if (s.phase === 'buy') html = ask(t.name, `Kirası şimdi ${num(rent(s, p.pos))}, su dönünce ${num(rent(s, p.pos, s.tide === 'high' ? 'low' : 'high'))}.`, `<div class="acts"><button class="main" data-do="buy">${t.price} öde, satın al</button><button data-do="pass">Alma</button></div>`);
  if (s.phase === 'build') {
    const i = picks[0];
    html = picks.length === 1 ? ask(`${TILES[i].name}: ${LEVELS[s.land[i].level + 1]}`, `Kirası ${num(rent(s, i))} yerine ${num(rent(s, i, s.tide, s.land[i].level + 1))} olur.`, `<div class="acts"><button class="main" data-build="${i}">${buildCost(i)} öde, kat çık</button><button data-do="pass">Çıkma</button></div>`)
      : ask('Hangi arsana kat çıkacaksın?', '', `<button data-do="pass">Çıkma</button>${chips(picks, 'build', (k) => `${TILES[k].name} ${num(buildCost(k))}`)}`, 'pick');
  }
  if (s.phase === 'debt') html = ask(`${s.pending.total} ödemelisin`, `Sende ${num(p.cash)} var. Satacağın arsayı seç.`, chips(ownedBy(s, s.turn), 'sell', (i) => `${TILES[i].name} +${num(sellValue(s, i))}`));
  el.innerHTML = tip(s.phase) + html;
  const act = (a) => { learn(s.phase); return send(a); };
  on('[data-do]', (b) => act({ type: b.dataset.do }), el);
  on('[data-build]', (b) => act({ type: 'build', i: +b.dataset.build }), el); on('[data-sell]', (b) => act({ type: 'sell', i: +b.dataset.sell }), el);
}
async function send(action) {
  if (busy || playing) return;
  busy = true; app.querySelectorAll('.panel button').forEach((b) => { b.disabled = true; });
  try { await session.send(action); } catch (e) { toast(e.message); if (!playing) panel(); } finally { busy = false; }
}

function tileSheet(i) {
  const s = shown; const t = TILES[i]; const l = s.land[i];
  const about = { lighthouse: `Her geçişte ${R.lapBonus} kazanırsın ve istediğin arsana bir kat çıkabilirsin.`, bottle: 'Şişeden bir mesaj çıkar. İyi de olabilir, kötü de.', dock: 'Vapur seni karşı iskeleye geçirir.' };
  if (!l) sheet.innerHTML = `<h2>${t.name}</h2><p>${about[t.kind]}</p><button class="main" id="kapat">Tamam</button>`;
  else {
    const d = DISTRICTS[t.d];
    sheet.innerHTML = `<span class="tag" style="--c:${d.color}">${d.name}, ${TERRAIN[d.terrain].name.toLocaleLowerCase('tr')}</span><h2>${t.name}</h2>
      <p>${l.owner === null ? `Boş arsa, fiyatı ${t.price}.` : `Sahibi ${esc(s.players[l.owner].name)}.`} Bir kat ${buildCost(i)}.</p>
      <table><tr><th>Kira</th><th>Su yüksek</th><th>Su alçak</th></tr>${LEVELS.map((n, k) => `<tr class="${l.owner !== null && k === l.level ? 'on' : ''}"><td>${n}</td><td>${rent(s, i, 'high', k)}</td><td>${rent(s, i, 'low', k)}</td></tr>`).join('')}</table><button class="main" id="kapat">Tamam</button>`;
  }
  on('#kapat', () => sheet.close(), sheet); sheet.showModal();
}

// ---------- olayların oynatılması ----------
function push(ev, state) {
  return new Promise((done) => { queue.push({ ev, state, done }); drain(); });
}
async function drain() {
  if (playing) return;
  playing = true;
  await sleep(0);
  while (queue.length && shown) {
    const { ev, state, done } = queue.shift(); const fast = queue.length > 8 || document.hidden;
    for (const e of pair(ev)) { if (!$('.game')) break; await animate(e, state, fast ? 0.15 : 1); }
    const wasMine = shown.turn === session?.you; shown = state;
    if (!queue.length) playing = false;
    if (session) { render(); if (!wasMine && mine()) play('turn'); }
    done();
  }
  playing = false;
}
function note(html, kind = '') {
  const n = document.createElement('div'); n.className = `note ${kind}`; n.innerHTML = html; $('.game').append(n); return n;
}
async function animate(e, next, k) {
  const s = shown; const ms = (n) => n * k; const wait = (n) => sleep(ms(n));
  switch (e.t) {
    case 'dice': world.follow(s.players[e.p].pos); if (small()) await wait(500); $('.panel').innerHTML = `<div class="who">${pic(s.players[e.p].char)}<h2>${e.p === session.you ? 'Zar atıyorsun' : `${esc(s.players[e.p].name)} zar atıyor`}</h2></div>`; await world.roll(e.dice, ms(1050), (n) => play('knock', 1 / n)); $('.panel h2').textContent = `${e.dice[0]} + ${e.dice[1]} = ${e.dice[0] + e.dice[1]} adım`; await wait(750); break;
    case 'move': { world.hideDice(); world.mark([e.path.at(-1)]); const long = e.path.length > 8; await world.walk(e.p, e.path, ms(long ? 190 : 280), () => play('step')); s.players[e.p].pos = e.path.at(-1) ?? s.players[e.p].pos; mini(); await wait(120); break; }
    case 'cash': case 'lap': {
      const list = e.group ?? [e]; const out = list.filter((x) => x.n < 0); const into = list.filter((x) => x.n > 0);
      const big = Math.max(...list.map((x) => Math.abs(x.n)));
      if (out.length && into.length) { play(big >= 150 ? 'rent' : 'pay'); await Promise.all(into.map((x) => world.pay(out[0].p, x.p, x.n, ms(720)))); }
      else if (out.length) { play('pay'); await world.pay(out[0].p, null, big, ms(560)); } else { await world.pay(null, into[0].p, big, ms(620)); }
      if (into.length) play('gain');
      list.forEach((x) => count(x.p, x.n)); await wait(750); break;
    }
    case 'card': { play('card'); const n = note(`<img src="${world.bottle}" alt=""><p>${esc(CARDS[e.c].text)}</p>`); await wait(2400); n.remove(); break; }
    case 'ferry': play('whirl'); await wait(350); break;
    case 'bought': case 'build': case 'sold': s.land[e.i] = next.land[e.i]; if (e.t !== 'sold') { play(e.t === 'build' ? 'build' : 'buy'); await wait(180); } hud(); await world.rise(e.i, lot(s, e.i), ms(620)); await wait(220); break;
    case 'tide': { play('tide'); s.tide = e.tide; const n = note(e.tide === 'high' ? '<h2>Su kabarıyor</h2><p>Kıyı arsaları artık 1,5 kat kira alıyor.</p>' : '<h2>Su çekiliyor</h2><p>Tepe arsaları artık 1,5 kat kira alıyor.</p>', 'banner'); await wait(1900); n.remove(); break; }
    case 'out': { play('out'); const n = note(`<h2>${esc(s.players[e.p].name)} elendi</h2><p>Arsaları yeniden satışta.</p>`, 'banner'); await world.sink(e.p, ms(1700)); n.remove(); break; }
    case 'over': play(e.p === session.you ? 'win' : 'out'); break;
    case 'log': { said = `${esc(s.players[e.p].name)} ${esc(e.text)}`; const who = $('.panel .who'); if (who) who.innerHTML = `${pic(s.players[e.p].char)}<h2>${said}</h2>`; break; }
  }
}
function count(p, n) {
  const row = $(`.person[data-p="${p}"]`); if (!row) return; const el = $('.num', row); const from = shown.players[p].cash; const to = from + n; shown.players[p].cash = to; const at = performance.now();
  const f = document.createElement('span'); f.className = `float ${n < 0 ? 'minus' : ''}`; f.textContent = (n > 0 ? '+' : '') + n; row.append(f); setTimeout(() => f.remove(), 1300);
  const tick = () => { const t = document.hidden ? 1 : Math.min(1, (performance.now() - at) / 450); el.textContent = Math.round(from + (to - from) * t); if (t < 1 && el.isConnected) requestAnimationFrame(tick); }; tick();
}
// Aynı ödemenin iki ucu tek hareket olarak oynatılır
function pair(ev) {
  const out = [];
  for (const e of ev) { const last = out.at(-1); if (e.t === 'cash' && last?.t === 'cash' && e.n > 0 && (last.group ?? [last])[0].n < 0) last.group = [...(last.group ?? [{ ...last }]), e]; else out.push({ ...e }); }
  return out;
}

setInterval(() => {
  const el = $('.person.now b'); const { room } = session ?? {};
  if (!el || !room?.deadline) return;
  const left = Math.max(0, Math.round((room.deadline - room.now - (performance.now() - room.at)) / 1000));
  if (left <= 30) el.textContent = `${left} sn`;
}, 500);

await Promise.all(['800 40px Alegreya', '500 20px Alegreya'].map((f) => document.fonts.load(f, 'Gelgit ığşçöü'))).catch(() => {});
try { world = createWorld($('#sahne')); } catch (e) { console.error(e); app.innerHTML = '<div class="plate nogl"><h2>3B görüntü açılamadı</h2><p>Gelgit, WebGL destekleyen güncel bir tarayıcı ister. Tarayıcı ayarlarından donanım hızlandırmayı açıp tekrar dene.</p></div>'; throw e; }
world.portraits.forEach((c, i) => { faces[i] = c; });
world.onPick = (i) => { if (shown && !sheet.open) tileSheet(i); };
world.onRebuild = () => { if (shown && $('.game')) world.sync(TILES.map((_, i) => lot(shown, i)), shown); };
world.onResize = () => world.setRect(stage(document.body.dataset.mode));

home();
const back = linkCode();
if (back && savedToken(back)) call({ op: 'join', code: back, token: savedToken(back), ...me }).then(enter).catch((e) => toast(e.message));
