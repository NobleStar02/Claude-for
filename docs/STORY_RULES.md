# Senaryo kuralları (haftalık yazar oturumu bunları uygular)

## Kurgu: soğuk açılış → geri sarma → sırayla anlatım → döngü
1. **Sahne 0 – Soğuk açılış (`"flash": N`)**: Videonun doruk anı (sahne N) önce gösterilir, soluk renkte.
   Metin durumu anlatır ama nedenini söylemez: "The army is trapped… Minutes ago, they were winning."
2. **Sahne 1 – Geri sarma (`"caption": "One hour earlier"`)**: Görüntü hızla geri sarılır; anlatım olayın başından başlar.
3. **Sahne 2…N-1 – Neden-sonuç zinciri**: Her sahne bir öncekinin sonucudur. Birlikler bir sahnede nerede bittiyse
   sonraki hareketleri oradan başlar (validator kontrol eder).
4. **Sahne N – Doruk**: Açılıştaki an şimdi bağlamıyla gelir. Metin bunu bağlar: "And this is the moment from the start."
5. **Son sahne – Döngü**: Açılıştaki bir anahtar kelimeyi tekrarlar ve ilk sahneye geri bağlanır (tekrar izlenme).

## Biçim
- İngilizce, kısa cümleler, toplam ≤ 145 kelime (~55 sn). 7–10 sahne.
- Sayı ve özel isim kullan (625, 700, Khalid). Uydurma bilgi yok; tartışmalı rakamlarda "about".
- Peygamber veya sahabe görselleştirilmez; sadece birlik blokları ve etiketler.
- Başlık: merak + özel isim, ≤ 90 karakter, emoji yok. Açıklama sonunda 3–5 konuya özel hashtag.
- Konu seçimi: `research/trends.json` içinde öne çıkan temalar × daha önce yapılmamış (`queue/done/`).

## Şablon: battle_3d
- `world.landmarks`: mountain / hill (pos, size, height, label). `world.units`: id, label, color, pos, cols, rows, [shape: cavalry], [y].
- Koordinat: x doğu, z güney; alan yaklaşık −50…50. Her sahnede `camera {target, dist, pitch, yaw}`.
- `moves: [{unit, path: [[x,z],…], keep?}]` — `keep` birliğin bir kısmını yerinde bırakır.
- Örnek: `queue/done/0001-uhud.json` (yoksa `queue/0001-uhud.json`).
