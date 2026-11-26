/* ==========================================================================
   PrintEngine + ExportManager
   ========================================================================== */
const PrintEngine = {
  parseRange(str, n) {
    const out = new Set(); String(str || '').split(',').forEach(part => { const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!m) return; const a = +m[1], b = m[2] ? +m[2] : a; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= n) out.add(i - 1); });
    return [...out].sort((a, b) => a - b);
  },
  pageList(doc, opts) { if (opts.which === 'current') return [opts.current || 0]; if (opts.which === 'range') return this.parseRange(opts.range, doc.pages.length); return doc.pages.map((_, i) => i); },
  sheetSize(doc, opts) {
    const p = doc.paper; if (!opts.out || opts.out === 'same') return { w: p.w, h: p.h };
    let w, hh; if (opts.out === 'custom') { w = +opts.outW; hh = +opts.outH; } else { const pp = paperById(opts.out); w = pp.w; hh = pp.h; }
    const land = opts.outOrient === 'landscape' || (opts.outOrient !== 'portrait' && p.w > p.h);
    if (land !== (w > hh)) [w, hh] = [hh, w]; return { w, h: hh };
  },
  placement(doc, opts) {
    const p = doc.paper, S = this.sheetSize(doc, opts); let s = 1;
    if (opts.scaling === 'fit') s = Math.min(S.w / p.w, S.h / p.h); else if (opts.scaling === 'custom') s = clamp(+opts.scale || 100, 5, 1000) / 100;
    const w = p.w * s, hh = p.h * s; const x = opts.align === 'tl' ? 0 : (S.w - w) / 2, y = opts.align === 'tl' ? 0 : (S.h - hh) / 2;
    return { S, s, x, y, w, h: hh, clipped: w > S.w + 0.01 || hh > S.h + 0.01 };
  },
  async renderPages(doc, idxs, dpi, cb) {
    const out = new Map(); let i = 0;
    for (const idx of [...new Set(idxs)]) { cb && cb(i++ / idxs.length, idx); const c = await CanvasEngine.renderPage(doc, idx, dpi); out.set(idx, c); }
    return out;
  },
  /** Builds #printRoot for printing. Returns cleanup function. */
  async prepare(doc, opts) {
    const idxs = this.pageList(doc, opts); if (!idxs.length) throw new Error(t('No pages selected'));
    const dpi = +opts.dpi || doc.paper.dpi || 300; const pl = this.placement(doc, opts);
    const pr = UI.progress(t('Preparing print…'));
    const canv = await this.renderPages(doc, idxs, dpi, (f, i) => pr.set(f, t('Rendering page {n}…', { n: i + 1 })));
    const urls = new Map(); for (const [idx, c] of canv) { urls.set(idx, URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.95))); c.width = c.height = 0; }
    pr.done();
    const root = $('#printRoot'); root.innerHTML = '';
    const copies = clamp(+opts.copies || 1, 1, 99); const seq = []; for (let c = 0; c < copies; c++) seq.push(...idxs);
    for (const idx of seq) { const sh = h(`<div class="print-sheet" style="width:${pl.S.w}mm;height:${pl.S.h}mm"><img src="${urls.get(idx)}" style="left:${round(pl.x, 3)}mm;top:${round(pl.y, 3)}mm;width:${round(pl.w, 3)}mm;height:${round(pl.h, 3)}mm"></div>`); root.appendChild(sh); }
    let st = $('#pageSizeStyle'); if (!st) { st = document.createElement('style'); st.id = 'pageSizeStyle'; document.head.appendChild(st); }
    st.textContent = `@page { size: ${round(pl.S.w, 3)}mm ${round(pl.S.h, 3)}mm; margin: 0; }`;
    await Promise.all($$('img', root).map(i => i.decode().catch(() => { })));
    return () => { root.innerHTML = ''; urls.forEach(u => URL.revokeObjectURL(u)); };
  },
  async print(doc, opts) {
    try {
      const cleanup = await this.prepare(doc, opts);
      const done = () => { window.removeEventListener('afterprint', done); setTimeout(cleanup, 500); };
      window.addEventListener('afterprint', done);
      History.add(doc, 'print', opts);
      setTimeout(() => window.print(), 50);
    } catch (e) { console.error(e); UI.toast(t('Print failed') + ': ' + e.message, 'bad', 6000); }
  },
  async pdf(doc, opts) {
    try {
      const idxs = this.pageList(doc, opts); if (!idxs.length) throw new Error(t('No pages selected'));
      const dpi = +opts.dpi || doc.paper.dpi || 300; const pl = this.placement(doc, opts); const copies = clamp(+opts.copies || 1, 1, 99);
      const pr = UI.progress(t('Creating PDF…')); const jpegs = new Map(); let i = 0;
      for (const idx of [...new Set(idxs)]) { pr.set(i++ / idxs.length, t('Rendering page {n}…', { n: idx + 1 })); const c = await CanvasEngine.renderPage(doc, idx, dpi); jpegs.set(idx, { jpeg: new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', +opts.quality || 0.93)).arrayBuffer()), pxW: c.width, pxH: c.height }); c.width = c.height = 0; }
      const sheets = []; for (let c = 0; c < copies; c++) for (const idx of idxs) sheets.push({ wMM: pl.S.w, hMM: pl.S.h, items: [{ ...jpegs.get(idx), x: pl.x, y: pl.y, w: pl.w, h: pl.h }] });
      const blob = await PdfWriter.build(sheets, doc.name); pr.done();
      download(blob, safeName(doc.name) + '.pdf'); History.add(doc, 'pdf', opts); UI.toast(t('PDF saved') + ` (${fmtBytes(blob.size)})`, 'ok');
      return blob;
    } catch (e) { console.error(e); UI.toast(t('PDF export failed') + ': ' + e.message, 'bad', 6000); }
  },
  async exportImage(doc, idx, fmt = 'jpeg', dpi = 300, quality = 0.92) {
    try {
      const c = await CanvasEngine.renderPage(doc, idx, dpi); const type = 'image/' + fmt;
      let blob = await canvasToBlob(c, type, quality); blob = await ImgMeta.withDpi(blob, dpi); c.width = c.height = 0;
      download(blob, `${safeName(doc.name)}-p${idx + 1}.${fmt === 'jpeg' ? 'jpg' : fmt}`); History.add(doc, 'image', { which: 'current', current: idx, dpi });
    } catch (e) { UI.toast(t('Export failed') + ': ' + e.message, 'bad', 6000); }
  },
  /** Print dialog with live preview and honest notes about driver settings. */
  async dialog(doc, current = 0) {
    const o = Object.assign({ which: 'all', range: '', copies: 1, out: 'same', outOrient: 'auto', scaling: 'actual', scale: 100, align: 'center', dpi: doc.paper.dpi || 300, outW: 210, outH: 297, quality: 0.93 }, (await Store.kvGet('printOpts', {})), { current });
    if (o.which === 'current' && doc.pages.length === 1) o.which = 'all';
    const body = h(`<div><div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px" class="pdlg">
      <div class="form">
        <label>${esc(t('Pages'))}</label><div class="row"><select data-o="which">${UI.selectOptions([['all', t('All pages') + ` (${doc.pages.length})`], ['current', t('Current page') + ` (${current + 1})`], ['range', t('Page range')]], o.which)}</select><input type="text" data-o="range" placeholder="1-3, 5" style="width:90px" value="${esc(o.range)}"></div>
        <label>${esc(t('Copies'))}</label><input type="number" data-o="copies" min="1" max="99" value="${o.copies}">
        <label>${esc(t('Design paper'))}</label><div class="small">${esc(DocModel.paperLabel(doc.paper))} · ${esc(t(doc.paper.type))}${doc.paper.borderless ? ' · ' + esc(t('Borderless')) : ''}</div>
        <label>${esc(t('Print on paper'))}</label><select data-o="out"><option value="same">${esc(t('Same as design'))}</option>${PAPERS.filter(p => p.id !== 'custom').map(p => `<option value="${p.id}" ${o.out === p.id ? 'selected' : ''}>${esc(t(p.label))}</option>`).join('')}<option value="custom" ${o.out === 'custom' ? 'selected' : ''}>${esc(t('Custom'))}</option></select>
        <label data-c>${esc(t('Custom size'))}</label><div class="row" data-c><input type="number" data-o="outW" value="${o.outW}" step="0.1"> × <input type="number" data-o="outH" value="${o.outH}" step="0.1"> mm</div>
        <label>${esc(t('Orientation'))}</label><select data-o="outOrient">${UI.selectOptions([['auto', t('Automatic')], ['portrait', t('Portrait')], ['landscape', t('Landscape')]], o.outOrient)}</select>
        <label>${esc(t('Scaling'))}</label><select data-o="scaling">${UI.selectOptions([['actual', t('Actual size (100%)')], ['fit', t('Fit to page')], ['custom', t('Custom scale')]], o.scaling)}</select>
        <label data-s>${esc(t('Scale %'))}</label><input data-s type="number" data-o="scale" value="${o.scale}" min="5" max="1000">
        <label>${esc(t('Position'))}</label><select data-o="align">${UI.selectOptions([['center', t('Centered')], ['tl', t('Top-left corner')]], o.align)}</select>
        <label>${esc(t('Resolution'))}</label><select data-o="dpi">${UI.selectOptions([[150, '150 DPI (' + t('draft') + ')'], [200, '200 DPI'], [300, '300 DPI (' + t('photo') + ')'], [600, '600 DPI (' + t('maximum, slow') + ')']], o.dpi)}</select>
        <label>${esc(t('Printer'))}</label><div class="small muted">${esc(t('Chosen in the system print dialog. Browsers do not let web pages list or select printers.'))}</div>
      </div>
      <div><canvas data-prev style="width:100%;background:#ddd;border-radius:6px"></canvas><div class="small muted" data-info style="margin-top:6px"></div></div>
    </div>
    <div class="note"><b>${esc(t('In the print dialog that opens next:'))}</b><ul style="margin:4px 0;padding-inline-start:18px" data-steps></ul></div></div>`);
    if (innerWidth < 760) body.firstElementChild.style.gridTemplateColumns = '1fr';
    const read = () => { $$('[data-o]', body).forEach(i => { o[i.dataset.o] = i.type === 'number' ? +i.value : i.value; }); };
    const prev = $('[data-prev]', body); let pageImg = null;
    const draw = async () => {
      if (!body.isConnected) return; read(); $$('[data-c]', body).forEach(e => e.style.display = o.out === 'custom' ? '' : 'none'); $$('[data-s]', body).forEach(e => e.style.display = o.scaling === 'custom' ? '' : 'none'); $('[data-o="range"]', body).style.display = o.which === 'range' ? '' : 'none';
      const pl = this.placement(doc, o); const k = 280 / Math.max(pl.S.w, pl.S.h); prev.width = pl.S.w * k * 2; prev.height = pl.S.h * k * 2; const ctx = prev.getContext('2d'); ctx.scale(2, 2);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pl.S.w * k, pl.S.h * k);
      const pi = this.pageList(doc, o)[0] ?? 0; if (!pageImg || pageImg.idx !== pi) { pageImg = { idx: pi, c: await CanvasEngine.renderPage(doc, pi, 40, { preview: true }) }; }
      if (!body.isConnected) return; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pl.S.w * k, pl.S.h * k); ctx.clip(); ctx.drawImage(pageImg.c, pl.x * k, pl.y * k, pl.w * k, pl.h * k); ctx.restore();
      ctx.strokeStyle = '#2563eb'; ctx.setLineDash([3, 3]); ctx.strokeRect(pl.x * k, pl.y * k, pl.w * k, pl.h * k);
      const n = this.pageList(doc, o).length * (o.copies || 1);
      $('[data-info]', body).innerHTML = `${esc(t('Output sheet'))}: ${round(pl.S.w, 1)} × ${round(pl.S.h, 1)} mm · ${esc(t('scale'))} ${round(pl.s * 100, 1)}% · ${n} ${esc(t('sheets'))}` + (pl.clipped ? `<br><span class="badge bad">${esc(t('The design is larger than the output paper and will be cut off.'))}</span>` : '') + (pl.s !== 1 ? `<br><span class="badge warn">${esc(t('Not printed at actual size: physical dimensions will change.'))}</span>` : '');
      $('[data-steps]', body).innerHTML = [t('Choose your printer.'), t('Set Paper size to {p} (or the same size in the printer driver).', { p: `${round(pl.S.w, 1)} × ${round(pl.S.h, 1)} mm` }), t('Set Margins to “None” and Scale to “Default” or 100% (“Actual size”). Do not use “Fit to printable area”.'), t('Turn off “Headers and footers”; turn on “Background graphics” if offered.'), t('Paper type, print quality and borderless mode are printer-driver settings: open “Print using system dialog” / “Preferences” / “More settings” to set them ({t}).', { t: t(doc.paper.type) }) + (doc.paper.borderless ? ' ' + t('Borderless only works if your printer and paper size support it; otherwise the printer adds its own white margin.') : '')].map(s => `<li>${esc(s)}</li>`).join('');
    };
    let result = null;
    await UI.modal({ title: t('Print') + ' — ' + doc.name, size: 'mid', body, onOpen: () => { $$('[data-o]', body).forEach(i => i.addEventListener('input', debounce(draw, 120))); draw(); }, buttons: [{ label: t('Cancel') }, { label: t('Save as PDF'), onClick: () => { read(); result = 'pdf'; } }, { label: t('Print'), cls: 'primary', onClick: () => { read(); result = 'print'; } }] });
    if (!result) return;
    const save = { ...o }; delete save.current; Store.kvSet('printOpts', save);
    if (result === 'print') return this.print(doc, o); return this.pdf(doc, o);
  },
  /** Calibration page: verify the printer prints at 100%. */
  calibrationDoc() {
    const d = DocModel.newDoc('print', 'A4', 'portrait', t('Calibration page')); const pg = d.pages[0];
    pg.elements.push(DocModel.shape('rect', 20, 30, 100, 100, { fill: 'none', stroke: '#000000', strokeW: 0.3 }));
    pg.elements.push(DocModel.text(t('This square must measure exactly 100 × 100 mm'), 20, 135, 170, 10, { size: 12, align: 'left' }));
    pg.elements.push(DocModel.shape('rect', 20, 150, 50.8, 50.8, { fill: 'none', stroke: '#000000', strokeW: 0.3 }));
    pg.elements.push(DocModel.text('2 × 2 in = 50.8 mm', 75, 170, 100, 10, { size: 12, align: 'left' }));
    for (let i = 0; i <= 17; i++) pg.elements.push(DocModel.shape('line', 20 + i * 10 - 0.15, 225, 0.3, i % 5 ? 3 : 6, { stroke: '#000', strokeW: 0.3, rot: 0, shape: 'rect', fill: '#000000' }));
    pg.elements.push(DocModel.shape('rect', 20, 225, 170, 0.3, { fill: '#000000' }));
    pg.elements.push(DocModel.text(t('Ruler: 170 mm, ticks every 10 mm'), 20, 235, 170, 10, { size: 11, align: 'left' }));
    d.paper.margins = { t: 0, r: 0, b: 0, l: 0 }; return d;
  }
};

/* Print history */
const History = {
  async add(doc, mode, opts = {}) {
    const n = PrintEngine.pageList(doc, opts).length;
    const rec = { id: uid('h'), date: Date.now(), name: doc.name, docId: doc.id, kind: doc.kind, mode, pages: n, copies: +opts.copies || 1, paper: DocModel.paperLabel(doc.paper), out: opts.out && opts.out !== 'same' ? opts.out : '', scaling: opts.scaling || 'actual', dpi: +opts.dpi || doc.paper.dpi };
    await Store.put('history', rec); Bus.emit('history');
  },
  async list() { return (await Store.all('history')).sort((a, b) => b.date - a.date); }
};
