/* ==========================================================================
   Posts & posters from ordinary photos, large posters tiled over several
   sheets (A4 …) with overlap, crop marks and an assembly guide, and a
   photo splitter for Instagram carousels / profile grids.
   ========================================================================== */

/* Minimal ZIP writer (store, no compression): files = [{ name, data:Uint8Array }] */
const ZipWriter = {
  build(files) {
    const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
    const d = new Date(); const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name); const crc = ImgMeta.crc(f.data); const n = f.data.length;
      const lh = new Uint8Array(30 + name.length); const v = new DataView(lh.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, time, true); v.setUint16(12, date, true);
      v.setUint32(14, crc, true); v.setUint32(18, n, true); v.setUint32(22, n, true); v.setUint16(26, name.length, true); v.setUint16(28, 0, true); lh.set(name, 30);
      const ch = new Uint8Array(46 + name.length); const c = new DataView(ch.buffer);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true); ch.set(name, 46);
      parts.push(lh, f.data); central.push(ch); off += lh.length + n;
    }
    const csize = central.reduce((a, b) => a + b.length, 0); const end = new Uint8Array(22); const e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
};

/* Photo cover-cropped into a W×H mm box with pan px/py in −1…1 (same maths as CanvasEngine.geom). */
function coverGeom(rec, W, H, px = 0, py = 0) {
  const S = Math.max(W / rec.width, H / rec.height); const dw = rec.width * S, dh = rec.height * S;
  return { S, dw, dh, cx: W / 2 + px * (dw - W) / 2, cy: H / 2 + py * (dh - H) / 2 };
}

/* --------------------------------------------------------------------------
   PostMaker: social media posts, flyers and posters from template styles
   -------------------------------------------------------------------------- */
