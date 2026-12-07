/* ====================== AUDIO ====================== */
async function getAudio() {
  if (FILE.cache.aud) return FILE.cache.aud;
  const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
  const buf = await ctx.decodeAudioData(FILE.cur.bytes.buffer.slice(FILE.cur.bytes.byteOffset, FILE.cur.bytes.byteOffset + FILE.cur.bytes.byteLength));
  ctx.close && ctx.close();
  const a = { sr: buf.sampleRate, ch: Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), dur: buf.duration };
  FILE.cache.aud = a; return a;
}
function parseWav(b) {
  if (latin1(b, 0, 4) !== 'RIFF' || latin1(b, 8, 12) !== 'WAVE') return null;
  const r = parseRIFF(b), fmt = r.chunks.find(c => c.id === 'fmt '), dat = r.chunks.find(c => c.id === 'data'); if (!fmt || !dat) return { riff: r };
  const tag = u16(b, fmt.data), w = { riff: r, tag, ch: u16(b, fmt.data + 2), sr: u32(b, fmt.data + 4), bits: u16(b, fmt.data + 14), dataOff: dat.data, dataLen: Math.min(dat.size, b.length - dat.data) };
  if (tag === 0xFFFE && fmt.size >= 26) w.tag = u16(b, fmt.data + 24); w.frame = w.ch * (w.bits >> 3); w.frames = Math.floor(w.dataLen / w.frame); return w;
}
function encodeWav(chs, sr) {
  const n = chs[0].length, nc = chs.length, buf = new Uint8Array(44 + n * nc * 2), dv = new DataView(buf.buffer);
  const wr = (o, s) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  wr(0, 'RIFF'); dv.setUint32(4, 36 + n * nc * 2, true); wr(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, nc, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * nc * 2, true); dv.setUint16(32, nc * 2, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, n * nc * 2, true);
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const v = Math.max(-1, Math.min(1, chs[c][i])); dv.setInt16(o, v < 0 ? v * 32768 : v * 32767, true); o += 2; }
  return buf;
}
/* ---- FFT ---- */
function makeFFT(N) {
  const bits = Math.log2(N), rev = new Uint32Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const cs = new Float32Array(N / 2), sn = new Float32Array(N / 2); for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = Math.sin(2 * Math.PI * i / N); }
  return (re, im) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size; for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < half; j++, k += step) { const a = i + j, b = a + half, tr = re[b] * cs[k] + im[b] * sn[k], ti = im[b] * cs[k] - re[b] * sn[k]; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
  };
}
function cmap(name) {
  const stops = { gray: [[0, 0, 0], [255, 255, 255]], inferno: [[0, 0, 4], [66, 10, 104], [147, 38, 103], [221, 81, 58], [252, 165, 10], [252, 255, 164]], viridis: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]], hot: [[0, 0, 0], [230, 0, 0], [255, 210, 0], [255, 255, 255]], green: [[0, 0, 0], [0, 80, 40], [47, 224, 163], [230, 255, 245]] }[name], lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) { const t = i / 255 * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), f = t - k; for (let c = 0; c < 3; c++) lut[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f; }
  return lut;
}
async function spectrogram(x, sr, o, progress) {
  const N = o.N, fft = makeFFT(N), win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = o.win === 'hann' ? 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)) : o.win === 'hamming' ? 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1)) : 1;
  const s0 = Math.floor(o.t0 * sr), s1 = Math.min(x.length, Math.floor(o.t1 * sr)), span = s1 - s0 - N; if (span <= 0) throw new Error('Plage trop courte pour cette taille de FFT.');
  const W = Math.min(o.W, span + 1), hop = Math.max(1, span / (W - 1)), Hh = o.H, binHz = sr / N, nb = N / 2;
  const rows = new Array(Hh); const fmin = 20, fmax = Math.min(o.fmax, sr / 2);
  for (let r = 0; r < Hh; r++) { const fa = o.log ? fmin * Math.pow(fmax / fmin, 1 - (r + 1) / Hh) : fmax * (1 - (r + 1) / Hh), fb = o.log ? fmin * Math.pow(fmax / fmin, 1 - r / Hh) : fmax * (1 - r / Hh); let b0 = Math.max(0, Math.floor(fa / binHz)), b1 = Math.min(nb - 1, Math.max(b0, Math.ceil(fb / binHz) - 1)); rows[r] = [b0, b1]; }
  const re = new Float32Array(N), im = new Float32Array(N), db = new Float32Array(W * Hh); let mx = -1e9;
  for (let f = 0; f < W; f++) {
    const st = s0 + Math.floor(f * hop); for (let i = 0; i < N; i++) { re[i] = (x[st + i] || 0) * win[i]; im[i] = 0; } fft(re, im);
    for (let r = 0; r < Hh; r++) { let m = 0; for (let b = rows[r][0]; b <= rows[r][1]; b++) { const v = re[b] * re[b] + im[b] * im[b]; if (v > m) m = v; } const d = 10 * Math.log10(m + 1e-12); db[r * W + f] = d; if (d > mx) mx = d; }
    if (f % 80 === 0) { progress && progress(f / W); await tick(); }
  }
  return { W, H: Hh, db, mx, t0: o.t0, t1: o.t1, fmax, log: o.log, fmin };
}
function paintSpec(sp, range, mapName) {
  const lut = cmap(mapName), d = new Uint8ClampedArray(sp.W * sp.H * 4), lo = sp.mx - range;
  for (let i = 0; i < sp.W * sp.H; i++) { const v = Math.max(0, Math.min(255, Math.round((sp.db[i] - lo) / range * 255))); d[i * 4] = lut[v * 3]; d[i * 4 + 1] = lut[v * 3 + 1]; d[i * 4 + 2] = lut[v * 3 + 2]; d[i * 4 + 3] = 255; }
  return d;
}
function mixChannel(a, mode) {
  if (mode === 'L') return a.ch[0]; if (mode === 'R') return a.ch[1] || a.ch[0];
  if (mode === 'D') { const l = a.ch[0], r = a.ch[1] || a.ch[0], o = new Float32Array(l.length); for (let i = 0; i < o.length; i++) o[i] = (l[i] - r[i]) / 2; return o; }
  if (a.ch.length === 1) return a.ch[0]; const o = new Float32Array(a.ch[0].length); for (let i = 0; i < o.length; i++) { let s = 0; for (const c of a.ch) s += c[i]; o[i] = s / a.ch.length; } return o;
}
function audioPlayer(bytes, type = 'audio/wav') { return h('audio', { controls: true, src: URL.createObjectURL(new Blob([bytes], { type })), style: { width: '100%' } }); }

