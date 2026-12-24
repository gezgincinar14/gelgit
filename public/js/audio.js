// Ses dosyası yok; efektler WebAudio ile üretilir.
let ctx; let muted = localStorage.getItem('gelgit.ses') === '0';
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; localStorage.setItem('gelgit.ses', muted ? '0' : '1'); return muted; }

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
  dice: () => [0, 0.07, 0.13, 0.22].forEach((t, i) => tone(230 + i * 45, t, 0.05, 'square', 0.05)),
  step: () => tone(520, 0, 0.06, 'sine', 0.07, 1.3),
  gain: () => [784, 1047, 1319].forEach((f, i) => tone(f, i * 0.06, 0.16)),
  pay: () => [440, 330].forEach((f, i) => tone(f, i * 0.09, 0.16)),
  buy: () => [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.2)),
  build: () => [0, 0.12, 0.24].forEach((t) => tone(170, t, 0.07, 'square', 0.09, 0.6)),
  card: () => { tone(300, 0, 0.2, 'sine', 0.12, 2.2); tone(900, 0.16, 0.2, 'sine', 0.06); },
  tide: () => wave(1.6, 250, 1400, 0.35),
  whirl: () => tone(700, 0, 0.7, 'sine', 0.12, 0.2),
  out: () => [330, 277, 220, 165].forEach((f, i) => tone(f, i * 0.16, 0.3, 'sawtooth', 0.05)),
  turn: () => [659, 880].forEach((f, i) => tone(f, i * 0.1, 0.2, 'sine', 0.1)),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.3)),
};
export function play(name) {
  if (muted) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); FX[name](); } catch { /* ses desteklenmiyor */ }
}