const PX_DPI = 150; // social sizes are stored in mm so that rendering at 150 DPI gives the exact pixel size
const PostMaker = {
  SIZES: [
    ['ig-sq', 'Instagram post (square)', 1080, 1080, 'px'], ['ig-45', 'Instagram portrait (4:5)', 1080, 1350, 'px'], ['story', 'Story / Reels / Status (9:16)', 1080, 1920, 'px'],
    ['fb', 'Facebook post (landscape)', 1200, 630, 'px'], ['x', 'X / Twitter post (16:9)', 1600, 900, 'px'], ['yt', 'YouTube thumbnail', 1280, 720, 'px'],
    ['a5', 'A5 flyer', 148, 210, 'mm'], ['a4', 'A4 poster / flyer', 210, 297, 'mm'], ['a3', 'A3 poster', 297, 420, 'mm'], ['p50x70', 'Poster 50 × 70 cm', 500, 700, 'mm']
  ],
  STYLES: [['overlay', 'Title over photo'], ['band', 'Colour band'], ['frame', 'Framed photo'], ['quote', 'Quote'], ['offer', 'Offer / sale'], ['split', 'Split layout'], ['event', 'Event'], ['polaroid', 'Instant photo'], ['grid', 'Several photos'], ['minimal', 'Minimal']],
  size(id) { return this.SIZES.find(s => s[0] === id) || this.SIZES[0]; },
  sizeLabel(s) { return `${t(s[1])} · ${s[2]} × ${s[3]} ${s[4]}`; },
  mm(s) { return s[4] === 'px' ? [round(s[2] * MM_PER_IN / PX_DPI, 4), round(s[3] * MM_PER_IN / PX_DPI, 4)] : [s[2], s[3]]; },
  defaults() { return { size: 'ig-sq', ids: [], title: t('Your title here'), subtitle: t('A short line about the photo'), extra: t('www.example.com · 0770 000 0000'), badge: '-50%', accent: '#e11d48', font: L.lang === 'ar' ? 'naskh' : 'display' }; },
  /** Build a document for style `st` with options o (see defaults). */
  build(st, o) {
    const sz = this.size(o.size); const [W, H] = this.mm(sz);
    const d = TemplateManager.mk('custom', 'portrait', () => { }, { kind: 'post', custom: [W, H], margin: 0, gutter: 0 });
    d.paper.dpi = sz[4] === 'px' ? PX_DPI : 300; d.paper.borderless = true; d.name = (o.title || t('Post')).split('\n')[0].slice(0, 40) + ' · ' + t(sz[1]);
    d.meta.post = { style: st, size: sz[0] }; if (sz[4] === 'px') d.meta.px = [sz[2], sz[3]];
    const e = d.pages[0].elements; const I = DocModel.image, X = DocModel.text, S = DocModel.shape;
    const u = Math.min(W, H) / 100, land = W > H * 1.15; const fs = mm => Math.max(4, Math.round(mm / PT_MM)); const ids = o.ids || []; const ph = i => ids[i] ?? ids[0] ?? null;
    const acc = o.accent || '#e11d48', font = o.font || 'display', bodyFont = font === 'naskh' ? 'naskh' : 'sans';
    const title = (x, y, w, hh, size, ex) => { if (o.title) e.push(X(o.title, x, y, w, hh, { size: fs(size), font, bold: true, color: '#ffffff', lineH: 1.1, ...ex })); };
    const sub = (x, y, w, hh, size, ex) => { if (o.subtitle) e.push(X(o.subtitle, x, y, w, hh, { size: fs(size), font: bodyFont, color: '#f3f4f6', ...ex })); };
    const extra = (x, y, w, hh, size, ex) => { if (o.extra) e.push(X(o.extra, x, y, w, hh, { size: fs(size), font: bodyFont, color: '#ffffff', ...ex })); };
    if (st === 'overlay') {
      e.push(I(ph(0), 0, 0, W, H)); e.push(S('rect', 0, H * 0.4, W, H * 0.6, { fill: '#000000', grad: 'to-top', opacity: 0.85 }));
      e.push(S('rect', W / 2 - u * 8, H * 0.62, u * 16, u * 0.9, { fill: acc }));
      title(W * 0.06, H * 0.64, W * 0.88, H * 0.18, u * 9); sub(W * 0.08, H * 0.82, W * 0.84, H * 0.08, u * 4.2); extra(W * 0.08, H * 0.91, W * 0.84, H * 0.06, u * 3, { color: '#d1d5db' });
    } else if (st === 'band') {
      e.push(I(ph(0), 0, 0, W, H * 0.68)); e.push(S('rect', 0, H * 0.68, W, H * 0.32, { fill: acc }));
      title(W * 0.05, H * 0.7, W * 0.9, H * 0.14, u * 8); sub(W * 0.06, H * 0.84, W * 0.88, H * 0.07, u * 4); extra(W * 0.06, H * 0.92, W * 0.88, H * 0.06, u * 3, { color: '#ffffffcc' });
    } else if (st === 'frame') {
      d.paper.bg = acc; e.push(S('rect', u * 3, u * 3, W - u * 6, H - u * 6, { fill: 'none', stroke: '#ffffff', strokeW: u * 0.5 }));
      title(W * 0.08, H * 0.05, W * 0.84, H * 0.14, u * 8);
      e.push(I(ph(0), W * 0.1, H * 0.2, W * 0.8, H * 0.58, { border: u * 1.6, borderColor: '#ffffff', shadow: true }));
      sub(W * 0.08, H * 0.8, W * 0.84, H * 0.08, u * 4.4); extra(W * 0.08, H * 0.88, W * 0.84, H * 0.06, u * 3);
    } else if (st === 'quote') {
      e.push(I(ph(0), 0, 0, W, H)); e.push(S('rect', 0, 0, W, H, { fill: '#000000', opacity: 0.5 }));
      e.push(X('“', W * 0.4, H * 0.12, W * 0.2, H * 0.18, { size: fs(u * 22), font: 'serif', color: acc, bold: true }));
      title(W * 0.1, H * 0.3, W * 0.8, H * 0.36, u * 7.5, { font: font === 'naskh' ? 'naskh' : 'serif', italic: font !== 'naskh', bold: false });
      e.push(S('rect', W / 2 - u * 6, H * 0.7, u * 12, u * 0.6, { fill: acc })); sub(W * 0.1, H * 0.73, W * 0.8, H * 0.08, u * 4.2); extra(W * 0.1, H * 0.9, W * 0.8, H * 0.06, u * 3, { color: '#d1d5db' });
    } else if (st === 'offer') {
      e.push(I(ph(0), 0, 0, W, H)); e.push(S('rect', 0, H * 0.72, W, H * 0.28, { fill: '#ffffff', opacity: 0.94 }));
      const bs = u * 30; e.push(S('ellipse', W - bs - u * 5, u * 5, bs, bs, { fill: acc, stroke: '#ffffff', strokeW: u * 0.8 }));
      if (o.badge) e.push(X(o.badge, W - bs - u * 5, u * 5, bs, bs, { size: fs(u * 9), font: 'display', bold: true, color: '#ffffff', rot: -8 }));
      title(W * 0.05, H * 0.735, W * 0.9, H * 0.12, u * 7.5, { color: '#111827' }); sub(W * 0.06, H * 0.855, W * 0.88, H * 0.07, u * 4, { color: '#374151' }); extra(W * 0.06, H * 0.925, W * 0.88, H * 0.06, u * 3.2, { color: acc, bold: true });
    } else if (st === 'split') {
      if (land) { e.push(I(ph(0), 0, 0, W * 0.55, H)); e.push(S('rect', W * 0.55, 0, W * 0.45, H, { fill: acc })); const x0 = W * 0.58, w0 = W * 0.39; title(x0, H * 0.18, w0, H * 0.4, u * 9); sub(x0, H * 0.6, w0, H * 0.16, u * 4.5); extra(x0, H * 0.82, w0, H * 0.1, u * 3.4); }
      else { e.push(I(ph(0), 0, 0, W, H * 0.56)); e.push(S('rect', 0, H * 0.56, W, H * 0.44, { fill: acc })); title(W * 0.06, H * 0.59, W * 0.88, H * 0.2, u * 9); sub(W * 0.06, H * 0.8, W * 0.88, H * 0.08, u * 4.4); extra(W * 0.06, H * 0.9, W * 0.88, H * 0.06, u * 3.2); }
    } else if (st === 'event') {
      e.push(I(ph(0), 0, 0, W, H)); e.push(S('rect', 0, 0, W, H * 0.45, { fill: '#000000', grad: 'to-bottom', opacity: 0.8 }));
      title(W * 0.06, H * 0.05, W * 0.88, H * 0.18, u * 9.5); sub(W * 0.08, H * 0.23, W * 0.84, H * 0.08, u * 4.5);
      if (o.extra) { e.push(S('rect', W * 0.08, H * 0.8, W * 0.84, H * 0.13, { fill: '#ffffff', radius: u * 2, opacity: 0.94 })); extra(W * 0.1, H * 0.8, W * 0.8, H * 0.13, u * 4, { color: acc, bold: true }); }
    } else if (st === 'polaroid') {
      d.paper.bg = '#efe9df'; e.push(S('rect', 0, 0, W, u * 2, { fill: acc })); e.push(S('rect', 0, H - u * 2, W, u * 2, { fill: acc }));
      const pw = land ? W * 0.42 : W * 0.7, phh = land ? H * 0.78 : H * 0.62; const pxx = land ? W * 0.06 : (W - pw) / 2, pyy = land ? H * 0.1 : H * 0.07;
      e.push(I(ph(0), pxx, pyy, pw, phh, { rot: -4, border: u * 2.4, borderColor: '#ffffff', shadow: true, caption: ' ', capSize: fs(u * 3) }));
      if (land) { title(W * 0.52, H * 0.2, W * 0.44, H * 0.35, u * 9, { color: acc, font: font === 'display' ? 'script' : font }); sub(W * 0.52, H * 0.58, W * 0.44, H * 0.14, u * 4.5, { color: '#374151' }); extra(W * 0.52, H * 0.76, W * 0.44, H * 0.1, u * 3.4, { color: '#6b7280' }); }
      else { title(W * 0.06, H * 0.72, W * 0.88, H * 0.13, u * 9, { color: acc, font: font === 'display' ? 'script' : font }); sub(W * 0.08, H * 0.85, W * 0.84, H * 0.06, u * 4, { color: '#374151' }); extra(W * 0.08, H * 0.91, W * 0.84, H * 0.05, u * 3, { color: '#6b7280' }); }
    } else if (st === 'grid') {
      d.paper.bg = '#ffffff'; e.push(S('rect', 0, 0, W, H * 0.17, { fill: acc })); title(W * 0.04, H * 0.01, W * 0.92, H * 0.15, u * 7.5);
      const A = { x: u * 3, y: H * 0.17 + u * 3, w: W - u * 6, h: H * 0.83 - u * 6 - (o.subtitle || o.extra ? H * 0.1 : 0) };
      const n = Math.min(Math.max(ids.length, 3), 5); const pat = land ? (n >= 5 ? 'mosaic-5' : n === 4 ? 'hero-3' : 'hero-2') : (n >= 5 ? 'hero-4' : n === 4 ? 'hero-3' : 'hero-2');
      LayoutEngine.cellsFromFractions(LayoutEngine.MIXED[pat], A, u * 2).forEach((c, i) => e.push(I(ids[i] ?? (ids.length ? ids[i % ids.length] : null), round(c.x, 2), round(c.y, 2), round(c.w, 2), round(c.h, 2), { radius: u })));
      sub(W * 0.05, H * 0.9 - u * 3, W * 0.9, H * 0.06, u * 4, { color: '#111827' }); extra(W * 0.05, H * 0.95 - u * 2, W * 0.9, H * 0.045, u * 3, { color: acc });
    } else { // minimal
      d.paper.bg = '#ffffff'; e.push(I(ph(0), u * 6, u * 6, W - u * 12, H * 0.7 - u * 6));
      e.push(S('rect', u * 6, H * 0.74, u * 10, u * 1.2, { fill: acc }));
      title(u * 5, H * 0.76, W - u * 10, H * 0.12, u * 7, { color: '#111827', align: 'left' }); sub(u * 5, H * 0.87, W - u * 10, H * 0.06, u * 3.8, { color: '#4b5563', align: 'left' }); extra(u * 5, H * 0.93, W - u * 10, H * 0.05, u * 3, { color: acc, align: 'left' });
    }
    e.forEach(x => { ['x', 'y', 'w', 'h'].forEach(k => x[k] = round(x[k], 2)); });
    d.meta.tray = ids.filter(Boolean); return d;
  }
};

