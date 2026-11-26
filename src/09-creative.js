/* ==========================================================================
   TemplateManager + creative modules (collage, album, calendar, cards, products)
   ========================================================================== */
const TemplateManager = {
  user: [],
  async load() { this.user = (await Store.all('templates')).sort((a, b) => b.created - a.created); },
  mk(paper, orient, fn, opts = {}) { const d = DocModel.newDoc(opts.kind || 'print', paper, orient); if (opts.custom) { d.paper.preset = 'custom'; d.paper.w = opts.custom[0]; d.paper.h = opts.custom[1]; d.paper.orientation = d.paper.w > d.paper.h ? 'landscape' : 'portrait'; } if (opts.margin != null) d.paper.margins = { t: opts.margin, r: opts.margin, b: opts.margin, l: opts.margin }; if (opts.gutter != null) d.paper.gutter = opts.gutter; if (opts.bg) d.paper.bg = opts.bg; fn(d, d.pages[0].elements, d.paper); return d; },
  gridEls(d, n, o = {}) { return LayoutEngine.bestGrid(n, DocModel.printable(d.paper), d.paper.gutter, o.aspect).map(c => DocModel.image(null, round(c.x, 2), round(c.y, 2), round(c.w, 2), round(c.h, 2), o.el)); },
  mixEls(d, pat, o = {}) { return LayoutEngine.cellsFromFractions(LayoutEngine.MIXED[pat], o.area || DocModel.printable(d.paper), d.paper.gutter).map(c => DocModel.image(null, round(c.x, 2), round(c.y, 2), round(c.w, 2), round(c.h, 2), o.el)); },
  builtins() {
    const T = []; const add = (id, cat, name, make, extra) => T.push({ id, cat, name, builtin: true, make, ...extra });
    const I = DocModel.image, X = DocModel.text, S = DocModel.shape;
    // ---- photo printing
    add('pr-10x15-a4', 'print', '10 × 15 cm prints on A4', () => this.mk('A4', 'portrait', (d, e) => e.push(...LayoutEngine.maxFit(DocModel.printable(d.paper), 100, 150, 3, true).map(c => I(null, c.x, c.y, c.w, c.h, { imgRot: c.r90 ? 90 : 0 }))), { margin: 4, gutter: 3 }));
    add('pr-9x13-a4', 'print', '9 × 13 cm prints on A4', () => this.mk('A4', 'portrait', (d, e) => e.push(...LayoutEngine.maxFit(DocModel.printable(d.paper), 89, 127, 3, true).map(c => I(null, c.x, c.y, c.w, c.h, { imgRot: c.r90 ? 90 : 0 }))), { margin: 4, gutter: 3 }));
    add('pr-wallet-letter', 'print', 'Wallet prints on Letter', () => this.mk('Letter', 'portrait', (d, e) => e.push(...LayoutEngine.maxFit(DocModel.printable(d.paper), 63.5, 88.9, 3, false).map(c => I(null, c.x, c.y, c.w, c.h))), { margin: 6, gutter: 3 }));
    add('pr-borderless-10x15', 'print', 'Borderless 10 × 15 cm', () => this.mk('10x15', 'portrait', (d, e) => { d.paper.borderless = true; d.paper.bleed = 1; d.paper.type = 'Glossy photo paper'; e.push(I(null, 0, 0, d.paper.w, d.paper.h)); }));
    add('pr-white-border-13x18', 'print', '13 × 18 cm with white border', () => this.mk('13x18', 'portrait', (d, e) => e.push(I(null, 8, 8, d.paper.w - 16, d.paper.h - 16)), { margin: 8 }));
    add('pr-contact-a4', 'product', 'Contact sheet A4', () => this.mk('A4', 'portrait', (d, e) => { e.push(X(t('Contact sheet'), 10, 6, 190, 10, { size: 14, bold: true, align: 'left' })); const A = { x: 10, y: 18, w: 190, h: 270 }; LayoutEngine.bestGrid(30, A, 3, 1).forEach(c => e.push(I(null, c.x, c.y, c.w, c.h, { fit: 'contain', caption: ' ', capSize: 6 }))); }, { margin: 8, gutter: 3 }), { contact: true });
    // ---- passport (opens Passport Studio)
    add('id-35x45-10x15', 'passport', '35 × 45 mm on 10 × 15 cm', null, { passport: { preset: '35x45', paper: '10x15' } });
    add('id-2x2-4x6', 'passport', '2 × 2 in on 4 × 6 in', null, { passport: { preset: '2x2in', paper: '4x6in' } });
    add('id-35x45-a4', 'passport', '35 × 45 mm on A4', null, { passport: { preset: '35x45', paper: 'A4' } });
    add('id-40x60-10x15', 'passport', '40 × 60 mm on 10 × 15 cm', null, { passport: { preset: '40x60', paper: '10x15' } });
    // ---- collages
    add('col-grid4', 'collage', 'Grid 2 × 2', () => this.mk('A4', 'portrait', (d, e) => e.push(...this.gridEls(d, 4)), { margin: 8, gutter: 4 }));
    add('col-grid9', 'collage', 'Square 3 × 3 (20 × 20 cm)', () => this.mk('custom', 'portrait', (d, e) => e.push(...this.gridEls(d, 9)), { custom: [200, 200], margin: 6, gutter: 3 }));
    add('col-hero', 'collage', 'Feature + 3', () => this.mk('A4', 'landscape', (d, e) => e.push(...this.mixEls(d, 'hero-3')), { margin: 8, gutter: 4 }));
    add('col-mosaic', 'collage', 'Mosaic 5', () => this.mk('13x18', 'landscape', (d, e) => e.push(...this.mixEls(d, 'mosaic-5')), { margin: 4, gutter: 3 }));
    add('col-polaroid', 'collage', 'Scattered instant photos', () => this.mk('A4', 'landscape', (d, e, p) => { [[18, 22, -7], [100, 18, 5], [190, 28, -3], [40, 105, 4], [130, 100, -6], [205, 110, 7]].forEach(([x, y, r]) => e.push(I(null, x, y, 72, 78, { rot: r, border: 4, borderColor: '#ffffff', shadow: true, caption: ' ', capSize: 10 }))); }, { bg: '#e9dcc9', margin: 5 }));
    add('col-love', 'collage', 'Heart collage', () => this.mk('A4', 'portrait', (d, e) => { e.push(S('heart', 55, 95, 100, 92, { fill: '#e11d48' })); e.push(X(t('Love'), 55, 125, 100, 25, { size: 40, color: '#ffffff', font: 'script', bold: true })); [[15, 15], [80, 15], [145, 15], [15, 200], [80, 200], [145, 200], [12, 108], [158, 108]].forEach(([x, y]) => e.push(I(null, x, y, 50, 50, { border: 2.5, borderColor: '#ffffff', radius: 3, shadow: true }))); }, { bg: '#fde2e7' }));
    add('col-strip', 'collage', 'Film strip (4 photos)', () => this.mk('A4', 'portrait', (d, e) => e.push(...this.mixEls(d, 'strip-4')), { margin: 20, gutter: 6, bg: '#111111' }));
    // ---- cards
    const card = (id, name, title, msg, bg, accent, font) => add(id, 'card', name, () => this.mk('5x7in', 'portrait', (d, e, p) => { e.push(S('rect', 5, 5, p.w - 10, p.h - 10, { fill: 'none', stroke: accent, strokeW: 0.8, radius: 3 })); e.push(I(null, 12, 12, p.w - 24, p.h * 0.55, { radius: 2 })); e.push(X(title, 10, p.h * 0.6 + 8, p.w - 20, 22, { size: 30, color: accent, font, bold: true })); e.push(X(msg, 12, p.h * 0.6 + 32, p.w - 24, 26, { size: 13, color: '#333333', font: 'serif' })); e.push(S('star', p.w / 2 - 5, p.h - 20, 10, 10, { fill: accent })); }, { bg, margin: 5 }));
    card('card-birthday', 'Birthday card', t('Happy Birthday!'), t('Wishing you a wonderful day'), '#fff7e6', '#d97706', 'display');
    card('card-wedding', 'Wedding card', t('Just Married'), t('With love and best wishes'), '#fbfaf7', '#9a7b4f', 'script');
    card('card-anniv', 'Anniversary card', t('Happy Anniversary'), t('Celebrating your love'), '#fdf2f4', '#be123c', 'script');
    card('card-congrats', 'Congratulations card', t('Congratulations!'), t('So proud of you'), '#eef6ff', '#1d4ed8', 'display');
    card('card-eid', 'Eid / holiday card', t('Eid Mubarak'), t('Best wishes to you and your family'), '#f2fbf6', '#047857', 'naskh');
    add('card-folded', 'card', 'Folded card (A4 → A5)', () => { const d = this.mk('A4', 'landscape', (d2, e, p) => { e.push(I(null, p.w / 2 + 12, 12, p.w / 2 - 24, p.h * 0.6)); e.push(X(t('Greetings'), p.w / 2 + 10, p.h * 0.68, p.w / 2 - 20, 25, { size: 32, font: 'script', color: '#7c3aed' })); e.push(X(t('Made with Photo Studio'), 20, p.h - 25, p.w / 2 - 40, 8, { size: 8, color: '#888888' })); e.push(S('rect', p.w / 2 - 0.1, 0, 0.2, p.h, { fill: '#dddddd' })); }, { margin: 0 }); const p2 = DocModel.newPage(); p2.elements.push(X(t('Write your message here'), d.paper.w / 2 + 15, 40, d.paper.w / 2 - 30, 120, { size: 18, font: 'serif', valign: 'top', align: 'center' })); d.pages.push(p2); d.meta.note = t('Print page 1, flip the sheet along the long edge, print page 2, then fold in the middle.'); return d; });
    // ---- custom products
    add('prod-poster-a3', 'product', 'Poster A3 with title', () => this.mk('A3', 'portrait', (d, e, p) => { e.push(I(null, 0, 0, p.w, p.h * 0.82)); e.push(X(t('Our Summer'), 15, p.h * 0.84, p.w - 30, 30, { size: 60, font: 'display', bold: true })); e.push(X(new Date().getFullYear() + '', 15, p.h * 0.84 + 30, p.w - 30, 18, { size: 24, color: '#666666' })); }, { margin: 0 }));
    add('prod-wall-20x30', 'product', 'Wall print 20 × 30 cm', () => this.mk('20x30', 'portrait', (d, e, p) => { d.paper.borderless = true; d.paper.bleed = 1; e.push(I(null, 0, 0, p.w, p.h)); }));
    add('prod-strip', 'product', 'Photo strip 2 × 6 in', () => this.mk('custom', 'portrait', (d, e, p) => { e.push(...this.mixEls(d, 'strip-4', { area: { x: 4, y: 4, w: p.w - 8, h: p.h - 22 } })); e.push(X(t('Good times'), 3, p.h - 16, p.w - 6, 12, { size: 11, font: 'script' })); }, { custom: [50.8, 152.4], margin: 4, gutter: 3 }));
    add('prod-board', 'product', 'Memory board', () => this.mk('A3', 'landscape', (d, e, p) => { e.push(X(t('Memories'), 20, 10, p.w - 40, 30, { size: 48, font: 'script', color: '#7c2d12' })); [[20, 50, -4], [120, 45, 3], [225, 52, -2], [320, 48, 5], [30, 165, 3], [135, 170, -5], [240, 168, 2], [330, 175, -3]].forEach(([x, y, r]) => e.push(I(null, x, y, 80, 95, { rot: r, border: 4, borderColor: '#ffffff', shadow: true, caption: ' ' }))); e.push(S('rect', 0, 0, p.w, p.h, { fill: 'none', stroke: '#7c2d12', strokeW: 6 })); }, { bg: '#c8a27a', margin: 0 }));
    add('prod-cert', 'product', 'Certificate', () => this.mk('A4', 'landscape', (d, e, p) => { e.push(S('rect', 8, 8, p.w - 16, p.h - 16, { fill: 'none', stroke: '#a16207', strokeW: 2.5 })); e.push(S('rect', 13, 13, p.w - 26, p.h - 26, { fill: 'none', stroke: '#a16207', strokeW: 0.6 })); e.push(X(t('Certificate of Achievement'), 30, 28, p.w - 60, 22, { size: 36, font: 'serif', bold: true, color: '#78350f' })); e.push(X(t('This certificate is presented to'), 30, 62, p.w - 60, 10, { size: 14, font: 'serif' })); e.push(X(t('Full Name'), 30, 78, p.w - 60, 20, { size: 32, font: 'script', color: '#1e3a8a' })); e.push(I(null, p.w / 2 - 20, 105, 40, 50, { border: 1, borderColor: '#a16207' })); e.push(S('rect', 40, 180, 70, 0.4, { fill: '#000000' })); e.push(S('rect', p.w - 110, 180, 70, 0.4, { fill: '#000000' })); e.push(X(t('Date'), 40, 183, 70, 8, { size: 10 })); e.push(X(t('Signature'), p.w - 110, 183, 70, 8, { size: 10 })); }, { margin: 0, bg: '#fffbeb' }));
    add('prod-invite', 'product', 'Invitation 5 × 7 in', () => this.mk('5x7in', 'portrait', (d, e, p) => { e.push(I(null, 0, 0, p.w, p.h * 0.5)); e.push(X(t('You are invited'), 8, p.h * 0.53, p.w - 16, 16, { size: 26, font: 'script', color: '#6d28d9' })); e.push(X(t('Event name\nDate · Time\nPlace'), 10, p.h * 0.53 + 20, p.w - 20, 40, { size: 13, font: 'serif', lineH: 1.5 })); }, { margin: 0 }));
    // ---- calendar & album samples
    add('cal-photo-top', 'calendar', 'Wall calendar – photo on top', null, { calendar: 'photo-top' });
    add('cal-landscape', 'calendar', 'Desk calendar – landscape', null, { calendar: 'landscape' });
    add('cal-fullbleed', 'calendar', 'Full-photo calendar', null, { calendar: 'fullbleed' });
    add('cal-year', 'calendar', 'Year planner poster', null, { calendar: 'year' });
    add('alb-classic', 'album', 'Classic album 20 × 20 cm', null, { album: { paper: 'sq20', style: 'mixed' } });
    add('alb-a4', 'album', 'A4 landscape album', null, { album: { paper: 'A4L', style: 'two' } });
    return T;
  },
  all() { if (!this._b) this._b = this.builtins(); return [...this.user.map(u => ({ ...u, make: () => clone(u.doc) })), ...this._b]; },
  byCat(cat) { return this.all().filter(x => !cat || x.cat === cat); },
  freshIds(doc) { doc.id = uid('d'); doc.created = doc.updated = Date.now(); doc.pages.forEach(p => { p.id = uid('pg'); p.elements.forEach(e => e.id = uid('e')); }); return doc; },
  fill(doc, ids) { if (!ids?.length) return doc; let i = 0; doc.pages.forEach(p => p.elements.forEach(e => { if (e.type === 'image' && !e.photo && i < ids.length) e.photo = ids[i++]; })); doc.meta.tray = [...new Set([...(doc.meta.tray || []), ...ids])]; return doc; },
  async apply(tpl, ids) {
    if (tpl.passport) { PassportStudio.s ||= Object.assign(PassportStudio.defaults(), await Store.kvGet('passportState', {})); Object.assign(PassportStudio.s, tpl.passport, { docId: null }); if (ids?.[0]) PassportStudio.s.photo = ids[0]; return App.go('passport', ids?.[0] ? { id: ids[0] } : {}); }
    if (tpl.calendar) return Creative.calendarWizard(tpl.calendar, ids);
    if (tpl.album) return Creative.albumWizard(tpl.album, ids);
    const doc = this.freshIds(tpl.make()); doc.name = t(tpl.name); doc.kind = { collage: 'collage', card: 'card', product: 'product' }[tpl.cat] || doc.kind;
    if (tpl.contact) { const all = ids?.length ? ids : Photos.active().map(p => p.id); const pg0 = doc.pages[0]; const frames = pg0.elements.filter(e => e.type === 'image'); const others = pg0.elements.filter(e => e.type !== 'image'); doc.pages = []; for (let i = 0; i < all.length || i === 0; i += frames.length) { const pg = DocModel.newPage(); pg.elements = [...others.map(o => ({ ...clone(o), id: uid('e') })), ...frames.map((f, j) => { const id = all[i + j]; if (!id) return null; return { ...clone(f), id: uid('e'), photo: id, caption: Photos.get(id).name }; }).filter(Boolean)]; doc.pages.push(pg); } doc.meta.tray = all.slice(); }
    else this.fill(doc, ids);
    if (doc.meta.note) UI.toast(doc.meta.note, '', 7000);
    App.go('studio', { doc, fresh: true });
  },
  async saveFromDoc(doc) {
    let o = null; const existing = doc.meta.templateId && this.user.find(x => x.id === doc.meta.templateId);
    await UI.modal({ title: t('Save as template'), body: `<div class="form"><label>${esc(t('Name'))}</label><input type="text" data-k="name" value="${esc(existing?.name || doc.name)}"><label>${esc(t('Category'))}</label><select data-k="cat">${UI.selectOptions(this.CATS.map(c => [c[0], t(c[1])]), existing?.cat || ({ collage: 'collage', card: 'card', album: 'album', calendar: 'calendar', passport: 'passport' }[doc.kind] || 'print'))}</select><label>${esc(t('Photos'))}</label><label class="chk"><input type="checkbox" data-k="keep"> ${esc(t('Keep photos in the template (otherwise frames become empty placeholders)'))}</label>${existing ? `<label>${esc(t('Update'))}</label><label class="chk"><input type="checkbox" data-k="overwrite" checked> ${esc(t('Replace the existing template'))}</label>` : ''}</div>`, buttons: [{ label: t('Cancel') }, { label: t('Save'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value); } }] });
    if (!o) return; const d = clone(doc); delete d.thumb; if (!o.keep) d.pages.forEach(p => { p.elements.forEach(e => { if (e.type === 'image') e.photo = null; }); p.bgPhoto = null; }); d.meta = { tray: o.keep ? d.meta.tray : [] };
    const rec = { id: o.overwrite && existing ? existing.id : uid('t'), name: o.name || t('Template'), cat: o.cat, created: Date.now(), doc: d };
    await Store.put('templates', rec); await this.load(); doc.meta.templateId = rec.id; UI.toast(t('Template saved'), 'ok');
  },
  CATS: [['print', 'Photo printing'], ['passport', 'Passport & ID'], ['album', 'Albums'], ['collage', 'Collages'], ['calendar', 'Calendars'], ['card', 'Greeting cards'], ['product', 'Posters & products']],
  async exportJSON(list) { const data = { format: 'photo-studio-templates', version: 1, exported: new Date().toISOString(), templates: list.map(x => ({ id: x.id, name: x.name, cat: x.cat, created: x.created, doc: x.doc })) }; download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), 'photo-studio-templates.json'); },
  async importJSON(file) {
    try { const data = JSON.parse(await file.text()); if (data.format !== 'photo-studio-templates' || !Array.isArray(data.templates)) throw new Error(t('Not a Photo Studio template file')); let n = 0; for (const tp of data.templates) { if (!tp.doc?.pages || !tp.doc?.paper) continue; tp.doc.pages.forEach(p => p.elements.forEach(e => { if (e.photo && !Photos.get(e.photo)) e.photo = null; })); await Store.put('templates', { id: uid('t'), name: String(tp.name || 'Template'), cat: tp.cat || 'print', created: Date.now(), doc: tp.doc }); n++; } await this.load(); UI.toast(t('Imported {n} templates', { n }), 'ok'); }
    catch (e) { UI.toast(t('Import failed') + ': ' + e.message, 'bad', 6000); }
  },
  async preview(tpl, maxW = 150, maxH = 134) {
    if (tpl.passport) { const c = newCanvas(maxW, maxH * 0.8); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#cbd5e1'; for (let i = 0; i < 6; i++) x.fillRect(8 + (i % 3) * 46, 8 + Math.floor(i / 3) * 50, 40, 46); return c; }
    if (tpl.calendar || tpl.album) { const d = tpl.calendar ? Creative.buildCalendar({ style: tpl.calendar, year: new Date().getFullYear(), start: 0, ids: [], lang: 'auto', weekStart: 0, cover: false }) : Creative.buildAlbum({ paper: tpl.album.paper, style: tpl.album.style, ids: [null, null, null, null], title: t('Our Album'), numbers: true }); return this.renderThumb(d, maxW, maxH, d.pages.length > 1 ? 1 : 0); }
    return this.renderThumb(tpl.make(), maxW, maxH);
  },
  async renderThumb(d, maxW, maxH, page = 0) { const k = Math.min(maxW / d.paper.w, maxH / d.paper.h); return CanvasEngine.renderPage(d, page, k * MM_PER_IN * (devicePixelRatio || 1), { preview: true, placeholders: true }); }
};

