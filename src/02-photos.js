/* ==========================================================================
   EXIF / ICC readers (JPEG + PNG), minimal and defensive
   ========================================================================== */
const Exif = {
  parse(buf) {
    try {
      const dv = new DataView(buf); if (dv.getUint16(0) !== 0xFFD8) return null;
      let off = 2; const out = {};
      while (off + 4 < dv.byteLength) {
        const marker = dv.getUint16(off); if ((marker & 0xFF00) !== 0xFF00) break;
        const len = dv.getUint16(off + 2);
        if (marker === 0xFFE1 && dv.getUint32(off + 4) === 0x45786966) { this.readTiff(dv, off + 10, out); }
        if (marker === 0xFFE2 && !out._icc) { const icc = Icc.fromJpegSegment(dv, off + 4, len - 2); if (icc) out._icc = icc; }
        if (marker === 0xFFDA) break;
        off += 2 + len;
      }
      return out;
    } catch (e) { console.warn('EXIF parse', e); return null; }
  },
  readTiff(dv, start, out) {
    const le = dv.getUint16(start) === 0x4949;
    const u16 = o => dv.getUint16(start + o, le), u32 = o => dv.getUint32(start + o, le), s32 = o => dv.getInt32(start + o, le);
    const TAGS = { 0x010F: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x011A: 'XResolution', 0x0128: 'ResolutionUnit', 0x0131: 'Software', 0x0132: 'DateTime', 0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8827: 'ISO', 0x9003: 'DateTimeOriginal', 0x920A: 'FocalLength', 0x9209: 'Flash', 0xA434: 'LensModel', 0xA002: 'PixelXDimension', 0xA003: 'PixelYDimension', 0xA001: 'ColorSpace', 0x8769: '_exif', 0x8825: '_gps' };
    const GPS = { 1: 'LatRef', 2: 'Lat', 3: 'LonRef', 4: 'Lon', 6: 'Altitude' };
    const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    const readVal = (entry, type, count) => {
      const sz = sizes[type] || 1; let vo = entry + 8; if (sz * count > 4) vo = u32(entry + 8);
      const one = i => { const o = vo + i * sz; switch (type) { case 1: case 7: return dv.getUint8(start + o); case 3: return u16(o); case 4: return u32(o); case 9: return s32(o); case 5: { const d = u32(o + 4); return d ? u32(o) / d : 0; } case 10: { const d = s32(o + 4); return d ? s32(o) / d : 0; } default: return null; } };
      if (type === 2) { let s = ''; for (let i = 0; i < count - 1; i++) { const c = dv.getUint8(start + vo + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); }
      if (count === 1) return one(0); const arr = []; for (let i = 0; i < Math.min(count, 8); i++) arr.push(one(i)); return arr;
    };
    const readIFD = (ifd, map, target) => {
      const n = u16(ifd);
      for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; const tag = u16(e), type = u16(e + 2), count = u32(e + 4); const name = map[tag]; if (!name) continue; try { target[name] = readVal(e, type, count); } catch { } }
    };
    readIFD(u32(4), TAGS, out);
    if (out._exif) { readIFD(out._exif, TAGS, out); delete out._exif; }
    if (out._gps) { const g = {}; readIFD(out._gps, GPS, g); delete out._gps; if (Array.isArray(g.Lat) && Array.isArray(g.Lon)) { const dms = a => a[0] + a[1] / 60 + a[2] / 3600; out.GPS = `${round(dms(g.Lat) * (g.LatRef === 'S' ? -1 : 1), 5)}, ${round(dms(g.Lon) * (g.LonRef === 'W' ? -1 : 1), 5)}`; } }
    if (typeof out.ExposureTime === 'number' && out.ExposureTime > 0 && out.ExposureTime < 1) out.ExposureTime = '1/' + Math.round(1 / out.ExposureTime) + ' s';
    if (typeof out.FNumber === 'number') out.FNumber = 'f/' + round(out.FNumber, 1);
    if (typeof out.FocalLength === 'number') out.FocalLength = round(out.FocalLength, 1) + ' mm';
    if (out.ColorSpace !== undefined) out.ColorSpace = out.ColorSpace === 1 ? 'sRGB' : out.ColorSpace === 65535 ? 'Uncalibrated (often Adobe RGB)' : out.ColorSpace;
  }
};
const Icc = {
  fromJpegSegment(dv, off, len) {
    const sig = 'ICC_PROFILE'; for (let i = 0; i < sig.length; i++) if (dv.getUint8(off + i) !== sig.charCodeAt(i)) return null;
    return this.desc(new DataView(dv.buffer, dv.byteOffset + off + 14, Math.max(0, len - 14))) || 'Embedded ICC profile';
  },
  desc(p) {
    try {
      const n = p.getUint32(128);
      for (let i = 0; i < n; i++) {
        const e = 132 + i * 12; const sig = p.getUint32(e), o = p.getUint32(e + 4);
        if (sig !== 0x64657363) continue; // 'desc'
        const type = p.getUint32(o);
        if (type === 0x64657363) { const c = p.getUint32(o + 8); let s = ''; for (let k = 0; k < c - 1 && k < 120; k++) s += String.fromCharCode(p.getUint8(o + 12 + k)); return s; }
        if (type === 0x6D6C7563) { const rl = p.getUint32(o + 20), ro = p.getUint32(o + 24); let s = ''; for (let k = 0; k < rl && k < 240; k += 2) s += String.fromCharCode(p.getUint16(o + ro + k)); return s; }
      }
    } catch { }
    return null;
  },
  fromPng(buf) {
    try { const dv = new DataView(buf); let off = 8; while (off < dv.byteLength - 8) { const len = dv.getUint32(off); const type = String.fromCharCode(dv.getUint8(off + 4), dv.getUint8(off + 5), dv.getUint8(off + 6), dv.getUint8(off + 7)); if (type === 'iCCP') { let s = ''; for (let i = 0; i < 79; i++) { const c = dv.getUint8(off + 8 + i); if (!c) break; s += String.fromCharCode(c); } return s || 'Embedded ICC profile'; } if (type === 'IDAT') break; off += 12 + len; } } catch { }
    return null;
  }
};