EXTRA_TRIAGE.audio = async (box, f) => {
  const w = parseWav(f.bytes); const info = [];
  box.append(card('Lecture', h('audio', { controls: true, src: fileUrl(), style: { width: '100%' } })));
  try { const a = await getAudio(); info.push(stat('Durée', a.dur.toFixed(2) + ' s'), stat('Fréquence', a.sr + ' Hz'), stat('Canaux', a.ch.length));
    if (a.ch.length === 2) { const l = a.ch[0], r = a.ch[1]; let d = 0, e = 0; for (let i = 0; i < l.length; i += 7) { d += (l[i] - r[i]) ** 2; e += l[i] ** 2 + r[i] ** 2; } const same = d === 0; info.push(stat('Stéréo L=R', same ? 'identique' : (d / (e + 1e-12) * 100).toFixed(2) + ' % d\'écart')); }
    box.append(card('Propriétés (décodées)', h('div', {}, info)));
  } catch (e) { box.append(finding('warn', 'Décodage audio impossible par le navigateur : ' + e.message, 'Format non supporté ou fichier corrompu (en-tête modifié ?).')); }
  if (w && w.sr) box.append(card('WAV', kv([['Format', w.tag === 1 ? 'PCM' : w.tag === 3 ? 'float' : 'tag ' + w.tag], ['Canaux', w.ch], ['Fréquence', w.sr + ' Hz'], ['Bits', w.bits], ['Données', hsize(w.dataLen)]]), w.bits >= 8 && w.tag === 1 ? finding('info', `Capacité LSB (1 bit/échantillon) : ${hsize(Math.floor(w.frames * w.ch / 8))}`) : null));
  box.append(card('À faire ensuite', h('ul', { class: 'hints' }, h('li', {}, 'Spectrogramme (texte/image dessinés dans les fréquences) → onglet Spectrogramme.'), h('li', {}, 'Morse/DTMF audibles → onglet Morse & DTMF.'), h('li', {}, 'WAV 16 bits : LSB → onglet LSB WAV.'), h('li', {}, 'Tags, pochette, GEOB, chunks inconnus → onglet Métadonnées.'), h('li', {}, 'Son bizarre/inversé/lent : onglet Forme d\'onde (inverser, ralentir, L−R).'))));
};

