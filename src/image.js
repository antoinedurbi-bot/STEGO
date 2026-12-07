/* ====================== IMAGE : décodage ====================== */
async function pngDecode(b) {
  let p = 8, ihdr, plte = null, trns = null; const idat = [];
  while (p + 12 <= b.length) {
    const len = u32(b, p, false), t = latin1(b, p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') ihdr = d; else if (t === 'PLTE') plte = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break;
    p += 12 + len;
  }
  if (!ihdr) return null;
  const w = u32(ihdr, 0, false), hh = u32(ihdr, 4, false), depth = ihdr[8], ct = ihdr[9], il = ihdr[12];
  if (il || !{ 0: 1, 2: 1, 3: 1, 4: 1, 6: 1 }[ct] || w * hh > 80e6) return null;
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, (ch * depth) >> 3), stride = Math.ceil(w * ch * depth / 8);
  const raw = await inflate(concat(idat), 'deflate'), rows = Math.min(hh, Math.floor(raw.length / (stride + 1)));
  const px = new Uint8Array(hh * stride);
  for (let y = 0; y < rows; y++) {
    const ft = raw[y * (stride + 1)], ro = y * stride, po = ro - stride, s = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const x = raw[s + i], a = i >= bpp ? px[ro + i - bpp] : 0, bb = y ? px[po + i] : 0, c = (i >= bpp && y) ? px[po + i - bpp] : 0; let v;
      switch (ft) { case 0: v = x; break; case 1: v = x + a; break; case 2: v = x + bb; break; case 3: v = x + ((a + bb) >> 1); break;
        case 4: { const pp = a + bb - c, pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c); v = x + ((pa <= pb && pa <= pc) ? a : (pb <= pc ? bb : c)); break; } default: v = x; }
      px[ro + i] = v & 255;
    }
  }
  const data = new Uint8ClampedArray(w * hh * 4), mx = (1 << Math.min(depth, 8)) - 1; let indices = null; if (ct === 3) indices = new Uint8Array(w * hh);
  const S = (x, y, c) => { if (depth === 8) return px[y * stride + x * ch + c]; if (depth === 16) return px[y * stride + (x * ch + c) * 2]; const bp = x * depth, by = px[y * stride + (bp >> 3)]; return (by >> (8 - depth - (bp & 7))) & mx; };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (ct === 0) { let g = S(x, y, 0); if (depth < 8) g = Math.round(g * 255 / mx); data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = 255; }
    else if (ct === 2) { data[o] = S(x, y, 0); data[o + 1] = S(x, y, 1); data[o + 2] = S(x, y, 2); data[o + 3] = 255; }
    else if (ct === 3) { const i = S(x, y, 0); indices[y * w + x] = i; data[o] = plte ? plte[i * 3] : i; data[o + 1] = plte ? plte[i * 3 + 1] : i; data[o + 2] = plte ? plte[i * 3 + 2] : i; data[o + 3] = trns && i < trns.length ? trns[i] : 255; }
    else if (ct === 4) { const g = S(x, y, 0); data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = S(x, y, 1); }
    else { data[o] = S(x, y, 0); data[o + 1] = S(x, y, 1); data[o + 2] = S(x, y, 2); data[o + 3] = S(x, y, 3); }
  }
  return { w, h: hh, data, exact: true, fmt: 'PNG', ct, depth, palette: plte, indices, rows, rawLen: raw.length, stride };
}
function pngChunk(t, d) { const o = new Uint8Array(12 + d.length), dv = new DataView(o.buffer); dv.setUint32(0, d.length); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); o.set(d, 8); dv.setUint32(8 + d.length, crcFinal(crc32(o, 4, 8 + d.length))); return o; }
async function pngEncode(w, hh, data) {
  const raw = new Uint8Array(hh * (w * 4 + 1)); for (let y = 0; y < hh; y++) raw.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, w); dv.setUint32(4, hh); ih[8] = 8; ih[9] = 6;
  return concat([new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), pngChunk('IHDR', ih), pngChunk('IDAT', await deflate(raw, 'deflate')), pngChunk('IEND', new Uint8Array(0))]);
}
async function decodeImageBytes(bytes, mime) {
  let img = null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50) { try { img = await pngDecode(bytes); } catch (e) { } }
  if (!img) {
    const bmp = await createImageBitmap(new Blob([bytes], mime ? { type: mime } : {}));
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
    const id = x.getImageData(0, 0, c.width, c.height); img = { w: c.width, h: c.height, data: id.data, exact: false, fmt: identify(bytes).name };
  }
  return img;
}
async function getImage() { if (!FILE.cache.img) FILE.cache.img = await decodeImageBytes(FILE.cur.bytes, FILE.cur.mime); return FILE.cache.img; }
function imgHasAlpha(img) { const d = img.data; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) return true; return false; }

