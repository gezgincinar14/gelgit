// Oyundaki bütün çizimler: karakterler, adacık simgeleri, yapılar ve orta ada.
const INK = '#12333a';
const eyes = (x, y, r = 2.6) =>
  `<circle cx="${20 - x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${20 + x}" cy="${y}" r="${r}" fill="${INK}"/>`;

const FACES = [
  // Martı: kasketli
  `<path d="M7 24c0-10 6-15 13-15s13 5 13 15c0 8-6 13-13 13S7 32 7 24Z" fill="#fff"/>
   <path d="M8 16c3-9 21-9 24 0l3 2H5Z" fill="#2c5f8a"/><rect x="8" y="14" width="24" height="3" fill="#f2ab27"/>
   ${eyes(6, 22)}<path d="M15 26h10l-5 8Z" fill="#f2912b"/>`,
  // Yengeç: tek kaşı kalkık
  `<path d="M4 15c-3-6 1-10 5-9-2 3 0 4 2 5-1 4-4 6-7 4ZM36 15c3-6-1-10-5-9 2 3 0 4-2 5 1 4 4 6 7 4Z" fill="#b91f38"/>
   <ellipse cx="20" cy="24" rx="15" ry="11" fill="#e2304a"/><path d="M14 15v-5M26 15v-5" stroke="#e2304a" stroke-width="3"/>
   <circle cx="14" cy="10" r="4.4" fill="#fff"/><circle cx="26" cy="10" r="4.4" fill="#fff"/>${eyes(6, 10, 2.2)}
   <path d="M22 4l8-1" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M14 27q6 4 12-1" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // Kedi: denizci fularlı
  `<path d="M8 6l8 6h8l8-6v18c0 8-6 12-12 12S8 32 8 24Z" fill="#ff9a3d"/>
   <path d="M20 10v6M14 11l1 4M26 11l-1 4" stroke="#c9641a" stroke-width="2.2" stroke-linecap="round"/>
   ${eyes(5.5, 21)}<path d="M18 25h4l-2 2.4Z" fill="#7a2f1d"/><path d="M4 24l7 1M4 29l7-1M36 24l-7 1M36 29l-7-1" stroke="${INK}" stroke-width="1.2"/>
   <path d="M10 32q10 6 20 0l-2 5q-8 4-16 0Z" fill="#2a9d8f"/>`,
  // Ahtapot: gözlüklü
  `<path d="M7 20C7 10 13 5 20 5s13 5 13 15c0 6 3 8 3 12-3 3-6 1-7-2-1 5-5 6-7 2-1 4-4 4-5 0-2 4-6 3-7-2-1 3-4 5-7 2 1-4 4-6 4-12Z" fill="#8b5cf6"/>
   <circle cx="14" cy="19" r="5.2" fill="#fff" stroke="${INK}" stroke-width="1.8"/><circle cx="26" cy="19" r="5.2" fill="#fff" stroke="${INK}" stroke-width="1.8"/>
   ${eyes(6, 19.5, 2.2)}<path d="M17 27q3 2.4 6 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
];
export const face = (c) => FACES[c];
export const avatar = (c, color) =>
  `<svg class="avatar" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${color}" opacity=".3"/>${FACES[c]}</svg>`;

