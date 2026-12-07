'use strict';
/* ====================== CORE : helpers, UI, fichier courant ====================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function add(e, kids) { for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); } }
function h(tag, props, ...kids) {
  const e = document.createElement(tag); let val;
  for (const k in (props || {})) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') val = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  add(e, kids); if (val !== undefined) e.value = val; return e;
}
(function () { for (const m of ['replaceChildren', 'append']) { const o = Element.prototype[m]; Element.prototype[m] = function (...k) { return o.apply(this, k.flat(Infinity).filter(x => x != null && x !== false)); }; } })();
const enc = new TextEncoder();
function latin1(b, s = 0, e = b.length) { let o = ''; for (let i = s; i < e; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, Math.min(e, i + 8192))); return o; }
function fromLatin1(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }
function utf8(b) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return null; } }
function bytesToStr(b) { const u = utf8(b); return u !== null ? u : latin1(b); }
const hex = (b, sep = ' ') => Array.from(b, x => x.toString(16).padStart(2, '0')).join(sep);
const hex2 = n => n.toString(16).padStart(2, '0');
const u16 = (b, o, le = true) => le ? (b[o] | b[o + 1] << 8) : (b[o] << 8 | b[o + 1]);
const u32 = (b, o, le = true) => (le ? (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) : (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3])) >>> 0;
const hsize = n => n < 1024 ? n + ' o' : n < 1048576 ? (n / 1024).toFixed(1) + ' Ko' : (n / 1048576).toFixed(2) + ' Mo';
function concat(arrs) { let n = 0; for (const a of arrs) n += a.length; const o = new Uint8Array(n); let p = 0; for (const a of arrs) { o.set(a, p); p += a.length; } return o; }
function printable(b, s = 0, e = b.length) { let n = 0, t = 0; for (let i = s; i < e; i++) { t++; const c = b[i]; if ((c >= 32 && c < 127) || c === 9 || c === 10 || c === 13) n++; } return t ? n / t : 0; }
function visible(b, max = 4000) { let o = ''; for (let i = 0; i < Math.min(b.length, max); i++) { const c = b[i]; o += (c >= 32 && c < 127) || c === 10 || c === 13 || c === 9 ? String.fromCharCode(c) : '·'; } return o; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => new Promise(r => setTimeout(r, 0));

/* ---------- CRC32 / MD5 / hash ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b, s = 0, e = b.length, c = 0xFFFFFFFF) { for (let i = s; i < e; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return c >>> 0; }
const crcFinal = c => (c ^ 0xFFFFFFFF) >>> 0;
function md5(bytes) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  const n = bytes.length, total = (((n + 8) >>> 6) + 1) << 6, m = new Uint8Array(total); m.set(bytes); m[n] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(total - 8, (n << 3) >>> 0, true); dv.setUint32(total - 4, Math.floor(n / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < total; o += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g; const r = i >> 4;
      if (r === 0) { F = (B & C) | (~B & D); g = i; } else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; } else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      F = (F + A + K[i] + dv.getUint32(o + g * 4, true)) >>> 0; A = D; D = C; C = B;
      const s = S[r * 4 + (i & 3)]; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), ov = new DataView(out.buffer); [a0, b0, c0, d0].forEach((x, i) => ov.setUint32(i * 4, x, true)); return hex(out, '');
}
async function shaHex(name, bytes) { try { return hex(new Uint8Array(await crypto.subtle.digest(name, bytes)), ''); } catch (e) { return 'indisponible (contexte non sécurisé)'; } }

/* ---------- (dé)compression via les API du navigateur ---------- */
async function pipeThrough(bytes, stream) {
  const w = stream.writable.getWriter(); w.write(bytes).catch(() => { }); w.close().catch(() => { });
  const r = stream.readable.getReader(), chunks = [];
  try { for (; ;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); } } catch (e) { }
  return concat(chunks);
}
const inflate = (b, fmt = 'deflate') => pipeThrough(b, new DecompressionStream(fmt));
const deflate = (b, fmt = 'deflate') => pipeThrough(b, new CompressionStream(fmt));

