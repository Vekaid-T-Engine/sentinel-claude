// Renders PNG icons from icons/icon.svg with the pre-installed Chromium (no extra dependency).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jobs = [
    ['icon-192.png', 192, false], ['icon-512.png', 512, false], ['apple-touch-icon.png', 180, true], ['icon-maskable-512.png', 512, true],
  ];
  for (const [name, size, full] of jobs) {
    await page.setViewportSize({ width: size, height: size });
    // "full": square full-bleed background (maskable / iOS adds its own mask); safe zone = inner 80 %.
    const inner = full ? svg.replace('rx="112"', 'rx="0"').replace('<g ', '<g transform="translate(51.2 51.2) scale(.8)" ').replace('<circle cx="256" cy="256" r="28"', '<circle transform="translate(51.2 51.2) scale(.8)" cx="256" cy="256" r="28"') : svg;
    await page.setContent(`<html><body style="margin:0;background:transparent">${inner.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(dir, name), omitBackground: !full, clip: { x: 0, y: 0, width: size, height: size } });
    console.log('wrote', name);
  }
  await browser.close();
})();
