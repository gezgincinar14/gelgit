// Oyunun tüm sabitleri: takımada, mahalleler, kartlar, sayılar.
export const RULES = {
  startCash: 800, lapBonus: 120, tideRounds: 3, sellRate: 0.6,
  rentRate: [0.25, 0.65, 1.2, 1.9], buildRate: 0.5, maxLevel: 3, unionBonus: 1.5,
  moonFrom: 10, moonStep: 0.2,
};

// Suyun yüksek ve alçak olduğu turlarda kira çarpanı
export const TERRAIN = {
  coast: { name: 'Kıyı', high: 1.5, low: 1 },
  hill: { name: 'Tepe', high: 1, low: 1.5 },
};

export const DISTRICTS = [
  { id: 'ag', name: 'Ağ Mahallesi', color: '#c8503a', terrain: 'coast' },
  { id: 'bag', name: 'Bağ Mahallesi', color: '#6d8f3c', terrain: 'hill' },
  { id: 'tuz', name: 'Tuz Mahallesi', color: '#2f8f95', terrain: 'coast' },
  { id: 'ruzgar', name: 'Rüzgâr Mahallesi', color: '#7d5a9e', terrain: 'hill' },
  { id: 'yelken', name: 'Yelken Mahallesi', color: '#d08a1e', terrain: 'coast' },
];

const land = (name, d, price) => ({ kind: 'land', name, d, price });
const spot = (kind, name) => ({ kind, name });

export const TILES = [
  spot('lighthouse', 'Fener'),
  land('Ağ Evi', 0, 65), land('Kovalı', 0, 75), land('Mangal', 0, 90),
  spot('dock', 'İskele'),
  land('Asmalı', 1, 110), land('Şırahane', 1, 125), land('Zeytinli', 1, 140),
  spot('bottle', 'Şişe'),
  land('Tuzla', 2, 165), land('Köpüklü', 2, 185), land('Sedefli', 2, 205),
  land('Fırıldak', 3, 230), land('Uçurtma', 3, 255),
  spot('dock', 'İskele'),
  land('Uğultu', 3, 280),
  land('Yelkenci', 4, 310), land('Halatlı', 4, 345),
  spot('bottle', 'Şişe'),
  land('Kaptanlar', 4, 390),
];

export const LEVELS = ['Boş arsa', 'Tezgâh', 'Atölye', 'Kule'];

export const CARDS = [
  { text: 'Kıyıya vuran sandıktan gümüş kaşıklar çıktı.', fx: { cash: 90 } },
  { text: 'Martılar öğle yemeğini kaçırdı, sofrayı sen kurdun.', fx: { cash: -45 } },
  { text: 'Ada gazetesine çıktın. Her komşu sana tebrik zarfı getirdi.', fx: { each: 25 } },
  { text: 'Çorba yarışmasını kazandın.', fx: { cash: 70 } },
  { text: 'Teknenin dibini yosun bağladı.', fx: { cash: -60 } },
  { text: 'Fenerci seni çaya çağırıyor. Fener’e git.', fx: { goto: 0 } },
  { text: 'Ay bu gece şaşırdı, su yön değiştirdi.', fx: { tide: true } },
  { text: 'Marangozun sana borcu vardı. En ucuz arsana bir kat çıktı.', fx: { freeBuild: true } },
  { text: 'Unuttuğun balık ağı dolu geldi.', fx: { cash: 50 } },
];

export const CHARACTERS = [
  { id: 'marti', name: 'Müjgan', kind: 'Martı', color: '#4a90b8', reserve: 130, bold: 0.9 },
  { id: 'yengec', name: 'Yakup', kind: 'Yengeç', color: '#cf4a35', reserve: 50, bold: 1.3 },
  { id: 'kedi', name: 'Karamel', kind: 'Kedi', color: '#e39a35', reserve: 90, bold: 1.1 },
  { id: 'ahtapot', name: 'Aytekin', kind: 'Ahtapot', color: '#7a5cc0', reserve: 80, bold: 1.0 },
];