const PostsView = {
  id: 'posts', title: 'Posts & Posters',
  init(el) { this.el = el; Bus.on('lang', () => { if (App.cur === 'posts') this.render(); }); },
  persist: debounce(function () { Store.kvSet('postState', PostsView.s); }, 400),
  async onShow(p = {}) {
    this.s ||= Object.assign(PostMaker.defaults(), await Store.kvGet('postState', {}));
    this.s.ids = (this.s.ids || []).filter(id => Photos.get(id)); if (p.ids?.length) this.s.ids = p.ids.slice(0, 8);
    this.render();
  },
  async render() {
    const s = this.s, el = this.el; const projects = (await ProjectManager.list()).filter(p => p.kind === 'post');
    el.innerHTML = `<div class="page-pad"><h1>${esc(t('Posts & Posters'))}</h1><p class="sub">${esc(t('Turn ordinary photos into social media posts, flyers and posters: pick a size, write your text, then choose a style. Everything stays editable in the Print Studio.'))}</p>
      <div class="post-wrap"><div class="card post-form">
        <label class="small muted">${esc(t('Size'))}</label><select data-k="size">${PostMaker.SIZES.map(z => `<option value="${z[0]}" ${s.size === z[0] ? 'selected' : ''}>${esc(PostMaker.sizeLabel(z))}</option>`).join('')}</select>
        <label class="small muted">${esc(t('Photos'))}</label><div class="post-photos">${s.ids.map(id => `<img src="${Img.thumb(Photos.get(id))}" alt="">`).join('')}<button class="btn sm" data-a="pick">${icon('image')}${esc(s.ids.length ? t('Change') : t('Choose photos'))}</button></div>
        <label class="small muted">${esc(t('Title'))}</label><textarea rows="2" data-k="title" dir="auto">${esc(s.title)}</textarea>
        <label class="small muted">${esc(t('Subtitle'))}</label><input type="text" data-k="subtitle" dir="auto" value="${esc(s.subtitle)}">
        <label class="small muted">${esc(t('Extra line (date, phone, website…)'))}</label><input type="text" data-k="extra" dir="auto" value="${esc(s.extra)}">
        <label class="small muted">${esc(t('Badge text (offer style)'))}</label><input type="text" data-k="badge" dir="auto" value="${esc(s.badge)}">
        <div class="row"><div class="col"><label class="small muted">${esc(t('Accent colour'))}</label><input type="color" data-k="accent" value="${esc(s.accent)}"></div>
        <div class="col grow"><label class="small muted">${esc(t('Font'))}</label><select data-k="font">${UI.selectOptions([['display', 'Display'], ['sans', 'Sans'], ['serif', 'Serif'], ['script', 'Script'], ['naskh', 'Naskh (Arabic)']], s.font)}</select></div></div>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-a="tiles">${icon('grid')}${esc(t('Poster on A4 sheets'))}</button><button class="btn sm" data-a="split">${icon('collage')}${esc(t('Split photo for Instagram'))}</button></div>
      </div>
      <div class="grow"><h2 style="margin-top:0">${esc(t('Choose a style'))}</h2><div class="tpl-grid" data-styles>${PostMaker.STYLES.map(([id, name]) => `<div class="tpl" data-st="${id}" style="cursor:pointer"><div class="pv"></div><div class="info"><b>${esc(t(name))}</b><div class="acts"><button class="btn sm primary">${esc(t('Use'))}</button></div></div></div>`).join('')}</div></div></div>
      ${projects.length ? `<h2>${esc(t('Your projects'))}</h2><div class="tpl-grid">${projects.map(p => `<div class="tpl" data-open="${p.id}" style="cursor:pointer"><div class="pv">${p.thumb ? `<img src="${p.thumb}" style="max-width:100%;max-height:134px">` : ''}</div><div class="info"><b>${esc(p.name)}</b><span class="small muted">${fmtDate(p.updated)}</span></div></div>`).join('')}</div>` : ''}</div>`;
    $$('[data-k]', el).forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => { s[i.dataset.k] = i.value; this.persist(); this.previews(); }));
    $('[data-a="pick"]', el).onclick = async () => { const ids = await pickPhotos({ title: t('Photos for the post (the first is the main photo)'), preselect: s.ids }); if (ids) { s.ids = ids.slice(0, 8); this.persist(); this.render(); } };
    $('[data-a="tiles"]', el).onclick = () => App.go('tiles', s.ids[0] ? { id: s.ids[0] } : {});
    $('[data-a="split"]', el).onclick = () => PhotoSplitter.open(s.ids[0]);
    $$('[data-st]', el).forEach(c => c.onclick = () => this.create(c.dataset.st));
    $$('[data-open]', el).forEach(c => c.onclick = () => App.go('studio', { open: c.dataset.open }));
    this.previews();
  },
  previews: debounce(async function () {
    const v = PostsView, s = v.s; const tk = (v._tk = (v._tk || 0) + 1);
    for (const c of $$('[data-st]', v.el)) {
      if (tk !== v._tk) return; try { const d = PostMaker.build(c.dataset.st, s); const cv = await TemplateManager.renderThumb(d, 170, 170); if (tk !== v._tk || !c.isConnected) return; cv.style.maxWidth = '100%'; cv.style.width = Math.round(cv.width / (devicePixelRatio || 1)) + 'px'; const pv = $('.pv', c); pv.innerHTML = ''; pv.appendChild(cv); } catch (e) { console.warn(e); }
    }
  }, 250),
  create(st) {
    const s = this.s; const d = PostMaker.build(st, s); d.name = d.name || t('Post');
    App.go('studio', { doc: d, fresh: true });
    UI.toast(d.meta.px ? t('Edit texts and photos in the studio. Export with JPG/PNG at 150 DPI to get exactly {w} × {h} px.', { w: d.meta.px[0], h: d.meta.px[1] }) : t('Edit texts and photos in the studio, then print or export a PDF.'), 'ok', 6000);
  }
};