/* ====================== EXIF ====================== */
const EXIF_NAMES = { 0x010E: 'ImageDescription', 0x010F: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x011A: 'XResolution', 0x011B: 'YResolution', 0x0128: 'ResolutionUnit', 0x0131: 'Software', 0x0132: 'DateTime', 0x013B: 'Artist', 0x013C: 'HostComputer', 0x8298: 'Copyright', 0x8769: 'ExifIFD', 0x8825: 'GPSIFD', 0x9C9B: 'XPTitle', 0x9C9C: 'XPComment', 0x9C9D: 'XPAuthor', 0x9C9E: 'XPKeywords', 0x9C9F: 'XPSubject', 0x0201: 'ThumbnailOffset', 0x0202: 'ThumbnailLength', 0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8822: 'ExposureProgram', 0x8827: 'ISO', 0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal', 0x9004: 'DateTimeDigitized', 0x9201: 'ShutterSpeed', 0x9204: 'ExposureBias', 0x9207: 'MeteringMode', 0x9209: 'Flash', 0x920A: 'FocalLength', 0x927C: 'MakerNote', 0x9286: 'UserComment', 0xA002: 'PixelXDimension', 0xA003: 'PixelYDimension', 0xA005: 'InteropIFD', 0xA420: 'ImageUniqueID', 0xA430: 'CameraOwnerName', 0xA431: 'BodySerialNumber', 0xA434: 'LensModel', 0xA300: 'FileSource', 0xA401: 'CustomRendered', 0x0100: 'ImageWidth', 0x0101: 'ImageLength', 0x0102: 'BitsPerSample', 0x0106: 'Photometric', 0x0213: 'YCbCrPositioning', 0xA001: 'ColorSpace', 0x9101: 'ComponentsConfig', 0x9102: 'CompressedBitsPerPixel', 0x8830: 'SensitivityType', 0xA217: 'SensingMethod', 0xA406: 'SceneCaptureType', 0x0106: 'PhotometricInterpretation', 0x02BC: 'XMP' };
const GPS_NAMES = { 1: 'GPSLatitudeRef', 2: 'GPSLatitude', 3: 'GPSLongitudeRef', 4: 'GPSLongitude', 5: 'GPSAltitudeRef', 6: 'GPSAltitude', 7: 'GPSTimeStamp', 12: 'GPSSpeedRef', 13: 'GPSSpeed', 16: 'GPSImgDirectionRef', 17: 'GPSImgDirection', 18: 'GPSMapDatum', 29: 'GPSDateStamp', 27: 'GPSProcessingMethod', 28: 'GPSAreaInformation' };
function parseExif(t) {
  if (t.length < 8) return null; const le = t[0] === 0x49; if (!(le || t[0] === 0x4D)) return null;
  const U16 = o => u16(t, o, le), U32 = o => u32(t, o, le), TS = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 }, dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  if (U16(2) !== 42) return null;
  function val(type, cnt, vo, tag) {
    const sz = (TS[type] || 1) * cnt; if (vo + sz > t.length) return '(hors limites)'; const rd = [];
    if (type === 2) return bytesToStr(t.subarray(vo, vo + cnt)).replace(/\0+$/, '');
    if (type === 1 || type === 7 || type === 6) { const bb = t.subarray(vo, vo + cnt);
      if (tag === 0x9286) { const cs = latin1(bb, 0, 8).replace(/\0/g, ''); const body = bb.subarray(8); return '[' + cs + '] ' + (cs.startsWith('UNICODE') ? new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(body) : bytesToStr(body)).replace(/\0+$/, ''); }
      if (tag >= 0x9C9B && tag <= 0x9C9F) return new TextDecoder('utf-16le').decode(bb).replace(/\0+$/, '');
      return bb; }
    for (let i = 0; i < Math.min(cnt, 64); i++) { const o = vo + i * TS[type];
      if (type === 3) rd.push(U16(o)); else if (type === 4) rd.push(U32(o)); else if (type === 5) { const d = U32(o + 4); rd.push(d ? U32(o) / d : 0); } else if (type === 8) rd.push(dv.getInt16(o, le)); else if (type === 9) rd.push(dv.getInt32(o, le));
      else if (type === 10) { const d = dv.getInt32(o + 4, le); rd.push(d ? dv.getInt32(o, le) / d : 0); } else if (type === 11) rd.push(dv.getFloat32(o, le)); else if (type === 12) rd.push(dv.getFloat64(o, le)); }
    return rd.length === 1 ? rd[0] : rd;
  }
  function ifd(off, dict) {
    const rows = []; if (off + 2 > t.length) return { rows, next: 0 }; const n = U16(off);
    for (let i = 0; i < n && off + 2 + i * 12 + 12 <= t.length; i++) { const e = off + 2 + i * 12, tag = U16(e), type = U16(e + 2), cnt = U32(e + 4), sz = (TS[type] || 1) * cnt, vo = sz <= 4 ? e + 8 : U32(e + 8);
      rows.push({ tag, type, cnt, raw: vo, value: cnt > 1e6 ? '(trop grand)' : val(type, cnt, vo, tag), name: dict[tag] || ('0x' + tag.toString(16).padStart(4, '0')) }); }
    return { rows, next: off + 2 + n * 12 + 4 <= t.length ? U32(off + 2 + n * 12) : 0 };
  }
  const r = { ifd0: [], exif: [], gps: [], ifd1: [], thumb: null };
  const i0 = ifd(U32(4), EXIF_NAMES); r.ifd0 = i0.rows;
  const g = (rows, tag) => rows.find(x => x.tag === tag);
  const ex = g(i0.rows, 0x8769); if (ex && typeof ex.value === 'number') r.exif = ifd(ex.value, EXIF_NAMES).rows;
  const gp = g(i0.rows, 0x8825); if (gp && typeof gp.value === 'number') r.gps = ifd(gp.value, GPS_NAMES).rows;
  if (i0.next && i0.next < t.length) { const i1 = ifd(i0.next, EXIF_NAMES); r.ifd1 = i1.rows; const to = g(i1.rows, 0x201), tl = g(i1.rows, 0x202); if (to && tl && to.value + tl.value <= t.length && tl.value > 0) r.thumb = t.subarray(to.value, to.value + tl.value); }
  const dms = v => Array.isArray(v) && v.length >= 3 ? v[0] + v[1] / 60 + v[2] / 3600 : null; const la = g(r.gps, 2), lo = g(r.gps, 4);
  if (la && lo) { let a = dms(la.value), b = dms(lo.value); if (a != null && b != null) { if ((g(r.gps, 1) || {}).value === 'S') a = -a; if ((g(r.gps, 3) || {}).value === 'W') b = -b; r.latlon = [a, b]; } }
  return r;
}
function fmtV(v) { if (v instanceof Uint8Array) return v.length <= 48 ? (printable(v) > .9 ? '"' + visible(v) + '"  ' : '') + hex(v) : v.length + ' octets : ' + hex(v.subarray(0, 24)) + ' …'; if (Array.isArray(v)) return v.map(x => typeof x === 'number' && !Number.isInteger(x) ? +x.toFixed(5) : x).join(', '); if (typeof v === 'number' && !Number.isInteger(v)) return '' + +v.toFixed(5); return '' + v; }
function exifNodes(ex, title = 'EXIF') {
  const nodes = []; const sec = (n, rows) => rows.length && nodes.push(h('h3', {}, n), table(['Tag', 'Type', 'Valeur'], rows.filter(r => ![0x8769, 0x8825, 0xA005].includes(r.tag) || n === 'x').map(r => [r.name, '' + r.type, h('span', { style: { wordBreak: 'break-all' } }, fmtV(r.value))])));
  sec(title + ' — IFD0 (image principale)', ex.ifd0); sec(title + ' — Exif', ex.exif); sec(title + ' — GPS', ex.gps); sec(title + ' — IFD1 (miniature)', ex.ifd1);
  if (ex.latlon) nodes.push(finding('warn', `Position GPS : ${ex.latlon[0].toFixed(6)}, ${ex.latlon[1].toFixed(6)}`, 'Colle ces coordonnées dans une carte (OpenStreetMap / Google Maps). Peut être l\'indice.'));
  const mk = ex.exif.find(r => r.tag === 0x927C); if (mk) nodes.push(finding('info', 'MakerNote présent (' + (mk.value.length || '?') + ' octets) : zone propriétaire où l\'on peut cacher des données.'));
  const unk = [...ex.ifd0, ...ex.exif].filter(r => /^0x/.test(r.name) && r.tag !== 0x9C9B); if (unk.length) nodes.push(finding('warn', unk.length + ' tag(s) EXIF non standard/inconnus : ' + unk.map(r => r.name).join(', ')));
  if (ex.thumb) { const url = URL.createObjectURL(new Blob([ex.thumb], { type: 'image/jpeg' })); nodes.push(h('h3', {}, 'Miniature EXIF intégrée (' + hsize(ex.thumb.length) + ')'), h('img', { src: url, style: { maxWidth: '240px', border: '1px solid var(--line)' } }), h('p', { class: 'muted' }, 'La miniature peut montrer l\'image ORIGINALE avant recadrage/modification !'), dl('thumb.jpg', ex.thumb)); }
  return nodes;
}