/* ---- ID3 / FLAC ---- */
const syncsafe = (b, o) => (b[o] & 127) << 21 | (b[o + 1] & 127) << 14 | (b[o + 2] & 127) << 7 | (b[o + 3] & 127);
function id3Text(enc, d) {
  try { if (enc === 1 || enc === 2) { let le = true, s = d; if (d[0] === 0xFE && d[1] === 0xFF) { le = false; s = d.subarray(2); } else if (d[0] === 0xFF && d[1] === 0xFE) s = d.subarray(2); else if (enc === 2) le = false; return new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(s); } if (enc === 3) return new TextDecoder('utf-8').decode(d); } catch (e) { } return latin1(d);
}
function id3Parse(b) {
  if (latin1(b, 0, 3) !== 'ID3') return null; const ver = b[3], flags = b[5], size = syncsafe(b, 6); let p = 10; const end = Math.min(b.length, 10 + size), fr = [];
  if ((flags & 0x40) && ver >= 3) p += ver === 4 ? syncsafe(b, p) : u32(b, p, false) + 4;
  while (p + 10 <= end) { const id = ver === 2 ? latin1(b, p, p + 3) : latin1(b, p, p + 4), hl = ver === 2 ? 6 : 10; if (!/^[A-Z0-9]{3,4}$/.test(id)) break; const sz = ver === 2 ? (b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5]) : ver === 4 ? syncsafe(b, p + 4) : u32(b, p + 4, false); fr.push({ id, size: sz, off: p, data: b.subarray(p + hl, p + hl + sz) }); p += hl + sz; }
  return { ver, size, frames: fr, pad: b.subarray(p, end), padOff: p, end };
}
function id3Nodes(r) {
  const nodes = [], rows = [];
  for (const f of r.frames) {
    const d = f.data; let val = '';
    if (f.id[0] === 'T' && f.id !== 'TXXX' && f.id !== 'TXX') val = id3Text(d[0], d.subarray(1)).replace(/\0/g, ' / ');
    else if (f.id === 'TXXX' || f.id === 'TXX') { const s = id3Text(d[0], d.subarray(1)).split('\0'); val = s[0] + ' = ' + s.slice(1).join(' '); }
    else if (f.id === 'COMM' || f.id === 'USLT' || f.id === 'COM') { const s = id3Text(d[0], d.subarray(4)).split('\0'); val = '[' + latin1(d, 1, 4) + '] ' + s.join(' | '); }
    else if (f.id === 'APIC' || f.id === 'PIC') { const i = d.indexOf(0, 1); const mime = latin1(d, 1, i); let q = i + 2; const z = d[0] === 1 || d[0] === 2 ? 2 : 1; let e = q; while (e < d.length && !(d[e] === 0 && (z === 1 || d[e + 1] === 0))) e += z; const img = d.subarray(e + z); val = h('span', {}, `Image ${mime}, ${hsize(img.length)} `, h('img', { src: URL.createObjectURL(new Blob([img], { type: mime })), style: { maxHeight: '90px', verticalAlign: 'middle' } }), ' ', dl('cover.' + (mime.includes('png') ? 'png' : 'jpg'), img)); }
    else if (f.id === 'GEOB') { const i = d.indexOf(0, 1), j = d.indexOf(0, i + 1); const fn = latin1(d, i + 2, j); const data = d.subarray(d.indexOf(0, j + 1) + 1); val = h('span', {}, `Objet encapsulé « ${fn} » (${hsize(data.length)}) `, dl(fn || 'geob.bin', data)); }
    else if (f.id === 'PRIV') { const i = d.indexOf(0); val = 'propriétaire « ' + latin1(d, 0, i) + ' » : ' + visible(d.subarray(i + 1), 120); }
    else val = visible(d, 120);
    rows.push([f.id, '' + f.size, h('span', { style: { wordBreak: 'break-all' } }, val)]);
  }
  nodes.push(h('h3', {}, 'ID3v2.' + r.ver + ' — ' + r.frames.length + ' frames'), table(['Frame', 'Taille', 'Contenu'], rows));
  if (r.pad.some(x => x)) nodes.push(finding('bad', 'Zone de padding ID3 NON NULLE (offset ' + r.padOff + ') : données cachées !', visible(r.pad.filter(x => x !== 0), 120)), dl('id3_padding.bin', r.pad));
  return nodes;
}
function flacNodes(b) {
  const n = []; let p = 4, last = false; const rows = [];
  while (!last && p + 4 <= b.length) { const hd = b[p]; last = !!(hd & 128); const t = hd & 127, len = b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]; const d = b.subarray(p + 4, p + 4 + len); let info = '';
    if (t === 4) { const vl = u32(d, 0); let q = 4 + vl; const c = u32(d, q); q += 4; const cm = []; for (let i = 0; i < c && q + 4 <= d.length; i++) { const l = u32(d, q); cm.push(bytesToStr(d.subarray(q + 4, q + 4 + l))); q += 4 + l; } info = 'vendor « ' + bytesToStr(d.subarray(4, 4 + vl)) + ' » · ' + cm.join(' | '); }
    else if (t === 1) info = d.some(x => x) ? 'PADDING NON NUL — données cachées !' : 'padding (zéros)'; else if (t === 6) info = 'image intégrée'; else if (t === 2) info = 'application « ' + latin1(d, 0, 4) + ' » ' + visible(d.subarray(4, 60));
    rows.push([['STREAMINFO', 'PADDING', 'APPLICATION', 'SEEKTABLE', 'VORBIS_COMMENT', 'CUESHEET', 'PICTURE'][t] || 'type ' + t, '' + len, info]); p += 4 + len; }
  n.push(h('h3', {}, 'Blocs FLAC'), table(['Bloc', 'Taille', 'Détail'], rows)); return n;
}
function tabAudMeta() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes, t = f.info.name; const nodes = [];
    if (t === 'WAV') {
      const r = parseRIFF(b); const rows = r.chunks.map(c => { let info = ''; if (c.id === 'LIST' && c.form === 'INFO') { let q = c.data + 4; const s = []; while (q + 8 <= c.data + c.size) { const id = latin1(b, q, q + 4), sz = u32(b, q + 4); s.push(id + '=' + bytesToStr(b.subarray(q + 8, q + 8 + sz)).replace(/\0+$/, '')); q += 8 + sz + (sz & 1); } info = s.join(' | '); } else if (['fmt ', 'data', 'fact', 'LIST', 'smpl', 'cue ', 'bext', 'iXML', 'id3 ', 'ID3 ', 'PAD ', 'JUNK', 'inst', 'plst', 'ltxt', 'labl', 'note'].indexOf(c.id) < 0) info = 'CHUNK INCONNU : ' + visible(b.subarray(c.data, c.data + 60)); else if (['iXML', 'bext', 'JUNK', 'PAD '].includes(c.id)) info = visible(b.subarray(c.data, c.data + 120)); return [c.id + (c.form ? ' (' + c.form + ')' : ''), '' + c.size, '0x' + c.off.toString(16), info]; });
      nodes.push(h('h3', {}, 'Chunks RIFF/WAVE'), table(['Chunk', 'Taille', 'Offset', 'Contenu'], rows));
      if (r.declared < b.length) nodes.push(finding('bad', `${b.length - r.declared} octets après la fin du RIFF déclaré (offset ${r.declared}).`), dl('wav_trailing.bin', b.subarray(r.declared)));
      const id3c = r.chunks.find(c => c.id.toLowerCase() === 'id3 '); if (id3c) { const p = id3Parse(b.subarray(id3c.data, id3c.data + id3c.size)); if (p) nodes.push(...id3Nodes(p)); }
    } else if (t.startsWith('MP3') || latin1(b, 0, 3) === 'ID3') {
      const p = id3Parse(b); if (p) nodes.push(...id3Nodes(p)); else nodes.push(finding('info', 'Pas d\'ID3v2 en tête.'));
      const tail = b.subarray(Math.max(0, b.length - 128)); if (latin1(tail, 0, 3) === 'TAG') nodes.push(h('h3', {}, 'ID3v1'), kv([['Titre', latin1(tail, 3, 33).replace(/\0+/g, '')], ['Artiste', latin1(tail, 33, 63).replace(/\0+/g, '')], ['Album', latin1(tail, 63, 93).replace(/\0+/g, '')], ['Année', latin1(tail, 93, 97)], ['Commentaire', latin1(tail, 97, 127).replace(/\0+/g, '')]]));
      if (latin1(b, b.length - 160, b.length).includes('APETAGEX')) nodes.push(finding('info', 'Tag APEv2 présent en fin de fichier.'));
    } else if (t === 'FLAC') nodes.push(...flacNodes(b));
    else if (t === 'OGG') { const s = latin1(b.subarray(0, 200000)); const m = s.match(/\x03vorbis[\s\S]{0,600}/); nodes.push(finding('info', 'OGG : commentaires Vorbis (approx.)'), out(m ? visible(fromLatin1(m[0]), 600) : 'non trouvés')); }
    else if (t.startsWith('MP4')) { nodes.push(...mp4Nodes(b)); }
    else nodes.push(finding('info', 'Pas d\'analyseur de métadonnées dédié à ce format. Voir Strings (onglet Fichier brut).'));
    const F = await autoScan(f); box.append(card('Métadonnées & structure', ...nodes), card('Contrôles généraux', renderFindings(F)));
  };
}