const Creative = {
  newCollage(ids) { this.chooseTemplate('collage', ids); },
  async chooseTemplate(cat, ids) {
    const list = TemplateManager.byCat(cat); let chosen = null;
    const body = h(`<div class="tpl-grid">${list.map((tp, i) => `<div class="tpl" data-i="${i}" style="cursor:pointer"><div class="pv"></div><div class="info"><b>${esc(t(tp.name))}</b>${tp.builtin ? '' : `<span class="badge">${esc(t('My template'))}</span>`}</div></div>`).join('')}</div>`);
    await UI.modal({ title: t('Choose a template'), size: 'wide', body, onOpen: (b, close) => { $$('.tpl', b).forEach(async el => { el.onclick = () => { chosen = list[+el.dataset.i]; close(); }; try { $('.pv', el).appendChild(await TemplateManager.preview(list[+el.dataset.i])); } catch (e) { console.warn(e); } }); } });
    if (chosen) TemplateManager.apply(chosen, ids);
  },
  /* ---------- albums ---------- */
  ALBUM_PAPERS: { sq20: ['custom', 'portrait', [200, 200]], sq30: ['custom', 'portrait', [300, 300]], A4L: ['A4', 'landscape'], A4P: ['A4', 'portrait'], '20x30L': ['20x30', 'landscape'], '8x10L': ['8x10in', 'landscape'] },
  buildAlbum(o) {
    const [pp, orient, custom] = this.ALBUM_PAPERS[o.paper] || this.ALBUM_PAPERS.sq20;
    const d = TemplateManager.mk(pp, orient, () => { }, { kind: 'album', custom, margin: 12, gutter: 5 }); d.name = o.title || t('Photo album'); d.pages = [];
    const p = d.paper; const ids = o.ids.slice(); const I = DocModel.image, X = DocModel.text;
    // cover
    const cover = DocModel.newPage(); cover.bg = o.coverColor || '#1f2937';
    cover.elements.push(I(ids[0] ?? null, p.w * 0.12, p.h * 0.1, p.w * 0.76, p.h * 0.58, { border: 3, borderColor: '#ffffff', shadow: true }));
    cover.elements.push(X(o.title || t('Our Album'), p.w * 0.08, p.h * 0.73, p.w * 0.84, p.h * 0.12, { size: Math.round(p.w / 6), color: '#ffffff', font: 'serif', bold: true }));
    cover.elements.push(X(o.subtitle || String(new Date().getFullYear()), p.w * 0.1, p.h * 0.86, p.w * 0.8, p.h * 0.06, { size: Math.round(p.w / 14), color: '#d1d5db', font: 'serif' }));
    d.pages.push(cover);
    const styles = { one: [1], two: [2], three: ['hero-2'], four: [4], mixed: [1, 'hero-2', 4, 2, 'hero-3', 'mosaic-5'] };
    const seq = styles[o.style] || styles.mixed; let i = 0, pn = 0; const area = { x: p.margins.l, y: p.margins.t, w: p.w - p.margins.l - p.margins.r, h: p.h - p.margins.t - p.margins.b - (o.numbers ? 8 : 0) };
    while (i < ids.length || pn === 0) {
      const st = seq[pn % seq.length]; const cells = typeof st === 'number' ? LayoutEngine.bestGrid(st, area, d.paper.gutter, null) : LayoutEngine.cellsFromFractions(LayoutEngine.MIXED[st], area, d.paper.gutter);
      const pg = DocModel.newPage(); cells.forEach(c => { const id = ids[i++] ?? null; const el = I(id, round(c.x, 2), round(c.y, 2), round(c.w, 2), round(c.h, 2)); if (o.captions && id && Photos.get(id)) el.caption = Photos.get(id).name.replace(/\.[^.]+$/, ''); pg.elements.push(el); });
      pn++; if (o.numbers) pg.elements.push(X(String(pn), p.w / 2 - 10, p.h - 10, 20, 6, { size: 9, color: '#6b7280' }));
      d.pages.push(pg); if (pn > 200) break;
    }
    d.meta.tray = o.ids.filter(Boolean); return d;
  },
  async albumWizard(def = {}, ids) {
    let o = null;
    await UI.modal({ title: t('New photo album'), body: `<div class="form"><label>${esc(t('Title'))}</label><input type="text" data-k="title" value="${esc(t('Our Album'))}" dir="auto"><label>${esc(t('Subtitle'))}</label><input type="text" data-k="subtitle" value="${new Date().getFullYear()}" dir="auto"><label>${esc(t('Page size'))}</label><select data-k="paper">${UI.selectOptions([['sq20', '20 × 20 cm'], ['sq30', '30 × 30 cm'], ['A4L', 'A4 ' + t('Landscape')], ['A4P', 'A4 ' + t('Portrait')], ['20x30L', '20 × 30 cm ' + t('Landscape')], ['8x10L', '8 × 10 in ' + t('Landscape')]], def.paper || 'sq20')}</select><label>${esc(t('Page layout'))}</label><select data-k="style">${UI.selectOptions([['mixed', t('Mixed (varied pages)')], ['one', t('One photo per page')], ['two', t('Two photos per page')], ['three', t('Feature + 2')], ['four', t('Four photos per page')]], def.style || 'mixed')}</select><label>${esc(t('Cover colour'))}</label><input type="color" data-k="coverColor" value="#1f2937"><label>${esc(t('Options'))}</label><div class="col"><label class="chk"><input type="checkbox" data-k="numbers" checked> ${esc(t('Page numbers'))}</label><label class="chk"><input type="checkbox" data-k="captions"> ${esc(t('Captions from file names'))}</label></div></div>`, buttons: [{ label: t('Cancel') }, { label: t('Choose photos…'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value); } }] });
    if (!o) return; o.ids = ids?.length ? ids : await pickPhotos({ title: t('Photos for the album (in order)') }); if (!o.ids) return;
    const d = this.buildAlbum(o); App.go('studio', { doc: d, fresh: true }); UI.toast(t('Album created with {n} pages. Drag photos to swap, edit captions in the Item panel.', { n: d.pages.length }), 'ok', 5000);
  },
  /* ---------- calendars ---------- */
  buildCalendar(o) {
    const style = o.style; const year = +o.year; const ids = o.ids || []; const I = DocModel.image, X = DocModel.text, C = DocModel.calendar;
    const paper = style === 'landscape' ? ['A4', 'landscape'] : style === 'year' ? ['A3', 'portrait'] : ['A4', 'portrait'];
    const d = TemplateManager.mk(paper[0], paper[1], () => { }, { kind: 'calendar', margin: 10, gutter: 5 }); d.name = `${t('Calendar')} ${year}`; d.pages = []; const p = d.paper;
    const cal = (m, x, y, w, hh, extra) => C(year, m, x, y, w, hh, { lang: o.lang || 'auto', weekStart: +o.weekStart || 0, accent: o.accent || '#c0392b', ...extra });
    if (style === 'year') { const pg = DocModel.newPage(); pg.elements.push(I(ids[0] ?? null, 0, 0, p.w, p.h * 0.42)); pg.elements.push(cal(-1, 12, p.h * 0.45, p.w - 24, p.h * 0.52)); d.pages.push(pg); d.meta.tray = ids.filter(Boolean); return d; }
    if (o.cover) { const cv = DocModel.newPage(); cv.elements.push(I(ids[0] ?? null, 0, 0, p.w, p.h * 0.78)); cv.elements.push(X(String(year), 10, p.h * 0.8, p.w - 20, p.h * 0.12, { size: 72, font: 'display', bold: true, color: o.accent || '#c0392b' })); d.pages.push(cv); }
    for (let k = 0; k < 12; k++) {
      const m = (+o.start + k) % 12; const yr = year + Math.floor((+o.start + k) / 12); const pid = ids.length ? ids[(k + (o.cover && ids.length > 1 ? 1 : 0)) % ids.length] : null; const pg = DocModel.newPage();
      if (style === 'photo-top') { pg.elements.push(I(pid, 10, 10, p.w - 20, p.h * 0.55)); pg.elements.push({ ...cal(m, 10, p.h * 0.55 + 16, p.w - 20, p.h * 0.45 - 26), year: yr }); }
      else if (style === 'landscape') { pg.elements.push(I(pid, 10, 10, p.w * 0.5 - 15, p.h - 20)); pg.elements.push({ ...cal(m, p.w * 0.5 + 5, 14, p.w * 0.5 - 15, p.h - 28), year: yr }); }
      else { pg.elements.push(I(pid, 0, 0, p.w, p.h)); pg.elements.push(DocModel.shape('rect', 8, p.h * 0.58, p.w - 16, p.h * 0.4 - 8, { fill: '#ffffff', opacity: 0.85, radius: 4 })); pg.elements.push({ ...cal(m, 14, p.h * 0.58 + 4, p.w - 28, p.h * 0.4 - 16), year: yr }); }
      d.pages.push(pg);
    }
    d.meta.tray = ids.filter(Boolean); return d;
  },
  async calendarWizard(style = 'photo-top', ids) {
    let o = null; const y = new Date().getFullYear() + (new Date().getMonth() > 8 ? 1 : 0);
    await UI.modal({ title: t('New calendar'), body: `<div class="form"><label>${esc(t('Style'))}</label><select data-k="style">${UI.selectOptions([['photo-top', t('Wall calendar – photo on top')], ['landscape', t('Desk calendar – landscape')], ['fullbleed', t('Full-photo calendar')], ['year', t('Year planner poster')]], style)}</select><label>${esc(t('Year'))}</label><input type="number" data-k="year" value="${y}" min="1900" max="2200"><label>${esc(t('Starting month'))}</label><select data-k="start">${Array.from({ length: 12 }, (_, m) => `<option value="${m}">${esc(new Intl.DateTimeFormat(L.lang === 'ar' ? 'ar' : 'en', { month: 'long' }).format(new Date(2020, m, 1)))}</option>`).join('')}</select><label>${esc(t('Language'))}</label><select data-k="lang">${UI.selectOptions([['auto', t('App language')], ['en', 'English'], ['ar', 'العربية']], 'auto')}</select><label>${esc(t('Week starts'))}</label><select data-k="weekStart">${UI.selectOptions([[0, t('Sunday')], [1, t('Monday')], [6, t('Saturday')]], L.lang === 'ar' ? 6 : 0)}</select><label>${esc(t('Accent colour'))}</label><input type="color" data-k="accent" value="#c0392b"><label>${esc(t('Cover page'))}</label><label class="chk"><input type="checkbox" data-k="cover" checked> ${esc(t('Add a cover'))}</label></div>`, buttons: [{ label: t('Cancel') }, { label: t('Choose photos…'), cls: 'primary', onClick: b => { o = {}; $$('[data-k]', b).forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value); } }] });
    if (!o) return; o.ids = ids?.length ? ids : await pickPhotos({ title: t('Photos for the calendar (up to 13)') }); if (!o.ids) return;
    const d = this.buildCalendar(o); App.go('studio', { doc: d, fresh: true });
  }
};

