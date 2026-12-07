/* ====================== OUTILS GÉNÉRIQUES (tous fichiers) ====================== */
const EXTRA_TRIAGE = {}; // kind -> async (box, file)

function tabTriage(kind) {
  return async box => {
    const f = needFile(box); if (!f) return;
    const hashes = h('div', { class: 'muted' }, 'calcul des empreintes…');
    box.append(card('Fichier', kv([['Nom', f.name], ['Taille', hsize(f.size) + ' (' + f.size + ' octets)'], ['Type détecté', f.info.name], ['Octets magiques', hex(f.bytes.subarray(0, 16))], ['Début (ASCII)', visible(f.bytes.subarray(0, 32))], ['Empreintes', hashes]])));
    (async () => { const [a, b, c] = await Promise.all([shaHex('SHA-1', f.bytes), shaHex('SHA-256', f.bytes), shaHex('SHA-512', f.bytes)]); hashes.replaceWith(h('div', { class: 'mono', style: { wordBreak: 'break-all' } }, 'MD5     ' + md5(f.bytes), h('br'), 'SHA-1   ' + a, h('br'), 'SHA-256 ' + b, h('br'), 'SHA-512 ' + c.slice(0, 64) + '…')); })();
    const ft = h('div', {}, 'analyse…'); box.append(card('Analyse automatique — ce qui cloche', ft));
    const F = await autoScan(f); ft.replaceWith(h('div', {}, renderFindings(F)));
    if (EXTRA_TRIAGE[kind]) await EXTRA_TRIAGE[kind](box, f);
    const k = catForKind(f.info.kind);
    if (k !== kind) box.append(finding('info', `Ce fichier ressemble plutôt à : ${CATS.find(c => c.id === k).title}.`, ''), btn('Aller à ' + CATS.find(c => c.id === k).title, () => go(k + '/triage'), 'pri'));
  };
}

/* ---------- Hex ---------- */
function tabHex() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes; let off = 0; const PAGE = 512;
    const view = h('div', { class: 'hexv' }), info = h('span', { class: 'muted' });
    const goto = h('input', { type: 'text', value: '0x0', style: { width: '110px' } });
    const q = h('input', { type: 'text', placeholder: 'ex: 50 4b 03 04 ou texte', style: { width: '220px' } });
    const mode = h('select', {}, h('option', { value: 'hex' }, 'hex'), h('option', { value: 'txt' }, 'texte ASCII'), h('option', { value: 'u16' }, 'texte UTF-16LE'));
    function draw() { off = Math.max(0, Math.min(off, Math.max(0, b.length - 1))); off -= off % 16; view.textContent = hexdump(b, off, PAGE); info.textContent = `offset ${off} (0x${off.toString(16)}) / ${b.length}`; goto.value = '0x' + off.toString(16); }
    const parseOff = s => s.trim().toLowerCase().startsWith('0x') ? parseInt(s, 16) : parseInt(s, 10);
    function find(from) {
      let pat; const v = q.value; if (!v) return;
      if (mode.value === 'hex') { const m = v.replace(/0x|\s|,/gi, '').match(/.{2}/g); if (!m) return; pat = m.map(x => parseInt(x, 16)); }
      else if (mode.value === 'txt') pat = Array.from(v, c => c.charCodeAt(0) & 255); else pat = Array.from(v).flatMap(c => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]);
      for (let i = from; i <= b.length - pat.length; i++) { let ok = true; for (let j = 0; j < pat.length; j++) if (b[i + j] !== pat[j]) { ok = false; break; } if (ok) { off = i; draw(); toast('Trouvé à 0x' + i.toString(16)); return; } }
      toast('Introuvable');
    }
    box.append(card('Éditeur hexadécimal', h('div', { class: 'row' },
      btn('⏮', () => { off = 0; draw(); }), btn('◀', () => { off -= PAGE; draw(); }), btn('▶', () => { off += PAGE; draw(); }), btn('⏭', () => { off = b.length - PAGE; draw(); }),
      field('Aller à (0x… ou décimal)', goto), btn('Aller', () => { off = parseOff(goto.value) || 0; draw(); }), info),
      h('div', { class: 'row' }, field('Chercher', q), field('Mode', mode), btn('Suivant', () => find(off + 1)), btn('Depuis le début', () => find(0))), view));
    draw();
  };
}