/* ==========================================================================
   Minimal baseline TIFF decoder (strips; none / LZW / PackBits / Deflate; 8/16-bit; gray, RGB(A), palette)
   ========================================================================== */
const Tiff = {
  isTiff(u8) { return (u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4D && u8[1] === 0x4D && u8[3] === 42); },
  async decode(buf) {
    const dv = new DataView(buf); const le = dv.getUint16(0) === 0x4949;
    const u16 = o => dv.getUint16(o, le), u32 = o => dv.getUint32(o, le);
    const ifd = u32(4); const n = u16(ifd); const tags = {};
    const tsz = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 16: 8 };
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4); const sz = (tsz[type] || 1) * cnt; const vo = sz > 4 ? u32(e + 8) : e + 8;
      const vals = []; for (let k = 0; k < Math.min(cnt, 100000); k++) vals.push(type === 3 ? u16(vo + k * 2) : type === 4 ? u32(vo + k * 4) : dv.getUint8(vo + k));
      tags[tag] = vals;
    }
    const W = tags[256]?.[0], H = tags[257]?.[0]; if (!W || !H) throw new Error('TIFF: missing dimensions');
    if (tags[322]) throw new Error('TIFF: tiled TIFF is not supported in the browser decoder');
    const comp = tags[259]?.[0] || 1, photo = tags[262]?.[0] ?? 1, spp = tags[277]?.[0] || 1, bps = tags[258]?.[0] || 8, planar = tags[284]?.[0] || 1, pred = tags[317]?.[0] || 1;
    if (![1, 5, 8, 32946, 32773].includes(comp)) throw new Error('TIFF: compression ' + comp + ' is not supported (use JPEG/PNG)');
    if (![8, 16].includes(bps) || planar !== 1) throw new Error('TIFF: only 8/16-bit interleaved images are supported');
    const offs = tags[273], cnts = tags[279], rps = tags[278]?.[0] || H; const Bps = bps / 8; const rowBytes = W * spp * Bps;
    const raw = new Uint8Array(rowBytes * H); let pos = 0;
    for (let s = 0; s < offs.length; s++) {
      let chunk = new Uint8Array(buf, offs[s], cnts ? cnts[s] : Math.min(buf.byteLength - offs[s], rowBytes * rps));
      if (comp === 5) chunk = this.lzw(chunk, rowBytes * Math.min(rps, H - s * rps));
      else if (comp === 32773) chunk = this.packbits(chunk, rowBytes * Math.min(rps, H - s * rps));
      else if (comp === 8 || comp === 32946) { if (!('DecompressionStream' in window)) throw new Error('TIFF: Deflate not supported in this browser'); chunk = new Uint8Array(await new Response(new Blob([chunk]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
      raw.set(chunk.subarray(0, Math.min(chunk.length, raw.length - pos)), pos); pos += chunk.length;
    }
    if (pred === 2 && Bps === 1) for (let y = 0; y < H; y++) { const r = y * rowBytes; for (let x = spp; x < rowBytes; x++) raw[r + x] = (raw[r + x] + raw[r + x - spp]) & 255; }
    const c = newCanvas(W, H); const ctx = c.getContext('2d'); const img = ctx.createImageData(W, H); const d = img.data; const cmap = tags[320];
    const sample = (i) => Bps === 1 ? raw[i] : (le ? raw[i + 1] : raw[i]);
    for (let p = 0, i = 0; p < W * H; p++, i += spp * Bps) {
      let r, g, b, a = 255;
      if (photo === 2) { r = sample(i); g = sample(i + Bps); b = sample(i + 2 * Bps); if (spp > 3) a = sample(i + 3 * Bps); }
      else if (photo === 3 && cmap) { const idx = raw[i]; const n3 = cmap.length / 3; r = cmap[idx] >> 8; g = cmap[n3 + idx] >> 8; b = cmap[2 * n3 + idx] >> 8; }
      else { let v = sample(i); if (photo === 0) v = 255 - v; r = g = b = v; if (spp > 1) a = sample(i + Bps); }
      d[p * 4] = r; d[p * 4 + 1] = g; d[p * 4 + 2] = b; d[p * 4 + 3] = a;
    }
    ctx.putImageData(img, 0, 0); return c;
  },
  packbits(src, outLen) { const out = new Uint8Array(outLen); let i = 0, o = 0; while (i < src.length && o < outLen) { let n = src[i++]; if (n > 127) n -= 256; if (n >= 0) { for (let k = 0; k <= n && o < outLen; k++) out[o++] = src[i++]; } else if (n !== -128) { const v = src[i++]; for (let k = 0; k < 1 - n && o < outLen; k++) out[o++] = v; } } return out; },
  lzw(src, outLen) {
    const out = new Uint8Array(outLen); let o = 0; let bitPos = 0; let codeLen = 9; let dict = []; const reset = () => { dict = []; for (let i = 0; i < 256; i++) dict[i] = [i]; dict[256] = null; dict[257] = null; codeLen = 9; };
    const read = () => { let v = 0; for (let k = 0; k < codeLen; k++) { const byte = src[(bitPos >> 3)]; if (byte === undefined) return 257; v = (v << 1) | ((byte >> (7 - (bitPos & 7))) & 1); bitPos++; } return v; };
    reset(); let prev = null;
    while (o < outLen) {
      const code = read(); if (code === 257) break;
      if (code === 256) { reset(); prev = null; continue; }
      let entry; if (code < dict.length && dict[code]) entry = dict[code]; else if (prev) entry = prev.concat(prev[0]); else break;
      for (let k = 0; k < entry.length && o < outLen; k++) out[o++] = entry[k];
      if (prev) dict.push(prev.concat(entry[0]));
      prev = entry;
      if (dict.length + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
    }
    return out;
  }
};

/* ==========================================================================
   Image cache (thumbnails, previews, render bitmaps)
   ========================================================================== */
const Img = {
  thumbs: new Map(), previews: new Map(), bmps: new Map(), MAX_BMPS: 8,
  async decode(blob, opts) {
    if (window.createImageBitmap) { try { return await createImageBitmap(blob, Object.assign({ imageOrientation: 'from-image' }, opts || {})); } catch (e) { if (opts) { try { return await createImageBitmap(blob, opts); } catch { } } } }
    const url = URL.createObjectURL(blob); const im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url);
    if (opts && opts.resizeWidth) { const s = opts.resizeWidth / im.naturalWidth; const c = newCanvas(opts.resizeWidth, im.naturalHeight * s); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; }
    return im;
  },
  thumb(rec) { if (!rec?.thumb) return ''; let u = this.thumbs.get(rec.id); if (!u) { u = URL.createObjectURL(rec.thumb); this.thumbs.set(rec.id, u); } return u; },
  async blob(id) { const r = await Store.get('blobs', id); if (!r) throw new Error('Image data missing for ' + id); return r.blob; },
  async preview(id) {
    if (this.previews.has(id)) return this.previews.get(id);
    const p = (async () => {
      const rec = Photos.get(id); const blob = await this.blob(id);
      if (!rec || Math.max(rec.width, rec.height) <= 1800) return URL.createObjectURL(blob);
      const s = 1800 / Math.max(rec.width, rec.height);
      const bm = await this.decode(blob, { resizeWidth: Math.round(rec.width * s), resizeHeight: Math.round(rec.height * s), resizeQuality: 'high' });
      const c = newCanvas(bm.width, bm.height); c.getContext('2d').drawImage(bm, 0, 0); bm.close?.();
      return URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9));
    })();
    this.previews.set(id, p); return p;
  },
  /** Bitmap for rendering, downsampled to at most `need` px on the long side (rounded up in buckets). */
  async bitmap(id, need = Infinity) {
    const rec = Photos.get(id); if (!rec) throw new Error('Photo not found');
    const long = Math.max(rec.width, rec.height); let target = Math.min(long, Math.ceil(need / 400) * 400 || long);
    if (target >= long * 0.85) target = long;
    const key = id + '|' + target;
    if (this.bmps.has(key)) { const v = this.bmps.get(key); this.bmps.delete(key); this.bmps.set(key, v); return v; }
    const blob = await this.blob(id); const s = target / long;
    const bm = s < 1 ? await this.decode(blob, { resizeWidth: Math.max(1, Math.round(rec.width * s)), resizeHeight: Math.max(1, Math.round(rec.height * s)), resizeQuality: 'high' }) : await this.decode(blob);
    this.bmps.set(key, bm);
    while (this.bmps.size > this.MAX_BMPS) { const k = this.bmps.keys().next().value; this.bmps.get(k)?.close?.(); this.bmps.delete(k); }
    return bm;
  },
  forget(id) { for (const k of [...this.bmps.keys()]) if (k.startsWith(id + '|')) { this.bmps.get(k)?.close?.(); this.bmps.delete(k); } const p = this.previews.get(id); if (p) p.then(u => URL.revokeObjectURL(u)); this.previews.delete(id); }
};