/* ====================== Structures : JPEG / PNG / GIF ====================== */
const JPG_NAMES = { 0xD8: 'SOI', 0xD9: 'EOI', 0xDA: 'SOS (données image)', 0xDB: 'DQT (quantification)', 0xC4: 'DHT (Huffman)', 0xC0: 'SOF0', 0xC1: 'SOF1', 0xC2: 'SOF2 (progressif)', 0xDD: 'DRI', 0xFE: 'COM (commentaire)' };
function jpegSegments(b) {
  const segs = []; let p = 2; segs.push({ m: 0xD8, off: 0, len: 2 });
  while (p + 4 <= b.length) {
    if (b[p] !== 0xFF) { p++; continue; } const m = b[p + 1];
    if (m === 0xD9) { segs.push({ m, off: p, len: 2 }); break; } if (m === 0xFF) { p++; continue; } if (m === 0x01 || (m >= 0xD0 && m <= 0xD8) || m === 0) { p += 2; continue; }
    const len = u16(b, p + 2, false); const s = { m, off: p, len: len + 2, data: b.subarray(p + 4, p + 2 + len) }; segs.push(s); p += 2 + len;
    if (m === 0xDA) { const st = p; while (p + 1 < b.length) { if (b[p] === 0xFF && b[p + 1] !== 0 && !(b[p + 1] >= 0xD0 && b[p + 1] <= 0xD7)) break; p++; } s.scan = p - st; }
  }
  return segs;
}
function jpegName(s) { if (JPG_NAMES[s.m]) return JPG_NAMES[s.m]; if (s.m >= 0xE0 && s.m <= 0xEF) { const id = s.data ? latin1(s.data, 0, Math.min(s.data.length, 14)).split('\0')[0] : ''; return 'APP' + (s.m - 0xE0) + ' ' + id; } return '0x' + s.m.toString(16); }
function jpegHeaderEnd(b) { const s = jpegSegments(b).find(x => x.m === 0xDA); return s ? s.off : 0; }
function pngChunks(b) {
  const c = []; let p = 8;
  while (p + 12 <= b.length) { const len = u32(b, p, false), t = latin1(b, p + 4, p + 8); const ok = p + 12 + len <= b.length; const crc = ok ? u32(b, p + 8 + len, false) : 0; const calc = ok ? crcFinal(crc32(b, p + 4, p + 8 + len)) : 0; c.push({ t, off: p, len, ok, crcOk: crc === calc, data: b.subarray(p + 8, Math.min(b.length, p + 8 + len)) }); p += 12 + len; if (t === 'IEND') break; }
  return c;
}
const PNG_STD = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCV', 'cLLI', 'tEXt', 'zTXt', 'iTXt', 'bKGD', 'hIST', 'pHYs', 'sPLT', 'eXIf', 'tIME', 'acTL', 'fcTL', 'fdAT', 'oFFs', 'pCAL', 'sCAL', 'gIFg', 'gIFx', 'sTER', 'caNv', 'vpAg']);
async function pngTexts(c) {
  const r = [];
  for (const k of c) {
    try {
      if (k.t === 'tEXt') { const i = k.data.indexOf(0); r.push([k.t, latin1(k.data, 0, i), latin1(k.data, i + 1)]); }
      else if (k.t === 'zTXt') { const i = k.data.indexOf(0); r.push([k.t, latin1(k.data, 0, i), bytesToStr(await inflate(k.data.subarray(i + 2), 'deflate'))]); }
      else if (k.t === 'iTXt') { const i = k.data.indexOf(0), cf = k.data[i + 1]; let q = i + 3; const j = k.data.indexOf(0, q); q = j + 1; const j2 = k.data.indexOf(0, q); let body = k.data.subarray(j2 + 1); if (cf) body = await inflate(body, 'deflate'); r.push([k.t, latin1(k.data, 0, i), bytesToStr(body)]); }
    } catch (e) { r.push([k.t, '?', 'illisible']); }
  }
  return r;
}
function gifBlocks(b) {
  const bl = []; let p = 6; const w = u16(b, 6), hh = u16(b, 8), pk = b[10]; bl.push({ off: 0, t: 'En-tête ' + latin1(b, 0, 6) + ` ${w}×${hh}`, len: 13 + (pk & 0x80 ? 3 * (1 << ((pk & 7) + 1)) : 0) }); p = 13 + (pk & 0x80 ? 3 * (1 << ((pk & 7) + 1)) : 0); let frames = 0;
  while (p < b.length) {
    const st = p, t = b[p++];
    if (t === 0x3B) { bl.push({ off: st, t: 'Trailer (fin)', len: 1 }); break; }
    if (t === 0x21) { const lab = b[p++]; const sub = []; while (p < b.length && b[p]) { sub.push(b.subarray(p + 1, p + 1 + b[p])); p += b[p] + 1; } p++; const data = concat(sub);
      const nm = { 0xF9: 'Graphic Control (délai ' + (u16(data, 1) * 10) + ' ms)', 0xFE: 'COMMENTAIRE', 0xFF: 'Application ' + latin1(data, 0, 11), 0x01: 'Plain Text' }[lab] || 'Extension 0x' + lab.toString(16);
      bl.push({ off: st, t: nm, len: p - st, text: lab === 0xFE ? latin1(data) : lab === 0xFF ? latin1(data.subarray(11)).replace(/[^\x20-\x7e]/g, '·') : '' }); }
    else if (t === 0x2C) { frames++; const f = b[p + 8]; const wi = u16(b, p + 4), he = u16(b, p + 6); p += 9; if (f & 0x80) p += 3 * (1 << ((f & 7) + 1)); p++; while (p < b.length && b[p]) p += b[p] + 1; p++; bl.push({ off: st, t: `Image #${frames} (${wi}×${he})`, len: p - st }); }
    else { bl.push({ off: st, t: 'Octet inattendu 0x' + t.toString(16) + ' → structure cassée / données après', len: 1 }); break; }
  }
  bl.frames = frames; return bl;
}
function findXmp(b) { const s = latin1(b.subarray(0, Math.min(b.length, 8e6))); const i = s.indexOf('<x:xmpmeta'); if (i < 0) return null; const j = s.indexOf('</x:xmpmeta>', i); return bytesToStr(fromLatin1(s.slice(i, j < 0 ? i + 20000 : j + 12))); }

async function imageMetaNodes(b) {
  const nodes = [], t = identify(b).name; const found = [];
  if (t === 'JPEG') {
    const segs = jpegSegments(b);
    for (const s of segs) {
      if (s.m === 0xE1 && latin1(s.data, 0, 6) === 'Exif\0\0') { const ex = parseExif(s.data.subarray(6)); if (ex) nodes.push(...exifNodes(ex)); else nodes.push(finding('warn', 'Segment EXIF présent mais illisible/corrompu.')); }
      if (s.m === 0xFE) { nodes.push(finding('warn', 'Commentaire JPEG (COM) : « ' + bytesToStr(s.data) + ' »')); found.push(1); }
      if (s.m === 0xED) nodes.push(h('h3', {}, 'APP13 (Photoshop / IPTC)'), out(visible(s.data, 3000)));
      if (s.m === 0xEE) nodes.push(finding('info', 'APP14 : ' + visible(s.data.subarray(0, 12))));
    }
  } else if (t === 'PNG') {
    const c = pngChunks(b); const tx = await pngTexts(c);
    if (tx.length) nodes.push(h('h3', {}, 'Chunks texte'), table(['Chunk', 'Mot-clé', 'Texte'], tx.map(x => [x[0], x[1], h('span', { style: { wordBreak: 'break-all' } }, x[2].slice(0, 3000))])));
    const ex = c.find(k => k.t === 'eXIf'); if (ex) { const e = parseExif(ex.data); if (e) nodes.push(...exifNodes(e, 'EXIF (eXIf)')); }
    const tm = c.find(k => k.t === 'tIME'); if (tm) nodes.push(finding('info', `tIME : ${u16(tm.data, 0, false)}-${tm.data[2]}-${tm.data[3]} ${tm.data[4]}:${tm.data[5]}:${tm.data[6]}`));
  } else if (t === 'GIF') {
    const bl = gifBlocks(b); const cm = bl.filter(x => x.text); if (cm.length) nodes.push(h('h3', {}, 'Commentaires / applications'), table(['Offset', 'Bloc', 'Contenu'], cm.map(x => ['' + x.off, x.t, x.text.slice(0, 500)])));
    nodes.push(finding(bl.frames > 1 ? 'warn' : 'info', 'Nombre d\'images dans le GIF : ' + bl.frames, bl.frames > 1 ? 'Une image cachée peut être dans une frame (délai 0, ou frame intermédiaire). Extrais toutes les frames : `convert -coalesce f.gif fr_%03d.png`.' : ''));
  } else if (t === 'WebP') { const r = parseRIFF(b); nodes.push(h('h3', {}, 'Chunks WebP'), table(['ID', 'Taille', 'Offset'], r.chunks.map(c => [c.id, '' + c.size, '' + c.off]))); const e = r.chunks.find(c => c.id === 'EXIF'); if (e) { const d = b.subarray(e.data, e.data + e.size); const ex = parseExif(latin1(d, 0, 4) === 'Exif' ? d.subarray(6) : d); if (ex) nodes.push(...exifNodes(ex)); } }
  else if (t === 'TIFF (LE)' || t === 'TIFF (BE)') { const ex = parseExif(b); if (ex) nodes.push(...exifNodes(ex, 'TIFF')); }
  else if (t === 'BMP') nodes.push(h('h3', {}, 'En-tête BMP'), kv([['Taille déclarée', u32(b, 2)], ['Offset des pixels', u32(b, 10)], ['Largeur × hauteur', u32(b, 18) + ' × ' + (u32(b, 22) | 0)], ['Bits par pixel', u16(b, 28)], ['Compression', u32(b, 30)], ['Taille réelle du fichier', b.length]]));
  const xmp = findXmp(b); if (xmp) nodes.push(h('h3', {}, 'XMP (XML intégré)'), out(xmp.length > 6000 ? xmp.slice(0, 6000) + '\n…' : xmp));
  if (!nodes.length) nodes.push(finding('info', 'Aucune métadonnée standard trouvée. Regarde quand même « Structure » et « Signatures ».'));
  return nodes;
}
EXTRA_TRIAGE.image = async (box, f) => {
  try {
    const img = await getImage(); const url = fileUrl();
    box.append(card('Aperçu', h('div', { class: 'row' }, h('img', { src: url, style: { maxWidth: '100%', maxHeight: '420px', border: '1px solid var(--line)', background: 'repeating-conic-gradient(#222 0 25%,#333 0 50%) 0 0/16px 16px' } })),
      h('div', {}, stat('Dimensions', img.w + '×' + img.h), stat('Pixels', (img.w * img.h).toLocaleString()), stat('Capacité LSB (RGB, 1 bit)', hsize(Math.floor(img.w * img.h * 3 / 8))), stat('Décodage', img.exact ? 'exact' : 'via canvas'),
        img.ct != null ? stat('Mode PNG', ['gris', , 'RVB', 'palette', 'gris+α', , 'RVBA'][img.ct] + ' ' + img.depth + ' bits') : null, stat('Transparence', imgHasAlpha(img) ? 'oui' : 'non'))));
    if (img.fmt === 'PNG' && img.rawLen != null && img.rawLen !== img.h * (img.stride + 1)) box.append(finding('bad', `Les données image décompressées font ${img.rawLen} octets pour ${img.h * (img.stride + 1)} attendus (hauteur ${img.h}).`, img.rawLen > img.h * (img.stride + 1) ? `L'image est probablement RECADRÉE : la vraie hauteur serait ~${Math.floor(img.rawLen / (img.stride + 1))} px. Onglet « Structure ».` : 'Image tronquée ou corrompue.'));
    const nodes = await imageMetaNodes(f.bytes); const flagged = nodes.filter(n => n.className && n.className.startsWith('f '));
    if (flagged.length) box.append(card('Métadonnées notables', flagged));
  } catch (e) { box.append(finding('warn', 'Impossible de décoder l\'image : ' + e.message, 'Fichier corrompu (en-tête modifié ?). Regarde « Structure » / « Hex ».')); }
};