/* ---------- Strings ---------- */
function tabStrings() {
  return async box => {
    const f = needFile(box); if (!f) return;
    const min = num('Longueur min', 6, 3, 100), encs = sel('Encodage', [['a', 'ASCII'], ['u', 'UTF-16LE'], ['b', 'Les deux']], 'a'), flt = txt('Filtre (regex)', '', 180, 'flag|pass|http'), res = h('div');
    function run() {
      const n = +min.q.value; const s = latin1(f.bytes.subarray(0, Math.min(f.size, 30e6))); const rows = [];
      if (encs.q.value !== 'u') { const re = new RegExp('[\\x20-\\x7e\\t]{' + n + ',}', 'g'); let m; while ((m = re.exec(s))) rows.push([m.index, 'A', m[0]]); }
      if (encs.q.value !== 'a') { const re = new RegExp('(?:[\\x20-\\x7e]\\x00){' + n + ',}', 'g'); let m; while ((m = re.exec(s))) rows.push([m.index, 'W', m[0].replace(/\x00/g, '')]); }
      rows.sort((a, b) => a[0] - b[0]);
      let fr = rows; if (flt.q.value) { try { const r = new RegExp(flt.q.value, 'i'); fr = rows.filter(x => r.test(x[2])); } catch (e) { } }
      res.replaceChildren(h('p', { class: 'muted' }, `${fr.length} chaînes (${rows.length} au total)` + (fr.length > 3000 ? ' — 3000 premières affichées' : '')),
        out(fr.slice(0, 3000).map(x => '0x' + x[0].toString(16).padStart(8, '0') + ' ' + x[1] + ' ' + x[2]).join('\n')));
    }
    box.append(card('Chaînes de caractères (strings)', h('div', { class: 'row' }, min, encs, flt, btn('Extraire', run, 'pri')), res)); run();
  };
}

/* ---------- Signatures / carving ---------- */
function carve(b, off) { const sub = b.subarray(off); const e = logicalEnd(sub); return e && e > 0 ? sub.subarray(0, e) : sub; }
function tabSigs() {
  return async box => {
    const f = needFile(box); if (!f) return; const res = h('div'); const weak = chk('Inclure signatures faibles (BMP, MZ, zlib, MP3 frame…)', false);
    function run() {
      const l = scanSigs(f.bytes, weak.q.checked);
      const tg = f.bytes.length > 262 && sigMatch(f.bytes, SIGS.find(s => s.n === 'TAR'), 0); if (tg) l.unshift({ off: 0, sig: SIGS.find(s => s.n === 'TAR') });
      res.replaceChildren(h('p', { class: 'muted' }, l.length + ' signature(s). Un fichier normal n\'en a qu\'une, à l\'offset 0.'),
        table(['Offset', 'Hex', 'Type', 'Taille estimée', 'Actions'], l.map(x => {
          const c = carve(f.bytes, x.off);
          return ['' + x.off, '0x' + x.off.toString(16), x.sig.n, hsize(c.length), h('span', {}, dl((f.name.replace(/\.[^.]*$/, '') + '_' + x.off.toString(16) + '.' + x.sig.ext), c, '⬇ Extraire'), ' ', btn('Analyser ici', () => { setFileBytes(c, 'carved_' + x.off.toString(16) + '.' + x.sig.ext); go(catForKind(FILE.cur.info.kind) + '/triage'); }, 'sm'))];
        })));
    }
    box.append(card('Signatures internes (équivalent binwalk / foremost)', h('p', { class: 'muted' }, 'Cherche des en-têtes de fichiers connus à n\'importe quel offset : archive collée à la fin d\'une image, PNG dans un PDF, etc.'), h('div', { class: 'row' }, weak, btn('Scanner', run, 'pri')), res));
    run();
    const end = logicalEnd(f.bytes);
    if (end != null && end < f.size) box.append(card('Données après la fin logique', h('p', {}, `Le fichier devrait finir à ${end} mais fait ${f.size} octets.`), dl('trailing.bin', f.bytes.subarray(end), '⬇ Extraire les ' + (f.size - end) + ' octets en trop'), out(hexdump(f.bytes, end, 256))));
  };
}

