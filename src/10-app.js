/* ==========================================================================
   ProjectManager
   ========================================================================== */
const ProjectManager = {
  async save(doc) { doc.updated = Date.now(); await Store.put('projects', JSON.parse(JSON.stringify(doc))); Bus.emit('projects'); },
  async get(id) { const d = await Store.get('projects', id); return d ? clone(d) : null; },
  async list() { return (await Store.all('projects')).sort((a, b) => b.updated - a.updated); },
  async del(id) { await Store.del('projects', id); Bus.emit('projects'); },
  duplicateDoc(doc) { const c = TemplateManager.freshIds(clone(doc)); c.name = doc.name + ' (' + t('copy') + ')'; delete c.meta.templateId; return c; },
  async exportDoc(doc) {
    let inc = null; const ids = DocModel.photoIds(doc).concat(doc.meta?.tray || []).filter((v, i, a) => a.indexOf(v) === i && Photos.get(v));
    await UI.modal({ title: t('Export project file'), body: `<p>${esc(t('The project file keeps layout, sizes, settings and editable text.'))}</p><label class="chk"><input type="checkbox" checked data-inc> ${esc(t('Include the photos ({n}) so the project opens on another device', { n: ids.length }))}</label>`, buttons: [{ label: t('Cancel') }, { label: t('Export'), cls: 'primary', onClick: b => { inc = $('[data-inc]', b).checked; } }] });
    if (inc === null) return; const pr = UI.progress(t('Exporting…'));
    try { const photos = []; if (inc) for (const id of ids) { const p = Photos.get(id); photos.push({ id, name: p.name, folder: p.folder, tags: p.tags, data: await blobToDataURL(await Img.blob(id)) }); } const d = clone(doc); delete d.thumb; download(new Blob([JSON.stringify({ format: 'photo-studio-project', version: 1, exported: new Date().toISOString(), doc: d, photos })], { type: 'application/json' }), safeName(doc.name) + '.photostudio.json'); }
    finally { pr.done(); }
  },
  async importFile(file) {
    try {
      const data = JSON.parse(await file.text()); if (data.format === 'photo-studio-templates') return TemplateManager.importJSON(file); if (data.format === 'photo-studio-backup') return Backup.restore(data);
      if (data.format !== 'photo-studio-project' || !data.doc?.pages) throw new Error(t('Not a Photo Studio project file'));
      const map = {}; const pr = UI.progress(t('Importing project…'));
      for (let i = 0; i < (data.photos || []).length; i++) { const ph = data.photos[i]; pr.set(i / data.photos.length); const blob = await dataURLToBlob(ph.data); const f = new File([blob], ph.name, { type: blob.type }); const rec = await PhotoImporter.processFile(f, { folder: ph.folder || '' }); if (rec.dupOf && Photos.get(rec.dupOf)) { await Photos.purge([rec.id]); map[ph.id] = rec.dupOf; } else map[ph.id] = rec.id; }
      pr.done(); Bus.emit('photos');
      const doc = TemplateManager.freshIds(data.doc); const fix = id => id ? (map[id] || (Photos.get(id) ? id : null)) : null;
      doc.pages.forEach(p => { p.bgPhoto = fix(p.bgPhoto); p.elements.forEach(e => { if (e.type === 'image') e.photo = fix(e.photo); }); }); doc.meta ||= {}; doc.meta.tray = (doc.meta.tray || []).map(fix).filter(Boolean);
      await this.save(doc); UI.toast(t('Project imported'), 'ok'); App.go('studio', { open: doc.id });
    } catch (e) { UI.toast(t('Import failed') + ': ' + e.message, 'bad', 6000); }
  }
};
const Backup = {
  async export() {
    const pr = UI.progress(t('Creating backup…'));
    try { const photos = []; const all = Photos.list; for (let i = 0; i < all.length; i++) { pr.set(i / all.length); const p = all[i]; const b = await Store.get('blobs', p.id); const rec = { ...p, thumb: await blobToDataURL(p.thumb), handle: null }; photos.push({ rec, data: b ? await blobToDataURL(b.blob) : null }); } const out = { format: 'photo-studio-backup', version: 1, exported: new Date().toISOString(), photos, albums: Photos.albums, projects: await Store.all('projects'), templates: await Store.all('templates'), history: await Store.all('history'), settings: Settings.v }; download(new Blob([JSON.stringify(out)], { type: 'application/json' }), `photo-studio-backup-${new Date().toISOString().slice(0, 10)}.json`); }
    finally { pr.done(); }
  },
  async restore(data) {
    if (!await UI.confirm(t('Restore backup'), t('Add all photos, projects and templates from this backup? Existing data is kept.'), t('Restore'))) return;
    const pr = UI.progress(t('Restoring…'));
    try { for (let i = 0; i < data.photos.length; i++) { pr.set(i / data.photos.length); const { rec, data: d } = data.photos[i]; if (Photos.get(rec.id) || !d) continue; rec.thumb = await dataURLToBlob(rec.thumb); await Photos.addBlob(rec.id, await dataURLToBlob(d)); await Photos.save(rec, true); } for (const a of data.albums || []) await Store.put('albums', a); for (const p of data.projects || []) await Store.put('projects', p); for (const tp of data.templates || []) await Store.put('templates', tp); for (const hh of data.history || []) await Store.put('history', hh); await Photos.load(); await TemplateManager.load(); Bus.emit('photos'); UI.toast(t('Backup restored'), 'ok'); App.go('dashboard'); }
    catch (e) { UI.toast(t('Import failed') + ': ' + e.message, 'bad', 6000); } finally { pr.done(); }
  }
};