/* ====================== TAB : métadonnées ====================== */
function tabImgMeta() { return async box => { const f = needFile(box); if (!f) return; box.append(card('Métadonnées (EXIF, XMP, commentaires, chunks texte)', ...(await imageMetaNodes(f.bytes)))); }; }

/* ====================== TAB : structure ====================== */
function tabImgStruct() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes, t = f.info.name;
    if (t === 'PNG') {
      const c = pngChunks(b); const idats = c.filter(k => k.t === 'IDAT'); const odd = [];
      if (idats.length > 2) { const sz = idats.slice(0, -1).map(k => k.len); if (new Set(sz).size > 1) odd.push('Les chunks IDAT n\'ont pas tous la même taille (' + [...new Set(sz)].slice(0, 5).join(', ') + ') : un chunk a peut-être été inséré/modifié.'); }
      box.append(card('Chunks PNG', table(['Offset', 'Type', 'Taille', 'CRC', 'Remarque'], c.map(k => ['0x' + k.off.toString(16), k.t, '' + k.len, k.ok ? (k.crcOk ? '✓' : h('span', { class: 'bad' }, '✗ INVALIDE')) : h('span', { class: 'bad' }, 'tronqué'), !PNG_STD.has(k.t) ? h('span', { class: 'warn' }, 'chunk NON STANDARD — ' + visible(k.data.subarray(0, 60))) : (k.t === 'IDAT' || k.t === 'IEND' || k.t === 'IHDR' || k.t === 'PLTE') ? '' : visible(k.data.subarray(0, 50))])), odd.map(x => finding('warn', x))));
      if (c.some(k => k.ok && !k.crcOk)) box.append(finding('bad', 'Au moins un CRC est invalide : donnée modifiée à la main (souvent IHDR : dimensions altérées pour cacher du contenu).'));
      const ih = c.find(k => k.t === 'IHDR');
      if (ih) {
        const W = u32(ih.data, 0, false), H = u32(ih.data, 4, false), res = h('div');
        const ihOk = ih.crcOk;
        const brute = (mode) => {
          const stored = u32(b, ih.off + 8 + 13, false), st = crc32(b, ih.off + 4, ih.off + 8), d = Uint8Array.from(ih.data), hits = [];
          const run = (w, hh) => { d[0] = w >>> 24; d[1] = w >>> 16 & 255; d[2] = w >>> 8 & 255; d[3] = w & 255; d[4] = hh >>> 24; d[5] = hh >>> 16 & 255; d[6] = hh >>> 8 & 255; d[7] = hh & 255; let x = st; for (let i = 0; i < 13; i++) x = CRC_T[(x ^ d[i]) & 255] ^ (x >>> 8); return crcFinal(x >>> 0) === stored; };
          if (mode === 'h') { for (let hh = 1; hh <= 40000; hh++) if (run(W, hh)) hits.push([W, hh]); } else if (mode === 'w') { for (let w = 1; w <= 40000; w++) if (run(w, H)) hits.push([w, H]); } else { for (let w = 1; w <= 3000; w++) for (let hh = 1; hh <= 3000; hh++) if (run(w, hh)) hits.push([w, hh]); }
          res.replaceChildren(hits.length ? table(['Largeur', 'Hauteur', ''], hits.map(([w, hh]) => [w, hh, btn('Corriger & télécharger', async () => { const nb = Uint8Array.from(b); const dv = new DataView(nb.buffer); dv.setUint32(ih.off + 8, w); dv.setUint32(ih.off + 12, hh); download('fixed.png', nb); }, 'sm')])) : finding('warn', 'Aucune dimension ne correspond au CRC stocké (essaie un autre mode ou le CRC lui-même a été modifié).'));
        };
        box.append(card('Réparer les dimensions (IHDR)', h('p', {}, `Dimensions déclarées : ${W} × ${H}. CRC de l'IHDR : `, ihOk ? h('span', { class: 'ok' }, 'valide') : h('span', { class: 'bad' }, 'INVALIDE → dimensions probablement falsifiées')),
          h('p', { class: 'muted' }, 'Principe : le CRC stocké correspond aux vraies dimensions. On teste toutes les valeurs de hauteur (ou largeur) jusqu\'à retrouver le même CRC, puis on corrige le fichier. Si le CRC est valide mais l\'image semble coupée, on dérive la hauteur depuis la taille des données (voir Aperçu dans Triage).'),
          h('div', { class: 'row' }, btn('Chercher la hauteur', () => brute('h')), btn('Chercher la largeur', () => brute('w')), btn('Les deux (≤3000)', () => brute('b'))), res,
          h('div', { class: 'row' }, ...(() => { const img = FILE.cache.img; return []; })())));
        // hauteur forcée manuellement
        const forceH = num('Forcer la hauteur à', H, 1, 60000, 1, 100), forceW = num('Forcer la largeur à', W, 1, 60000, 1, 100), fres = h('div');
        box.append(card('Forcer les dimensions à la main (recalcule le CRC)', h('div', { class: 'row' }, forceW, forceH, btn('Générer & prévisualiser', () => {
          const nb = Uint8Array.from(b), dv = new DataView(nb.buffer); dv.setUint32(ih.off + 8, +forceW.q.value); dv.setUint32(ih.off + 12, +forceH.q.value); dv.setUint32(ih.off + 8 + 13, crcFinal(crc32(nb, ih.off + 4, ih.off + 8 + 13)));
          const url = URL.createObjectURL(new Blob([nb], { type: 'image/png' })); fres.replaceChildren(h('img', { src: url, style: { maxWidth: '100%', border: '1px solid var(--line)' } }), h('div', {}, dl('forced.png', nb)));
        }, 'pri')), fres));
      }
    } else if (t === 'JPEG') {
      const segs = jpegSegments(b);
      box.append(card('Segments JPEG', table(['Offset', 'Marqueur', 'Segment', 'Taille', 'Aperçu'], segs.map(s => ['0x' + s.off.toString(16), 'FF' + hex2(s.m).toUpperCase(), jpegName(s), '' + s.len + (s.scan ? ' + ' + s.scan + ' (scan)' : ''), s.m === 0xFE || (s.m >= 0xE0 && s.m <= 0xEF) ? visible(s.data.subarray(0, 60)) : ''])), h('p', { class: 'muted' }, 'Normal : SOI, APP0/APP1…, DQT, SOF, DHT, SOS, EOI. Des segments APPn/COM volumineux ou inconnus peuvent contenir des données. Les outils JPEG (steghide, jsteg, outguess) cachent dans les coefficients DCT : voir Guide.')));
    } else if (t === 'GIF') {
      const bl = gifBlocks(b); box.append(card('Blocs GIF', table(['Offset', 'Bloc', 'Taille', 'Contenu'], bl.map(x => ['0x' + x.off.toString(16), x.t, '' + x.len, x.text || '']))));
    } else if (t === 'BMP') {
      const off = u32(b, 10), sz = u32(b, 2); box.append(card('BMP', kv([['Taille déclarée', sz + ' octets'], ['Taille réelle', b.length + ' octets'], ['Offset des pixels', off], ['Taille en-tête DIB', u32(b, 14)]]), off > 54 + 4 ? finding('warn', `Écart de ${off - 54} octets entre l'en-tête (54) et les pixels : palette ou données cachées ? `, out(hexdump(b, 54, Math.min(256, off - 54), 54))) : null, sz < b.length ? finding('bad', `${b.length - sz} octets après la fin déclarée du BMP.`) : null));
    } else if (t === 'WebP') { const r = parseRIFF(b); box.append(card('Chunks RIFF/WebP', table(['ID', 'Taille', 'Offset'], r.chunks.map(c => [c.id, '' + c.size, '0x' + c.off.toString(16)])))); }
    else box.append(finding('info', 'Pas d\'analyseur de structure dédié pour ce format. Utilise Hex / Signatures.'));
    const end = logicalEnd(b);
    if (end != null) { const extra = b.subarray(end); box.append(card('Fin de fichier', extra.length && extra.some(x => x) ? [finding('bad', `${extra.length} octets après la fin logique (offset ${end}).`), out(hexdump(extra, 0, 512)), h('div', { class: 'row' }, dl('trailing.bin', extra, '⬇ Télécharger'), btn('Analyser comme fichier', () => { setFileBytes(extra, 'trailing.bin'); go(catForKind(FILE.cur.info.kind) + '/triage'); }, 'sm'), btn('Essayer le XOR', () => { setFileBytes(extra, 'trailing.bin'); go('raw/xor'); }, 'sm'))] : finding('ok', 'Rien après la fin du fichier.'))); }
  };
}