/* ---------- entropie ---------- */
function entropy(b, s = 0, e = b.length) { const c = new Uint32Array(256); for (let i = s; i < e; i++) c[b[i]]++; const n = e - s; if (n <= 0) return 0; let H = 0; for (let i = 0; i < 256; i++) if (c[i]) { const p = c[i] / n; H -= p * Math.log2(p); } return H; }

/* ====================== SIGNATURES ====================== */
const SIGS = [
  { n: 'PNG', ext: 'png', k: 'image', s: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
  { n: 'JPEG', ext: 'jpg', k: 'image', s: [0xFF, 0xD8, 0xFF] },
  { n: 'GIF', ext: 'gif', k: 'image', s: [0x47, 0x49, 0x46, 0x38] },
  { n: 'BMP', ext: 'bmp', k: 'image', s: [0x42, 0x4D], weak: 1 },
  { n: 'TIFF (LE)', ext: 'tif', k: 'image', s: [0x49, 0x49, 0x2A, 0x00] },
  { n: 'TIFF (BE)', ext: 'tif', k: 'image', s: [0x4D, 0x4D, 0x00, 0x2A] },
  { n: 'ICO', ext: 'ico', k: 'image', s: [0, 0, 1, 0, 1], weak: 1 },
  { n: 'WebP', ext: 'webp', k: 'image', s: [0x52, 0x49, 0x46, 0x46], t: [8, 'WEBP'] },
  { n: 'WAV', ext: 'wav', k: 'audio', s: [0x52, 0x49, 0x46, 0x46], t: [8, 'WAVE'] },
  { n: 'AVI', ext: 'avi', k: 'video', s: [0x52, 0x49, 0x46, 0x46], t: [8, 'AVI '] },
  { n: 'MP3 (ID3)', ext: 'mp3', k: 'audio', s: [0x49, 0x44, 0x33] },
  { n: 'MP3 (frame)', ext: 'mp3', k: 'audio', s: [0xFF, 0xFB], weak: 1 },
  { n: 'OGG', ext: 'ogg', k: 'audio', s: [0x4F, 0x67, 0x67, 0x53] },
  { n: 'FLAC', ext: 'flac', k: 'audio', s: [0x66, 0x4C, 0x61, 0x43] },
  { n: 'MIDI', ext: 'mid', k: 'audio', s: [0x4D, 0x54, 0x68, 0x64] },
  { n: 'MP4/MOV (ISO-BMFF)', ext: 'mp4', k: 'video', s: [0x66, 0x74, 0x79, 0x70], off: 4 },
  { n: 'Matroska/WebM', ext: 'mkv', k: 'video', s: [0x1A, 0x45, 0xDF, 0xA3] },
  { n: 'FLV', ext: 'flv', k: 'video', s: [0x46, 0x4C, 0x56, 0x01] },
  { n: 'PDF', ext: 'pdf', k: 'doc', s: [0x25, 0x50, 0x44, 0x46, 0x2D] },
  { n: 'ZIP (ou docx/xlsx/jar/apk…)', ext: 'zip', k: 'doc', s: [0x50, 0x4B, 0x03, 0x04] },
  { n: 'ZIP (vide)', ext: 'zip', k: 'doc', s: [0x50, 0x4B, 0x05, 0x06] },
  { n: 'OLE2 (doc/xls/ppt/msi)', ext: 'doc', k: 'doc', s: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1] },
  { n: 'RTF', ext: 'rtf', k: 'doc', s: [0x7B, 0x5C, 0x72, 0x74, 0x66] },
  { n: 'RAR', ext: 'rar', k: 'doc', s: [0x52, 0x61, 0x72, 0x21, 0x1A, 0x07] },
  { n: '7-Zip', ext: '7z', k: 'doc', s: [0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C] },
  { n: 'GZIP', ext: 'gz', k: 'raw', s: [0x1F, 0x8B, 0x08] },
  { n: 'BZIP2', ext: 'bz2', k: 'raw', s: [0x42, 0x5A, 0x68], weak: 1 },
  { n: 'XZ', ext: 'xz', k: 'raw', s: [0xFD, 0x37, 0x7A, 0x58, 0x5A, 0x00] },
  { n: 'ZSTD', ext: 'zst', k: 'raw', s: [0x28, 0xB5, 0x2F, 0xFD] },
  { n: 'TAR', ext: 'tar', k: 'raw', s: [0x75, 0x73, 0x74, 0x61, 0x72], off: 257 },
  { n: 'ELF', ext: 'elf', k: 'raw', s: [0x7F, 0x45, 0x4C, 0x46] },
  { n: 'PE/EXE (MZ)', ext: 'exe', k: 'raw', s: [0x4D, 0x5A], weak: 1 },
  { n: 'SQLite', ext: 'db', k: 'raw', s: [0x53, 0x51, 0x4C, 0x69, 0x74, 0x65, 0x20, 0x66] },
  { n: 'PCAP', ext: 'pcap', k: 'raw', s: [0xD4, 0xC3, 0xB2, 0xA1] },
  { n: 'PCAP (BE)', ext: 'pcap', k: 'raw', s: [0xA1, 0xB2, 0xC3, 0xD4] },
  { n: 'PCAPNG', ext: 'pcapng', k: 'raw', s: [0x0A, 0x0D, 0x0D, 0x0A] },
  { n: 'PGP message/key', ext: 'pgp', k: 'raw', s: [0x2D, 0x2D, 0x2D, 0x2D, 0x2D, 0x42, 0x45, 0x47, 0x49, 0x4E, 0x20, 0x50, 0x47, 0x50] },
  { n: 'KDBX (KeePass)', ext: 'kdbx', k: 'raw', s: [0x03, 0xD9, 0xA2, 0x9A, 0x67, 0xFB, 0x4B, 0xB5] },
  { n: 'zlib', ext: 'zlib', k: 'raw', s: [0x78, 0x9C], weak: 1 },
  { n: 'zlib (max)', ext: 'zlib', k: 'raw', s: [0x78, 0xDA], weak: 1 },
  { n: 'XML', ext: 'xml', k: 'text', s: [0x3C, 0x3F, 0x78, 0x6D, 0x6C] },
  { n: 'HTML', ext: 'html', k: 'doc', s: [0x3C, 0x21, 0x44, 0x4F, 0x43, 0x54, 0x59, 0x50, 0x45] },
  { n: 'SVG', ext: 'svg', k: 'doc', s: [0x3C, 0x73, 0x76, 0x67] },
];
function sigMatch(b, sg, at) {
  const o = at + (sg.off || 0); if (o + sg.s.length > b.length) return false;
  for (let i = 0; i < sg.s.length; i++) if (b[o + i] !== sg.s[i]) return false;
  if (sg.t) { for (let i = 0; i < sg.t[1].length; i++) if (b[at + sg.t[0] + i] !== sg.t[1].charCodeAt(i)) return false; }
  return true;
}
function identify(b, name = '') {
  for (const sg of SIGS) if (sigMatch(b, sg, 0)) return { name: sg.n, ext: sg.ext, kind: sg.k };
  const head = b.subarray(0, 4096); let tx = null;
  if (b.length) { for (const cut of [0, 1, 2, 3]) { try { tx = new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, head.length - cut)); break; } catch (e) { } } }
  if (tx !== null) { let bad = 0; for (const ch of tx) { const c = ch.codePointAt(0); if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) bad++; } if (bad / Math.max(1, tx.length) > 0.02) tx = null; }
  if (tx !== null || (b.length && printable(head) > 0.95)) {
    const t = latin1(head).trimStart().toLowerCase();
    if (t.startsWith('<!doctype html') || t.startsWith('<html')) return { name: 'HTML', ext: 'html', kind: 'doc' };
    if (t.startsWith('<svg') || t.includes('<svg')) return { name: 'SVG', ext: 'svg', kind: 'doc' };
    return { name: 'Texte brut', ext: 'txt', kind: 'text' };
  }
  const e = (name.split('.').pop() || '').toLowerCase();
  if (['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus', 'wma'].includes(e)) return { name: 'Audio (' + e + ')', ext: e, kind: 'audio' };
  if (['mp4', 'mkv', 'webm', 'avi', 'mov', 'm4v'].includes(e)) return { name: 'Vidéo (' + e + ')', ext: e, kind: 'video' };
  return { name: 'Inconnu / binaire', ext: e, kind: 'raw' };
}
/* scan de toutes les signatures dans le fichier (carving) */
function scanSigs(b, includeWeak = false, max = 400) {
  const found = [], first = {};
  for (const sg of SIGS) { if (sg.weak && !includeWeak) continue; (first[sg.s[0]] = first[sg.s[0]] || []).push(sg); }
  for (let i = 0; i < b.length && found.length < max; i++) {
    const lst = first[b[i]]; if (!lst) continue;
    for (const sg of lst) { if (sg.off) continue; if (sigMatch(b, sg, i)) found.push({ off: i, sig: sg }); }
  }
  // TAR : signature à 257
  return found;
}

