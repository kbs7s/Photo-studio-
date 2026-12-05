'use strict';
/* ==========================================================================
   Core utilities
   ========================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MM_PER_IN = 25.4, PT_MM = 25.4 / 72;
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = (...a) => { clearTimeout(t); fn(...a); }; return d; };
function fmtBytes(b) { if (!b && b !== 0) return '—'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return (i ? b.toFixed(1) : b) + ' ' + u[i]; }
function fmtDate(ts, withTime = true) { if (!ts) return '—'; const d = new Date(ts); try { return d.toLocaleString(L.lang === 'ar' ? 'ar' : 'en-GB', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }); } catch { return d.toISOString(); } }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
function safeName(s) { return String(s || 'untitled').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80); }
function blobToDataURL(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); }); }
async function dataURLToBlob(d) { return (await fetch(d)).blob(); }
function canvasToBlob(c, type = 'image/jpeg', q = 0.92) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Canvas export failed (image may be too large for this browser)')), type, q)); }
function newCanvas(w, hh) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; }
const Bus = { m: {}, on(e, f) { (this.m[e] ||= []).push(f); }, emit(e, d) { (this.m[e] || []).forEach(f => { try { f(d); } catch (err) { console.error(err); } }); } };

/* ==========================================================================
   Icons (inline SVG sprite)
   ========================================================================== */
const ICONS = {
  home: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', upload: 'M12 16V4M7 9l5-5 5 5M4 17v3h16v-3',
  image: 'M4 4h16v16H4zM8.5 8.5h.01M20 15l-5-5L5 20', folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  id: 'M3 4h18v16H3zM9 8.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5.5 17c.8-2 2-3 3.5-3s2.7 1 3.5 3M15 9h4M15 13h3',
  collage: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z', book: 'M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', card: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C10 4 6 4 6 7s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z',
  layout: 'M3 3h18v18H3zM3 9h18M9 9v12', template: 'M4 3h16v6H4zM4 13h7v8H4zM15 13h5v8h-5z', history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', star: 'M12 2l3 6.5 7 .9-5.1 4.8 1.3 7L12 17.8 5.8 21.2l1.3-7L2 9.4l7-.9z',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3', save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  text: 'M4 7V4h16v3M9 20h6M12 4v16', square: 'M4 4h16v16H4z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-2', rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5', rotl: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  flipH: 'M12 3v18M16 7l4 5-4 5zM8 7l-4 5 4 5z', flipV: 'M3 12h18M7 8l5-4 5 4zM7 16l5 4 5-4z', crop: 'M6 2v16h16M2 6h16v16',
  zin: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3M11 8v6M8 11h6', zout: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3M8 11h6',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', download: 'M12 3v12M7 10l5 5 5-5M4 19h16', eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', menu: 'M3 6h18M3 12h18M3 18h18', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10',
  alignL: 'M4 3v18M8 7h12M8 15h8', alignC: 'M12 3v18M6 7h12M8 15h8', alignR: 'M20 3v18M4 7h12M8 15h8', alignT: 'M3 4h18M7 8v12M15 8v8', alignM: 'M3 12h18M7 6v12M15 8v8', alignB: 'M3 20h18M7 4v12M15 8v8',
  distH: 'M4 3v18M20 3v18M10 7h4v10h-4z', distV: 'M3 4h18M3 20h18M7 10h10v4H7z', front: 'M9 9h11v11H9zM4 4h11v3M4 4v11h3', back: 'M4 4h11v11H4zM20 9v11H9v-3',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01', heart: 'M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z', props: 'M4 6h16M4 12h16M4 18h10',
  wand: 'M15 4V2M15 10V8M11 6h2M17 6h2M3 21l12-12', calc: 'M5 3h14v18H5zM8 7h8M8 12h2M12 12h2M8 16h2M12 16h2M16 12v4', share: 'M4 12v8h16v-8M12 3v13M7 8l5-5 5 5',
  megaphone: 'M3 10v4h3l6 4V6L6 10zM16 9a3.5 3.5 0 0 1 0 6M18.5 6.5a7 7 0 0 1 0 11',
  grid: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18', file: 'M6 2h9l5 5v15H6zM14 2v6h6', play: 'M6 4l14 8-14 8z', restore: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01'
};
function icon(n, cls = 'ic') { return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ICONS.square}"/></svg>`; }