/* ====================== TAB : plans de bits & filtres ====================== */
function lumaOf(d, o) { return (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114) | 0; }
function applyMode(img, mode, p) {
  const { w, h: hh, data } = img, n = w * hh, o = new Uint8ClampedArray(n * 4), ch = p.ch, g = v => v;
  const getc = (i) => ch === 4 ? lumaOf(data, i * 4) : data[i * 4 + ch];
  if (mode === 'plane') { for (let i = 0; i < n; i++) { const v = (getc(i) >> p.bit) & 1 ? 255 : 0; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'orig') { o.set(data); if (p.ch === 3 || true) for (let i = 3; i < o.length; i += 4) o[i] = 255; return o; }
  if (mode === 'chan') { for (let i = 0; i < n; i++) { const v = getc(i); o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'isolate') { for (let i = 0; i < n; i++) { if (ch < 3) o[i * 4 + ch] = data[i * 4 + ch]; else { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = data[i * 4 + 3]; } o[i * 4 + 3] = 255; } return o; }
  if (mode === 'invert') { for (let i = 0; i < n; i++) { o[i * 4] = 255 - data[i * 4]; o[i * 4 + 1] = 255 - data[i * 4 + 1]; o[i * 4 + 2] = 255 - data[i * 4 + 2]; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'stretch' || mode === 'equalize') {
    for (let c = 0; c < 3; c++) {
      const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[data[i * 4 + c]]++; const lut = new Uint8Array(256);
      if (mode === 'stretch') { let lo = 0, hi = 255; while (lo < 255 && !hist[lo]) lo++; while (hi > 0 && !hist[hi]) hi--; for (let v = 0; v < 256; v++) lut[v] = hi > lo ? Math.max(0, Math.min(255, (v - lo) * 255 / (hi - lo))) : v; }
      else { let cum = 0, mn = 0; for (let v = 0; v < 256; v++) if (hist[v]) { mn = hist[v]; break; } for (let v = 0; v < 256; v++) { cum += hist[v]; lut[v] = Math.round((cum - mn) / Math.max(1, n - mn) * 255); } }
      for (let i = 0; i < n; i++) o[i * 4 + c] = lut[data[i * 4 + c]];
    }
    for (let i = 0; i < n; i++) o[i * 4 + 3] = 255; return o;
  }
  if (mode === 'lsbamp') { const k = Math.max(1, Math.min(8, p.v)), m = (1 << k) - 1; for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = (data[i * 4 + c] & m) * 255 / m; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'randcolor') { const lut = []; let s = (p.v + 1) * 2654435761 >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }; for (let c = 0; c < 3; c++) { lut.push(new Uint8Array(256)); for (let v = 0; v < 256; v++) lut[c][v] = rnd() & 255; } for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = lut[c][data[i * 4 + c]]; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'thresh') { for (let i = 0; i < n; i++) { const v = getc(i) > p.v ? 255 : 0; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'xor') { for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = data[i * 4 + c] ^ p.v; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'gamma') { const gm = Math.max(0.05, p.v / 50); const lut = Array.from({ length: 256 }, (_, v) => 255 * Math.pow(v / 255, 1 / gm)); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = lut[data[i * 4 + c]]; o[i * 4 + 3] = 255; } return o; }
  if (mode === 'edge') { const k = Math.max(1, p.v); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = (y * w + Math.min(w - 1, x + 1)) * 4; for (let c = 0; c < 3; c++) o[i + c] = Math.abs(data[i + c] - data[j + c]) * k; o[i + 3] = 255; } return o; }
  return o;
}
const MODES = [['orig', 'Image originale (opaque)'], ['plane', 'Plan de bits (canal + bit)'], ['chan', 'Canal en niveaux de gris'], ['isolate', 'Isoler un canal (couleur)'], ['lsbamp', 'Amplifier les N bits de poids faible (param=N)'], ['invert', 'Inverser'], ['stretch', 'Étirer le contraste'], ['equalize', 'Égaliser l\'histogramme'], ['randcolor', 'Couleurs aléatoires (Stegsolve, param=graine)'], ['thresh', 'Seuil (param=valeur)'], ['xor', 'XOR avec une valeur (param)'], ['gamma', 'Gamma (param/50)'], ['edge', 'Différence avec le voisin ×param']];
function tabImgPlanes() {
  return async box => {
    const f = needFile(box); if (!f) return; let img; try { img = await getImage(); } catch (e) { return box.append(finding('bad', 'Image illisible : ' + e.message)); }
    const mode = sel('Mode', MODES, 'plane'), ch = sel('Canal', [[0, 'Rouge'], [1, 'Vert'], [2, 'Bleu'], [3, 'Alpha'], [4, 'Luminance']], 0), bit = sel('Bit (0 = poids faible)', [0, 1, 2, 3, 4, 5, 6, 7], 0), par = num('Paramètre', 1, 0, 255, 1, 80);
    const cv = h('canvas', { class: 'px' }), info = h('div', { class: 'muted', style: { fontFamily: 'var(--mono)', minHeight: '20px' } }); let cur = null;
    const zoom = sel('Zoom', [['fit', 'Ajusté'], ['1', '100 %'], ['2', '200 %'], ['4', '400 %']], 'fit');
    function draw() {
      const m = mode.q.value; const o = applyMode(img, m, { ch: +ch.q.value, bit: +bit.q.value, v: +par.q.value }); cur = o;
      cv.width = img.w; cv.height = img.h; cv.getContext('2d').putImageData(new ImageData(o, img.w, img.h), 0, 0);
      cv.style.maxWidth = zoom.q.value === 'fit' ? '100%' : 'none'; cv.style.width = zoom.q.value === 'fit' ? Math.max(img.w, Math.min(720, img.w * 8)) + 'px' : img.w * +zoom.q.value + 'px';
    }
    [mode, ch, bit, par, zoom].forEach(x => x.q.addEventListener('input', draw));
    cv.onmousemove = e => { const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * img.w), y = Math.floor((e.clientY - r.top) / r.height * img.h); if (x < 0 || y < 0 || x >= img.w || y >= img.h) return; const i = (y * img.w + x) * 4, d = img.data; info.textContent = `(${x},${y})  R${d[i]} G${d[i + 1]} B${d[i + 2]} A${d[i + 3]}  bin: ${d[i].toString(2).padStart(8, '0')} ${d[i + 1].toString(2).padStart(8, '0')} ${d[i + 2].toString(2).padStart(8, '0')}`; };
    box.append(card('Visionneuse (Stegsolve-like)', h('div', { class: 'row' }, mode, ch, bit, par, zoom, btn('⬇ PNG', async () => download('vue.png', await canvasBlob(cv)), 'sm')), info, h('div', { style: { overflow: 'auto', maxHeight: '75vh' } }, cv),
      h('p', { class: 'muted' }, 'Cherche : du texte/QR/motif dans un plan de bits (surtout 0,1,2), des zones où le bruit change de nature, des couleurs presque identiques qui se séparent avec « couleurs aléatoires » ou « égaliser ».')));
    // galerie
    const gal = h('div', { class: 'thumbs' }); const hasA = imgHasAlpha(img); const step = Math.max(1, Math.ceil(Math.max(img.w, img.h) / 140)), tw = Math.ceil(img.w / step), th = Math.ceil(img.h / step);
    const small = { w: tw, h: th, data: new Uint8ClampedArray(tw * th * 4) }; for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const s = (y * step * img.w + x * step) * 4, d = (y * tw + x) * 4; for (let c = 0; c < 4; c++) small.data[d + c] = img.data[s + c]; }
    const chans = [[0, 'R'], [1, 'G'], [2, 'B']]; if (hasA) chans.push([3, 'A']);
    for (const [c, nm] of chans) for (let bt = 7; bt >= 0; bt--) { const o = applyMode(small, 'plane', { ch: c, bit: bt }), cc = canvasOf({ w: tw, h: th, data: o }); gal.append(h('div', { onclick: () => { mode.q.value = 'plane'; ch.q.value = c; bit.q.value = bt; draw(); window.scrollTo(0, 0); } }, cc, nm + bt)); }
    box.append(card('Tous les plans de bits (clique pour agrandir)', gal)); draw();
  };
}