/* ====================== SPECTROGRAMME ====================== */
function tabSpec() {
  return async box => {
    const f = needFile(box); if (!f) return; let a; try { a = await getAudio(); } catch (e) { return box.append(finding('bad', 'Impossible de décoder l\'audio : ' + e.message)); }
    const chS = sel('Canal', [['M', 'Mono (moyenne)'], ['L', 'Gauche'], ['R', 'Droite'], ['D', 'Différence L−R']], 'M'), nS = sel('Taille FFT', [512, 1024, 2048, 4096, 8192], 2048), wS = sel('Largeur (px)', [1200, 2400, 4000], 2400), hS = sel('Hauteur (px)', [384, 512, 768, 1024], 512);
    const fmax = num('Fréquence max (Hz)', Math.min(Math.floor(a.sr / 2), 22050), 100, 96000, 100, 100), t0 = num('Début (s)', 0, 0, a.dur, 0.1, 80), t1 = num('Fin (s)', +a.dur.toFixed(2), 0, a.dur, 0.1, 80), rng = num('Plage dyn. (dB)', 80, 20, 200, 5, 80);
    const cm = sel('Palette', ['gray', 'inferno', 'viridis', 'hot', 'green'], 'inferno'), lg = sel('Axe fréquence', [['lin', 'Linéaire'], ['log', 'Logarithmique']], 'lin'), win = sel('Fenêtre', ['hann', 'hamming', 'rect'], 'hann'), zoom = sel('Affichage', [['fit', 'Ajusté'], ['1', 'Pixels réels'], ['2', 'Largeur ×2']], 'fit');
    const cv = h('canvas'), tip = h('div', { class: 'muted mono' }, ' '), prog = h('span', { class: 'muted' }); let sp = null;
    const wrap = h('div', { class: 'cv-scroll' }, cv);
    function paint() { if (!sp) return; cv.width = sp.W; cv.height = sp.H; cv.getContext('2d').putImageData(new ImageData(paintSpec(sp, +rng.q.value, cm.q.value), sp.W, sp.H), 0, 0); cv.style.width = zoom.q.value === 'fit' ? '100%' : sp.W * +zoom.q.value + 'px'; }
    async function run() { try { sp = await spectrogram(mixChannel(a, chS.q.value), a.sr, { N: +nS.q.value, W: +wS.q.value, H: +hS.q.value, fmax: +fmax.q.value, t0: +t0.q.value, t1: Math.min(+t1.q.value, a.dur), log: lg.q.value === 'log', win: win.q.value }, p => prog.textContent = Math.round(p * 100) + ' %'); sp.t1 = Math.min(+t1.q.value, a.dur); prog.textContent = ''; paint(); } catch (e) { prog.textContent = ''; toast(e.message); } }
    [cm, rng, zoom].forEach(x => x.q.addEventListener('input', paint));
    cv.onmousemove = e => { if (!sp) return; const r = cv.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; const t = sp.t0 + fx * (sp.t1 - sp.t0), fr = sp.log ? sp.fmin * Math.pow(sp.fmax / sp.fmin, 1 - fy) : sp.fmax * (1 - fy); tip.textContent = `t = ${t.toFixed(2)} s   f = ${fr.toFixed(0)} Hz`; };
    box.append(card('Spectrogramme', h('p', { class: 'muted' }, 'Affiche l\'énergie par fréquence au cours du temps. Du texte ou une image « dessinée » dans le spectre apparaît souvent au-dessus de 10 kHz. Essaie : FFT plus grande (netteté verticale) ou plus petite (netteté horizontale), canal L−R, plage dynamique 60–100 dB, palette grise.'),
      h('div', { class: 'row' }, chS, nS, wS, hS, fmax, t0, t1), h('div', { class: 'row' }, rng, cm, lg, win, zoom, btn('Calculer', run, 'pri'), btn('⬇ PNG', async () => sp && download('spectro.png', await canvasBlob(cv)), 'sm'), prog), tip, wrap));
    run();
  };
}