// 40x40 simgeler. Mahalle simgeleri koyu zemine açık renkle basılır.
const W = '#fdfbf0';
const line = (d, w = 3) => `<path d="${d}" fill="none" stroke="${W}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const DISTRICT_ICON = [
  line('M6 8Q20 34 34 8M11 16L26 24M29 16L14 24M20 27V9M6 8H34', 2.4),
  `<g fill="${W}"><circle cx="14" cy="17" r="5"/><circle cx="25" cy="17" r="5"/><circle cx="19.5" cy="25" r="5"/><circle cx="19.5" cy="33" r="3.6"/></g>${line('M20 12Q20 6 28 5')}`,
  `<path d="M4 33L15 13L22 25L27 18L36 33Z" fill="${W}"/>${line('M8 8h.1M20 6h.1M31 10h.1', 4)}`,
  line('M5 15H24a5 5 0 1 0-5-6M5 22H31a5 5 0 1 1-5 6M5 29H17'),
  `<path d="M19 4V28H5Z" fill="${W}"/><path d="M23 10V28H34Z" fill="${W}" opacity=".75"/>${line('M5 33Q12 37 20 33T35 33')}`,
  `<path d="M20 4l4.6 10.4L36 15.6l-8.500 7.600L30 34.500 20 28.700 10 34.500l2.500-11.300L4 15.600l11.400-1.200Z" fill="${W}"/>`,
];
export const SPOT_ICON = {
  lighthouse: `<path d="M15 14h10l3 23H12Z" fill="#fff"/><path d="M14.400 20h11.200l.8 6H13.600Z" fill="#e8503a"/><rect x="14" y="7" width="12" height="7" rx="1" fill="#ffd24a"/><path d="M12 7l8-5 8 5Z" fill="#e8503a"/>`,
  bottle: `<g transform="rotate(32 20 20)"><path d="M16 4h8v8c5 2 6 5 6 9v13q0 3-3 3H13q-3 0-3-3V21c0-4 1-7 6-9Z" fill="#bff0dd" opacity=".9"/><rect x="15" y="2" width="10" height="5" rx="1.500" fill="#a8683a"/><rect x="15" y="17" width="10" height="16" rx="2" fill="#fff6d8"/><path d="M17.500 21h5M17.500 25h5" stroke="#a8683a" stroke-width="1.600"/></g>`,
  dock: `<rect x="3" y="25" width="34" height="5" rx="1" fill="#c98a52"/><path d="M8 30v7M20 30v7M32 30v7" stroke="#8a5a30" stroke-width="3.500"/><path d="M9 21h20l-3 -7H13Z" fill="#fff"/><rect x="18" y="5" width="5" height="9" fill="#e8503a"/><path d="M6 20h28l-4 5H10Z" fill="#2c5f8a"/>`,
  diver: `<path d="M4 23C6 9 34 9 36 23Z" fill="#ffb4a2"/><path d="M20 12v11M12 14l3 9M28 14l-3 9" stroke="#e07a68" stroke-width="2"/><path d="M4 25q16 14 32 0Z" fill="#e88f7e"/><circle cx="20" cy="25" r="4.500" fill="#fff"/>`,
  whirl: `<path d="M20 20c2-3 7-1 6 4-1 6-11 7-14 0-3-9 6-17 15-14 11 4 12 17 5 24" fill="none" stroke="#dff7ff" stroke-width="3.600" stroke-linecap="round"/>`,
  market: `<rect x="7" y="17" width="26" height="19" rx="1" fill="#fff6d8"/><path d="M4 9h32l2 9q-3 4-6 0-3 4-6 0-3 4-6 0-3 4-6 0-3 4-6 0-3 4-6 0Z" fill="#e8503a"/><circle cx="20" cy="28" r="5" fill="#ffd24a"/>`,
  toll: `<path d="M20 5v29M12 35h16M6 12h28" stroke="#fff6d8" stroke-width="3" stroke-linecap="round"/><path d="M2 24l5-11 5 11q-5 5-10 0ZM28 24l5-11 5 11q-5 5-10 0Z" fill="#ffd24a"/>`,
};
// Yapı katları: tezgâh, atölye, kule
export const BUILDING = [
  '',
  `<path d="M9 18h22v17H9Z" fill="#fff6d8"/><path d="M6 11h28v7H6Z" fill="${W}"/><path d="M12 11h5v7h-5ZM23 11h5v7h-5Z" fill="${INK}" opacity=".55"/><rect x="9" y="26" width="22" height="4" fill="#a8683a"/>`,
  `<path d="M5 18L20 6L35 18V35H5Z" fill="#fff6d8"/><path d="M3 19L20 5L37 19" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><rect x="16" y="24" width="8" height="11" fill="#a8683a"/><rect x="8" y="22" width="5" height="5" fill="#ffd24a"/><rect x="27" y="22" width="5" height="5" fill="#ffd24a"/>`,
  `<path d="M13 14h14v22H13Z" fill="#fff6d8"/><path d="M4 24h9v12H4ZM27 24h9v12h-9Z" fill="#ead9ac"/><path d="M11 14L20 1L29 14Z" fill="${INK}"/><rect x="17.500" y="18" width="5" height="6" rx="2.500" fill="#ffd24a"/><path d="M20 1V-5l7 2.500L20 0" fill="#ffd24a" stroke="${INK}" stroke-width="1"/><rect x="17" y="29" width="6" height="7" fill="#a8683a"/>`,
];

// Orta ada, 520x360 kutuya çizilir
export function island() {
  const house = (x, y, c, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0h26v20H0Z" fill="#fbf3dc"/><path d="M-4 1L13-13L30 1Z" fill="${c}"/><rect x="10" y="9" width="7" height="11" fill="#8a5a30"/><rect class="lamp" x="3" y="6" width="5" height="5" fill="#ffd24a"/></g>`;
  const pine = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-2" y="0" width="4" height="9" fill="#7a5230"/><path d="M0-30L12-10H7L15 2H-15L-7-10H-12Z" fill="#1f7a5c"/></g>`;
  return `<g class="isle">
    <path class="foam" d="M18 268C-8 206 74 170 122 150C168 88 262 60 330 104C420 104 512 170 506 246C500 330 380 352 262 348C140 356 44 334 18 268Z"/>
    <path d="M36 262C16 214 90 184 134 160C178 104 258 80 322 118C408 118 492 178 486 242C480 314 372 334 262 330C150 338 58 318 36 262Z" fill="#f3d9a0"/>
    <path d="M70 254C60 220 116 200 152 174C192 124 256 104 312 136C390 136 456 188 450 236C444 290 356 306 260 302C166 308 86 298 70 254Z" fill="#79bd6a"/>
    <path d="M150 226C164 150 214 110 262 122C318 126 342 176 352 232C300 262 200 262 150 226Z" fill="#5aa35c"/>
    <path d="M196 196C212 150 236 132 264 138C296 144 308 172 314 200C280 220 226 218 196 196Z" fill="#478f55"/>
    <path d="M262 150Q300 190 250 214T300 262T250 304" fill="none" stroke="#f3d9a0" stroke-width="9" stroke-linecap="round"/>
    <g class="beam"><path d="M262 58L520-10V60Z" fill="#fff3b0" opacity=".35"/><path d="M262 58L4-10V60Z" fill="#fff3b0" opacity=".22"/></g>
    <path d="M247 74h30l8 78h-46Z" fill="#fff"/><path d="M244.500 98h35l2 18h-39ZM241 132h42l2 20h-46Z" fill="#e8503a"/>
    <rect x="243" y="66" width="38" height="8" rx="2" fill="${INK}"/><rect x="250" y="46" width="24" height="20" fill="#ffd24a"/><path d="M244 47L262 28L280 47Z" fill="#e8503a"/>
    ${pine(188, 168)}${pine(208, 182, 0.8)}${pine(330, 176, 0.9)}${pine(396, 206)}${pine(106, 240, 0.8)}${pine(420, 246, 0.7)}
    ${house(126, 218, '#f0644b')}${house(166, 246, '#4f7fe0', 1.1)}${house(322, 226, '#a06acb', 1.1)}${house(366, 248, '#f2ab27')}${house(212, 272, '#27b9b0', 0.9)}${house(292, 280, '#f0644b', 0.8)}
  </g>`;
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export const dieFace = (n) => `<svg class="die" viewBox="0 0 60 60" role="img" aria-label="${n}"><rect x="3" y="3" width="54" height="54" rx="15"/>${
  PIPS[n].map((k) => `<circle cx="${16 + (k % 3) * 14}" cy="${16 + Math.floor(k / 3) * 14}" r="5"/>`).join('')}</svg>`;