/* ====================== TAB : extraction LSB ====================== */
function lsbExtract(img, o) {
  const { w, h: hh, data } = img, out = new Uint8Array(o.maxBytes); let acc = 0, nb = 0, pos = 0, skip = o.skipBits || 0; const total = w * hh;
  for (let k = 0; k < total; k++) {
    let p; if (o.col) { const x = Math.floor(k / hh), y = k % hh; p = (y * w + x) * 4; } else p = k * 4;
    for (const c of o.chans) for (const b of o.bits) {
      const bit = (data[p + c] >> b) & 1; if (skip > 0) { skip--; continue; }
      if (o.msb) acc = (acc << 1) | bit; else acc |= bit << nb; nb++;
      if (nb === 8) { out[pos++] = acc; acc = 0; nb = 0; if (pos >= o.maxBytes) return out; }
    }
  }
  return out.subarray(0, pos);
}
function parseChans(s) { const m = { R: 0, G: 1, B: 2, A: 3 }; return Array.from(s.toUpperCase()).filter(c => c in m).map(c => m[c]); }
function scoreBytes(x) {
  const n = Math.min(x.length, 200); if (n < 16) return 0; let s = 0; const sg = sigAt(x); if (sg) s += 100; const pr = printable(x, 0, n); s += pr * 60;
  const t = latin1(x, 0, n); if (/[A-Za-z ]{12,}/.test(t)) s += 20; if (/flag|ctf|pass|secret|http|the |BEGIN/i.test(t)) s += 40; if (/^[A-Za-z0-9+\/=\s]{40,}$/.test(t)) s += 20; return s;
}
function extractionView(res, name = 'lsb') {
  const wrap = h('div', {});
  const sg = res.length ? sigAt(res) : null;
  wrap.append(h('div', { class: 'row' }, stat('Octets extraits', res.length), stat('Imprimable', (printable(res, 0, Math.min(res.length, 4096)) * 100).toFixed(0) + ' %'), stat('Entropie', entropy(res, 0, Math.min(res.length, 65536)).toFixed(2))));
  if (sg) wrap.append(finding('bad', 'Signature reconnue au début des données extraites : ' + sg.n + ' !', 'Télécharge et ouvre le fichier, ou « Analyser ».'), h('div', { class: 'row' }, btn('Analyser ce fichier', () => { setFileBytes(res, name + '.' + sg.ext); go(catForKind(FILE.cur.info.kind) + '/triage'); }, 'pri sm')));
  wrap.append(h('h3', {}, 'Texte (non imprimable = ·)'), out(visible(res, 3000)), h('h3', {}, 'Hexadécimal'), out(hexdump(res, 0, 256)), h('div', { class: 'row' }, dl(name + '.bin', res, '⬇ Télécharger les données'), btn('Envoyer vers Encodages/Magic', () => { window.TEXTBUF = latin1(res.subarray(0, 5000)); go('text/magic'); }, 'sm')));
  return wrap;
}
function tabImgLSB() {
  return async box => {
    const f = needFile(box); if (!f) return; let img; try { img = await getImage(); } catch (e) { return box.append(finding('bad', 'Image illisible : ' + e.message)); }
    const chn = txt('Ordre des canaux', 'RGB', 80, 'RGB'), bits = txt('Bits utilisés (liste)', '0', 90, '0 ou 1,0'), ord = sel('Assemblage des octets', [['msb', 'MSB d\'abord (scripts Python usuels)'], ['lsb', 'LSB d\'abord (zsteg « lsb »)']], 'msb'), pix = sel('Parcours', [['row', 'Ligne par ligne (xy)'], ['col', 'Colonne par colonne (yx)']], 'row'), skip = num('Sauter N bits', 0, 0, 1e7, 1, 90), max = num('Octets max', 4096, 1, 5e7, 1, 100), res = h('div'), bres = h('div');
    function run() { const c = parseChans(chn.q.value); const b = bits.q.value.split(/[ ,;]+/).filter(x => x !== '').map(Number).filter(x => x >= 0 && x < 8); if (!c.length || !b.length) return toast('Canaux/bits invalides'); const r = lsbExtract(img, { chans: c, bits: b, msb: ord.q.value === 'msb', col: pix.q.value === 'col', maxBytes: +max.q.value, skipBits: +skip.q.value }); res.replaceChildren(extractionView(r)); }
    function brute() {
      const sets = ['R', 'G', 'B', 'A', 'RGB', 'BGR', 'RGBA', 'ABGR', 'GBR', 'BRG', 'RB', 'GB', 'RG'], list = [];
      if (!imgHasAlpha(img)) { sets.splice(sets.indexOf('RGBA'), 1); sets.splice(sets.indexOf('ABGR'), 1); sets.splice(sets.indexOf('A'), 1); }
      for (const s of sets) for (let bt = 0; bt < 8; bt++) for (const m of ['msb', 'lsb']) for (const pxo of ['row', 'col']) {
        const r = lsbExtract(img, { chans: parseChans(s), bits: [bt], msb: m === 'msb', col: pxo === 'col', maxBytes: 512 }); const sc = scoreBytes(r); if (sc > 25) list.push({ s, bt, m, pxo, sc, r });
      }
      list.sort((a, c) => c.sc - a.sc);
      bres.replaceChildren(list.length ? table(['Score', 'Canaux', 'Bit', 'Assemblage', 'Parcours', 'Aperçu', ''], list.slice(0, 15).map(x => [x.sc.toFixed(0), x.s, '' + x.bt, x.m, x.pxo, visible(x.r, 60), btn('Utiliser', () => { chn.q.value = x.s; bits.q.value = x.bt; ord.q.value = x.m; pix.q.value = x.pxo; run(); res.scrollIntoView(); }, 'sm')])) : finding('info', 'Rien d\'évident avec 1 bit par canal. Essaie plusieurs bits (« 1,0 »), un décalage, ou les autres onglets (JPEG → steghide, Guide).'));
    }
    box.append(card('Extraction LSB manuelle', h('p', { class: 'muted' }, 'Reproduit zsteg / stegsolve « Data Extract » : choisis les canaux, les bits et l\'ordre. Un message texte commence généralement par du ASCII lisible ; un fichier caché par sa signature (PNG, ZIP, PDF…).'),
      h('div', { class: 'row' }, chn, bits, ord, pix, skip, max, btn('Extraire', run, 'pri')), res));
    box.append(card('Recherche automatique (brute-force des paramètres)', h('p', { class: 'muted' }, 'Teste ~800 combinaisons canaux × bit × ordre × parcours et classe celles qui donnent du texte lisible ou une signature de fichier.'), btn('Lancer', brute, 'pri'), bres));
    box.append(card('Équivalent zsteg', h('p', { class: 'muted' }, 'Pour couvrir plus de cas sur PNG/BMP :'), cmd('', 'zsteg -a image.png'), cmd('Extraire un paramétrage précis', 'zsteg -E "b1,rgb,lsb,xy" image.png > out.bin')));
    res.replaceChildren(); run();
  };
}

