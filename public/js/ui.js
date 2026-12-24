import { TILES, DISTRICTS, TERRAIN, LEVELS, CARDS, CHARACTERS, RULES as R } from './data.js';
import { rent, buildCost, canBuild, ownedBy, partnerCost, sellValue, netWorth, hasUnion, nextDock, moon } from './engine.js';
import * as art from './art.js';
import { play, isMuted, toggleMute } from './audio.js';
import { localSession, onlineSession, savedLocal, savedToken, call } from './session.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'); const sheet = $('#sheet');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (n) => `<span class="num">${n}</span>`;
const N = TILES.length;
const pic = (c) => art.avatar(c, CHARACTERS[c].color);

let session = null; let shown = null; let queue = []; let playing = false; let busy = false; let tall = false;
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
function home() {
  session = null; shown = null; queue = [];
  const code = new URLSearchParams(location.search).get('oda')?.toUpperCase().slice(0, 5) || '';
  const saved = savedLocal();
  app.innerHTML = `<div class="home"><section class="hero"><svg viewBox="0 0 520 360" aria-hidden="true">${art.island()}</svg>
    <h1>Gelgit</h1><p>Zar at, adacık al, suyun yükseldiği anı kolla. Takımadanın en zengini kalan kazanır.</p></section>
    <section class="box"><div><label for="ad">Adın</label><input id="ad" type="text" maxlength="14" autocomplete="nickname" value="${esc(me.name)}" placeholder="Kaptan"></div>
    <div><span class="lab">Karakterin</span><div class="chars">${CHARACTERS.map((c, i) => `<button data-char="${i}" aria-pressed="${i === me.char}">${pic(i)}${c.kind}</button>`).join('')}</div></div>
    ${code ? `<button class="main" id="gir">${esc(code)} odasına katıl</button>` : '<button class="main" id="kur">Arkadaşlarla oda kur</button>'}
    ${code ? '<button id="kur">Yeni oda kur</button>' : `<div class="row"><input class="grow" style="width:0" id="kod" type="text" maxlength="5" placeholder="Oda kodu" aria-label="Oda kodu" autocapitalize="characters"><button id="gir">Katıl</button></div>`}
    <hr><div class="row"><button class="grow" id="bot">Botlarla oyna</button>${saved ? '<button class="grow" id="devam">Kaldığın yerden sürdür</button>' : ''}<button id="kural">Nasıl oynanır?</button></div></section></div>`;
  const remember = () => {
    me.name = $('#ad').value.trim() || 'Kaptan';
    localStorage.setItem('gelgit.ad', me.name); localStorage.setItem('gelgit.karakter', me.char);
  };
  on('[data-char]', (b) => {
    me.char = Number(b.dataset.char);
    app.querySelectorAll('[data-char]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  });
  on('#kur', async () => { remember(); enter(await call({ op: 'create', ...me })); });
  on('#gir', async () => {
    remember();
    const c = (code || $('#kod').value).trim().toUpperCase();
    if (c.length !== 5) throw new Error('Oda kodu beş harflidir.');
    enter(await call({ op: 'join', code: c, ...me, token: savedToken(c) || undefined }));
  });
  on('#bot', () => { remember(); botSetup(); });
  on('#devam', () => startLocal({ resume: saved }));
  on('#kural', rules);
}

function botSetup() {
  let count = 3; let limit = 25;
  const seg = (id, list, cur) => `<div class="seg">${list.map(([v, t]) => `<button data-${id}="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const draw = () => {
    sheet.innerHTML = `<h2>Botlarla oyna</h2><div><b>Rakip sayısı</b>${seg('n', [[1, '1'], [2, '2'], [3, '3']], count)}</div><div><b>Oyun süresi</b>${seg('l', LIMITS, limit)}</div>
      <div class="row"><button class="main grow" id="basla">Başla</button><button id="kapat">Vazgeç</button></div>`;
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
const LIMITS = [[15, '15 tur'], [25, '25 tur'], [0, 'Sonuna kadar']];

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
  const host = room.you === 0; const link = `${location.origin}/?oda=${room.code}`;
  app.innerHTML = `<div class="home"><section class="hero"><svg viewBox="0 0 520 360" aria-hidden="true">${art.island()}</svg><h1>Gelgit</h1><p>Linki arkadaşlarına gönder. Katılanlar burada görünür.</p></section>
    <section class="box"><div class="row"><div class="grow"><span class="lab">Oda kodu</span><div class="code">${esc(room.code)}</div></div><button id="link">Linki kopyala</button></div>
    <div class="seats">${room.seats.map((x, i) => `<div class="seat">${pic(x.char)}<b>${esc(x.name)}</b><small>${x.bot ? 'bot' : i === 0 ? 'kurucu' : ''}${i === room.you ? ' (sen)' : ''}</small>${host && i ? `<button class="plain" data-out="${i}">Çıkar</button>` : ''}</div>`).join('')}
    ${room.seats.length < 4 ? `<div class="seat empty"><b>Boş yer</b>${host ? '<button id="ekle">Bot ekle</button>' : ''}</div>` : ''}</div>
    <div><span class="lab">Oyun süresi</span><div class="seg">${LIMITS.map(([v, t]) => `<button data-l="${v}" ${host ? '' : 'disabled'} aria-pressed="${v === room.limit}">${t}</button>`).join('')}</div></div>
    ${host ? `<button class="main" id="basla" ${room.seats.length < 2 ? 'disabled' : ''}>Oyunu başlat</button>` : '<p>Odayı kuran oyunu başlatınca tahta açılır.</p>'}
    <div class="row"><button class="grow" id="kural">Nasıl oynanır?</button><button class="grow" id="cik">Odadan çık</button></div></section></div>`;
  on('#link', async () => { try { await navigator.clipboard.writeText(link); toast('Link kopyalandı.'); } catch { prompt('Linki kopyala:', link); } });
  on('#ekle', () => session.setup({ add: true })); on('[data-out]', (b) => session.setup({ remove: +b.dataset.out }));
  on('[data-l]', (b) => session.setup({ limit: +b.dataset.l })); on('#basla', () => session.setup({ start: true }));
  on('#kural', rules); on('#cik', exit);
}

function rules() {
  sheet.innerHTML = `<h2>Nasıl oynanır?</h2><ul>
    <li>Zar at, zincirdeki adacıklarda ilerle. Boş arsaya gelirsen satın alabilirsin.</li>
    <li><b>Gelgit:</b> Su ${R.tideRounds} turda bir yön değiştirir. Kabarınca kıyı mahalleleri, çekilince tepe mahalleleri daha çok kira getirir.</li>
    <li><b>Pusula:</b> Bir pusula harcayıp zarı bir eksik ya da bir fazla oynayabilirsin. Fener’den geçince ve çift atınca kazanırsın, en çok ${R.compassMax} tane taşırsın.</li>
    <li><b>Ortaklık:</b> Rakibin arsasında kirayı ödedikten sonra ortak olabilirsin. O arsanın kirasının yüzde ${R.partnerShare * 100} payı artık senindir.</li>
    <li>Her tur kendi arsalarından birine bir kat çıkabilirsin. Mahallenin üç arsası da seninse kira bir buçuk katına çıkar.</li>
    <li>İskeleden ${R.ferryFee} karşılığı sonraki iskeleye geçilir. Girdap geri sürükler, Gece Pazarı o tur inşaatı yarı fiyatına indirir, Dalgıç’ta üç midyeden birini açarsın, Kantar nakdinin onda birini alır.</li>
    <li>Fener’den her geçişte ${R.lapBonus} kazanırsın. ${R.moonFrom}. turdan sonra dolunay kiraları her tur yükseltir.</li>
    <li>Online odada her hamle için 75 saniyen var. Süre dolarsa o turu senin yerine bot tamamlar.</li>
    <li>Ödeyemeyen arsa satar, satacak şeyi kalmayan batar. Tur sınırı dolarsa en varlıklı oyuncu kazanır.</li></ul>
    <button class="main" id="kapat">Anladım</button>`;
  on('#kapat', () => sheet.close(), sheet); sheet.showModal();
}

// ---------- tahta ----------
let spots = []; let isle;
function layout() {
  tall = matchMedia('(max-width:860px),(max-aspect-ratio:1/1)').matches;
  const [w, h] = tall ? [800, 940] : [1200, 820]; const a = w / 2 - 62; const b = h / 2 - 62; const e = 2 / 3.1;
  const pts = []; const M = 3000;
  for (let k = 0; k <= M; k++) {
    const t = Math.PI / 2 + (k / M) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t);
    pts.push([w / 2 + a * Math.sign(c) * Math.abs(c) ** e, h / 2 + b * Math.sign(s) * Math.abs(s) ** e]);
  }
  const len = [0]; for (let k = 1; k <= M; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  let k = 0;
  spots = TILES.map((_, i) => { while (len[k] < (len[M] * i) / N) k++; return pts[k]; });
  isle = tall ? 'translate(148 270) scale(.97)' : 'translate(150 215) scale(1.02)';
  return [w, h];
}
const SPOT_COLOR = { lighthouse: '#2c5f8a', bottle: '#3b8f86', dock: '#5fb3c4', diver: '#22607e', whirl: '#174a66', market: '#54407e', toll: '#6b4a3a' };

function table() {
  const [w, h] = layout();
  app.innerHTML = `<div class="game"><div class="sea"><div class="table"><svg class="board" viewBox="0 0 ${w} ${h}">
    <g transform="${isle}">${art.island()}</g><path class="rope" d="M${spots.map((p) => p.join(' ')).join('L')}Z"/>
    ${TILES.map((t, i) => `<g class="islet ${t.d !== undefined ? DISTRICTS[t.d].terrain : ''}" data-i="${i}" tabindex="0" role="button" transform="translate(${spots[i].join(' ')}) scale(${tall ? 0.88 : 1})">
      <circle class="halo" r="57"/><circle class="rim" r="52"/><circle r="46" fill="${t.d !== undefined ? DISTRICTS[t.d].color : SPOT_COLOR[t.kind]}"/><g class="pic"></g>
      <text y="${t.d !== undefined ? 16 : 26}" ${t.name.length > 9 ? 'style="font-size:12.500px"' : ''}>${t.name}</text><text class="cost" y="${tall ? 34 : 33}"></text></g>`).join('')}
    <g id="flags">${spots.map((p, i) => `<g data-f="${i}" transform="translate(${p.join(' ')}) scale(${tall ? 0.88 : 1})"></g>`).join('')}</g>    <g id="tokens"></g></svg><section class="panel" aria-live="polite"></section></div></div><aside class="side"></aside></div>`;
  app.querySelectorAll('.islet').forEach((g) => {
    const open = () => tileSheet(+g.dataset.i);
    g.addEventListener('click', open); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  $('#tokens').innerHTML = shown.players.map((p, i) => `<g class="token" data-p="${i}"><circle r="21"/><g transform="translate(-16 -16) scale(.8)">${art.face(p.char)}</g></g>`).join('');
  $('.side').innerHTML = `<div class="top"><b>Gelgit</b><button class="plain" id="ses"></button><button class="plain" id="kural">Kurallar</button><button class="plain" id="cik">Çık</button></div>
    <div class="tide"></div><div class="people"></div><ul class="log"></ul>`;
  const label = () => { $('#ses').textContent = isMuted() ? 'Sesi aç' : 'Sesi kapat'; }; label();
  on('#ses', () => { toggleMute(); label(); }); on('#kural', rules);
  on('#cik', () => {
    sheet.innerHTML = `<h2>Oyundan çıkılsın mı?</h2><p>${session.online ? 'Yerini bir bot alır ve geri dönemezsin.' : 'Bu oyun silinir.'}</p><div class="row"><button class="grow" id="evet">Çık</button><button class="main grow" id="kapat">Oyunda kal</button></div>`;
    on('#kapat', () => sheet.close(), sheet); on('#evet', () => { sheet.close(); return exit(); }, sheet); sheet.showModal();
  });
}
addEventListener('resize', () => {
  if (!shown || !$('.game')) return;
  const was = tall; if (matchMedia('(max-width:860px),(max-aspect-ratio:1/1)').matches !== was) { table(); render(); }
});

function placeToken(p, pos) {
  const el = $(`.token[data-p="${p}"]`); if (!el) return;
  const [w, h] = tall ? [800, 940] : [1200, 820]; const [x, y] = spots[pos];
  const dx = w / 2 - x; const dy = h / 2 - y; const d = Math.hypot(dx, dy); const k = (p - (shown.players.length - 1) / 2) * 27;
  el.style.transform = `translate(${x + (dx / d) * 56 - (dy / d) * k}px,${y + (dy / d) * 56 + (dx / d) * k}px)`;
}

function render() {
  const s = shown; if (!$('.game')) return;
  $('.game').classList.toggle('high', s.tide === 'high');
  TILES.forEach((t, i) => {
    const g = $(`.islet[data-i="${i}"]`); const l = s.land[i];
    const k = tall ? 1.15 : 0.95; const y = l ? (tall ? -34 : -36) : (tall ? -23 : -32);
    $('.pic', g).innerHTML = `<g transform="translate(${-20 * k} ${y}) scale(${k})">${!l ? art.SPOT_ICON[t.kind] : l.level ? art.BUILDING[l.level] : art.DISTRICT_ICON[t.d]}</g>`;
    if (!l) { g.setAttribute('aria-label', t.name); return; }
    const owned = l.owner !== null; $('.cost', g).textContent = owned ? rent(s, i) : t.price;
    g.classList.toggle('union', owned && hasUnion(s, i));
    const flag = (p, x, r) => `<g transform="translate(${x} -40)"><rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="5" fill="${CHARACTERS[s.players[p].char].color}" stroke="#12333a" stroke-width="2.500"/><g transform="scale(${r / 23}) translate(-20 -20)">${art.face(s.players[p].char)}</g></g>`;
    $(`[data-f="${i}"]`).innerHTML = (owned ? flag(l.owner, tall ? 28 : 32, tall ? 15 : 18) : '') + (l.partner !== null ? flag(l.partner, -32, 13) : '');
    g.setAttribute('aria-label', `${t.name}, ${owned ? `sahibi ${s.players[l.owner].name}, kira ${rent(s, i)}` : `boş, fiyat ${t.price}`}`);
  });
  s.players.forEach((p, i) => {
    placeToken(i, p.pos); const el = $(`.token[data-p="${i}"]`);
    el.style.display = p.out ? 'none' : ''; el.classList.toggle('now', i === s.turn);
  });
  const left = R.tideRounds - ((s.round - 1) % R.tideRounds); const high = s.tide === 'high'; const glow = moon(s);
  $('.tide').innerHTML = `<b>${high ? 'Su kabardı' : 'Su çekildi'}</b><span>${high ? 'Kıyı' : 'Tepe'} kiraları yüksek. ${left} tur sonra döner. Tur ${s.round}${s.limit ? `/${s.limit}` : ''}.${glow > 1 ? ` Dolunay: kiralar ${glow.toFixed(1).replace('.', ',')} katı.` : ''}</span>`;
  $('.people').innerHTML = s.players.map((p, i) => `<div class="person ${i === s.turn && s.phase !== 'over' ? 'now' : ''} ${p.out ? 'out' : ''}" data-p="${i}">${pic(p.char)}<div><b>${esc(p.name)}${i === session.you ? ' (sen)' : ''}</b><small>${p.out ? 'battı' : `${ownedBy(s, i).length} arsa, ${p.compass} pusula`}</small></div>${num(p.cash)}</div>`).join('');
  panel();
}

const mine = () => shown.turn === session.you && shown.phase !== 'over';
const diceRow = () => (shown.dice ? `<div class="dice">${shown.dice.map(art.dieFace).join('')}</div>` : '');
const chips = (list, attr, label) => `<div class="chips">${list.map((i) => `<button data-${attr}="${i}" style="--c:${DISTRICTS[TILES[i].d].color}">${label(i)}</button>`).join('')}</div>`;

function panel() {
  const el = $('.panel'); const s = shown; const p = s.players[s.turn]; const t = TILES[p.pos]; const l = s.land[p.pos];
  app.querySelectorAll('.target').forEach((x) => x.classList.remove('target'));
  if (s.phase === 'over') {
    const order = s.players.map((_, i) => i).sort((x, y) => (y === s.winner) - (x === s.winner) || netWorth(s, y) - netWorth(s, x));
    el.innerHTML = `<h2>${s.winner === session.you ? 'Takımada senin!' : `${esc(s.players[s.winner].name)} kazandı`}</h2>${order.map((i) => `<div class="row">${pic(s.players[i].char)}<b class="grow">${esc(s.players[i].name)}</b>${num(netWorth(s, i))}</div>`).join('')}<button class="main" id="yeni">Ana sayfaya dön</button>`;
    on('#yeni', exit); return;
  }
  if (!mine()) {
    const doing = { roll: 'zar atacak', steer: 'rotasını seçiyor', buy: `${t.name} için düşünüyor`, partner: 'ortaklığı tartıyor', ferry: 'vapura bakıyor', diver: 'midye seçiyor', debt: 'borcu için arsa satıyor', end: 'turunu bitiriyor' }[s.phase];
    el.innerHTML = `${diceRow()}<div class="row">${pic(p.char)}<div class="grow"><h2>${esc(p.name)}</h2><p>${doing}</p></div></div>`; return;
  }
  const buildable = ownedBy(s, s.turn).filter((i) => canBuild(s, i));
  const build = buildable.length ? `<p>${s.discount ? 'Yarı fiyatına kat çık:' : 'Bu tur bir kat çıkabilirsin:'}</p>${chips(buildable, 'build', (i) => `${TILES[i].name}: ${LEVELS[s.land[i].level + 1]} ${num(buildCost(s, i))}`)}` : '';
  const ask = (title, text, yes, type) => `${diceRow()}<h2>${title}</h2><p>${text}</p><div class="acts"><button class="main" data-do="${type}">${yes}</button><button data-do="pass">Geç</button></div>`;
  let html = '';
  if (s.phase === 'roll') html = `<h2>Sıra sende</h2><button class="main" data-do="roll">Zar at</button>${build}`;
  if (s.phase === 'steer') {
    const sum = s.dice[0] + s.dice[1]; const to = (d) => (p.pos + sum + d) % N;
    [-1, 0, 1].forEach((d) => $(`.islet[data-i="${to(d)}"]`).classList.add('target'));
    html = `${diceRow()}<h2>${sum} attın</h2><p>Pusula harcarsan bir eksik ya da bir fazla gidersin. ${p.compass} pusulan var.</p><button class="main" data-steer="0">${TILES[to(0)].name}, ${sum} adım</button>
      <div class="acts"><button data-steer="-1">${TILES[to(-1)].name}, ${sum - 1}</button><button data-steer="1">${TILES[to(1)].name}, ${sum + 1}</button></div>`;
  }
  if (s.phase === 'buy') html = ask(t.name, `${DISTRICTS[t.d].name}. Kabaran suda ${rent(s, p.pos, 'high')}, çekilen suda ${rent(s, p.pos, 'low')} kira getirir.`, `Satın al ${num(t.price)}`, 'buy');
  if (s.phase === 'partner') html = ask('Ortak ol', `${esc(s.players[l.owner].name)} ile ${t.name} arsasını paylaş, kirasının yüzde ${R.partnerShare * 100} payını al.`, `Ortak ol ${num(partnerCost(s, p.pos))}`, 'partner');
  if (s.phase === 'ferry') { $(`.islet[data-i="${nextDock(p.pos)}"]`).classList.add('target'); html = ask('Vapur kalkıyor', `${TILES[nextDock(p.pos)].name} tarafına geçebilirsin.`, `Vapura bin ${num(R.ferryFee)}`, 'ferry'); }
  if (s.phase === 'diver') html = `<h2>Bir midye aç</h2><p>İkisinde inci var, birinde ceza.</p><div class="shells">${[0, 1, 2].map((i) => `<button data-shell="${i}" aria-label="${i + 1}. midye"><svg viewBox="0 0 40 40">${art.SPOT_ICON.diver}</svg></button>`).join('')}</div>`;
  if (s.phase === 'debt') html = `<h2>${num(s.pending.total)} ödemelisin</h2><p>Kasanda ${p.cash} var. Satılacak arsayı seç:</p>${chips(ownedBy(s, s.turn), 'sell', (i) => `${TILES[i].name} ${num(sellValue(s, i))}`)}`;
  if (s.phase === 'end') html = `${diceRow()}<h2>${t.name}</h2>${build}<button class="main" data-do="end">Turu bitir</button>`;
  el.innerHTML = html;
  on('[data-do]', (b) => send({ type: b.dataset.do }), el); on('[data-steer]', (b) => send({ type: 'steer', delta: +b.dataset.steer }), el);
  on('[data-build]', (b) => send({ type: 'build', i: +b.dataset.build }), el); on('[data-sell]', (b) => send({ type: 'sell', i: +b.dataset.sell }), el);
  on('[data-shell]', (b) => send({ type: 'shell', i: +b.dataset.shell }), el);
}
async function send(action) {
  if (busy || playing) return;
  busy = true; app.querySelectorAll('.panel button').forEach((b) => { b.disabled = true; });
  try { await session.send(action); } catch (e) { toast(e.message); if (!playing) panel(); } finally { busy = false; }
}

function tileSheet(i) {
  const s = shown; const t = TILES[i]; const l = s.land[i];
  const about = { lighthouse: `Her geçişte ${R.lapBonus} ve bir pusula kazandırır.`, bottle: 'Kıyıya vuran şişeden bir mesaj çıkar.', dock: `${R.ferryFee} karşılığı vapurla sonraki iskeleye geçilir.`, diver: 'Üç midyeden birini açarsın. Birinde ceza var.', whirl: 'Seni bir ile altı adacık arası geri sürükler.', market: 'O tur yarı fiyatına bir kat çıkabilirsin.', toll: 'Nakdinin onda birini alır.' };
  if (!l) sheet.innerHTML = `<h2>${t.name}</h2><p>${about[t.kind]}</p><button class="main" id="kapat">Tamam</button>`;
  else {
    const d = DISTRICTS[t.d];
    sheet.innerHTML = `<span class="tag" style="--c:${d.color}">${d.name}, ${TERRAIN[d.terrain].name.toLocaleLowerCase('tr')}</span><h2>${t.name}</h2>
      <p>${l.owner === null ? `Boş arsa, fiyatı ${t.price}.` : `Sahibi ${esc(s.players[l.owner].name)}.${l.partner !== null ? ` Ortağı ${esc(s.players[l.partner].name)}.` : ''}`} Her kat ${Math.round(t.price * R.buildRate)}.</p>
      <table><tr><th>Yapı</th><th>Su kabarınca</th><th>Su çekilince</th></tr>${LEVELS.map((n, k) => `<tr class="${l.owner !== null && k === l.level ? 'on' : ''}"><td>${n}</td><td>${rent(s, i, 'high', k)}</td><td>${rent(s, i, 'low', k)}</td></tr>`).join('')}</table><button class="main" id="kapat">Tamam</button>`;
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
    for (const e of ev) { if (!$('.game')) break; await animate(e, state, fast ? 0.15 : 1); }
    const wasMine = shown.turn === session?.you; shown = state;
    if (!queue.length) playing = false;
    if (session) { render(); if (!wasMine && mine()) play('turn'); }
    done();
  }
  playing = false;
}
function note(html) {
  const n = document.createElement('div'); n.className = 'note'; n.innerHTML = html; $('.table').append(n); return n;
}
async function animate(e, next, k) {
  const wait = (ms) => sleep(ms * k); const s = shown;
  switch (e.t) {
    case 'dice': {
      play('dice'); const el = $('.panel');
      el.innerHTML = `<div class="dice roll">${art.dieFace(1 + Math.floor(Math.random() * 6))}${art.dieFace(1 + Math.floor(Math.random() * 6))}</div>`;
      await wait(520); el.innerHTML = `<div class="dice">${e.dice.map(art.dieFace).join('')}</div>`; await wait(350); break;
    }
    case 'move': for (const pos of e.path) { placeToken(e.p, pos); play('step'); await wait(e.path.length > 8 ? 110 : 190); } s.players[e.p].pos = e.path.at(-1) ?? s.players[e.p].pos; break;
    case 'cash': case 'lap': {
      const row = $(`.person[data-p="${e.p}"]`); s.players[e.p].cash += e.n; $('.num', row).textContent = s.players[e.p].cash;
      const f = document.createElement('span'); f.className = `float ${e.n < 0 ? 'minus' : ''}`; f.textContent = (e.n > 0 ? '+' : '') + e.n; row.append(f); setTimeout(() => f.remove(), 1200);
      play(e.n < 0 ? 'pay' : 'gain'); await wait(380); break;
    }
    case 'card': { play('card'); const n = note(esc(CARDS[e.c].text)); await wait(2300); n.remove(); break; }
    case 'shell': {
      const n = note(`<div class="shells">${e.shells.map((v, i) => `<div style="flex:1;opacity:${i === e.i ? 1 : 0.45}"><svg viewBox="0 0 40 40">${art.SPOT_ICON.diver}</svg><br><b>${v > 0 ? '+' : ''}${v}</b></div>`).join('')}</div>`);
      await wait(1500); n.remove(); break;
    }
    case 'whirl': play('whirl'); await wait(500); break;
    case 'bought': play('buy'); s.land[e.i] = next.land[e.i]; render(); app.querySelectorAll('.panel button').forEach((b) => { b.disabled = true; }); await wait(400); break;
    case 'build': play('build'); s.land[e.i] = next.land[e.i]; render(); await wait(450); break;
    case 'sold': s.land[e.i] = next.land[e.i]; render(); break;
    case 'tide': { play('tide'); s.tide = e.tide; $('.game').classList.toggle('high', e.tide === 'high'); const n = note(e.tide === 'high' ? '<b>Su kabarıyor.</b><br>Şimdi kıyı mahalleleri kazandırır.' : '<b>Su çekiliyor.</b><br>Şimdi tepe mahalleleri kazandırır.'); await wait(1700); n.remove(); break; }
    case 'out': { play('out'); const n = note(`<b>${esc(s.players[e.p].name)} battı.</b><br>Arsaları yeniden satışta.`); await wait(1800); n.remove(); break; }
    case 'over': play(e.p === session.you ? 'win' : 'out'); break;
    case 'log': { const li = document.createElement('li'); li.innerHTML = `<b>${esc(s.players[e.p].name)}</b> ${esc(e.text)}`; const log = $('.log'); log.prepend(li); while (log.children.length > 40) log.lastChild.remove(); break; }
  }
}

setInterval(() => {
  const el = $('.person.now small'); const { room } = session ?? {};
  if (!el || !room?.deadline) return;
  const left = Math.max(0, Math.round((room.deadline - room.now - (performance.now() - room.at)) / 1000));
  if (left <= 30) el.textContent = `${left} saniye kaldı`;
}, 500);

home();
const back = new URLSearchParams(location.search).get('oda')?.toUpperCase();
if (back && savedToken(back)) call({ op: 'join', code: back, token: savedToken(back), ...me }).then(enter).catch((e) => toast(e.message));
