/* ==========================================================================
   PhotoLibrary view
   ========================================================================== */
const PhotoLibrary = {
  id: 'library', title: 'Photo Library',
  st: { q: '', format: '', orient: '', date: '', minDim: 0, scope: 'all', scopeId: '', sort: 'date-desc', view: 'grid', sel: new Set(), last: null },
  init(el) {
    this.el = el; Bus.on('photos', () => { if (App.cur === 'library') this.render(); });
    el.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  },
  onShow(params) { if (params?.scope) { this.st.scope = params.scope; this.st.scopeId = params.scopeId || ''; } this.render(); },
  filtered() {
    const s = this.st; let arr = Photos.list.filter(p => s.scope === 'trash' ? p.deleted : !p.deleted);
    if (s.scope === 'fav') arr = arr.filter(p => p.favorite);
    if (s.scope === 'recent') { const cut = Date.now() - 7 * 864e5; arr = arr.filter(p => p.created > cut); }
    if (s.scope === 'album') arr = arr.filter(p => p.albums?.includes(s.scopeId));
    if (s.scope === 'folder') arr = arr.filter(p => (p.folder || '') === s.scopeId || (p.folder || '').startsWith(s.scopeId + '/'));
    if (s.scope === 'tag') arr = arr.filter(p => p.tags?.includes(s.scopeId));
    if (s.scope === 'edited') arr = arr.filter(p => p.source !== 'file');
    if (s.scope === 'dups') { const ids = new Set(Photos.dupGroups().flat().map(p => p.id)); arr = arr.filter(p => ids.has(p.id)); }
    if (s.q) { const q = s.q.toLowerCase(); arr = arr.filter(p => p.name.toLowerCase().includes(q) || (p.tags || []).some(x => x.toLowerCase().includes(q)) || (p.category || '').toLowerCase().includes(q)); }
    if (s.format) arr = arr.filter(p => p.ext === s.format || (s.format === 'JPG' && p.ext === 'JPEG'));
    if (s.orient) arr = arr.filter(p => s.orient === 'landscape' ? p.width > p.height : s.orient === 'portrait' ? p.height > p.width : p.width === p.height);
    if (s.date) { const days = { today: 1, week: 7, month: 30, year: 365 }[s.date]; const cut = Date.now() - days * 864e5; arr = arr.filter(p => (p.modified || p.created) >= cut); }
    if (s.minDim) arr = arr.filter(p => Math.max(p.width, p.height) >= s.minDim);
    const [k, dir] = s.sort.split('-'); const m = dir === 'asc' ? 1 : -1;
    const key = { name: p => p.name.toLowerCase(), date: p => p.modified || p.created, imported: p => p.created, size: p => p.size, dims: p => p.width * p.height }[k];
    arr.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * m; });
    if (s.scope === 'dups') arr.sort((a, b) => (a.dupOf || a.id).localeCompare(b.dupOf || b.id));
    return arr;
  },
  render() {
    const s = this.st, el = this.el; const items = this.filtered(); this.items = items;
    for (const id of [...s.sel]) if (!Photos.get(id)) s.sel.delete(id);
    const formats = [...new Set(Photos.active().map(p => p.ext))].sort();
    const scopeA = (scope, id, label, count) => `<a data-scope="${scope}" data-sid="${esc(id || '')}" class="${s.scope === scope && (s.scopeId || '') === (id || '') ? 'active' : ''}"><span>${esc(label)}</span><span class="muted small">${count ?? ''}</span></a>`;
    const act = Photos.active();
    el.innerHTML = `
    <div class="lib-toolbar">
      <button class="btn primary" data-a="import">${icon('upload')}${esc(t('Import photos'))}</button>
      <button class="btn" data-a="folder">${icon('folder')}${esc(t('Import folder'))}</button>
      ${window.showOpenFilePicker ? `<button class="btn" data-a="linked" title="${esc(t('Keeps a link to the original file on disk'))}">${icon('file')}${esc(t('Import & link originals'))}</button>` : ''}
      <input type="search" data-f="q" value="${esc(s.q)}" placeholder="${esc(t('Search by filename or tag'))}" style="min-width:180px;flex:1">
      <select data-f="format"><option value="">${esc(t('All formats'))}</option>${UI.selectOptions(formats, s.format)}</select>
      <select data-f="orient">${UI.selectOptions([['', t('Any orientation')], ['landscape', t('Landscape')], ['portrait', t('Portrait')], ['square', t('Square')]], s.orient)}</select>
      <select data-f="date">${UI.selectOptions([['', t('Any date')], ['today', t('Today')], ['week', t('Last 7 days')], ['month', t('Last 30 days')], ['year', t('Last year')]], s.date)}</select>
      <select data-f="minDim">${UI.selectOptions([[0, t('Any size')], [1200, '≥ 1200 px'], [2400, '≥ 2400 px'], [4000, '≥ 4000 px']], s.minDim)}</select>
      <select data-f="sort">${UI.selectOptions([['date-desc', t('Newest first')], ['date-asc', t('Oldest first')], ['imported-desc', t('Recently imported')], ['name-asc', t('Name A–Z')], ['name-desc', t('Name Z–A')], ['size-desc', t('Largest file')], ['size-asc', t('Smallest file')], ['dims-desc', t('Most pixels')], ['dims-asc', t('Fewest pixels')]], s.sort)}</select>
      <button class="btn icon ${s.view === 'grid' ? 'on' : ''}" data-a="grid" title="${esc(t('Grid view'))}">${icon('grid')}</button>
      <button class="btn icon ${s.view === 'list' ? 'on' : ''}" data-a="list" title="${esc(t('List view'))}">${icon('props')}</button>
    </div>
    <div class="lib-wrap">
      <div class="lib-side">
        <h3>${esc(t('Library'))}</h3>
        ${scopeA('all', '', t('All photos'), act.length)}${scopeA('fav', '', t('Favorites'), act.filter(p => p.favorite).length)}${scopeA('recent', '', t('Recently imported'), '')}${scopeA('edited', '', t('Edited copies'), act.filter(p => p.source !== 'file').length)}${scopeA('dups', '', t('Duplicates'), Photos.dupGroups().reduce((a, g) => a + g.length, 0))}${scopeA('trash', '', t('Recently deleted'), Photos.list.filter(p => p.deleted).length)}
        <h3 class="row" style="justify-content:space-between">${esc(t('Albums'))}<button class="btn sm ghost" data-a="newalbum">${icon('plus')}</button></h3>
        ${Photos.albums.map(a => scopeA('album', a.id, a.name, act.filter(p => p.albums?.includes(a.id)).length)).join('') || `<div class="muted small" style="padding:4px 8px">${esc(t('No albums yet'))}</div>`}
        <h3>${esc(t('Folders'))}</h3>
        ${Photos.folders().map(([f, n]) => scopeA('folder', f, f, n)).join('') || `<div class="muted small" style="padding:4px 8px">${esc(t('No folders'))}</div>`}
        <h3>${esc(t('Tags'))}</h3>
        ${Photos.tags().map(([f, n]) => scopeA('tag', f, '#' + f, n)).join('') || `<div class="muted small" style="padding:4px 8px">${esc(t('No tags'))}</div>`}
      </div>
      <div class="lib-main">
        ${s.sel.size ? this.selBar() : ''}
        ${!act.length && s.scope !== 'trash' ? `<div class="dropzone" data-drop>${icon('upload')}<p><b>${esc(t('Drop photos or folders here'))}</b><br>${esc(t('or use Import photos. Originals are never modified; the app stores its own copy in browser storage.'))}</p></div>` : ''}
        ${s.scope === 'trash' && items.length ? `<div class="row" style="margin-bottom:10px"><span class="muted small">${esc(t('Deleted photos stay here until you empty the trash.'))}</span><button class="btn sm danger" data-a="empty">${esc(t('Empty trash'))}</button></div>` : ''}
        ${s.scope === 'dups' ? `<div class="note">${esc(t('Possible duplicates are detected with a perceptual image hash (dHash, Hamming distance ≤ 4). Review before deleting.'))}</div>` : ''}
        <div class="muted small" style="margin-bottom:8px">${esc(t('{n} photos', { n: items.length }))}</div>
        <div class="gallery ${s.view === 'list' ? 'listv' : ''}" style="--thumb:${Settings.v.thumbSize}px">${items.map(p => this.cell(p)).join('')}</div>
      </div>
    </div>`;
    this.bind();
  },
  cell(p) {
    const s = this.st.sel.has(p.id);
    return `<div class="ph ${s ? 'sel' : ''}" data-id="${p.id}" tabindex="0"><img loading="lazy" decoding="async" src="${Img.thumb(p)}" alt=""><div class="chkbox" data-chk>${s ? '✓' : ''}</div>${p.favorite ? '<span class="fav">★</span>' : ''}${p.dupOf && Photos.get(p.dupOf) && !Photos.get(p.dupOf).deleted ? `<span class="badge warn dupb">${esc(t('duplicate?'))}</span>` : ''}<div class="cap">${esc(p.name)}</div><div class="meta">${p.width}×${p.height} · ${p.ext} · ${fmtBytes(p.size)} · ${fmtDate(p.modified || p.created, false)}</div></div>`;
  },
  selBar() {
    const n = this.st.sel.size, trash = this.st.scope === 'trash';
    if (trash) return `<div class="selbar"><b>${esc(t('{n} selected', { n }))}</b><button class="btn sm" data-b="restore">${icon('restore')}${esc(t('Restore'))}</button><button class="btn sm danger" data-b="purge">${icon('trash')}${esc(t('Delete permanently'))}</button><button class="btn sm ghost" data-b="clear">${esc(t('Clear selection'))}</button></div>`;
    return `<div class="selbar"><b>${esc(t('{n} selected', { n }))}</b>
      <button class="btn sm" data-b="print">${icon('printer')}${esc(t('Print'))}</button>
      <button class="btn sm" data-b="collage">${icon('collage')}${esc(t('Collage'))}</button>
      <button class="btn sm" data-b="edit">${icon('sliders')}${esc(t('Edit'))}</button>
      <button class="btn sm" data-b="fav">${icon('star')}${esc(t('Favorite'))}</button>
      <button class="btn sm" data-b="album">${icon('book')}${esc(t('Add to album'))}</button>
      ${this.st.scope === 'album' ? `<button class="btn sm" data-b="unalbum">${esc(t('Remove from album'))}</button>` : ''}
      <button class="btn sm" data-b="folder">${icon('folder')}${esc(t('Move to folder'))}</button>
      <button class="btn sm" data-b="tag">${icon('tag')}${esc(t('Add tag'))}</button>
      <button class="btn sm" data-b="export">${icon('download')}${esc(t('Download'))}</button>
      <button class="btn sm danger" data-b="trash">${icon('trash')}${esc(t('Delete'))}</button>
      <button class="btn sm ghost" data-b="all">${esc(t('Select all'))}</button>
      <button class="btn sm ghost" data-b="clear">${esc(t('Clear selection'))}</button></div>`;
  },
  bind() {
    const el = this.el, s = this.st;
    $$('[data-f]', el).forEach(i => { i.addEventListener(i.type === 'search' ? 'input' : 'change', debounce(() => { s[i.dataset.f] = i.dataset.f === 'minDim' ? +i.value : i.value; this.render(); const f = $(`[data-f="${i.dataset.f}"]`, el); if (i.type === 'search') { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, i.type === 'search' ? 250 : 0)); });
    $$('[data-scope]', el).forEach(a => a.onclick = () => { s.scope = a.dataset.scope; s.scopeId = a.dataset.sid; s.sel.clear(); this.render(); });
    $$('[data-scope="album"]', el).forEach(a => a.oncontextmenu = e => { e.preventDefault(); const al = Photos.albums.find(x => x.id === a.dataset.sid); UI.ctx(e.clientX, e.clientY, [{ label: t('Rename album'), icon: 'text', fn: async () => { const n = await UI.prompt(t('Rename album'), al.name); if (n) { al.name = n; Photos.saveAlbum(al); } } }, { label: t('Delete album'), icon: 'trash', fn: async () => { if (await UI.confirm(t('Delete album'), t('The photos stay in the library.'), t('Delete'), true)) { Photos.delAlbum(al.id); s.scope = 'all'; } } }]); });
    const A = {
      import: () => PhotoImporter.pickFiles(), folder: () => PhotoImporter.pickFolder(), linked: () => PhotoImporter.pickFiles(true),
      grid: () => { s.view = 'grid'; this.render(); }, list: () => { s.view = 'list'; this.render(); },
      newalbum: async () => { const n = await UI.prompt(t('New album'), '', t('Album name')); if (n) { const a = { id: uid('a'), name: n, created: Date.now() }; await Photos.saveAlbum(a); if (s.sel.size) await this.bulk('albumAdd', a.id); } },
      empty: async () => { const ids = Photos.list.filter(p => p.deleted).map(p => p.id); if (ids.length && await UI.confirm(t('Empty trash'), t('Permanently delete {n} photos from the app? Your original files on disk are not touched.', { n: ids.length }), t('Delete permanently'), true)) Photos.purge(ids); }
    };
    $$('[data-a]', el).forEach(b => b.onclick = () => A[b.dataset.a]?.());
    $$('[data-b]', el).forEach(b => b.onclick = () => this.bulk(b.dataset.b));
    const g = $('.gallery', el);
    g.addEventListener('click', e => {
      const c = e.target.closest('.ph'); if (!c) return; const id = c.dataset.id;
      if (e.shiftKey && s.last) { const ids = this.items.map(p => p.id); const a = ids.indexOf(s.last), b = ids.indexOf(id); ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => s.sel.add(x)); }
      else if (e.ctrlKey || e.metaKey || e.target.closest('[data-chk]') || s.sel.size) { s.sel.has(id) ? s.sel.delete(id) : s.sel.add(id); }
      else { this.preview(id); return; }
      s.last = id; this.render();
    });
    g.addEventListener('dblclick', e => { const c = e.target.closest('.ph'); if (c) this.preview(c.dataset.id); });
    g.addEventListener('keydown', e => { const c = e.target.closest('.ph'); if (c && e.key === 'Enter') this.preview(c.dataset.id); });
    g.addEventListener('contextmenu', e => {
      const c = e.target.closest('.ph'); if (!c) return; e.preventDefault(); const id = c.dataset.id; const p = Photos.get(id);
      if (!s.sel.has(id)) { s.sel.clear(); s.sel.add(id); this.render(); }
      UI.ctx(e.clientX, e.clientY, p.deleted ? [{ label: t('Restore'), icon: 'restore', fn: () => this.bulk('restore') }, { label: t('Delete permanently'), icon: 'trash', fn: () => this.bulk('purge') }] : [
        { label: t('Open preview'), icon: 'eye', fn: () => this.preview(id) }, { label: t('Edit photo'), icon: 'sliders', fn: () => App.go('editor', { id }) },
        { label: t('Print'), icon: 'printer', fn: () => this.bulk('print') }, { label: t('Passport / ID photo'), icon: 'id', fn: () => App.go('passport', { id }) },
        { label: t('Make a post / poster'), icon: 'megaphone', fn: () => App.go('posts', { ids: [...s.sel].filter(x => Photos.get(x)) }) }, { label: t('Poster on A4 sheets'), icon: 'grid', fn: () => App.go('tiles', { id }) }, { label: t('Split photo for Instagram'), icon: 'collage', fn: () => PhotoSplitter.open(id) },
        '-', { label: p.favorite ? t('Remove favorite') : t('Favorite'), icon: 'star', fn: () => this.bulk('fav') }, { label: t('Rename'), icon: 'text', fn: () => this.rename(id) },
        { label: t('Add to album'), icon: 'book', fn: () => this.bulk('album') }, '-', { label: t('Delete'), icon: 'trash', fn: () => this.bulk('trash') }]);
    });
    const dz = $('[data-drop]', el);
    if (dz) { dz.onclick = () => PhotoImporter.pickFiles(); }
  },
  async rename(id) { const p = Photos.get(id); const n = await UI.prompt(t('Rename'), p.name); if (n) { p.name = n; await Photos.save(p); } },
  async bulk(action, arg) {
    const s = this.st; const ids = [...s.sel]; const recs = ids.map(id => Photos.get(id)).filter(Boolean);
    switch (action) {
      case 'clear': s.sel.clear(); break;
      case 'all': this.items.forEach(p => s.sel.add(p.id)); break;
      case 'fav': { const v = !recs.every(p => p.favorite); for (const p of recs) { p.favorite = v; await Store.put('photos', p); } break; }
      case 'trash': await Photos.trash(ids); s.sel.clear(); UI.toast(t('Moved {n} photos to Recently deleted', { n: ids.length })); break;
      case 'restore': await Photos.restore(ids); s.sel.clear(); break;
      case 'purge': if (await UI.confirm(t('Delete permanently'), t('Permanently delete {n} photos from the app? Your original files on disk are not touched.', { n: ids.length }), t('Delete permanently'), true)) { await Photos.purge(ids); s.sel.clear(); } break;
      case 'album': {
        if (!Photos.albums.length) { const n = await UI.prompt(t('New album'), '', t('Album name')); if (!n) return; const a = { id: uid('a'), name: n, created: Date.now() }; await Photos.saveAlbum(a); arg = a.id; }
        else { let pick = null; await UI.modal({ title: t('Add to album'), body: `<select style="width:100%">${Photos.albums.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}<option value="__new">+ ${esc(t('New album'))}</option></select>`, buttons: [{ label: t('Cancel') }, { label: t('Add'), cls: 'primary', onClick: b => { pick = $('select', b).value; } }] }); if (!pick) return; if (pick === '__new') { const n = await UI.prompt(t('New album'), '', t('Album name')); if (!n) return; const a = { id: uid('a'), name: n, created: Date.now() }; await Photos.saveAlbum(a); pick = a.id; } arg = pick; }
      } // falls through
      case 'albumAdd': for (const p of recs) { p.albums = [...new Set([...(p.albums || []), arg])]; await Store.put('photos', p); } UI.toast(t('Added to album'), 'ok'); break;
      case 'unalbum': for (const p of recs) { p.albums = (p.albums || []).filter(a => a !== s.scopeId); await Store.put('photos', p); } break;
      case 'folder': { const f = await UI.prompt(t('Move to folder'), recs[0]?.folder || '', t('Folder path, e.g. Family/2026. Leave empty for no folder.')); if (f === null) return; for (const p of recs) { p.folder = f.replace(/^\/+|\/+$/g, ''); await Store.put('photos', p); } break; }
      case 'tag': { const tg = await UI.prompt(t('Add tag'), '', t('Separate multiple tags with commas')); if (!tg) return; const tags = tg.split(',').map(x => x.trim()).filter(Boolean); for (const p of recs) { p.tags = [...new Set([...(p.tags || []), ...tags])]; await Store.put('photos', p); } break; }
      case 'print': App.go('studio', { newWith: ids }); return;
      case 'collage': Creative.newCollage(ids); return;
      case 'edit': App.go('editor', { id: ids[0] }); return;
      case 'export': for (const p of recs) { try { download(await Img.blob(p.id), p.name); await sleep(150); } catch (e) { UI.toast(e.message, 'bad'); } } return;
    }
    Bus.emit('photos');
  },
  async preview(id) {
    const ids = this.items?.map(p => p.id) || [id]; let idx = Math.max(0, ids.indexOf(id));
    const body = h(`<div style="display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:14px" class="pvgrid"><div><div class="preview-big"><img></div><div class="row" style="margin-top:8px;justify-content:center"><button class="btn sm" data-z="-">${icon('zout')}</button><span class="small muted" data-zl>100%</span><button class="btn sm" data-z="+">${icon('zin')}</button><button class="btn sm" data-z="fit">${icon('fit')}${esc(t('Fit'))}</button><button class="btn sm" data-z="1">1:1</button><span class="grow"></span><button class="btn sm" data-n="-1">‹ ${esc(t('Previous'))}</button><button class="btn sm" data-n="1">${esc(t('Next'))} ›</button></div></div><div class="info" style="min-width:0"></div></div>`);
    if (innerWidth < 860) body.style.gridTemplateColumns = '1fr';
    const img = $('img', body), box = $('.preview-big', body); let z = 1, fitZ = 1, px = 0, py = 0;
    const apply = () => { img.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) scale(${z})`; $('[data-zl]', body).textContent = Math.round(z * 100) + '%'; };
    const fit = () => { const p = Photos.get(ids[idx]); const r = box.getBoundingClientRect(); fitZ = Math.min(r.width / p.width, r.height / p.height, 1); z = fitZ; px = py = 0; apply(); };
    const load = async () => {
      const p = Photos.get(ids[idx]); img.src = Img.thumb(p); img.style.width = p.width + 'px'; img.style.height = p.height + 'px'; fit();
      try { img.src = URL.createObjectURL(await Img.blob(p.id)); } catch { }
      const ex = p.exif || {}; const par = p.parentId && Photos.get(p.parentId);
      const dpiInfo = [150, 300].map(d => `${d} DPI: ${round(p.width / d * 25.4, 1)} × ${round(p.height / d * 25.4, 1)} mm`).join('<br>');
      $('.info', body).innerHTML = `
        <div class="col">
          <div class="row"><input type="text" class="grow" data-k="name" value="${esc(p.name)}"><button class="btn icon ${p.favorite ? 'on' : ''}" data-act="fav" title="${esc(t('Favorite'))}">${icon('star')}</button></div>
          <div class="row"><button class="btn sm" data-act="edit">${icon('sliders')}${esc(t('Edit'))}</button><button class="btn sm" data-act="print">${icon('printer')}${esc(t('Print'))}</button><button class="btn sm" data-act="passport">${icon('id')}${esc(t('ID photo'))}</button><button class="btn sm" data-act="dl">${icon('download')}</button><button class="btn sm danger" data-act="del">${icon('trash')}</button></div>
          <dl class="kv">
            <dt>${esc(t('Dimensions'))}</dt><dd>${p.width} × ${p.height} px (${round(p.width * p.height / 1e6, 1)} MP)</dd>
            <dt>${esc(t('Format'))}</dt><dd>${esc(p.ext)} · ${fmtBytes(p.size)}</dd>
            <dt>${esc(t('Print size'))}</dt><dd class="small">${dpiInfo}</dd>
            <dt>${esc(t('File date'))}</dt><dd>${fmtDate(p.modified)}</dd><dt>${esc(t('Imported'))}</dt><dd>${fmtDate(p.created)}</dd>
            <dt>${esc(t('Original'))}</dt><dd class="small">${esc(p.path || p.name)} ${p.handle ? `<button class="btn sm" data-act="verify">${esc(t('Check file'))}</button>` : `<span class="muted">(${esc(t('copy stored in app'))})</span>`}</dd>
            ${par ? `<dt>${esc(t('Edited from'))}</dt><dd><a href="#" data-act="parent">${esc(par.name)}</a></dd>` : ''}
            ${p.icc ? `<dt>ICC</dt><dd class="small">${esc(p.icc)}<br><span class="muted">${esc(t('Browsers convert to sRGB for display and printing. Output from this app is sRGB.'))}</span></dd>` : ''}
            ${Object.entries(ex).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('')}
          </dl>
          <label class="small muted">${esc(t('Tags (comma separated)'))}</label><input type="text" data-k="tags" value="${esc((p.tags || []).join(', '))}">
          <label class="small muted">${esc(t('Category'))}</label><input type="text" data-k="category" list="catList" value="${esc(p.category || '')}"><datalist id="catList">${['Family', 'Travel', 'Events', 'Portraits', 'Documents', 'Nature'].map(c => `<option value="${esc(t(c))}">`).join('')}</datalist>
          <label class="small muted">${esc(t('Folder'))}</label><input type="text" data-k="folder" value="${esc(p.folder || '')}">
        </div>`;
      $$('[data-k]', body).forEach(i => i.onchange = async () => { const v = i.value.trim(); p[i.dataset.k] = i.dataset.k === 'tags' ? v.split(',').map(x => x.trim()).filter(Boolean) : v; await Photos.save(p); });
      $$('[data-act]', body).forEach(b => b.onclick = async e => {
        e.preventDefault(); const a = b.dataset.act;
        if (a === 'fav') { p.favorite = !p.favorite; await Photos.save(p); b.classList.toggle('on', p.favorite); }
        if (a === 'edit') { closeM(); App.go('editor', { id: p.id }); }
        if (a === 'print') { closeM(); App.go('studio', { newWith: [p.id] }); }
        if (a === 'passport') { closeM(); App.go('passport', { id: p.id }); }
        if (a === 'dl') download(await Img.blob(p.id), p.name);
        if (a === 'del') { await Photos.trash([p.id]); closeM(); }
        if (a === 'parent') { idx = ids.indexOf(par.id); if (idx < 0) { ids.push(par.id); idx = ids.length - 1; } load(); }
        if (a === 'verify') { try { if ((await p.handle.queryPermission?.({ mode: 'read' })) !== 'granted') await p.handle.requestPermission?.({ mode: 'read' }); const f = await p.handle.getFile(); UI.toast(t('Original found') + `: ${f.name} · ${fmtBytes(f.size)} · ${fmtDate(f.lastModified)}`, 'ok', 5000); } catch (err) { UI.toast(t('Original file is not reachable (moved, deleted or permission denied).'), 'bad'); } }
      });
    };
    let closeM;
    UI.modal({ title: t('Photo preview'), size: 'wide', body, onOpen: (b, close) => { closeM = close; setTimeout(load, 10); } });
    $$('[data-z]', body).forEach(b => b.onclick = () => { const v = b.dataset.z; if (v === 'fit') return fit(); if (v === '1') z = 1; else z = clamp(z * (v === '+' ? 1.25 : 0.8), 0.02, 8); apply(); });
    $$('[data-n]', body).forEach(b => b.onclick = () => { idx = (idx + +b.dataset.n + ids.length) % ids.length; load(); });
    box.addEventListener('wheel', e => { e.preventDefault(); z = clamp(z * (e.deltaY < 0 ? 1.12 : 0.89), 0.02, 8); apply(); }, { passive: false });
    let drag = null; const ptrs = new Map(); let pinch0 = 0, z0 = 1;
    box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); drag = { x: e.clientX - px, y: e.clientY - py }; if (ptrs.size === 2) { const [a, c] = [...ptrs.values()]; pinch0 = Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY); z0 = z; } });
    box.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e); if (ptrs.size === 2) { const [a, c] = [...ptrs.values()]; z = clamp(z0 * Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY) / pinch0, 0.02, 8); apply(); return; } if (drag) { px = e.clientX - drag.x; py = e.clientY - drag.y; apply(); } });
    const up = e => { ptrs.delete(e.pointerId); if (!ptrs.size) drag = null; };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  }
};