/* ====================== TAB : statistiques ====================== */
function gammaln(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (let j = 0; j < 6; j++) s += c[j] / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
function gammq(a, x) {
  if (x <= 0) return 1; if (x < a + 1) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; } return Math.max(0, 1 - sum * Math.exp(-x + a * Math.log(x) - gammaln(a))); }
  let b = x + 1 - a, c = 1e30, d = 1 / b, hh = d; for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30; c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; hh *= del; if (Math.abs(del - 1) < 1e-12) break; }
  return Math.exp(-x + a * Math.log(x) - gammaln(a)) * hh;
}
function chiP(hist) { let chi = 0, df = 0; for (let k = 0; k < 128; k++) { const a = hist[2 * k], b = hist[2 * k + 1], e = (a + b) / 2; if (e > 4) { chi += (a - e) * (a - e) / e; df++; } } return df > 1 ? gammq((df - 1) / 2, chi / 2) : 0; }
function tabImgStats() {
  return async box => {
    const f = needFile(box); if (!f) return; let img; try { img = await getImage(); } catch (e) { return box.append(finding('bad', 'Image illisible.')); }
    const { w, h: hh, data } = img, n = w * hh;
    // chi-carré
    const cv = h('canvas', { width: 800, height: 220 }), x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 800, 220);
    const hist = new Uint32Array(256), pts = [], steps = 80; let done = 0;
    for (let s = 1; s <= steps; s++) { const end = Math.floor(n * s / steps); for (let i = done; i < end; i++) { hist[data[i * 4]]++; hist[data[i * 4 + 1]]++; hist[data[i * 4 + 2]]++; } done = end; pts.push(chiP(hist)); }
    x.strokeStyle = '#243247'; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, 10 + i * 50); x.lineTo(800, 10 + i * 50); x.stroke(); }
    x.strokeStyle = '#2fe0a3'; x.lineWidth = 2; x.beginPath(); pts.forEach((p, i) => { const px = i / (steps - 1) * 790 + 5, py = 210 - p * 200; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.fillStyle = '#7f93ad'; x.font = '11px monospace'; x.fillText('p = 1', 4, 20); x.fillText('p = 0', 4, 214);
    const early = pts.slice(0, 5).reduce((a, b) => a + b, 0) / 5, late = pts.slice(-5).reduce((a, b) => a + b, 0) / 5;
    let verdict; if (early > 0.8 && late < 0.2) verdict = finding('bad', 'Courbe typique d\'un message LSB inséré au début (p élevé puis chute) : stégano LSB très probable.'); else if (early > 0.8 && late > 0.8) verdict = finding('bad', 'p élevé sur toute l\'image : l\'image entière ressemble à du LSB saturé (ou bruit/image synthétique).'); else if (early < 0.2) verdict = finding('ok', 'Courbe basse : pas de signe d\'insertion LSB séquentielle sur RGB (≠ preuve : LSB aléatoire, JPEG/DCT, etc. échappent à ce test).'); else verdict = finding('info', 'Résultat intermédiaire : à confirmer visuellement (plans de bits) et par extraction.');
    box.append(card('Test du χ² (Westfeld-Pfitzmann) sur les paires de valeurs', h('p', { class: 'muted' }, 'On regarde si les fréquences des valeurs 2k et 2k+1 sont égalisées (effet du remplacement LSB) sur des préfixes croissants de l\'image (axe X = % de l\'image lu, ligne par ligne). Le test ne détecte que le LSB « remplacement » séquentiel.'), cv, verdict));
    // ratio de 1 par canal
    const ones = [0, 0, 0, 0]; for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) ones[c] += data[i * 4 + c] & 1;
    box.append(card('Proportion de LSB à 1 par canal', h('div', {}, ['R', 'G', 'B', 'A'].map((nm, c) => stat(nm, (ones[c] / n).toFixed(4)))), h('p', { class: 'muted' }, 'Une valeur très proche de 0.5000 (±0.002) sur une image naturelle est suspecte ; un canal à 0.0000/1.0000 est constant (ex. alpha).')));
    // carte de randomisation
    const B = 8, bw = Math.ceil(w / B), bh = Math.ceil(hh / B), md = new Uint8ClampedArray(bw * bh * 4);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let s = 0, c = 0; for (let y = by * B; y < Math.min(hh, by * B + B); y++) for (let xx = bx * B; xx < Math.min(w, bx * B + B); xx++) { const i = (y * w + xx) * 4; s += (data[i] & 1) + (data[i + 1] & 1) + (data[i + 2] & 1); c += 3; } const r = s / c, v = Math.max(0, 255 - Math.abs(r - 0.5) * 2 * 255 * 2.2); const o = (by * bw + bx) * 4; md[o] = md[o + 1] = md[o + 2] = v; md[o + 3] = 255; }
    const mc = canvasOf({ w: bw, h: bh, data: md }); mc.className = 'px'; mc.style.width = '100%'; mc.style.maxWidth = Math.min(900, w) + 'px';
    box.append(card('Carte d\'aléa du LSB (blocs 8×8)', h('p', { class: 'muted' }, 'Clair = LSB ≈ 50/50 (aléatoire), sombre = LSB structuré (zones lisses naturelles). Une partie claire contiguë dans une image naturelle (souvent le haut de l\'image) = zone contenant un message.'), mc));
    // histogramme
    const hc = h('canvas', { width: 800, height: 160 }), hx = hc.getContext('2d'); hx.fillStyle = '#000'; hx.fillRect(0, 0, 800, 160);
    const H3 = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; for (let i = 0; i < n; i++) { H3[0][data[i * 4]]++; H3[1][data[i * 4 + 1]]++; H3[2][data[i * 4 + 2]]++; } const mx = Math.max(...H3.map(a => Math.max(...a)));
    hx.globalCompositeOperation = 'lighter'; ['#ff3b3b', '#2bff6a', '#3b6bff'].forEach((col, c) => { hx.fillStyle = col; for (let v = 0; v < 256; v++) { const hv = H3[c][v] / mx * 150; hx.fillRect(v * 3.12, 158 - hv, 2.6, hv); } });
    const colors = new Set(); for (let i = 0; i < n && colors.size < 300000; i++) colors.add(data[i * 4] << 16 | data[i * 4 + 1] << 8 | data[i * 4 + 2]);
    box.append(card('Histogramme & couleurs', hc, h('p', { class: 'muted' }, 'Un histogramme en « peigne » (valeurs paires/impaires voisines de hauteurs égales) trahit un LSB saturé.'), stat('Couleurs uniques', colors.size >= 300000 ? '≥ 300 000' : colors.size.toLocaleString())));
    // palette
    if (img.palette && img.indices) {
      const used = new Set(img.indices); const pal = img.palette, rows = []; for (let i = 0; i < pal.length / 3; i++) rows.push([i, '#' + hex(pal.subarray(i * 3, i * 3 + 3), ''), used.has(i) ? 'oui' : h('b', { class: 'warn' }, 'NON UTILISÉE'), h('span', { style: { display: 'inline-block', width: '30px', height: '14px', background: '#' + hex(pal.subarray(i * 3, i * 3 + 3), '') } })]);
      const unused = rows.filter(r => typeof r[2] !== 'string').length; box.append(card('Palette (PNG indexé)', unused ? finding('warn', unused + ' entrée(s) de palette jamais utilisée(s) : peuvent cacher des octets (lis leurs valeurs en hex).') : null, finding('info', 'Aussi : un ordre de palette inhabituel peut encoder des bits (voir Guide).'), table(['Index', 'Couleur', 'Utilisée', ''], rows.slice(0, 256))));
    }
    // ELA
    const gain = num('Gain', 20, 1, 100, 1, 70), q = num('Qualité JPEG (%)', 90, 30, 100, 1, 70), ct = h('div');
    async function ela() {
      const c = h('canvas'); c.width = w; c.height = hh; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, hh), 0, 0);
      const bmp = await createImageBitmap(await new Promise(r => c.toBlob(r, 'image/jpeg', +q.q.value / 100)));
      const c2 = h('canvas'); c2.width = w; c2.height = hh; const x2 = c2.getContext('2d', { willReadFrequently: true }); x2.drawImage(bmp, 0, 0); const d2 = x2.getImageData(0, 0, w, hh).data, o = new Uint8ClampedArray(n * 4), g = +gain.q.value;
      for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.abs(data[i * 4 + k] - d2[i * 4 + k]) * g; o[i * 4 + 3] = 255; }
      ct.replaceChildren(canvasOf({ w, h: hh, data: o }));
    }
    box.append(card('ELA — Error Level Analysis', h('p', { class: 'muted' }, 'Recompresse en JPEG et amplifie la différence : les zones retouchées/collées ressortent avec un niveau d\'erreur différent du reste. Utile surtout sur des JPEG.'), h('div', { class: 'row' }, gain, q, btn('Calculer', ela, 'pri')), ct));
  };
}

