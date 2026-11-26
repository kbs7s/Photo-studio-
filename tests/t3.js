const { chromium } = require('playwright');
const fs = require('fs');
const URL = (process.env.PS_URL || 'file://' + require('path').resolve(__dirname, '../index.html')); const IMG = (process.env.PS_IMG || __dirname + '/img/'); const OUT = (process.env.PS_OUT || __dirname + '/out/');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); page.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
  await page.goto(URL); await page.waitForFunction(() => window.__appReady);
  await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#importTop')]);
  await fc.setFiles(['landscape1.jpg', 'portrait1.jpg', 'land2.png', 'face.jpg', 'small.webp', 'pic.bmp'].map(f => IMG + f));
  await page.waitForFunction(() => Photos.active().length >= 6, null, { timeout: 60000 });
  const step = async (name, fn) => { try { const r = await page.evaluate(fn); console.log('OK', name, r ?? ''); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); } };
  // templates view renders previews
  await page.evaluate(() => App.go('templates')); await page.waitForTimeout(2500); await page.screenshot({ path: OUT + '60-templates.png' });
  await step('templates count', () => document.querySelectorAll('.tpl canvas').length + '/' + document.querySelectorAll('.tpl').length);
  // apply each builtin non-wizard template with photos
  await step('apply all templates', async () => { const ids = Photos.active().map(p => p.id); const out = []; for (const tp of TemplateManager.byCat('').filter(x => x.make && !x.calendar && !x.album && !x.passport)) { await TemplateManager.apply(tp, ids); await new Promise(r => setTimeout(r, 150)); const d = Designer.doc; const c = await CanvasEngine.renderPage(d, 0, 30); out.push(tp.id + ':' + d.pages.length + 'p/' + d.pages[0].elements.length + 'e'); } return out.join(' '); });
  await page.evaluate(async () => { const tp = TemplateManager.byCat('collage').find(x => x.id === 'col-polaroid'); await TemplateManager.apply(tp, Photos.active().map(p => p.id)); });
  await page.waitForTimeout(1200); await page.screenshot({ path: OUT + '61-collage.png' });
  // album
  await step('album', async () => { const d = Creative.buildAlbum({ paper: 'sq20', style: 'mixed', ids: Photos.active().map(p => p.id).concat(Photos.active().map(p => p.id)), title: 'Family 2026', numbers: true, captions: true }); await App.go('studio', { doc: d, fresh: true }); return d.pages.length + ' pages'; });
  await page.waitForTimeout(800); await page.evaluate(() => Designer.goPage(1)); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '62-album.png' });
  // calendar EN + AR
  for (const st of ['photo-top', 'landscape', 'fullbleed', 'year']) await step('calendar ' + st, async (st) => { const d = Creative.buildCalendar({ style: st, year: 2027, start: 0, ids: Photos.active().map(p => p.id), lang: 'auto', weekStart: 0, cover: true }); await CanvasEngine.renderPage(d, d.pages.length - 1, 40); return d.pages.length; });
  await page.evaluate(async () => { const d = Creative.buildCalendar({ style: 'photo-top', year: 2027, start: 0, ids: Photos.active().map(p => p.id), lang: 'ar', weekStart: 6, cover: false }); d.pages[0].elements[1].events = '14 عيد ميلاد\n1 New year'; await App.go('studio', { doc: d, fresh: true }); });
  await page.waitForTimeout(1200); await page.screenshot({ path: OUT + '63-calendar-ar.png' });
  // studio interactions: select element via click, props, drag-resize handle, undo
  await page.evaluate(() => App.go('studio', { newWith: Photos.active().slice(0, 4).map(p => p.id) })); await page.waitForTimeout(1200);
  const el = page.locator('.el').first(); await el.click(); await page.waitForTimeout(200);
  const w0 = await page.evaluate(() => Designer.selEls()[0].w);
  const hb = await page.locator('.hdl[data-h="se"]').boundingBox();
  await page.mouse.move(hb.x + 5, hb.y + 5); await page.mouse.down(); await page.mouse.move(hb.x + 60, hb.y + 40, { steps: 5 }); await page.mouse.up();
  const w1 = await page.evaluate(() => Designer.selEls()[0].w);
  await page.keyboard.press('Control+z'); const w2 = await page.evaluate(() => Designer.els()[0].w);
  console.log('resize', w0, '->', w1, 'undo ->', w2);
  await page.click('[data-rt="item"]'); await page.waitForTimeout(200); await el.click(); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '64-item-props.png' });
  // tray drag onto paper (HTML5 dnd)
  await step('drop tray', async () => { const n0 = Designer.els().length; const dt = new DataTransfer(); dt.setData('text/x-photo', Photos.active()[5].id); const desk = document.querySelector('.desk'); const pr = document.querySelector('.paper').getBoundingClientRect(); const ev = new DragEvent('drop', { dataTransfer: dt, clientX: pr.left + 20, clientY: pr.top + 20, bubbles: true }); document.querySelector('.paper').dispatchEvent(ev); await new Promise(r => setTimeout(r, 200)); return n0 + '->' + Designer.els().length; });
  // print dialog open + print
  await page.click('[data-t-a="print"]'); await page.waitForTimeout(1000); await page.screenshot({ path: OUT + '65-print-dialog.png' });
  await page.click('.modal footer .btn.primary'); await page.waitForTimeout(3000);
  console.log('window.print called:', await page.evaluate(() => window.__printed), 'sheets:', await page.evaluate(() => document.querySelectorAll('#printRoot .print-sheet').length), 'page css:', await page.evaluate(() => document.getElementById('pageSizeStyle').textContent));
  // template save / export / import
  await step('template save+export+import', async () => { const d = Designer.doc; const rec = { id: uid('t'), name: 'Mine', cat: 'print', created: Date.now(), doc: clone(d) }; await Store.put('templates', rec); await TemplateManager.load(); const json = JSON.stringify({ format: 'photo-studio-templates', templates: [rec] }); await TemplateManager.importJSON(new File([json], 't.json')); return TemplateManager.user.length; });
  // project export/import roundtrip with images
  await step('project export/import', async () => { const d = Designer.doc; const ids = DocModel.photoIds(d); const photos = []; for (const id of ids) photos.push({ id, name: Photos.get(id).name, data: await blobToDataURL(await Img.blob(id)) }); const f = new File([JSON.stringify({ format: 'photo-studio-project', version: 1, doc: d, photos })], 'p.json'); const n0 = (await ProjectManager.list()).length; await ProjectManager.importFile(f); await new Promise(r => setTimeout(r, 500)); return n0 + '->' + (await ProjectManager.list()).length + ' photos=' + Photos.active().length; });
  // library ops
  await step('library ops', async () => { await App.go('library'); const ids = Photos.active().slice(0, 2).map(p => p.id); PhotoLibrary.st.sel = new Set(ids); await PhotoLibrary.bulk('fav'); await PhotoLibrary.bulk('trash'); const t1 = Photos.list.filter(p => p.deleted).length; await Photos.restore(ids); PhotoLibrary.st.q = 'land'; PhotoLibrary.render(); const n = PhotoLibrary.items.length; PhotoLibrary.st.q = ''; PhotoLibrary.st.orient = 'portrait'; PhotoLibrary.render(); const np = PhotoLibrary.items.length; PhotoLibrary.st.orient = ''; PhotoLibrary.render(); return `trashed=${t1} search(land)=${n} portrait=${np} favs=${Photos.active().filter(p => p.favorite).length}`; });
  await page.evaluate(() => PhotoLibrary.preview(Photos.active().find(p => p.name === 'landscape1.jpg').id)); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '66-preview.png' }); await page.keyboard.press('Escape');
  // editor crop UI + redeye + bg
  await page.evaluate(() => App.go('editor', { id: Photos.active().find(p => p.name === 'face.jpg').id })); await page.waitForTimeout(1000);
  await page.click('[data-a="crop"]'); await page.click('[data-asp="4:5"]'); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '67-editor-crop.png' }); await page.click('[data-a="cropDone"]');
  await page.click('[data-a="redeye"]'); const cv = await page.locator('#edCanvas').boundingBox(); await page.mouse.click(cv.x + cv.width * 0.44, cv.y + cv.height * 0.33);
  await page.click('[data-a="compare"]'); await page.waitForTimeout(400); await page.screenshot({ path: OUT + '68-editor-compare.png' });
  await step('editor recipe', () => JSON.stringify({ crop: ImageEditor.recipe.crop, re: ImageEditor.recipe.redeye.length }));
  // settings + arabic
  await page.evaluate(() => App.go('settings')); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '69-settings.png', fullPage: true });
  await page.evaluate(() => L.set('ar')); await page.evaluate(() => App.go('studio')); await page.waitForTimeout(1200); await page.screenshot({ path: OUT + '70-ar-studio.png' });
  await page.evaluate(() => App.go('passport')); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '71-ar-passport.png' });
  await page.evaluate(() => { Settings.v.theme = 'dark'; App.applyTheme(); App.go('library'); }); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '72-ar-dark-library.png' });
  console.log('ERRORS:', errs.join('\n') || 'none');
  await b.close();
})().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