/* ==========================================================================
   Photos data layer
   ========================================================================== */
const Photos = {
  list: [], map: new Map(), albums: [],
  async load() { this.list = await Store.all('photos'); this.map = new Map(this.list.map(p => [p.id, p])); this.albums = await Store.all('albums'); },
  get(id) { return this.map.get(id); },
  active() { return this.list.filter(p => !p.deleted); },
  async save(rec, silent) { await Store.put('photos', rec); if (!this.map.has(rec.id)) this.list.push(rec); else { const i = this.list.findIndex(p => p.id === rec.id); this.list[i] = rec; } this.map.set(rec.id, rec); if (!silent) Bus.emit('photos'); },
  async addBlob(id, blob, original) { await Store.put('blobs', { id, blob, original: original || null }); },
  async trash(ids) { for (const id of ids) { const p = this.get(id); if (p) { p.deleted = true; p.deletedAt = Date.now(); await Store.put('photos', p); } } Bus.emit('photos'); },
  async restore(ids) { for (const id of ids) { const p = this.get(id); if (p) { p.deleted = false; delete p.deletedAt; await Store.put('photos', p); } } Bus.emit('photos'); },
  async purge(ids) { for (const id of ids) { await Store.del('photos', id); await Store.del('blobs', id); Img.forget(id); this.map.delete(id); } this.list = this.list.filter(p => this.map.has(p.id)); Bus.emit('photos'); },
  folders() { const s = new Map(); this.active().forEach(p => { if (p.folder) s.set(p.folder, (s.get(p.folder) || 0) + 1); }); return [...s.entries()].sort(); },
  tags() { const s = new Map(); this.active().forEach(p => (p.tags || []).forEach(tg => s.set(tg, (s.get(tg) || 0) + 1))); return [...s.entries()].sort(); },
  async saveAlbum(a) { await Store.put('albums', a); const i = this.albums.findIndex(x => x.id === a.id); if (i < 0) this.albums.push(a); else this.albums[i] = a; Bus.emit('photos'); },
  async delAlbum(id) { await Store.del('albums', id); this.albums = this.albums.filter(a => a.id !== id); for (const p of this.list) if (p.albums?.includes(id)) { p.albums = p.albums.filter(x => x !== id); await Store.put('photos', p); } Bus.emit('photos'); },
  hamming(a, b) { if (!a || !b) return 64; let d = 0; for (let i = 0; i < 16; i += 4) { let x = parseInt(a.substr(i, 4), 16) ^ parseInt(b.substr(i, 4), 16); while (x) { d += x & 1; x >>= 1; } } return d; },
  findDup(hash, exceptId) { for (const p of this.active()) if (p.id !== exceptId && p.hash && this.hamming(p.hash, hash) <= 4) return p; return null; },
  dupGroups() {
    const act = this.active().filter(p => p.hash); const seen = new Set(); const groups = [];
    for (let i = 0; i < act.length; i++) { if (seen.has(act[i].id)) continue; const g = [act[i]]; for (let j = i + 1; j < act.length; j++) if (!seen.has(act[j].id) && this.hamming(act[i].hash, act[j].hash) <= 4) { g.push(act[j]); seen.add(act[j].id); } if (g.length > 1) { seen.add(act[i].id); groups.push(g); } }
    return groups;
  }
};

