// Usage: node render/render.cjs <script.json> <timeline.json> <out.mp4> [--preview t1,t2,... | --range f0,f1]
// script.format {w,h,fps} overrides config/channel.yaml (long-form 16:9).
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const yaml = (f) => Object.fromEntries(fs.readFileSync(f, 'utf8').split('\n').filter(l => /^\w+:/.test(l))
  .map(l => { const [k, ...v] = l.split(':'); let s = v.join(':').trim().replace(/^"|"$/g, ''); return [k, isNaN(s) ? s : +s]; }));
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

(async () => {
  const [scriptF, timelineF, outF, flag, previewArg] = process.argv.slice(2);
  const cfg = yaml(path.join(ROOT, 'config/channel.yaml'));
  const data = JSON.parse(fs.readFileSync(scriptF)), timeline = JSON.parse(fs.readFileSync(timelineF));
  if (data.format) Object.assign(cfg, { width: data.format.w, height: data.format.h, fps: data.format.fps });
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0);
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: cfg.width, height: cfg.height } });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('console:', m.text().slice(0, 400)); });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exit(1); });
  await page.goto(`http://localhost:${port}/render/index.html`);
  if (process.env.NOINK) await page.evaluate(() => { window.NOINK = true; });
  await page.waitForFunction(() => window.ready);
  await page.evaluate(([d, tl, w, h]) => window.init(d, tl, w, h), [data, timeline, cfg.width, cfg.height]);

  if (flag === '--preview') {  // still frames for quick checks
    for (const t of previewArg.split(',').map(Number)) {
      const b64 = await page.evaluate(t => window.grab(t), t);
      fs.writeFileSync(`${outF}_${t}.jpg`, Buffer.from(b64.split(',')[1], 'base64'));
    }
  } else {
    const fps = cfg.fps, total = Math.ceil(timeline.duration * fps);
    const [f0, f1] = flag === '--range' ? previewArg.split(',').map(Number) : [0, total], n = Math.min(f1, total);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', outF], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = f0; i < n; i++) {
      const b64 = await page.evaluate(t => window.grab(t), i / fps);
      if (!ff.stdin.write(Buffer.from(b64.split(',')[1], 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 240 === 0) console.log(`render: frame ${i}/${n} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
    ff.stdin.end();
    await new Promise((res, rej) => ff.on('close', c => c ? rej(new Error('ffmpeg ' + c)) : res()));
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