/* ====================== FORME D'ONDE & TRANSFORMATIONS ====================== */
function tabWave() {
  return async box => {
    const f = needFile(box); if (!f) return; let a; try { a = await getAudio(); } catch (e) { return box.append(finding('bad', 'Impossible de décoder l\'audio : ' + e.message)); }
    a.ch.forEach((c, k) => {
      const cv = h('canvas', { width: 1000, height: 110 }), x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1000, 110); x.fillStyle = '#2fe0a3'; const per = c.length / 1000; let pk = 0, rms = 0, dc = 0;
      for (let px = 0; px < 1000; px++) { let mn = 1, mx = -1; const s = Math.floor(px * per), e = Math.max(s + 1, Math.floor((px + 1) * per)); for (let i = s; i < e; i += Math.max(1, Math.floor((e - s) / 64))) { const v = c[i]; if (v < mn) mn = v; if (v > mx) mx = v; } x.fillRect(px, 55 - mx * 54, 1, Math.max(1, (mx - mn) * 54)); }
      for (let i = 0; i < c.length; i++) { const v = c[i]; pk = Math.max(pk, Math.abs(v)); rms += v * v; dc += v; }
      box.append(card('Canal ' + (a.ch.length > 1 ? ['gauche', 'droit'][k] || k : 'mono'), cv, h('div', {}, stat('Pic', pk.toFixed(3)), stat('RMS', Math.sqrt(rms / c.length).toFixed(4)), stat('Décalage DC', (dc / c.length).toExponential(2)))));
    });
    if (a.ch.length === 2) { const l = a.ch[0], r = a.ch[1]; let d = 0, e = 0, nz = 0; for (let i = 0; i < l.length; i++) { const df = l[i] - r[i]; d += df * df; e += l[i] * l[i] + r[i] * r[i]; if (df !== 0) nz++; } box.append(card('Stéréo', finding(nz === 0 ? 'info' : d / (e + 1e-12) < 0.01 ? 'warn' : 'info', nz === 0 ? 'Les canaux gauche et droit sont strictement identiques.' : `Différence L−R : ${(d / (e + 1e-12) * 100).toFixed(3)} % de l'énergie, ${nz} échantillons différents.`, 'Une très faible différence entre canaux peut cacher un signal : écoute/spectrogramme du canal « Différence L−R ».'))); }
    const out_ = h('div'); function play(name, chs, sr) { const w = encodeWav(chs, sr); out_.replaceChildren(h('b', {}, name), audioPlayer(w), dl(name.replace(/\W+/g, '_') + '.wav', w)); }
    const rev = x => Float32Array.from(x).reverse(); const maxd = arr => { let m = 0; for (const c of arr) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i])); return m || 1; };
    const norm = chs => { const m = maxd(chs); return chs.map(c => c.map(v => v / m * 0.95)); };
    box.append(card('Transformations (écoute + téléchargement WAV)', h('p', { class: 'muted' }, 'Pistes audio à l\'envers, ralenties/accélérées, normalisées : un message parlé inversé ou une séquence lente est classique.'),
      h('div', { class: 'row' }, btn('Inverser (reverse)', () => play('Inversé', a.ch.map(rev), a.sr)), btn('Ralentir ×0.5', () => play('Ralenti x0.5', a.ch, a.sr / 2)), btn('Ralentir ×0.25', () => play('Ralenti x0.25', a.ch, a.sr / 4)), btn('Accélérer ×2', () => play('Rapide x2', a.ch, a.sr * 2)), btn('Accélérer ×4', () => play('Rapide x4', a.ch, a.sr * 4)), btn('Normaliser (amplifier)', () => play('Normalisé', norm(a.ch), a.sr)),
        a.ch.length > 1 ? [btn('Gauche seul', () => play('Gauche', [a.ch[0]], a.sr)), btn('Droite seule', () => play('Droite', [a.ch[1]], a.sr)), btn('Différence L−R (amplifiée)', () => play('L-R', norm([mixChannel(a, 'D')]), a.sr))] : null), out_));
  };
}

