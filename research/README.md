# Araştırma (rea-video)

Analiz edilecek videoyu `inbox/` klasörüne yükle (telefon: github.com → depo → inbox → Add file → Upload files).
`Analyze video` iş akışı otomatik çalışır, raporu `research/<video-adı>/` altına yazar ve videoyu inbox'tan siler.

Önemli dosyalar: `summary.txt` (özet), `report.md` (tam rapor), `video/remake.md` (yeniden yapım tarifi), `storyboard.jpg`.
`GEMINI_API_KEY` secret'ı eklenirse analiz görüntüyü de "görür" (--vlm), sınıflandırma güçlenir.