/* ====================== ÉTAT FICHIER ====================== */
const FILE = { cur: null, cache: {} };
async function loadFile(f) {
  const bytes = new Uint8Array(await f.arrayBuffer());
  setFileBytes(bytes, f.name || 'fichier', f.type);
}
function setFileBytes(bytes, name, mime) {
  FILE.cur = { name, size: bytes.length, bytes, info: identify(bytes, name), mime: mime || '' };
  FILE.cache = {}; updateBar();
}
function fileUrl() { if (!FILE.cache.url) FILE.cache.url = URL.createObjectURL(new Blob([FILE.cur.bytes], { type: FILE.cur.mime || 'application/octet-stream' })); return FILE.cache.url; }
function updateBar() {
  const c = $('#filebar'); if (!c) return; c.innerHTML = '';
  const f = FILE.cur;
  if (f) add(c, [h('div', { class: 'filechip' }, '📄 ', h('b', { title: f.name }, f.name), h('span', { class: 'muted' }, hsize(f.size) + ' · ' + f.info.name),
    h('button', { class: 'btn sm', onclick: () => { FILE.cur = null; FILE.cache = {}; updateBar(); route(); } }, '✕'))]);
  add(c, [h('button', { class: 'btn sm', onclick: pickFile }, f ? 'Changer de fichier' : '📂 Ouvrir un fichier')]);
}
function pickFile() { const i = h('input', { type: 'file', onchange: async () => { if (i.files[0]) { await loadFile(i.files[0]); route(); } } }); i.click(); }

