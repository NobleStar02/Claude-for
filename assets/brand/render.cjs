// node assets/brand/render.cjs  -> out/channel_avatar.png (800x800 @2x) + out/channel_banner.png (2560x1440)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const url = 'file://' + path.resolve(__dirname, 'brand.html');
  for (const [m, w, h, dpr] of [['avatar', 800, 800, 2], ['banner', 2560, 1440, 1]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    await p.goto(url + '?m=' + m); await p.waitForFunction(() => document.title === 'ready'); await p.evaluate(() => document.fonts.ready);
    await p.locator('#art').screenshot({ path: `out/channel_${m}.png` }); await p.close();
  }
  await b.close();
})();
