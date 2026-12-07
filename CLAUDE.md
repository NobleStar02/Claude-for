# Claude-for

YouTube Shorts tam otomasyon hattı (Three.js render + edge-tts + ffmpeg + YouTube API,
GitHub Actions ile). Tasarım: `docs/PIPELINE.md`.

Oturum başında `docs/HANDOFF.md` oku (son durum + açık işler).

## Kurallar
- Kullanıcıyla Türkçe konuş. Kısa yaz; uzun özet yok.
- Günlük hatta Claude Code/LLM çağrısı ekleme. LLM yalnızca `generate_scripts.py` içinde, Haiku + Batch.
- LLM çıktısı her zaman şemaya uyan JSON; sahne kodu üretmez.
- Yeni modül: `lean-build` + test. Hata: önce `investigate-first`. Bitiş: `verify-and-stop`.
- Alt ajan / paralel ajan yalnızca gerçekten gerekliyse.
- Kod değişiklikleri özellik dalına. İstisna: zamanlanmış oturumlar (prompts/weekly.md, prompts/daily.md) queue/, research/ ve videos dalına doğrudan push eder, sormaz.
- Yükleme testleri `privacyStatus: private` ile.