/* ====================== UI ====================== */
function toast(msg) { let t = $('.toast'); if (!t) { t = h('div', { class: 'toast' }); document.body.append(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 1600); }
async function copyText(s) { try { await navigator.clipboard.writeText(s); } catch (e) { const t = h('textarea'); t.value = s; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } toast('Copié'); }
function download(name, data, type = 'application/octet-stream') { const a = h('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => a.remove(), 100); }
function out(text, opt = {}) { const pre = h('pre', {}, text); const w = h('div', { class: 'out' }, pre, h('button', { class: 'btn sm cp', onclick: () => copyText(typeof text === 'string' ? text : pre.textContent) }, 'Copier')); return w; }
function card(title, ...kids) { return h('div', { class: 'card' }, title ? h('h3', {}, title) : null, kids); }
function field(label, input, grow) { const w = h('label', { class: 'fld', style: grow ? { flex: '1 1 ' + grow } : {} }, label, input); w.q = input; return w; }
function sel(label, opts, val, onchange) { const s = h('select', { onchange }, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(val) }, t); })); return field(label, s); }
function num(label, val, min, max, step = 1, w = 90) { return field(label, h('input', { type: 'number', value: val, min, max, step, style: { width: w + 'px' } })); }
function txt(label, val, w = 120, ph = '') { return field(label, h('input', { type: 'text', value: val, placeholder: ph, style: { width: w + 'px' } })); }
function chk(label, on) { const i = h('input', { type: 'checkbox', checked: !!on }); const w = h('label', { class: 'fld', style: { flexDirection: 'row', alignItems: 'center', gap: '6px' } }, i, label); w.q = i; return w; }
function btn(label, fn, cls = '') { return h('button', { class: 'btn ' + cls, onclick: fn }, label); }
function table(head, rows, cls = 'tbl') {
  const th = head ? h('thead', {}, h('tr', {}, head.map(x => h('th', {}, x)))) : null;
  const tb = h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', { class: typeof c === 'string' && /^[0-9a-fx:. \-]+$/i.test(c) ? 'm' : '' }, c)))));
  return h('div', { class: cls }, h('table', {}, th, tb));
}
function kv(pairs) { return table(null, pairs.filter(p => p && p[1] != null && p[1] !== '').map(([k, v]) => [h('b', {}, k), v])); }
function finding(level, text, sub) { const ic = { bad: '🚩', warn: '⚠️', ok: '✅', info: 'ℹ️' }[level]; return h('div', { class: 'f ' + level }, h('span', { class: 'ico' }, ic), h('div', {}, text, sub ? h('small', {}, sub) : null)); }
function cmd(label, c) { return h('div', { class: 'cmd' }, label ? h('span', { class: 'lb' }, label) : null, h('code', {}, c), h('button', { class: 'btn sm', onclick: () => copyText(c) }, 'Copier')); }
function stat(label, v) { return h('div', { class: 'stat' }, h('b', {}, v), h('span', {}, label)); }
function dl(name, bytes, label) { return h('button', { class: 'btn sm', onclick: () => download(name, bytes) }, label || ('⬇ ' + name)); }
function textarea(val, rows = 6, ph = '') { return h('textarea', { rows, placeholder: ph, spellcheck: 'false', value: val || '' }); }
function details(title, body, open) { return h('details', open ? { open: true } : {}, h('summary', {}, title), h('div', { class: 'in' }, body)); }
function dropzone(label, onFile) {
  const d = h('div', { class: 'drop' }, label);
  const inp = h('input', { type: 'file', style: { display: 'none' }, onchange: () => inp.files[0] && onFile(inp.files[0]) });
  d.onclick = () => inp.click();
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
  d.ondrop = e => { e.preventDefault(); e.stopPropagation(); d.classList.remove('over'); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); };
  d.append(inp); return d;
}
function hexdump(b, start = 0, len = 256, base = 0) {
  let o = '';
  for (let i = start; i < Math.min(b.length, start + len); i += 16) {
    const row = b.subarray(i, Math.min(b.length, i + 16));
    o += (i + base).toString(16).padStart(8, '0') + '  ' + Array.from(row, x => hex2(x)).join(' ').padEnd(47) + '  ' + Array.from(row, c => c >= 32 && c < 127 ? String.fromCharCode(c) : '.').join('') + '\n';
  }
  return o;
}
function needFile(box, kinds) {
  if (!FILE.cur) {
    box.append(card('Aucun fichier chargé', h('p', { class: 'muted' }, 'Charge un fichier pour utiliser cet outil (il reste dans ton navigateur, rien n\'est envoyé).'), dropzone('📂 Dépose un fichier ici ou clique pour choisir', async f => { await loadFile(f); route(); })));
    return null;
  }
  return FILE.cur;
}
function canvasOf(img, scaleCss) { const c = h('canvas'); c.width = img.w; c.height = img.h; c.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0); return c; }
function canvasBlob(c, type = 'image/png') { return new Promise(r => c.toBlob(r, type)); }
function sigAt(b) { for (const sg of SIGS) if (!sg.weak && sigMatch(b, sg, 0)) return sg; return null; }

