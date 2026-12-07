# Yöntem v2: kılavuz (33 skill) × elimizdeki imkânlar

## Kısıtlar
- PC yok: kılavuz Windows + Claude masaüstü + Node/Python kurulumu varsayıyor. Biz bulut oturumundayız.
- Buluttan YouTube video/altyazı indirme bot kontrolüne takılıyor. Arama metaverisi (yt-dlp flat) çalışıyor.
- GitHub Actions ödeme kilidinde, zamanlama Claude oturumlarıyla yapılıyor.
- Bütçe: ücretsiz araçlar, az token.

## Kılavuz maddeleri: karar
| # | Araç | Karar | Neden |
|---|------|-------|-------|
| 8, 10 | yt-mcp / mcp-youtube (outlier) | **AL**, kendi betiğimiz olarak | YouTube Data API anahtarı ücretsiz (10k birim/gün). Kanal ortalamasının 5 katını geçen videolar en güçlü konu sinyali. MCP yerine script, böylece token harcamıyor. |
| 4 | ytcomment (yorum → fikir) | **AL**, Data API ile | `commentThreads` aynı anahtarla çalışıyor. |
| 11, 13 | analytics / retention | **SONRA** | OAuth gerekiyor. Şimdilik kendi videolarımızın herkese açık izlenme ve beğeni sayılarını anahtarla çekiyoruz. |
| 14, 15, 31 | hook / brand-voice / strategy | **KURAL OLARAK** | Kurmuyoruz, ilkeleri STORY_RULES içine yazıyoruz (0 token). |
| 24 | skill-creator | **AL** | Hattı tek bir `make-short` proje skill'ine çeviriyoruz, oturumlar daha az okuyor. |
| 1, 2, 25 | Remotion | **GEREK YOK** | HyperFrames aynı işi yapıyor ve zaten çalışıyor. |
| 16, 21, 22, 5, 17 | whisper, auto-editor, clipify, editör | **GEREK YOK** | Çekim yok; kelime zamanları edge-tts'ten geliyor. |
| 3, 23, 20, 29 | CapCut, MoneyPrinter, HeyGen, ElevenLabs | **HAYIR** | Masaüstü uygulaması, stok görüntü tarzı ya da ücretli. |
| 18, 19 | thumbnail | **HAYIR** | Shorts'ta küçük resmin etkisi düşük. |
| 26–28 | upload / metadata MCP | **ŞİMDİLİK HAYIR** | OAuth'u telefondan kurmak zor; doğrulanmamış projeler videoyu "private" olarak kilitliyor. Yerine telefondan 1 dakikalık manuel yükleme. |
| 6, 7 | transcript / yt-dlp | yt-dlp zaten var; transcript buluttan engelli | |
| 9, 12, 30, 32, 33 | diğerleri | **HAYIR** | Bu kanala katkısı yok. |

## Yeni akış
1. **Haftalık araştırma (betik, 0 token):** `research_outliers.py`
   - Data API ile son 30 günün tarih Shorts'larını tarıyor.
   - Her video için izlenme / kanal medyanı oranını hesaplıyor; 5 kat ve üstü, aboneliği 50K altındaki kanallar öncelikli.
   - Üst videoların ilk 50 yorumundan "part 2 / do X next" isteklerini topluyor.
   - Kendi videolarımızın sayılarını da çekiyor.
   - Çıktı: `research/outliers.json`.
2. **Haftalık yazar (Claude oturumu):** Outlier listesi + yorum istekleri + kendi en iyi videomuzun konusundan 7 senaryo yazıyor. Hook kuralları uygulanıyor, validate geçmeli.
3. **Günlük üretim (oturum):** Three.js → HyperFrames giydirme → QC → `videos` dalına push → bildirim issue'su.
   - Videonun `meta.json` dosyasındaki başlık, açıklama ve etiketler README'ye kopyala-yapıştır olarak yazılıyor.
4. **Yayın (sen, telefondan, 1 dk):** GitHub `videos` dalından mp4'ü indir, YouTube uygulamasından yükle, metni yapıştır.
5. **Geri besleme:** Ertesi haftanın araştırması kendi videolarımızın 7 günlük izlenme/beğeni oranını okuyor. Tutan seri ve konu tipi ağırlık kazanıyor.

## Hook kuralları (14/15/31'den)
- İlk 1,5 saniyede somut bir görüntü ve bir sayı veya çatışma olmalı ("50 archers. One hill.").
- Sorunun cevabı ancak sonda gelmeli; döngü cümlesi ilk cümleye bağlanmalı.
- Ses tonu sabit: kısa cümleler, şimdiki zaman, sıfat az.

## Gerekenler
- YouTube Data API anahtarı: Google Cloud Console → yeni proje → "YouTube Data API v3" etkinleştir → Credentials → API key. Telefondan yapılabiliyor.
- Ortam izni: `www.googleapis.com`. Anahtar ortamın güvenli secret'ına giriyor, sohbete yazılmıyor.
