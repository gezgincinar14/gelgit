# Gelgit

Özgün bir ada ticareti oyunu. Online odalarda 2-4 kişi ya da botlara karşı oynanır.

- `public/js/engine.js`: kurallar (tarayıcı ve sunucu aynı motoru kullanır)
- `public/js/data.js`: tahta, kartlar, fiyatlar
- `public/js/board.js`, `art.js`: tahtanın yerleşimi, baskısı ve kare resimleri
- `public/js/world.js`: masa, pullar, zarlar ve hareketler
- `lib/rooms.js`, `api/room.js`: online odalar
- `node dev.mjs`: yerelde aç (http://localhost:3000)
- `npm test`: testler

## Vercel'e kurulum
1. Depoyu Vercel'de içe aktar. Framework olarak "Other" seç, derleme komutu gerekmez.
2. Projenin Storage bölümünden Upstash Redis ekleyip projeye bağla.
   `KV_REST_API_URL` ve `KV_REST_API_TOKEN` (ya da `UPSTASH_REDIS_REST_URL` / `_TOKEN`) tanımlanmış olmalı.
3. `main` dalına gönderilen her değişiklik yayına çıkar; veritabanı bağlandıktan sonra bir yayın gerekir. Veritabanı yoksa botlu oyun çalışır, oda kurma uyarı verir.
