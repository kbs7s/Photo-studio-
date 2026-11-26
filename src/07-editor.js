/* ==========================================================================
   ImageEditor — non-destructive: edits are a recipe applied to the original
   ========================================================================== */
const ImageEditor = {
  id: 'editor', title: 'Photo Editor', photo: null, base: null, recipe: null, undoS: [], redoS: [], mode: null, compare: false, split: 0.5, cache: {},
  ASPECTS: [['free', 'Free'], ['orig', 'Original'], ['1:1', '1:1'], ['2:3', '2:3'], ['3:2', '3:2'], ['3:4', '3:4'], ['4:3', '4:3'], ['4:5', '4:5'], ['5:7', '5:7'], ['9:16', '9:16'], ['16:9', '16:9'], ['custom', 'Custom']],
  ADJ: [['exposure', 'Exposure', -2, 2, 0.05], ['brightness', 'Brightness', -100, 100, 1], ['contrast', 'Contrast', -100, 100, 1], ['highlights', 'Highlights', -100, 100, 1], ['shadows', 'Shadows', -100, 100, 1], ['temperature', 'Temperature', -100, 100, 1], ['tint', 'Tint', -100, 100, 1], ['saturation', 'Saturation', -100, 100, 1], ['sharpness', 'Sharpness', 0, 100, 1]],
  blank() { return { rot: 0, flipH: false, flipV: false, crop: null, aspect: 'free', adj: { exposure: 0, brightness: 0, contrast: 0, highlights: 0, shadows: 0, temperature: 0, tint: 0, saturation: 0, sharpness: 0 }, filter: 'none', bwT: 128, levels: null, redeye: [], bg: null, resize: null }; },
  init(el) { this.el = el; el.classList.add('full'); this.redraw = debounce(() => this.draw(), 16); document.addEventListener('keydown', e => { if (App.cur !== 'editor' || $('.modal-back') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return; const m = e.ctrlKey || e.metaKey; if (m && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); } else if (m && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); } else if (m && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveCopy(); } else if (e.key === '\\') this.setCompare(!this.compare); }); Bus.on('lang', () => { if (App.cur === 'editor') this.render(); }); },
  async onShow(p = {}) { if (p.id && p.id !== this.photo?.id) await this.load(p.id); else this.render(); },
  async load(id) {
    let rec = Photos.get(id); if (!rec) return UI.toast(t('Photo not found'), 'bad');
    this.editing = rec; let root = rec, recipe = this.blank();
    if (rec.parentId && rec.edits && Photos.get(rec.parentId)) { root = Photos.get(rec.parentId); recipe = Object.assign(this.blank(), clone(rec.edits)); }
    this.photo = root; this.recipe = recipe; this.undoS = []; this.redoS = []; this.mode = null; this.compare = false; this.cache = {};
    const pr = UI.progress(t('Loading photo…'));
    try { this.base = await Img.bitmap(root.id, 1600); } catch (e) { pr.done(); return UI.toast(e.message, 'bad'); }
    pr.done(); this.render();
  },
  snap() { this.undoS.push(JSON.stringify(this.recipe)); if (this.undoS.length > 100) this.undoS.shift(); this.redoS = []; },
  undo() { if (!this.undoS.length) return; this.redoS.push(JSON.stringify(this.recipe)); this.recipe = JSON.parse(this.undoS.pop()); this.render(); },
  redo() { if (!this.redoS.length) return; this.undoS.push(JSON.stringify(this.recipe)); this.recipe = JSON.parse(this.redoS.pop()); this.render(); },
  /* ---------------- processing pipeline ---------------- */
  orient(src, r, maxDim = Infinity) {
    const w0 = src.width, h0 = src.height; const s = Math.min(1, maxDim / Math.max(w0, h0)); const sw = w0 * s, sh = h0 * s; const r90 = r.rot % 180 !== 0;
    const c = newCanvas(r90 ? sh : sw, r90 ? sw : sh); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    x.translate(c.width / 2, c.height / 2); x.rotate(r.rot * Math.PI / 180); x.scale(r.flipH ? -1 : 1, r.flipV ? -1 : 1); x.drawImage(src, -sw / 2, -sh / 2, sw, sh); return c;
  },
  fixes(c, r) {
    if (!r.redeye.length && !(r.bg && r.bg.seeds.length)) return c;
    const x = c.getContext('2d', { willReadFrequently: true }); const W = c.width, H = c.height; const id = x.getImageData(0, 0, W, H), d = id.data;
    if (r.bg && r.bg.seeds.length) this.replaceBg(d, W, H, r.bg);
    for (const s of r.redeye) { const cx = s.x * W, cy = s.y * H, rad = s.r * Math.min(W, H); for (let y = Math.max(0, Math.floor(cy - rad)); y < Math.min(H, cy + rad); y++) for (let xx = Math.max(0, Math.floor(cx - rad)); xx < Math.min(W, cx + rad); xx++) { const dist = Math.hypot(xx - cx, y - cy) / rad; if (dist > 1) continue; const i = (y * W + xx) * 4; const R = d[i], G = d[i + 1], B = d[i + 2]; if (R > 60 && R > (G + B) / 2 * 1.4) { const v = (G + B) / 2; const f = dist > 0.8 ? (1 - dist) / 0.2 : 1; d[i] = R * (1 - f) + v * 0.85 * f; } } }
    x.putImageData(id, 0, 0); return c;
  },
  replaceBg(d, W, H, bg) {
    const tol = bg.tol, soft = tol * 1.35; const hex = bg.color.replace('#', ''); const cr = parseInt(hex.slice(0, 2), 16), cg = parseInt(hex.slice(2, 4), 16), cb = parseInt(hex.slice(4, 6), 16);
    const alpha = new Float32Array(W * H); const seen = new Uint8Array(W * H); const stack = new Int32Array(W * H);
    for (const s of bg.seeds) {
      const sx = clamp(Math.round(s.x * W), 0, W - 1), sy = clamp(Math.round(s.y * H), 0, H - 1); const si = (sy * W + sx) * 4; const r0 = d[si], g0 = d[si + 1], b0 = d[si + 2];
      let sp = 0; stack[sp++] = sy * W + sx;
      while (sp) {
        const p = stack[--sp]; if (seen[p] === 2) continue; const i = p * 4; const dist = Math.sqrt((d[i] - r0) ** 2 + (d[i + 1] - g0) ** 2 + (d[i + 2] - b0) ** 2);
        if (dist > soft) continue; seen[p] = 2; const a = dist <= tol ? 1 : 1 - (dist - tol) / (soft - tol); if (a > alpha[p]) alpha[p] = a;
        if (dist > tol) continue; const px = p % W, py = (p / W) | 0;
        if (px > 0 && seen[p - 1] !== 2) stack[sp++] = p - 1; if (px < W - 1 && seen[p + 1] !== 2) stack[sp++] = p + 1; if (py > 0 && seen[p - W] !== 2) stack[sp++] = p - W; if (py < H - 1 && seen[p + W] !== 2) stack[sp++] = p + W;
        if (sp > W * H - 5) break;
      }
    }
    for (let p = 0; p < W * H; p++) { const a = alpha[p]; if (!a) continue; const i = p * 4; d[i] = d[i] * (1 - a) + cr * a; d[i + 1] = d[i + 1] * (1 - a) + cg * a; d[i + 2] = d[i + 2] * (1 - a) + cb * a; }
  },
  cropCanvas(c, crop) { if (!crop) return c; const x = Math.round(crop.x * c.width), y = Math.round(crop.y * c.height), w = Math.max(1, Math.round(crop.w * c.width)), hh = Math.max(1, Math.round(crop.h * c.height)); const o = newCanvas(w, hh); o.getContext('2d').drawImage(c, x, y, w, hh, 0, 0, w, hh); return o; },
  luts(r) {
    const a = r.adj; const ex = Math.pow(2, a.exposure); const br = a.brightness * 1.28; const cf = (259 * (a.contrast * 2.55 + 255)) / (255 * (259 - a.contrast * 2.55));
    const off = [a.temperature * 0.45 + a.tint * 0.15, -a.tint * 0.45, -a.temperature * 0.45 + a.tint * 0.15];
    return [0, 1, 2].map(ch => { const lut = new Uint8ClampedArray(256); const lv = r.levels?.[ch]; for (let v = 0; v < 256; v++) { let x = v; if (lv) x = (x - lv[0]) * 255 / Math.max(1, lv[1] - lv[0]); x = x * ex + br + off[ch]; x = cf * (x - 128) + 128; lut[v] = x; } return lut; });
  },
  adjust(c, r) {
    const a = r.adj; const neutral = !a.exposure && !a.brightness && !a.contrast && !a.highlights && !a.shadows && !a.temperature && !a.tint && !a.saturation && !a.sharpness && r.filter === 'none' && !r.levels;
    if (neutral) return c;
    const x = c.getContext('2d', { willReadFrequently: true }); const W = c.width, H = c.height; const id = x.getImageData(0, 0, W, H), d = id.data;
    const [lr, lg, lb] = this.luts(r); const hl = a.highlights / 100, sh = a.shadows / 100, sat = 1 + a.saturation / 100; const f = r.filter, bwT = r.bwT;
    for (let i = 0; i < d.length; i += 4) {
      let R = lr[d[i]], G = lg[d[i + 1]], B = lb[d[i + 2]];
      if (hl || sh) { const Lm = (0.299 * R + 0.587 * G + 0.114 * B) / 255; const wH = Lm > 0.5 ? (Lm - 0.5) * 2 : 0, wS = Lm < 0.5 ? (0.5 - Lm) * 2 : 0; const dv = hl * wH * wH * 70 + sh * wS * wS * 70; R += dv; G += dv; B += dv; }
      if (sat !== 1) { const Lm = 0.299 * R + 0.587 * G + 0.114 * B; R = Lm + (R - Lm) * sat; G = Lm + (G - Lm) * sat; B = Lm + (B - Lm) * sat; }
      if (f !== 'none') { const Lm = 0.299 * R + 0.587 * G + 0.114 * B; if (f === 'grayscale') R = G = B = Lm; else if (f === 'sepia') { const r0 = R, g0 = G, b0 = B; R = r0 * .393 + g0 * .769 + b0 * .189; G = r0 * .349 + g0 * .686 + b0 * .168; B = r0 * .272 + g0 * .534 + b0 * .131; } else if (f === 'bw') R = G = B = Lm >= bwT ? 255 : 0; }
      d[i] = R; d[i + 1] = G; d[i + 2] = B;
    }
    if (a.sharpness > 0) this.sharpen(d, W, H, a.sharpness / 100 * 1.6);
    x.putImageData(id, 0, 0); return c;
  },
  sharpen(d, W, H, amt) {
    const src = new Uint8ClampedArray(d);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4; for (let c = 0; c < 3; c++) { const j = i + c; const blur = (src[j - 4] + src[j + 4] + src[j - W * 4] + src[j + W * 4] + src[j]) / 5; d[j] = src[j] + amt * (src[j] - blur); } }
  },
  resample(c, w, hh) {
    w = Math.round(w); hh = Math.round(hh); let cur = c;
    while (cur.width / 2 > w && cur.height / 2 > hh) { const n = newCanvas(cur.width / 2, cur.height / 2); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
    const o = newCanvas(w, hh); const x = o.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, w, hh); return o;
  },
  /** full pipeline; maxDim for preview */
  process(src, r, maxDim = Infinity, opts = {}) {
    const key = JSON.stringify([r.rot, r.flipH, r.flipV, r.redeye, r.bg, maxDim, src.width]);
    let st; if (opts.cache && this.cache.key === key) st = this.cache.st; else { st = this.fixes(this.orient(src, r, maxDim), r); if (opts.cache) this.cache = { key, st }; }
    let c = opts.noCrop ? st : this.cropCanvas(st, r.crop); if (c === st) { const cc = newCanvas(st.width, st.height); cc.getContext('2d').drawImage(st, 0, 0); c = cc; }
    if (!opts.noAdj) c = this.adjust(c, r);
    if (opts.full && r.resize) c = this.resample(c, r.resize.w, r.resize.h);
    return c;
  },
  outputSize() { const p = this.photo; const r = this.recipe; let w = r.rot % 180 ? p.height : p.width, hh = r.rot % 180 ? p.width : p.height; if (r.crop) { w = Math.round(w * r.crop.w); hh = Math.round(hh * r.crop.h); } if (r.resize) return { w: r.resize.w, h: r.resize.h, cw: w, ch: hh }; return { w, h: hh, cw: w, ch: hh }; },
  async renderFull() { const pr = UI.progress(t('Processing full resolution…')); try { await sleep(30); const blob = await Img.blob(this.photo.id); const src = await Img.decode(blob); const c = this.process(src, this.recipe, Infinity, { full: true }); src.close?.(); return c; } finally { pr.done(); } },
  /* ---------------- UI ---------------- */
  render() {
    const el = this.el;
    if (!this.photo) {
      el.innerHTML = `<div class="page-pad"><h1>${esc(t('Photo Editor'))}</h1><p class="sub">${esc(t('Choose a photo to edit. Edits are saved as a separate copy; the original is never changed.'))}</p><div class="row"><button class="btn primary" data-a="pick">${icon('image')}${esc(t('Choose photo'))}</button><button class="btn" data-a="imp">${icon('upload')}${esc(t('Import'))}</button></div><h2>${esc(t('Recent photos'))}</h2><div class="gallery">${Photos.active().sort((a, b) => b.created - a.created).slice(0, 24).map(p => `<div class="ph" data-id="${p.id}"><img src="${Img.thumb(p)}"><div class="cap">${esc(p.name)}</div></div>`).join('')}</div></div>`;
      $('[data-a="pick"]', el).onclick = async () => { const ids = await pickPhotos({ multi: false }); if (ids) this.load(ids[0]); };
      $('[data-a="imp"]', el).onclick = async () => { const r = await PhotoImporter.pickFiles(); if (r[0]) this.load(r[0].id); };
      $$('.ph', el).forEach(p => p.onclick = () => this.load(p.dataset.id)); App.setTitle(''); return;
    }
    const r = this.recipe; App.setTitle(this.photo.name);
    const slider = ([k, label, min, max, step]) => `<div class="slider-row"><label>${esc(t(label))}</label><input type="range" min="${min}" max="${max}" step="${step}" data-adj="${k}" value="${r.adj[k]}"><output>${r.adj[k]}</output></div>`;
    const os = this.outputSize();
    el.innerHTML = `
      <div class="dz-toolbar">
        <button class="btn sm" data-a="pick">${icon('image')}<span>${esc(t('Open'))}</span></button><span class="docname">${esc(this.editing?.name || this.photo.name)}</span>
        <span class="sep"></span><button class="btn icon ghost" data-a="undo" title="${esc(t('Undo'))}">${icon('undo')}</button><button class="btn icon ghost" data-a="redo" title="${esc(t('Redo'))}">${icon('redo')}</button>
        <span class="sep"></span><button class="btn icon ghost" data-a="rotl" title="${esc(t('Rotate left'))}">${icon('rotl')}</button><button class="btn icon ghost" data-a="rotr" title="${esc(t('Rotate right'))}">${icon('rotate')}</button><button class="btn icon ghost" data-a="r180" title="180°">180°</button><button class="btn icon ghost" data-a="fliph" title="${esc(t('Flip horizontal'))}">${icon('flipH')}</button><button class="btn icon ghost" data-a="flipv" title="${esc(t('Flip vertical'))}">${icon('flipV')}</button>
        <span class="sep"></span><button class="btn sm ${this.mode === 'crop' ? 'on' : ''}" data-a="crop">${icon('crop')}<span>${esc(t('Crop'))}</span></button><button class="btn sm ${this.mode === 'redeye' ? 'on' : ''}" data-a="redeye">${icon('eye')}<span>${esc(t('Red-eye'))}</span></button><button class="btn sm ${this.mode === 'bg' ? 'on' : ''}" data-a="bg">${icon('wand')}<span>${esc(t('Background'))}</span></button>
        <button class="btn sm ${this.compare ? 'on' : ''}" data-a="compare" title="${esc(t('Before / after'))} (\\)">${esc(t('Before / after'))}</button>
        <span class="grow"></span><button class="btn sm" data-a="reset">${esc(t('Reset'))}</button><button class="btn sm" data-a="export">${icon('download')}<span>${esc(t('Export'))}</span></button><button class="btn sm primary" data-a="save">${icon('save')}<span>${esc(t('Save edited copy'))}</span></button>
      </div>
      <div class="ed-wrap"><div class="ed-stage"><canvas id="edCanvas"></canvas></div>
      <div class="dz-right" style="position:static;transform:none;height:auto"><div class="props">
        ${this.mode === 'crop' ? `<h4>${esc(t('Crop & aspect ratio'))}</h4><div class="row" style="gap:4px">${this.ASPECTS.map(([k, l]) => `<button class="btn sm ${r.aspect === k ? 'on' : ''}" data-asp="${k}">${esc(t(l))}</button>`).join('')}</div>
          <div class="row" style="margin-top:6px" data-custom-asp ${r.aspect === 'custom' ? '' : 'hidden'}><input type="number" min="0.1" step="0.1" data-cw value="${r.customAsp?.[0] || 5}"> : <input type="number" min="0.1" step="0.1" data-ch value="${r.customAsp?.[1] || 7}"></div>
          <div class="row" style="margin-top:8px"><button class="btn sm" data-a="cropReset">${esc(t('Full image'))}</button><button class="btn sm" data-a="cropSwap">${esc(t('Swap orientation'))}</button><span class="grow"></span><button class="btn sm primary" data-a="cropDone">${esc(t('Apply crop'))}</button></div><p class="small muted">${esc(t('Drag the frame or its handles.'))}</p>` : ''}
        ${this.mode === 'redeye' ? `<div class="note">${esc(t('Click the centre of each red eye. Adjust the size before clicking.'))}</div><div class="slider-row"><label>${esc(t('Size'))}</label><input type="range" min="0.005" max="0.08" step="0.001" data-rer value="${this.reR || 0.02}"><output>${round((this.reR || 0.02) * 100, 1)}%</output></div><button class="btn sm" data-a="reClear">${esc(t('Remove all corrections'))} (${r.redeye.length})</button>` : ''}
        ${this.mode === 'bg' ? `<div class="note">${esc(t('Click on the background areas to replace them with the chosen colour (manual selection, works best with plain backgrounds). Click several spots for uneven backgrounds.'))}</div>
          <div class="row" style="margin-bottom:6px">${['#ffffff', '#dbeafe', '#3b82f6', '#dc2626', '#d1d5db', '#000000'].map(c => `<span class="swatch ${r.bg?.color === c ? 'on' : ''}" data-bgc="${c}" style="background:${c}"></span>`).join('')}<input type="color" data-bgcustom value="${r.bg?.color || '#ffffff'}"></div>
          <div class="slider-row"><label>${esc(t('Tolerance'))}</label><input type="range" min="5" max="120" step="1" data-bgtol value="${r.bg?.tol ?? 40}"><output>${r.bg?.tol ?? 40}</output></div>
          <div class="row"><button class="btn sm" data-a="bgUndo">${esc(t('Remove last point'))}</button><button class="btn sm" data-a="bgClear">${esc(t('Clear'))} (${r.bg?.seeds.length || 0})</button></div>` : ''}
        <h4>${esc(t('Lighting'))}</h4>${this.ADJ.slice(0, 5).map(slider).join('')}
        <h4>${esc(t('Colour'))}</h4>${this.ADJ.slice(5, 8).map(slider).join('')}
        <div class="row"><button class="btn sm" data-a="auto">${icon('wand')}${esc(t('Auto colour correction'))}</button>${r.levels ? `<button class="btn sm" data-a="noauto">${esc(t('Undo auto'))}</button>` : ''}</div>
        <h4>${esc(t('Detail'))}</h4>${slider(this.ADJ[8])}
        <h4>${esc(t('Effects'))}</h4><div class="row" style="gap:4px">${[['none', 'None'], ['grayscale', 'Grayscale'], ['sepia', 'Sepia'], ['bw', 'Black & white']].map(([k, l]) => `<button class="btn sm ${r.filter === k ? 'on' : ''}" data-flt="${k}">${esc(t(l))}</button>`).join('')}</div>
        ${r.filter === 'bw' ? `<div class="slider-row" style="margin-top:6px"><label>${esc(t('Threshold'))}</label><input type="range" min="1" max="254" data-bwt value="${r.bwT}"><output>${r.bwT}</output></div>` : ''}
        <h4>${esc(t('Size'))}</h4>
        <div class="small muted">${esc(t('Original'))}: ${this.photo.width}×${this.photo.height} px · ${esc(t('After crop'))}: ${os.cw}×${os.ch} px</div>
        <div class="row" style="margin-top:6px"><input type="number" min="16" max="20000" data-rw value="${os.w}"> × <input type="number" min="16" max="20000" data-rh value="${os.h}"> px <label class="chk small"><input type="checkbox" data-rlock checked>${esc(t('Keep ratio'))}</label></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" data-a="resize">${esc(t('Apply size'))}</button>${r.resize ? `<button class="btn sm" data-a="noresize">${esc(t('Original size'))}</button>` : ''}</div>
        <div class="small muted" style="margin-top:6px">${[150, 300].map(d => `${d} DPI → ${round(os.w / d * 25.4, 1)} × ${round(os.h / d * 25.4, 1)} mm`).join('<br>')}</div>
        ${r.resize && r.resize.w > os.cw ? `<div class="note warn small">${esc(t('Upscaling adds pixels by interpolation; it cannot add real detail.'))}</div>` : ''}
        ${this.photo.icc ? `<div class="note small">ICC: ${esc(this.photo.icc)} — ${esc(t('Browsers convert to sRGB for display and printing. Output from this app is sRGB.'))}</div>` : ''}
      </div></div></div>`;
    this.bind(); requestAnimationFrame(() => this.draw());
  },
  setCompare(v) { this.compare = v; $('[data-a="compare"]', this.el)?.classList.toggle('on', v); this.draw(); },
  bind() {
    const el = this.el; const r = this.recipe;
    const A = {
      pick: async () => { const ids = await pickPhotos({ multi: false }); if (ids) this.load(ids[0]); },
      undo: () => this.undo(), redo: () => this.redo(),
      rotl: () => { this.snap(); r.rot = (r.rot + 270) % 360; r.crop = null; this.render(); }, rotr: () => { this.snap(); r.rot = (r.rot + 90) % 360; r.crop = null; this.render(); }, r180: () => { this.snap(); r.rot = (r.rot + 180) % 360; r.crop = null; this.render(); },
      fliph: () => { this.snap(); r.flipH = !r.flipH; r.crop = null; this.render(); }, flipv: () => { this.snap(); r.flipV = !r.flipV; r.crop = null; this.render(); },
      crop: () => { if (this.mode === 'crop') { r.crop = this.prevCrop; this.mode = null; this.render(); return; } this.snap(); this.mode = 'crop'; this.prevCrop = r.crop; this.cropBox = r.crop ? { ...r.crop } : { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }; r.crop = null; this.applyAspect(); this.render(); },
      cropDone: () => { r.crop = { ...this.cropBox }; this.mode = null; this.render(); }, cropReset: () => { this.cropBox = { x: 0, y: 0, w: 1, h: 1 }; r.aspect = 'free'; this.render(); },
      cropSwap: () => { if (r.aspect === 'free' || r.aspect === 'orig') return; const [a, b] = r.aspect === 'custom' ? r.customAsp : r.aspect.split(':').map(Number); if (r.aspect === 'custom') r.customAsp = [b, a]; else r.aspect = `${b}:${a}`; this.applyAspect(); this.render(); },
      redeye: () => { this.mode = this.mode === 'redeye' ? null : 'redeye'; this.render(); }, bg: () => { this.mode = this.mode === 'bg' ? null : 'bg'; this.render(); },
      reClear: () => { this.snap(); r.redeye = []; this.render(); }, bgUndo: () => { if (r.bg?.seeds.length) { this.snap(); r.bg.seeds.pop(); this.render(); } }, bgClear: () => { this.snap(); r.bg = null; this.render(); },
      compare: () => this.setCompare(!this.compare),
      reset: async () => { if (await UI.confirm(t('Reset'), t('Remove all edits from this photo?'), t('Reset'))) { this.snap(); this.recipe = this.blank(); this.mode = null; this.render(); } },
      auto: () => { this.snap(); r.levels = this.autoLevels(); this.render(); }, noauto: () => { this.snap(); r.levels = null; this.render(); },
      resize: () => { const w = +$('[data-rw]', el).value, hh = +$('[data-rh]', el).value; if (w < 16 || hh < 16 || w * hh > 120e6) return UI.toast(t('Invalid size'), 'bad'); this.snap(); r.resize = { w, h: hh }; this.render(); }, noresize: () => { this.snap(); r.resize = null; this.render(); },
      save: () => this.saveCopy(), export: () => this.exportDialog()
    };
    $$('[data-a]', el).forEach(b => b.onclick = () => A[b.dataset.a]?.());
    $$('[data-adj]', el).forEach(i => { let s = false; i.oninput = () => { if (!s) { this.snap(); s = true; } r.adj[i.dataset.adj] = +i.value; i.nextElementSibling.textContent = i.value; this.redraw(); }; i.onchange = () => s = false; i.ondblclick = () => { this.snap(); r.adj[i.dataset.adj] = 0; i.value = 0; i.nextElementSibling.textContent = 0; this.redraw(); }; });
    $$('[data-flt]', el).forEach(b => b.onclick = () => { this.snap(); r.filter = b.dataset.flt; this.render(); });
    const bwt = $('[data-bwt]', el); if (bwt) bwt.oninput = () => { r.bwT = +bwt.value; bwt.nextElementSibling.textContent = bwt.value; this.redraw(); };
    $$('[data-asp]', el).forEach(b => b.onclick = () => { r.aspect = b.dataset.asp; this.applyAspect(); this.render(); });
    $$('[data-cw],[data-ch]', el).forEach(i => i.onchange = () => { r.customAsp = [+$('[data-cw]', el).value || 1, +$('[data-ch]', el).value || 1]; this.applyAspect(); this.render(); });
    const rer = $('[data-rer]', el); if (rer) rer.oninput = () => { this.reR = +rer.value; rer.nextElementSibling.textContent = round(this.reR * 100, 1) + '%'; };
    $$('[data-bgc]', el).forEach(s => s.onclick = () => { this.snap(); r.bg = { seeds: [], tol: 40, ...(r.bg || {}), color: s.dataset.bgc }; this.render(); });
    const bgc = $('[data-bgcustom]', el); if (bgc) bgc.onchange = () => { this.snap(); r.bg = { seeds: [], tol: 40, ...(r.bg || {}), color: bgc.value }; this.render(); };
    const tol = $('[data-bgtol]', el); if (tol) { tol.oninput = () => { tol.nextElementSibling.textContent = tol.value; }; tol.onchange = () => { this.snap(); r.bg = { seeds: [], color: '#ffffff', ...(r.bg || {}), tol: +tol.value }; this.draw(); }; }
    const rw = $('[data-rw]', el), rh = $('[data-rh]', el), os = this.outputSize(); const ar = os.cw / os.ch;
    rw.oninput = () => { if ($('[data-rlock]', el).checked) rh.value = Math.round(rw.value / ar); }; rh.oninput = () => { if ($('[data-rlock]', el).checked) rw.value = Math.round(rh.value * ar); };
    const stage = $('.ed-stage', el); const cv = $('#edCanvas', el);
    stage.addEventListener('pointerdown', e => this.stageDown(e, cv));
  },
  aspectVal() { const r = this.recipe; if (r.aspect === 'free') return null; if (r.aspect === 'orig') { const p = this.photo; return r.rot % 180 ? p.height / p.width : p.width / p.height; } if (r.aspect === 'custom') { const c = r.customAsp || [5, 7]; return c[0] / c[1]; } const [a, b] = r.aspect.split(':').map(Number); return a / b; },
  applyAspect() {
    const a = this.aspectVal(); if (!a || !this.cropBox) return; const p = this.photo, r = this.recipe; const W = r.rot % 180 ? p.height : p.width, H = r.rot % 180 ? p.width : p.height;
    const b = this.cropBox; const cx = b.x + b.w / 2, cy = b.y + b.h / 2; let w = b.w * W, hh = w / a; if (hh > b.h * H) { hh = b.h * H; w = hh * a; }
    if (w > W) { w = W; hh = w / a; } if (hh > H) { hh = H; w = hh * a; }
    const nw = w / W, nh = hh / H; this.cropBox = { x: clamp(cx - nw / 2, 0, 1 - nw), y: clamp(cy - nh / 2, 0, 1 - nh), w: nw, h: nh };
  },
  autoLevels() {
    const c = this.process(this.base, { ...this.recipe, levels: null, adj: this.blank().adj, filter: 'none' }, 600); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; for (let i = 0; i < d.length; i += 4) { hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; }
    const n = d.length / 4; return hist.map(hh => { let lo = 0, hi = 255, acc = 0; while (lo < 255 && (acc += hh[lo]) < n * 0.005) lo++; acc = 0; while (hi > 0 && (acc += hh[hi]) < n * 0.005) hi--; if (hi - lo < 30) return [0, 255]; return [lo, hi]; });
  },
  draw() {
    const cv = $('#edCanvas', this.el); if (!cv || !this.base) return; const r = this.recipe;
    const out = this.process(this.base, r, 1600, { cache: true, noCrop: this.mode === 'crop' });
    cv.width = out.width; cv.height = out.height; const x = cv.getContext('2d'); x.drawImage(out, 0, 0);
    if (this.compare && this.mode !== 'crop') { const orig = this.process(this.base, { ...this.blank(), crop: r.crop, rot: r.rot, flipH: r.flipH, flipV: r.flipV }, 1600, { noAdj: true }); const sx = Math.round(cv.width * this.split); x.drawImage(orig, 0, 0, sx, cv.height, 0, 0, sx, cv.height); x.fillStyle = '#fff'; x.fillRect(sx - 1, 0, 2, cv.height); x.font = `${Math.max(12, cv.width / 40)}px sans-serif`; x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(8, 8, x.measureText(t('Before')).width + 12, cv.width / 40 + 10); x.fillStyle = '#fff'; x.fillText(t('Before'), 14, 8 + cv.width / 40); }
    if (this.mode === 'bg' && r.bg) { x.fillStyle = '#f59e0b'; r.bg.seeds.forEach(s => { const cx = (r.crop ? (s.x - r.crop.x) / r.crop.w : s.x) * cv.width, cy = (r.crop ? (s.y - r.crop.y) / r.crop.h : s.y) * cv.height; x.beginPath(); x.arc(cx, cy, Math.max(4, cv.width / 150), 0, 7); x.fill(); }); }
    this.drawCrop(cv);
  },
  drawCrop(cv) {
    const stage = $('.ed-stage', this.el); $('.crop-rect', stage)?.remove(); if (this.mode !== 'crop') return;
    const sr = stage.getBoundingClientRect(), cr = cv.getBoundingClientRect(); const b = this.cropBox;
    const box = h(`<div class="crop-rect" style="left:${cr.left - sr.left + b.x * cr.width}px;top:${cr.top - sr.top + b.y * cr.height}px;width:${b.w * cr.width}px;height:${b.h * cr.height}px">${['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'].map(hd => `<div class="hdl" data-h="${hd}" style="${Designer.hdlPos(hd)}cursor:${hd}-resize"></div>`).join('')}</div>`);
    stage.appendChild(box);
    box.addEventListener('pointerdown', e => {
      e.stopPropagation(); box.setPointerCapture(e.pointerId); const hd = e.target.dataset.h; const s0 = { ...this.cropBox }, sx = e.clientX, sy = e.clientY; const a = this.aspectVal(); const W = cr.width, H = cr.height;
      const mv = ev => {
        const dx = (ev.clientX - sx) / W, dy = (ev.clientY - sy) / H; let { x, y, w, h: hh } = s0;
        if (!hd) { x = clamp(x + dx, 0, 1 - w); y = clamp(y + dy, 0, 1 - hh); }
        else {
          if (hd.includes('w')) { x = clamp(s0.x + dx, 0, s0.x + s0.w - 0.02); w = s0.x + s0.w - x; } if (hd.includes('e')) w = clamp(s0.w + dx, 0.02, 1 - s0.x);
          if (hd.includes('n')) { y = clamp(s0.y + dy, 0, s0.y + s0.h - 0.02); hh = s0.y + s0.h - y; } if (hd.includes('s')) hh = clamp(s0.h + dy, 0.02, 1 - s0.y);
          if (a) { const pxA = a * H / W; if (hd === 'n' || hd === 's') w = hh * pxA; else hh = w / pxA; if (x + w > 1) { w = 1 - x; hh = w / pxA; } if (y + hh > 1) { hh = 1 - y; w = hh * pxA; } if (hd.includes('n')) y = s0.y + s0.h - hh; if (hd.includes('w')) x = s0.x + s0.w - w; }
        }
        this.cropBox = { x, y, w, h: hh }; Object.assign(box.style, { left: cr.left - sr.left + x * W + 'px', top: cr.top - sr.top + y * H + 'px', width: w * W + 'px', height: hh * H + 'px' });
      };
      const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); };
      box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up);
    });
  },
  stageDown(e, cv) {
    const r = this.recipe; const cr = cv.getBoundingClientRect(); const nx = (e.clientX - cr.left) / cr.width, ny = (e.clientY - cr.top) / cr.height;
    if (this.compare && !this.mode) { const mv = ev => { this.split = clamp((ev.clientX - cr.left) / cr.width, 0, 1); this.draw(); }; mv(e); const st = e.currentTarget; st.setPointerCapture(e.pointerId); st.onpointermove = mv; st.onpointerup = () => { st.onpointermove = null; }; return; }
    if (nx < 0 || ny < 0 || nx > 1 || ny > 1) return;
    const ox = r.crop ? r.crop.x + nx * r.crop.w : nx, oy = r.crop ? r.crop.y + ny * r.crop.h : ny;
    if (this.mode === 'redeye') { this.snap(); r.redeye.push({ x: round(ox, 5), y: round(oy, 5), r: this.reR || 0.02 }); this.render(); }
    if (this.mode === 'bg') { this.snap(); r.bg = { tol: 40, color: '#ffffff', seeds: [], ...(r.bg || {}) }; r.bg.seeds.push({ x: round(ox, 5), y: round(oy, 5) }); this.render(); }
  },
  async saveCopy() {
    if (!this.photo) return; const ed = this.editing; let mode = 'new';
    if (ed && ed.parentId && ed.source === 'edited') { let m = null; await UI.modal({ title: t('Save edited copy'), body: `<p>${esc(t('This photo is already an edited copy.'))}</p>`, buttons: [{ label: t('Cancel') }, { label: t('Save as new copy'), onClick: () => { m = 'new'; } }, { label: t('Update this copy'), cls: 'primary', onClick: () => { m = 'update'; } }] }); if (!m) return; mode = m; }
    try {
      const c = await this.renderFull(); const isPng = this.photo.type === 'image/png'; const blob = await ImgMeta.withDpi(await canvasToBlob(c, isPng ? 'image/png' : 'image/jpeg', 0.95), 300);
      const base = this.photo.name.replace(/\.[^.]+$/, ''); const name = `${base} (${t('edited')}).${isPng ? 'png' : 'jpg'}`;
      const file = new File([blob], name, { type: blob.type, lastModified: Date.now() });
      let rec;
      if (mode === 'update') { rec = ed; await Photos.addBlob(rec.id, blob); Object.assign(rec, { width: c.width, height: c.height, size: blob.size, thumb: await PhotoImporter.makeThumb(c), edits: clone(this.recipe), modified: Date.now(), hash: PhotoImporter.dhash(c) }); Img.forget(rec.id); Img.thumbs.delete(rec.id); await Photos.save(rec); }
      else { rec = await PhotoImporter.processFile(file, { source: 'edited', parentId: this.photo.id, edits: clone(this.recipe), folder: this.photo.folder, album: null }); rec.albums = [...(this.photo.albums || [])]; rec.dupOf = null; await Photos.save(rec); this.editing = rec; }
      c.width = c.height = 0; UI.toast(t('Edited copy saved to the library. The original is unchanged.'), 'ok'); this.render();
    } catch (e) { console.error(e); UI.toast(t('Save failed') + ': ' + e.message, 'bad', 6000); }
  },
  async exportDialog() {
    let o = null; const os = this.outputSize();
    await UI.modal({ title: t('Export image'), body: `<div class="form"><label>${esc(t('Format'))}</label><select data-k="fmt">${UI.selectOptions([['jpeg', 'JPEG'], ['png', 'PNG'], ['webp', 'WEBP']], 'jpeg')}</select><label>${esc(t('Quality'))}</label><select data-k="q">${UI.selectOptions([[0.8, '80%'], [0.9, '90%'], [0.95, '95%'], [1, '100%']], 0.95)}</select><label>DPI</label><select data-k="dpi">${UI.selectOptions([[150, 150], [200, 200], [300, 300], [600, 600]], 300)}</select></div><p class="small muted">${os.w} × ${os.h} px · ${esc(t('original resolution is kept unless you resize'))}</p>`, buttons: [{ label: t('Cancel') }, { label: t('Export'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.value); } }] });
    if (!o) return; try { const c = await this.renderFull(); const blob = await ImgMeta.withDpi(await canvasToBlob(c, 'image/' + o.fmt, +o.q), +o.dpi); download(blob, this.photo.name.replace(/\.[^.]+$/, '') + '-edit.' + (o.fmt === 'jpeg' ? 'jpg' : o.fmt)); c.width = c.height = 0; } catch (e) { UI.toast(t('Export failed') + ': ' + e.message, 'bad'); }
  }
};
