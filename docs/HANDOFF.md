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