/* ==========================================================================
   PhotoImporter
   ========================================================================== */
const PhotoImporter = {
  EXT: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tif', 'tiff', 'gif', 'avif'],
  async makeThumb(src, size = 360) {
    const w = src.width, hh = src.height; const s = Math.min(1, size / Math.max(w, hh));
    const c = newCanvas(w * s, hh * s); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    return canvasToBlob(c, 'image/jpeg', 0.82);
  },
  dhash(src) {
    const c = newCanvas(9, 8); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 9, 8); const d = x.getImageData(0, 0, 9, 8).data; let bits = '';
    for (let y = 0; y < 8; y++) for (let k = 0; k < 8; k++) { const i = (y * 9 + k) * 4, j = i + 4; const a = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114, b = d[j] * .299 + d[j + 1] * .587 + d[j + 2] * .114; bits += a > b ? '1' : '0'; }
    let hex = ''; for (let i = 0; i < 64; i += 4) hex += parseInt(bits.substr(i, 4), 2).toString(16); return hex;
  },
  async processFile(file, opts = {}) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const buf = await file.arrayBuffer(); const u8 = new Uint8Array(buf, 0, Math.min(16, buf.byteLength));
    let blob = file, original = null, type = file.type || 'image/' + ext, decoded;
    if (Tiff.isTiff(u8)) {
      type = 'image/tiff';
      try { decoded = await Img.decode(file); } catch { decoded = null; } // Safari decodes TIFF natively
      if (!decoded) { decoded = await Tiff.decode(buf); }
      const c = newCanvas(decoded.width, decoded.height); c.getContext('2d').drawImage(decoded, 0, 0);
      blob = await canvasToBlob(c, 'image/png'); original = file;
    } else {
      if (!/^image\//.test(type) && !this.EXT.includes(ext)) throw new Error(t('Unsupported file type'));
      try { decoded = await Img.decode(file); } catch (e) { throw new Error(t('This browser cannot decode this image format') + ` (${ext.toUpperCase()})`); }
    }
    const id = uid('p'); const exif = /jpe?g/.test(type) ? Exif.parse(buf) : null;
    const icc = exif?._icc || (type === 'image/png' ? Icc.fromPng(buf) : null); if (exif) delete exif._icc;
    const rec = {
      id, name: file.name, ext: ext.toUpperCase() === 'JPEG' ? 'JPG' : ext.toUpperCase(), type, size: file.size, width: decoded.width, height: decoded.height,
      created: Date.now(), modified: file.lastModified || Date.now(), taken: exif?.DateTimeOriginal || null, folder: opts.folder || '', albums: opts.album ? [opts.album] : [], tags: [], category: '', favorite: false, deleted: false,
      hash: this.dhash(decoded), exif: exif && Object.keys(exif).length ? exif : null, icc: icc || null, thumb: await this.makeThumb(decoded), source: opts.source || 'file', parentId: opts.parentId || null, edits: opts.edits || null,
      handle: opts.handle || null, path: opts.path || file.webkitRelativePath || file.name
    };
    decoded.close?.();
    const dup = this.findDupFor(rec); if (dup) rec.dupOf = dup.id;
    await Photos.addBlob(id, blob, original); await Photos.save(rec, true);
    return rec;
  },
  findDupFor(rec) { return Photos.findDup(rec.hash, rec.id); },
  async importFiles(files, opts = {}) {
    files = [...files].filter(f => f && f.size > 0);
    if (!files.length) return [];
    const pr = UI.progress(t('Importing {n} photos…', { n: files.length })); const out = []; const errs = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i]; pr.set(i / files.length, t('Importing') + ` ${i + 1}/${files.length}: ${f.name}`);
      try { const folder = opts.folder ?? (f.webkitRelativePath ? f.webkitRelativePath.split('/').slice(0, -1).join('/') : ''); out.push(await this.processFile(f, { ...opts, folder, handle: opts.handles?.[i] || null })); }
      catch (e) { console.warn(e); errs.push(`${f.name}: ${e.message}`); }
    }
    pr.done(); Bus.emit('photos');
    const dups = out.filter(r => r.dupOf).length;
    if (out.length) UI.toast(t('Imported {n} photos', { n: out.length }) + (dups ? ' · ' + t('{n} possible duplicates', { n: dups }) : ''), 'ok');
    if (errs.length) UI.modal({ title: t('Some files could not be imported'), body: `<p class="muted">${esc(t('Supported: JPG, PNG, WEBP, BMP, GIF, AVIF (browser-dependent) and baseline TIFF (uncompressed, LZW, PackBits, Deflate). RAW and HEIC files are not supported by browsers; convert them to JPG first.'))}</p><ul class="small">${errs.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, buttons: [{ label: t('OK'), cls: 'primary' }] });
    return out;
  },
  async pickFiles(withHandles = false) {
    if (withHandles && window.showOpenFilePicker) {
      try { const hs = await showOpenFilePicker({ multiple: true, types: [{ description: 'Images', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff', '.gif'] } }] }); const files = await Promise.all(hs.map(x => x.getFile())); return this.importFiles(files, { handles: hs }); }
      catch (e) { if (e.name === 'AbortError') return []; }
    }
    return new Promise(res => { const inp = $('#fileInput'); inp.value = ''; inp.onchange = async () => res(await this.importFiles(inp.files)); inp.click(); });
  },
  async pickFolder() {
    if (window.showDirectoryPicker) {
      try {
        const dir = await showDirectoryPicker(); const files = [], handles = [], folders = [];
        const walk = async (d, path) => { for await (const [name, hd] of d.entries()) { if (hd.kind === 'directory') await walk(hd, path + '/' + name); else if (this.EXT.includes(name.split('.').pop().toLowerCase())) { files.push(await hd.getFile()); handles.push(hd); folders.push(path); } } };
        await walk(dir, dir.name);
        const pr = UI.progress(t('Importing {n} photos…', { n: files.length })); const out = [];
        for (let i = 0; i < files.length; i++) { pr.set(i / files.length); try { out.push(await this.processFile(files[i], { folder: folders[i], handle: handles[i] })); } catch (e) { console.warn(e); } }
        pr.done(); Bus.emit('photos'); UI.toast(t('Imported {n} photos', { n: out.length }), 'ok'); return out;
      } catch (e) { if (e.name === 'AbortError') return []; }
    }
    return new Promise(res => { const inp = $('#dirInput'); inp.value = ''; inp.onchange = async () => res(await this.importFiles([...inp.files].filter(f => this.EXT.includes(f.name.split('.').pop().toLowerCase())))); inp.click(); });
  },
  async fromDataTransfer(dt) {
    const items = [...(dt.items || [])].filter(i => i.kind === 'file'); const files = [], handles = [];
    for (const it of items) {
      let hd = null; if (it.getAsFileSystemHandle) { try { hd = await it.getAsFileSystemHandle(); } catch { } }
      if (hd && hd.kind === 'directory') { /* folder drop */ const walk = async (d, path) => { for await (const [name, x] of d.entries()) { if (x.kind === 'directory') await walk(x, path + '/' + name); else if (this.EXT.includes(name.split('.').pop().toLowerCase())) { const f = await x.getFile(); Object.defineProperty(f, 'webkitRelativePath', { value: path + '/' + name }); files.push(f); handles.push(x); } } }; await walk(hd, hd.name); continue; }
      const f = it.getAsFile(); if (f) { files.push(f); handles.push(hd && hd.kind === 'file' ? hd : null); }
    }
    if (!files.length && dt.files?.length) files.push(...dt.files);
    return this.importFiles(files, { handles });
  }
};

/* Photo picker modal (used across modules) */
async function pickPhotos({ title, multi = true, preselect = [] } = {}) {
  const photos = Photos.active().sort((a, b) => b.created - a.created); const sel = new Set(preselect); let result = null;
  if (!photos.length) { UI.toast(t('Import some photos first'), 'bad'); await PhotoImporter.pickFiles(); return Photos.active().length ? pickPhotos({ title, multi, preselect }) : null; }
  const body = h(`<div><div class="row" style="margin-bottom:10px"><input type="search" placeholder="${esc(t('Search by filename'))}" class="grow"><button class="btn sm" data-all>${esc(t('Select all'))}</button><button class="btn sm" data-imp>${icon('upload')}${esc(t('Import'))}</button></div><div class="gallery" style="--thumb:110px"></div></div>`);
  const g = $('.gallery', body);
  const draw = () => { const q = $('input', body).value.toLowerCase(); g.innerHTML = photos.filter(p => !q || p.name.toLowerCase().includes(q)).map(p => `<div class="ph ${sel.has(p.id) ? 'sel' : ''}" data-id="${p.id}"><img loading="lazy" src="${Img.thumb(p)}"><div class="chkbox">${sel.has(p.id) ? '✓' : ''}</div><div class="cap">${esc(p.name)}</div></div>`).join(''); };
  draw();
  $('input', body).oninput = draw;
  $('[data-all]', body).onclick = () => { photos.forEach(p => sel.add(p.id)); draw(); };
  g.onclick = e => { const el = e.target.closest('.ph'); if (!el) return; const id = el.dataset.id; if (!multi) { sel.clear(); sel.add(id); } else sel.has(id) ? sel.delete(id) : sel.add(id); draw(); };
  await UI.modal({ title: title || t('Choose photos'), size: 'mid', body, onOpen: (b, close) => { $('[data-imp]', body).onclick = async () => { const r = await PhotoImporter.pickFiles(); r.forEach(p => { photos.unshift(p); sel.add(p.id); }); draw(); }; }, buttons: [{ label: t('Cancel') }, { label: t('Use selected'), cls: 'primary', onClick: () => { result = [...sel].filter(id => Photos.get(id) && !Photos.get(id).deleted); if (!result.length) { UI.toast(t('Select at least one photo')); return false; } } }] });
  return result;
}