/* ==========================================================================
   LocalizationManager  (English keys; Arabic dictionary in AR_DICT)
   ========================================================================== */
const L = {
  lang: 'en',
  t(k, vars) { let s = (this.lang === 'ar' && AR_DICT[k]) || k; if (vars) for (const v in vars) s = s.split('{' + v + '}').join(vars[v]); return s; },
  apply() {
    document.documentElement.lang = this.lang; document.documentElement.dir = this.lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-t]').forEach(e => { e.textContent = this.t(e.dataset.t); });
    $$('[data-tt]').forEach(e => { e.title = this.t(e.dataset.tt); });
  },
  async set(lang) { this.lang = lang; await Store.kvSet('lang', lang); this.apply(); Bus.emit('lang'); }
};
const t = (k, v) => L.t(k, v);

/* ==========================================================================
   StorageManager (IndexedDB with in-memory fallback)
   ========================================================================== */
const Store = {
  db: null, mem: null, STORES: ['photos', 'blobs', 'projects', 'templates', 'history', 'albums', 'kv'],
  open() {
    return new Promise(res => {
      if (!('indexedDB' in window)) { this.mem = {}; return res(false); }
      let req;
      try { req = indexedDB.open('photo-studio-db', 1); } catch (e) { this.mem = {}; return res(false); }
      req.onupgradeneeded = () => { const db = req.result; for (const s of this.STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' }); };
      req.onsuccess = () => { this.db = req.result; res(true); };
      req.onerror = () => { console.warn('IndexedDB unavailable', req.error); this.mem = {}; res(false); };
      req.onblocked = () => { this.mem = {}; res(false); };
    });
  },
  _m(s) { return (this.mem[s] ||= new Map()); },
  _req(store, mode, fn) {
    if (this.mem) return Promise.resolve(fn(null));
    return new Promise((res, rej) => { const tx = this.db.transaction(store, mode); const st = tx.objectStore(store); const r = fn(st); tx.oncomplete = () => res(r && 'result' in r ? r.result : undefined); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transaction aborted (storage full?)')); });
  },
  get(s, id) { if (this.mem) return Promise.resolve(this._m(s).get(id)); return this._req(s, 'readonly', st => st.get(id)); },
  put(s, obj) { if (this.mem) { this._m(s).set(obj.id ?? obj.key, obj); return Promise.resolve(); } return this._req(s, 'readwrite', st => { st.put(obj); }); },
  del(s, id) { if (this.mem) { this._m(s).delete(id); return Promise.resolve(); } return this._req(s, 'readwrite', st => { st.delete(id); }); },
  all(s) { if (this.mem) return Promise.resolve([...this._m(s).values()]); return this._req(s, 'readonly', st => st.getAll()); },
  clear(s) { if (this.mem) { this._m(s).clear(); return Promise.resolve(); } return this._req(s, 'readwrite', st => { st.clear(); }); },
  async kvGet(k, def) { try { const r = await this.get('kv', k); return r ? r.value : def; } catch { return def; } },
  kvSet(k, value) { return this.put('kv', { key: k, value }).catch(e => console.warn(e)); }
};

/* ==========================================================================
   UI helpers: toast, modal, prompt, confirm, context menu, progress
   ========================================================================== */
const UI = {
  toast(msg, kind = '', ms = 3200) { const e = h(`<div class="toast ${kind}">${esc(msg)}</div>`); $('#toasts').appendChild(e); setTimeout(() => e.remove(), ms); return e; },
  status(msg) { $('#statusText').textContent = msg || ''; },
  modal({ title, body, buttons = [], size = '', onOpen, closable = true }) {
    return new Promise(resolve => {
      const back = h(`<div class="modal-back"><div class="modal ${size}" role="dialog" aria-modal="true"><header><span class="grow">${esc(title || '')}</span>${closable ? `<button class="btn icon ghost" data-x>${icon('x')}</button>` : ''}</header><div class="body"></div><footer></footer></div></div>`);
      const bodyEl = $('.body', back); if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
      const foot = $('footer', back); if (!buttons.length) foot.remove();
      const close = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      buttons.forEach(b => { const btn = h(`<button class="btn ${b.cls || ''}">${esc(b.label)}</button>`); btn.onclick = async () => { if (b.onClick) { const r = await b.onClick(bodyEl, close); if (r === false) return; } close(b.value); }; foot.appendChild(btn); });
      const onKey = e => { if (e.key === 'Escape' && closable) close(undefined); };
      document.addEventListener('keydown', onKey);
      $('[data-x]', back)?.addEventListener('click', () => close(undefined));
      back.addEventListener('mousedown', e => { if (e.target === back && closable) close(undefined); });
      document.body.appendChild(back);
      onOpen && onOpen(bodyEl, close);
      const f = $('input,select,textarea', bodyEl); f && setTimeout(() => f.focus(), 30);
    });
  },
  async prompt(title, value = '', label = '') {
    let v = null;
    await this.modal({ title, body: `${label ? `<p class="muted small">${esc(label)}</p>` : ''}<input type="text" style="width:100%" value="${esc(value)}">`, buttons: [{ label: t('Cancel') }, { label: t('OK'), cls: 'primary', onClick: b => { v = $('input', b).value.trim(); } }], onOpen: (b, close) => { const i = $('input', b); i.select(); i.onkeydown = e => { if (e.key === 'Enter') { v = i.value.trim(); close(); } }; } });
    return v;
  },
  async confirm(title, msg, okLabel, danger = false) {
    const r = await this.modal({ title, body: `<p>${esc(msg)}</p>`, buttons: [{ label: t('Cancel'), value: false }, { label: okLabel || t('OK'), cls: danger ? 'primary danger' : 'primary', value: true }] });
    return !!r;
  },
  ctx(x, y, items) {
    this.closeCtx();
    const m = h('<div class="ctx" id="ctxMenu"></div>');
    items.forEach(it => { if (it === '-') return m.appendChild(h('<hr>')); const b = h(`<button>${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`); b.onclick = () => { this.closeCtx(); it.fn(); }; m.appendChild(b); });
    document.body.appendChild(m);
    const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
    setTimeout(() => document.addEventListener('pointerdown', this._cc = e => { if (!m.contains(e.target)) this.closeCtx(); }), 0);
  },
  closeCtx() { $('#ctxMenu')?.remove(); if (this._cc) document.removeEventListener('pointerdown', this._cc); this._cc = null; },
  progress(title) {
    const e = h(`<div class="toast" style="min-width:260px"><div style="margin-bottom:6px">${esc(title)}</div><div class="progress"><div></div></div></div>`);
    $('#toasts').appendChild(e);
    return { set(p, txt) { $('.progress>div', e).style.width = Math.round(p * 100) + '%'; if (txt) e.firstChild.textContent = txt; }, done() { e.remove(); } };
  },
  selectOptions(list, cur) { return list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`; }).join(''); }
};

/* Settings with defaults */
const Settings = {
  v: { theme: 'light', paper: 'A4', dpi: 300, units: 'mm', autosave: true, thumbSize: 150, warnDpi: 200, outPaperMode: 'same' },
  async load() { const s = await Store.kvGet('settings', {}); Object.assign(this.v, s); },
  async set(k, val) { this.v[k] = val; await Store.kvSet('settings', this.v); Bus.emit('settings', k); }
};
function fmtLen(mm) { return Settings.v.units === 'in' ? round(mm / MM_PER_IN, 2) + ' in' : round(mm, 1) + ' mm'; }
