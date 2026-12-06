# İçerik stratejisi – @tipsshorts-kb

Araştırma: 6 YouTube araması, 2026-12-06 (başlık + izlenme). Video içerikleri bot engeli nedeniyle
açılamadı; derin analiz için `rea-video`'ya dosya yüklenmeli.

## Ne tutuyor (veri)

| Kalıp | Örnek | İzlenme |
|---|---|---|
| Harita animasyonu (yayılma / sınırlar) | Animated map shows how religion spread | 23.9M |
| | Rise of Islam using Google Earth | 607K |
| | Evolution of South Korea (Map Animation) | 248K |
| İslam tarihi kişi/nesne hikâyesi | The Great "Umar bin Abdulaziz" | 3.4M |
| | Story of Hajre Aswad | 1.6M |
| Merak / rekor kancası | The Shortest War EVER | 3.6M |
| Yükseliş ve çöküş | Rise and Fall of the Ottoman Empire | 791K |
| Sinematik "4K edit" | RISE OF ISLAM – short documentary | 836K |
| Kanalın kendi en iyisi | The Uhud War | 516 |

Sonuç: **harita + İslam/imparatorluk tarihi + güçlü kanca** en güçlü kesişim. Hepsi Three.js ile
kodla üretilebilir; AI görüntüye gerek yok.

## Harita

```mermaid
flowchart TD
    K[Kanal: Tarih Shorts, İngilizce, 30-45 sn] --> S1 & S2 & S3 & S4
    S1[Seri 1: Empire in 45 Seconds<br/>sınır zaman atlaması] --> T1[Şablon: map_timelapse]
    S2[Seri 2: Battle in 3D<br/>Uhud, Badr, Hattin, Malazgirt, 1453] --> T2[Şablon: battle_3d]
    S3[Seri 3: Legends<br/>Ömer b. Abdülaziz, Selahaddin, Fatih] --> T3[Şablon: legend_timeline]
    S4[Seri 4: History's Strangest<br/>en kısa savaş, rekorlar] --> T4[Şablon: counter_reveal]
    T1 & T2 & T3 & T4 --> P[Ortak: kanca 1.5 sn, altyazı, döngüsel bitiş]
    P --> D[Günlük 1 video, serileri sırayla döndür]
    D --> A[30 video sonra: ortalama izlenme süresi en iyi seriye ağırlık ver]
    A --> R[rea-video: o nişteki en iyi 3 videoyu analiz et → yeni şablon]
    R --> S1
```

## Kurallar

- **Kanca (0–1.5 sn):** soru veya sayı. "This war lasted 38 minutes."
- **Süre:** 30–45 sn. **Bitiş:** ilk kareye bağlanan döngü (tekrar izlenme).
- **Başlık:** merak + özel isim, emoji yok. Etiketler konuya özel; `#fyp #ai` gibi genel etiket yok.
- **Rotasyon:** Pzt S1 · Sal S2 · Çar S3 · Per S4 · Cum S1 · Cmt S2 · Paz S3.
- **İlk 30 videoluk test**, ardından kazanan seriye 2× ağırlık.

## Veri kaynakları (kontrol edilecek)

- Tarihî sınırlar: açık GeoJSON veri setleri (ör. historical-basemaps; lisansı kullanmadan önce kontrol).
- Arazi/harita: Natural Earth (kamu malı).