/* ====================== FORMATS : fin logique d'un fichier ====================== */
/* renvoie l'offset de fin « normale » (null si inconnu) afin de détecter des données ajoutées */
function logicalEnd(b, kind) {
  const n = b.length;
  try {
    if (b[0] === 0x89 && b[1] === 0x50) { // PNG
      let p = 8; while (p + 12 <= n) { const len = u32(b, p, false), t = latin1(b, p + 4, p + 8); p += 12 + len; if (t === 'IEND') return Math.min(p, n); } return null;
    }
    if (b[0] === 0xFF && b[1] === 0xD8) { // JPEG
      let p = 2;
      while (p + 4 <= n) {
        if (b[p] !== 0xFF) { p++; continue; }
        const m = b[p + 1];
        if (m === 0xD9) return p + 2;
        if (m === 0xFF) { p++; continue; }
        if (m === 0x01 || (m >= 0xD0 && m <= 0xD8) || m === 0) { p += 2; continue; }
        const len = u16(b, p + 2, false);
        p += 2 + len;
        if (m === 0xDA) { // scan data
          while (p + 1 < n) { if (b[p] === 0xFF && b[p + 1] !== 0 && !(b[p + 1] >= 0xD0 && b[p + 1] <= 0xD7)) break; p++; }
        }
      }
      return null;
    }
    if (b[0] === 0x47 && b[1] === 0x49) { // GIF
      let p = 6; const pk = b[p + 4]; p += 7; if (pk & 0x80) p += 3 * (1 << ((pk & 7) + 1));
      while (p < n) {
        const t = b[p++];
        if (t === 0x3B) return p;
        if (t === 0x21) { p++; while (p < n && b[p]) p += b[p] + 1; p++; }
        else if (t === 0x2C) { const f = b[p + 8]; p += 9; if (f & 0x80) p += 3 * (1 << ((f & 7) + 1)); p++; while (p < n && b[p]) p += b[p] + 1; p++; }
        else return null;
      }
      return null;
    }
    if (b[0] === 0x25 && b[1] === 0x50) { // PDF : dernier %%EOF
      const s = latin1(b); const i = s.lastIndexOf('%%EOF'); if (i < 0) return null; let e = i + 5; while (e < n && (b[e] === 10 || b[e] === 13 || b[e] === 32)) e++; return e;
    }
    if (b[0] === 0x50 && b[1] === 0x4B) { // ZIP : EOCD
      for (let i = n - 22; i >= Math.max(0, n - 65557); i--) if (b[i] === 0x50 && b[i + 1] === 0x4B && b[i + 2] === 5 && b[i + 3] === 6) return i + 22 + u16(b, i + 20);
      return null;
    }
    if (b[0] === 0x42 && b[1] === 0x4D) { const sz = u32(b, 2); return sz > 54 && sz <= n ? sz : null; } // BMP
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) { const sz = u32(b, 4) + 8; return sz <= n ? sz : null; } // RIFF
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) { // MP3 : on ne sait pas, on ne conclut pas
      return null;
    }
  } catch (e) { }
  return null;
}

