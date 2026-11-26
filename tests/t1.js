const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const URL = (process.env.PS_URL || 'file://' + require('path').resolve(__dirname, '../index.html'));
const IMG = (process.env.PS_IMG || __dirname + '/img/'); const OUT = (process.env.PS_OUT || __dirname + '/out/');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(URL); await page.waitForFunction(() => window.__appReady, null, { timeout: 15000 });
  await page.screenshot({ path: OUT + '01-dashboard.png' });
  // import via file chooser
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#importTop')]);
  await fc.setFiles(fs.readdirSync(IMG).map(f => IMG + f));
  await page.waitForFunction(() => Photos.active().length >= 9, null, { timeout: 60000 }).catch(() => {});
  const info = await page.evaluate(() => Photos.active().map(p => [p.name, p.ext, p.width, p.height, !!p.dupOf, p.exif ? Object.keys(p.exif).length : 0]));
  console.log('imported', JSON.stringify(info));
  await page.waitForTimeout(800);
  await page.click('[data-nav="library"]'); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '02-library.png' });
  console.log('ERRORS:', errs.join('\n'));
  await browser.close();
})();
