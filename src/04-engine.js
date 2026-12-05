/* ==========================================================================
   Paper presets + document model
   ========================================================================== */
const PAPERS = [
  { id: 'A3', label: 'A3 (297 × 420 mm)', w: 297, h: 420 }, { id: 'A4', label: 'A4 (210 × 297 mm)', w: 210, h: 297 },
  { id: 'A5', label: 'A5 (148 × 210 mm)', w: 148, h: 210 }, { id: 'A6', label: 'A6 (105 × 148 mm)', w: 105, h: 148 },
  { id: '10x15', label: '10 × 15 cm', w: 100, h: 150 }, { id: '13x18', label: '13 × 18 cm', w: 130, h: 180 },
  { id: '15x20', label: '15 × 20 cm', w: 150, h: 200 }, { id: '20x25', label: '20 × 25 cm', w: 200, h: 250 },
  { id: '20x30', label: '20 × 30 cm', w: 200, h: 300 }, { id: '4x6in', label: '4 × 6 in (101.6 × 152.4 mm)', w: 101.6, h: 152.4 },
  { id: '5x7in', label: '5 × 7 in (127 × 177.8 mm)', w: 127, h: 177.8 }, { id: '8x10in', label: '8 × 10 in (203.2 × 254 mm)', w: 203.2, h: 254 },
  { id: 'Letter', label: 'Letter (8.5 × 11 in)', w: 215.9, h: 279.4 }, { id: 'Legal', label: 'Legal (8.5 × 14 in)', w: 215.9, h: 355.6 },
  { id: 'custom', label: 'Custom', w: 210, h: 297 }
];
const PAPER_TYPES = ['Plain paper', 'Glossy photo paper', 'Semi-gloss / Luster', 'Matte photo paper', 'Fine art paper', 'Card stock', 'Sticker paper'];
const FONTS = { sans: 'system-ui, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Arabic", Tahoma, sans-serif', serif: 'Georgia, "Times New Roman", "Noto Serif", "Amiri", serif', script: '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive', mono: 'ui-monospace, Menlo, Consolas, monospace', naskh: '"Noto Naskh Arabic", "Amiri", "Traditional Arabic", "Arabic Typesetting", serif', display: 'Impact, "Arial Black", "Segoe UI Black", sans-serif' };
const paperById = id => PAPERS.find(p => p.id === id) || PAPERS[1];

const DocModel = {
  newDoc(kind = 'print', paperId = Settings.v.paper, orientation = 'portrait', name) {
    const p = paperById(paperId); let w = p.w, hh = p.h; if (orientation === 'landscape') [w, hh] = [hh, w];
    return {
      id: uid('d'), kind, name: name || t('Untitled') + ' ' + new Date().toLocaleDateString(), created: Date.now(), updated: Date.now(),
      paper: { preset: paperId, w, h: hh, orientation, type: 'Plain paper', margins: { t: 5, r: 5, b: 5, l: 5 }, bleed: 0, borderless: false, cropMarks: false, cutGuides: false, gutter: 4, bg: '#ffffff', dpi: Settings.v.dpi, snap: true, grid: 5, showGrid: false },
      pages: [this.newPage()], meta: {}
    };
  },
  newPage() { return { id: uid('pg'), bg: null, elements: [] }; },
  image(photo, x, y, w, hh, extra) { return Object.assign({ id: uid('e'), type: 'image', x, y, w, h: hh, rot: 0, locked: false, photo: photo || null, fit: 'cover', zoom: 1, px: 0, py: 0, imgRot: 0, flipH: false, border: 0, borderColor: '#ffffff', radius: 0, shadow: false, opacity: 1, caption: '', capSize: 9, capColor: '#222222', capBg: '' }, extra || {}); },
  text(text, x, y, w, hh, extra) { return Object.assign({ id: uid('e'), type: 'text', x, y, w, h: hh, rot: 0, locked: false, text, font: 'sans', size: 24, color: '#222222', align: 'center', valign: 'middle', bold: false, italic: false, bg: '', lineH: 1.2, shadow: false, opacity: 1 }, extra || {}); },
  shape(shape, x, y, w, hh, extra) { return Object.assign({ id: uid('e'), type: 'shape', shape, x, y, w, h: hh, rot: 0, locked: false, fill: '#f3d27a', stroke: '#333333', strokeW: 0, radius: 0, opacity: 1 }, extra || {}); },
  calendar(year, month, x, y, w, hh, extra) { return Object.assign({ id: uid('e'), type: 'calendar', year, month, x, y, w, h: hh, rot: 0, locked: false, lang: 'auto', weekStart: 0, color: '#222222', accent: '#c0392b', font: 'sans', showTitle: true, gridLines: true, events: '', bg: '', opacity: 1 }, extra || {}); },
  printable(paper) { const m = paper.borderless ? { t: 0, r: 0, b: 0, l: 0 } : paper.margins; return { x: m.l, y: m.t, w: paper.w - m.l - m.r, h: paper.h - m.t - m.b }; },
  setPaper(doc, presetId, orientation, cw, ch) {
    const p = doc.paper; p.preset = presetId; p.orientation = orientation || p.orientation;
    let w, hh; if (presetId === 'custom') { w = cw || p.w; hh = ch || p.h; } else { const pp = paperById(presetId); w = pp.w; hh = pp.h; }
    if ((p.orientation === 'landscape') !== (w > hh)) [w, hh] = [hh, w];
    p.w = round(w, 2); p.h = round(hh, 2);
  },
  photoIds(doc) { const s = new Set(); doc.pages.forEach(pg => { if (pg.bgPhoto) s.add(pg.bgPhoto); pg.elements.forEach(e => e.photo && s.add(e.photo)); }); return [...s]; },
  paperLabel(paper) { const pp = paperById(paper.preset); return (paper.preset === 'custom' ? t('Custom') : pp.id) + ` · ${round(paper.w, 1)} × ${round(paper.h, 1)} mm`; }
};