/* ---------- Entropie / histogramme / octets→image ---------- */
function tabEntropy() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes;
    const bs = sel('Taille de bloc', [256, 512, 1024, 4096, 16384], 1024), cv = h('canvas', { width: 1000, height: 220 }), info = h('div');
    function draw() {
      const B = +bs.q.value, n = Math.ceil(b.length / B), ctx = cv.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1000, 220);
      const vals = []; for (let i = 0; i < n; i++) vals.push(entropy(b, i * B, Math.min(b.length, (i + 1) * B)));
      const w = 1000 / Math.max(n, 1);
      vals.forEach((v, i) => { ctx.fillStyle = v > 7.5 ? '#ff5d6c' : v > 6 ? '#ffb84a' : v > 3 ? '#4aa8ff' : '#2fe0a3'; const hh = v / 8 * 200; ctx.fillRect(i * w, 210 - hh, Math.max(1, w - .5), hh); });
      ctx.fillStyle = '#7f93ad'; ctx.font = '10px monospace'; ctx.fillText('8 bits', 2, 12); ctx.fillText('0', 2, 218);
      const runs = []; let cur = null;
      vals.forEach((v, i) => { const t = v > 7.5 ? 'haute' : v < 1 ? 'très basse' : 'moyenne'; if (!cur || cur.t !== t) { cur = { t, s: i, e: i }; runs.push(cur); } cur.e = i; });
      info.replaceChildren(h('p', { class: 'muted' }, 'Vert : structuré/texte · bleu : données · orange/rouge : compressé/chiffré (~8). Une zone à haute entropie dans un fichier supposé simple (fin d\'image, milieu de WAV) = données cachées/chiffrées.'),
        table(['Zone', 'Début', 'Fin', 'Taille', 'Entropie'], runs.filter(r => r.t !== 'moyenne' && (r.e - r.s + 1) * B >= 2 * B).slice(0, 40).map(r => [r.t, '0x' + (r.s * B).toString(16), '0x' + Math.min(b.length, (r.e + 1) * B).toString(16), hsize(Math.min(b.length, (r.e + 1) * B) - r.s * B), (vals.slice(r.s, r.e + 1).reduce((a, x) => a + x, 0) / (r.e - r.s + 1)).toFixed(2)])));
    }
    bs.q.onchange = draw;
    box.append(card('Entropie par bloc', h('div', { class: 'row' }, bs), cv, info)); draw();
    // histogramme
    const hc = h('canvas', { width: 1000, height: 120 }), cnt = new Uint32Array(256); for (let i = 0; i < b.length; i++) cnt[b[i]]++;
    const mx = Math.max(...cnt), x = hc.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1000, 120); for (let i = 0; i < 256; i++) { x.fillStyle = i >= 32 && i < 127 ? '#2fe0a3' : i === 0 ? '#ff5d6c' : '#4aa8ff'; const hh = cnt[i] / mx * 110; x.fillRect(i * 3.9, 118 - hh, 3, hh); }
    box.append(card('Histogramme des octets', hc, h('p', { class: 'muted' }, 'Vert = ASCII imprimable, rouge = 0x00. Un histogramme plat = chiffré/compressé. Pics sur peu de valeurs = encodage maison (ex. que 2 valeurs → binaire caché).')));
    // octets -> image
    const wI = num('Largeur (px)', 256, 1, 8192, 1, 90), mI = sel('Mode', [['g', '1 octet = 1 pixel gris'], ['b', '1 bit = 1 pixel (noir/blanc)'], ['c', '3 octets = 1 pixel RGB']], 'g'), oI = num('Décalage (octets)', 0, 0, b.length, 1, 100), ct = h('div');
    function img() {
      const W = +wI.q.value | 0 || 1, mode = mI.q.value, o = +oI.q.value | 0; let H, d;
      if (mode === 'g') { H = Math.min(4000, Math.ceil((b.length - o) / W)); d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const v = b[o + i] ?? 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } }
      else if (mode === 'b') { H = Math.min(4000, Math.ceil((b.length - o) * 8 / W)); d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const by = b[o + (i >> 3)] ?? 0, v = (by >> (7 - (i & 7))) & 1 ? 255 : 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } }
      else { H = Math.min(4000, Math.ceil((b.length - o) / 3 / W)); d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { d[i * 4] = b[o + i * 3] ?? 0; d[i * 4 + 1] = b[o + i * 3 + 1] ?? 0; d[i * 4 + 2] = b[o + i * 3 + 2] ?? 0; d[i * 4 + 3] = 255; } }
      const c = canvasOf({ w: W, h: H, data: d }); c.className = 'px'; ct.replaceChildren(c);
    }
    box.append(card('Visualiser les octets comme une image', h('p', { class: 'muted' }, 'Fais varier la largeur : un QR code, du texte ou un bitmap caché apparaît quand la largeur est la bonne (mode « bits » utile pour du texte binaire 0/1).'), h('div', { class: 'row' }, wI, mI, oI, btn('Afficher', img, 'pri')), ct));
  };
}