/* ==========================================================================
   Views: Dashboard, Projects, Templates, History, Settings
   ========================================================================== */
const MODULES = [
  ['library', 'image', 'Photo Library', 'Organize, search, tag'], ['editor', 'sliders', 'Photo Editor', 'Adjust, crop, retouch'], ['studio', 'printer', 'Photo Printing', 'Layouts on any paper'],
  ['passport', 'id', 'Passport Photo Studio', 'ID photos & sheets'], ['posts', 'megaphone', 'Posts & Posters', 'Social posts, flyers'], ['tiles', 'grid', 'Poster on A4 sheets', 'Big posters, any size'], ['collage', 'collage', 'Collage Designer', 'Templates & freeform'], ['album', 'book', 'Album Creator', 'Multi-page albums'],
  ['calendar', 'calendar', 'Calendar Creator', 'Monthly & yearly'], ['cards', 'card', 'Greeting Cards', 'Birthday, wedding…'], ['products', 'layout', 'Custom Print Layout', 'Posters, strips, more'],
  ['templates', 'template', 'Templates Library', 'Reusable designs'], ['projects', 'folder', 'Recent Projects', 'Open saved work'], ['history', 'history', 'Print History', 'Past print jobs'], ['settings', 'settings', 'Settings', 'Language, theme, tools']
];
const Dashboard = {
  id: 'dashboard', title: 'Dashboard',
  init(el) { this.el = el; ['photos', 'projects', 'history', 'lang'].forEach(e => Bus.on(e, () => { if (App.cur === 'dashboard') this.onShow(); })); },
  async onShow() {
    const act = Photos.active(); const projects = await ProjectManager.list(); const hist = await History.list(); const recent = act.slice().sort((a, b) => b.created - a.created).slice(0, 12);
    const st = (n, l) => `<div class="stat"><b>${n}</b><span>${esc(t(l))}</span></div>`;
    this.el.innerHTML = `<div class="page-pad">
      <h1>${esc(t('Welcome to Photo Studio'))}</h1><p class="sub">${esc(t('Import → Organize → Edit → Design → Arrange → Print → Export. Everything runs on this device; nothing is uploaded.'))}</p>
      <div class="stats">${st(act.length, 'Total photos')}${st(Photos.albums.length, 'Albums')}${st(projects.length, 'Saved designs')}${st(act.filter(p => p.created > Date.now() - 7 * 864e5).length, 'Imported this week')}${st(hist.length, 'Print jobs')}${st(TemplateManager.user.length, 'My templates')}</div>
      <div class="dropzone" data-drop style="margin:12px 0 18px;cursor:pointer">${icon('upload')}<div><b>${esc(t('Import photos'))}</b> — ${esc(t('drop files or folders here, or click to browse'))}</div><div class="small">JPG · PNG · WEBP · BMP · TIFF · GIF</div></div>
      <div class="grid-tiles">${MODULES.map(([id, ic, n, d]) => `<button class="tile" data-go="${id}"><span class="ti">${icon(ic)}</span><b>${esc(t(n))}</b><span>${esc(t(d))}</span></button>`).join('')}</div>
      <div class="dash-cols" style="margin-top:18px">
        <div class="card"><h3 class="row" style="justify-content:space-between;margin-top:0">${esc(t('Recent projects'))}<a href="#" data-go="projects" class="small">${esc(t('All'))}</a></h3><div class="list">${projects.slice(0, 6).map(p => `<div class="li" data-open="${p.id}" style="cursor:pointer">${p.thumb ? `<img src="${p.thumb}" style="width:40px;height:40px;object-fit:contain;background:#eee;border-radius:4px">` : icon('file')}<span class="t">${esc(p.name)}<br><span class="small muted">${esc(t(KIND_LABEL[p.kind] || 'Print layout'))} · ${fmtDate(p.updated)}</span></span></div>`).join('') || `<div class="muted small">${esc(t('No projects yet.'))}</div>`}</div></div>
        <div class="card"><h3 class="row" style="justify-content:space-between;margin-top:0">${esc(t('Recent print jobs'))}<a href="#" data-go="history" class="small">${esc(t('All'))}</a></h3><div class="list">${hist.slice(0, 6).map(hh => `<div class="li">${icon(hh.mode === 'print' ? 'printer' : hh.mode === 'pdf' ? 'file' : 'download')}<span class="t">${esc(hh.name)}<br><span class="small muted">${esc(t(hh.mode === 'print' ? 'Printed' : hh.mode === 'pdf' ? 'PDF' : 'Image'))} · ${hh.pages} ${esc(t('pages'))} × ${hh.copies} · ${fmtDate(hh.date)}</span></span></div>`).join('') || `<div class="muted small">${esc(t('Nothing printed yet.'))}</div>`}</div></div>
      </div>
      <h2>${esc(t('Recently imported'))}</h2>
      <div class="gallery" style="--thumb:110px">${recent.map(p => `<div class="ph" data-ph="${p.id}"><img loading="lazy" src="${Img.thumb(p)}"><div class="cap">${esc(p.name)}</div></div>`).join('') || `<div class="muted small">${esc(t('No photos yet.'))}</div>`}</div>
    </div>`;
    $$('[data-go]', this.el).forEach(b => b.onclick = e => { e.preventDefault(); App.go(b.dataset.go); });
    $$('[data-open]', this.el).forEach(b => b.onclick = () => App.go('studio', { open: b.dataset.open }));
    $$('[data-ph]', this.el).forEach(b => b.onclick = () => { App.go('library'); PhotoLibrary.items = Photos.active(); PhotoLibrary.preview(b.dataset.ph); });
    $('[data-drop]', this.el).onclick = () => PhotoImporter.pickFiles();
  }
};
const KIND_LABEL = { print: 'Print layout', passport: 'ID photo sheet', collage: 'Collage', album: 'Album', calendar: 'Calendar', card: 'Greeting card', product: 'Custom product' };
const ProjectsView = {
  id: 'projects', title: 'Recent Projects',
  init(el) { this.el = el; Bus.on('projects', () => { if (App.cur === 'projects') this.onShow(); }); Bus.on('lang', () => { if (App.cur === 'projects') this.onShow(); }); },
  async onShow() {
    const list = await ProjectManager.list(); const q = this.q || '';
    this.el.innerHTML = `<div class="page-pad"><h1>${esc(t('Projects'))}</h1><p class="sub">${esc(t('Projects are saved automatically in this browser. Export a project file to move it to another device.'))}</p>
      <div class="row" style="margin-bottom:12px"><button class="btn primary" data-a="new">${icon('plus')}${esc(t('New print layout'))}</button><button class="btn" data-a="import">${icon('upload')}${esc(t('Import project file'))}</button><input type="search" data-q placeholder="${esc(t('Search'))}" value="${esc(q)}" class="grow" style="max-width:300px"></div>
      <div class="tpl-grid">${list.filter(p => !q || p.name.toLowerCase().includes(q.toLowerCase())).map(p => `<div class="tpl"><div class="pv" data-open="${p.id}" style="cursor:pointer">${p.thumb ? `<img src="${p.thumb}" style="max-width:100%;max-height:134px;box-shadow:0 1px 4px rgba(0,0,0,.25)">` : icon('file')}</div><div class="info"><b>${esc(p.name)}</b><span class="small muted">${esc(t(KIND_LABEL[p.kind] || 'Print layout'))} · ${p.pages.length} ${esc(t('pages'))}<br>${esc(DocModel.paperLabel(p.paper))}<br>${fmtDate(p.updated)}</span><div class="acts"><button class="btn sm primary" data-open="${p.id}">${esc(t('Open'))}</button><button class="btn sm" data-ren="${p.id}">${esc(t('Rename'))}</button><button class="btn sm" data-dup="${p.id}">${esc(t('Duplicate'))}</button><button class="btn sm" data-exp="${p.id}">${icon('download')}</button><button class="btn sm danger" data-del="${p.id}">${icon('trash')}</button></div></div></div>`).join('') || `<div class="muted">${esc(t('No projects yet.'))}</div>`}</div></div>`;
    const el = this.el;
    $('[data-q]', el).oninput = debounce(e => { this.q = e.target.value; this.onShow().then(() => { const i = $('[data-q]', el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 250);
    $('[data-a="new"]', el).onclick = () => App.go('studio', { doc: DocModel.newDoc('print'), fresh: true });
    $('[data-a="import"]', el).onclick = () => App.pickJSON(f => ProjectManager.importFile(f));
    $$('[data-open]', el).forEach(b => b.onclick = () => App.go('studio', { open: b.dataset.open }));
    $$('[data-ren]', el).forEach(b => b.onclick = async () => { const d = await ProjectManager.get(b.dataset.ren); const n = await UI.prompt(t('Rename project'), d.name); if (n) { d.name = n; await ProjectManager.save(d); if (Designer.doc?.id === d.id) Designer.doc.name = n; } });
    $$('[data-dup]', el).forEach(b => b.onclick = async () => { const d = await ProjectManager.get(b.dataset.dup); await ProjectManager.save(ProjectManager.duplicateDoc(d)); });
    $$('[data-exp]', el).forEach(b => b.onclick = async () => ProjectManager.exportDoc(await ProjectManager.get(b.dataset.exp)));
    $$('[data-del]', el).forEach(b => b.onclick = async () => { if (await UI.confirm(t('Delete project'), t('Delete this project? Photos stay in the library.'), t('Delete'), true)) { await ProjectManager.del(b.dataset.del); if (Designer.doc?.id === b.dataset.del) Designer.doc = null; } });
  }
};
const TemplatesView = {
  id: 'templates', title: 'Templates Library', cat: '',
  init(el) { this.el = el; Bus.on('lang', () => { if (App.cur === 'templates') this.onShow(); }); },
  async onShow() {
    const el = this.el; const list = TemplateManager.byCat(this.cat);
    el.innerHTML = `<div class="page-pad"><h1>${esc(t('Templates Library'))}</h1><p class="sub">${esc(t('Built-in and your own templates. Save any design as a template from the Print Studio menu.'))}</p>
      <div class="row" style="margin-bottom:12px"><select data-cat><option value="">${esc(t('All categories'))}</option>${UI.selectOptions(TemplateManager.CATS.map(c => [c[0], t(c[1])]), this.cat)}</select><span class="grow"></span><button class="btn" data-a="imp">${icon('upload')}${esc(t('Import JSON'))}</button><button class="btn" data-a="exp" ${TemplateManager.user.length ? '' : 'disabled'}>${icon('download')}${esc(t('Export my templates'))}</button></div>
      <div class="tpl-grid" data-g></div></div>`;
    $('[data-cat]', el).onchange = e => { this.cat = e.target.value; this.onShow(); };
    $('[data-a="imp"]', el).onclick = () => App.pickJSON(async f => { await TemplateManager.importJSON(f); this.onShow(); });
    $('[data-a="exp"]', el).onclick = () => TemplateManager.exportJSON(TemplateManager.user);
    const g = $('[data-g]', el);
    list.forEach(tp => {
      const c = h(`<div class="tpl"><div class="pv" style="cursor:pointer"></div><div class="info"><b>${esc(t(tp.name))}</b><span class="small muted">${esc(t((TemplateManager.CATS.find(x => x[0] === tp.cat) || [0, ''])[1]))}${tp.builtin ? '' : ' · ' + esc(t('My template'))}</span><div class="acts"><button class="btn sm primary" data-u>${esc(t('Use'))}</button>${tp.make && !tp.passport && !tp.calendar && !tp.album ? `<button class="btn sm" data-d>${esc(t('Duplicate'))}</button><button class="btn sm" data-e>${esc(t('Edit'))}</button>` : ''}${tp.builtin ? '' : `<button class="btn sm" data-x>${icon('download')}</button><button class="btn sm danger" data-r>${icon('trash')}</button>`}</div></div></div>`);
      $('[data-u]', c).onclick = () => TemplateManager.apply(tp); $('.pv', c).onclick = () => TemplateManager.apply(tp);
      $('[data-d]', c) && ($('[data-d]', c).onclick = async () => { const d = tp.make(); await Store.put('templates', { id: uid('t'), name: t(tp.name) + ' (' + t('copy') + ')', cat: tp.cat, created: Date.now(), doc: d }); await TemplateManager.load(); this.onShow(); UI.toast(t('Template duplicated'), 'ok'); });
      $('[data-e]', c) && ($('[data-e]', c).onclick = () => { const d = TemplateManager.freshIds(tp.make()); d.name = t(tp.name); if (!tp.builtin) d.meta.templateId = tp.id; App.go('studio', { doc: d, fresh: true }); UI.toast(t('Edit the design, then use Menu → Save as template.'), '', 5000); });
      $('[data-x]', c) && ($('[data-x]', c).onclick = () => TemplateManager.exportJSON([tp]));
      $('[data-r]', c) && ($('[data-r]', c).onclick = async () => { if (await UI.confirm(t('Delete template'), t('Delete this template?'), t('Delete'), true)) { await Store.del('templates', tp.id); await TemplateManager.load(); this.onShow(); } });
      g.appendChild(c); TemplateManager.preview(tp).then(cv => $('.pv', c).appendChild(cv)).catch(e => console.warn(e));
    });
  }
};
const HistoryView = {
  id: 'history', title: 'Print History',
  init(el) { this.el = el; Bus.on('history', () => { if (App.cur === 'history') this.onShow(); }); Bus.on('lang', () => { if (App.cur === 'history') this.onShow(); }); },
  async onShow() {
    const list = await History.list();
    this.el.innerHTML = `<div class="page-pad"><h1>${esc(t('Print History'))}</h1><p class="sub">${esc(t('Print jobs sent to the browser print dialog and PDF/image exports. The browser cannot report whether the printer actually finished the job.'))}</p>
      <div class="row" style="margin-bottom:10px"><button class="btn sm danger" data-clear ${list.length ? '' : 'disabled'}>${esc(t('Clear history'))}</button></div>
      <div class="card" style="overflow:auto"><table class="tbl"><thead><tr><th>${esc(t('Date'))}</th><th>${esc(t('Project'))}</th><th>${esc(t('Type'))}</th><th>${esc(t('Paper'))}</th><th>${esc(t('Pages'))}</th><th>${esc(t('Copies'))}</th><th>${esc(t('Scaling'))}</th><th>DPI</th><th></th></tr></thead><tbody>${list.map(hh => `<tr><td>${fmtDate(hh.date)}</td><td>${esc(hh.name)}</td><td>${esc(t(hh.mode === 'print' ? 'Printed' : hh.mode === 'pdf' ? 'PDF' : 'Image'))}</td><td class="small">${esc(hh.paper)}${hh.out ? ' → ' + esc(hh.out) : ''}</td><td>${hh.pages}</td><td>${hh.copies}</td><td>${esc(t({ actual: 'Actual size', fit: 'Fit to page', custom: 'Custom' }[hh.scaling] || hh.scaling))}</td><td>${hh.dpi}</td><td>${hh.docId ? `<button class="btn sm" data-open="${hh.docId}">${esc(t('Open'))}</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="9" class="muted">${esc(t('Nothing printed yet.'))}</td></tr>`}</tbody></table></div></div>`;
    $$('[data-open]', this.el).forEach(b => b.onclick = () => App.go('studio', { open: b.dataset.open }));
    $('[data-clear]', this.el).onclick = async () => { if (await UI.confirm(t('Clear history'), t('Remove all print history entries?'), t('Clear'), true)) { await Store.clear('history'); this.onShow(); } };
  }
};
const SettingsView = {
  id: 'settings', title: 'Settings',
  init(el) { this.el = el; Bus.on('lang', () => { if (App.cur === 'settings') this.onShow(); }); },
  async onShow() {
    const v = Settings.v; let est = null; try { est = await navigator.storage?.estimate?.(); } catch { } let persisted = false; try { persisted = await navigator.storage?.persisted?.(); } catch { }
    this.el.innerHTML = `<div class="page-pad" style="max-width:980px"><h1>${esc(t('Settings'))}</h1>
      <div class="card"><h3 style="margin-top:0">${esc(t('General'))}</h3><div class="form">
        <label>${esc(t('Language'))}</label><select data-s="lang">${UI.selectOptions([['en', 'English'], ['ar', 'العربية']], L.lang)}</select>
        <label>${esc(t('Theme'))}</label><select data-s="theme">${UI.selectOptions([['light', t('Light')], ['dark', t('Dark')]], v.theme)}</select>
        <label>${esc(t('Default paper'))}</label><select data-s="paper">${PAPERS.filter(p => p.id !== 'custom').map(p => `<option value="${p.id}" ${v.paper === p.id ? 'selected' : ''}>${esc(t(p.label))}</option>`).join('')}</select>
        <label>${esc(t('Default resolution'))}</label><select data-s="dpi">${UI.selectOptions([[150, '150 DPI'], [200, '200 DPI'], [300, '300 DPI'], [600, '600 DPI']], v.dpi)}</select>
        <label>${esc(t('Low-resolution warning below'))}</label><select data-s="warnDpi">${UI.selectOptions([[150, '150 DPI'], [200, '200 DPI'], [250, '250 DPI'], [300, '300 DPI']], v.warnDpi)}</select>
        <label>${esc(t('Units shown'))}</label><select data-s="units">${UI.selectOptions([['mm', t('Millimetres')], ['in', t('Inches')]], v.units)}</select>
        <label>${esc(t('Thumbnail size'))}</label><input type="range" min="90" max="260" data-s="thumbSize" value="${v.thumbSize}">
        <label>${esc(t('Autosave projects'))}</label><label class="chk"><input type="checkbox" data-s="autosave" ${v.autosave ? 'checked' : ''}> ${esc(t('On'))}</label>
      </div></div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">${esc(t('Print quality tools'))}</h3>
        <div class="form"><label>${esc(t('Pixels'))}</label><div class="row"><input type="number" data-c="pw" value="3000" style="width:90px"> × <input type="number" data-c="ph" value="2000" style="width:90px"> px</div>
        <label>${esc(t('Resolution'))}</label><select data-c="dpi">${UI.selectOptions([[150, 150], [200, 200], [300, 300], [600, 600]], 300)}</select>
        <label>${esc(t('Print size'))}</label><b data-c-out></b>
        <label>${esc(t('Wanted print size'))}</label><div class="row"><input type="number" data-c="mw" value="150" style="width:90px"> × <input type="number" data-c="mh" value="100" style="width:90px"> mm</div>
        <label>${esc(t('Pixels needed'))}</label><b data-c-need></b>
        <label>${esc(t('Convert'))}</label><div class="row"><input type="number" data-c="v" value="100" style="width:90px"><select data-c="u">${UI.selectOptions([['mm', 'mm'], ['in', 'in'], ['px', 'px'], ['cm', 'cm']], 'mm')}</select><span data-c-conv class="small"></span></div></div>
        <div class="note small">${esc(t('Rule of thumb: 300 DPI looks sharp at normal viewing distance, 200 DPI is acceptable, below 150 DPI usually looks soft. Upscaling (interpolation) smooths pixels but cannot add detail.'))}</div>
        <div class="row"><button class="btn" data-a="calib">${icon('printer')}${esc(t('Print calibration page'))}</button><span class="small muted">${esc(t('Prints a 100 mm square and ruler so you can check your printer prints at exactly 100%.'))}</span></div>
      </div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">${esc(t('Colour management'))}</h3><p class="small">${esc(t('This app works in sRGB, the browser standard. Photos with embedded profiles (e.g. Adobe RGB) are converted to sRGB by the browser for display; exported JPG/PNG/PDF files are sRGB. Browsers cannot apply printer ICC profiles: for colour-critical work enable the printer driver’s colour management (or “ICM/ColorSync”) and choose the right paper type there.'))}</p></div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">${esc(t('Storage & backup'))}</h3>
        <p class="small">${est ? esc(t('Used {u} of about {q} available to this browser.', { u: fmtBytes(est.usage), q: fmtBytes(est.quota) })) : ''} ${Store.mem ? `<span class="badge bad">${esc(t('IndexedDB is not available: data is kept only until the page is closed.'))}</span>` : `<span class="badge ${persisted ? 'ok' : 'warn'}">${esc(persisted ? t('Persistent storage granted') : t('Storage may be cleared by the browser when disk space is low'))}</span>`}</p>
        <div class="row"><button class="btn" data-a="persist" ${persisted ? 'disabled' : ''}>${esc(t('Request persistent storage'))}</button><button class="btn" data-a="backup">${icon('download')}${esc(t('Export full backup'))}</button><button class="btn" data-a="restore">${icon('upload')}${esc(t('Import backup / project / templates'))}</button><button class="btn danger" data-a="wipe">${icon('trash')}${esc(t('Delete all app data'))}</button></div>
        <p class="small muted">${esc(t('Data lives in this browser profile only (IndexedDB). Clearing browsing data removes it. Export a backup regularly.'))}</p></div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">${esc(t('Browser limitations'))}</h3><ul class="small" style="padding-inline-start:18px;margin:0">
        <li>${esc(t('Printer selection, paper type, print quality, borderless mode and colour settings are controlled by the operating system print dialog and printer driver. A web page cannot read or set them.'))}</li>
        <li>${esc(t('For exact sizes print at 100% / Actual size with margins set to None. “Fit to page” in the browser dialog changes physical dimensions.'))}</li>
        <li>${esc(t('TIFF: Chrome, Edge and Firefox cannot display TIFF natively; this app includes a decoder for common baseline TIFFs (uncompressed, LZW, PackBits, Deflate). JPEG-compressed or tiled TIFFs, RAW and HEIC are not supported — convert them to JPG first.'))}</li>
        <li>${esc(t('Original file locations can only be tracked in Chrome/Edge (File System Access API) when importing with “Import & link originals” or a folder. Browsers never reveal full disk paths.'))}</li>
        <li>${esc(t('Background replacement uses colour selection, not AI. It works best with plain backgrounds.'))}</li>
      </ul></div>
      <p class="small muted" style="margin-top:14px">Photo Studio · ${esc(t('offline single-file app'))} · ${navigator.onLine ? esc(t('online')) : esc(t('offline'))}</p></div>`;
    const el = this.el;
    $$('[data-s]', el).forEach(i => i.addEventListener(i.type === 'range' ? 'change' : 'change', async () => { const k = i.dataset.s; const val = i.type === 'checkbox' ? i.checked : ['dpi', 'warnDpi', 'thumbSize'].includes(k) ? +i.value : i.value; if (k === 'lang') return L.set(val); await Settings.set(k, val); if (k === 'theme') App.applyTheme(); }));
    const calc = () => { const g = k => +$(`[data-c="${k}"]`, el).value || 0; const dpi = g('dpi'); $('[data-c-out]', el).textContent = `${round(g('pw') / dpi * 25.4, 1)} × ${round(g('ph') / dpi * 25.4, 1)} mm  (${round(g('pw') / dpi, 2)} × ${round(g('ph') / dpi, 2)} in)`; $('[data-c-need]', el).textContent = `${Math.ceil(g('mw') / 25.4 * dpi)} × ${Math.ceil(g('mh') / 25.4 * dpi)} px @ ${dpi} DPI`; const v = g('v'), u = $('[data-c="u"]', el).value; const mm = u === 'mm' ? v : u === 'cm' ? v * 10 : u === 'in' ? v * 25.4 : v / dpi * 25.4; $('[data-c-conv]', el).textContent = `= ${round(mm, 2)} mm = ${round(mm / 10, 2)} cm = ${round(mm / 25.4, 3)} in = ${Math.round(mm / 25.4 * dpi)} px @ ${dpi} DPI`; };
    $$('[data-c]', el).forEach(i => i.addEventListener('input', calc)); calc();
    const A = { calib: () => PrintEngine.dialog(PrintEngine.calibrationDoc()), persist: async () => { const ok = await navigator.storage?.persist?.(); UI.toast(ok ? t('Persistent storage granted') : t('The browser declined. Bookmarking or installing the page can help.')); this.onShow(); }, backup: () => Backup.export(), restore: () => App.pickJSON(f => ProjectManager.importFile(f)), wipe: async () => { if (await UI.confirm(t('Delete all app data'), t('This deletes all imported photo copies, projects, templates and history from this browser. Original files on disk are not touched.'), t('Delete everything'), true)) { for (const s of Store.STORES) await Store.clear(s); location.reload(); } } };
    $$('[data-a]', el).forEach(b => b.onclick = () => A[b.dataset.a]?.());
  }
};

/* ==========================================================================
   App shell / router
   ========================================================================== */
const App = {
  views: {}, cur: null,
  NAV: [['Studio', [['dashboard', 'home', 'Dashboard'], ['import', 'upload', 'Import Photos'], ['library', 'image', 'Photo Library'], ['projects', 'folder', 'Recent Projects'], ['editor', 'sliders', 'Photo Editor']]], ['Print & design', [['studio', 'printer', 'Photo Printing'], ['passport', 'id', 'Passport Photo Studio'], ['posts', 'megaphone', 'Posts & Posters'], ['tiles', 'grid', 'Poster on A4 sheets'], ['collage', 'collage', 'Collage Designer'], ['album', 'book', 'Album Creator'], ['calendar', 'calendar', 'Calendar Creator'], ['cards', 'card', 'Greeting Cards'], ['products', 'layout', 'Custom Print Layout'], ['templates', 'template', 'Templates Library']]], ['More', [['history', 'history', 'Print History'], ['settings', 'settings', 'Settings']]]],
  renderNav() { $('#sidebar').innerHTML = this.NAV.map(([sec, items]) => `<div class="nav-sec">${esc(t(sec))}</div>` + items.map(([id, ic, label]) => `<a data-nav="${id}" class="${this.cur === id ? 'active' : ''}">${icon(ic)}<span>${esc(t(label))}</span></a>`).join('')).join(''); $$('[data-nav]').forEach(a => a.onclick = () => { if (a.dataset.nav === 'import') { PhotoImporter.pickFiles(); document.body.classList.remove('navopen'); return; } this.go(a.dataset.nav); }); },
  async go(id, params) {
    const v = this.views[id]; if (!v) return; UI.closeCtx(); document.body.classList.remove('navopen', 'propsopen');
    if (this.cur === 'studio' && id !== 'studio' && Designer.doc && !Designer.saved) Designer.save(true);
    this.cur = id; $$('#main>.view').forEach(s => s.classList.toggle('active', s.dataset.view === id)); $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
    if (!['studio', 'editor'].includes(id)) { this.setTitle(''); UI.status(''); $('#statusRight').textContent = ''; }
    Store.kvSet('lastView', id);
    try { await v.onShow?.(params); } catch (e) { console.error(e); UI.toast(t('Something went wrong') + ': ' + e.message, 'bad', 6000); }
    if (!['studio'].includes(id)) this.footer();
  },
  footer() { const n = Photos.active().length; UI.status(t('{n} photos in library', { n })); },
  setTitle(s) { $('#topTitle').textContent = s || ''; document.title = (s ? s + ' · ' : '') + t('Photo Studio'); },
  applyTheme() { document.documentElement.dataset.theme = Settings.v.theme; $('#themeBtn').innerHTML = icon(Settings.v.theme === 'dark' ? 'sun' : 'moon'); },
  pickJSON(cb) { const i = $('#jsonInput'); i.value = ''; i.onchange = () => i.files[0] && cb(i.files[0]); i.click(); },
  async init() {
    $$('[data-ic]').forEach(e => e.innerHTML = icon(e.dataset.ic) + e.innerHTML);
    const ok = await Store.open(); await Settings.load();
    L.lang = await Store.kvGet('lang', (navigator.language || '').startsWith('ar') ? 'ar' : 'en'); L.apply(); this.applyTheme();
    await Photos.load(); await TemplateManager.load();
    const views = [Dashboard, PhotoLibrary, ProjectsView, ImageEditor, Designer, PassportStudio, PostsView, PosterTiler, CollageView, AlbumView, CalendarView, CardsView, ProductsView, TemplatesView, HistoryView, SettingsView];
    for (const v of views) { const sec = h(`<section class="view" data-view="${v.id}"></section>`); $('#main').appendChild(sec); this.views[v.id] = v; v.init?.(sec); }
    this.renderNav();
    Bus.on('lang', () => { this.renderNav(); this.footer(); });
    Bus.on('photos', () => { if (this.cur !== 'studio') this.footer(); });
    $('#hambBtn').onclick = () => document.body.classList.toggle('navopen');
    $('#langBtn').onclick = () => L.set(L.lang === 'ar' ? 'en' : 'ar');
    $('#themeBtn').onclick = async () => { await Settings.set('theme', Settings.v.theme === 'dark' ? 'light' : 'dark'); this.applyTheme(); };
    $('#importTop').onclick = () => PhotoImporter.pickFiles();
    // global drag & drop import
    let dragN = 0;
    document.addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragN++; document.body.classList.add('dragging'); } });
    document.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
    document.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => { dragN = 0; document.body.classList.remove('dragging'); if (e.defaultPrevented || e.target.closest?.('.desk')) return; if (e.dataTransfer?.files?.length) { e.preventDefault(); PhotoImporter.fromDataTransfer(e.dataTransfer).then(r => { if (r.length && navigator.storage?.persist) navigator.storage.persist().catch(() => { }); }); } });
    const net = () => { $('#netState').textContent = navigator.onLine ? '' : '● ' + t('offline'); }; addEventListener('online', net); addEventListener('offline', net); net();
    document.addEventListener('visibilitychange', () => { if (document.hidden && Designer.doc && !Designer.saved) Designer.save(true); });
    addEventListener('beforeunload', () => { if (Designer.doc && !Designer.saved) Designer.save(true); });
    addEventListener('resize', debounce(() => { if (this.cur === 'passport') { PassportStudio.drawView(); PassportStudio.drawSheet(); } if (this.cur === 'editor') ImageEditor.draw(); if (this.cur === 'tiles') PosterTiler.draw(); }, 200));
    if (!ok) UI.toast(t('IndexedDB is not available: data is kept only until the page is closed.'), 'bad', 8000);
    const last = await Store.kvGet('lastView', 'dashboard'); await this.go(this.views[last] ? last : 'dashboard');
    this.initPWA();
    window.__appReady = true;
  },
  initPWA() {
    // Installable/offline mode: only when served over http(s) (e.g. GitHub Pages); file:// keeps working without it.
    if (!/^https?:$/.test(location.protocol)) return;
    if ('serviceWorker' in navigator) {
      const hadCtrl = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl) UI.toast(t('App updated. Reload to use the new version.'), 'ok', 8000); });
    }
    const btn = $('#installBtn');
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this._bip = e; btn.hidden = false; });
    btn.onclick = async () => { if (!this._bip) return; this._bip.prompt(); try { await this._bip.userChoice; } catch { } this._bip = null; btn.hidden = true; };
    addEventListener('appinstalled', () => { btn.hidden = true; UI.toast(t('Installed. Photo Studio now works offline from your home screen.'), 'ok'); });
  }
};
window.addEventListener('DOMContentLoaded', () => App.init().catch(e => { console.error(e); document.body.insertAdjacentHTML('afterbegin', `<div style="padding:20px;color:#b91c1c">Startup error: ${esc(e.message)}</div>`); }));