/* ==========================================================================
   CanvasEngine: renders elements & pages at any resolution (mm based)
   ========================================================================== */
const CanvasEngine = {
  /** Image placement inside an area of aw×ah mm. Returns centre (cx,cy) and unrotated draw size (uw,uh) in mm. */
  geom(el, aw, ah, iw, ih) {
    const r90 = (el.imgRot || 0) % 180 !== 0; const ew = r90 ? ih : iw, eh = r90 ? iw : ih;
    let s = el.fit === 'contain' ? Math.min(aw / ew, ah / eh) : Math.max(aw / ew, ah / eh); s *= el.zoom || 1;
    const dw = ew * s, dh = eh * s; const cx = aw / 2 + (el.px || 0) * (dw - aw) / 2, cy = ah / 2 + (el.py || 0) * (dh - ah) / 2;
    return { cx, cy, dw, dh, uw: r90 ? dh : dw, uh: r90 ? dw : dh };
  },
  effDpi(el, rec) { if (!rec) return null; const a = this.imgArea(el); const g = this.geom(el, a.w, a.h, rec.width, rec.height); const r90 = (el.imgRot || 0) % 180 !== 0; return Math.round((r90 ? rec.height : rec.width) / (g.dw / MM_PER_IN)); },
  capH(el) { return el.caption ? el.capSize * PT_MM * 1.9 : 0; },
  imgArea(el) { const b = el.border || 0; return { x: b, y: b, w: Math.max(0.1, el.w - 2 * b), h: Math.max(0.1, el.h - 2 * b - this.capH(el)) }; },
  rrect(ctx, x, y, w, hh, r) { r = Math.max(0, Math.min(r, w / 2, hh / 2)); ctx.beginPath(); if (ctx.roundRect && r) ctx.roundRect(x, y, w, hh, r); else ctx.rect(x, y, w, hh); },
  font(el, sizePx) { return `${el.italic ? 'italic ' : ''}${el.bold ? '700 ' : ''}${Math.max(1, sizePx)}px ${FONTS[el.font] || FONTS.sans}`; },
  wrap(ctx, text, maxW) { const out = []; String(text || '').split('\n').forEach(par => { const words = par.split(/(\s+)/); let line = ''; for (const w of words) { const test = line + w; if (ctx.measureText(test).width > maxW && line.trim()) { out.push(line.trimEnd()); line = w.trimStart(); } else line = test; } out.push(line); }); return out; },
  isRtl(s) { return /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(s || ''); },
  /** Draw element with its top-left at (0,0), unrotated. k = px per mm. */
  drawElementLocal(ctx, el, k, src, opts = {}) {
    const W = el.w * k, H = el.h * k; ctx.save(); ctx.globalAlpha = el.opacity ?? 1;
    if (el.type === 'image') {
      const b = (el.border || 0) * k, R = (el.radius || 0) * k; const a = this.imgArea(el);
      if (el.shadow || b > 0 || el.caption) {
        if (el.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 2.2 * k; ctx.shadowOffsetX = 0.6 * k; ctx.shadowOffsetY = 0.9 * k; }
        ctx.fillStyle = b > 0 || el.caption ? (el.borderColor || '#fff') : '#fff'; this.rrect(ctx, 0, 0, W, H, R); ctx.fill(); ctx.shadowColor = 'transparent';
      }
      ctx.save(); this.rrect(ctx, a.x * k, a.y * k, a.w * k, a.h * k, Math.max(0, (el.radius || 0) - (el.border || 0)) * k); ctx.clip();
      if (src) {
        const rec = Photos.get(el.photo) || { width: src.width, height: src.height };
        const g = this.geom(el, a.w, a.h, rec.width, rec.height);
        ctx.translate((a.x + g.cx) * k, (a.y + g.cy) * k); ctx.rotate((el.imgRot || 0) * Math.PI / 180); if (el.flipH) ctx.scale(-1, 1);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, -g.uw * k / 2, -g.uh * k / 2, g.uw * k, g.uh * k);
      } else if (opts.placeholder) { ctx.fillStyle = '#e8ebef'; ctx.fillRect(a.x * k, a.y * k, a.w * k, a.h * k); ctx.strokeStyle = '#a9b0b9'; ctx.setLineDash([4, 4]); ctx.strokeRect(a.x * k + 1, a.y * k + 1, a.w * k - 2, a.h * k - 2); }
      ctx.restore();
      if (el.caption) {
        const ch = this.capH(el); const y0 = (el.h - (el.border || 0) - ch) * k;
        if (el.capBg) { ctx.fillStyle = el.capBg; ctx.fillRect(b, y0, W - 2 * b, ch * k); }
        ctx.fillStyle = el.capColor || '#222'; ctx.font = this.font({ font: el.capFont || 'sans' }, el.capSize * PT_MM * k); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = this.isRtl(el.caption) ? 'rtl' : 'ltr';
        ctx.fillText(el.caption, W / 2, y0 + ch * k / 2, W - 2 * b - 2 * k);
      }
    } else if (el.type === 'text') {
      if (el.bg) { ctx.fillStyle = el.bg; this.rrect(ctx, 0, 0, W, H, (el.radius || 0) * k); ctx.fill(); }
      const fs = el.size * PT_MM * k; ctx.font = this.font(el, fs); ctx.fillStyle = el.color; ctx.textBaseline = 'middle';
      const rtl = this.isRtl(el.text); ctx.direction = rtl ? 'rtl' : 'ltr'; const pad = 1.5 * k;
      const lines = this.wrap(ctx, el.text, W - 2 * pad); const lh = fs * (el.lineH || 1.2); const total = lines.length * lh;
      let y = el.valign === 'top' ? pad + lh / 2 : el.valign === 'bottom' ? H - pad - total + lh / 2 : H / 2 - total / 2 + lh / 2;
      const al = el.align || 'center'; ctx.textAlign = al === 'center' ? 'center' : (al === 'left') !== rtl ? 'left' : 'right';
      const x = al === 'center' ? W / 2 : al === 'left' ? pad : W - pad;
      if (el.shadow) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 0.8 * k; ctx.shadowOffsetY = 0.3 * k; }
      if (al === 'left' && rtl) ctx.textAlign = 'right';
      for (const ln of lines) { ctx.fillText(ln, al === 'left' && rtl ? W - pad : al === 'right' && rtl ? pad + ctx.measureText(ln).width : x, y); y += lh; }
    } else if (el.type === 'shape') {
      const sw = (el.strokeW || 0) * k; const i = sw / 2; ctx.beginPath();
      if (el.shape === 'ellipse') ctx.ellipse(W / 2, H / 2, Math.max(0, W / 2 - i), Math.max(0, H / 2 - i), 0, 0, Math.PI * 2);
      else if (el.shape === 'line') { ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); }
      else if (el.shape === 'heart') { const w = W, hh = H; ctx.moveTo(w / 2, hh * 0.92); ctx.bezierCurveTo(-w * 0.15, hh * 0.45, w * 0.1, -hh * 0.12, w / 2, hh * 0.25); ctx.bezierCurveTo(w * 0.9, -hh * 0.12, w * 1.15, hh * 0.45, w / 2, hh * 0.92); ctx.closePath(); }
      else if (el.shape === 'star') { for (let j = 0; j < 10; j++) { const r = j % 2 ? 0.4 : 1; const a = -Math.PI / 2 + j * Math.PI / 5; const px = W / 2 + Math.cos(a) * (W / 2 - i) * r, py = H / 2 + Math.sin(a) * (H / 2 - i) * r + H * 0.06; j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); }
      else this.rrect(ctx, i, i, W - sw, H - sw, (el.radius || 0) * k);
      if (el.shape !== 'line' && el.fill && el.fill !== 'none') { ctx.fillStyle = el.grad ? this.gradient(ctx, el, W, H) : el.fill; ctx.fill(); }
      if (sw > 0 || el.shape === 'line') { ctx.lineWidth = Math.max(sw, el.shape === 'line' ? Math.max(1, 0.3 * k) : 0); ctx.strokeStyle = el.stroke; ctx.stroke(); }
    } else if (el.type === 'calendar') { if (el.bg) { ctx.fillStyle = el.bg; ctx.fillRect(0, 0, W, H); } this.drawCalendar(ctx, el, k); }
    ctx.restore();
  },
  /** Linear gradient for shapes: from `fill` to `fill2` (empty = transparent) in direction `grad`. */
  gradient(ctx, el, W, H) {
    const d = { 'to-bottom': [0, 0, 0, H], 'to-top': [0, H, 0, 0], 'to-right': [0, 0, W, 0], 'to-left': [W, 0, 0, 0] }[el.grad] || [0, 0, 0, H];
    const g = ctx.createLinearGradient(...d); const tr = c => { const m = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!m) return 'rgba(0,0,0,0)'; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0)`; };
    g.addColorStop(0, el.fill); g.addColorStop(1, el.fill2 || tr(el.fill)); return g;
  },
  calLocale(el) { const lg = el.lang === 'auto' || !el.lang ? L.lang : el.lang; return lg === 'ar' ? 'ar-u-nu-latn' : lg; },
  drawCalendar(ctx, el, k) {
    const W = el.w * k, H = el.h * k;
    if (el.month >= 0) return this.drawMonth(ctx, 0, 0, W, H, el.year, el.month, el, k, false);
    const cols = W >= H ? 4 : 3, rows = 12 / cols; const gap = 3 * k; const tH = el.showTitle ? Math.min(H * 0.1, 14 * k) : 0;
    if (tH) { ctx.fillStyle = el.color; ctx.font = this.font({ font: el.font, bold: true }, tH * 0.7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(el.year), W / 2, tH / 2); }
    const cw = (W - gap * (cols - 1)) / cols, chh = (H - tH - gap * rows) / rows;
    const rtl = this.calLocale(el).startsWith('ar');
    for (let m = 0; m < 12; m++) { let c = m % cols; if (rtl) c = cols - 1 - c; const r = Math.floor(m / cols); this.drawMonth(ctx, c * (cw + gap), tH + gap + r * (chh + gap), cw, chh, el.year, m, el, k, true); }
  },
  drawMonth(ctx, x0, y0, W, H, year, month, el, k, mini) {
    const loc = this.calLocale(el); const rtl = loc.startsWith('ar');
    const mName = new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(year, month, 1));
    const wd = i => new Intl.DateTimeFormat(loc, { weekday: mini ? 'narrow' : 'short' }).format(new Date(2023, 0, 1 + i));
    const ws = +el.weekStart || 0; const first = (new Date(year, month, 1).getDay() - ws + 7) % 7; const days = new Date(year, month + 1, 0).getDate(); const rows = Math.ceil((first + days) / 7);
    const tH = el.showTitle || mini ? H * (mini ? 0.16 : 0.15) : 0; const wH = H * (mini ? 0.11 : 0.08); const cw = W / 7, ch = (H - tH - wH) / rows;
    const evts = {}; String(el.events || '').split('\n').forEach(l => { const m = l.trim().match(/^(\d{1,2})(?:[\/.-](\d{1,2}))?\s+(.+)$/); if (m) { const d = +m[1], mo = m[2] ? +m[2] - 1 : month; if (mo === month) evts[d] = m[3]; } });
    const weekend = rtl ? 5 : 0;
    ctx.save(); ctx.textBaseline = 'middle';
    if (tH) { ctx.fillStyle = el.accent; ctx.font = this.font({ font: el.font, bold: true }, Math.min(tH * 0.6, W / (mini ? 7 : 9))); ctx.textAlign = 'center'; ctx.fillText(mini ? mName : `${mName} ${year}`, x0 + W / 2, y0 + tH / 2); }
    const colX = c => x0 + (rtl ? (6 - c) : c) * cw;
    ctx.font = this.font({ font: el.font, bold: true }, Math.min(wH * 0.55, cw * 0.4)); ctx.textAlign = 'center';
    for (let c = 0; c < 7; c++) { const d = (c + ws) % 7; ctx.fillStyle = d === weekend ? el.accent : el.color; ctx.fillText(wd(d), colX(c) + cw / 2, y0 + tH + wH / 2); }
    if (el.gridLines && !mini) { ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = Math.max(1, 0.2 * k); for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(x0, y0 + tH + wH + r * ch); ctx.lineTo(x0 + W, y0 + tH + wH + r * ch); ctx.stroke(); } for (let c = 0; c <= 7; c++) { ctx.beginPath(); ctx.moveTo(x0 + c * cw, y0 + tH + wH); ctx.lineTo(x0 + c * cw, y0 + H); ctx.stroke(); } }
    const fs = mini ? Math.min(ch * 0.62, cw * 0.5) : Math.min(ch * 0.32, cw * 0.32);
    for (let d = 1; d <= days; d++) {
      const i = first + d - 1, c = i % 7, r = Math.floor(i / 7); const dow = (c + ws) % 7; const cx = colX(c), cy = y0 + tH + wH + r * ch;
      ctx.fillStyle = dow === weekend || evts[d] ? el.accent : el.color; ctx.font = this.font({ font: el.font, bold: !!evts[d] }, fs);
      if (mini) { ctx.textAlign = 'center'; ctx.fillText(String(d), cx + cw / 2, cy + ch / 2); }
      else {
        ctx.textAlign = rtl ? 'right' : 'left'; ctx.fillText(String(d), rtl ? cx + cw - cw * 0.1 : cx + cw * 0.1, cy + fs * 0.75);
        if (evts[d]) { ctx.font = this.font({ font: el.font }, Math.min(ch * 0.16, cw * 0.14)); ctx.textAlign = 'center'; ctx.direction = this.isRtl(evts[d]) ? 'rtl' : 'ltr'; ctx.fillText(evts[d], cx + cw / 2, cy + ch * 0.75, cw * 0.92); ctx.direction = 'ltr'; }
      }
    }
    ctx.restore();
  },
  /** Image elements extended by bleed when they touch a page edge. */
  bleedRect(el, paper) {
    const bl = paper.bleed || 0; if (!bl || el.type !== 'image' || el.rot) return el; const e = 0.6; const r = { ...el };
    if (el.x <= e) { r.x -= bl; r.w += bl; } if (el.y <= e) { r.y -= bl; r.h += bl; }
    if (el.x + el.w >= paper.w - e) r.w += bl; if (el.y + el.h >= paper.h - e) r.h += bl; return r;
  },
  drawGuides(ctx, doc, page, k, kind) {
    const p = doc.paper; const ims = page.elements.filter(e => e.type === 'image' && !e.rot);
    if (kind === 'cut' && p.cutGuides) {
      const xs = new Set(), ys = new Set(); ims.forEach(e => { xs.add(round(e.x, 2)); xs.add(round(e.x + e.w, 2)); ys.add(round(e.y, 2)); ys.add(round(e.y + e.h, 2)); });
      ctx.save(); ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = Math.max(1, 0.12 * k); ctx.setLineDash([1.5 * k, 1.2 * k]);
      xs.forEach(x => { ctx.beginPath(); ctx.moveTo(x * k, 0); ctx.lineTo(x * k, p.h * k); ctx.stroke(); }); ys.forEach(y => { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(p.w * k, y * k); ctx.stroke(); }); ctx.restore();
    }
    if (kind === 'crop' && p.cropMarks) {
      ctx.save(); ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, 0.15 * k); const o = 1 * k, Lm = 3 * k;
      ims.forEach(e => { const pts = [[e.x, e.y, -1, -1], [e.x + e.w, e.y, 1, -1], [e.x, e.y + e.h, -1, 1], [e.x + e.w, e.y + e.h, 1, 1]]; pts.forEach(([x, y, dx, dy]) => { x *= k; y *= k; ctx.beginPath(); ctx.moveTo(x + dx * o, y); ctx.lineTo(x + dx * (o + Lm), y); ctx.moveTo(x, y + dy * o); ctx.lineTo(x, y + dy * (o + Lm)); ctx.stroke(); }); });
      ctx.restore();
    }
  },
  async loadSrc(el, k, preview) {
    if (el.type !== 'image' || !el.photo || !Photos.get(el.photo)) return null;
    const rec = Photos.get(el.photo); const a = this.imgArea(el); const g = this.geom(el, a.w, a.h, rec.width, rec.height);
    const need = Math.max(g.uw, g.uh) * k * 1.05; return Img.bitmap(el.photo, preview ? Math.min(need, 1600) : need);
  },
  async drawPageBackground(ctx, doc, page, k, preview) {
    ctx.fillStyle = page.bg || doc.paper.bg || '#fff'; ctx.fillRect(0, 0, doc.paper.w * k, doc.paper.h * k);
    if (page.bgPhoto && Photos.get(page.bgPhoto)) { const el = DocModel.image(page.bgPhoto, 0, 0, doc.paper.w, doc.paper.h, { opacity: page.bgOpacity ?? 1 }); const src = await this.loadSrc(el, k, preview); this.drawElementLocal(ctx, el, k, src); }
  },
  /** Render one page to a canvas at `dpi`. */
  async renderPage(doc, idx, dpi, opts = {}) {
    const p = doc.paper, page = doc.pages[idx]; const k = dpi / MM_PER_IN;
    const c = newCanvas(p.w * k, p.h * k); const ctx = c.getContext('2d');
    await this.drawPageBackground(ctx, doc, page, k, opts.preview);
    this.drawGuides(ctx, doc, page, k, 'cut'); this.drawGuides(ctx, doc, page, k, 'crop');
    for (const el0 of page.elements) {
      if (el0.hidden) continue; const el = this.bleedRect(el0, p);
      let src = null; try { src = await this.loadSrc(el, k, opts.preview); } catch (e) { console.warn(e); }
      ctx.save(); ctx.translate((el.x + el.w / 2) * k, (el.y + el.h / 2) * k); ctx.rotate((el.rot || 0) * Math.PI / 180); ctx.translate(-el.w / 2 * k, -el.h / 2 * k);
      this.drawElementLocal(ctx, el, k, src, { placeholder: opts.placeholders }); ctx.restore();
    }
    return c;
  }
};

/* ==========================================================================
   LayoutEngine: automatic arrangement
   ========================================================================== */
const LayoutEngine = {
  SIZES: [['89x127', '9 × 13 cm (3.5 × 5 in)', 89, 127], ['100x150', '10 × 15 cm', 100, 150], ['102x152', '4 × 6 in', 101.6, 152.4], ['130x180', '13 × 18 cm', 130, 180], ['127x178', '5 × 7 in', 127, 177.8], ['150x200', '15 × 20 cm', 150, 200], ['60x90', 'Wallet 6 × 9 cm', 60, 90], ['64x89', 'Wallet 2.5 × 3.5 in', 63.5, 88.9], ['50x50', '5 × 5 cm', 50, 50], ['35x45', '35 × 45 mm', 35, 45], ['51x51', '2 × 2 in', 50.8, 50.8], ['40x60', '40 × 60 mm', 40, 60], ['30x40', '30 × 40 mm', 30, 40], ['25x35', '25 × 35 mm', 25, 35]],
  MIXED: {
    'hero-2': [[0, 0, .62, 1], [.62, 0, .38, .5], [.62, .5, .38, .5]],
    'hero-3': [[0, 0, 1, .6], [0, .6, 1 / 3, .4], [1 / 3, .6, 1 / 3, .4], [2 / 3, .6, 1 / 3, .4]],
    'hero-4': [[0, 0, 1, .55], [0, .55, .5, .225], [.5, .55, .5, .225], [0, .775, .5, .225], [.5, .775, .5, .225]],
    'two-big-4': [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .25, .25], [.25, .5, .25, .25], [0, .75, .25, .25], [.25, .75, .25, .25], [.5, .5, .5, .5]],
    'mosaic-5': [[0, 0, .6, .5], [.6, 0, .4, .25], [.6, .25, .4, .25], [0, .5, .4, .5], [.4, .5, .6, .5]],
    'strip-4': [[0, 0, 1, .25], [0, .25, 1, .25], [0, .5, 1, .25], [0, .75, 1, .25]]
  },
  cellsFromFractions(fr, A, g) {
    return fr.map(([fx, fy, fw, fh]) => { const l = fx > 0.001 ? g / 2 : 0, r = fx + fw < 0.999 ? g / 2 : 0, tp = fy > 0.001 ? g / 2 : 0, b = fy + fh < 0.999 ? g / 2 : 0; return { x: A.x + fx * A.w + l, y: A.y + fy * A.h + tp, w: fw * A.w - l - r, h: fh * A.h - tp - b, r90: false }; });
  },
  bestGrid(n, A, g, aspect) {
    let best = null;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c); const cw = (A.w - (c - 1) * g) / c, ch = (A.h - (r - 1) * g) / r; if (cw <= 0 || ch <= 0) continue;
      let w = cw, hh = ch; if (aspect) { const fit = (asp) => { let ww = cw, hh2 = cw / asp; if (hh2 > ch) { hh2 = ch; ww = ch * asp; } return [ww, hh2]; }; const a1 = fit(aspect), a2 = fit(1 / aspect); [w, hh] = a1[0] * a1[1] >= a2[0] * a2[1] ? a1 : a2; }
      const score = w * hh * n - (c * r - n) * 0.01; if (!best || score > best.score) best = { c, r, w, h: hh, score };
    }
    if (!best) return [];
    const tw = best.c * best.w + (best.c - 1) * g, th = best.r * best.h + (best.r - 1) * g; const ox = A.x + (A.w - tw) / 2, oy = A.y + (A.h - th) / 2; const cells = [];
    for (let i = 0; i < n; i++) { const cc = i % best.c, rr = Math.floor(i / best.c); cells.push({ x: ox + cc * (best.w + g), y: oy + rr * (best.h + g), w: best.w, h: best.h, r90: false }); }
    // centre an incomplete last row
    const lastCount = n - (best.r - 1) * best.c; if (lastCount < best.c) { const shift = (best.c - lastCount) * (best.w + g) / 2; cells.slice(-lastCount).forEach(c => c.x += shift); }
    return cells;
  },
  /** Max number of w×h cells in area with gap g; tries both orientations and mixed strips. */
  maxFit(A, w, hh, g, allowRotate = true) {
    const grid = (W, H, cw, ch) => ({ c: Math.max(0, Math.floor((W + g) / (cw + g))), r: Math.max(0, Math.floor((H + g) / (ch + g))) });
    const cand = [];
    const build = (cw, ch, r90, extra) => {
      const G = grid(A.w, A.h, cw, ch); const cells = []; for (let r = 0; r < G.r; r++) for (let c = 0; c < G.c; c++) cells.push({ x: c * (cw + g), y: r * (ch + g), w: cw, h: ch, r90 });
      if (extra && allowRotate && G.c && G.r) {
        const usedW = G.c * (cw + g), remW = A.w - usedW; const S = grid(remW, A.h, ch, cw); const right = []; for (let r = 0; r < S.r; r++) for (let c = 0; c < S.c; c++) right.push({ x: usedW + c * (cw > ch ? 0 : 0) + c * (ch + g), y: r * (cw + g), w: ch, h: cw, r90: !r90 });
        const usedH = G.r * (ch + g), remH = A.h - usedH; const B = grid(A.w, remH, ch, cw); const bottom = []; for (let r = 0; r < B.r; r++) for (let c = 0; c < B.c; c++) bottom.push({ x: c * (ch + g), y: usedH + r * (cw + g), w: ch, h: cw, r90: !r90 });
        cand.push(cells.concat(right)); cand.push(cells.concat(bottom));
      }
      cand.push(cells);
    };
    build(w, hh, false, true); if (allowRotate && w !== hh) build(hh, w, true, true);
    let best = cand.sort((a, b) => b.length - a.length || (a.some(c => c.r90) ? 1 : 0) - (b.some(c => c.r90) ? 1 : 0))[0] || [];
    if (!best.length) return [];
    const bw = Math.max(...best.map(c => c.x + c.w)), bh = Math.max(...best.map(c => c.y + c.h)); const ox = A.x + (A.w - bw) / 2, oy = A.y + (A.h - bh) / 2;
    return best.map(c => ({ ...c, x: round(ox + c.x, 3), y: round(oy + c.y, 3) }));
  },
  /** Build pages. opts: {mode:'grid'|'fixed'|'mixed'|'single', n, cw, ch, pattern, rotate, repeat, fit, captions} */
  arrange(doc, photoIds, opts) {
    const p = doc.paper; const A = DocModel.printable(p); const g = opts.gap ?? p.gutter; let cells;
    if (opts.mode === 'fixed') cells = this.maxFit(A, opts.cw, opts.ch, g, opts.rotate !== false);
    else if (opts.mode === 'mixed') cells = this.cellsFromFractions(this.MIXED[opts.pattern] || this.MIXED['hero-2'], A, g);
    else cells = this.bestGrid(Math.max(1, opts.n || 1), A, g, opts.aspect || null);
    if (!cells.length) { UI.toast(t('Nothing fits: the photo size is larger than the printable area.'), 'bad'); return false; }
    let list = photoIds.slice(); if (!list.length) list = [null];
    const per = cells.length; const pages = [];
    if (opts.repeat) { list.forEach(pid => pages.push(cells.map(c => this.cellEl(c, pid, opts)))); }
    else { for (let i = 0; i < list.length; i += per) pages.push(cells.map((c, j) => this.cellEl(c, list[i + j] ?? null, opts)).filter((e, j) => list[i + j] !== undefined || opts.keepEmpty || i === 0)); }
    return pages;
  },
  cellEl(c, pid, opts) {
    const el = DocModel.image(pid, round(c.x, 3), round(c.y, 3), round(c.w, 3), round(c.h, 3), { fit: opts.fit || 'cover' });
    const rec = pid && Photos.get(pid);
    if (c.r90) el.imgRot = 90;
    else if (rec && opts.autoRotate !== false && opts.mode !== 'fixed') { const cellLand = c.w > c.h * 1.05, phLand = rec.width > rec.height * 1.05, cellPor = c.h > c.w * 1.05, phPor = rec.height > rec.width * 1.05; if ((cellLand && phPor) || (cellPor && phLand)) el.imgRot = 90; }
    else if (rec && opts.mode === 'fixed' && opts.autoRotate !== false) { const cellLand = c.w > c.h, phLand = rec.width > rec.height; if (cellLand !== phLand && rec.width !== rec.height) el.imgRot = (el.imgRot + 90) % 180; }
    if (opts.captions && rec) el.caption = rec.name.replace(/\.[^.]+$/, '');
    return el;
  }
};

/* ==========================================================================
   PDF writer (no external library): one JPEG per page, exact physical size
   ========================================================================== */
const PdfWriter = {
  async build(sheets, title = 'Photo Studio') {
    // sheets: [{ wMM, hMM, items:[{ jpeg:Uint8Array, pxW, pxH, x, y, w, h (mm, from top-left) }] }]
    const enc = new TextEncoder(); const parts = []; const offsets = []; let pos = 0;
    const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); pos += b.length; };
    const obj = (n, body) => { offsets[n] = pos; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
    const pt = mm => round(mm * 72 / MM_PER_IN, 4);
    push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    let n = 3; const pageIds = []; const plan = [];
    for (const s of sheets) { const pg = n++, ct = n++; const ims = s.items.map(() => n++); pageIds.push(pg); plan.push({ s, pg, ct, ims }); }
    const info = n++;
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push(`<< /Type /Pages /Kids [${pageIds.map(i => i + ' 0 R').join(' ')}] /Count ${pageIds.length} >>`));
    for (const { s, pg, ct, ims } of plan) {
      const W = pt(s.wMM), H = pt(s.hMM);
      obj(pg, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << ${ims.map((id, i) => `/Im${i} ${id} 0 R`).join(' ')} >> /ProcSet [/PDF /ImageC] >> /Contents ${ct} 0 R >>`));
      const content = s.items.map((it, i) => `q ${pt(it.w)} 0 0 ${pt(it.h)} ${pt(it.x)} ${round(H - pt(it.y) - pt(it.h), 4)} cm /Im${i} Do Q`).join('\n');
      obj(ct, () => { push(`<< /Length ${content.length} >>\nstream\n`); push(content); push('\nendstream'); });
      s.items.forEach((it, i) => obj(ims[i], () => { push(`<< /Type /XObject /Subtype /Image /Width ${it.pxW} /Height ${it.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${it.jpeg.length} >>\nstream\n`); push(it.jpeg); push('\nendstream'); }));
    }
    const hex = s => '<FEFF' + [...String(s)].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
    const d = new Date(); const ds = `D:${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
    obj(info, () => push(`<< /Title ${hex(title)} /Producer (Photo Studio offline) /CreationDate (${ds}) >>`));
    const xref = pos; push(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) push(String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${n} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
};

/* Image metadata helpers: embed DPI in JPEG (JFIF) / PNG (pHYs) */
const ImgMeta = {
  crcTable: null,
  crc(bytes) { if (!this.crcTable) { this.crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; this.crcTable[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (const b of bytes) c = this.crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; },
  async withDpi(blob, dpi) {
    const u8 = new Uint8Array(await blob.arrayBuffer());
    if (blob.type === 'image/jpeg' && u8[2] === 0xFF && u8[3] === 0xE0 && u8[6] === 0x4A && u8[7] === 0x46) { u8[13] = 1; u8[14] = dpi >> 8; u8[15] = dpi & 255; u8[16] = dpi >> 8; u8[17] = dpi & 255; return new Blob([u8], { type: blob.type }); }
    if (blob.type === 'image/png') {
      const ppm = Math.round(dpi / 0.0254); const chunk = new Uint8Array(21); const dv = new DataView(chunk.buffer); dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1; dv.setUint32(17, this.crc(chunk.subarray(4, 17)));
      return new Blob([u8.subarray(0, 33), chunk, u8.subarray(33)], { type: 'image/png' });
    }
    return blob;
  }
};