/* Generic creative module landing views */
function CreativeView(id, title, cat, intro, startLabel, start) {
  return {
    id, title,
    init(el) { this.el = el; Bus.on('lang', () => { if (App.cur === id) this.onShow(); }); },
    async onShow() {
      const el = this.el; const projects = (await ProjectManager.list()).filter(p => p.kind === ({ collage: 'collage', album: 'album', calendar: 'calendar', card: 'card', product: 'product' }[cat]));
      el.innerHTML = `<div class="page-pad"><h1>${esc(t(title))}</h1><p class="sub">${esc(t(intro))}</p><div class="row"><button class="btn primary" data-start>${icon('plus')}${esc(t(startLabel))}</button></div><h2>${esc(t('Templates'))}</h2><div class="tpl-grid" data-tpls></div>${projects.length ? `<h2>${esc(t('Your projects'))}</h2><div class="tpl-grid">${projects.map(p => `<div class="tpl" data-open="${p.id}" style="cursor:pointer"><div class="pv">${p.thumb ? `<img src="${p.thumb}" style="max-width:100%;max-height:134px">` : ''}</div><div class="info"><b>${esc(p.name)}</b><span class="small muted">${fmtDate(p.updated)}</span></div></div>`).join('')}</div>` : ''}</div>`;
      $('[data-start]', el).onclick = () => start();
      $$('[data-open]', el).forEach(c => c.onclick = () => App.go('studio', { open: c.dataset.open }));
      const box = $('[data-tpls]', el); const list = TemplateManager.byCat(cat);
      list.forEach(tp => { const c = h(`<div class="tpl"><div class="pv"></div><div class="info"><b>${esc(t(tp.name))}</b><div class="acts"><button class="btn sm primary">${esc(t('Use'))}</button></div></div></div>`); $('button', c).onclick = () => TemplateManager.apply(tp); $('.pv', c).onclick = () => TemplateManager.apply(tp); box.appendChild(c); TemplateManager.preview(tp).then(cv => $('.pv', c).appendChild(cv)).catch(e => console.warn(e)); });
    }
  };
}
const CollageView = CreativeView('collage', 'Collage Designer', 'collage', 'Combine several photos on one page with ready-made frames or free arrangement, backgrounds, borders, shadows, text and decorations.', 'New collage', () => Creative.chooseTemplate('collage'));
const AlbumView = CreativeView('album', 'Album Creator', 'album', 'Create multi-page photo albums with a cover, page layouts, captions and page numbers. Export to PDF or print.', 'New album', () => Creative.albumWizard());
const CalendarView = CreativeView('calendar', 'Calendar Creator', 'calendar', 'Monthly and yearly calendars in English or Arabic, with your photos, editable dates and labels.', 'New calendar', () => Creative.calendarWizard());
const CardsView = CreativeView('cards', 'Greeting Cards', 'card', 'Birthday, wedding, anniversary, congratulations, holiday and custom cards.', 'New card', () => Creative.chooseTemplate('card'));
const ProductsView = CreativeView('products', 'Custom Print Layout', 'product', 'Posters, wall prints, photo strips, contact sheets, memory boards, certificates and invitations. Or start from a blank page of any size.', 'Blank layout', () => App.go('studio', { doc: DocModel.newDoc('product'), fresh: true }));
