# Devir notu (2026-12-07)

## Durum
- Hat çalışıyor: validate → tts (edge-tts) → subs → Three.js render (Playwright) → ffmpeg → QC → `videos` dalı.
- İki sürüm mevcut:
  - v3: kendi ASS altyazıları.
  - HyperFrames giydirme: `pipeline/hf_compose.py`, `experiments/hf-uhud/`.
  - Hangisi kullanılacak? Kullanıcı seçecek.
- GitHub Actions ödeme kilidi yüzünden kullanılamıyor. Zamanlama Claude oturumlarıyla yapılıyor:
  - haftalık yazar: `prompts/weekly.md`
  - günlük üretici: `prompts/daily.md`
- Yöntem v2: `docs/METHOD_V2.md`. Kılavuz incelendi; outlier araştırması, yorum istekleri, hook kuralları ve telefondan manuel yükleme eklendi.

## Ortam (Claude-for)
- Ortam değişkeni: `YT_API_KEY`. Değeri hiçbir yere yazma.
- `www.googleapis.com` izinli.
- `gh` için `env -u GH_TOKEN gh ...` kullan.

## Skill'ler
Repoda `.claude/skills` altında 9 skill var: caveman, caveman-commit, caveman-review, rea-video, lean-build, investigate-first, verify-and-stop, surgical-patch, systematic-debugging. Diğerleri bağlamı şişirdiği için silindi; gerekirse git geçmişinden geri alınabilir.

## Uzun video: Siyer (16:9, 1080p)
- Üretim: `python3 long/build_seerah.py` → `long/seerah.json`; `LONG_JOBS=4 python3 pipeline/long_run.py long/seerah.json all`.
- Adımlar tek tek çalışır: tts, subs, preview (`SCENES=9,12` ile alt küme), render, mix, compose, qc.
- Çıktılar: `out/seerah-01.mp4`, `.meta.json` (başlık, açıklama, bölümler), `.en.srt`.
- Görsel motor `render/templates/seerah_3d.js`, setler `render/sets/seerah.json`.
- Kural: Peygamber ﷺ, ailesi ve sahabe asla çizilmez; yalnızca yüzsüz, isimsiz figürler var; kadın figürü yok.
- Ses: en-GB-RyanNeural -12%. Telaffuz düzeltmeleri `say` eşlemesinde (yalnızca TTS'e gider).
- Müzik: enstrümansız sentetik mırıltı, konuşmanın ~15 dB altında, çıkış -14 LUFS.

## Açık işler (sırayla)
1. ✅ (2026-12-07) `research_outliers.py` çalıştı: 302 Short tarandı, 25 tanesi ≥5x. `research/outliers.json` commit'lendi.
   - Öne çıkanlar: savaş anekdotları ("They Shot the USS Wisconsin", "He Put Snow in His Mouth…" 8.1M), "Why X failed/feared" kalıbı, İslam tarihi (Halid bin Velid, Fedek, Tüster) ve harita animasyonu.
   - Yorumlardan izleyici isteği neredeyse yok (1 adet); `REQUEST_RE` dar olabilir.
   - Kendi kanal: 4 abone, 2 video (516 ve 340 izlenme).
2. Çalıştı → `docs/method-v2` dalını kullanıcının onayıyla main'e birleştir.
3. Kuyruk boş (`queue/` altında yalnızca `done/0001-uhud.json` var). `prompts/weekly.md` adımlarıyla 7 senaryo yaz, validate et, main'e push et.
4. Kullanıcı video sürümünü seçince günlük üretime bağla. HyperFrames seçilirse `run.py` içinden `hf_compose` çağrılacak.
5. Daha sonra yapılacaklar:
   - Yeni şablonlar: harita zaman atlaması, efsane, tuhaf olaylar.
   - Shorts XKYMGepj7Y8 analizi için kullanıcının dosyayı yüklemesi bekleniyor.