/* ====================== TAB : cacher un message (LSB) ====================== */
function lsbEmbed(img, payload, o) {
  const d = new Uint8ClampedArray(img.data), cap = img.w * img.h * o.chans.length * o.bits.length; if (payload.length * 8 > cap) throw new Error('Message trop grand : ' + payload.length * 8 + ' bits pour une capacité de ' + cap);
  let bi = 0; const tb = payload.length * 8; const total = img.w * img.h;
  for (let k = 0; k < total && bi < tb; k++) for (const c of o.chans) for (const b of o.bits) { if (bi >= tb) break; const bit = (payload[bi >> 3] >> (7 - (bi & 7))) & 1; d[k * 4 + c] = (d[k * 4 + c] & ~(1 << b)) | (bit << b); bi++; }
  if (o.opaque) for (let i = 3; i < d.length; i += 4) d[i] = 255;
  return d;
}
function tabImgHide() {
  return async box => {
    const f = needFile(box); if (!f) return; let img; try { img = await getImage(); } catch (e) { return box.append(finding('bad', 'Image de couverture illisible.')); }
    const secret = textarea('', 5, 'Message secret…'); let secFile = null; const fi = h('input', { type: 'file', onchange: () => { secFile = fi.files[0]; } });
    const chn = txt('Canaux', 'RGB', 70), k = sel('Bits par canal', [1, 2, 3, 4], 1), hdr = chk('En-tête de longueur (32 bits)', true), res = h('div');
    const bitsOf = () => Array.from({ length: +k.q.value }, (_, i) => +k.q.value - 1 - i);
    const cap = h('span', { class: 'muted' });
    const upd = () => { const c = parseChans(chn.q.value).length * +k.q.value; cap.textContent = `Capacité : ${hsize(Math.floor(img.w * img.h * c / 8))} · extraction : canaux ${chn.q.value}, bits ${bitsOf().join(',')}, MSB d'abord`; }; [chn.q, k.q].forEach(e => e.addEventListener('input', upd)); upd();
    async function hide() {
      let pl = secFile ? new Uint8Array(await secFile.arrayBuffer()) : enc.encode(secret.value); if (!pl.length) return toast('Message vide');
      if (hdr.q.checked) { const hh = new Uint8Array(4); new DataView(hh.buffer).setUint32(0, pl.length); pl = concat([hh, pl]); }
      try { const d = lsbEmbed(img, pl, { chans: parseChans(chn.q.value), bits: bitsOf(), opaque: true }); const png = await pngEncode(img.w, img.h, d); const url = URL.createObjectURL(new Blob([png], { type: 'image/png' })); res.replaceChildren(finding('ok', `Message caché (${pl.length} octets). Sortie PNG sans perte.`), h('img', { src: url, style: { maxWidth: '100%', border: '1px solid var(--line)' } }), h('div', { class: 'row' }, dl('stego.png', png, '⬇ stego.png'))); } catch (e) { res.replaceChildren(finding('bad', e.message)); }
    }
    box.append(card('Cacher dans l\'image courante (LSB)', h('p', { class: 'muted' }, 'Couverture = le fichier chargé. Les pixels sont modifiés sur les bits de poids faible puis sauvegardés en PNG (sans perte — ne JAMAIS convertir en JPEG ensuite). Alpha forcé à 255.'), secret, h('div', { class: 'row' }, field('…ou un fichier à cacher', fi)), h('div', { class: 'row' }, chn, k, hdr, btn('Cacher', hide, 'pri')), cap, res));
    // décodage avec en-tête
    const dres = h('div'), dchn = txt('Canaux', 'RGB', 70), dk = sel('Bits par canal', [1, 2, 3, 4], 1);
    const btnDec = () => { const bits = Array.from({ length: +dk.q.value }, (_, i) => +dk.q.value - 1 - i); const hd = lsbExtract(img, { chans: parseChans(dchn.q.value), bits, msb: true, maxBytes: 4 }); const len = new DataView(hd.buffer, hd.byteOffset, 4).getUint32(0); const cap2 = Math.floor(img.w * img.h * parseChans(dchn.q.value).length * bits.length / 8) - 4; if (len > cap2 || len === 0) return dres.replaceChildren(finding('bad', 'En-tête invalide (longueur ' + len + ') : pas de message dans ce format. Essaie l\'onglet « Extraction LSB ».')); const all = lsbExtract(img, { chans: parseChans(dchn.q.value), bits, msb: true, maxBytes: len + 4 }); dres.replaceChildren(extractionView(all.subarray(4), 'secret')); };
    box.append(card('Lire un message caché avec ce même format', h('div', { class: 'row' }, dchn, dk, btn('Décoder', () => btnDec(), 'pri')), dres));
  };
}

/* ====================== TAB : comparer ====================== */
function tabImgCompare() {
  return async box => {
    const f = needFile(box); if (!f) return; let A; try { A = await getImage(); } catch (e) { return box.append(finding('bad', 'Image illisible.')); }
    const res = h('div'), gain = num('Gain', 40, 1, 255, 1, 70);
    async function cmp(file) {
      const B = await decodeImageBytes(new Uint8Array(await file.arrayBuffer()), file.type); const w = Math.min(A.w, B.w), hh = Math.min(A.h, B.h), n = w * hh; const d = new Uint8ClampedArray(n * 4), x = new Uint8ClampedArray(n * 4); let diff = 0, minx = 1e9, maxx = -1, miny = 1e9, maxy = -1, lsbOnly = 0;
      const g = +gain.q.value;
      for (let y = 0; y < hh; y++) for (let xx = 0; xx < w; xx++) { const i = (y * w + xx) * 4, j = (y * B.w + xx) * 4, k = (y * A.w + xx) * 4; let nz = false, onlyLsb = true; for (let c = 0; c < 3; c++) { const df = Math.abs(A.data[k + c] - B.data[j + c]); d[i + c] = Math.min(255, df * g); x[i + c] = A.data[k + c] ^ B.data[j + c]; if (df) { nz = true; if (df > 1) onlyLsb = false; } } d[i + 3] = x[i + 3] = 255; if (nz) { diff++; if (onlyLsb) lsbOnly++; minx = Math.min(minx, xx); maxx = Math.max(maxx, xx); miny = Math.min(miny, y); maxy = Math.max(maxy, y); } }
      const sw = h('div', { class: 'split' }, h('div', {}, h('h3', {}, 'Différence ×' + g), canvasOf({ w, h: hh, data: d })), h('div', {}, h('h3', {}, 'XOR'), canvasOf({ w, h: hh, data: x })));
      res.replaceChildren(A.w !== B.w || A.h !== B.h ? finding('warn', `Dimensions différentes (${A.w}×${A.h} vs ${B.w}×${B.h}) : comparaison sur la zone commune.`) : null, finding(diff ? 'warn' : 'ok', `${diff} pixel(s) différents sur ${n}` + (diff ? ` · zone ${minx},${miny} → ${maxx},${maxy} · dont ${lsbOnly} avec différence de ±1 seulement (typique LSB)` : ' — images identiques.')), sw);
    }
    box.append(card('Comparer avec une autre image', h('p', { class: 'muted' }, 'Charge l\'image originale (avant stégano) ou une autre version : la différence montre exactement où sont les modifications. Aussi utile pour les images « à superposer » (XOR) et les stéréogrammes.'), h('div', { class: 'row' }, gain), dropzone('Dépose l\'image à comparer avec « ' + f.name + ' »', async fl => { try { await cmp(fl); } catch (e) { res.replaceChildren(finding('bad', e.message)); } }), res));
  };
}
