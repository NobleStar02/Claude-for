# Claude-for

YouTube Shorts tam otomasyon hattı (Three.js render + edge-tts + ffmpeg + YouTube API,
GitHub Actions ile). Tasarım: `docs/PIPELINE.md`.

## Kurallar
- Kullanıcıyla Türkçe konuş. Kısa yaz; uzun özet yok.
- Günlük hatta Claude Code/LLM çağrısı ekleme. LLM yalnızca `generate_scripts.py` içinde, Haiku + Batch.
- LLM çıktısı her zaman şemaya uyan JSON; sahne kodu üretmez.
- Yeni modül: `lean-build` + test. Hata: önce `investigate-first`. Bitiş: `verify-and-stop`.
- Alt ajan / paralel ajan yalnızca gerçekten gerekliyse.
- İşler `main`'e değil özellik dalına; kullanıcı isterse PR.
- Yükleme testleri `privacyStatus: private` ile.
