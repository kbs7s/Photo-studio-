const { chromium, devices } = require('playwright');
const fs = require('fs'); const { execSync } = require('child_process');
const URL = (process.env.PS_URL || 'file://' + require('path').resolve(__dirname, '../index.html'));
const IMG = (process.env.PS_IMG || __dirname + '/img/'); const OUT = (process.env.PS_OUT || __dirname + '/out/'); const PROF = (process.env.PS_PROFILE || require('os').tmpdir() + '/ps-profile');
const log = (...a) => console.log(...a);
async function boot(page, errs) { page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); page.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + e.stack)); await page.goto(URL); await page.waitForFunction(() => window.__appReady, null, { timeout: 20000 }); }
(async () => {
  fs.rmSync(PROF, { recursive: true, force: true });
  let ctx = await chromium.launchPersistentContext(PROF, { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  let page = ctx.pages()[0] || await ctx.newPage(); const errs = [];
  await boot(page, errs);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#importTop')]);
  await fc.setFiles(['landscape1.jpg', 'portrait1.jpg', 'land2.png', 'face.jpg', 'scan_lzw.tiff', 'small.webp'].map(f => IMG + f));
  await page.waitForFunction(() => Photos.active().length >= 6, null, { timeout: 60000 });
  const ids = await page.evaluate(() => Object.fromEntries(Photos.active().map(p => [p.name, p.id])));
  // ---- A4 layout: 4 per page
  await page.evaluate(ids => App.go('studio', { newWith: Object.values(ids) }), ids);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '10-studio-a4-grid.png' });
  // fixed 10x15 on A4
  const r1 = await page.evaluate(() => { Designer.applyLayout({ ...Designer.layoutOpts(), mode: 'fixed', cw: 100, ch: 150, rotate: true, source: 'tray' }); const d = Designer.doc; return { pages: d.pages.length, perPage: d.pages[0].elements.length, els: d.pages[0].elements.map(e => [e.x, e.y, e.w, e.h, e.imgRot]) }; });
  log('A4 10x15 fixed:', JSON.stringify(r1));
  await page.waitForTimeout(800); await page.screenshot({ path: OUT + '11-studio-a4-10x15.png' });
  // max fit 9x13 on A4 with rotation
  const r2 = await page.evaluate(() => LayoutEngine.maxFit(DocModel.printable({ ...Designer.doc.paper }), 89, 127, 3, true).length);
  log('9x13 on A4 maxFit count:', r2);
  // print prepare -> pdf (actual size)
  await page.evaluate(() => PrintEngine.prepare(Designer.doc, { which: 'current', current: 0, out: 'same', scaling: 'actual', dpi: 150, copies: 1 }));
  await page.pdf({ path: OUT + 'print-a4.pdf', preferCSSPageSize: true, printBackground: true });
  log('print-a4.pdf:', execSync(`pdfinfo ${OUT}print-a4.pdf | grep -E "Pages|Page size"`).toString().trim());
  await page.evaluate(() => { $('#printRoot').innerHTML = ''; });
  // calibration: 100mm square measured
  await page.evaluate(() => PrintEngine.prepare(PrintEngine.calibrationDoc(), { which: 'all', out: 'same', scaling: 'actual', dpi: 300 }));
  await page.pdf({ path: OUT + 'calib.pdf', preferCSSPageSize: true, printBackground: true });
  execSync(`pdftoppm -r 254 -gray -png ${OUT}calib.pdf ${OUT}calib`);
  log('calib.pdf:', execSync(`pdfinfo ${OUT}calib.pdf | grep -E "Page size"`).toString().trim());
  await page.evaluate(() => { $('#printRoot').innerHTML = ''; });
  // 10x15 paper doc, 2 photos, PDF via built-in writer
  const dl = page.waitForEvent('download');
  await page.evaluate(async ids => { const d = DocModel.newDoc('print', '10x15'); d.name = 'test10x15'; d.meta.tray = [ids['landscape1.jpg'], ids['portrait1.jpg']]; await App.go('studio', { doc: d, fresh: true }); Designer.applyLayout({ ...Designer.layoutOpts(), mode: 'grid', n: 2, source: 'tray' }); await PrintEngine.pdf(Designer.doc, { which: 'all', out: 'same', scaling: 'actual', dpi: 300 }); }, ids);
  const d1 = await dl; await d1.saveAs(OUT + 'test10x15.pdf');
  log('10x15 builtin pdf:', execSync(`pdfinfo ${OUT}test10x15.pdf | grep -E "Pages|Page size"`).toString().trim());
  await page.screenshot({ path: OUT + '12-studio-10x15.png' });
  // 10x15 design printed on A4 at actual size -> placement
  const pl = await page.evaluate(() => PrintEngine.placement(Designer.doc, { out: 'A4', scaling: 'actual', align: 'center', outOrient: 'auto' }));
  log('10x15 on A4 placement:', JSON.stringify(pl));
  // ---- passport
  await page.evaluate(id => App.go('passport', { id }), ids['face.jpg']); await page.waitForTimeout(800);
  await page.selectOption('[data-k="preset"]', '35x45'); await page.waitForTimeout(300);
  await page.click('input[name="bgm"][value="replace"]'); await page.waitForTimeout(500);
  await page.click('[data-bg="#ffffff"]'); await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + '20-passport.png' });
  const pp = await page.evaluate(async () => { const d = await PassportStudio.sheetDoc(); return { paper: [d.paper.w, d.paper.h], n: d.pages[0].elements.length, sizes: [...new Set(d.pages[0].elements.map(e => e.w + 'x' + e.h))], id: d.id, photo: d.pages[0].elements[0].photo, idrec: (({ width, height }) => [width, height])(Photos.get(d.pages[0].elements[0].photo)) }; });
  log('passport sheet 10x15:', JSON.stringify(pp));
  const ppA4 = await page.evaluate(async () => { PassportStudio.s.paper = 'A4'; const d = await PassportStudio.sheetDoc(); return d.pages[0].elements.length; });
  log('passport 35x45 on A4 count:', ppA4);
  await page.evaluate(async () => { PassportStudio.s.paper = '10x15'; PassportStudio.s.cutGuides = false; const d = await PassportStudio.sheetDoc(); await PrintEngine.prepare(d, { which: 'all', out: 'same', scaling: 'actual', dpi: 300 }); });
  await page.pdf({ path: OUT + 'passport.pdf', preferCSSPageSize: true, printBackground: true });
  execSync(`pdftoppm -r 254 -png ${OUT}passport.pdf ${OUT}passport`);
  log('passport.pdf:', execSync(`pdfinfo ${OUT}passport.pdf | grep -E "Page size"`).toString().trim());
  await page.evaluate(() => { $('#printRoot').innerHTML = ''; });
  // ---- editor
  await page.evaluate(id => App.go('editor', { id }), ids['landscape1.jpg']); await page.waitForTimeout(1200);
  await page.evaluate(() => { const r = ImageEditor.recipe; r.adj.brightness = 20; r.adj.contrast = 15; r.adj.saturation = 30; r.adj.sharpness = 30; r.filter = 'none'; r.crop = { x: 0.1, y: 0.1, w: 0.5, h: 0.6 }; r.rot = 90; ImageEditor.render(); });
  await page.waitForTimeout(800); await page.screenshot({ path: OUT + '30-editor.png' });
  await page.evaluate(() => ImageEditor.saveCopy()); await page.waitForFunction(() => Photos.active().some(p => p.source === 'edited'), null, { timeout: 30000 });
  const ed = await page.evaluate(() => { const p = Photos.active().find(p => p.source === 'edited'); const o = Photos.get(p.parentId); return { name: p.name, w: p.width, h: p.height, parent: o.name, parentDims: [o.width, o.height] }; });
  log('edited copy:', JSON.stringify(ed));
  // project save
  const projCount = await page.evaluate(async () => (await ProjectManager.list()).length);
  log('projects saved:', projCount);
  log('ERRORS1:', errs.join('\n') || 'none');
  await ctx.close();
  // ---- restart: persistence
  ctx = await chromium.launchPersistentContext(PROF, { viewport: { width: 1440, height: 900 } }); page = ctx.pages()[0] || await ctx.newPage(); const errs2 = [];
  await boot(page, errs2); await page.waitForTimeout(800);
  const after = await page.evaluate(async () => ({ photos: Photos.active().length, projects: (await ProjectManager.list()).map(p => p.name + ':' + p.pages.length), cur: App.cur, history: (await History.list()).length }));
  log('after restart:', JSON.stringify(after));
  await page.evaluate(() => App.go('studio')); await page.waitForTimeout(1200);
  log('studio reopened doc:', await page.evaluate(() => Designer.doc?.name + ' pages=' + Designer.doc?.pages.length));
  // Arabic
  await page.evaluate(() => L.set('ar')); await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '40-studio-ar.png' });
  await page.evaluate(() => App.go('dashboard')); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '41-dash-ar.png' });
  await page.evaluate(() => L.set('en'));
  log('ERRORS2:', errs2.join('\n') || 'none');
  await ctx.close();
  // ---- mobile
  const b = await chromium.launch(); const mctx = await b.newContext({ ...devices['iPhone 13'] }); const mp = await mctx.newPage(); const errs3 = [];
  await boot(mp, errs3);
  const [fc2] = await Promise.all([mp.waitForEvent('filechooser'), mp.click('#importTop')]); await fc2.setFiles([IMG + 'landscape1.jpg', IMG + 'portrait1.jpg']);
  await mp.waitForFunction(() => Photos.active().length >= 2, null, { timeout: 30000 });
  await mp.evaluate(() => App.go('studio', { newWith: Photos.active().map(p => p.id) })); await mp.waitForTimeout(1200);
  await mp.screenshot({ path: OUT + '50-mobile-studio.png' });
  // touch drag an element
  const box = await mp.locator('.el').first().boundingBox(); const before = await mp.evaluate(() => [Designer.els()[0].x, Designer.els()[0].y]);
  await mp.locator('.el').first().dispatchEvent('pointerdown', { pointerId: 1, clientX: box.x + 20, clientY: box.y + 20, isPrimary: true, pointerType: 'touch', button: 0 });
  await mp.locator('.el').first().dispatchEvent('pointermove', { pointerId: 1, clientX: box.x + 60, clientY: box.y + 50, isPrimary: true, pointerType: 'touch' });
  await mp.locator('.el').first().dispatchEvent('pointerup', { pointerId: 1, clientX: box.x + 60, clientY: box.y + 50, isPrimary: true, pointerType: 'touch' });
  const aft = await mp.evaluate(() => [Designer.els()[0].x, Designer.els()[0].y]);
  log('mobile drag moved element:', JSON.stringify(before), '->', JSON.stringify(aft));
  await mp.click('[data-t-a="props"]'); await mp.waitForTimeout(400); await mp.screenshot({ path: OUT + '51-mobile-props.png' });
  await mp.evaluate(() => App.go('library')); await mp.waitForTimeout(500); await mp.screenshot({ path: OUT + '52-mobile-library.png' });
  await mp.evaluate(() => App.go('passport', { id: Photos.active()[0].id })); await mp.waitForTimeout(800); await mp.screenshot({ path: OUT + '53-mobile-passport.png' });
  log('ERRORS3:', errs3.join('\n') || 'none');
  await b.close();
})().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
