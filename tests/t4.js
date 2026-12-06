// Posts & posters, tiled poster on A4 sheets, Instagram splitter, gradient shapes, resize design.
const { chromium } = require('playwright');
const URL = (process.env.PS_URL || 'file://' + require('path').resolve(__dirname, '../index.html')); const IMG = (process.env.PS_IMG || __dirname + '/img/'); const OUT = (process.env.PS_OUT || __dirname + '/out/');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const page = await ctx.newPage(); const errs = []; let fails = 0;
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); page.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
  await page.goto(URL); await page.waitForFunction(() => window.__appReady);
  await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#importTop')]);
  await fc.setFiles(['landscape1.jpg', 'portrait1.jpg', 'land2.png', 'face.jpg'].map(f => IMG + f));
  await page.waitForFunction(() => Photos.active().length >= 4, null, { timeout: 60000 });
  const step = async (name, fn, arg) => { try { const r = await page.evaluate(fn, arg); console.log('OK', name, r ?? ''); return r; } catch (e) { fails++; console.log('FAIL', name, e.message.split('\n')[0]); } };
  const expect = (name, cond) => { if (!cond) { fails++; console.log('FAIL', name); } };

  // ---- Posts & posters
  await page.evaluate(() => App.go('posts', { ids: Photos.active().map(p => p.id) })); await page.waitForTimeout(3000);
  await page.screenshot({ path: OUT + '80-posts.png' });
  const pv = await step('post style previews', () => document.querySelectorAll('[data-st] .pv canvas').length + '/' + document.querySelectorAll('[data-st]').length);
  expect('all style previews rendered', pv === '10/10');
  const sizes = await step('every style × every size builds and renders', async () => { let n = 0; for (const z of PostMaker.SIZES) for (const [st] of PostMaker.STYLES) { const d = PostMaker.build(st, { ...PostsView.s, size: z[0] }); await CanvasEngine.renderPage(d, 0, 20, { preview: true }); const bad = d.pages[0].elements.find(e => [e.x, e.y, e.w, e.h].some(v => !isFinite(v))); if (bad) throw new Error(st + '/' + z[0] + ' NaN'); n++; } return n; });
  expect('100 combinations', sizes === 100);
  const px = await step('instagram post exports at exactly 1080×1350 px', async () => { const d = PostMaker.build('overlay', { ...PostsView.s, size: 'ig-45' }); const c = await CanvasEngine.renderPage(d, 0, 150); return c.width + 'x' + c.height; });
  expect('exact px size', px === '1080x1350');
  await page.evaluate(() => { PostsView.s.title = 'عرض خاص\nلفترة محدودة'; PostsView.s.size = 'story'; PostsView.create('offer'); }); await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '81-post-in-studio.png' });
  await step('post opened in studio', () => Designer.doc.kind + ' ' + Designer.doc.meta.px.join('x') + ' ' + Designer.doc.pages[0].elements.length + 'el');
  // gradient shape renders differently from flat fill
  await step('gradient fill', async () => { const d = DocModel.newDoc('print', 'A6'); d.pages[0].elements.push(DocModel.shape('rect', 0, 0, d.paper.w, d.paper.h, { fill: '#000000', grad: 'to-bottom' })); const c = await CanvasEngine.renderPage(d, 0, 20); const x = c.getContext('2d'); const top = x.getImageData(5, 1, 1, 1).data[0], bot = x.getImageData(5, c.height - 2, 1, 1).data[0]; if (!(top < 40 && bot > 200)) throw new Error(top + ' ' + bot); return top + '→' + bot; });
  // resize design to A4 copy
  await step('resize design to A4', async () => { const before = Designer.doc.id; await Designer.save(true); const p = Designer.resizeDialog(); await new Promise(r => setTimeout(r, 300)); document.querySelector('.modal [data-k="size"]').value = 'p:A4'; [...document.querySelectorAll('.modal button')].find(b => /Resize|تغيير/.test(b.textContent) && b.classList.contains('primary')).click(); await p; await new Promise(r => setTimeout(r, 300)); const d = Designer.doc; if (d.id === before) throw new Error('no copy'); const out = d.pages[0].elements.filter(e => e.x < -0.5 || e.y < -0.5 || e.x + e.w > d.paper.w + 0.5 || e.y + e.h > d.paper.h + 0.5).length; return d.paper.w + '×' + d.paper.h + ' outside:' + out; });
  await page.screenshot({ path: OUT + '82-resized-a4.png' });

  // ---- Poster on A4 sheets
  await page.evaluate(() => App.go('tiles', { id: Photos.active().find(p => p.name === 'landscape1.jpg').id })); await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '83-tiles.png' });
  const g1 = await step('2×2 sheets fill', () => { Object.assign(PosterTiler.s, { mode: 'sheets', cols: 2, rows: 2, fill: true, paper: 'A4', orient: 'auto', margin: 6, overlap: 10 }); const g = PosterTiler.calc(); return [g.orient, g.C, g.R, g.W, g.H].join(' '); });
  expect('2x2 landscape A4 → 560×386mm', g1 === 'landscape 2 2 560 386');
  const tilesOk = await step('tiles cover the poster exactly once (plus overlap)', () => { const out = []; for (const mode of ['sheets', 'width', 'size']) { Object.assign(PosterTiler.s, { mode, widthCm: 100, poster: 'A1', posterLand: true }); const g = PosterTiler.calc(); const ts = PosterTiler.tiles(g); const maxX = Math.max(...ts.map(t => t.tx + t.tw)), maxY = Math.max(...ts.map(t => t.ty + t.th)); if (Math.abs(maxX - g.W) > 0.01 || Math.abs(maxY - g.H) > 0.01) throw new Error(mode + ' coverage ' + maxX + ' ' + maxY); ts.forEach(t => { if (t.tw > g.tw0 + 1e-6 || t.th > g.th0 + 1e-6) throw new Error('tile too big'); }); out.push(mode + ':' + ts.length + '(' + g.C + '×' + g.R + ' ' + g.orient + ')'); } return out.join(' '); });
  // pixel check: content at a poster point is identical on the tile page and the full poster render
  await step('tile pixels match the poster', async () => {
    Object.assign(PosterTiler.s, { mode: 'size', poster: 'A2', posterLand: true, px: 0.3, py: -0.2, guide: true });
    const g = PosterTiler.calc(); const d = PosterTiler.buildDoc(); const ts = PosterTiler.tiles(g); const rec = Photos.get(PosterTiler.s.photo);
    const full = DocModel.newDoc('print', 'custom'); full.paper.w = g.W; full.paper.h = g.H; full.paper.margins = { t: 0, r: 0, b: 0, l: 0 }; full.pages[0].elements = [DocModel.image(rec.id, 0, 0, g.W, g.H, { px: 0.3, py: -0.2 })];
    const dpi = 25; const F = await CanvasEngine.renderPage(full, 0, dpi); const fx = F.getContext('2d'); let maxd = 0, n = 0;
    for (const [i, tl] of ts.entries()) { const c = await CanvasEngine.renderPage(d, i + 1, dpi); const x = c.getContext('2d'); for (const [ax, ay] of [[0.3, 0.3], [0.7, 0.6], [0.5, 0.9]]) { const mx = tl.tx + tl.tw * ax, my = tl.ty + tl.th * ay; const k = dpi / 25.4; const a = x.getImageData(Math.round((g.m + mx - tl.tx) * k), Math.round((g.m + my - tl.ty) * k), 1, 1).data; const bb = fx.getImageData(Math.round(mx * k), Math.round(my * k), 1, 1).data; maxd = Math.max(maxd, Math.abs(a[0] - bb[0]) + Math.abs(a[1] - bb[1]) + Math.abs(a[2] - bb[2])); n++; } }
    if (maxd > 60) throw new Error('pixel diff ' + maxd); return d.pages.length + ' pages, ' + n + ' samples, max diff ' + maxd;
  });
  await page.evaluate(() => PosterTiler.render()); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '84-tiles-a2.png' });
  await page.evaluate(() => App.go('studio', { doc: PosterTiler.buildDoc(), fresh: true })); await page.waitForTimeout(1500); await page.screenshot({ path: OUT + '85-tiles-guide-in-studio.png' });
  await page.evaluate(() => Designer.goPage(2)); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '86-tile-sheet-in-studio.png' });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { App.go('tiles'); PrintEngine.pdf(PosterTiler.buildDoc(), { which: 'all', out: 'same', scaling: 'actual', dpi: 100 }); })]);
  const pdfPath = OUT + 'poster-tiles.pdf'; await dl.saveAs(pdfPath); const pdf = require('fs').readFileSync(pdfPath, 'latin1');
  const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map(m => [+m[1], +m[2]]);
  console.log('OK pdf pages', boxes.length, boxes[0]); expect('pdf pages are A4', boxes.every(([w, h]) => Math.abs(Math.min(w, h) - 595.28) < 0.5 && Math.abs(Math.max(w, h) - 841.89) < 0.5));
  // design → tiled poster at real size
  await step('studio design → poster keeps physical size', async () => { const d = TemplateManager.byCat('product').find(x => x.id === 'prod-poster-a3').make(); TemplateManager.fill(d, Photos.active().map(p => p.id)); await PosterTiler.fromDesign(d, 0); await new Promise(r => setTimeout(r, 1500)); const g = PosterTiler.calc(); return App.cur + ' ' + g.W + '×' + g.H + ' ' + PosterTiler.tiles(g).length + ' sheets'; });

  // ---- Instagram splitter
  const [dz] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), (async () => { await page.evaluate(() => { PhotoSplitter.open(Photos.active().find(p => p.name === 'landscape1.jpg').id); }); await page.waitForSelector('.modal [data-s="mode"]'); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '87-splitter.png' }); await page.click('.modal button.primary'); })()]);
  const zipPath = OUT + 'split.zip'; await dz.saveAs(zipPath); const zb = require('fs').readFileSync(zipPath);
  const names = []; for (let i = 0; i < zb.length - 4; i++) if (zb.readUInt32LE(i) === 0x02014b50) { const nl = zb.readUInt16LE(i + 28); names.push(zb.slice(i + 46, i + 46 + nl).toString()); }
  console.log('OK zip entries', names.join(', ')); expect('zip has 3 slides', names.length === 3);
  try { require('child_process').execSync(`python3 -c "import zipfile,io,sys; from PIL import Image; z=zipfile.ZipFile('${zipPath}'); assert z.testzip() is None; print([Image.open(io.BytesIO(z.read(n))).size for n in z.namelist()])"`, { stdio: 'inherit' }); } catch (e) { fails++; console.log('FAIL zip validity'); }

  // ---- Arabic UI
  await page.evaluate(() => L.set('ar')); await page.evaluate(() => App.go('posts')); await page.waitForTimeout(2500); await page.screenshot({ path: OUT + '88-posts-ar.png' });
  await page.evaluate(() => App.go('tiles')); await page.waitForTimeout(1200); await page.screenshot({ path: OUT + '89-tiles-ar.png' });
  await page.evaluate(() => L.set('en'));
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none'); console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
