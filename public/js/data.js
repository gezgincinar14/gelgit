// Oyunun tüm sabitleri: takımada, mahalleler, kartlar, sayılar.
export const RULES = {
  startCash: 850, lapBonus: 110, compassStart: 1, compassMax: 3,
  ferryFee: 35, taxRate: 0.1, tideRounds: 3, sellRate: 0.6,
  rentRate: [0.22, 0.55, 1.05, 1.75], buildRate: 0.55, maxLevel: 3,
  unionBonus: 1.5, partnerShare: 0.4, moonFrom: 12, moonStep: 0.2, partnerCost: 0.55,
};

// tide: kabaran suda (high) ve çekilen suda (low) kira çarpanı
export const TERRAIN = {
  coast: { name: 'Kıyı', high: 1.5, low: 0.75 },
  hill: { name: 'Tepe', high: 0.9, low: 1.25 },
};

export const DISTRICTS = [
  { id: 'ag', name: 'Ağ Mahallesi', color: '#f0644b', terrain: 'coast' },
  { id: 'bag', name: 'Bağ Mahallesi', color: '#7fb23f', terrain: 'hill' },
  { id: 'tuz', name: 'Tuz Mahallesi', color: '#27b9b0', terrain: 'coast' },
  { id: 'ruzgar', name: 'Rüzgâr Mahallesi', color: '#a06acb', terrain: 'hill' },
  { id: 'yelken', name: 'Yelken Mahallesi', color: '#f2ab27', terrain: 'coast' },
  { id: 'yildiz', name: 'Yıldız Mahallesi', color: '#4f7fe0', terrain: 'hill' },
];

const land = (name, d, price) => ({ kind: 'land', name, d, price });
const spot = (kind, name) => ({ kind, name });

export const TILES = [
  spot('lighthouse', 'Fener'),
  land('Ağ Evi', 0, 65), land('Kovalı', 0, 75), spot('bottle', 'Şişe'), land('Mangal', 0, 90),
  spot('dock', 'Batı İskele'),
  land('Asmalı', 1, 105), spot('diver', 'Dalgıç'), land('Şırahane', 1, 120), land('Zeytinli', 1, 135),
  spot('whirl', 'Girdap'),
  land('Tuzla', 2, 155), land('Köpüklü', 2, 175), spot('bottle', 'Şişe'), land('Sedefli', 2, 190),
  spot('market', 'Gece Pazarı'),
  land('Fırıldak', 3, 210), spot('dock', 'Kuzey İskele'), land('Uçurtma', 3, 235), land('Uğultu', 3, 255),
  spot('bottle', 'Şişe'),
  land('Yelkenci', 4, 275), land('Halatlı', 4, 300), spot('toll', 'Kantar'), land('Kaptanlar', 4, 330),
  spot('dock', 'Doğu İskele'),
  land('Rasathane', 5, 350), land('Kuyruklu', 5, 385), spot('bottle', 'Şişe'), land('Samanyolu', 5, 430),
];

export const LEVELS = ['Boş arsa', 'Tezgâh', 'Atölye', 'Kule'];

export const CARDS = [
  { text: 'Kıyıya vuran sandıktan eski gümüş kaşıklar çıktı. Hepsini sattın.', fx: { cash: 95 } },
  { text: 'Martılar öğle yemeğini kaçırdı, sen de herkese yeni sofra kurdun.', fx: { cash: -45 } },
  { text: 'Ada gazetesi senden bahsetti. Komşular tebrik zarfı getirdi.', fx: { each: 25 } },
  { text: 'Çorba yarışmasını kazandın. Tarifin gizli kalacak.', fx: { cash: 70 } },
  { text: 'Teknenin dibini yosun bağladı, temizlik parası çıktı.', fx: { cash: -60 } },
  { text: 'Yaşlı kaptan sana cebindeki pusulayı bıraktı.', fx: { compass: 1 } },
  { text: 'Arkadan esen yel seni üç adacık ileri attı.', fx: { move: 3 } },
  { text: 'Şapkan uçtu. Peşinden iki adacık geri gittin.', fx: { move: -2 } },
  { text: 'Fenerci seni çaya çağırıyor. Doğruca Fener’e git.', fx: { goto: 0 } },
  { text: 'Pazarcılar tezgâhını hazırlamış bile. Gece Pazarı’na git.', fx: { goto: 15 } },
  { text: 'Ay bu gece şaşırdı: su bir anda yön değiştirdi.', fx: { tide: true } },
  { text: 'Kum fırtınası çatıları söktü. Her yapı katı için 20 öde.', fx: { repair: 20 } },
  { text: 'Usta marangoz sana bir iyilik borçlu. En ucuz arsana bedava bir kat çıktı.', fx: { freeBuild: true } },
  { text: 'Unuttuğun bir balık ağı dolu geldi.', fx: { cash: 50 } },
];

export const CHARACTERS = [
  { id: 'marti', name: 'Müjgan', kind: 'Martı', color: '#eef3f5', reserve: 160, bold: 0.9 },
  { id: 'yengec', name: 'Yakup', kind: 'Yengeç', color: '#e2304a', reserve: 60, bold: 1.3 },
  { id: 'kedi', name: 'Karamel', kind: 'Kedi', color: '#ff9a3d', reserve: 110, bold: 1.1 },
  { id: 'ahtapot', name: 'Aytekin', kind: 'Ahtapot', color: '#8b5cf6', reserve: 90, bold: 1.0 },
];