/* ---------- XOR ---------- */
function tabXor() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes; const res = h('div');
    const lim = num('Octets analysés', Math.min(b.length, 65536), 16, b.length, 1, 110), off = num('Décalage', 0, 0, b.length, 1, 90);
    const key = txt('Clé (texte ou 0xHEX)', '', 200, 'ex: key ou 0x4142');
    const words = ['the ', ' the', 'flag', 'ctf', 'pass', 'secret', 'http', 'and ', 'ing ', 'est ', 'les ', 'que ', 'key'];
    function score(x) { let s = printable(x) * 100; const t = latin1(x).toLowerCase(); for (const w of words) if (t.includes(w)) s += 12; const sg = sigAt(x); if (sg) s += 80; return s; }
    function brute() {
      const o = +off.q.value, n = +lim.q.value, src = b.subarray(o, o + n), r = [];
      for (let k = 0; k < 256; k++) { const x = new Uint8Array(src.length); for (let i = 0; i < x.length; i++) x[i] = src[i] ^ k; r.push([k, score(x), x]); }
      r.sort((a, c) => c[1] - a[1]);
      res.replaceChildren(table(['Clé', 'Score', 'Aperçu', ''], r.slice(0, 12).map(([k, s, x]) => ['0x' + hex2(k) + ' (' + k + ')', s.toFixed(0), visible(x, 70), dl('xor_' + hex2(k) + '.bin', (() => { const y = new Uint8Array(b.length); for (let i = 0; i < y.length; i++) y[i] = b[i] ^ k; return y; })(), '⬇ fichier entier'),])));
    }
    function parseKey(s) { if (/^0x[0-9a-f]+$/i.test(s)) return Uint8Array.from(s.slice(2).match(/.{1,2}/g).map(x => parseInt(x, 16))); return enc.encode(s); }
    function apply() {
      const k = parseKey(key.q.value); if (!k.length) return toast('Clé vide'); const y = new Uint8Array(b.length); for (let i = 0; i < y.length; i++) y[i] = b[i] ^ k[i % k.length];
      res.replaceChildren(h('p', {}, 'Résultat — ' + (sigAt(y) ? 'signature : ' + sigAt(y).n : 'aucune signature détectée')), out(hexdump(y, 0, 256)), dl('xor_out.bin', y), ' ', btn('Analyser ce résultat', () => { setFileBytes(y, 'xor_out.bin'); go(catForKind(FILE.cur.info.kind) + '/triage'); }, 'sm'));
    }
    box.append(card('XOR', h('p', { class: 'muted' }, 'Beaucoup de CTF cachent un fichier en le XORant avec 1 octet ou un mot. Force brute sur 1 octet (score : texte lisible + signatures connues), ou applique une clé répétée.'),
      h('div', { class: 'row' }, off, lim, btn('Force brute 1 octet', brute, 'pri')), h('div', { class: 'row' }, key, btn('Appliquer la clé', apply)), res));
  };
}

/* ====================== ZIP / RIFF ====================== */
function parseZip(b) {
  const n = b.length; let eocd = -1;
  for (let i = n - 22; i >= Math.max(0, n - 65557); i--) if (b[i] === 0x50 && b[i + 1] === 0x4B && b[i + 2] === 5 && b[i + 3] === 6) { eocd = i; break; }
  const z = { entries: [], eocd, comment: '', prefix: 0, suffix: 0, gaps: [] };
  if (eocd < 0) return z;
  const cnt = u16(b, eocd + 10), cdSize = u32(b, eocd + 12), cdOff = u32(b, eocd + 16), cl = u16(b, eocd + 20);
  z.comment = latin1(b, eocd + 22, Math.min(n, eocd + 22 + cl)); z.suffix = n - (eocd + 22 + cl); z.cdOff = cdOff; z.cdSize = cdSize;
  let adj = eocd - cdSize - cdOff; if (adj < 0 || !(b[cdOff + adj] === 0x50)) adj = 0; // décalage si données avant l'archive
  let p = cdOff + adj;
  for (let i = 0; i < cnt && p + 46 <= n; i++) {
    if (u32(b, p) !== 0x02014b50) break;
    const nl = u16(b, p + 28), el = u16(b, p + 30), cm = u16(b, p + 32);
    const e = { flags: u16(b, p + 8), method: u16(b, p + 10), crc: u32(b, p + 16), csize: u32(b, p + 20), usize: u32(b, p + 24), lho: u32(b, p + 42) + adj, name: latin1(b, p + 46, p + 46 + nl), extra: b.subarray(p + 46 + nl, p + 46 + nl + el), comment: latin1(b, p + 46 + nl + el, p + 46 + nl + el + cm) };
    if (e.flags & 0x800) e.name = bytesToStr(b.subarray(p + 46, p + 46 + nl));
    z.entries.push(e); p += 46 + nl + el + cm;
  }
  z.entries.forEach(e => { if (u32(b, e.lho) === 0x04034b50) e.dataOff = e.lho + 30 + u16(b, e.lho + 26) + u16(b, e.lho + 28); });
  const sorted = z.entries.filter(e => e.dataOff != null).sort((a, c) => a.lho - c.lho);
  z.prefix = sorted.length ? sorted[0].lho : 0; let cur = sorted.length ? sorted[0].lho : 0;
  for (const e of sorted) { if (e.lho > cur + 16) z.gaps.push({ off: cur, len: e.lho - cur }); cur = Math.max(cur, e.dataOff + e.csize + ((e.flags & 8) ? 16 : 0)); }
  const cds = cdOff + adj; if (cds > cur + 16 && sorted.length) z.gaps.push({ off: cur, len: cds - cur });
  return z;
}
async function zipExtract(b, e) {
  if (e.dataOff == null) return null; if (e.flags & 1) return null;
  const raw = b.subarray(e.dataOff, e.dataOff + e.csize);
  if (e.method === 0) return raw; if (e.method === 8) return await inflate(raw, 'deflate-raw'); return null;
}
function parseRIFF(b) {
  const ch = []; let p = 12; const n = Math.min(b.length, u32(b, 4) + 8);
  while (p + 8 <= b.length) {
    const id = latin1(b, p, p + 4), sz = u32(b, p + 4); ch.push({ id, off: p, size: sz, data: p + 8, form: id === 'LIST' ? latin1(b, p + 8, p + 12) : '' });
    p += 8 + sz + (sz & 1); if (p >= n + 8 && id !== 'data') break;
  }
  return { chunks: ch, form: latin1(b, 8, 12), declared: u32(b, 4) + 8, length: b.length };
}