/* --------------------------------------------------------------------------
   PosterTiler: one photo (or a Studio design) printed large across many sheets
   -------------------------------------------------------------------------- */
const PosterTiler = {
  id: 'tiles', title: 'Poster on A4 sheets',
  POSTERS: [['A2', 'A2 (42 × 59.4 cm)', 420, 594], ['A1', 'A1 (59.4 × 84.1 cm)', 594, 841], ['A0', 'A0 (84.1 × 118.9 cm)', 841, 1189], ['50x70', '50 × 70 cm', 500, 700], ['60x90', '60 × 90 cm', 600, 900], ['70x100', '70 × 100 cm', 700, 1000], ['custom', 'Custom', 0, 0]],
  SHEETS: ['A4', 'A3', 'Letter', 'Legal', 'A5'],
  defaults() { return { photo: null, mode: 'sheets', cols: 2, rows: 2, widthCm: 60, poster: 'A2', customW: 600, customH: 800, posterLand: false, fill: true, paper: 'A4', orient: 'auto', margin: 6, overlap: 10, px: 0, py: 0, guide: true, labels: true, marks: true, overlapLines: true }; },
  init(el) { this.el = el; Bus.on('lang', () => { if (App.cur === 'tiles') this.render(); }); },
  persist: debounce(function () { Store.kvSet('tileState', PosterTiler.s); }, 400),
  async onShow(p = {}) {
    this.s ||= Object.assign(this.defaults(), await Store.kvGet('tileState', {}));
    if (this.s.photo && !Photos.get(this.s.photo)) this.s.photo = null;
    if (p.id) { this.s.photo = p.id; this.s.px = this.s.py = 0; }
    if (p.sizeMm) Object.assign(this.s, { mode: 'size', poster: 'custom', customW: round(p.sizeMm[0], 1), customH: round(p.sizeMm[1], 1), posterLand: p.sizeMm[0] > p.sizeMm[1], fill: true });
    this.render();
  },
  /** Geometry for one sheet orientation. */
  calcFor(orient) {
    const s = this.s, rec = Photos.get(s.photo); const pp = paperById(s.paper); let SW = pp.w, SH = pp.h; if (orient === 'landscape') [SW, SH] = [SH, SW];
    const m = clamp(+s.margin || 0, 0, 30), ov = clamp(+s.overlap || 0, 0, 50); const tw0 = SW - 2 * m, th0 = SH - 2 * m; const stepx = Math.max(10, tw0 - ov), stepy = Math.max(10, th0 - ov);
    const asp = rec ? rec.width / rec.height : 2 / 3; let C, R, W, H;
    if (s.mode === 'sheets') {
      C = clamp(Math.round(+s.cols) || 1, 1, 20); R = clamp(Math.round(+s.rows) || 1, 1, 20); const Wm = tw0 + (C - 1) * stepx, Hm = th0 + (R - 1) * stepy;
      if (s.fill) { W = Wm; H = Hm; } else if (Wm / Hm > asp) { H = Hm; W = H * asp; } else { W = Wm; H = W / asp; }
    } else {
      if (s.mode === 'width') { W = clamp(+s.widthCm || 10, 5, 1000) * 10; H = W / asp; }
      else { const P = this.POSTERS.find(x => x[0] === s.poster) || this.POSTERS[0]; W = P[0] === 'custom' ? clamp(+s.customW || 100, 20, 10000) : P[2]; H = P[0] === 'custom' ? clamp(+s.customH || 100, 20, 10000) : P[3]; if (P[0] !== 'custom' && s.posterLand !== (W > H)) [W, H] = [H, W]; }
      C = W <= tw0 + 0.01 ? 1 : Math.ceil((W - tw0) / stepx - 1e-6) + 1; R = H <= th0 + 0.01 ? 1 : Math.ceil((H - th0) / stepy - 1e-6) + 1;
    }
    return { orient, SW, SH, m, ov, tw0, th0, stepx, stepy, C, R, W: round(W, 2), H: round(H, 2), n: C * R };
  },
  calc() {
    const s = this.s; if (s.orient !== 'auto') return this.calcFor(s.orient);
    const a = this.calcFor('portrait'), b = this.calcFor('landscape'); const rec = Photos.get(s.photo);
    if (s.mode === 'sheets') { if (!s.fill || !rec) return a.W * a.H >= b.W * b.H ? a : b; const asp = Math.log(rec.width / rec.height); return Math.abs(Math.log(a.W / a.H) - asp) <= Math.abs(Math.log(b.W / b.H) - asp) ? a : b; }
    return b.n < a.n ? b : a;
  },
  tiles(g) { const out = []; for (let r = 0; r < g.R; r++) for (let c = 0; c < g.C; c++) { const tx = c * g.stepx, ty = r * g.stepy; const tw = Math.min(g.tw0, g.W - tx), th = Math.min(g.th0, g.H - ty); if (tw > 0.5 && th > 0.5) out.push({ r, c, tx, ty, tw, th, label: this.label(r, c) }); } return out; },
  label(r, c) { let s = '', n = r; do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s + (c + 1); },
  effDpi(g) { const rec = Photos.get(this.s.photo); if (!rec) return 0; return Math.round(MM_PER_IN / Math.max(g.W / rec.width, g.H / rec.height)); },
  render() {
    const s = this.s, el = this.el; const rec = s.photo && Photos.get(s.photo);
    const num = (k, v, min, max, step = 1, unit = '') => `<div class="u"><input type="number" data-k="${k}" value="${v}" min="${min}" max="${max}" step="${step}">${unit ? `<span>${unit}</span>` : ''}</div>`;
    el.innerHTML = `
      <div class="dz-toolbar"><b class="hide-m" style="padding:0 6px">${esc(t('Large poster on several sheets'))}</b><span class="grow"></span>
        <button class="btn sm" data-a="pick">${icon('image')}<span>${esc(t('Choose photo'))}</span></button>
        <button class="btn sm" data-a="studio" ${rec ? '' : 'disabled'}>${icon('layout')}<span>${esc(t('Open in Print Studio'))}</span></button>
        <button class="btn sm" data-a="pdf" ${rec ? '' : 'disabled'}>${icon('file')}<span>PDF</span></button>
        <button class="btn sm primary" data-a="print" ${rec ? '' : 'disabled'}>${icon('printer')}<span>${esc(t('Print sheets'))}</span></button></div>
      <div class="pp-wrap">
        <div class="pp-stage">${rec ? `<canvas class="tile-prev" data-prev></canvas><div class="small" data-info style="max-width:560px;text-align:center"></div>` : `<div class="card" style="max-width:440px;text-align:center"><p>${esc(t('Print one photo as a big poster split over several A4 sheets, with overlap for gluing, crop marks, sheet labels and an assembly guide. You can also send a design from the Print Studio here (Project menu → Print as large poster).'))}</p><button class="btn primary" data-a="pick">${icon('image')}${esc(t('Choose photo'))}</button></div>`}</div>
        <div class="dz-right" style="position:static;transform:none;height:auto"><div class="props">
          <h4>${esc(t('Poster size'))}</h4>
          <select data-k="mode" style="width:100%">${UI.selectOptions([['sheets', t('By number of sheets')], ['width', t('By poster width')], ['size', t('Standard poster size')]], s.mode)}</select>
          ${s.mode === 'sheets' ? `<div class="pf" style="margin-top:6px"><label>${esc(t('Columns × rows'))}</label><div class="pf2">${num('cols', s.cols, 1, 20)}${num('rows', s.rows, 1, 20)}</div></div>
            <label class="chk"><input type="checkbox" data-k="fill" ${s.fill ? 'checked' : ''}> ${esc(t('Fill all sheets (crops the photo)'))}</label>` : ''}
          ${s.mode === 'width' ? `<div class="pf" style="margin-top:6px"><label>${esc(t('Width'))}</label><div class="pf2">${num('widthCm', s.widthCm, 5, 1000, 1, 'cm')}</div></div><p class="small muted">${esc(t('Height follows the photo, nothing is cropped.'))}</p>` : ''}
          ${s.mode === 'size' ? `<div class="pf" style="margin-top:6px"><label>${esc(t('Size'))}</label><select data-k="poster">${this.POSTERS.map(p => `<option value="${p[0]}" ${s.poster === p[0] ? 'selected' : ''}>${esc(t(p[1]))}</option>`).join('')}</select></div>
            ${s.poster === 'custom' ? `<div class="pf"><label>${esc(t('Custom size'))}</label><div class="pf2">${num('customW', s.customW, 20, 10000, 1, 'mm')}${num('customH', s.customH, 20, 10000, 1, 'mm')}</div></div>` : `<label class="chk"><input type="checkbox" data-k="posterLand" ${s.posterLand ? 'checked' : ''}> ${esc(t('Landscape poster'))}</label>`}` : ''}
          ${rec && (s.mode !== 'width') ? `<h4>${esc(t('Photo position'))}</h4>
            <div class="slider-row"><label>${esc(t('Horizontal'))}</label><input type="range" min="-1" max="1" step="0.01" data-k="px" value="${s.px}"><output>${round(s.px, 2)}</output></div>
            <div class="slider-row"><label>${esc(t('Vertical'))}</label><input type="range" min="-1" max="1" step="0.01" data-k="py" value="${s.py}"><output>${round(s.py, 2)}</output></div>` : ''}
          <h4>${esc(t('Sheets'))}</h4>
          <div class="pf"><label>${esc(t('Paper'))}</label><select data-k="paper">${UI.selectOptions(this.SHEETS.map(id => [id, t(paperById(id).label)]), s.paper)}</select></div>
          <div class="pf"><label>${esc(t('Orientation'))}</label><select data-k="orient">${UI.selectOptions([['auto', t('Automatic (fewest sheets)')], ['portrait', t('Portrait')], ['landscape', t('Landscape')]], s.orient)}</select></div>
          <div class="pf"><label>${esc(t('Printer margin'))}</label><div class="pf2">${num('margin', s.margin, 0, 30, 0.5, 'mm')}</div></div>
          <div class="pf"><label>${esc(t('Overlap'))}</label><div class="pf2">${num('overlap', s.overlap, 0, 50, 1, 'mm')}</div></div>
          <label class="chk"><input type="checkbox" data-k="marks" ${s.marks ? 'checked' : ''}> ${esc(t('Crop marks'))}</label><br>
          <label class="chk"><input type="checkbox" data-k="overlapLines" ${s.overlapLines ? 'checked' : ''}> ${esc(t('Overlap lines (hidden after gluing)'))}</label><br>
          <label class="chk"><input type="checkbox" data-k="labels" ${s.labels ? 'checked' : ''}> ${esc(t('Sheet labels (A1, A2, B1…)'))}</label><br>
          <label class="chk"><input type="checkbox" data-k="guide" ${s.guide ? 'checked' : ''}> ${esc(t('Assembly guide page'))}</label>
          <div class="note small">${esc(t('Most printers cannot print to the paper edge: keep the printer margin at 5 mm or more. Print at 100% (Actual size) with margins set to None so the sheets line up exactly.'))}</div>
        </div></div>
      </div>`;
    const A = {
      pick: async () => { const ids = await pickPhotos({ multi: false, title: t('Choose the poster photo') }); if (ids) { s.photo = ids[0]; s.px = s.py = 0; this.persist(); this.render(); } },
      studio: () => App.go('studio', { doc: this.buildDoc(), fresh: true }),
      pdf: () => PrintEngine.pdf(this.buildDoc(), { which: 'all', out: 'same', scaling: 'actual', dpi: 200, quality: 0.9 }),
      print: () => PrintEngine.dialog(this.buildDoc(), 0)
    };
    $$('[data-a]', el).forEach(b => b.onclick = () => A[b.dataset.a]());
    $$('[data-k]', el).forEach(i => { const ev = i.type === 'range' ? 'input' : 'change'; i.addEventListener(ev, () => { const k = i.dataset.k; s[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' || i.type === 'range' ? +i.value : i.value; const o = i.parentElement.querySelector('output'); if (o) o.textContent = round(+i.value, 2); this.persist(); if (['mode', 'poster'].includes(k)) this.render(); else this.draw(); }); });
    if (rec) this.draw();
  },
  async draw() {
    const cv = $('[data-prev]', this.el); const s = this.s; const rec = s.photo && Photos.get(s.photo); if (!cv || !rec) return;
    const g = this.calc(); const tiles = this.tiles(g); const maxW = Math.min(innerWidth - (innerWidth < 860 ? 30 : 420), 620), maxH = Math.min(innerHeight - 220, 560);
    const k = Math.min(maxW / g.W, maxH / g.H); const dpr = devicePixelRatio || 1; cv.width = g.W * k * dpr; cv.height = g.H * k * dpr; cv.style.width = g.W * k + 'px'; cv.style.height = g.H * k + 'px';
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, g.W * k, g.H * k);
    try { const bm = await Img.bitmap(s.photo, 1600); const G = coverGeom(rec, g.W, g.H, s.px, s.py); ctx.drawImage(bm, (G.cx - G.dw / 2) * k, (G.cy - G.dh / 2) * k, G.dw * k, G.dh * k); } catch (e) { console.warn(e); }
    ctx.lineWidth = 1.5; ctx.font = `600 ${clamp(Math.min(g.tw0, g.th0) * k * 0.16, 10, 26)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    tiles.forEach(tl => { ctx.fillStyle = 'rgba(37,99,235,.10)'; if (g.ov) { if (tl.c < g.C - 1 && tl.tw >= g.tw0) ctx.fillRect((tl.tx + tl.tw - g.ov) * k, tl.ty * k, g.ov * k, tl.th * k); if (tl.r < g.R - 1 && tl.th >= g.th0) ctx.fillRect(tl.tx * k, (tl.ty + tl.th - g.ov) * k, tl.tw * k, g.ov * k); }
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.setLineDash([]); ctx.strokeRect(tl.tx * k + 0.5, tl.ty * k + 0.5, tl.tw * k - 1, tl.th * k - 1); ctx.strokeStyle = 'rgba(225,29,72,.95)'; ctx.setLineDash([5, 4]); ctx.strokeRect(tl.tx * k + 0.5, tl.ty * k + 0.5, tl.tw * k - 1, tl.th * k - 1);
      const cx = (tl.tx + tl.tw / 2) * k, cy = (tl.ty + tl.th / 2) * k; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(tl.label, cx, cy); });
    const dpi = this.effDpi(g); const q = dpi >= 150 ? ['ok', t('good')] : dpi >= 90 ? ['warn', t('fine from a distance')] : ['bad', t('low, may look blurry')];
    $('[data-info]', this.el).innerHTML = `<b>${esc(t('Poster'))}: ${round(g.W / 10, 1)} × ${round(g.H / 10, 1)} cm</b> · ${esc(t('{n} sheets', { n: tiles.length }))} (${g.C} × ${g.R}) ${esc(s.paper)} ${esc(t(g.orient === 'landscape' ? 'Landscape' : 'Portrait'))}${s.guide ? ' + ' + esc(t('assembly guide')) : ''}<br>${esc(t('Photo resolution at this size'))}: <span class="badge ${q[0]}">${dpi} DPI · ${esc(q[1])}</span>`;
  },
  /** Build a printable document: optional assembly guide page, then one page per sheet. */
  buildDoc() {
    const s = this.s, rec = Photos.get(s.photo); const g = this.calc(); const tiles = this.tiles(g);
    const d = DocModel.newDoc('poster', s.paper, g.orient, `${t('Poster')} ${round(g.W / 10, 1)} × ${round(g.H / 10, 1)} cm · ${tiles.length} × ${s.paper}`);
    d.paper.margins = { t: g.m, r: g.m, b: g.m, l: g.m }; d.paper.gutter = 0; d.paper.cropMarks = !!s.marks && g.m >= 3; d.paper.dpi = 300; d.pages = []; d.meta.tray = [s.photo];
    d.meta.poster = { W: g.W, H: g.H, C: g.C, R: g.R, overlap: g.ov };
    const I = DocModel.image, X = DocModel.text, S = DocModel.shape; const G = coverGeom(rec, g.W, g.H, s.px, s.py); const P = d.paper;
    if (s.guide) {
      const pg = DocModel.newPage(); const e = pg.elements; const x0 = g.m + 4, wA = P.w - 2 * x0;
      e.push(X(t('Poster assembly guide'), x0, g.m + 2, wA, 11, { size: 20, bold: true, align: 'left', locked: true }));
      e.push(X(`${t('Poster')}: ${round(g.W / 10, 1)} × ${round(g.H / 10, 1)} cm · ${t('{n} sheets', { n: tiles.length })} (${g.C} × ${g.R}) ${s.paper} · ${t('Overlap')}: ${g.ov} mm`, x0, g.m + 13, wA, 7, { size: 10, align: 'left', color: '#444444', locked: true }));
      const boxH = P.h * (P.h > P.w ? 0.5 : 0.52); const k = Math.min(wA / g.W, boxH / g.H); const tw = g.W * k, th = g.H * k; const ax = x0 + (wA - tw) / 2, ay = g.m + 23;
      e.push(I(s.photo, ax, ay, tw, th, { px: s.px, py: s.py, locked: true }));
      tiles.forEach(tl => { e.push(S('rect', ax + tl.tx * k, ay + tl.ty * k, tl.tw * k, tl.th * k, { fill: 'none', stroke: '#e11d48', strokeW: 0.35, locked: true })); const lw = Math.min(14, tl.tw * k * 0.8), lh = Math.min(7, tl.th * k * 0.5); e.push(X(tl.label, ax + (tl.tx + tl.tw / 2) * k - lw / 2, ay + (tl.ty + tl.th / 2) * k - lh / 2, lw, lh, { size: clamp(Math.round(lh / PT_MM * 0.75), 5, 14), bold: true, bg: '#ffffff', radius: 1, opacity: 0.9, locked: true })); });
      const steps = [
        t('1. Print every page at 100% (“Actual size”) with margins set to None. Do not use “Fit to page”.'),
        t('2. Each sheet is labelled in its bottom margin: the letter is the row (A = top) and the number is the column (1 = left).'),
        t('3. Cut away the white margin along the crop marks: on every sheet trim the left edge (except column 1) and the top edge (except row A).'),
        t('4. Lay each trimmed sheet over its neighbour so that its edge sits on the dashed overlap line ({o} mm from the edge), then glue or tape it from the back.', { o: g.ov }),
        t('5. Join each row from left to right, then join the rows from top to bottom. Finally trim the outer margins.')
      ].join('\n');
      e.push(X(steps, x0, ay + th + 6, wA, P.h - g.m - (ay + th + 6), { size: 10, align: 'left', valign: 'top', lineH: 1.45, locked: true }));
      d.pages.push(pg);
    }
    for (const tl of tiles) {
      const pg = DocModel.newPage(); const e = pg.elements; const s0 = Math.max(tl.tw / rec.width, tl.th / rec.height); const cxT = G.cx - tl.tx, cyT = G.cy - tl.ty;
      const px = G.dw - tl.tw > 0.01 ? (cxT - tl.tw / 2) / ((G.dw - tl.tw) / 2) : 0, py = G.dh - tl.th > 0.01 ? (cyT - tl.th / 2) / ((G.dh - tl.th) / 2) : 0;
      e.push(I(s.photo, g.m, g.m, round(tl.tw, 3), round(tl.th, 3), { zoom: round(G.S / s0, 6), px: round(px, 6), py: round(py, 6), locked: true }));
      if (g.ov && s.overlapLines) {
        if (tl.c < g.C - 1 && tl.tw >= g.tw0 - 0.01) { const x = g.m + g.tw0 - g.ov; e.push(S('rect', x - 0.15, g.m, 0.3, tl.th, { fill: '#e11d48', opacity: 0.7, locked: true })); if (g.m >= 4) { e.push(S('rect', x - 0.15, g.m - 4, 0.3, 3, { fill: '#000000', locked: true })); e.push(S('rect', x - 0.15, g.m + tl.th + 1, 0.3, 3, { fill: '#000000', locked: true })); } }
        if (tl.r < g.R - 1 && tl.th >= g.th0 - 0.01) { const y = g.m + g.th0 - g.ov; e.push(S('rect', g.m, y - 0.15, tl.tw, 0.3, { fill: '#e11d48', opacity: 0.7, locked: true })); if (g.m >= 4) { e.push(S('rect', g.m - 4, y - 0.15, 3, 0.3, { fill: '#000000', locked: true })); e.push(S('rect', g.m + tl.tw + 1, y - 0.15, 3, 0.3, { fill: '#000000', locked: true })); } }
      }
      if (s.labels && g.m >= 3.5) {
        const lh = Math.min(g.m - 1, 5); const neigh = [tl.c > 0 ? t('left: {l}', { l: this.label(tl.r, tl.c - 1) }) : '', tl.r > 0 ? t('above: {l}', { l: this.label(tl.r - 1, tl.c) }) : ''].filter(Boolean).join(' · ');
        e.push(X(`${tl.label}  ·  ${t('row {r}, column {c}', { r: tl.r + 1, c: tl.c + 1 })}${neigh ? '  ·  ' + neigh : ''}  ·  ${t('sheet {i} of {n}', { i: tiles.indexOf(tl) + 1, n: tiles.length })}`, g.m + 4, g.m + tl.th + (g.m - lh) / 2, Math.max(20, tl.tw - 8), lh, { size: clamp(Math.round(lh / PT_MM * 0.62), 5, 8), align: 'left', color: '#555555', locked: true }));
      }
      d.pages.push(pg);
    }
    return d;
  },
  /** Send a Studio design page here: render it to a library image at a sensible resolution, keep its physical size. */
  async fromDesign(doc, idx) {
    const p = doc.paper; const dpi = Math.max(60, Math.min(300, Math.floor(Math.sqrt(40e6 / ((p.w / MM_PER_IN) * (p.h / MM_PER_IN))))));
    const pr = UI.progress(t('Preparing poster…'));
    try {
      const c = await CanvasEngine.renderPage(doc, idx, dpi); const blob = await ImgMeta.withDpi(await canvasToBlob(c, 'image/jpeg', 0.93), dpi); c.width = c.height = 0;
      const rec = await PhotoImporter.processFile(new File([blob], `${safeName(doc.name)} (${t('poster')}).jpg`, { type: 'image/jpeg' }), { source: 'design' }); rec.dupOf = null; await Photos.save(rec);
      pr.done(); App.go('tiles', { id: rec.id, sizeMm: [p.w, p.h] });
    } catch (e) { pr.done(); UI.toast(t('Export failed') + ': ' + e.message, 'bad', 6000); }
  }
};

/* --------------------------------------------------------------------------
   PhotoSplitter: seamless Instagram carousel or 3-column profile grid
   -------------------------------------------------------------------------- */
const PhotoSplitter = {
  async open(photoId) {
    let id = photoId && Photos.get(photoId) ? photoId : null;
    if (!id) { const ids = await pickPhotos({ multi: false, title: t('Choose a photo to split') }); if (!ids) return; id = ids[0]; }
    const s = Object.assign({ mode: 'carousel', n: 3, aspect: '1', rows: 3, px: 0, py: 0, width: 1080 }, await Store.kvGet('splitState', {}));
    const body = h(`<div><div style="display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:16px" class="pdlg"><div><canvas data-prev style="width:100%;border-radius:6px;background:#eee"></canvas><div class="small muted" data-info style="margin-top:6px"></div></div>
      <div class="form">
        <label>${esc(t('Split for'))}</label><select data-s="mode">${UI.selectOptions([['carousel', t('Carousel (swipe panorama)')], ['grid', t('Profile grid (3 columns)')]], s.mode)}</select>
        <label data-m="carousel">${esc(t('Number of slides'))}</label><input data-m="carousel" type="number" min="2" max="10" data-s="n" value="${s.n}">
        <label data-m="carousel">${esc(t('Slide shape'))}</label><select data-m="carousel" data-s="aspect">${UI.selectOptions([['1', t('Square 1:1')], ['0.8', t('Portrait 4:5')]], s.aspect)}</select>
        <label data-m="grid">${esc(t('Rows'))}</label><input data-m="grid" type="number" min="1" max="6" data-s="rows" value="${s.rows}">
        <label>${esc(t('Horizontal'))}</label><input type="range" min="-1" max="1" step="0.01" data-s="px" value="${s.px}">
        <label>${esc(t('Vertical'))}</label><input type="range" min="-1" max="1" step="0.01" data-s="py" value="${s.py}">
        <label>${esc(t('Image width'))}</label><select data-s="width">${UI.selectOptions([[1080, '1080 px'], [1440, '1440 px'], [2048, '2048 px']], s.width)}</select>
      </div></div><p class="small muted" data-hint></p></div>`);
    if (innerWidth < 760) body.firstElementChild.style.gridTemplateColumns = '1fr';
    const rec = Photos.get(id); const bm = await Img.bitmap(id, 1600);
    const read = () => $$('[data-s]', body).forEach(i => { s[i.dataset.s] = i.type === 'range' || i.type === 'number' ? +i.value : i.value; });
    const geo = () => { const cols = s.mode === 'grid' ? 3 : clamp(Math.round(s.n) || 2, 2, 10), rows = s.mode === 'grid' ? clamp(Math.round(s.rows) || 1, 1, 6) : 1; const a = s.mode === 'grid' ? 1 : +s.aspect || 1; return { cols, rows, a, W: cols * a, H: rows }; };
    const draw = () => {
      read(); $$('[data-m]', body).forEach(e => e.style.display = e.dataset.m === s.mode ? '' : 'none'); const g = geo(); const cv = $('[data-prev]', body); const k = 560 / Math.max(g.W, g.H * 1.3);
      cv.width = g.W * k; cv.height = g.H * k; const ctx = cv.getContext('2d'); const G = coverGeom(rec, g.W, g.H, s.px, s.py);
      ctx.drawImage(bm, (G.cx - G.dw / 2) * k, (G.cy - G.dh / 2) * k, G.dw * k, G.dh * k); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      for (let c = 1; c < g.cols; c++) { ctx.beginPath(); ctx.moveTo(c * g.a * k, 0); ctx.lineTo(c * g.a * k, g.H * k); ctx.stroke(); } for (let r = 1; r < g.rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * k); ctx.lineTo(g.W * k, r * k); ctx.stroke(); }
      const n = g.cols * g.rows; const ph = Math.round(s.width / g.a); const srcPx = rec.width * g.a / G.dw;
      $('[data-info]', body).textContent = `${t('{n} images', { n })} · ${s.width} × ${ph} px` + (srcPx < s.width * 0.75 ? ' · ' + t('the photo is smaller than this, images will be upscaled') : '');
      $('[data-hint]', body).textContent = s.mode === 'grid' ? t('Post the images in the numbered order (01 first). The last one posted appears top-left on your profile.') : t('Add all slides to one carousel post in the numbered order.');
    };
    let ok = false;
    await UI.modal({ title: t('Split photo for Instagram'), size: 'mid', body, onOpen: () => { $$('[data-s]', body).forEach(i => i.addEventListener('input', draw)); draw(); }, buttons: [{ label: t('Cancel') }, { label: t('Download ZIP'), cls: 'primary', onClick: () => { read(); ok = true; } }] });
    Store.kvSet('splitState', { ...s });
    if (!ok) return;
    const pr = UI.progress(t('Creating images…'));
    try {
      const g = geo(); const full = await Img.bitmap(id); const tw = +s.width, th = Math.round(tw / g.a); const k = tw / g.a; // px per poster unit
      const G = coverGeom(rec, g.W, g.H, s.px, s.py); const files = []; const base = safeName(rec.name.replace(/\.[^.]+$/, ''));
      const order = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) order.push([r, c]); if (s.mode === 'grid') order.reverse();
      for (let i = 0; i < order.length; i++) {
        const [r, c] = order[i]; pr.set(i / order.length); const cv = newCanvas(tw, th); const ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        ctx.translate(-c * g.a * k, -r * k); ctx.drawImage(full, (G.cx - G.dw / 2) * k, (G.cy - G.dh / 2) * k, G.dw * k, G.dh * k);
        const data = new Uint8Array(await (await canvasToBlob(cv, 'image/jpeg', 0.92)).arrayBuffer()); cv.width = cv.height = 0;
        files.push({ name: `${base}-${String(i + 1).padStart(2, '0')}${s.mode === 'grid' ? `-r${r + 1}c${c + 1}` : ''}.jpg`, data });
      }
      const zip = ZipWriter.build(files); pr.done(); download(zip, `${base}-${s.mode}.zip`); UI.toast(t('{n} images saved in a ZIP file', { n: files.length }), 'ok');
    } catch (e) { pr.done(); UI.toast(t('Export failed') + ': ' + e.message, 'bad', 6000); }
  }
};
