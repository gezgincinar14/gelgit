// Ses dosyası yok; efektler WebAudio ile üretilir.
let ctx; let sea; let muted = localStorage.getItem('gelgit.ses') === '0';
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (sea) sea.gain.value = muted ? 0 : 0.05; localStorage.setItem('gelgit.ses', muted ? '0' : '1'); return muted; }

function tone(f, at = 0, len = 0.12, type = 'triangle', vol = 0.12, slide = 1) {
  const t = ctx.currentTime + at; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
function wave(len, from, to, vol) {
  const n = ctx.sampleRate * len; const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n);
  const s = ctx.createBufferSource(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; g.gain.value = vol;
  f.frequency.setValueAtTime(from, ctx.currentTime); f.frequency.linearRampToValueAtTime(to, ctx.currentTime + len);
  s.connect(f).connect(g).connect(ctx.destination); s.start();
}
const FX = {
  knock: (v = 1) => { wave(0.07, 2600, 500, 0.9 * v); tone(190 + Math.random() * 60, 0, 0.07, 'triangle', 0.16 * v, 0.6); },
  step: () => { wave(0.05, 1500, 400, 0.4); tone(300 + Math.random() * 40, 0, 0.06, 'triangle', 0.07, 0.7); },
  rent: () => { tone(82, 0, 0.7, 'sawtooth', 0.09, 0.7); tone(123, 0.05, 0.5, 'triangle', 0.12, 0.7); wave(0.5, 300, 80, 0.6); },
  gain: () => [1568, 2093, 1760, 2349, 2637].forEach((f, i) => { tone(f, i * 0.045, 0.22, 'sine', 0.05); tone(f * 2.76, i * 0.045, 0.07, 'sine', 0.02); }),
  pay: () => [440, 330].forEach((f, i) => tone(f, i * 0.09, 0.16)),
  buy: () => [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.2)),
  build: () => [0, 150, 290, 470].forEach((ms) => setTimeout(() => FX.knock(0.8), ms)),
  card: () => { tone(300, 0, 0.2, 'sine', 0.12, 2.2); tone(900, 0.16, 0.2, 'sine', 0.06); },
  tide: () => { wave(2.6, 200, 1500, 0.7); [147, 220, 294].forEach((f, i) => tone(f, i * 0.12, 1.6, 'sine', 0.06)); },
  whirl: () => tone(700, 0, 0.7, 'sine', 0.12, 0.2),
  out: () => [330, 277, 220, 165].forEach((f, i) => tone(f, i * 0.16, 0.3, 'sawtooth', 0.05)),
  turn: () => [659, 880].forEach((f, i) => tone(f, i * 0.1, 0.2, 'sine', 0.1)),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.3)),
};
export function play(name, v) {
  if (muted) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); FX[name](v); } catch { /* ses desteklenmiyor */ }
}
// Arka planda kısık deniz: süzülmüş gürültü, yavaş kabarıp iner
export function ambience() {
  if (sea) return;
  try {
    ctx ??= new AudioContext(); const n = ctx.sampleRate * 8; const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) - low) * 0.06; d[i] = low * 3 * (0.55 + 0.45 * Math.sin((i / n) * Math.PI * 4 + c)); } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4000) / ctx.sampleRate; sea = ctx.createGain(); sea.gain.value = muted ? 0 : 0.05; s.connect(sea).connect(ctx.destination); s.start();
  } catch { /* ses desteklenmiyor */ }
}