/* ====================== LSB WAV ====================== */
function wavLsb(b, w, o) {
  const out = new Uint8Array(o.maxBytes), bps = w.bits >> 3; let acc = 0, nb = 0, pos = 0, skip = o.skipBits || 0; const chans = o.mode === 'all' ? Array.from({ length: w.ch }, (_, i) => i) : [o.mode];
  for (let i = 0; i < w.frames; i++) for (const c of chans) { const off = w.dataOff + i * w.frame + c * bps; for (const bt of o.bits) { const bit = (b[off + (bt >> 3)] >> (bt & 7)) & 1; if (skip > 0) { skip--; continue; } if (o.msb) acc = (acc << 1) | bit; else acc |= bit << nb; if (++nb === 8) { out[pos++] = acc; acc = 0; nb = 0; if (pos >= o.maxBytes) return out; } } }
  return out.subarray(0, pos);
}
function tabAudLSB() {
  return async box => {
    const f = needFile(box); if (!f) return; const w = parseWav(f.bytes);
    if (!w || !w.sr || w.tag !== 1 || ![8, 16, 24, 32].includes(w.bits)) return box.append(finding('warn', 'LSB sur échantillons : il faut un WAV PCM non compressé (8/16/24/32 bits).', 'Pour un MP3/OGG/FLAC converti : `ffmpeg -i in.mp3 out.wav`. Les formats avec perte détruisent les LSB ; FLAC (sans perte) fonctionne après conversion.'));
    const mode = sel('Canaux', [['all', 'Tous (entrelacés)'], ...Array.from({ length: w.ch }, (_, i) => [i, 'Canal ' + i])], 'all'), bits = txt('Bits (liste)', '0', 80), ord = sel('Assemblage', [['msb', 'MSB d\'abord'], ['lsb', 'LSB d\'abord']], 'msb'), skip = num('Sauter N bits', 0, 0, 1e9, 1, 90), max = num('Octets max', 4096, 1, 5e7, 1, 100), res = h('div'), bres = h('div');
    const getBits = () => bits.q.value.split(/[ ,;]+/).filter(x => x !== '').map(Number).filter(x => x >= 0 && x < w.bits);
    function run() { const r = wavLsb(f.bytes, w, { mode: mode.q.value === 'all' ? 'all' : +mode.q.value, bits: getBits(), msb: ord.q.value === 'msb', skipBits: +skip.q.value, maxBytes: +max.q.value }); res.replaceChildren(extractionView(r, 'audio_lsb')); }
    function brute() { const l = []; const modes = ['all', ...Array.from({ length: w.ch }, (_, i) => i)]; for (const m of modes) for (let bt = 0; bt < 4; bt++) for (const o of ['msb', 'lsb']) { const r = wavLsb(f.bytes, w, { mode: m, bits: [bt], msb: o === 'msb', maxBytes: 512 }); const sc = scoreBytes(r); if (sc > 25) l.push({ m, bt, o, sc, r }); } l.sort((x, y) => y.sc - x.sc);
      bres.replaceChildren(l.length ? table(['Score', 'Canaux', 'Bit', 'Ordre', 'Aperçu', ''], l.slice(0, 12).map(x => [x.sc.toFixed(0), '' + x.m, '' + x.bt, x.o, visible(x.r, 60), btn('Utiliser', () => { mode.q.value = x.m; bits.q.value = x.bt; ord.q.value = x.o; run(); }, 'sm')])) : finding('info', 'Aucune combinaison évidente. (Un message suivi d\'un en-tête de longueur, un décalage ou un chiffrement sont possibles.)')); }
    box.append(card('Extraction LSB des échantillons WAV', h('p', { class: 'muted' }, `${w.ch} canal(aux), ${w.bits} bits, ${w.sr} Hz, ${w.frames} échantillons → capacité 1 bit/échantillon : ${hsize(Math.floor(w.frames * w.ch / 8))}.`), h('div', { class: 'row' }, mode, bits, ord, skip, max, btn('Extraire', run, 'pri')), res), card('Recherche automatique', btn('Lancer', brute, 'pri'), bres));
    run();
  };
}

