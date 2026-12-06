/* ==========================================================================
   Print Layout Studio (shared designer for print, passport sheets, collages,
   albums, calendars, cards and custom products)
   ========================================================================== */
const Designer = {
  id: 'studio', title: 'Photo Printing', doc: null, pageIdx: 0, sel: new Set(), zoom: 2, undoS: [], redoS: [], panId: null, leftTab: 'photos', rightTab: 'paper', clip: null, saved: true,
  init(el) {
    this.el = el; el.classList.add('full');
    this.autosave = debounce(() => this.save(true), 1200);
    this.thumbUpd = debounce(() => this.renderPageThumbs(), 700);
    Bus.on('photos', () => { if (App.cur === 'studio' && this.doc) { this.renderTray(); this.renderCanvas(); } });
    Bus.on('lang', () => { if (this.doc) this.renderAll(); });
    document.addEventListener('keydown', e => this.onKey(e));
  },
  async onShow(params = {}) {
    if (params.doc) await this.open(params.doc, params.fresh);
    else if (params.open) { const d = await ProjectManager.get(params.open); if (d) await this.open(d); else UI.toast(t('Project not found'), 'bad'); }
    else if (params.newWith) { const d = DocModel.newDoc('print', Settings.v.paper); d.name = t('Photo print') + ' ' + new Date().toLocaleDateString(); d.meta.tray = params.newWith.slice(); await this.open(d, true); this.rightTab = 'layout'; const n = params.newWith.length; this.applyLayout({ mode: 'grid', n: n === 1 ? 1 : n <= 2 ? 2 : 4, source: 'tray' }, true); }
    else if (!this.doc) { const last = await Store.kvGet('lastProject'); const d = last && await ProjectManager.get(last); if (d && d.kind !== 'passport-src') await this.open(d); else await this.open(DocModel.newDoc('print'), true); }
    else this.renderAll();
  },
  async open(doc, fresh) {
    if (this.doc && !this.saved) await this.save(true);
    this.doc = doc; doc.meta ||= {}; doc.meta.tray ||= []; DocModel.photoIds(doc).forEach(id => { if (!doc.meta.tray.includes(id)) doc.meta.tray.push(id); });
    this.pageIdx = 0; this.sel.clear(); this.undoS = []; this.redoS = []; this.panId = null; this.saved = !fresh;
    Store.kvSet('lastProject', doc.id); this.renderAll(); requestAnimationFrame(() => this.fitZoom());
    if (fresh) this.save(true);
  },
  get page() { return this.doc.pages[this.pageIdx]; },
  els() { return this.page.elements; },
  selEls() { return this.els().filter(e => this.sel.has(e.id)); },
  find(id) { return this.els().find(e => e.id === id); },
  /* ---------- undo / change tracking ---------- */
  snap() { this.undoS.push(JSON.stringify({ pages: this.doc.pages, paper: this.doc.paper, name: this.doc.name, pageIdx: this.pageIdx })); if (this.undoS.length > 80) this.undoS.shift(); this.redoS = []; },
  restore(s) { const o = JSON.parse(s); this.doc.pages = o.pages; this.doc.paper = o.paper; this.doc.name = o.name; this.pageIdx = Math.min(o.pageIdx, o.pages.length - 1); this.sel.forEach(id => { if (!this.find(id)) this.sel.delete(id); }); this.renderAll(); this.changed(true); },
  cur() { return JSON.stringify({ pages: this.doc.pages, paper: this.doc.paper, name: this.doc.name, pageIdx: this.pageIdx }); },
  undo() { if (!this.undoS.length) return; this.redoS.push(this.cur()); this.restore(this.undoS.pop()); },
  redo() { if (!this.redoS.length) return; this.undoS.push(this.cur()); this.restore(this.redoS.pop()); },
  changed(noRender) { this.doc.updated = Date.now(); this.saved = false; $('[data-saved]', this.el) && ($('[data-saved]', this.el).textContent = t('Unsaved')); if (Settings.v.autosave) this.autosave(); this.thumbUpd(); this.status(); if (!noRender) { this.renderCanvas(); this.renderProps(); } },
  async save(silent) { if (!this.doc) return; this.doc.thumb = await this.makeThumb(); await ProjectManager.save(this.doc); this.saved = true; const s = $('[data-saved]', this.el); if (s) s.textContent = t('Saved'); if (!silent) UI.toast(t('Project saved'), 'ok'); },
  async makeThumb() { try { const c = await CanvasEngine.renderPage(this.doc, 0, 18, { preview: true }); return c.toDataURL('image/jpeg', 0.7); } catch { return null; } },
  /* ---------- rendering ---------- */
  renderAll() {
    const el = this.el; const d = this.doc;
    el.innerHTML = `
      <div class="dz-toolbar">
        <button class="btn icon ghost" data-t-a="menu" title="${esc(t('Project'))}">${icon('menu')}</button>
        <span class="docname" data-t-a="rename" title="${esc(t('Rename'))}">${esc(d.name)}</span><span class="small muted" data-saved>${esc(this.saved ? t('Saved') : t('Unsaved'))}</span>
        <span class="sep"></span>
        <button class="btn icon ghost" data-t-a="undo" title="${esc(t('Undo'))} (Ctrl+Z)">${icon('undo')}</button><button class="btn icon ghost" data-t-a="redo" title="${esc(t('Redo'))} (Ctrl+Y)">${icon('redo')}</button>
        <span class="sep"></span>
        <button class="btn icon ghost" data-t-a="addPh" title="${esc(t('Add photo frame'))}">${icon('image')}</button><button class="btn icon ghost" data-t-a="addText" title="${esc(t('Add text'))}">${icon('text')}</button><button class="btn icon ghost" data-t-a="addShape" title="${esc(t('Add shape'))}">${icon('square')}</button><button class="btn icon ghost" data-t-a="addCal" title="${esc(t('Add calendar'))}">${icon('calendar')}</button>
        <span class="sep"></span>
        <button class="btn icon ghost" data-t-a="dup" title="${esc(t('Duplicate'))} (Ctrl+D)">${icon('copy')}</button><button class="btn icon ghost" data-t-a="del" title="${esc(t('Delete'))} (Del)">${icon('trash')}</button><button class="btn icon ghost" data-t-a="lock" title="${esc(t('Lock / unlock'))}">${icon('lock')}</button><button class="btn icon ghost" data-t-a="rot" title="${esc(t('Rotate 90°'))}">${icon('rotate')}</button><button class="btn icon ghost" data-t-a="front" title="${esc(t('Bring to front'))}">${icon('front')}</button><button class="btn icon ghost" data-t-a="back" title="${esc(t('Send to back'))}">${icon('back')}</button>
        <span class="sep"></span>
        ${['alignL', 'alignC', 'alignR', 'alignT', 'alignM', 'alignB', 'distH', 'distV'].map(a => `<button class="btn icon ghost" data-t-a="${a}" title="${esc(t({ alignL: 'Align left', alignC: 'Align centre', alignR: 'Align right', alignT: 'Align top', alignM: 'Align middle', alignB: 'Align bottom', distH: 'Distribute horizontally', distV: 'Distribute vertically' }[a]))}">${icon(a)}</button>`).join('')}
        <span class="sep"></span>
        <button class="btn icon ghost" data-t-a="zout" title="${esc(t('Zoom out'))}">${icon('zout')}</button><span class="small" data-zoom style="min-width:44px;text-align:center"></span><button class="btn icon ghost" data-t-a="zin" title="${esc(t('Zoom in'))}">${icon('zin')}</button><button class="btn icon ghost" data-t-a="fit" title="${esc(t('Fit page'))}">${icon('fit')}</button><button class="btn sm ghost" data-t-a="z100" title="${esc(t('Actual size on screen (approximate)'))}">1:1</button>
        <span class="grow"></span>
        <button class="btn sm" data-t-a="save">${icon('save')}<span>${esc(t('Save'))}</span></button>
        <button class="btn sm" data-t-a="img" title="${esc(t('Export page as image'))}">${icon('download')}<span>JPG/PNG</span></button>
        <button class="btn sm" data-t-a="pdf">${icon('file')}<span>PDF</span></button>
        <button class="btn sm primary" data-t-a="print">${icon('printer')}<span>${esc(t('Print'))}</span></button>
        <button class="btn icon mobile-only" data-t-a="props" title="${esc(t('Properties'))}">${icon('props')}</button>
      </div>
      <div class="designer">
        <div class="dz-left"><div class="tabs"><button data-lt="photos">${esc(t('Photos'))}</button><button data-lt="pages">${esc(t('Pages'))}</button></div><div class="tray-wrap" style="display:flex;flex-direction:column;flex:1;min-height:0"></div></div>
        <div class="dz-center"><div class="desk"><div class="desk-inner"></div></div>
          <div class="dz-pagebar"><button class="btn sm" data-pg="prev">‹</button><span class="small" data-pgl></span><button class="btn sm" data-pg="next">›</button><span class="sep"></span><button class="btn sm" data-pg="add">${icon('plus')}${esc(t('Page'))}</button><button class="btn sm" data-pg="dupp">${icon('copy')}</button><button class="btn sm" data-pg="left" title="${esc(t('Move page earlier'))}">«</button><button class="btn sm" data-pg="right" title="${esc(t('Move page later'))}">»</button><button class="btn sm danger" data-pg="delp">${icon('trash')}</button></div>
        </div>
        <div class="dz-right"><div class="tabs"><button data-rt="paper">${esc(t('Paper'))}</button><button data-rt="layout">${esc(t('Layout'))}</button><button data-rt="item">${esc(t('Item'))}</button><button class="mobile-only btn ghost icon" data-rt="close">${icon('x')}</button></div><div class="props"></div></div>
      </div>`;
    this.bindToolbar(); this.renderLeft(); this.renderCanvas(); this.renderProps(); this.status(); App.setTitle(d.name);
    const desk = $('.desk', el);
    desk.addEventListener('pointerdown', e => { if (!e.target.closest('.el') && !e.target.closest('.hdl')) { if (this.sel.size || this.panId) { this.sel.clear(); this.panId = null; this.renderCanvas(); this.renderProps(); } } });
    desk.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const t2 = e.target.closest('.el[data-type="image"]'); $$('.el.dropover', desk).forEach(x => x !== t2 && x.classList.remove('dropover')); t2?.classList.add('dropover'); });
    desk.addEventListener('dragleave', e => { if (!desk.contains(e.relatedTarget)) $$('.el.dropover', desk).forEach(x => x.classList.remove('dropover')); });
    desk.addEventListener('drop', e => this.onDrop(e));
    desk.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 0.9)); } else if (this.panId) { e.preventDefault(); const el2 = this.find(this.panId); if (el2) { el2.zoom = clamp((el2.zoom || 1) * (e.deltaY < 0 ? 1.05 : 0.95), 0.2, 8); this.changed(); } } }, { passive: false });
    desk.addEventListener('contextmenu', e => { const t2 = e.target.closest('.el'); if (!t2) return; e.preventDefault(); if (!this.sel.has(t2.dataset.id)) { this.sel.clear(); this.sel.add(t2.dataset.id); this.renderCanvas(); this.renderProps(); } this.ctxMenu(e.clientX, e.clientY); });
  },
  bindToolbar() {
    const el = this.el;
    $$('[data-t-a]', el).forEach(b => b.onclick = e => this.action(b.dataset.tA, e));
    $$('[data-lt]', el).forEach(b => { b.classList.toggle('on', b.dataset.lt === this.leftTab); b.onclick = () => { this.leftTab = b.dataset.lt; $$('[data-lt]', el).forEach(x => x.classList.toggle('on', x === b)); this.renderLeft(); }; });
    $$('[data-rt]', el).forEach(b => { b.classList.toggle('on', b.dataset.rt === this.rightTab); b.onclick = () => { if (b.dataset.rt === 'close') return document.body.classList.remove('propsopen'); this.rightTab = b.dataset.rt; this.renderProps(); }; });
    $$('[data-pg]', el).forEach(b => b.onclick = () => this.pageAction(b.dataset.pg));
  },
  status() {
    if (App.cur !== 'studio' || !this.doc) return; const d = this.doc;
    const low = this.els().filter(e => e.type === 'image' && e.photo && (CanvasEngine.effDpi(e, Photos.get(e.photo)) || 999) < this.warnDpi()).length;
    UI.status(`${DocModel.paperLabel(d.paper)} · ${t(d.paper.orientation === 'landscape' ? 'Landscape' : 'Portrait')} · ${t('Page')} ${this.pageIdx + 1}/${d.pages.length} · ${this.els().length} ${t('items')}${low ? ' · ⚠ ' + t('{n} low-resolution photos', { n: low }) : ''}`);
    $('#statusRight').textContent = `${d.paper.dpi} DPI`;
  },
  renderLeft() {
    const w = $('.tray-wrap', this.el); if (!w) return;
    if (this.leftTab === 'pages' && innerWidth > 860) { w.innerHTML = '<div class="pages"></div>'; this.renderPageThumbs(); return; }
    w.innerHTML = `<div class="row" style="padding:8px 8px 0;gap:4px"><button class="btn sm grow" data-tr="add">${icon('plus')}${esc(t('Add photos'))}</button><button class="btn sm" data-tr="imp" title="${esc(t('Import from disk'))}">${icon('upload')}</button></div><div class="small muted" style="padding:4px 8px">${esc(t('Drag onto the paper, or tap to add / replace.'))}</div><div class="tray"></div>`;
    $('[data-tr="add"]', w).onclick = async () => { const ids = await pickPhotos({ preselect: [] }); if (ids) { this.doc.meta.tray = [...new Set([...this.doc.meta.tray, ...ids])]; this.renderTray(); this.changed(true); } };
    $('[data-tr="imp"]', w).onclick = async () => { const r = await PhotoImporter.pickFiles(); if (r.length) { this.doc.meta.tray.push(...r.map(p => p.id)); this.renderTray(); this.changed(true); } };
    this.renderTray();
  },
  renderTray() {
    const tr = $('.tray', this.el); if (!tr) return; const used = new Map(); this.doc.pages.forEach(pg => pg.elements.forEach(e => e.photo && used.set(e.photo, (used.get(e.photo) || 0) + 1)));
    const ids = this.doc.meta.tray.filter(id => Photos.get(id) && !Photos.get(id).deleted);
    tr.innerHTML = ids.map(id => `<div class="tp" draggable="true" data-id="${id}" title="${esc(Photos.get(id).name)}"><img src="${Img.thumb(Photos.get(id))}" loading="lazy">${used.get(id) ? `<span class="used">${used.get(id)}</span>` : ''}</div>`).join('') || `<div class="small muted" style="grid-column:1/-1;padding:8px">${esc(t('No photos in this project yet.'))}</div>`;
    $$('.tp', tr).forEach(tp => {
      tp.ondragstart = e => { e.dataTransfer.setData('text/x-photo', tp.dataset.id); e.dataTransfer.effectAllowed = 'copy'; };
      tp.onclick = () => this.placePhoto(tp.dataset.id);
      tp.oncontextmenu = e => { e.preventDefault(); UI.ctx(e.clientX, e.clientY, [{ label: t('Add to page'), icon: 'plus', fn: () => this.placePhoto(tp.dataset.id, true) }, { label: t('Fill this page with this photo'), icon: 'grid', fn: () => this.applyLayout({ ...this.layoutOpts(), source: 'one', one: tp.dataset.id, repeat: true }) }, { label: t('Edit photo'), icon: 'sliders', fn: () => App.go('editor', { id: tp.dataset.id }) }, { label: t('Remove from project'), icon: 'x', fn: () => { this.doc.meta.tray = this.doc.meta.tray.filter(x => x !== tp.dataset.id); this.renderTray(); this.changed(true); } }]); };
    });
  },
  async renderPageThumbs() {
    const box = $('.pages', this.el); if (!box || !this.doc) return; const d = this.doc;
    const w = 140, k = w / d.paper.w; const items = d.pages.map((p, i) => `<div class="pthumb ${i === this.pageIdx ? 'on' : ''}" data-i="${i}" style="width:${w}px;height:${d.paper.h * k}px"><canvas></canvas><span>${i + 1}</span></div>`);
    box.innerHTML = items.join('');
    $$('.pthumb', box).forEach(p => p.onclick = () => this.goPage(+p.dataset.i));
    for (let i = 0; i < d.pages.length; i++) { if (!$('.pages', this.el)) return; try { const c = await CanvasEngine.renderPage(d, i, 25, { preview: true }); const tc = $$('.pthumb canvas', box)[i]; if (tc) { tc.width = c.width; tc.height = c.height; tc.getContext('2d').drawImage(c, 0, 0); } } catch (e) { console.warn(e); } }
  },
  goPage(i) { this.pageIdx = clamp(i, 0, this.doc.pages.length - 1); this.sel.clear(); this.panId = null; this.renderCanvas(); this.renderProps(); $$('.pthumb', this.el).forEach((p, j) => p.classList.toggle('on', j === this.pageIdx)); this.status(); },
  setZoom(z) { this.zoom = clamp(z, 0.3, 20); this.renderCanvas(); },
  fitZoom() { const desk = $('.desk', this.el); if (!desk || !this.doc) return; const r = desk.getBoundingClientRect(); const pad = innerWidth < 860 ? 24 : 80; this.setZoom(Math.max(0.3, Math.min((r.width - pad) / this.doc.paper.w, (r.height - pad) / this.doc.paper.h))); },
  renderCanvas() {
    const inner = $('.desk-inner', this.el); if (!inner) return; const d = this.doc, p = d.paper, z = this.zoom, pg = this.page;
    $('[data-zoom]', this.el).textContent = Math.round(z / (96 / 25.4) * 100) + '%';
    $('[data-pgl]', this.el).textContent = `${t('Page')} ${this.pageIdx + 1} / ${d.pages.length}`;
    inner.style.padding = innerWidth < 860 ? '12px' : '40px';
    const m = DocModel.printable(p);
    const paper = h(`<div class="paper" style="width:${p.w * z}px;height:${p.h * z}px;background:${esc(pg.bg || p.bg)}"></div>`);
    if (pg.bgPhoto && Photos.get(pg.bgPhoto)) { const bg = this.elDom(DocModel.image(pg.bgPhoto, 0, 0, p.w, p.h, { id: '__bg', locked: true, opacity: pg.bgOpacity ?? 1 })); bg.style.pointerEvents = 'none'; paper.appendChild(bg); }
    if (p.cutGuides || p.cropMarks) { const gc = newCanvas(p.w * z * devicePixelRatio, p.h * z * devicePixelRatio); gc.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; const k = z * devicePixelRatio; CanvasEngine.drawGuides(gc.getContext('2d'), d, pg, k, 'cut'); CanvasEngine.drawGuides(gc.getContext('2d'), d, pg, k, 'crop'); paper.appendChild(gc); }
    if (p.showGrid && p.grid > 0) paper.appendChild(h(`<div class="gridlines" style="background-image:linear-gradient(to right,#93c5fd 1px,transparent 1px),linear-gradient(to bottom,#93c5fd 1px,transparent 1px);background-size:${p.grid * z}px ${p.grid * z}px"></div>`));
    if (!p.borderless) paper.appendChild(h(`<div class="margin-box" style="left:${m.x * z}px;top:${m.y * z}px;width:${m.w * z}px;height:${m.h * z}px"></div>`));
    for (const e of pg.elements) paper.appendChild(this.elDom(e));
    inner.innerHTML = ''; inner.appendChild(paper); this.paperEl = paper;
    this.bindElements();
  },
  elDom(e) {
    const z = this.zoom; const sel = this.sel.has(e.id);
    const d = h(`<div class="el ${sel ? 'sel' : ''} ${e.locked ? 'locked' : ''} ${this.panId === e.id ? 'panmode' : ''}" data-id="${e.id}" data-type="${e.type}"></div>`);
    Object.assign(d.style, { left: e.x * z + 'px', top: e.y * z + 'px', width: e.w * z + 'px', height: e.h * z + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '', opacity: e.opacity ?? 1 });
    if (e.type === 'image') {
      const a = CanvasEngine.imgArea(e); const R = (e.radius || 0) * z; d.style.borderRadius = R + 'px';
      if (e.border > 0 || e.caption) d.style.background = e.borderColor || '#fff';
      if (e.shadow) d.style.boxShadow = `${0.6 * z}px ${0.9 * z}px ${2.2 * z}px rgba(0,0,0,.35)`;
      const clip = h(`<div class="clip" style="left:${a.x * z}px;top:${a.y * z}px;width:${a.w * z}px;height:${a.h * z}px;border-radius:${Math.max(0, (e.radius || 0) - (e.border || 0)) * z}px"></div>`);
      const rec = e.photo && Photos.get(e.photo);
      if (rec) {
        const g = CanvasEngine.geom(e, a.w, a.h, rec.width, rec.height);
        const img = h(`<img alt="" draggable="false" style="left:${(g.cx - g.uw / 2) * z}px;top:${(g.cy - g.uh / 2) * z}px;width:${g.uw * z}px;height:${g.uh * z}px;transform:rotate(${e.imgRot || 0}deg)${e.flipH ? ' scaleX(-1)' : ''}">`);
        img.src = Img.thumb(rec); if (g.uw * z > 300) Img.preview(rec.id).then(u => { img.src = u; }).catch(() => { });
        clip.appendChild(img);
        const dpi = CanvasEngine.effDpi(e, rec); if (e.id !== '__bg' && dpi < this.warnDpi()) d.appendChild(h(`<span class="lowres ${dpi >= 150 ? 'mid' : ''}" title="${esc(t('Effective resolution at this print size'))}">${dpi} DPI</span>`));
      } else clip.appendChild(h(`<div class="ph-empty">${icon('image')}<br>${esc(t('Drop photo'))}</div>`));
      d.appendChild(clip);
      if (e.caption) { const ch = CanvasEngine.capH(e); d.appendChild(h(`<div class="cap" style="bottom:${(e.border || 0) * z}px;height:${ch * z}px;line-height:${ch * z}px;font-size:${e.capSize * PT_MM * z}px;color:${esc(e.capColor)};background:${esc(e.capBg || 'transparent')};margin:0 ${(e.border || 0) * z}px" dir="auto">${esc(e.caption)}</div>`)); }
    } else {
      const c = document.createElement('canvas'); c.className = 'elc'; const k = z * devicePixelRatio; c.width = Math.max(1, Math.ceil(e.w * k)); c.height = Math.max(1, Math.ceil(e.h * k));
      try { CanvasEngine.drawElementLocal(c.getContext('2d'), { ...e, opacity: 1 }, k, null); } catch (err) { console.warn(err); }
      d.appendChild(c);
    }
    if (sel && this.sel.size === 1 && e.id !== '__bg') { ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(hd => d.appendChild(h(`<div class="hdl" data-h="${hd}" style="${this.hdlPos(hd)}cursor:${hd}-resize"></div>`))); d.appendChild(h(`<div class="hdl rot" data-h="rot" style="left:calc(50% - 7px);top:-30px"></div>`)); }
    return d;
  },
  hdlPos(hd) { const m = { n: 'left:calc(50% - 7px);top:-7px;', s: 'left:calc(50% - 7px);bottom:-7px;', e: 'right:-7px;top:calc(50% - 7px);', w: 'left:-7px;top:calc(50% - 7px);', nw: 'left:-7px;top:-7px;', ne: 'right:-7px;top:-7px;', se: 'right:-7px;bottom:-7px;', sw: 'left:-7px;bottom:-7px;' }; return m[hd]; },
  /* ---------- pointer interactions ---------- */
  bindElements() {
    $$('.el', this.paperEl).forEach(dom => {
      if (dom.dataset.id === '__bg') return;
      dom.addEventListener('pointerdown', e => this.onElDown(e, dom));
      dom.addEventListener('dblclick', () => { const el = this.find(dom.dataset.id); if (!el) return; if (el.type === 'image' && el.photo) { this.panId = this.panId === el.id ? null : el.id; UI.toast(this.panId ? t('Reposition mode: drag to move the photo inside its frame, wheel to zoom. Double-click again to finish.') : t('Reposition finished')); this.renderCanvas(); } else if (el.type === 'image') this.replacePhoto(el); else { this.rightTab = 'item'; this.renderProps(); document.body.classList.add('propsopen'); setTimeout(() => $('.props textarea', this.el)?.focus(), 50); } });
    });
  },
  targets(excludeIds) {
    const p = this.doc.paper, m = DocModel.printable(p); const xs = [0, p.w / 2, p.w, m.x, m.x + m.w], ys = [0, p.h / 2, p.h, m.y, m.y + m.h];
    this.els().forEach(e => { if (excludeIds.has(e.id) || e.rot) return; xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h); });
    return { xs, ys };
  },
  snapVal(vals, targets, thr) { let best = null; for (const v of vals) for (const tg of targets) { const dd = tg - v; if (Math.abs(dd) <= thr && (!best || Math.abs(dd) < Math.abs(best.d))) best = { d: dd, at: tg }; } return best; },
  showGuides(gx, gy) { $$('.guide', this.paperEl).forEach(g => g.remove()); const z = this.zoom; if (gx != null) this.paperEl.appendChild(h(`<div class="guide" style="left:${gx * z}px;top:-2000px;height:5000px;width:1px"></div>`)); if (gy != null) this.paperEl.appendChild(h(`<div class="guide" style="top:${gy * z}px;left:-2000px;width:5000px;height:1px"></div>`)); },
  onElDown(e, dom) {
    if (e.button === 2) return; e.stopPropagation(); UI.closeCtx();
    const id = dom.dataset.id; const el = this.find(id); if (!el) return; const hd = e.target.dataset?.h;
    if (!hd) { if (e.shiftKey || e.ctrlKey || e.metaKey) { this.sel.has(id) ? this.sel.delete(id) : this.sel.add(id); } else if (!this.sel.has(id)) { this.sel.clear(); this.sel.add(id); } }
    if (this.panId && this.panId !== id) this.panId = null;
    const z = this.zoom, sx = e.clientX, sy = e.clientY; const start = new Map(this.selEls().map(x => [x.id, { x: x.x, y: x.y, w: x.w, h: x.h, rot: x.rot, px: x.px, py: x.py }])); const s0 = { ...el };
    let moved = false; const thr = 6 / z; const tg = this.targets(this.sel);
    const wasSel = dom.classList.contains('sel'); if (!wasSel || this.sel.size !== $$('.el.sel', this.paperEl).length) { this.renderCanvas(); this.renderProps(); dom = $(`.el[data-id="${id}"]`, this.paperEl); }
    if (el.locked && !hd && this.panId !== id) return;
    dom.setPointerCapture?.(e.pointerId);
    const rad = (el.rot || 0) * Math.PI / 180;
    const move = ev => {
      const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z; if (!moved && Math.hypot(dx, dy) * z < 3) return; if (!moved) { moved = true; this.snap(); }
      if (this.panId === id && !hd) { // pan photo inside frame
        const rec = Photos.get(el.photo); if (!rec) return; const a = CanvasEngine.imgArea(el); const g = CanvasEngine.geom({ ...el, px: 0, py: 0 }, a.w, a.h, rec.width, rec.height);
        const lx = dx * Math.cos(-rad) - dy * Math.sin(-rad), ly = dx * Math.sin(-rad) + dy * Math.cos(-rad);
        const ox = (g.dw - a.w) / 2, oy = (g.dh - a.h) / 2; el.px = clamp(s0.px + (ox ? lx / ox : 0), -1, 1); el.py = clamp(s0.py + (oy ? ly / oy : 0), -1, 1); this.liveUpdate(el); return;
      }
      if (hd === 'rot') { const r = this.paperEl.getBoundingClientRect(); const cx = r.left + (s0.x + s0.w / 2) * z, cy = r.top + (s0.y + s0.h / 2) * z; let ang = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90; if (ev.shiftKey) ang = Math.round(ang / 15) * 15; else { const n = Math.round(ang / 45) * 45; if (Math.abs(n - ang) < 4) ang = n; } el.rot = round(((ang % 360) + 360) % 360, 1); if (el.rot > 180) el.rot -= 360; this.liveUpdate(el); return; }
      if (hd) { this.resize(el, s0, hd, dx, dy, ev.shiftKey, tg, thr); this.liveUpdate(el); return; }
      // move selection
      const sels = this.selEls().filter(x => !x.locked); if (!sels.length) return;
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity; sels.forEach(x => { const s = start.get(x.id); bx0 = Math.min(bx0, s.x + dx); by0 = Math.min(by0, s.y + dy); bx1 = Math.max(bx1, s.x + s.w + dx); by1 = Math.max(by1, s.y + s.h + dy); });
      let ddx = dx, ddy = dy, gx = null, gy = null;
      if (!ev.altKey) {
        const sxv = this.snapVal([bx0, (bx0 + bx1) / 2, bx1], tg.xs, thr), syv = this.snapVal([by0, (by0 + by1) / 2, by1], tg.ys, thr);
        if (sxv) { ddx += sxv.d; gx = sxv.at; } else if (this.doc.paper.snap && this.doc.paper.grid > 0) { const s = start.get(sels[0].id); ddx = Math.round((s.x + dx) / this.doc.paper.grid) * this.doc.paper.grid - s.x; }
        if (syv) { ddy += syv.d; gy = syv.at; } else if (this.doc.paper.snap && this.doc.paper.grid > 0) { const s = start.get(sels[0].id); ddy = Math.round((s.y + dy) / this.doc.paper.grid) * this.doc.paper.grid - s.y; }
      }
      sels.forEach(x => { const s = start.get(x.id); x.x = round(s.x + ddx, 2); x.y = round(s.y + ddy, 2); this.liveUpdate(x); });
      this.showGuides(gx, gy);
    };
    const up = () => { dom.removeEventListener('pointermove', move); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', up); this.showGuides(); if (moved) this.changed(); };
    dom.addEventListener('pointermove', move); dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  },
  resize(el, s0, hd, dx, dy, keep, tg, thr) {
    const rad = (s0.rot || 0) * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos; // pointer delta in element frame
    let l = -s0.w / 2, r = s0.w / 2, tp = -s0.h / 2, b = s0.h / 2;
    if (hd.includes('w')) l += lx; if (hd.includes('e')) r += lx; if (hd.includes('n')) tp += ly; if (hd.includes('s')) b += ly;
    if (!s0.rot) { // snap moving edges
      const cx0 = s0.x + s0.w / 2, cy0 = s0.y + s0.h / 2;
      if (hd.includes('w')) { const s = this.snapVal([cx0 + l], tg.xs, thr); if (s) l += s.d; } if (hd.includes('e')) { const s = this.snapVal([cx0 + r], tg.xs, thr); if (s) r += s.d; }
      if (hd.includes('n')) { const s = this.snapVal([cy0 + tp], tg.ys, thr); if (s) tp += s.d; } if (hd.includes('s')) { const s = this.snapVal([cy0 + b], tg.ys, thr); if (s) b += s.d; }
    }
    let w = Math.max(2, r - l), hh = Math.max(2, b - tp);
    if (keep && hd.length === 2) { const ar = s0.w / s0.h; if (w / hh > ar) hh = w / ar; else w = hh * ar; if (hd.includes('w')) l = r - w; else r = l + w; if (hd.includes('n')) tp = b - hh; else b = tp + hh; }
    if (hd === 'n' || hd === 's') { if (hd === 'n') tp = b - hh; else b = tp + hh; } if (hd === 'e' || hd === 'w') { if (hd === 'w') l = r - w; else r = l + w; }
    const mcx = (l + r) / 2, mcy = (tp + b) / 2; const wcx = s0.x + s0.w / 2 + mcx * cos - mcy * sin, wcy = s0.y + s0.h / 2 + mcx * sin + mcy * cos;
    el.w = round(w, 2); el.h = round(hh, 2); el.x = round(wcx - w / 2, 2); el.y = round(wcy - hh / 2, 2);
  },
  liveUpdate(el) {
    const old = $(`.el[data-id="${el.id}"]`, this.paperEl); if (!old) return; const nd = this.elDom(el);
    // keep pointer capture on the old node: copy styles/children instead of replacing
    old.style.cssText = nd.style.cssText; old.className = nd.className; old.replaceChildren(...nd.childNodes);
    this.propsLive?.(el);
  },
  /* ---------- drop / place ---------- */
  async onDrop(e) {
    e.preventDefault(); $$('.el.dropover', this.el).forEach(x => x.classList.remove('dropover'));
    let id = e.dataTransfer.getData('text/x-photo'); const target = e.target.closest('.el[data-type="image"]');
    if (!id && e.dataTransfer.files?.length) { const r = await PhotoImporter.fromDataTransfer(e.dataTransfer); if (!r.length) return; this.doc.meta.tray.push(...r.map(p => p.id)); this.renderTray(); id = r[0].id; }
    if (!id) return;
    if (target && target.dataset.id !== '__bg') { const el = this.find(target.dataset.id); if (el && !el.locked) { this.snap(); el.photo = id; el.px = el.py = 0; el.zoom = 1; this.sel.clear(); this.sel.add(el.id); this.changed(); this.renderTray(); return; } }
    const r = this.paperEl.getBoundingClientRect(); const x = (e.clientX - r.left) / this.zoom, y = (e.clientY - r.top) / this.zoom; this.addPhotoAt(id, x, y);
  },
  defaultSize(id) { const rec = Photos.get(id); const A = DocModel.printable(this.doc.paper); const ar = rec ? rec.width / rec.height : 1.5; let w = A.w * 0.45, hh = w / ar; if (hh > A.h * 0.45) { hh = A.h * 0.45; w = hh * ar; } return { w: round(w, 1), h: round(hh, 1) }; },
  addPhotoAt(id, cx, cy) { this.snap(); const s = this.defaultSize(id); const el = DocModel.image(id, round(cx - s.w / 2, 1), round(cy - s.h / 2, 1), s.w, s.h); this.els().push(el); this.sel.clear(); this.sel.add(el.id); if (!this.doc.meta.tray.includes(id)) this.doc.meta.tray.push(id); this.changed(); this.renderTray(); },
  placePhoto(id, forceNew) {
    const s = this.selEls(); const tgt = !forceNew && (s.length === 1 && s[0].type === 'image' ? s[0] : this.els().find(e => e.type === 'image' && !e.photo));
    if (tgt && !tgt.locked) { this.snap(); tgt.photo = id; tgt.px = tgt.py = 0; tgt.zoom = 1; this.sel.clear(); this.sel.add(tgt.id); this.changed(); this.renderTray(); return; }
    const p = this.doc.paper; this.addPhotoAt(id, p.w / 2, p.h / 2);
  },
  async replacePhoto(el) { const ids = await pickPhotos({ multi: false, title: t('Replace photo') }); if (ids?.[0]) { this.snap(); el.photo = ids[0]; el.px = el.py = 0; el.zoom = 1; if (!this.doc.meta.tray.includes(ids[0])) this.doc.meta.tray.push(ids[0]); this.changed(); this.renderTray(); } },
  /* ---------- actions ---------- */
  action(a, ev) {
    const sels = this.selEls(); const p = this.doc.paper;
    const needSel = () => { if (!sels.length) { UI.toast(t('Select an item first')); return false; } return true; };
    switch (a) {
      case 'menu': return this.projectMenu(ev);
      case 'rename': return (async () => { const n = await UI.prompt(t('Rename project'), this.doc.name); if (n) { this.snap(); this.doc.name = n; $('.docname', this.el).textContent = n; App.setTitle(n); this.changed(true); } })();
      case 'undo': return this.undo(); case 'redo': return this.redo();
      case 'addPh': { this.snap(); const A = DocModel.printable(p); const el = DocModel.image(null, A.x + A.w * 0.25, A.y + A.h * 0.25, round(A.w * 0.5, 1), round(A.w * 0.5 * 2 / 3, 1)); this.els().push(el); this.sel = new Set([el.id]); this.rightTab = 'item'; return this.changed(); }
      case 'addText': { this.snap(); const el = DocModel.text(t('Double-click to edit text'), p.w * 0.15, p.h * 0.1, p.w * 0.7, 16, { size: 20 }); this.els().push(el); this.sel = new Set([el.id]); this.rightTab = 'item'; return this.changed(); }
      case 'addShape': return UI.ctx(ev.clientX, ev.clientY + 20, ['rect', 'ellipse', 'line', 'heart', 'star'].map(s => ({ label: t({ rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', heart: 'Heart', star: 'Star' }[s]), fn: () => { this.snap(); const el = DocModel.shape(s, p.w * 0.35, p.h * 0.35, s === 'line' ? p.w * 0.3 : 40, s === 'line' ? 2 : 40, { strokeW: s === 'line' ? 0.5 : 0, fill: s === 'heart' ? '#e11d48' : s === 'star' ? '#f59e0b' : '#f3d27a' }); this.els().push(el); this.sel = new Set([el.id]); this.rightTab = 'item'; this.changed(); } })));
      case 'addCal': { this.snap(); const A = DocModel.printable(p); const now = new Date(); const el = DocModel.calendar(now.getFullYear(), now.getMonth(), A.x, A.y + A.h * 0.5, A.w, A.h * 0.5); this.els().push(el); this.sel = new Set([el.id]); this.rightTab = 'item'; return this.changed(); }
      case 'dup': { if (!needSel()) return; this.snap(); const n = sels.map(e => ({ ...clone(e), id: uid('e'), x: e.x + 5, y: e.y + 5, locked: false })); this.els().push(...n); this.sel = new Set(n.map(e => e.id)); return this.changed(); }
      case 'del': { if (!needSel()) return; this.snap(); this.page.elements = this.els().filter(e => !this.sel.has(e.id) || e.locked); this.sel.clear(); this.renderTray(); return this.changed(); }
      case 'lock': { if (!needSel()) return; this.snap(); const v = !sels.every(e => e.locked); sels.forEach(e => e.locked = v); UI.toast(v ? t('Locked') : t('Unlocked')); return this.changed(); }
      case 'rot': { if (!needSel()) return; this.snap(); sels.forEach(e => { if (e.locked) return; const cx = e.x + e.w / 2, cy = e.y + e.h / 2; if (e.type === 'image' && !e.rot) { [e.w, e.h] = [e.h, e.w]; e.x = round(cx - e.w / 2, 2); e.y = round(cy - e.h / 2, 2); e.imgRot = ((e.imgRot || 0) + 90) % 360; } else e.rot = ((e.rot || 0) + 90) % 360; }); return this.changed(); }
      case 'front': if (!needSel()) return; this.snap(); this.page.elements = [...this.els().filter(e => !this.sel.has(e.id)), ...sels]; return this.changed();
      case 'back': if (!needSel()) return; this.snap(); this.page.elements = [...sels, ...this.els().filter(e => !this.sel.has(e.id))]; return this.changed();
      case 'alignL': case 'alignC': case 'alignR': case 'alignT': case 'alignM': case 'alignB': return this.align(a);
      case 'distH': case 'distV': return this.distribute(a === 'distH');
      case 'zin': return this.setZoom(this.zoom * 1.2); case 'zout': return this.setZoom(this.zoom / 1.2); case 'fit': return this.fitZoom(); case 'z100': return this.setZoom(96 / 25.4);
      case 'save': return this.save();
      case 'print': return PrintEngine.dialog(this.doc, this.pageIdx);
      case 'pdf': return this.pdfDialog();
      case 'img': return this.imageDialog();
      case 'props': return document.body.classList.toggle('propsopen');
    }
  },
  align(a) {
    const sels = this.selEls().filter(e => !e.locked); if (!sels.length) return UI.toast(t('Select an item first'));
    this.snap(); let box; if (sels.length === 1) box = DocModel.printable(this.doc.paper); else { const x0 = Math.min(...sels.map(e => e.x)), y0 = Math.min(...sels.map(e => e.y)), x1 = Math.max(...sels.map(e => e.x + e.w)), y1 = Math.max(...sels.map(e => e.y + e.h)); box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    sels.forEach(e => { if (a === 'alignL') e.x = box.x; if (a === 'alignC') e.x = box.x + (box.w - e.w) / 2; if (a === 'alignR') e.x = box.x + box.w - e.w; if (a === 'alignT') e.y = box.y; if (a === 'alignM') e.y = box.y + (box.h - e.h) / 2; if (a === 'alignB') e.y = box.y + box.h - e.h; e.x = round(e.x, 2); e.y = round(e.y, 2); });
    this.changed();
  },
  distribute(horiz) {
    let sels = this.selEls().filter(e => !e.locked); if (sels.length < 2) return UI.toast(t('Select at least two items (Shift+click)'));
    this.snap(); const k = horiz ? 'x' : 'y', s = horiz ? 'w' : 'h'; sels.sort((a, b) => a[k] - b[k]);
    if (sels.length === 2) { const A = DocModel.printable(this.doc.paper); const tot = sels[0][s] + sels[1][s]; const gap = ((horiz ? A.w : A.h) - tot) / 3; sels[0][k] = round((horiz ? A.x : A.y) + gap, 2); sels[1][k] = round(sels[0][k] + sels[0][s] + gap, 2); }
    else { const first = sels[0][k], last = sels[sels.length - 1][k] + sels[sels.length - 1][s]; const tot = sels.reduce((a, e) => a + e[s], 0); const gap = (last - first - tot) / (sels.length - 1); let pos = first; sels.forEach(e => { e[k] = round(pos, 2); pos += e[s] + gap; }); }
    this.changed();
  },
  pageAction(a) {
    const d = this.doc;
    if (a === 'prev') return this.goPage(this.pageIdx - 1); if (a === 'next') return this.goPage(this.pageIdx + 1);
    this.snap();
    if (a === 'add') { d.pages.splice(this.pageIdx + 1, 0, DocModel.newPage()); this.pageIdx++; }
    if (a === 'dupp') { const c = clone(this.page); c.id = uid('pg'); c.elements.forEach(e => e.id = uid('e')); d.pages.splice(this.pageIdx + 1, 0, c); this.pageIdx++; }
    if (a === 'delp') { if (d.pages.length === 1) { d.pages[0] = DocModel.newPage(); } else { d.pages.splice(this.pageIdx, 1); this.pageIdx = Math.min(this.pageIdx, d.pages.length - 1); } }
    if (a === 'left' && this.pageIdx > 0) { const [p] = d.pages.splice(this.pageIdx, 1); d.pages.splice(--this.pageIdx, 0, p); }
    if (a === 'right' && this.pageIdx < d.pages.length - 1) { const [p] = d.pages.splice(this.pageIdx, 1); d.pages.splice(++this.pageIdx, 0, p); }
    this.sel.clear(); this.renderPageThumbs(); this.changed();
  },
  ctxMenu(x, y) {
    const sels = this.selEls(); const e = sels[0]; const items = [];
    if (sels.length === 1 && e.type === 'image') { items.push({ label: t('Replace photo'), icon: 'image', fn: () => this.replacePhoto(e) }); if (e.photo) items.push({ label: t('Reposition photo in frame'), icon: 'fit', fn: () => { this.panId = e.id; this.renderCanvas(); } }, { label: e.fit === 'contain' ? t('Fill frame (crop)') : t('Fit whole photo'), icon: 'crop', fn: () => { this.snap(); e.fit = e.fit === 'contain' ? 'cover' : 'contain'; this.changed(); } }, { label: t('Edit photo'), icon: 'sliders', fn: () => App.go('editor', { id: e.photo }) }); items.push('-'); }
    items.push({ label: t('Duplicate'), icon: 'copy', fn: () => this.action('dup') }, { label: t('Rotate 90°'), icon: 'rotate', fn: () => this.action('rot') }, { label: e?.locked ? t('Unlock') : t('Lock position'), icon: e?.locked ? 'unlock' : 'lock', fn: () => this.action('lock') }, { label: t('Bring to front'), icon: 'front', fn: () => this.action('front') }, { label: t('Send to back'), icon: 'back', fn: () => this.action('back') }, '-', { label: t('Delete'), icon: 'trash', fn: () => this.action('del') });
    UI.ctx(x, y, items);
  },
  projectMenu(ev) {
    const r = ev.currentTarget.getBoundingClientRect();
    UI.ctx(r.left, r.bottom + 4, [
      { label: t('New print layout'), icon: 'plus', fn: async () => { await this.open(DocModel.newDoc('print'), true); } },
      { label: t('Open project…'), icon: 'folder', fn: () => App.go('projects') },
      { label: t('Save'), icon: 'save', fn: () => this.save() },
      { label: t('Save as copy'), icon: 'copy', fn: async () => { await this.save(true); const c = ProjectManager.duplicateDoc(this.doc); await ProjectManager.save(c); await this.open(c); UI.toast(t('Copy created'), 'ok'); } },
      { label: t('Save as template'), icon: 'template', fn: () => TemplateManager.saveFromDoc(this.doc) },
      { label: t('Export project file (.json)'), icon: 'download', fn: () => ProjectManager.exportDoc(this.doc) },
      { label: t('Resize design…'), icon: 'fit', fn: () => this.resizeDialog() },
      { label: t('Print as large poster (several sheets)'), icon: 'grid', fn: () => PosterTiler.fromDesign(this.doc, this.pageIdx) },
      { label: t('Print calibration page'), icon: 'printer', fn: () => PrintEngine.dialog(PrintEngine.calibrationDoc()) }
    ]);
  },
  async pdfDialog() {
    let o = null;
    await UI.modal({ title: t('Export PDF'), body: `<div class="form"><label>${esc(t('Pages'))}</label><select data-k="which">${UI.selectOptions([['all', t('All pages')], ['current', t('Current page')], ['range', t('Page range')]], 'all')}</select><label>${esc(t('Page range'))}</label><input type="text" data-k="range" placeholder="1-3,5"><label>${esc(t('Resolution'))}</label><select data-k="dpi">${UI.selectOptions([[150, '150 DPI'], [200, '200 DPI'], [300, '300 DPI'], [600, '600 DPI']], this.doc.paper.dpi)}</select><label>${esc(t('JPEG quality'))}</label><select data-k="quality">${UI.selectOptions([[0.85, t('Good (smaller file)')], [0.93, t('High')], [0.98, t('Maximum')]], 0.93)}</select></div><p class="small muted">${esc(t('The PDF is created on this device without any online service. Pages are exactly {w} × {h} mm. Print it at 100% / Actual size.', { w: round(this.doc.paper.w, 1), h: round(this.doc.paper.h, 1) }))}</p>`, buttons: [{ label: t('Cancel') }, { label: t('Export PDF'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.value); } }] });
    if (o) PrintEngine.pdf(this.doc, { ...o, current: this.pageIdx, out: 'same', scaling: 'actual' });
  },
  /** Social media posts are shown on screens at their pixel size, so only warn below their own 150 DPI. */
  warnDpi() { return this.doc?.meta?.px ? Math.min(Settings.v.warnDpi, PX_DPI - 1) : Settings.v.warnDpi; },
  /** Scale every element to a new page size (e.g. turn a square post into a story or an A4 flyer). */
  async resizeDialog() {
    const d = this.doc; let o = null; const opts = [...PostMaker.SIZES.map(z => ['s:' + z[0], PostMaker.sizeLabel(z)]), ...PAPERS.filter(p => p.id !== 'custom').map(p => ['p:' + p.id, t(p.label)]), ['custom', t('Custom')]];
    await UI.modal({ title: t('Resize design'), body: `<div class="form"><label>${esc(t('New size'))}</label><select data-k="size">${UI.selectOptions(opts, 's:story')}</select><label>${esc(t('Custom size'))}</label><div class="row"><input type="number" data-k="w" value="${round(d.paper.w, 1)}" step="0.1" style="width:90px"> × <input type="number" data-k="h" value="${round(d.paper.h, 1)}" step="0.1" style="width:90px"> mm</div><label>${esc(t('Orientation'))}</label><select data-k="orient">${UI.selectOptions([['portrait', t('Portrait')], ['landscape', t('Landscape')]], d.paper.w > d.paper.h ? 'landscape' : 'portrait')}</select><label>${esc(t('Copy'))}</label><label class="chk"><input type="checkbox" data-k="copy" checked> ${esc(t('Create a resized copy (keep the original)'))}</label></div><p class="small muted">${esc(t('Positions and sizes are scaled to the new page; text sizes follow the smaller side. Photos keep filling their frames. Check the layout afterwards.'))}</p>`, buttons: [{ label: t('Cancel') }, { label: t('Resize'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value); } }] });
    if (!o) return;
    let W, H, preset = 'custom', px = null;
    if (o.size.startsWith('s:')) { const z = PostMaker.size(o.size.slice(2)); [W, H] = PostMaker.mm(z); if (z[4] === 'px') px = [z[2], z[3]]; }
    else if (o.size.startsWith('p:')) { const pp = paperById(o.size.slice(2)); preset = pp.id; W = pp.w; H = pp.h; if ((o.orient === 'landscape') !== (W > H)) [W, H] = [H, W]; }
    else { W = +o.w; H = +o.h; if (!(W > 1 && H > 1)) return; }
    if (o.copy) await this.save(true);
    const nd = o.copy ? ProjectManager.duplicateDoc(d) : d; if (!o.copy) this.snap();
    const sx = W / nd.paper.w, sy = H / nd.paper.h, sm = Math.min(sx, sy);
    nd.pages.forEach(pg => pg.elements.forEach(e => {
      const keep = e.type === 'shape' && ['ellipse', 'star', 'heart'].includes(e.shape); const cx = (e.x + e.w / 2) * sx, cy = (e.y + e.h / 2) * sy;
      const w = keep ? e.w * sm : e.w * sx, hh = keep ? e.h * sm : e.h * sy; e.x = round(cx - w / 2, 2); e.y = round(cy - hh / 2, 2); e.w = round(w, 2); e.h = round(hh, 2);
      if (e.type === 'text') e.size = Math.max(4, Math.round(e.size * sm));
      if (e.type === 'image') { e.border = round((e.border || 0) * sm, 2); e.radius = round((e.radius || 0) * sm, 2); if (e.capSize) e.capSize = Math.max(4, Math.round(e.capSize * sm)); }
      if (e.type === 'shape') { e.strokeW = round((e.strokeW || 0) * sm, 2); e.radius = round((e.radius || 0) * sm, 2); }
    }));
    nd.paper.preset = preset; nd.paper.w = round(W, 4); nd.paper.h = round(H, 4); nd.paper.orientation = W > H ? 'landscape' : 'portrait';
    if (px) { nd.meta.px = px; nd.paper.dpi = PX_DPI; } else delete nd.meta.px;
    if (o.copy) { nd.name = d.name.replace(/ · .*$/, '') + ' · ' + round(W, 1) + '×' + round(H, 1); await ProjectManager.save(nd); await this.open(nd); UI.toast(t('Resized copy created'), 'ok'); }
    else { this.renderAll(); this.fitZoom(); this.changed(); }
  },
  async imageDialog() {
    let o = null; const px = this.doc.meta.px;
    await UI.modal({ title: t('Export page as image'), onOpen: b => { const sel = $('[data-k="dpi"]', b), out = $('[data-pxinfo]', b); const upd = () => { const k = +sel.value / MM_PER_IN; out.textContent = `${t('Image size')}: ${Math.round(this.doc.paper.w * k)} × ${Math.round(this.doc.paper.h * k)} px`; }; sel.addEventListener('change', upd); upd(); }, body: `<div class="form"><label>${esc(t('Format'))}</label><select data-k="fmt">${UI.selectOptions([['jpeg', 'JPEG'], ['png', 'PNG'], ['webp', 'WEBP']], 'jpeg')}</select><label>${esc(t('Resolution'))}</label><select data-k="dpi">${UI.selectOptions([[150, '150 DPI'], [200, '200 DPI'], [300, '300 DPI'], [600, '600 DPI']], this.doc.paper.dpi)}</select></div><p class="small"><b data-pxinfo></b>${px ? ` · ${esc(t('social media size: use 150 DPI'))}` : ''}</p><p class="small muted">${esc(t('Exports page {n}. DPI is written into the file so other programs print it at the right size.', { n: this.pageIdx + 1 }))}</p>`, buttons: [{ label: t('Cancel') }, { label: t('Export'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.value); } }] });
    if (o) PrintEngine.exportImage(this.doc, this.pageIdx, o.fmt, +o.dpi);
  },
  /* ---------- auto layout ---------- */
  layoutOpts() { return Object.assign({ mode: 'grid', n: 4, size: '100x150', cw: 100, ch: 150, rotate: true, fit: 'cover', autoRotate: true, captions: false, gap: this.doc.paper.gutter, source: 'tray', pattern: 'hero-2', repeat: false, scope: 'all' }, this.doc.meta.layout || {}); },
  applyLayout(o, silent) {
    const d = this.doc; d.meta.layout = { ...o }; delete d.meta.layout.one;
    let ids;
    if (o.source === 'page') ids = this.els().filter(e => e.type === 'image' && e.photo).map(e => e.photo);
    else if (o.source === 'one') ids = [o.one || this.selEls().find(e => e.photo)?.photo || d.meta.tray[0]].filter(Boolean);
    else ids = d.meta.tray.filter(id => Photos.get(id) && !Photos.get(id).deleted);
    if (o.source === 'one') o = { ...o, repeat: true };
    const pages = LayoutEngine.arrange(d, ids, o); if (!pages) return;
    this.snap();
    const keep = el => el.type !== 'image'; // keep text / shapes on rebuilt pages
    if (o.source === 'page' || o.source === 'one') { const others = this.els().filter(keep); this.page.elements = [...pages[0], ...others]; if (pages.length > 1) d.pages.splice(this.pageIdx + 1, 0, ...pages.slice(1).map(els => ({ ...DocModel.newPage(), elements: els }))); }
    else { const keepEls = d.pages[0]?.elements.filter(keep) || []; d.pages = pages.map((els, i) => ({ ...DocModel.newPage(), bg: d.pages[i]?.bg || null, elements: i === 0 ? [...els, ...keepEls] : els })); this.pageIdx = 0; }
    this.sel.clear(); this.renderPageThumbs(); this.renderTray(); this.changed();
    if (!silent) UI.toast(t('{c} photos per page · {p} pages. Undo (Ctrl+Z) to revert.', { c: pages[0].length, p: pages.length }), 'ok', 4500);
  },
  /* ---------- properties panel ---------- */
  renderProps() {
    const box = $('.props', this.el); if (!box) return; this.propsLive = null;
    $$('[data-rt]', this.el).forEach(b => b.classList.toggle('on', b.dataset.rt === this.rightTab));
    if (this.rightTab === 'paper') this.propsPaper(box); else if (this.rightTab === 'layout') this.propsLayout(box); else this.propsItem(box);
  },
  bindFields(box, getObj, opts = {}) {
    $$('[data-p]', box).forEach(inp => {
      const ev = inp.type === 'range' || inp.tagName === 'TEXTAREA' || inp.type === 'text' || inp.type === 'color' ? 'input' : 'change'; let snapped = false;
      inp.addEventListener(ev, () => {
        const objs = [].concat(getObj()); if (!objs.length) return; if (!snapped) { this.snap(); snapped = true; setTimeout(() => snapped = false, 800); }
        const key = inp.dataset.p; let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' || inp.type === 'range' || inp.dataset.num ? parseFloat(inp.value) : inp.value;
        if (typeof v === 'number' && isNaN(v)) return;
        objs.forEach(o => { const path = key.split('.'); let tgt = o; while (path.length > 1) tgt = tgt[path.shift()]; tgt[path[0]] = v; });
        const out = inp.parentElement.querySelector('output'); if (out) out.textContent = inp.value;
        opts.after ? opts.after(key, v) : null;
        this.changed(true); this.renderCanvas(); if (opts.rerender?.includes(key)) this.renderProps();
      });
    });
  },
  propsPaper(box) {
    const p = this.doc.paper; const A = DocModel.printable(p);
    box.innerHTML = `
      <h4>${esc(t('Paper size'))}</h4>
      <div class="pf"><label>${esc(t('Size'))}</label><select data-pp="preset">${PAPERS.map(x => `<option value="${x.id}" ${p.preset === x.id ? 'selected' : ''}>${esc(t(x.label))}</option>`).join('')}</select></div>
      <div class="pf"><label>${esc(t('Width × height'))}</label><div class="pf2"><div class="u"><input type="number" step="0.1" min="20" data-pp="w" value="${round(p.w, 2)}"><span>mm</span></div><div class="u"><input type="number" step="0.1" min="20" data-pp="h" value="${round(p.h, 2)}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Orientation'))}</label><div class="row"><button class="btn sm ${p.orientation === 'portrait' ? 'on' : ''}" data-or="portrait">${esc(t('Portrait'))}</button><button class="btn sm ${p.orientation === 'landscape' ? 'on' : ''}" data-or="landscape">${esc(t('Landscape'))}</button></div></div>
      <div class="pf"><label>${esc(t('Paper type'))}</label><select data-p="type">${PAPER_TYPES.map(x => `<option value="${esc(x)}" ${p.type === x ? 'selected' : ''}>${esc(t(x))}</option>`).join('')}</select></div>
      <div class="small muted" style="margin-bottom:6px">${esc(t('Paper type and quality are applied in the printer driver; this setting is a reminder shown in the print dialog.'))}</div>
      <h4>${esc(t('Margins & bleed'))}</h4>
      <label class="chk" style="margin-bottom:6px"><input type="checkbox" data-p="borderless" ${p.borderless ? 'checked' : ''}> ${esc(t('Borderless (no margins)'))}</label>
      <div class="pf"><label>${esc(t('Top / bottom'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-p="margins.t" value="${p.margins.t}"><span>mm</span></div><div class="u"><input type="number" step="0.5" min="0" data-p="margins.b" value="${p.margins.b}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Left / right'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-p="margins.l" value="${p.margins.l}"><span>mm</span></div><div class="u"><input type="number" step="0.5" min="0" data-p="margins.r" value="${p.margins.r}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Bleed'))}</label><div class="u pf2"><div class="u"><input type="number" step="0.5" min="0" max="10" data-p="bleed" value="${p.bleed}"><span>mm</span></div></div></div>
      <div class="small muted">${esc(t('Bleed enlarges photos that touch the paper edge by this amount in the output, so small printer misalignment does not leave white edges.'))}</div>
      <div class="pf" style="margin-top:6px"><label>${esc(t('Printable area'))}</label><span class="small">${round(A.w, 1)} × ${round(A.h, 1)} mm</span></div>
      ${!p.borderless && Math.min(p.margins.t, p.margins.b, p.margins.l, p.margins.r) < 3 ? `<div class="note warn small">${esc(t('Most printers cannot print closer than about 3–5 mm to the edge unless borderless printing is enabled in the driver.'))}</div>` : ''}
      <h4>${esc(t('Spacing & guides'))}</h4>
      <div class="pf"><label>${esc(t('Gutter'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-p="gutter" value="${p.gutter}"><span>mm</span></div></div></div>
      <label class="chk"><input type="checkbox" data-p="cropMarks" ${p.cropMarks ? 'checked' : ''}> ${esc(t('Crop marks'))}</label><br>
      <label class="chk"><input type="checkbox" data-p="cutGuides" ${p.cutGuides ? 'checked' : ''}> ${esc(t('Cutting guides (dashed lines)'))}</label><br>
      <label class="chk"><input type="checkbox" data-p="snap" ${p.snap ? 'checked' : ''}> ${esc(t('Snap to grid'))}</label> <label class="chk"><input type="checkbox" data-p="showGrid" ${p.showGrid ? 'checked' : ''}> ${esc(t('Show grid'))}</label>
      <div class="pf" style="margin-top:6px"><label>${esc(t('Grid size'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-p="grid" value="${p.grid}"><span>mm</span></div></div></div>
      <h4>${esc(t('Appearance & output'))}</h4>
      <div class="pf"><label>${esc(t('Background'))}</label><div class="row"><input type="color" data-p="bg" value="${p.bg}"><button class="btn sm" data-pbg>${esc(t('This page only'))}</button></div></div>
      <div class="pf"><label>${esc(t('Resolution'))}</label><select data-p="dpi" data-num="1">${UI.selectOptions([[150, '150 DPI'], [200, '200 DPI'], [300, '300 DPI'], [600, '600 DPI']], p.dpi)}</select></div>
      <div class="small muted">${esc(t('Output resolution used for printing and PDF. 300 DPI is standard for photo prints.'))}</div>`;
    this.bindFields(box, () => this.doc.paper, { rerender: ['borderless', 'margins.t', 'margins.b', 'margins.l', 'margins.r'] });
    $('[data-pp="preset"]', box).onchange = e => { this.snap(); const id = e.target.value; if (id !== 'custom') { DocModel.setPaper(this.doc, id, p.orientation); } else p.preset = 'custom'; this.changed(true); this.renderCanvas(); this.fitZoom(); this.renderProps(); };
    $$('[data-pp="w"],[data-pp="h"]', box).forEach(i => i.onchange = () => { const w = +$('[data-pp="w"]', box).value, hh = +$('[data-pp="h"]', box).value; if (w < 10 || hh < 10 || w > 2000 || hh > 2000) return UI.toast(t('Size must be between 10 and 2000 mm'), 'bad'); this.snap(); p.preset = 'custom'; p.w = w; p.h = hh; p.orientation = w > hh ? 'landscape' : 'portrait'; this.changed(true); this.renderCanvas(); this.fitZoom(); this.renderProps(); });
    $$('[data-or]', box).forEach(b => b.onclick = () => { if (p.orientation === b.dataset.or) return; this.snap(); p.orientation = b.dataset.or; if ((p.orientation === 'landscape') !== (p.w > p.h)) [p.w, p.h] = [p.h, p.w]; this.changed(true); this.renderCanvas(); this.fitZoom(); this.renderProps(); });
    $('[data-pbg]', box).onclick = () => { this.rightTab = 'item'; this.sel.clear(); this.renderCanvas(); this.renderProps(); };
  },
  propsLayout(box) {
    const o = this.layoutOpts(); const tray = this.doc.meta.tray.filter(id => Photos.get(id)).length;
    const gridIcon = (c, r) => `<svg viewBox="0 0 34 40"><rect x="1" y="1" width="32" height="38" fill="none" stroke="currentColor" stroke-width="1.2"/>${Array.from({ length: c * r }, (_, i) => `<rect x="${3 + (i % c) * (30 / c)}" y="${3 + Math.floor(i / c) * (36 / r)}" width="${30 / c - 2}" height="${36 / r - 2}" fill="currentColor" opacity=".35"/>`).join('')}</svg>`;
    const grids = [[1, 1, 1], [2, 1, 2], [4, 2, 2], [6, 2, 3], [8, 2, 4], [9, 3, 3], [10, 2, 5], [12, 3, 4], [16, 4, 4]];
    const mixIcon = k => `<svg viewBox="0 0 34 40"><rect x="1" y="1" width="32" height="38" fill="none" stroke="currentColor" stroke-width="1.2"/>${LayoutEngine.MIXED[k].map(([x, y, w, hh]) => `<rect x="${3 + x * 28 + 0.6}" y="${3 + y * 34 + 0.6}" width="${w * 28 - 1.2}" height="${hh * 34 - 1.2}" fill="currentColor" opacity=".35"/>`).join('')}</svg>`;
    box.innerHTML = `
      <h4>${esc(t('Photos to arrange'))}</h4>
      <select data-lo="source" style="width:100%">${UI.selectOptions([['tray', t('All project photos') + ` (${tray})`], ['page', t('Photos on this page')], ['one', t('Repeat one photo (selected or first)')]], o.source)}</select>
      <h4>${esc(t('Photos per page'))}</h4>
      <div class="layout-grid">${grids.map(([n, c, r]) => `<button data-grid="${n}">${gridIcon(c, r)}${n}</button>`).join('')}</div>
      <div class="row" style="margin-top:6px"><label class="small muted">${esc(t('Custom number'))}</label><input type="number" min="1" max="100" data-lo="n" value="${o.n}" style="width:70px"><button class="btn sm" data-apply="grid">${esc(t('Apply'))}</button></div>
      <h4>${esc(t('Fixed photo size (maximum fit)'))}</h4>
      <select data-lo="size" style="width:100%">${LayoutEngine.SIZES.map(([id, label]) => `<option value="${id}" ${o.size === id ? 'selected' : ''}>${esc(t(label))}</option>`).join('')}<option value="custom" ${o.size === 'custom' ? 'selected' : ''}>${esc(t('Custom'))}</option></select>
      <div class="pf2" style="margin-top:6px"><div class="u"><input type="number" step="0.1" data-lo="cw" value="${o.cw}"><span>mm</span></div><div class="u"><input type="number" step="0.1" data-lo="ch" value="${o.ch}"><span>mm</span></div></div>
      <label class="chk small" style="margin-top:6px"><input type="checkbox" data-lo="rotate" ${o.rotate ? 'checked' : ''}> ${esc(t('Rotate to fit more'))}</label>
      <div class="row" style="margin-top:6px"><span class="small" data-fitcount></span><span class="grow"></span><button class="btn sm primary" data-apply="fixed">${esc(t('Fill page'))}</button></div>
      <h4>${esc(t('Mixed sizes'))}</h4>
      <div class="layout-grid">${Object.keys(LayoutEngine.MIXED).map(k => `<button data-mix="${k}">${mixIcon(k)}${LayoutEngine.MIXED[k].length}</button>`).join('')}</div>
      <h4>${esc(t('Options'))}</h4>
      <div class="pf"><label>${esc(t('Gap'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-lo="gap" value="${o.gap}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Photo fit'))}</label><select data-lo="fit">${UI.selectOptions([['cover', t('Fill frame (crop)')], ['contain', t('Whole photo (no crop)')]], o.fit)}</select></div>
      <label class="chk small"><input type="checkbox" data-lo="autoRotate" ${o.autoRotate ? 'checked' : ''}> ${esc(t('Auto-rotate photos to match frames'))}</label><br>
      <label class="chk small"><input type="checkbox" data-lo="captions" ${o.captions ? 'checked' : ''}> ${esc(t('Add file name captions'))}</label><br>
      <label class="chk small"><input type="checkbox" data-lo="repeat" ${o.repeat ? 'checked' : ''}> ${esc(t('Fill each page with copies of one photo'))}</label>
      <p class="small muted">${esc(t('Layouts respect the margins and gap. Manual positioning: drag photos from the tray onto the paper.'))}</p>`;
    const read = () => { const r = { ...o }; $$('[data-lo]', box).forEach(i => r[i.dataset.lo] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value); return r; };
    const upd = () => { const r = read(); if (r.size !== 'custom') { const s = LayoutEngine.SIZES.find(x => x[0] === r.size); if (s) { $('[data-lo="cw"]', box).value = s[2]; $('[data-lo="ch"]', box).value = s[3]; } } const r2 = read(); const cells = LayoutEngine.maxFit(DocModel.printable(this.doc.paper), r2.cw, r2.ch, r2.gap, r2.rotate); $('[data-fitcount]', box).textContent = t('{n} fit on this paper', { n: cells.length }); this.doc.meta.layout = { ...r2 }; };
    $$('[data-lo]', box).forEach(i => i.addEventListener('change', upd)); $('[data-lo="cw"]', box).addEventListener('input', () => { $('[data-lo="size"]', box).value = 'custom'; }); $('[data-lo="ch"]', box).addEventListener('input', () => { $('[data-lo="size"]', box).value = 'custom'; });
    upd();
    $$('[data-grid]', box).forEach(b => b.onclick = () => { $('[data-lo="n"]', box).value = b.dataset.grid; this.applyLayout({ ...read(), mode: 'grid', n: +b.dataset.grid }); });
    $('[data-apply="grid"]', box).onclick = () => this.applyLayout({ ...read(), mode: 'grid' });
    $('[data-apply="fixed"]', box).onclick = () => this.applyLayout({ ...read(), mode: 'fixed' });
    $$('[data-mix]', box).forEach(b => b.onclick = () => this.applyLayout({ ...read(), mode: 'mixed', pattern: b.dataset.mix }));
  },
  propsItem(box) {
    const sels = this.selEls(); const pg = this.page;
    if (!sels.length) {
      box.innerHTML = `<h4>${esc(t('Page'))} ${this.pageIdx + 1}</h4>
        <div class="pf"><label>${esc(t('Page colour'))}</label><div class="row"><input type="color" data-pg-bg value="${pg.bg || this.doc.paper.bg}"><button class="btn sm" data-pg-bgr>${esc(t('Use paper colour'))}</button></div></div>
        <div class="pf"><label>${esc(t('Background photo'))}</label><div class="row"><button class="btn sm" data-pg-bgp>${esc(pg.bgPhoto ? t('Change') : t('Choose'))}</button>${pg.bgPhoto ? `<button class="btn sm" data-pg-bgx>${esc(t('Remove'))}</button>` : ''}</div></div>
        ${pg.bgPhoto ? `<div class="slider-row"><label>${esc(t('Opacity'))}</label><input type="range" min="0.05" max="1" step="0.05" data-pg-bgo value="${pg.bgOpacity ?? 1}"><output>${pg.bgOpacity ?? 1}</output></div>` : ''}
        <h4>${esc(t('Add'))}</h4><div class="row"><button class="btn sm" data-q="addPh">${icon('image')}${esc(t('Photo frame'))}</button><button class="btn sm" data-q="addText">${icon('text')}${esc(t('Text'))}</button><button class="btn sm" data-q="addCal">${icon('calendar')}${esc(t('Calendar'))}</button></div>
        <p class="small muted">${esc(t('Select an item on the paper to edit its size, position and style. Shift+click selects several items.'))}</p>
        <h4>${esc(t('Keyboard shortcuts'))}</h4><div class="small muted">Ctrl+Z / Ctrl+Y · Del · Ctrl+D · Ctrl+C / Ctrl+V · ${esc(t('Arrows move 1 mm (Shift 10 mm)'))} · Ctrl+S · Ctrl+P · Ctrl+A · PgUp/PgDn · R ${esc(t('rotate'))} · Alt+${esc(t('drag disables snapping'))}</div>`;
      $('[data-pg-bg]', box).oninput = e => { pg.bg = e.target.value; this.changed(true); this.renderCanvas(); };
      $('[data-pg-bgr]', box).onclick = () => { this.snap(); pg.bg = null; this.changed(); };
      $('[data-pg-bgp]', box).onclick = async () => { const ids = await pickPhotos({ multi: false, title: t('Background photo') }); if (ids) { this.snap(); pg.bgPhoto = ids[0]; this.changed(); } };
      $('[data-pg-bgx]', box) && ($('[data-pg-bgx]', box).onclick = () => { this.snap(); pg.bgPhoto = null; this.changed(); });
      $('[data-pg-bgo]', box) && ($('[data-pg-bgo]', box).oninput = e => { pg.bgOpacity = +e.target.value; this.changed(true); this.renderCanvas(); });
      $$('[data-q]', box).forEach(b => b.onclick = () => this.action(b.dataset.q));
      return;
    }
    if (sels.length > 1) {
      box.innerHTML = `<h4>${esc(t('{n} items selected', { n: sels.length }))}</h4><div class="row">${['alignL', 'alignC', 'alignR', 'alignT', 'alignM', 'alignB', 'distH', 'distV'].map(a => `<button class="btn icon" data-q="${a}">${icon(a)}</button>`).join('')}</div>
      <h4>${esc(t('Same size'))}</h4><div class="row"><button class="btn sm" data-same="w">${esc(t('Same width'))}</button><button class="btn sm" data-same="h">${esc(t('Same height'))}</button><button class="btn sm" data-same="wh">${esc(t('Same size'))}</button></div>
      <h4>${esc(t('Style for all'))}</h4>
      <div class="pf"><label>${esc(t('Border'))}</label><div class="row"><input type="number" step="0.5" min="0" data-p="border" value="${sels[0].border || 0}" style="width:70px"> mm <input type="color" data-p="borderColor" value="${sels[0].borderColor || '#ffffff'}"></div></div>
      <div class="pf"><label>${esc(t('Corner radius'))}</label><div class="row"><input type="number" step="0.5" min="0" data-p="radius" value="${sels[0].radius || 0}" style="width:70px"> mm</div></div>
      <label class="chk"><input type="checkbox" data-p="shadow" ${sels[0].shadow ? 'checked' : ''}> ${esc(t('Shadow'))}</label>
      <div class="row" style="margin-top:10px"><button class="btn sm" data-q="dup">${icon('copy')}${esc(t('Duplicate'))}</button><button class="btn sm" data-q="lock">${icon('lock')}${esc(t('Lock'))}</button><button class="btn sm danger" data-q="del">${icon('trash')}${esc(t('Delete'))}</button></div>`;
      $$('[data-q]', box).forEach(b => b.onclick = () => this.action(b.dataset.q));
      $$('[data-same]', box).forEach(b => b.onclick = () => { this.snap(); const f = sels[0]; sels.forEach(e => { if (b.dataset.same.includes('w')) e.w = f.w; if (b.dataset.same.includes('h')) e.h = f.h; }); this.changed(); });
      this.bindFields(box, () => this.selEls().filter(e => e.type === 'image'));
      return;
    }
    const e = sels[0]; const rec = e.photo && Photos.get(e.photo);
    let html = `<h4>${esc(t({ image: 'Photo', text: 'Text', shape: 'Shape', calendar: 'Calendar' }[e.type]))} ${e.locked ? `<span class="badge">${esc(t('Locked'))}</span>` : ''}</h4>
      <div class="pf"><label>X / Y</label><div class="pf2"><div class="u"><input type="number" step="0.1" data-p="x" value="${round(e.x, 2)}"><span>mm</span></div><div class="u"><input type="number" step="0.1" data-p="y" value="${round(e.y, 2)}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Width × height'))}</label><div class="pf2"><div class="u"><input type="number" step="0.1" min="1" data-p="w" value="${round(e.w, 2)}"><span>mm</span></div><div class="u"><input type="number" step="0.1" min="1" data-p="h" value="${round(e.h, 2)}"><span>mm</span></div></div></div>
      <div class="pf"><label>${esc(t('Rotation'))}</label><div class="row"><input type="number" step="1" data-p="rot" value="${e.rot || 0}" style="width:70px">° <button class="btn sm" data-q="rot">${icon('rotate')}90°</button></div></div>
      <div class="slider-row"><label>${esc(t('Opacity'))}</label><input type="range" min="0.05" max="1" step="0.05" data-p="opacity" value="${e.opacity ?? 1}"><output>${e.opacity ?? 1}</output></div>`;
    if (e.type === 'image') {
      const dpi = rec ? CanvasEngine.effDpi(e, rec) : null; const cls = dpi == null ? '' : dpi < Math.min(150, this.warnDpi()) ? 'bad' : dpi < this.warnDpi() ? 'warn' : 'ok';
      html += `<h4>${esc(t('Photo'))}</h4>
        <div class="row">${rec ? `<img src="${Img.thumb(rec)}" style="width:56px;height:56px;object-fit:cover;border-radius:6px">` : ''}<div class="col" style="gap:4px;min-width:0;flex:1"><span class="small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${rec ? esc(rec.name) : esc(t('Empty frame'))}</span>${rec ? `<span class="small muted">${rec.width}×${rec.height} px</span>` : ''}${dpi != null ? `<span class="badge ${cls}">${dpi} DPI ${dpi < 150 ? esc(t('low – may look blurry')) : dpi < Settings.v.warnDpi ? esc(t('acceptable')) : esc(t('good'))}</span>` : ''}</div></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" data-x="replace">${esc(t('Replace'))}</button>${rec ? `<button class="btn sm" data-x="edit">${icon('sliders')}${esc(t('Edit'))}</button><button class="btn sm" data-x="pan">${icon('fit')}${esc(t('Reposition'))}</button>` : ''}</div>
        <div class="pf" style="margin-top:8px"><label>${esc(t('Fit'))}</label><select data-p="fit">${UI.selectOptions([['cover', t('Fill frame (crop)')], ['contain', t('Whole photo (no crop)')]], e.fit)}</select></div>
        <div class="slider-row"><label>${esc(t('Zoom'))}</label><input type="range" min="0.5" max="4" step="0.01" data-p="zoom" value="${e.zoom || 1}"><output>${round(e.zoom || 1, 2)}</output></div>
        <div class="slider-row"><label>${esc(t('Pan X'))}</label><input type="range" min="-1" max="1" step="0.01" data-p="px" value="${e.px || 0}"><output>${round(e.px || 0, 2)}</output></div>
        <div class="slider-row"><label>${esc(t('Pan Y'))}</label><input type="range" min="-1" max="1" step="0.01" data-p="py" value="${e.py || 0}"><output>${round(e.py || 0, 2)}</output></div>
        <div class="row"><button class="btn sm" data-x="irot">${icon('rotate')}${esc(t('Rotate photo'))}</button><button class="btn sm" data-x="flip">${icon('flipH')}${esc(t('Flip'))}</button></div>
        <h4>${esc(t('Exact print size'))}</h4><div class="row"><select data-x="size" style="flex:1"><option value="">${esc(t('Choose size…'))}</option>${LayoutEngine.SIZES.map(([id, l, w, hh]) => `<option value="${w}x${hh}">${esc(t(l))}</option>`).join('')}</select></div>
        <h4>${esc(t('Border & corners'))}</h4>
        <div class="pf"><label>${esc(t('Border'))}</label><div class="row"><input type="number" step="0.5" min="0" data-p="border" value="${e.border || 0}" style="width:70px"> mm <input type="color" data-p="borderColor" value="${e.borderColor || '#ffffff'}"></div></div>
        <div class="pf"><label>${esc(t('Corner radius'))}</label><div class="row"><input type="number" step="0.5" min="0" data-p="radius" value="${e.radius || 0}" style="width:70px"> mm</div></div>
        <label class="chk"><input type="checkbox" data-p="shadow" ${e.shadow ? 'checked' : ''}> ${esc(t('Shadow'))}</label>
        <h4>${esc(t('Caption'))}</h4>
        <input type="text" data-p="caption" value="${esc(e.caption || '')}" placeholder="${esc(t('Caption or label'))}" style="width:100%" dir="auto">
        <div class="row" style="margin-top:6px"><input type="number" min="4" max="72" data-p="capSize" value="${e.capSize}" style="width:64px"> pt <input type="color" data-p="capColor" value="${e.capColor}"><label class="small muted">${esc(t('Band'))}</label><input type="color" data-p="capBg" value="${e.capBg || '#ffffff'}"></div>`;
    } else if (e.type === 'text') {
      html += `<h4>${esc(t('Text'))}</h4><textarea rows="3" data-p="text" dir="auto">${esc(e.text)}</textarea>
        <div class="pf" style="margin-top:6px"><label>${esc(t('Font'))}</label><select data-p="font">${UI.selectOptions([['sans', 'Sans'], ['serif', 'Serif'], ['script', 'Script'], ['display', 'Display'], ['naskh', 'Naskh (Arabic)'], ['mono', 'Mono']], e.font)}</select></div>
        <div class="pf"><label>${esc(t('Size'))}</label><div class="row"><input type="number" min="4" max="400" data-p="size" value="${e.size}" style="width:70px"> pt <input type="color" data-p="color" value="${e.color}"></div></div>
        <div class="pf"><label>${esc(t('Style'))}</label><div class="row"><label class="chk"><input type="checkbox" data-p="bold" ${e.bold ? 'checked' : ''}><b>B</b></label><label class="chk"><input type="checkbox" data-p="italic" ${e.italic ? 'checked' : ''}><i>I</i></label><label class="chk"><input type="checkbox" data-p="shadow" ${e.shadow ? 'checked' : ''}>${esc(t('Shadow'))}</label></div></div>
        <div class="pf"><label>${esc(t('Align'))}</label><div class="row"><select data-p="align">${UI.selectOptions([['left', t('Left')], ['center', t('Centre')], ['right', t('Right')]], e.align)}</select><select data-p="valign">${UI.selectOptions([['top', t('Top')], ['middle', t('Middle')], ['bottom', t('Bottom')]], e.valign)}</select></div></div>
        <div class="slider-row"><label>${esc(t('Line height'))}</label><input type="range" min="0.8" max="2.5" step="0.05" data-p="lineH" value="${e.lineH || 1.2}"><output>${e.lineH || 1.2}</output></div>
        <div class="pf"><label>${esc(t('Background'))}</label><div class="row"><input type="color" data-p="bg" value="${e.bg || '#ffffff'}"><button class="btn sm" data-x="nobg">${esc(t('None'))}</button></div></div>`;
    } else if (e.type === 'shape') {
      html += `<h4>${esc(t('Shape'))}</h4><div class="pf"><label>${esc(t('Type'))}</label><select data-p="shape">${UI.selectOptions([['rect', t('Rectangle')], ['ellipse', t('Ellipse')], ['line', t('Line')], ['heart', t('Heart')], ['star', t('Star')]], e.shape)}</select></div>
        <div class="pf"><label>${esc(t('Fill'))}</label><div class="row"><input type="color" data-p="fill" value="${e.fill && e.fill !== 'none' ? e.fill : '#ffffff'}"><button class="btn sm" data-x="nofill">${esc(t('None'))}</button></div></div>
        <div class="pf"><label>${esc(t('Gradient'))}</label><select data-p="grad">${UI.selectOptions([['', t('None')], ['to-bottom', t('Top to bottom')], ['to-top', t('Bottom to top')], ['to-right', t('Left to right')], ['to-left', t('Right to left')]], e.grad || '')}</select></div>
        ${e.grad ? `<div class="pf"><label>${esc(t('Second colour'))}</label><div class="row"><input type="color" data-p="fill2" value="${e.fill2 || '#ffffff'}"><button class="btn sm" data-x="nofill2">${esc(t('Transparent'))}</button></div></div>` : ''}
        <div class="pf"><label>${esc(t('Outline'))}</label><div class="row"><input type="number" step="0.1" min="0" data-p="strokeW" value="${e.strokeW || 0}" style="width:64px"> mm <input type="color" data-p="stroke" value="${e.stroke}"></div></div>
        <div class="pf"><label>${esc(t('Corner radius'))}</label><div class="row"><input type="number" step="0.5" min="0" data-p="radius" value="${e.radius || 0}" style="width:64px"> mm</div></div>`;
    } else if (e.type === 'calendar') {
      html += `<h4>${esc(t('Calendar'))}</h4>
        <div class="pf"><label>${esc(t('Year'))}</label><input type="number" min="1900" max="2200" data-p="year" value="${e.year}"></div>
        <div class="pf"><label>${esc(t('Month'))}</label><select data-p="month" data-num="1"><option value="-1" ${e.month < 0 ? 'selected' : ''}>${esc(t('Whole year'))}</option>${Array.from({ length: 12 }, (_, m) => `<option value="${m}" ${e.month === m ? 'selected' : ''}>${esc(new Intl.DateTimeFormat(L.lang === 'ar' ? 'ar' : 'en', { month: 'long' }).format(new Date(2020, m, 1)))}</option>`).join('')}</select></div>
        <div class="pf"><label>${esc(t('Language'))}</label><select data-p="lang">${UI.selectOptions([['auto', t('App language')], ['en', 'English'], ['ar', 'العربية']], e.lang)}</select></div>
        <div class="pf"><label>${esc(t('Week starts'))}</label><select data-p="weekStart" data-num="1">${UI.selectOptions([[0, t('Sunday')], [1, t('Monday')], [6, t('Saturday')]], e.weekStart)}</select></div>
        <div class="pf"><label>${esc(t('Colours'))}</label><div class="row"><input type="color" data-p="color" value="${e.color}"><input type="color" data-p="accent" value="${e.accent}"></div></div>
        <div class="pf"><label>${esc(t('Font'))}</label><select data-p="font">${UI.selectOptions([['sans', 'Sans'], ['serif', 'Serif'], ['script', 'Script'], ['display', 'Display'], ['naskh', 'Naskh']], e.font)}</select></div>
        <label class="chk"><input type="checkbox" data-p="showTitle" ${e.showTitle ? 'checked' : ''}> ${esc(t('Show title'))}</label> <label class="chk"><input type="checkbox" data-p="gridLines" ${e.gridLines ? 'checked' : ''}> ${esc(t('Grid lines'))}</label>
        <h4>${esc(t('Dates & labels'))}</h4><textarea rows="4" data-p="events" placeholder="${esc(t('One per line, e.g.\n14 Birthday\n25/12 Holiday'))}" dir="auto">${esc(e.events || '')}</textarea>`;
    }
    html += `<div class="row" style="margin-top:14px"><button class="btn sm" data-q="dup">${icon('copy')}${esc(t('Duplicate'))}</button><button class="btn sm" data-q="lock">${icon(e.locked ? 'unlock' : 'lock')}${esc(e.locked ? t('Unlock') : t('Lock'))}</button><button class="btn sm" data-q="front">${icon('front')}</button><button class="btn sm" data-q="back">${icon('back')}</button><button class="btn sm danger" data-q="del">${icon('trash')}${esc(t('Delete'))}</button></div>`;
    box.innerHTML = html;
    this.bindFields(box, () => this.selEls().slice(0, 1), { rerender: ['fit', 'shape', 'month', 'grad'] });
    $$('[data-q]', box).forEach(b => b.onclick = () => { this.action(b.dataset.q); this.renderProps(); });
    const X = {
      replace: () => this.replacePhoto(e), edit: () => App.go('editor', { id: e.photo }), pan: () => { this.panId = e.id; this.renderCanvas(); UI.toast(t('Drag the photo inside its frame. Double-click or click outside to finish.')); },
      irot: () => { this.snap(); e.imgRot = ((e.imgRot || 0) + 90) % 360; this.changed(); }, flip: () => { this.snap(); e.flipH = !e.flipH; this.changed(); },
      nobg: () => { this.snap(); e.bg = ''; this.changed(); }, nofill: () => { this.snap(); e.fill = 'none'; this.changed(); }, nofill2: () => { this.snap(); e.fill2 = ''; this.changed(); }
    };
    $$('[data-x]', box).forEach(b => { if (b.tagName === 'SELECT') return; b.onclick = () => X[b.dataset.x]?.(); });
    const sz = $('[data-x="size"]', box); if (sz) sz.onchange = () => { if (!sz.value) return; this.snap(); let [w, hh] = sz.value.split('x').map(Number); if (e.w > e.h !== w > hh) [w, hh] = [hh, w]; const cx = e.x + e.w / 2, cy = e.y + e.h / 2; e.w = w; e.h = hh; e.x = round(cx - w / 2, 2); e.y = round(cy - hh / 2, 2); this.changed(); };
    this.propsLive = el => { if (el.id !== e.id) return; ['x', 'y', 'w', 'h', 'rot', 'px', 'py', 'zoom'].forEach(k => { const i = $(`[data-p="${k}"]`, box); if (i && document.activeElement !== i) { i.value = round(el[k] || 0, 2); const o = i.parentElement.querySelector('output'); if (o) o.textContent = round(el[k] || 0, 2); } }); };
  },
  onKey(e) {
    if (App.cur !== 'studio' || !this.doc || $('.modal-back')) return;
    const tag = document.activeElement?.tagName; if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    const mod = e.ctrlKey || e.metaKey; const k = e.key;
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (mod && k.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
    else if (mod && k.toLowerCase() === 's') { e.preventDefault(); this.save(); }
    else if (mod && k.toLowerCase() === 'p') { e.preventDefault(); PrintEngine.dialog(this.doc, this.pageIdx); }
    else if (mod && k.toLowerCase() === 'd') { e.preventDefault(); this.action('dup'); }
    else if (mod && k.toLowerCase() === 'a') { e.preventDefault(); this.sel = new Set(this.els().map(x => x.id)); this.renderCanvas(); this.renderProps(); }
    else if (mod && k.toLowerCase() === 'c') { this.clip = clone(this.selEls()); }
    else if (mod && k.toLowerCase() === 'v' && this.clip?.length) { this.snap(); const n = this.clip.map(x => ({ ...clone(x), id: uid('e'), x: x.x + 5, y: x.y + 5 })); this.els().push(...n); this.sel = new Set(n.map(x => x.id)); this.changed(); }
    else if (k === 'Delete' || k === 'Backspace') { if (this.sel.size) { e.preventDefault(); this.action('del'); } }
    else if (k === 'Escape') { this.sel.clear(); this.panId = null; this.renderCanvas(); this.renderProps(); }
    else if (k === 'PageDown') this.goPage(this.pageIdx + 1); else if (k === 'PageUp') this.goPage(this.pageIdx - 1);
    else if ((k === '+' || k === '=') && !mod) this.setZoom(this.zoom * 1.2); else if (k === '-' && !mod) this.setZoom(this.zoom / 1.2);
    else if (k.toLowerCase() === 'r' && !mod && this.sel.size) this.action('rot');
    else if (k.startsWith('Arrow') && this.sel.size) {
      e.preventDefault(); const st = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; if (!this._nudge) this.snap(); clearTimeout(this._nudge); this._nudge = setTimeout(() => this._nudge = null, 600);
      this.selEls().forEach(x => { if (x.locked) return; if (k === 'ArrowLeft') x.x = round(x.x - st, 2); if (k === 'ArrowRight') x.x = round(x.x + st, 2); if (k === 'ArrowUp') x.y = round(x.y - st, 2); if (k === 'ArrowDown') x.y = round(x.y + st, 2); });
      this.changed();
    }
  }
};
