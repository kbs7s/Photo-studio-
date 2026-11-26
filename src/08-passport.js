/* ==========================================================================
   PassportStudio — ID photo cropping with guides + sheet duplication
   Guides are generic aids, NOT an official compliance check.
   ========================================================================== */
const PassportStudio = {
  id: 'passport', title: 'Passport Photo Studio',
  PRESETS: [
    { id: '2x2in', label: '2 × 2 in (51 × 51 mm)', w: 50.8, h: 50.8, head: [25.4, 34.9], top: [4, 8] },
    { id: '35x45', label: '35 × 45 mm', w: 35, h: 45, head: [32, 36], top: [2.5, 5] },
    { id: '40x60', label: '40 × 60 mm', w: 40, h: 60, head: [32, 36], top: [5, 10] },
    { id: '30x40', label: '30 × 40 mm', w: 30, h: 40, head: [26, 30], top: [2.5, 5] },
    { id: '25x35', label: '25 × 35 mm', w: 25, h: 35, head: [22, 26], top: [2, 4] },
    { id: '4x6cm', label: '4 × 6 cm', w: 40, h: 60, head: [32, 36], top: [5, 10] },
    { id: '33x48', label: '33 × 48 mm', w: 33, h: 48, head: [28, 33], top: [3, 6] },
    { id: 'custom', label: 'Custom', w: 35, h: 45, head: [30, 35], top: [3, 5] }
  ],
  BGS: [['#ffffff', 'White'], ['#dbe9f7', 'Light blue'], ['#2f6fd6', 'Blue'], ['#c62828', 'Red'], ['#d9d9d9', 'Gray']],
  s: null,
  init(el) { this.el = el; el.classList.add('full'); Bus.on('lang', () => { if (App.cur === 'passport') this.render(); }); },
  defaults() { return { photo: null, preset: '35x45', cw: 35, ch: 45, zoom: 1, ox: 0, oy: 0, angle: 0, bgMode: 'keep', bgColor: '#ffffff', tol: 38, seeds: [], guides: true, pick: false, paper: '10x15', orient: 'portrait', margin: 3, gap: 2, count: 0, rotate: false, cutGuides: true, cropMarks: false, docId: null }; },
  async onShow(p = {}) { this.s ||= Object.assign(this.defaults(), await Store.kvGet('passportState', {})); if (this.s.photo && !Photos.get(this.s.photo)) this.s.photo = null; if (p.id) { this.s.photo = p.id; this.resetTransform(); } await this.loadSrc(); this.render(); },
  persist: debounce(function () { Store.kvSet('passportState', PassportStudio.s); }, 500),
  preset() { const p = this.PRESETS.find(x => x.id === this.s.preset) || this.PRESETS[1]; return p.id === 'custom' ? { ...p, w: this.s.cw, h: this.s.ch, head: [this.s.ch * 0.66, this.s.ch * 0.78], top: [this.s.ch * 0.06, this.s.ch * 0.12] } : p; },
  resetTransform() { Object.assign(this.s, { zoom: 1, ox: 0, oy: 0, angle: 0, seeds: [] }); this.bgCache = null; },
  async loadSrc() { this.src = null; this.bgCache = null; if (!this.s.photo) return; try { this.src = await Img.bitmap(this.s.photo, 2400); } catch (e) { UI.toast(e.message, 'bad'); } },
  /* processed source (background replaced) */
  proc() {
    const s = this.s; if (!this.src) return null; if (s.bgMode !== 'replace' || !s.seeds.length) return this.src;
    const key = JSON.stringify([s.photo, s.seeds, s.tol, s.bgColor]); if (this.bgCache?.key === key) return this.bgCache.c;
    const c = newCanvas(this.src.width, this.src.height); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(this.src, 0, 0);
    const id = x.getImageData(0, 0, c.width, c.height); ImageEditor.replaceBg(id.data, c.width, c.height, { seeds: s.seeds, tol: s.tol, color: s.bgColor }); x.putImageData(id, 0, 0);
    this.bgCache = { key, c }; return c;
  },
  xf() { const p = this.preset(), rec = Photos.get(this.s.photo); const base = Math.max(p.w / rec.width, p.h / rec.height); const sc = base * this.s.zoom; return { sc, cx: p.w / 2 + this.s.ox, cy: p.h / 2 + this.s.oy, dw: rec.width * sc, dh: rec.height * sc }; },
  /** draw ID photo at k px/mm */
  drawId(ctx, k) {
    const p = this.preset(), s = this.s; ctx.fillStyle = s.bgMode === 'replace' ? s.bgColor : '#ffffff'; ctx.fillRect(0, 0, p.w * k, p.h * k);
    const src = this.proc(); if (!src) return; const f = this.xf();
    ctx.save(); ctx.translate(f.cx * k, f.cy * k); ctx.rotate(s.angle * Math.PI / 180); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, -f.dw * k / 2, -f.dh * k / 2, f.dw * k, f.dh * k); ctx.restore();
  },
  drawGuides(ctx, k) {
    const p = this.preset(); const W = p.w * k, H = p.h * k; ctx.save(); ctx.lineWidth = 1.5;
    const band = (y0, y1, col, label) => { ctx.fillStyle = col; ctx.fillRect(0, y0 * k, W, (y1 - y0) * k); ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(label, W - 4, y0 * k + 12); };
    band(p.top[0], p.top[1], 'rgba(37,99,235,.28)', t('Top of head'));
    const chin0 = p.top[0] + p.head[0], chin1 = p.top[1] + p.head[1]; band(Math.min(chin0, chin1), Math.max(chin0, chin1), 'rgba(22,163,74,.28)', t('Chin'));
    const hm = (p.head[0] + p.head[1]) / 2, tm = (p.top[0] + p.top[1]) / 2; const eye0 = tm + hm * 0.42, eye1 = tm + hm * 0.52; band(eye0, eye1, 'rgba(245,158,11,.3)', t('Eyes'));
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(W / 2, (tm + hm / 2) * k, hm * 0.36 * k, hm / 2 * k, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  },
  render() {
    const s = this.s, el = this.el; const p = this.preset(); const rec = s.photo && Photos.get(s.photo);
    el.innerHTML = `
      <div class="dz-toolbar"><b style="padding:0 6px">${esc(t('Passport & ID Photo Studio'))}</b><span class="grow"></span>
        <button class="btn sm" data-a="pick">${icon('image')}<span>${esc(t('Choose photo'))}</span></button>
        <button class="btn sm" data-a="saveid" ${rec ? '' : 'disabled'}>${icon('save')}<span>${esc(t('Save ID photo'))}</span></button>
        <button class="btn sm" data-a="studio" ${rec ? '' : 'disabled'}>${icon('layout')}<span>${esc(t('Open sheet in Print Studio'))}</span></button>
        <button class="btn sm" data-a="pdf" ${rec ? '' : 'disabled'}>${icon('file')}<span>PDF</span></button>
        <button class="btn sm primary" data-a="print" ${rec ? '' : 'disabled'}>${icon('printer')}<span>${esc(t('Print sheet'))}</span></button></div>
      <div class="pp-wrap">
        <div class="pp-stage">
          ${rec ? `<div class="steps" style="width:min(520px,100%)"><span class="on">1. ${esc(t('Crop & position'))}</span><span class="on">2. ${esc(t('Background'))}</span><span class="on">3. ${esc(t('Sheet'))}</span></div>
          <div class="row" style="align-items:flex-start;justify-content:center;gap:18px">
            <div class="col" style="align-items:center"><div class="pp-view"><canvas data-view></canvas></div><div class="small muted">${esc(p.label)} · ${esc(t('drag to move, wheel / pinch to zoom'))}</div></div>
            <div class="col" style="align-items:center"><canvas class="pp-sheet" data-sheet></canvas><div class="small muted" data-sheetinfo></div></div>
          </div>` : `<div class="card" style="max-width:420px;text-align:center"><p>${esc(t('Choose a portrait photo to start. Use a well-lit photo with a plain background, facing the camera.'))}</p><button class="btn primary" data-a="pick">${icon('image')}${esc(t('Choose photo'))}</button></div>`}
        </div>
        <div class="dz-right" style="position:static;transform:none;height:auto"><div class="props">
          <h4>${esc(t('Photo size'))}</h4>
          <select data-k="preset" style="width:100%">${this.PRESETS.map(x => `<option value="${x.id}" ${s.preset === x.id ? 'selected' : ''}>${esc(t(x.label))}</option>`).join('')}</select>
          ${s.preset === 'custom' ? `<div class="pf2" style="margin-top:6px"><div class="u"><input type="number" step="0.5" min="10" max="150" data-k="cw" value="${s.cw}"><span>mm</span></div><div class="u"><input type="number" step="0.5" min="10" max="150" data-k="ch" value="${s.ch}"><span>mm</span></div></div>` : ''}
          <div class="note warn small">${esc(t('Guides show typical head size and eye position only. They do not guarantee acceptance: check the official photo rules of the issuing country (size, head height, background, expression, glasses, age of photo).'))}</div>
          <h4>${esc(t('Position'))}</h4>
          <div class="slider-row"><label>${esc(t('Zoom'))}</label><input type="range" min="0.5" max="5" step="0.01" data-k="zoom" value="${s.zoom}"><output>${round(s.zoom, 2)}</output></div>
          <div class="slider-row"><label>${esc(t('Straighten'))}</label><input type="range" min="-20" max="20" step="0.1" data-k="angle" value="${s.angle}"><output>${s.angle}°</output></div>
          <div class="row"><label class="chk"><input type="checkbox" data-k="guides" ${s.guides ? 'checked' : ''}> ${esc(t('Show guides'))}</label><button class="btn sm" data-a="center">${esc(t('Reset position'))}</button></div>
          <h4>${esc(t('Background'))}</h4>
          <div class="row"><label class="chk"><input type="radio" name="bgm" value="keep" ${s.bgMode === 'keep' ? 'checked' : ''}> ${esc(t('Keep original'))}</label><label class="chk"><input type="radio" name="bgm" value="replace" ${s.bgMode === 'replace' ? 'checked' : ''}> ${esc(t('Replace colour'))}</label></div>
          ${s.bgMode === 'replace' ? `<div class="row" style="margin-top:6px">${this.BGS.map(([c, l]) => `<span class="swatch ${s.bgColor === c ? 'on' : ''}" title="${esc(t(l))}" data-bg="${c}" style="background:${c}"></span>`).join('')}<input type="color" data-k="bgColor" value="${s.bgColor}" title="${esc(t('Custom'))}"></div>
            <div class="slider-row" style="margin-top:6px"><label>${esc(t('Tolerance'))}</label><input type="range" min="5" max="120" data-k="tol" value="${s.tol}"><output>${s.tol}</output></div>
            <div class="row"><button class="btn sm ${s.pick ? 'on' : ''}" data-a="pickbg">${icon('wand')}${esc(t('Click background'))}</button><button class="btn sm" data-a="autobg">${esc(t('Auto (edges)'))}</button><button class="btn sm" data-a="clearbg">${esc(t('Clear'))} (${s.seeds.length})</button></div>
            <p class="small muted">${esc(t('Manual colour selection: click areas of the old background. Works best with a plain, evenly lit wall. Hair edges may need a lower tolerance. No AI segmentation is used (works offline).'))}</p>` : ''}
          <h4>${esc(t('Print sheet'))}</h4>
          <div class="pf"><label>${esc(t('Paper'))}</label><select data-k="paper">${UI.selectOptions([['10x15', '10 × 15 cm'], ['4x6in', '4 × 6 in'], ['13x18', '13 × 18 cm'], ['A6', 'A6'], ['A5', 'A5'], ['A4', 'A4'], ['Letter', 'Letter']], s.paper)}</select></div>
          <div class="pf"><label>${esc(t('Orientation'))}</label><select data-k="orient">${UI.selectOptions([['portrait', t('Portrait')], ['landscape', t('Landscape')]], s.orient)}</select></div>
          <div class="pf"><label>${esc(t('Margin'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-k="margin" value="${s.margin}"><span>mm</span></div></div></div>
          <div class="pf"><label>${esc(t('Gap'))}</label><div class="pf2"><div class="u"><input type="number" step="0.5" min="0" data-k="gap" value="${s.gap}"><span>mm</span></div></div></div>
          <div class="pf"><label>${esc(t('Copies'))}</label><div class="row"><input type="number" min="0" max="200" data-k="count" value="${s.count}" style="width:70px"><span class="small muted">0 = ${esc(t('as many as fit'))}</span></div></div>
          <label class="chk"><input type="checkbox" data-k="rotate" ${s.rotate ? 'checked' : ''}> ${esc(t('Rotate photos to fit more'))}</label><br>
          <label class="chk"><input type="checkbox" data-k="cutGuides" ${s.cutGuides ? 'checked' : ''}> ${esc(t('Cutting guides'))}</label> <label class="chk"><input type="checkbox" data-k="cropMarks" ${s.cropMarks ? 'checked' : ''}> ${esc(t('Crop marks'))}</label>
          <div class="note small">${esc(t('Print at 100% (Actual size) with margins set to None so each photo is exactly {w} × {h} mm.', { w: p.w, h: p.h }))}</div>
        </div></div>
      </div>`;
    this.bind(); if (rec) { this.drawView(); this.drawSheet(); }
  },
  bind() {
    const el = this.el, s = this.s;
    const A = {
      pick: async () => { const ids = await pickPhotos({ multi: false, title: t('Choose portrait photo') }); if (ids) { s.photo = ids[0]; this.resetTransform(); await this.loadSrc(); this.persist(); this.render(); } },
      center: () => { Object.assign(s, { zoom: 1, ox: 0, oy: 0, angle: 0 }); this.persist(); this.render(); },
      pickbg: () => { s.pick = !s.pick; this.render(); },
      autobg: () => { s.seeds = [{ x: 0.02, y: 0.02 }, { x: 0.98, y: 0.02 }, { x: 0.5, y: 0.01 }, { x: 0.02, y: 0.35 }, { x: 0.98, y: 0.35 }, { x: 0.25, y: 0.02 }, { x: 0.75, y: 0.02 }]; this.persist(); this.render(); },
      clearbg: () => { s.seeds = []; this.persist(); this.render(); },
      saveid: () => this.saveId(), studio: () => this.toStudio(), print: async () => { const d = await this.sheetDoc(); PrintEngine.dialog(d, 0); }, pdf: async () => { const d = await this.sheetDoc(); PrintEngine.pdf(d, { which: 'all', out: 'same', scaling: 'actual', dpi: 300 }); }
    };
    $$('[data-a]', el).forEach(b => b.onclick = () => A[b.dataset.a]?.());
    $$('[data-k]', el).forEach(i => { const ev = i.type === 'range' || i.type === 'color' ? 'input' : 'change'; i.addEventListener(ev, () => { const k = i.dataset.k; s[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' || i.type === 'range' ? +i.value : i.value; const o = i.parentElement.querySelector('output'); if (o) o.textContent = k === 'angle' ? i.value + '°' : i.value; this.persist(); if (['preset', 'cw', 'ch', 'guides'].includes(k)) { if (k === 'preset') Object.assign(s, { zoom: 1, ox: 0, oy: 0 }); this.render(); } else { this.drawView(); this.drawSheetD(); } }); });
    $$('input[name="bgm"]', el).forEach(r => r.onchange = () => { s.bgMode = r.value; if (s.bgMode === 'replace' && !s.seeds.length) A.autobg(); this.persist(); this.render(); });
    $$('[data-bg]', el).forEach(sw => sw.onclick = () => { s.bgColor = sw.dataset.bg; this.persist(); this.render(); });
    const view = $('.pp-view', el); if (!view) return;
    const ptrs = new Map(); let st = null;
    view.addEventListener('pointerdown', e => {
      view.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (s.pick) { const pt = this.viewToSrc(e); if (pt) { s.seeds.push(pt); this.persist(); this.render(); } return; }
      st = { x: e.clientX, y: e.clientY, ox: s.ox, oy: s.oy, zoom: s.zoom, d: ptrs.size === 2 ? this.pdist(ptrs) : 0 };
    });
    view.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId) || !st) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 2) { if (!st.d) st.d = this.pdist(ptrs); s.zoom = clamp(st.zoom * this.pdist(ptrs) / st.d, 0.3, 8); } else { s.ox = st.ox + (e.clientX - st.x) / this.vk; s.oy = st.oy + (e.clientY - st.y) / this.vk; } this.drawView(); });
    const up = e => { ptrs.delete(e.pointerId); if (!ptrs.size && st) { st = null; this.persist(); this.drawSheetD(); this.syncSliders(); } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('wheel', e => { e.preventDefault(); s.zoom = clamp(s.zoom * (e.deltaY < 0 ? 1.04 : 0.96), 0.3, 8); this.drawView(); this.syncSliders(); this.persist(); this.drawSheetD(); }, { passive: false });
  },
  syncSliders() { const z = $('[data-k="zoom"]', this.el); if (z) { z.value = this.s.zoom; z.nextElementSibling.textContent = round(this.s.zoom, 2); } },
  pdist(m) { const [a, b] = [...m.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; },
  viewToSrc(e) {
    const cv = $('[data-view]', this.el); const r = cv.getBoundingClientRect(); const mmX = (e.clientX - r.left) / this.vk, mmY = (e.clientY - r.top) / this.vk;
    const f = this.xf(); const a = -this.s.angle * Math.PI / 180; const dx = mmX - f.cx, dy = mmY - f.cy; const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    const nx = (lx + f.dw / 2) / f.dw, ny = (ly + f.dh / 2) / f.dh; if (nx < 0 || ny < 0 || nx > 1 || ny > 1) return null; return { x: round(nx, 4), y: round(ny, 4) };
  },
  drawView() {
    const cv = $('[data-view]', this.el); if (!cv || !this.src) return; const p = this.preset();
    const maxH = Math.min(innerHeight * 0.55, 460), maxW = Math.min(innerWidth - 40, 380); this.vk = Math.min(maxH / p.h, maxW / p.w);
    const dpr = devicePixelRatio || 1; cv.width = p.w * this.vk * dpr; cv.height = p.h * this.vk * dpr; cv.style.width = p.w * this.vk + 'px'; cv.style.height = p.h * this.vk + 'px';
    const ctx = cv.getContext('2d'); this.drawId(ctx, this.vk * dpr); if (this.s.guides) { ctx.save(); ctx.scale(dpr, dpr); this.drawGuides(ctx, this.vk); ctx.restore(); }
    if (this.s.pick || (this.s.bgMode === 'replace')) { const f = this.xf(); ctx.save(); ctx.scale(dpr, dpr); ctx.translate(f.cx * this.vk, f.cy * this.vk); ctx.rotate(this.s.angle * Math.PI / 180); ctx.fillStyle = '#f59e0b'; this.s.seeds.forEach(sd => { ctx.beginPath(); ctx.arc((sd.x - 0.5) * f.dw * this.vk, (sd.y - 0.5) * f.dh * this.vk, 3.5, 0, 7); ctx.fill(); }); ctx.restore(); }
    cv.parentElement.style.cursor = this.s.pick ? 'crosshair' : 'grab';
    const rec = Photos.get(this.s.photo); const f = this.xf(); const effDpi = Math.round(1 / f.sc * MM_PER_IN);
    const info = $('.pp-stage .small.muted', this.el); if (info) info.innerHTML = `${esc(t(p.label))} · ${effDpi} DPI ${effDpi < 300 ? `<span class="badge ${effDpi < 200 ? 'bad' : 'warn'}">${esc(t('low resolution'))}</span>` : ''} · ${esc(t('drag to move, wheel / pinch to zoom'))}`;
  },
  drawSheetD: debounce(function () { PassportStudio.drawSheet(); }, 250),
  async renderIdCanvas(dpi = 600) { const p = this.preset(); const k = dpi / MM_PER_IN; const c = newCanvas(p.w * k, p.h * k); this.drawId(c.getContext('2d'), k); return c; },
  sheetLayout() {
    const s = this.s, p = this.preset(); const d = DocModel.newDoc('passport', s.paper, s.orient, `${t('ID photos')} ${p.label}`);
    d.paper.margins = { t: s.margin, r: s.margin, b: s.margin, l: s.margin }; d.paper.gutter = s.gap; d.paper.cutGuides = s.cutGuides; d.paper.cropMarks = s.cropMarks; d.paper.dpi = 300; d.paper.type = 'Glossy photo paper';
    let cells = LayoutEngine.maxFit(DocModel.printable(d.paper), p.w, p.h, s.gap, s.rotate); if (s.count > 0) cells = cells.slice(0, s.count);
    return { d, cells };
  },
  async drawSheet() {
    const cv = $('[data-sheet]', this.el); if (!cv || !this.src) return; const { d, cells } = this.sheetLayout(); const p = this.preset();
    const idc = await this.renderIdCanvas(150); const maxH = Math.min(innerHeight * 0.55, 460), maxW = Math.min(innerWidth - 40, 360); const k = Math.min(maxH / d.paper.h, maxW / d.paper.w);
    const dpr = devicePixelRatio || 1; cv.width = d.paper.w * k * dpr; cv.height = d.paper.h * k * dpr; cv.style.width = d.paper.w * k + 'px'; cv.style.height = d.paper.h * k + 'px';
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, d.paper.w * k, d.paper.h * k);
    d.pages[0].elements = cells.map(c => DocModel.image(null, c.x, c.y, c.w, c.h)); CanvasEngine.drawGuides(ctx, d, d.pages[0], k, 'cut'); CanvasEngine.drawGuides(ctx, d, d.pages[0], k, 'crop');
    cells.forEach(c => { ctx.save(); ctx.translate((c.x + c.w / 2) * k, (c.y + c.h / 2) * k); if (c.r90) ctx.rotate(Math.PI / 2); ctx.drawImage(idc, -p.w * k / 2, -p.h * k / 2, p.w * k, p.h * k); ctx.restore(); });
    $('[data-sheetinfo]', this.el).textContent = `${d.paper.w} × ${d.paper.h} mm · ${t('{n} photos', { n: cells.length })}`;
  },
  async saveId(silent) {
    const p = this.preset(); const c = await this.renderIdCanvas(600); const blob = await ImgMeta.withDpi(await canvasToBlob(c, 'image/jpeg', 0.95), 600);
    const src = Photos.get(this.s.photo); const name = `${src.name.replace(/\.[^.]+$/, '')} ID ${p.w}x${p.h}mm.jpg`;
    const rec = await PhotoImporter.processFile(new File([blob], name, { type: 'image/jpeg' }), { source: 'passport', parentId: src.id, folder: src.folder }); rec.dupOf = null; rec.category = t('Documents'); await Photos.save(rec);
    if (!silent) UI.toast(t('ID photo saved to the library (600 DPI, {w} × {h} mm).', { w: p.w, h: p.h }), 'ok'); return rec;
  },
  async sheetDoc() {
    if (!this.src) return null; const pr = UI.progress(t('Creating sheet…'));
    try {
      const id = this.lastId && Photos.get(this.lastId) && this.lastKey === this.key() ? Photos.get(this.lastId) : await this.saveId(true); this.lastId = id.id; this.lastKey = this.key();
      const { d, cells } = this.sheetLayout(); d.pages[0].elements = cells.map(c => { const e = DocModel.image(id.id, c.x, c.y, c.w, c.h, { locked: false }); if (c.r90) e.imgRot = 90; return e; });
      d.meta.tray = [id.id]; d.meta.passport = { preset: this.s.preset }; if (this.s.docId) d.id = this.s.docId; else { this.s.docId = d.id; this.persist(); }
      await ProjectManager.save(d); return d;
    } finally { pr.done(); }
  },
  key() { const s = this.s; return JSON.stringify([s.photo, s.preset, s.cw, s.ch, s.zoom, s.ox, s.oy, s.angle, s.bgMode, s.bgColor, s.tol, s.seeds]); },
  async toStudio() { const d = await this.sheetDoc(); if (d) App.go('studio', { doc: d }); }
};