/* ====================== MORSE / DTMF / fréquence dominante ====================== */
const MORSE = { '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J', '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T', '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y', '--..': 'Z', '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4', '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9', '.-.-.-': '.', '--..--': ',', '..--..': '?', '-..-.': '/', '-.-.--': '!', '---...': ':', '-....-': '-', '.--.-.': '@', '-...-': '=', '.-.-.': '+' };
function goertzel(x, s, n, f, sr) { const w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = 0; i < n; i++) { const s0 = x[s + i] + c * s1 - s2; s2 = s1; s1 = s0; } return s1 * s1 + s2 * s2 - c * s1 * s2; }
function dominantFreq(x, sr, s, N = 8192) { const fft = makeFFT(N), re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) { re[i] = (x[s + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1))); } fft(re, im); let bi = 1, bm = 0; for (let i = 1; i < N / 2; i++) { const m = re[i] * re[i] + im[i] * im[i]; if (m > bm) { bm = m; bi = i; } } return { f: bi * sr / N, m: bm }; }
function tabMorse() {
  return async box => {
    const f = needFile(box); if (!f) return; let a; try { a = await getAudio(); } catch (e) { return box.append(finding('bad', 'Impossible de décoder l\'audio : ' + e.message)); }
    const x = mixChannel(a, 'M'), sr = a.sr;
    // Morse
    const tf = num('Fréquence du bip (Hz, 0 = auto)', 0, 0, 20000, 1, 110), th = num('Seuil (% du max)', 40, 5, 95, 1, 80), un = num('Unité points (ms, 0 = auto)', 0, 0, 2000, 1, 100), mres = h('div');
    function morse() {
      let freq = +tf.q.value; if (!freq) { let best = { m: 0, f: 600 }; for (let s = 0; s + 8192 < x.length; s += Math.floor(x.length / 40) + 1) { const d = dominantFreq(x, sr, s); if (d.m > best.m) best = d; } freq = best.f; }
      const win = Math.max(32, Math.floor(sr * 0.005)), env = []; for (let s = 0; s + win <= x.length; s += win) env.push(Math.sqrt(goertzel(x, s, win, freq, sr)) / win);
      const mx = Math.max(...env), T = mx * +th.q.value / 100, on = env.map(v => v > T); const runs = []; let cur = on[0], len = 0; for (const v of on) { if (v === cur) len++; else { runs.push([cur, len * win / sr * 1000]); cur = v; len = 1; } } runs.push([cur, len * win / sr * 1000]);
      if (runs[0][0] === false) runs.shift(); if (runs.length && runs[runs.length - 1][0] === false) runs.pop();
      const ons = runs.filter(r => r[0]).map(r => r[1]).filter(d => d > 15).sort((p, q) => p - q); if (!ons.length) return mres.replaceChildren(finding('warn', 'Aucun bip détecté. Change la fréquence/le seuil.'));
      let unit = +un.q.value || (() => { const m = ons[0]; const sm = ons.filter(d => d < m * 1.6); return sm.reduce((p, q) => p + q, 0) / sm.length; })();
      let m = '', letters = [], curL = ''; for (const [o, d] of runs) { if (o) { if (d < 15) continue; curL += d < unit * 2 ? '.' : '-'; } else { if (d >= unit * 5) { letters.push(curL); letters.push('/'); curL = ''; } else if (d >= unit * 2) { letters.push(curL); curL = ''; } } } letters.push(curL);
      const morseS = letters.filter(x => x !== '' || false).join(' '), text = letters.map(l => l === '/' ? ' ' : l === '' ? '' : (MORSE[l] || '?')).join('');
      mres.replaceChildren(h('p', { class: 'muted' }, `Fréquence ≈ ${freq.toFixed(0)} Hz · unité ≈ ${unit.toFixed(0)} ms · ${runs.filter(r => r[0]).length} bips`), h('b', {}, 'Morse'), out(morseS), h('b', {}, 'Texte'), out(text));
    }
    box.append(card('Décodeur Morse (audio)', h('p', { class: 'muted' }, 'Détecte les bips (filtre autour de la fréquence dominante), mesure les durées et décode. Si le résultat est faux, ajuste le seuil ou l\'unité.'), h('div', { class: 'row' }, tf, th, un, btn('Décoder', morse, 'pri')), mres));
    // DTMF
    const LOW = [697, 770, 852, 941], HIGH = [1209, 1336, 1477, 1633], KEYS = ['123A', '456B', '789C', '*0#D'], dres = h('div');
    function dtmf() {
      const win = Math.floor(sr * 0.04), hop = Math.floor(sr * 0.02), seq = []; let res = [];
      for (let s = 0; s + win <= x.length; s += hop) { const lo = LOW.map(fq => goertzel(x, s, win, fq, sr)), hi = HIGH.map(fq => goertzel(x, s, win, fq, sr)); const li = lo.indexOf(Math.max(...lo)), hi_ = hi.indexOf(Math.max(...hi)); const l2 = [...lo].sort((p, q) => q - p)[1], h2 = [...hi].sort((p, q) => q - p)[1]; let E = 0; for (let i = 0; i < win; i++) E += x[s + i] * x[s + i]; const ok = E > 1e-5 && lo[li] > 8 * l2 && hi[hi_] > 8 * h2 && (lo[li] + hi[hi_]) / (win * E) > 0.3; seq.push(ok ? KEYS[li][hi_] : null); }
      let cur = null, n = 0; for (const k of [...seq, null]) { if (k === cur) n++; else { if (cur && n >= 2) res.push(cur); cur = k; n = 1; } }
      dres.replaceChildren(res.length ? [h('p', {}, res.length + ' touche(s) détectée(s)'), out(res.join(''))] : finding('info', 'Aucune tonalité DTMF détectée.', 'Si le son est bruité, essaie multimon-ng (voir Guide).'));
    }
    box.append(card('Décodeur DTMF (touches de téléphone)', btn('Décoder', dtmf, 'pri'), dres));
    // fréquences dominantes
    const fres = h('div');
    function tl() {
      const N = 4096, hop = Math.floor(sr * 0.05), rows = []; const max = Math.min(x.length - N, Math.floor(sr * 180)); let prev = null, gl = 0;
      for (let s = 0; s < max; s += hop) { const d = dominantFreq(x, sr, s, N); const rms = Math.sqrt(d.m); const t = s / sr; if (d.m < 1e-3) { if (prev) { rows.push(prev); prev = null; } continue; } if (prev && Math.abs(d.f - prev.f) < prev.f * 0.04 + 25) { prev.e = t; prev.f = (prev.f * prev.n + d.f) / (prev.n + 1); prev.n++; } else { if (prev) rows.push(prev); prev = { s: t, e: t, f: d.f, n: 1 }; } }
      if (prev) rows.push(prev);
      fres.replaceChildren(h('p', { class: 'muted' }, 'Segments de fréquence dominante stable. Deux fréquences alternées = FSK/binaire (ex. 1200/2200 Hz). Une suite de tons = notes musicales, DTMF, code…'), out(rows.slice(0, 600).map(r => `${r.s.toFixed(2)}–${(r.e + 0.05).toFixed(2)} s : ${r.f.toFixed(0)} Hz`).join('\n') || 'aucun'));
    }
    box.append(card('Fréquence dominante dans le temps', btn('Analyser (≤ 3 min)', tl, 'pri'), fres));
  };
}