/* ====================== TAB: ZIP (utilisable aussi pour Office) ====================== */
function zipUI(box, f, onOpen) {
  const z = parseZip(f.bytes);
  if (z.eocd < 0) { box.append(finding('bad', 'Aucune fin d\'archive ZIP (EOCD) trouvée : archive corrompue ou tronquée.', 'Essaie `zip -FF in.zip --out fixed.zip` ou `7z x`.')); return; }
  const F = [];
  if (z.prefix > 0) F.push(['bad', `${z.prefix} octets AVANT le premier fichier de l'archive (un autre fichier a été préfixé : polyglotte ?).`]);
  if (z.suffix > 0) F.push(['bad', `${z.suffix} octets APRÈS la fin de l'archive.`]);
  if (z.comment) F.push(['warn', 'Commentaire d\'archive : ' + z.comment.slice(0, 200)]);
  if (z.gaps.length) F.push(['warn', 'Trous entre les entrées (données cachées ?) : ' + z.gaps.map(g => `0x${g.off.toString(16)} (+${g.len})`).join(', ')]);
  if (z.entries.some(e => e.flags & 1)) F.push(['warn', 'Entrées chiffrées (mot de passe requis).', 'Voir l\'onglet Guide : zip2john + john, fcrackzip, bkcrack (known-plaintext).']);
  if (z.entries.some(e => e.comment)) F.push(['warn', 'Certaines entrées ont un commentaire.']);
  if (F.length) box.append(card('Anomalies', renderFindings(F)));
  const prev = h('div');
  box.append(card(`Contenu (${z.entries.length} entrées)`, table(['Nom', 'Méthode', 'Taille', 'Compressé', 'CRC32', 'Chiffré', 'Actions'], z.entries.map(e => [e.name + (e.comment ? '  💬' + e.comment : ''), e.method === 0 ? 'stocké' : e.method === 8 ? 'deflate' : 'méthode ' + e.method, '' + e.usize, '' + e.csize, e.crc.toString(16).padStart(8, '0'), e.flags & 1 ? 'oui' : '',
    h('span', {}, btn('Voir', async () => { const d = await zipExtract(f.bytes, e); if (!d) return prev.replaceChildren(finding('warn', 'Impossible à extraire (chiffré/méthode inconnue).')); const sg = sigAt(d); prev.replaceChildren(h('b', {}, e.name + ' — ' + (sg ? sg.n : printable(d) > .9 ? 'texte' : 'binaire')), out(printable(d.subarray(0, 4000)) > .9 ? bytesToStr(d.subarray(0, 20000)) : hexdump(d, 0, 512)), dl(e.name.split('/').pop() || 'entry', d), ' ', btn('Analyser', () => { setFileBytes(d, e.name.split('/').pop()); go(catForKind(FILE.cur.info.kind) + '/triage'); }, 'sm')); }, 'sm'))])), prev));
  if (onOpen) onOpen(z);
  return z;
}
function tabZip() { return async box => { const f = needFile(box); if (!f) return; zipUI(box, f); }; }
