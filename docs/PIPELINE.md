# YouTube Shorts tam otomasyon hattı

Hedef: her gün otomatik üretilen ve yüklenen dikey Shorts (<60 sn). Görseller Three.js ile
kodla üretilir, ses ücretsiz TTS ile. Claude Code yalnızca hattı **kurmak ve bakımını yapmak**
için kullanılır; günlük üretimde hiç çalışmaz.

## Akış

```
[Haftalık, Pazar]                         [Günlük, cron]
analytics.py  ──► topics.json             pick_next.py ──► scripts/2026-12-07.json
     │                                          │
     ▼                                          ▼
generate_scripts.py (Claude API,         tts.py (edge-tts) ──► voice.mp3 + kelime zamanları
 Haiku, Batch, 7 senaryo/tek çağrı)             │
     │                                          ▼
     ▼                                    render.mjs (Three.js + headless Chromium,
queue/*.json (onay gerekmez,               kare kare deterministik) ──► frames/
 şema doğrulaması var)                          │
                                                ▼
                                          compose.sh (ffmpeg: video+ses+altyazı+müzik)
                                                │
                                                ▼
                                          qc.py (süre, ses, siyah kare, çözünürlük)
                                                │  hata → yükleme yok, issue açılır
                                                ▼
                                          upload.py (YouTube Data API, publishAt)
```

## Modüller

| Dosya | Görev | Yapay zekâ? |
|---|---|---|
| `config/channel.yaml` | Niş, dil, ses, renk paleti, yayın saatleri | – |
| `pipeline/generate_scripts.py` | Haftalık 7 senaryo, JSON şemasına uygun | Claude API (Haiku, Batch, prompt cache) |
| `pipeline/tts.py` | edge-tts ile seslendirme + kelime zamanları | – |
| `render/templates/*.js` | Three.js sahne şablonları (parametreli) | – |
| `render/render.mjs` | `renderFrame(t)` ile kare kare yakalama | – |
| `pipeline/compose.sh` | ffmpeg birleştirme, ASS altyazı | – |
| `pipeline/qc.py` | Otomatik kalite kontrol | – |
| `pipeline/upload.py` | YouTube'a yükleme, #Shorts, zamanlama | – |
| `pipeline/analytics.py` | İzlenme/tutma oranı → konu puanları | – |
| `.github/workflows/daily.yml` | Günlük cron | – |
| `.github/workflows/weekly.yml` | Haftalık senaryo + analiz | – |

### Senaryo şeması (LLM'in tek çıktısı)

```json
{
  "title": "…", "description": "…", "tags": ["…"],
  "scenes": [
    {"text": "seslendirilecek cümle", "template": "orbit_text", "params": {"color": "#ff5500"}}
  ]
}
```

LLM yalnızca metin ve şablon adı seçer; sahne kodunu asla yazmaz. Bu sayede çıktı küçük kalır
ve render her zaman deterministiktir.

## Token tasarrufu kuralları

1. **Çalışma zamanında Claude Code yok.** Günlük hat saf Python/Node/ffmpeg.
2. **Senaryolar haftada bir, toplu üretilir.** Message Batches API (%50 ucuz) + sistem promptu
   önbellekli; video başına ~1–2 bin token.
3. **LLM kod üretmez,** yalnızca JSON doldurur. Yeni görsel tarz = elle eklenen yeni şablon.
4. **Geri bildirim sayısal.** Analitik, LLM'e ham veri değil, ilk 10 konunun puan listesi olarak gider.
5. **Geliştirme oturumlarında:** `caveman` modu açık, büyük işler için plan → küçük adımlar,
   alt ajanlar yalnızca gerçekten paralel iş varsa.

## Skill haritası (geliştirme zamanı)

| Aşama | Skill |
|---|---|
| Yeni özellik fikri | `brainstorming` → `writing-plans` |
| Modül yazımı | `lean-build` + `test-driven-development` |
| Küçük düzeltme | `surgical-patch` |
| Render/yükleme hatası | `investigate-first` → `systematic-debugging` |
| Bitti demeden önce | `verify-and-stop` |
| İnceleme / commit | `caveman-review`, `caveman-commit` |
| Rakip/başarılı Shorts analizi → yeni şablon fikri | `rea-video` (gerektiğinde) |
| CLAUDE.md'yi küçültme | `caveman-compress` |

Kaçınılacaklar (token ağır): `subagent-driven-development`, `dispatching-parallel-agents`,
her turda `using-superpowers`.

## Gizli anahtarlar (GitHub Secrets)

- `ANTHROPIC_API_KEY` – haftalık senaryo üretimi
- `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` – YouTube yükleme (OAuth, bir kez alınır)

## Riskler

- **YouTube politikası:** Tekrarlayan, toplu üretilmiş içerik para kazanmadan çıkarılabilir.
  Şablon çeşitliliği, özgün bilgi ve değişen anlatım şart.
- **Actions süresi:** Gizli depoda ayda 2000 dk ücretsiz; 1 Shorts render ≈ 3–5 dk → günde 1–3 video rahat.
- **edge-tts** resmi olmayan bir uç nokta kullanır; kesilirse yedek: Piper (yerel, açık kaynak).

## Yapım sırası

Durum: 1–2 tamam (`pipeline/`, `render/`, `.github/workflows/daily.yml`). Elle çalıştırma: `python3 pipeline/run.py`.


1. `channel.yaml` + senaryo şeması + 1 örnek senaryo (elle)
2. TTS → 1 Three.js şablonu → render → compose ⇒ **ilk video yerelde**
3. QC + upload (önce `private` olarak)
4. GitHub Actions günlük cron
5. Claude API ile haftalık senaryo üretimi
6. Analitik geri bildirim döngüsü, yeni şablonlar