/* ====================== CACHER (LSB WAV) ====================== */
function tabAudHide() {
  return async box => {
    const f = needFile(box); if (!f) return; let w = parseWav(f.bytes), srcBytes = f.bytes, note = '';
    if (!w || !w.sr || w.tag !== 1 || w.bits !== 16) { try { const a = await getAudio(); srcBytes = encodeWav(a.ch, a.sr); w = parseWav(srcBytes); note = 'Le fichier source a été converti en WAV PCM 16 bits (' + a.sr + ' Hz).'; } catch (e) { return box.append(finding('bad', 'Audio illisible.')); } }
    const secret = textarea('', 4, 'Message secret…'); let secFile = null; const fi = h('input', { type: 'file', onchange: () => secFile = fi.files[0] }), k = sel('Bits par échantillon', [1, 2], 1), res = h('div'), hdr = chk('En-tête longueur 32 bits', true);
    async function hide() { let pl = secFile ? new Uint8Array(await secFile.arrayBuffer()) : enc.encode(secret.value); if (!pl.length) return toast('Message vide'); if (hdr.q.checked) { const hh = new Uint8Array(4); new DataView(hh.buffer).setUint32(0, pl.length); pl = concat([hh, pl]); }
      const kb = +k.q.value, cap = w.frames * w.ch * kb; if (pl.length * 8 > cap) return res.replaceChildren(finding('bad', 'Trop grand pour cette piste (capacité ' + hsize(cap / 8) + ').'));
      const o = Uint8Array.from(srcBytes); let bi = 0; const tb = pl.length * 8; for (let i = 0; i < w.frames * w.ch && bi < tb; i++) { const off = w.dataOff + i * 2; for (let bt = kb - 1; bt >= 0 && bi < tb; bt--) { const bit = (pl[bi >> 3] >> (7 - (bi & 7))) & 1; o[off] = (o[off] & ~(1 << bt)) | (bit << bt); bi++; } }
      res.replaceChildren(finding('ok', 'Message caché dans le LSB (' + pl.length + ' octets).'), audioPlayer(o), dl('stego.wav', o), h('p', { class: 'muted' }, `Pour l'extraire : onglet « LSB WAV », bits ${Array.from({ length: kb }, (_, i) => kb - 1 - i).join(',')}, MSB d'abord (les 4 premiers octets = longueur).`)); }
    box.append(card('Cacher dans un WAV (LSB)', note ? h('p', { class: 'muted' }, note) : null, h('p', { class: 'muted' }, `Capacité : ${hsize(Math.floor(w.frames * w.ch / 8))} (1 bit/échantillon). Le bruit ajouté est inaudible. Ne jamais ré-encoder en MP3 ensuite.`), secret, h('div', { class: 'row' }, field('…ou un fichier', fi)), h('div', { class: 'row' }, k, hdr, btn('Cacher', hide, 'pri')), res));
  };
}