/* findings communs à tous les fichiers */
async function autoScan(f) {
  const b = f.bytes, F = [];
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const expectExt = { png: 'png', jpg: 'jpg', jpeg: 'jpg', gif: 'gif', bmp: 'bmp', pdf: 'pdf', zip: 'zip', wav: 'wav', mp3: 'mp3', docx: 'zip', xlsx: 'zip', pptx: 'zip', odt: 'zip', jar: 'zip', apk: 'zip', webp: 'webp' };
  if (expectExt[ext] && f.info.ext && expectExt[ext] !== f.info.ext && !(ext === 'jpeg' && f.info.ext === 'jpg')) F.push(['bad', `L'extension .${ext} ne correspond pas au contenu réel (${f.info.name}).`, 'Fichier renommé ? Ouvre-le avec le bon type.']);
  const end = logicalEnd(b, f.info.kind);
  if (end != null && end < b.length) {
    const extra = b.subarray(end);
    if (extra.some(x => x !== 0)) F.push(['bad', `${hsize(extra.length)} de données APRÈS la fin logique du fichier (offset ${end} / 0x${end.toString(16)}).`, 'Entropie ' + entropy(extra).toFixed(2) + ' bits/octet · début : ' + visible(extra.subarray(0, 40)) + '  → onglet « Structure » ou « Signatures » pour extraire.']);
    else F.push(['info', `${extra.length} octets de bourrage (zéros) après la fin du fichier.`]);
  } else if (end != null) F.push(['ok', 'Pas de données après la fin logique du fichier.']);
  // signatures internes
  const sigs = scanSigs(b).filter(x => x.off > 0);
  const seen = new Set();
  const jEnd = f.info.name === 'JPEG' && typeof jpegHeaderEnd === 'function' ? jpegHeaderEnd(b) : 0;
  for (const s of sigs) { if (seen.has(s.sig.n)) continue; if (jEnd && s.off < jEnd) continue; if (s.sig.n.startsWith('MP3')) continue; seen.add(s.sig.n); if (f.info.name === s.sig.n && s.off < 16) continue; F.push(['warn', `Signature « ${s.sig.n} » trouvée à l'offset ${s.off} (0x${s.off.toString(16)}).`, 'Possible fichier incrusté — onglet Signatures pour l\'extraire.']); if (seen.size > 6) break; }
  // chaînes intéressantes
  const s = latin1(b.subarray(0, Math.min(b.length, 20e6)));
  const pats = [[/[A-Za-z0-9_\-]{1,12}\{[\x20-\x7e]{4,80}\}/g, 'Motif de flag'], [/-----BEGIN [A-Z ]+-----/g, 'Bloc PEM/PGP'], [/https?:\/\/[^\s"'<>\x00-\x1f]{6,100}/g, 'URL'], [/[a-z2-7]{16,56}\.onion/g, 'Adresse .onion'], [/(?:password|passwd|mot de passe|secret|passphrase)[^\x00-\x1f]{0,60}/gi, 'Mot-clé sensible'], [/\b[A-Za-z0-9+\/]{40,}={0,2}/g, 'Longue chaîne base64 ?'], [/steghide|outguess|openstego|stegano|jphide|f5\b|snow/gi, 'Nom d\'un outil de stégano']];
  for (const [re, label] of pats) { let m = s.match(re); if (m && label.startsWith('Longue')) m = m.filter(x => new Set(x).size >= 18 && /[a-z]/.test(x) && /[A-Z0-9]/.test(x)); if (m && m.length) F.push(['warn', `${label} dans le fichier : « ${m[0].slice(0, 90)} »` + (m.length > 1 ? ` (+${m.length - 1})` : '')]); }
  const H = entropy(b);
  F.push([H > 7.9 ? 'warn' : 'info', `Entropie globale : ${H.toFixed(3)} bits/octet` + (H > 7.9 ? ' (très élevée : compressé, chiffré ou données aléatoires)' : '')]);
  return F;
}
function renderFindings(F) { return F.map(([l, t, s]) => finding(l, t, s)); }

/* ====================== ROUTEUR ====================== */
const CATS = []; // rempli dans main.js
function go(path) { location.hash = '#/' + path; }
async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const main = $('#app'); main.innerHTML = '';
  window.scrollTo(0, 0);
  const crumbs = $('#crumbs'); crumbs.innerHTML = '';
  const cat = CATS.find(c => c.id === parts[0]);
  if (!cat) { crumbs.append('Accueil'); return renderHome(main); }
  const tab = cat.tabs.find(t => t.id === parts[1]) || cat.tabs[0];
  add(crumbs, [h('a', { href: '#/' }, 'Accueil'), ' › ', h('a', { href: '#/' + cat.id }, cat.title), ' › ' + tab.title]);
  const nav = h('nav', { class: 'tabs' }, cat.tabs.map(t => h('a', { href: '#/' + cat.id + '/' + t.id, class: t.id === tab.id ? 'on' : '' }, t.title)));
  const box = h('div', {});
  main.append(h('h1', {}, cat.icon + ' ' + cat.title), h('p', { class: 'lead' }, cat.desc), h('div', { class: 'layout' }, nav, box));
  try { await tab.render(box); } catch (e) { console.error(e); box.append(finding('bad', 'Erreur dans l\'outil : ' + e.message)); }
}
window.addEventListener('hashchange', route);
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => { e.preventDefault(); if (e.dataTransfer.files[0]) { await loadFile(e.dataTransfer.files[0]); if (!location.hash || location.hash === '#/' || location.hash === '#') { go(catForKind(FILE.cur.info.kind) + '/triage'); } else route(); } });
function catForKind(k) { return { image: 'image', audio: 'audio', video: 'video', doc: 'doc', text: 'text' }[k] || 'raw'; }
