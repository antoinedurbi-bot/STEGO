/* ====================== TEXTE ====================== */
window.TEXTBUF = '';
function textBox(rows = 8, ph = 'Colle le texte ici (ou charge un fichier texte)…') {
  const t = textarea(window.TEXTBUF, rows, ph); t.addEventListener('input', () => window.TEXTBUF = t.value);
  const fi = h('input', { type: 'file', style: { display: 'none' }, onchange: async () => { if (fi.files[0]) { t.value = bytesToStr(new Uint8Array(await fi.files[0].arrayBuffer())); window.TEXTBUF = t.value; t.dispatchEvent(new Event('input')); } } });
  const bar = h('div', { class: 'row' }, btn('📂 Charger un fichier texte', () => fi.click(), 'sm'), FILE.cur && FILE.cur.info.kind === 'text' ? btn('Utiliser le fichier courant', () => { t.value = bytesToStr(FILE.cur.bytes); window.TEXTBUF = t.value; t.dispatchEvent(new Event('input')); }, 'sm') : null, btn('Effacer', () => { t.value = ''; window.TEXTBUF = ''; t.dispatchEvent(new Event('input')); }, 'sm'), fi);
  if (FILE.cur && FILE.cur.info.kind === 'text' && !window.TEXTBUF) { t.value = bytesToStr(FILE.cur.bytes); window.TEXTBUF = t.value; }
  const w = h('div', {}, t, bar); w.t = t; return w;
}
const cp = s => Array.from(s);

/* ---------- caractères invisibles ---------- */
const INVIS = { 0x200B: 'ZWSP espace sans chasse', 0x200C: 'ZWNJ', 0x200D: 'ZWJ', 0x2060: 'Word Joiner', 0xFEFF: 'BOM / ZWNBSP', 0x180E: 'Séparateur mongol', 0x00AD: 'Trait d\'union conditionnel', 0x034F: 'Combining Grapheme Joiner', 0x200E: 'LRM', 0x200F: 'RLM', 0x202A: 'LRE', 0x202B: 'RLE', 0x202C: 'PDF', 0x202D: 'LRO', 0x202E: 'RLO', 0x2061: 'Function app.', 0x2062: 'Invisible ×', 0x2063: 'Invisible ,', 0x2064: 'Invisible +', 0x115F: 'Hangul filler', 0x1160: 'Hangul filler', 0x3164: 'Hangul filler', 0xFFA0: 'Hangul half filler', 0x2800: 'Braille vide', 0x17B4: 'Khmer inh.', 0x17B5: 'Khmer inh.', 0x00A0: 'NBSP', 0x2002: 'EN SPACE', 0x2003: 'EM SPACE', 0x2009: 'THIN SPACE', 0x200A: 'HAIR SPACE', 0x202F: 'NNBSP', 0x205F: 'MMSP', 0x3000: 'Espace idéographique', 0x2000: 'EN QUAD', 0x2001: 'EM QUAD', 0x2004: '1/3 EM', 0x2005: '1/4 EM', 0x2006: '1/6 EM', 0x2007: 'FIGURE SP', 0x2008: 'PUNCT SP', 0x2028: 'Séparateur de ligne', 0x2029: 'Séparateur de paragraphe', 0x2066: 'LRI', 0x2067: 'RLI', 0x2068: 'FSI', 0x2069: 'PDI' };
const isTag = c => c >= 0xE0000 && c <= 0xE007F, isVS = c => (c >= 0xFE00 && c <= 0xFE0F) || (c >= 0xE0100 && c <= 0xE01EF);
const isInvis = c => c in INVIS || isTag(c) || isVS(c);
const hexcp = c => 'U+' + c.toString(16).toUpperCase().padStart(4, '0');
function scriptOf(ch) { for (const s of ['Latin', 'Cyrillic', 'Greek', 'Armenian', 'Hebrew', 'Arabic', 'Han', 'Hiragana', 'Katakana', 'Hangul', 'Thai', 'Devanagari']) if (new RegExp('\\p{Script=' + s + '}', 'u').test(ch)) return s; return ''; }

function tabTextInspect() {
  return async box => {
    const tb = textBox(8), res = h('div');
    function run() {
      const s = tb.t.value, chars = cp(s), hist = new Map(); let nonAscii = 0, invis = 0, tags = 0, vs = 0;
      for (const ch of chars) { const c = ch.codePointAt(0); if (c > 127) { nonAscii++; hist.set(c, (hist.get(c) || 0) + 1); } if (isInvis(c) && c !== 0x00A0) invis++; if (isTag(c)) tags++; if (isVS(c)) vs++; }
      const lines = s.split(/\r?\n/), nodes = [];
      nodes.push(h('div', {}, stat('Caractères', chars.length), stat('Octets UTF-8', enc.encode(s).length), stat('Lignes', lines.length), stat('Non-ASCII', nonAscii), stat('Invisibles', invis)));
      const F = [];
      if (invis) F.push(['bad', `${invis} caractère(s) invisible(s)/espaces spéciaux détecté(s).`, 'Onglet « Invisibles » pour les décoder.']);
      if (tags) F.push(['bad', `${tags} caractère(s) « Tag » Unicode (U+E00xx) : ASCII invisible caché — décodage immédiat dans « Invisibles ».`]);
      if (vs > 0) F.push(['bad', `${vs} sélecteur(s) de variation : peuvent encoder des octets derrière un emoji/caractère.`]);
      const scripts = new Map(); for (const ch of chars) { const sc = scriptOf(ch); if (sc) scripts.set(sc, (scripts.get(sc) || 0) + 1); }
      if (scripts.has('Latin') && (scripts.has('Cyrillic') || scripts.has('Greek'))) F.push(['bad', 'Mélange Latin + Cyrillique/Grec : homoglyphes probables.', 'Onglet « Homoglyphes ».']);
      const trailing = lines.filter(l => /[ \t]+$/.test(l)).length; if (trailing) F.push(['warn', `${trailing} ligne(s) avec espaces/tabulations en fin de ligne : stégano whitespace (SNOW) ?`, 'Onglet « Espaces / casse ».']);
      if (/ {2,}/.test(s)) F.push(['info', 'Doubles espaces entre les mots : peut encoder des bits.']);
      if (/[̀-ͯ]{2,}/.test(s)) F.push(['warn', 'Empilements d\'accents combinants (Zalgo) : le nombre de marques peut encoder des données.']);
      const nospace = s.replace(/\s/g, ''); if (/^[01]+$/.test(nospace) && nospace.length >= 8) F.push(['warn', 'Binaire (0/1) détecté.', 'Convertir par octets de 8 → Encodages / Magic.']);
      if (/^[A-Za-z0-9+\/]{16,}={0,2}$/.test(nospace)) F.push(['warn', 'Ressemble à du base64.']); if (/^[A-Fa-f0-9\s]{16,}$/.test(s.trim()) && nospace.length % 2 === 0) F.push(['warn', 'Ressemble à de l\'hexadécimal.']); if (/^[.\-\/ ]{6,}$/.test(s.trim())) F.push(['warn', 'Ressemble à du Morse.']);
      if (/^[+\-<>\[\].,\s]{20,}$/.test(s.trim())) F.push(['warn', 'Ressemble à du Brainfuck (exécute-le : copy.sh/brainfuck).']); if (/^(Ook[.!?] ?)+$/.test(s.trim())) F.push(['warn', 'Ressemble à du Ook!.']); if (/^[\[\]()!+]{50,}$/.test(nospace)) F.push(['warn', 'Ressemble à du JSFuck (exécutable dans la console du navigateur).']); if (/^[ \t\n]+$/.test(s) && s.length > 10) F.push(['warn', 'Que des espaces/tabs/sauts de ligne : langage « Whitespace » (essaie un interpréteur).']);
      if (/^[A-Z2-7]{16,}={0,6}$/.test(nospace)) F.push(['warn', 'Ressemble à du base32.']);
      if (!F.length) F.push(['ok', 'Aucune anomalie Unicode évidente. Pense aux techniques « à la main » (acrostiches…) → onglet Aide-mémoire.']);
      nodes.push(renderFindings(F));
      if (scripts.has('Latin') && (scripts.has('Cyrillic') || scripts.has('Greek')) || /[\uFF01-\uFF5E]/.test(s)) nodes.push(h('h3', {}, '✅ Traduction directe (homoglyphes → latin)'), out(deHomo(s).replace(/[ \t]{2,}/g, ' ')));
      if (hist.size) nodes.push(h('h3', {}, 'Caractères non-ASCII'), table(['Caractère', 'Code', 'Occ.', 'Script / nom'], [...hist].sort((a, b) => b[1] - a[1]).slice(0, 80).map(([c, n]) => [isInvis(c) ? '∅' : String.fromCodePoint(c), hexcp(c), '' + n, INVIS[c] || (isTag(c) ? 'Tag → ASCII ' + JSON.stringify(String.fromCharCode(c - 0xE0000)) : isVS(c) ? 'Variation selector' : scriptOf(String.fromCodePoint(c)) || '—')])));
      let vis = ''; for (const ch of chars) { const c = ch.codePointAt(0); vis += c === 10 ? '\n' : isInvis(c) ? `⟦${c.toString(16).toUpperCase()}⟧` : c < 32 && c !== 9 ? `⟦${c.toString(16)}⟧` : c === 9 ? '→\t' : ch; }
      const vv = h('pre', { class: 'pre' }); vv.innerHTML = vis.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])).replace(/⟦([0-9A-Fa-f]+)⟧/g, '<span class="zw">$1</span>').replace(/([^\x00-\x7f←-→])/g, m => scriptOf(m) && scriptOf(m) !== 'Latin' ? `<span class="hg">${m}</span>` : m);
      nodes.push(h('h3', {}, 'Texte « révélé »'), h('p', { class: 'muted' }, 'Rouge = invisibles (code hex), bleu = lettres non latines.'), vv);
      res.replaceChildren(...nodes);
    }
    box.append(card('Inspecteur Unicode', h('p', { class: 'muted' }, 'Premier réflexe : révèle tout ce qui est invisible ou suspect dans un texte, détecte les encodages (base64, hex, binaire, Morse, esolangs).'), tb, h('div', { class: 'row' }, btn('Analyser', run, 'pri')), res)); if (tb.t.value) run();
  };
}

/* ---------- Invisibles : zéro-largeur / tags / variation selectors ---------- */
function bitsToText(bits, size, msb = true) { const bytes = []; for (let i = 0; i + size <= bits.length; i += size) { let v = 0; for (let j = 0; j < size; j++) v = msb ? (v << 1) | bits[i + j] : v | (bits[i + j] << j); bytes.push(v); } return bytes; }
function tabInvisible() {
  return async box => {
    const tb = textBox(6), res = h('div');
    function run() {
      const s = tb.t.value, chars = cp(s).map(c => c.codePointAt(0)), nodes = [];
      const tags = chars.filter(isTag); if (tags.length) { const d = tags.filter(c => c < 0xE0080 && c > 0xE0000).map(c => String.fromCharCode(c - 0xE0000)).join(''); nodes.push(card('Caractères « Tag » (U+E0000…)', h('p', {}, 'Chaque caractère Tag = un ASCII invisible. Décodage :'), out(d)));  }
      const vs = chars.filter(isVS); if (vs.length) { const by = vs.map(c => c >= 0xE0100 ? c - 0xE0100 + 16 : c - 0xFE00); nodes.push(card('Sélecteurs de variation', h('p', { class: 'muted' }, 'Schéma courant (« emoji smuggling ») : VS1‑VS16 = octets 0‑15, VS17‑VS256 = 16‑255.'), out(bytesToStr(Uint8Array.from(by))), h('p', { class: 'muted' }, 'Autre variante : seulement le point de code (base 16) :'), out(by.map(x => x.toString(16)).join(' ')))); }
      const zw = chars.filter(c => isInvis(c) && !isTag(c) && !isVS(c) && c !== 0xA0);
      if (!zw.length && !tags.length && !vs.length) nodes.push(finding('ok', 'Aucun caractère invisible trouvé.'));
      if (zw.length) {
        const cnt = new Map(); zw.forEach(c => cnt.set(c, (cnt.get(c) || 0) + 1)); const kinds = [...cnt.keys()].sort((a, b) => cnt.get(b) - cnt.get(a));
        const maps = kinds.map(c => sel(hexcp(c) + ' ×' + cnt.get(c) + ' (' + (INVIS[c] || '?') + ')', [['0', 'bit 0'], ['1', 'bit 1'], ['s', 'séparateur'], ['i', 'ignorer']], kinds.indexOf(c) === 0 ? '0' : kinds.indexOf(c) === 1 ? '1' : kinds.indexOf(c) === 2 ? 's' : 'i'));
        const size = sel('Bits par caractère', [8, 7, 5, 6], 8), ord = sel('Ordre', [['msb', 'MSB d\'abord'], ['lsb', 'LSB d\'abord']], 'msb'), r2 = h('div');
        const decode = () => { const m = new Map(kinds.map((c, i) => [c, maps[i].q.value])); const bits = [], words = []; let cur = []; for (const c of chars) { const v = m.get(c); if (v === '0' || v === '1') { bits.push(+v); cur.push(+v); } else if (v === 's') { if (cur.length) words.push(cur); cur = []; } } if (cur.length) words.push(cur);
          const outs = []; if (words.length > 1) outs.push(['Chaque groupe séparé = 1 caractère', words.map(w => String.fromCharCode(w.reduce((a, b) => a * 2 + b, 0))).join('')]); outs.push(['Flux de bits continu (' + bits.length + ' bits)', bytesToStr(Uint8Array.from(bitsToText(bits, +size.q.value, ord.q.value === 'msb')))]); outs.push(['Bits bruts', bits.join('')]);
          r2.replaceChildren(...outs.map(([t, v]) => h('div', {}, h('b', {}, t), out(v)))); };
        const swap = () => { if (maps.length >= 2) { const a = maps[0].q.value; maps[0].q.value = maps[1].q.value; maps[1].q.value = a; decode(); } };
        nodes.push(card(`Caractères invisibles (${zw.length}, ${kinds.length} types)`, h('p', { class: 'muted' }, 'Associe chaque caractère à un bit. Classique : ZWSP/ZWNJ = 0/1, avec ZWJ ou U+FEFF comme séparateur. Teste les deux polarités.'), h('div', { class: 'row' }, ...maps, size, ord, btn('Décoder', decode, 'pri'), btn('↔ Inverser 0/1', swap)), r2)); decode();
      }
      res.replaceChildren(...nodes);
    }
    box.append(card('Décoder le texte invisible', h('p', { class: 'muted' }, 'Zéro-largeur (ZWSP, ZWNJ, ZWJ, BOM…), caractères « Tag » et sélecteurs de variation. Attention : copier-coller depuis une page web/messagerie peut supprimer ces caractères — préfère charger le fichier.'), tb, btn('Analyser', run, 'pri')), res); if (tb.t.value) run();
  };
}

/* ---------- Homoglyphes ---------- */
const HOMO = (() => { const m = {}; const p = (lat, others) => Array.from(others).forEach(c => m[c] = lat);
  p('a', 'аɑα'); p('c', 'сϲⅽ'); p('d', 'ԁⅾ'); p('e', 'еҽε'); p('g', 'ɡ'); p('h', 'һ'); p('i', 'іιⅰıí'); p('j', 'јϳ'); p('k', 'κк'); p('l', 'ӏⅼǀ'); p('m', 'ⅿ'); p('n', 'ո'); p('o', 'оοօ'); p('p', 'рρ'); p('q', 'ԛ'); p('s', 'ѕ'); p('t', 'τ'); p('u', 'υս'); p('v', 'νѵⅴ'); p('w', 'ԝ'); p('x', 'хχⅹ'); p('y', 'уγ'); p('z', 'ᴢ');
  p('A', 'АΑ'); p('B', 'ВΒ'); p('C', 'СϹ'); p('E', 'ЕΕ'); p('H', 'НΗ'); p('I', 'ІΙӀ'); p('J', 'Ј'); p('K', 'КΚ'); p('M', 'МΜ'); p('N', 'Ν'); p('O', 'ОΟ'); p('P', 'РΡ'); p('S', 'Ѕ'); p('T', 'ТΤ'); p('X', 'ХΧ'); p('Y', 'ΥҮ'); p('Z', 'Ζ'); p('0', 'Ο'); return m; })();
const HOMO_REV = (() => { const r = {}; for (const k in HOMO) (r[HOMO[k]] = r[HOMO[k]] || []).push(k); return r; })();
function deHomo(s) { let o = ''; for (const ch of s) o += HOMO[ch] || ch; return o.normalize('NFKC'); }
function tabHomo() {
  return async box => {
    const tb = textBox(7), res = h('div');
    function run() {
      const s = tb.t.value, chars = cp(s), rows = []; let bits1 = [], bits2 = [];
      chars.forEach((ch, i) => { const c = ch.codePointAt(0); const isH = HOMO[ch] !== undefined || (c > 127 && !isInvis(c) && ch.normalize('NFKC') !== ch && /^[\x20-\x7e]+$/.test(ch.normalize('NFKC'))) || (c >= 0xFF01 && c <= 0xFF5E);
        const lat = HOMO[ch] || (isH ? ch.normalize('NFKC') : null); if (isH && lat) { rows.push([i, ch, hexcp(c), scriptOf(ch) || (c >= 0xFF00 ? 'Fullwidth' : 'Math/Compat'), lat]); bits1.push(1); } else if (HOMO_REV[ch]) bits1.push(0); });
      const normal = deHomo(s), nodes = [];
      nodes.push(rows.length ? finding('bad', rows.length + ' homoglyphe(s) trouvé(s).') : finding('ok', 'Aucun homoglyphe connu trouvé.'));
      if (rows.length) {
        nodes.push(h('h3', {}, '✅ Traduction directe (tout en latin)'), out(normal), h('h3', {}, 'Même texte, espaces multiples réduits'), out(normal.replace(/[ \t]{2,}/g, ' ')));
        nodes.push(h('h3', {}, 'Détail des caractères remplacés'), table(['Pos.', 'Car.', 'Code', 'Script', 'Ressemble à'], rows.slice(0, 300)));
        const sub = bits1.length;
        const f = (arr, inv) => bytesToStr(Uint8Array.from(bitsToText(inv ? arr.map(x => 1 - x) : arr, 8)));
        nodes.push(h('h3', {}, 'Décodage binaire : lettre « confondable » → 1 si remplacée par un homoglyphe, 0 sinon'), h('p', { class: 'muted' }, sub + ' positions confondables → ' + Math.floor(sub / 8) + ' octets. Teste aussi la polarité inverse.'), h('b', {}, 'Polarité normale'), out(visible(Uint8Array.from(bitsToText(bits1, 8)))), h('b', {}, 'Polarité inverse'), out(visible(Uint8Array.from(bitsToText(bits1.map(x => 1 - x), 8)))));
        nodes.push(finding('info', 'Si le message est en réalité « quels mots sont modifiés », compare avec le texte normalisé ou regarde la liste des positions (les positions elles-mêmes peuvent encoder des nombres).'));
      }
      res.replaceChildren(...nodes);
    }
    box.append(card('Détecteur d\'homoglyphes', h('p', { class: 'muted' }, 'Repère les caractères cyrilliques, grecs, pleine chasse (ＡＢＣ) ou mathématiques qui imitent des lettres latines — utilisés pour tromper la détection ou pour encoder des bits (remplacé / non remplacé).'), tb, btn('Analyser', run, 'pri')), res); if (tb.t.value) run();
  };
}

/* ---------- Espaces / casse / ponctuation ---------- */
function tabWhitespace() {
  return async box => {
    const tb = textBox(8), res = h('div');
    function run() {
      const s = tb.t.value, lines = s.split(/\r?\n/), nodes = [];
      const vis = lines.map((l, i) => String(i + 1).padStart(3) + ' │' + l.replace(/ /g, '·').replace(/\t/g, '→') + '⏎').join('\n'); nodes.push(h('h3', {}, 'Vue des espaces (· = espace, → = tab)'), out(vis));
      const trail = lines.map(l => (l.match(/[ \t]*$/) || [''])[0]); const hasT = trail.some(x => x);
      if (hasT) {
        nodes.push(finding('bad', trail.filter(x => x).length + ' ligne(s) avec espaces/tabs en fin (typique de SNOW).'));
        const dec = (one, zero, group) => { const bits = []; trail.forEach(t => { for (const c of t) bits.push(c === one ? 1 : c === zero ? 0 : null); }); const b = bits.filter(x => x !== null); return visible(Uint8Array.from(bitsToText(b, 8))); };
        nodes.push(h('h3', {}, 'Décodage : tab=1, espace=0'), out(dec('\t', ' ')), h('h3', {}, 'Décodage : espace=1, tab=0'), out(dec(' ', '\t')));
        nodes.push(h('h3', {}, 'Nombre d\'espaces en fin de chaque ligne'), out(trail.map(t => t.length).join(' ')), h('p', { class: 'muted' }, 'Lis ces nombres comme des valeurs (A1Z26, ASCII, binaire pair/impair…).'));
        nodes.push(finding('info', 'SNOW réel (compression/chiffrement) : `stegsnow -C -p "motdepasse" fichier.txt` (voir Aide-mémoire).'));
      } else nodes.push(finding('ok', 'Pas d\'espaces de fin de ligne.'));
      const dbl = s.match(/\S {2,}\S/g); if (dbl) { const bits = []; s.replace(/(\S)( +)(?=\S)/g, (m, a, sp) => { bits.push(sp.length >= 2 ? 1 : 0); return m; }); nodes.push(finding('warn', dbl.length + ' doubles espaces entre mots.'), h('b', {}, 'Décodage (double=1, simple=0)'), out(visible(Uint8Array.from(bitsToText(bits, 8))))); }
      // casse
      const letters = cp(s).filter(c => /\p{L}/u.test(c)); const up = letters.filter(c => c !== c.toLowerCase()); if (letters.length && up.length && up.length < letters.length) {
        const bitsC = letters.map(c => c !== c.toLowerCase() ? 1 : 0); nodes.push(h('h3', {}, 'Casse : majuscule = 1, minuscule = 0 (' + letters.length + ' lettres)'), out(visible(Uint8Array.from(bitsToText(bitsC, 8)))), h('b', {}, 'Majuscules seules (dans l\'ordre)'), out(up.join('')));
      }
      const punct = s.replace(/[^.,;:!?'"()\-–—]/g, ''); if (punct) nodes.push(h('h3', {}, 'Ponctuation seule'), out(punct));
      res.replaceChildren(...nodes);
    }
    box.append(card('Espaces, tabulations, casse', h('p', { class: 'muted' }, 'Stégano « whitespace » (SNOW), doubles espaces, alternance majuscules/minuscules, ponctuation.'), tb, btn('Analyser', run, 'pri')), res); if (tb.t.value) run();
  };
}

/* ---------- Acrostiche / extraction ---------- */
function splitUnits(s, u) {
  if (u === 'line') return s.split(/\r?\n/).filter(x => x.trim() !== ''); if (u === 'para') return s.split(/\n\s*\n/).filter(x => x.trim());
  if (u === 'word') return s.split(/\s+/).filter(Boolean); if (u === 'sent') return s.split(/(?<=[.!?…])\s+/).filter(Boolean); return cp(s).filter(c => !/\s/.test(c));
}
function tabAcrostic() {
  return async box => {
    const tb = textBox(9), res = h('div');
    const unit = sel('Unité', [['line', 'Ligne'], ['word', 'Mot'], ['sent', 'Phrase'], ['para', 'Paragraphe'], ['char', 'Caractère (sans espaces)']], 'line'), take = sel('Prendre', [['first', '1ʳᵉ lettre'], ['last', 'dernière lettre'], ['nth', 'N-ième lettre'], ['len', 'longueur'], ['all', 'unité entière']], 'first'), nth = num('N', 2, 1, 99, 1, 60), step = num('Un sur', 1, 1, 999, 1, 60), off = num('à partir du n°', 1, 1, 9999, 1, 70), alpha = chk('Garder seulement lettres/chiffres', true), res2 = h('div');
    function ext(s, u, t, n, k, o, al) {
      const us = splitUnits(s, u); const sel_ = us.filter((_, i) => i + 1 >= o && (i + 1 - o) % k === 0); const clean = x => al ? x.replace(/[^\p{L}\p{N}]/gu, '') : x;
      return sel_.map(x => { const c = cp(clean(x)); if (t === 'first') return c[0] || ''; if (t === 'last') return c[c.length - 1] || ''; if (t === 'nth') return c[n - 1] || ''; if (t === 'len') return String(c.length); return x; });
    }
    function run() { const r = ext(tb.t.value, unit.q.value, take.q.value, +nth.q.value, +step.q.value, +off.q.value, alpha.q.checked), sep = take.q.value === 'len' || take.q.value === 'all' ? ' ' : '';
      const joined = r.join(sep); const nums = take.q.value === 'len' ? r.map(x => +x) : null;
      res.replaceChildren(out(joined || '(vide)'), nums ? h('div', {}, h('b', {}, 'En lettres (A1Z26 : 1=A)'), out(nums.map(n => n >= 1 && n <= 26 ? String.fromCharCode(64 + n) : '?').join('')), h('b', {}, 'En ASCII'), out(nums.map(n => String.fromCharCode(n)).join('')), h('b', {}, 'Parité (pair=0, impair=1) → binaire'), out(nums.map(n => n % 2).join(''))) : null, h('b', {}, 'À l\'envers'), out(joined.split('').reverse().join('')));
    }
    function all() {
      const s = tb.t.value; const rows = [];
      for (const [u, un] of [['line', 'lignes'], ['word', 'mots'], ['sent', 'phrases'], ['para', 'paragraphes']]) for (const [t, tn] of [['first', '1ʳᵉ lettre'], ['last', 'dernière lettre'], ['len', 'longueurs']]) { const r = ext(s, u, t, 1, 1, 1, true); if (r.length >= 3) rows.push([`${tn} de chaque ${un.replace(/s$/, '')}`, r.join(t === 'len' ? ' ' : '').slice(0, 400)]); }
      for (const [k, nm] of [[2, 'un mot sur 2'], [3, 'un mot sur 3'], [5, 'un mot sur 5']]) for (const o of Array.from({ length: Math.min(k, 3) }, (_, i) => i + 1)) rows.push([nm + ' (à partir du ' + o + ')', ext(s, 'word', 'all', 1, k, o, false).join(' ').slice(0, 300)]);
      for (const [k, nm] of [[2, 'une ligne sur 2']]) for (const o of [1, 2]) rows.push([nm + ' (à partir de ' + o + ')', ext(s, 'line', 'all', 1, k, o, false).join(' / ').slice(0, 300)]);
      rows.push(['Chiffres seuls', (s.match(/\d/g) || []).join('')]); rows.push(['Majuscules seules', (s.match(/\p{Lu}/gu) || []).join('')]); rows.push(['Mots commençant par une majuscule (initiales)', (s.match(/\b\p{Lu}\p{L}*/gu) || []).map(w => w[0]).join('')]);
      rows.push(['2ᵉ lettre de chaque mot', ext(s, 'word', 'nth', 2, 1, 1, true).join('')]); rows.push(['Dernière lettre de chaque mot', ext(s, 'word', 'last', 1, 1, 1, true).join('')]);
      res2.replaceChildren(table(['Extraction', 'Résultat'], rows.filter(r => r[1])), h('p', { class: 'muted' }, 'Cherche une ligne qui donne un texte lisible (mot, phrase, flag).'));
    }
    box.append(card('Extracteur (acrostiche, télestiche, 1 mot sur N…)', h('p', { class: 'muted' }, 'Combine l\'unité, ce qu\'on prend et le pas. Ex. acrostiche = unité Ligne + 1ʳᵉ lettre ; télestiche = dernière lettre ; « N-ième lettre de chaque mot » = 2, 3…'), tb, h('div', { class: 'row' }, unit, take, nth, step, off, alpha, btn('Extraire', run, 'pri')), res), card('Toutes les extractions courantes d\'un coup', btn('Tout essayer', all, 'pri'), res2));
    if (tb.t.value) { run(); all(); }
  };
}

/* ---------- Encodages / chiffrements ---------- */
const BIN = { on: false };
const sBytes = s => BIN.on ? fromLatin1(s) : enc.encode(s), bStr = b => BIN.on ? latin1(b) : bytesToStr(b);
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function caesar(s, n) { return s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + n + 26 * 10) % 26 + b); }); }
function vig(s, k, d) { k = k.toLowerCase().replace(/[^a-z]/g, ''); if (!k) return s; let j = 0; return s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97, sh = (k.charCodeAt(j++ % k.length) - 97) * (d ? -1 : 1); return String.fromCharCode((c.charCodeAt(0) - b + sh + 26) % 26 + b); }); }
const NATO = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliet', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa', 'quebec', 'romeo', 'sierra', 'tango', 'uniform', 'victor', 'whiskey', 'xray', 'yankee', 'zulu'];
const BRAILLE = ['⠁', '⠃', '⠉', '⠙', '⠑', '⠋', '⠛', '⠓', '⠊', '⠚', '⠅', '⠇', '⠍', '⠝', '⠕', '⠏', '⠟', '⠗', '⠎', '⠞', '⠥', '⠧', '⠺', '⠭', '⠽', '⠵'];
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
function bacon(s, v24) { const al = v24 ? 'ABCDEFGHIKLMNOPQRSTUWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; const t = s.toUpperCase().replace(/[^AB]/g, ''); let o = ''; for (let i = 0; i + 5 <= t.length; i += 5) { const v = parseInt(t.slice(i, i + 5).replace(/A/g, '0').replace(/B/g, '1'), 2); o += al[v] || '?'; } return o; }
function baconNorm(s) { // majuscule=B / minuscule=A si pas de A/B uniquement
  return s.replace(/[^A-Za-z]/g, '').replace(/[a-z]/g, 'A').replace(/[A-Z]/g, 'B'); }
function railDec(s, n) { const L = s.length, idx = []; let r = 0, d = 1; for (let i = 0; i < L; i++) { idx.push(r); if (n > 1) { if (r === 0) d = 1; else if (r === n - 1) d = -1; r += d; } } const order = idx.map((r, i) => [r, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const out = new Array(L); order.forEach(([, i], k) => out[i] = s[k]); return out.join(''); }
function railEnc(s, n) { const rows = Array.from({ length: n }, () => ''); let r = 0, d = 1; for (const c of s) { rows[r] += c; if (n > 1) { if (r === 0) d = 1; else if (r === n - 1) d = -1; r += d; } } return rows.join(''); }
const POLY = 'ABCDEFGHIKLMNOPQRSTUVWXYZ';
function b64d(s) { s = s.replace(/[\s]/g, '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); return bStr(fromLatin1(bin)); }
function b85d(s) { s = s.replace(/^<~|~>$/g, '').replace(/\s/g, ''); const out = []; let t = [], c = 0; for (const ch of s) { if (ch === 'z' && c === 0) { out.push(0, 0, 0, 0); continue; } t.push(ch.charCodeAt(0) - 33); if (t.length === 5) { let v = 0; t.forEach(x => v = v * 85 + x); out.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255); t = []; } } if (t.length) { const n = t.length; while (t.length < 5) t.push(84); let v = 0; t.forEach(x => v = v * 85 + x); const b = [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255]; out.push(...b.slice(0, n - 1)); } return bStr(Uint8Array.from(out)); }
const OPS = {
  b64d: ['Base64 → texte', s => b64d(s)], b64e: ['Texte → Base64', s => btoa(latin1(sBytes(s)))],
  b32d: ['Base32 → texte', s => { s = s.replace(/[\s=]/g, '').toUpperCase(); let bits = ''; for (const c of s) { const i = B32.indexOf(c); if (i < 0) throw 0; bits += i.toString(2).padStart(5, '0'); } const b = []; for (let i = 0; i + 8 <= bits.length; i += 8) b.push(parseInt(bits.slice(i, i + 8), 2)); return bStr(Uint8Array.from(b)); }],
  b32e: ['Texte → Base32', s => { let bits = ''; sBytes(s).forEach(x => bits += x.toString(2).padStart(8, '0')); let o = ''; for (let i = 0; i < bits.length; i += 5) o += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; while (o.length % 8) o += '='; return o; }],
  b58d: ['Base58 → texte', s => { let n = 0n; for (const c of s.trim()) { const i = B58.indexOf(c); if (i < 0) throw 0; n = n * 58n + BigInt(i); } const b = []; while (n > 0n) { b.unshift(Number(n & 255n)); n >>= 8n; } for (const c of s) { if (c === '1') b.unshift(0); else break; } return bStr(Uint8Array.from(b)); }],
  b58e: ['Texte → Base58', s => { let n = 0n; sBytes(s).forEach(x => n = n * 256n + BigInt(x)); let o = ''; while (n > 0n) { o = B58[Number(n % 58n)] + o; n /= 58n; } return o; }],
  b85d: ['Base85/Ascii85 → texte', s => b85d(s)],
  hexd: ['Hex → texte', s => { const m = s.replace(/0x|\\x|[\s,:;-]/gi, ''); if (!/^[0-9a-f]+$/i.test(m) || m.length % 2) throw 0; return bStr(Uint8Array.from(m.match(/../g).map(x => parseInt(x, 16)))); }], hexe: ['Texte → Hex', s => hex(sBytes(s))],
  bind: ['Binaire (8 bits) → texte', s => { const m = s.replace(/[^01]/g, ''); if (m.length < 8) throw 0; return bStr(Uint8Array.from(m.match(/.{8}/g).map(x => parseInt(x, 2)))); }], bine: ['Texte → Binaire', s => Array.from(sBytes(s), x => x.toString(2).padStart(8, '0')).join(' ')],
  bin7: ['Binaire (7 bits) → texte', s => { const m = s.replace(/[^01]/g, ''); if (m.length < 7) throw 0; return m.match(/.{7}/g).map(x => String.fromCharCode(parseInt(x, 2))).join(''); }],
  octd: ['Octal → texte', s => { const p = s.trim().split(/[\s,]+/); if (!p.every(x => /^[0-7]{1,3}$/.test(x))) throw 0; return bStr(Uint8Array.from(p.map(x => parseInt(x, 8)))); }], octe: ['Texte → Octal', s => Array.from(sBytes(s), x => x.toString(8)).join(' ')],
  decd: ['Décimal (ASCII) → texte', s => { const p = s.trim().split(/[^0-9]+/).filter(Boolean).map(Number); if (!p.length || p.some(x => x > 0x10FFFF)) throw 0; return String.fromCodePoint(...p); }], dece: ['Texte → Décimal', s => cp(s).map(c => c.codePointAt(0)).join(' ')],
  urld: ['URL decode', s => decodeURIComponent(s.replace(/\+/g, ' '))], urle: ['URL encode', s => encodeURIComponent(s)],
  htmld: ['HTML entités → texte', s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; }], htmle: ['Texte → entités HTML', s => cp(s).map(c => c.codePointAt(0) > 127 ? '&#' + c.codePointAt(0) + ';' : c).join('')],
  uesc: ['\\uXXXX / \\xXX → texte', s => { const r = s.replace(/\\u\{?([0-9a-f]{1,6})\}?|\\x([0-9a-f]{2})|U\+([0-9a-f]{4,6})/gi, (m, a, b, c) => String.fromCodePoint(parseInt(a || b || c, 16))); if (r === s) throw 0; return r; }],
  rot13: ['ROT13', s => caesar(s, 13)], rot47: ['ROT47', s => s.replace(/[!-~]/g, c => String.fromCharCode((c.charCodeAt(0) - 33 + 47) % 94 + 33))], rot5: ['ROT5 (chiffres)', s => s.replace(/\d/g, c => (+c + 5) % 10)],
  atbash: ['Atbash', s => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(b + 25 - (c.charCodeAt(0) - b)); })],
  caesar: ['César (param = décalage)', (s, p) => caesar(s, +p || 3)], vigd: ['Vigenère déchiffrer (param = clé)', (s, p) => vig(s, p, true)], vige: ['Vigenère chiffrer (param = clé)', (s, p) => vig(s, p, false)],
  affd: ['Affine déchiffrer (param = a,b)', (s, p) => { const [a, b] = (p || '5,8').split(',').map(Number); let inv = 0; for (let i = 1; i < 26; i++) if (a * i % 26 === 1) inv = i; if (!inv) throw 0; return s.replace(/[a-z]/gi, c => { const bs = c <= 'Z' ? 65 : 97; return String.fromCharCode(((inv * (c.charCodeAt(0) - bs - b)) % 26 + 26) % 26 + bs); }); }],
  xor: ['XOR (param = clé texte ou 0xHEX)', (s, p) => { const k = /^0x[0-9a-f]+$/i.test(p) ? Uint8Array.from(p.slice(2).match(/.{1,2}/g).map(x => parseInt(x, 16))) : enc.encode(p || ''); if (!k.length) throw 0; const b = sBytes(s); return latin1(b.map((x, i) => x ^ k[i % k.length])); }],
  rev: ['Inverser le texte', s => cp(s).reverse().join('')], revw: ['Inverser chaque mot', s => s.split(/(\s+)/).map(w => cp(w).reverse().join('')).join('')], lower: ['minuscules', s => s.toLowerCase()], upper: ['MAJUSCULES', s => s.toUpperCase()], nosp: ['Supprimer espaces', s => s.replace(/\s+/g, '')], swapcase: ['Inverser la casse', s => s.replace(/[a-z]/gi, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())],
  morsed: ['Morse → texte', s => { const t = s.trim(); if (!/^[.\-\/\s_·−•]+$/.test(t)) throw 0; return t.replace(/[_−]/g, '-').replace(/[·•]/g, '.').split(/\s*\/\s*|\s{3,}/).map(w => w.split(/\s+/).map(l => MORSE[l] || '?').join('')).join(' '); }], morsee: ['Texte → Morse', s => s.toUpperCase().split('').map(c => c === ' ' ? '/' : MORSE_REV[c] || '').filter(Boolean).join(' ')],
  a1z26d: ['A1Z26 → texte', s => { const p = s.trim().split(/[^0-9]+/).filter(Boolean).map(Number); if (!p.length || p.some(n => n < 1 || n > 26)) throw 0; return p.map(n => String.fromCharCode(64 + n)).join(''); }], a1z26e: ['Texte → A1Z26', s => s.toUpperCase().replace(/[^A-Z]/g, '').split('').map(c => c.charCodeAt(0) - 64).join(' ')],
  bacon24: ['Bacon (24 lettres) A/B → texte', s => bacon(s, true)], bacon26: ['Bacon (26 lettres) A/B → texte', s => bacon(s, false)], baconcase: ['Bacon via casse (min=A, MAJ=B) → texte', s => bacon(baconNorm(s), true)], bacon01: ['Bacon 0/1 → texte', s => bacon(s.replace(/0/g, 'A').replace(/1/g, 'B'), true)],
  raild: ['Rail fence déchiffrer (param = rails)', (s, p) => railDec(s, +p || 3)], raile: ['Rail fence chiffrer (param = rails)', (s, p) => railEnc(s, +p || 3)],
  polyd: ['Polybius 5×5 (11-55) → texte', s => { const p = s.replace(/[^1-5]/g, ''); if (p.length < 2) throw 0; let o = ''; for (let i = 0; i + 2 <= p.length; i += 2) o += POLY[(p[i] - 1) * 5 + (p[i + 1] - 1)]; return o; }],
  tapd: ['Tap code (. .. ...) → texte', s => { const g = s.trim().split(/\s+/); if (g.length < 2 || !g.every(x => /^\.+$/.test(x))) throw 0; let o = ''; for (let i = 0; i + 1 < g.length; i += 2) { const r = g[i].length, c = g[i + 1].length; o += 'ABCDEFGHIJLMNOPQRSTUVWXYZ'[(r - 1) * 5 + c - 1] || '?'; } return o; }],
  t9d: ['Multi-tap téléphone (22 2 777) → texte', s => { const m = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', 0: ' ' }; const g = s.trim().split(/[\s,\-]+/); if (!g.every(x => /^([2-9])\1*$|^0+$/.test(x))) throw 0; return g.map(x => { const L = m[x[0]]; return L ? L[(x.length - 1) % L.length] : '?'; }).join(''); }],
  natod: ['NATO (alpha bravo…) → lettres', s => { const w = s.toLowerCase().split(/[^a-z]+/).filter(Boolean); if (!w.every(x => NATO.includes(x))) throw 0; return w.map(x => String.fromCharCode(65 + NATO.indexOf(x))).join(''); }], natoe: ['Lettres → NATO', s => s.toLowerCase().replace(/[^a-z]/g, '').split('').map(c => NATO[c.charCodeAt(0) - 97]).join(' ')],
  braild: ['Braille Unicode → texte', s => { if (!/[⠀-⣿]/.test(s)) throw 0; return cp(s).map(c => { const i = BRAILLE.indexOf(c); return i >= 0 ? String.fromCharCode(97 + i) : c === '⠀' ? ' ' : c; }).join(''); }],
  cpd: ['Texte → points de code (U+)', s => cp(s).map(c => hexcp(c.codePointAt(0))).join(' ')],
  nfkc: ['Normalisation Unicode NFKC (homoglyphes/pleine chasse)', s => deHomo(s)], strip: ['Supprimer non-ASCII', s => s.replace(/[^\x00-\x7f]/g, '')], unzw: ['Supprimer caractères invisibles', s => cp(s).filter(c => !isInvis(c.codePointAt(0))).join('')],
  inflate: ['(binaire) zlib décompresser — non dispo dans le pipeline', s => { throw 0; }],
};
delete OPS.inflate;
const NODE_P = new Set(['caesar', 'vigd', 'vige', 'affd', 'xor', 'raild', 'raile']);
const WORDS = ['the', 'and', 'that', 'have', 'with', 'this', 'from', 'flag', 'ctf', 'pass', 'password', 'secret', 'key', 'message', 'hello', 'http', 'les', 'des', 'est', 'une', 'que', 'pour', 'dans', 'mot', 'passe', 'bonjour', 'clé', 'cle', 'secret', 'stego', 'steg'];
function textScore(s) { if (!s || s.length < 3) return 0; let pr = 0; for (const c of s) { const k = c.codePointAt(0); if ((k >= 32 && k < 127) || k === 10 || k === 9 || (k > 160 && k < 0x250)) pr++; } const ratio = pr / s.length; if (ratio < 0.9) return 0; const l = s.toLowerCase(); let sc = ratio * 50; for (const w of WORDS) if (l.includes(w)) sc += 15; if (/[a-z]{3,} [a-z]{3,}/i.test(s)) sc += 15; if (/\{[^}]{3,}\}/.test(s)) sc += 30; const letters = (l.match(/[a-z]/g) || []).length / s.length; sc += letters * 20; const fr = (l.match(/[etaoins ]/g) || []).length / s.length; sc += fr * 25; return sc; }
function magic(input, depth = 3) {
  const seen = new Set([input]), res = []; let frontier = [{ s: input, path: [] }];
  const tryOps = ['b64d', 'b32d', 'b58d', 'b85d', 'hexd', 'bind', 'bin7', 'octd', 'decd', 'urld', 'htmld', 'uesc', 'rot13', 'rot47', 'atbash', 'rev', 'morsed', 'a1z26d', 'bacon24', 'bacon26', 'baconcase', 'bacon01', 't9d', 'natod', 'braild', 'polyd', 'tapd', 'nfkc'];
  for (let d = 0; d < depth; d++) { const nf = [];
    for (const { s, path } of frontier) {
      const cand = tryOps.map(id => [id, null]); for (let k = 1; k < 26; k++) if (k !== 13) cand.push(['caesar', String(k)]);
      for (const [id, p] of cand) { let o; try { o = OPS[id][1](s, p); } catch (e) { continue; } if (typeof o !== 'string' || o === s || !o.length || seen.has(o)) continue; seen.add(o); const np = path.concat(OPS[id][0].split(' (')[0] + (p ? ' ' + p : '')); const sc = textScore(o); nf.push({ s: o, path: np }); if (sc > 40) res.push({ s: o, path: np, sc: sc - np.length * 2 }); }
    }
    frontier = nf.filter(x => printable(enc.encode(x.s.slice(0, 200))) > 0.5).slice(0, 400);
  }
  return res.sort((a, b) => b.sc - a.sc).slice(0, 15);
}
function tabCodecs() {
  return async box => {
    const tb = textBox(6, 'Texte à encoder / décoder…'), steps = []; const stepsBox = h('div'), resBox = h('div'); const bin = chk('Mode binaire (octets = latin1)', BIN.on); bin.q.onchange = () => { BIN.on = bin.q.checked; run(); };
    function addStep(id = 'b64d', p = '') {
      const s = { id, p }; const selOp = h('select', { onchange: () => { s.id = selOp.value; run(); } }, Object.entries(OPS).map(([k, v]) => h('option', { value: k, selected: k === id }, v[0]))); const pi = h('input', { type: 'text', placeholder: 'paramètre', value: p, style: { width: '110px' }, oninput: () => { s.p = pi.value; run(); } });
      const row = h('div', { class: 'row' }, h('span', { class: 'tag' }, '' + (steps.length + 1)), selOp, pi, btn('✕', () => { steps.splice(steps.indexOf(s), 1); row.remove(); run(); }, 'sm')); s.row = row; steps.push(s); stepsBox.append(row); run();
    }
    function run() { let cur = tb.t.value; const nodes = []; for (const [i, s] of steps.entries()) { try { cur = OPS[s.id][1](cur, s.p); nodes.push(h('div', {}, h('b', {}, `${i + 1}. ${OPS[s.id][0]}`), out(cur))); } catch (e) { nodes.push(finding('bad', `Étape ${i + 1} (${OPS[s.id][0]}) : entrée invalide pour cette opération.`)); break; } } resBox.replaceChildren(...nodes); }
    tb.t.addEventListener('input', run);
    const mres = h('div'), cres = h('div');
    box.append(card('Pipeline d\'encodage / décodage (type CyberChef)', tb, h('div', { class: 'row' }, btn('+ Ajouter une étape', () => addStep('b64d'), 'pri'), bin), stepsBox, resBox));
    box.append(card('🪄 Magic : essayer automatiquement les décodages (jusqu\'à 3 niveaux)', h('p', { class: 'muted' }, 'Teste base64/32/58/85, hex, binaire, Morse, ROT, César, Atbash, Bacon, A1Z26, NATO… et classe les résultats qui ressemblent à du texte lisible.'), btn('Magic !', () => { const r = magic(tb.t.value); mres.replaceChildren(r.length ? table(['Score', 'Chaîne de décodage', 'Résultat', ''], r.map(x => [x.sc.toFixed(0), x.path.join(' → '), h('span', { style: { wordBreak: 'break-all' } }, x.s.slice(0, 300)), btn('→ pipeline', () => { tb.t.value = x.s; window.TEXTBUF = x.s; run(); }, 'sm')])) : finding('info', 'Rien de lisible trouvé. Clé nécessaire (Vigenère/XOR) ? Texte pas encodé ? Voir Aide-mémoire.')); }, 'pri'), mres));
    const caes = () => { const s = tb.t.value; cres.replaceChildren(table(['Décalage', 'Texte'], Array.from({ length: 25 }, (_, i) => [(i + 1) + (i + 1 === 13 ? ' (ROT13)' : ''), caesar(s, i + 1).slice(0, 200)]))); };
    box.append(card('César : tous les décalages', btn('Afficher les 25 décalages', caes, 'pri'), cres));
    // XOR 1 octet sur texte
    const xres = h('div'); box.append(card('XOR mono-octet (force brute) sur le texte', btn('Tester les 255 clés', () => { const b = sBytes(tb.t.value), r = []; for (let k = 1; k < 256; k++) { const o = latin1(b.map(x => x ^ k)); r.push([k, textScore(o), o]); } r.sort((a, c) => c[1] - a[1]); xres.replaceChildren(table(['Clé', 'Score', 'Résultat'], r.slice(0, 8).map(x => ['0x' + hex2(x[0]) + ' (' + x[0] + ')', x[1].toFixed(0), x[2].slice(0, 160).replace(/[^\x20-\x7e]/g, '·')]))); }, 'pri'), xres));
    if (tb.t.value) { addStep('b64d'); }
  };
}

/* ---------- Cacher dans du texte ---------- */
function tabTextHide() {
  return async box => {
    const cover = textarea('Voici un texte tout à fait innocent.', 3, 'Texte de couverture'), secret = textarea('', 3, 'Message secret'), res = h('div');
    const zz = sel('Alphabet zéro-largeur', [['2', 'ZWSP=0, ZWNJ=1'], ['3', 'ZWNJ=0, ZWJ=1'], ['4', 'U+200B=0, U+FEFF=1']], '2'), where = sel('Position', [['end', 'À la fin'], ['first', 'Après le 1ᵉʳ caractère'], ['spread', 'Répartis entre les mots']], 'end');
    const bitsOf = s => Array.from(enc.encode(s), b => b.toString(2).padStart(8, '0')).join('').split('').map(Number);
    function show(title, text, note) { res.replaceChildren(h('b', {}, title), out(text), note ? h('p', { class: 'muted' }, note) : null, btn('⬇ .txt', () => download('stego.txt', text, 'text/plain;charset=utf-8'), 'sm')); }
    function zw() { const m = { '2': ['​', '‌'], '3': ['‌', '‍'], '4': ['​', '﻿'] }[zz.q.value]; const z = bitsOf(secret.value).map(b => m[b]); const c = cover.value; let o; if (where.q.value === 'end') o = c + z.join(''); else if (where.q.value === 'first') o = cp(c)[0] + z.join('') + cp(c).slice(1).join(''); else { const w = c.split(' '); const per = Math.ceil(z.length / Math.max(1, w.length - 1)); o = w.map((x, i) => x + (i < w.length - 1 ? z.slice(i * per, (i + 1) * per).join('') : '')).join(' '); } show('Texte avec zéro-largeur (' + z.length + ' caractères invisibles)', o, 'Décodable dans « Invisibles ». Beaucoup de messageries suppriment ces caractères : transmets le fichier.'); }
    function tag() { const o = cover.value + Array.from(secret.value).map(c => String.fromCodePoint(0xE0000 + (c.charCodeAt(0) & 0x7f))).join(''); show('Texte + caractères Tag (ASCII invisible)', o, 'Décodable dans « Invisibles ».'); }
    function vs() { const by = enc.encode(secret.value), cc = cp(cover.value); const o = cc[0] + Array.from(by, b => String.fromCodePoint(b < 16 ? 0xFE00 + b : 0xE0100 + b - 16)).join('') + cc.slice(1).join(''); show('Texte + sélecteurs de variation', o, 'Fonctionne bien derrière un emoji (ex. 😀).'); }
    function ws() { const lines = cover.value.split('\n'), bits = bitsOf(secret.value); if (bits.length > lines.length * 8) return show('Trop long', 'Il faut ' + Math.ceil(bits.length / 8) + ' lignes de couverture pour ' + secret.value.length + ' octets (8 bits par ligne ici).'); let k = 0; const o = lines.map(l => { let t = ''; for (let i = 0; i < 8 && k < bits.length; i++) t += bits[k++] ? '\t' : ' '; return l + t; }).join('\n'); show('Texte avec espaces/tabs de fin de ligne (tab=1, espace=0, 8 par ligne)', o, 'Décodable dans « Espaces / casse ».'); }
    function homo() { const bits = bitsOf(secret.value); let k = 0, o = ''; const free = []; for (const ch of cover.value) { if (HOMO_REV[ch] && k < bits.length) { o += bits[k++] ? HOMO_REV[ch][0] : ch; } else o += ch; } show(`Homoglyphes (${k}/${bits.length} bits placés)`, o, k < bits.length ? 'Texte de couverture trop court : il faut au moins ' + bits.length + ' lettres a c d e i j o p s x y (ou majuscules A B C E H K M O P T X).' : 'Bit 1 = lettre remplacée par un homoglyphe cyrillique/grec. Décodable dans « Homoglyphes ».'); }
    function cas() { const bits = bitsOf(secret.value); let k = 0, o = ''; for (const ch of cover.value) { if (/\p{L}/u.test(ch) && k < bits.length) o += bits[k++] ? ch.toUpperCase() : ch.toLowerCase(); else o += ch; } show(`Casse (${k}/${bits.length} bits)`, o, 'Majuscule = 1. Décodable dans « Espaces / casse ».'); }
    box.append(card('Cacher un message dans du texte', cover, secret, h('div', { class: 'row' }, zz, where), h('div', { class: 'row' }, btn('Zéro-largeur', zw, 'pri'), btn('Caractères Tag', tag), btn('Variation selectors', vs), btn('Espaces fin de ligne', ws), btn('Homoglyphes', homo), btn('Casse', cas)), res));
  };
}

/* ---------- Aide-mémoire technique manuelle ---------- */
const TEXT_HINTS = [
  ['Acrostiche / télestiche / mésostiche', 'Le message est dans la 1ʳᵉ lettre (acrostiche), la dernière (télestiche) ou une lettre du milieu de chaque ligne/mot/phrase.', ['Lis les 1ʳᵉˢ lettres de chaque ligne, puis les dernières. → Onglet « Acrostiche ».', 'Fais pareil avec chaque mot, chaque phrase, chaque paragraphe, chaque vers d\'un poème.', 'Colonne verticale : si le texte est monospace, cherche un mot en diagonale ou en colonne.']],
  ['Un mot / une lettre sur N (chiffre nul)', 'Le message utilise le N-ième mot (ou la N-ième lettre de chaque mot) ; le reste est du remplissage.', ['Essaie N = 2, 3, 4, 5 et tous les décalages de départ (onglet Acrostiche → « Tout essayer »).', 'Mot après chaque ponctuation / après chaque virgule / après un mot précis.', 'Compte à partir de la fin.']],
  ['Longueur des mots ou des lignes', 'La longueur de chaque mot (ou nombre de mots par ligne) est un nombre : A1Z26, code ASCII, ou parité = bit.', ['Écris la longueur de chaque mot : 5 3 8 … puis A1Z26 (1=A) ou ASCII.', 'Mot pair = 0 / impair = 1 → octets.', 'Idem avec le nombre de lettres par ligne, de mots par phrase, de phrases par paragraphe.']],
  ['Majuscules / casse bizarre', 'Majuscules aléatoires = bits (MAJ=1, min=0) ou lettres à extraire dans l\'ordre.', ['Liste les majuscules dans l\'ordre (onglet Espaces / casse).', 'Bacon : majuscule = B, minuscule = A, groupes de 5 → lettre.', 'Gras/italique/couleur dans un document riche (Word, HTML) = autre moyen de coder Bacon.']],
  ['Fautes de frappe volontaires', 'Mots mal orthographiés ou répétés (« la la ») : les lettres fautives ou doubles forment le message.', ['Relève les mots fautifs/doublons/mots en trop dans l\'ordre.', 'Compare avec un correcteur orthographique : la différence est le message.', 'Compare avec la version « originale » du texte (citation célèbre, Lorem Ipsum modifié) via diff.']],
  ['Ponctuation, chiffres, symboles', 'Les virgules/points/apostrophes isolés peuvent coder du Morse (. et ,), ou leur nombre par phrase = un chiffre.', ['Extrais seulement la ponctuation (onglet Espaces / casse).', '. = point, , = tiret → Morse.', 'Les chiffres isolés dans le texte (dates, numéros) : mets-les bout à bout (A1Z26, ASCII, hex).']],
  ['Chiffre du livre / de la page', 'Suites de nombres 3 par 3 (page-ligne-mot) ou 2 par 2 (ligne-mot) renvoyant à un livre précis.', ['Identifie le livre (titre cité, auteur, contexte) et utilise la même édition.', 'Nombres seuls (ex. « 12 4 7 ») : essaie ligne/mot, chapitre/verset (Bible), page/mot.', 'Si le nombre dépasse 26/255 → indice dans un texte de référence.']],
  ['Unicode / Zalgo / emoji', 'Texte « normal » avec des marques combinantes empilées (Zalgo), des emoji ou des variantes de caractères.', ['Compte les diacritiques par lettre (onglet Inspecteur).', 'Suite d\'emoji : mapping personnel (code, ordre, nombre) — compare avec une table de correspondance fournie.', 'Pleine chasse / gras mathématique : normalise avec NFKC (Encodages → NFKC).']],
  ['Encodages en couches', 'Texte → base64 → hex → ROT13 … Beaucoup de défis empilent 2-3 encodages.', ['Onglet Encodages → 🪄 Magic.', 'Reconnais : = en fin (base64), tout en A-Z2-7 (base32), 0-9a-f (hex), 01 (binaire), ./- (Morse).', 'Utilise les caractères fréquents : en français « E » le plus fréquent ; une substitution simple se casse par fréquence.']],
  ['Chiffrements classiques', 'César/ROT, Atbash, Vigenère, substitution, Playfair, ADFGVX, rail fence, Polybius, Bifid…', ['Calcule l\'indice de coïncidence (≈0.065 EN / 0.074 FR si monoalphabétique, ≈0.04 si polyalphabétique).', 'Vigenère : trouve la longueur de clé (Kasiski), puis casse chaque colonne comme un César.', 'Clés possibles : titre du sujet, nom de l\'auteur, mot d\'indice du challenge.']],
  ['Langages ésotériques', 'Le « texte » est un programme : Brainfuck (+-<>[].,), Ook!, Whitespace, JSFuck ([]()!+), Malbolge, Piet (image), Chef, LOLCODE…', ['Brainfuck / Ook : colle dans un interpréteur en ligne ou `bf` / `beef`.', 'JSFuck : exécute dans la console du navigateur (en lisant d\'abord ce que ça fait !).', 'Whitespace : espaces/tabs/sauts de ligne → interpréteur dédié.']],
  ['Spam / mimic', 'Un faux spam, une phrase « naturelle » ou du pseudo-anglais générés par un outil (spammimic, texte « mimic »).', ['spammimic.com (decode), Nicetext, Lingua::Stegano… (en ligne, hors de cet outil).', 'Phrases étrangement structurées / thématiques : suspect.']],
  ['Formats texte structurés', 'HTML/Markdown/CSV/JSON/XML/SVG : commentaires, attributs, texte masqué, éléments hors écran.', ['`<!-- … -->`, attributs data-*, `display:none`, `font-size:0`, couleur identique au fond (voir onglet HTML dans Documents).', 'Source brute (Ctrl+U), pas le rendu.', 'Fin de fichier : espaces, lignes vides, deuxième document.']],
  ['Métadonnées d\'un document texte', 'Un .docx/.odt/.pdf/.rtf contient commentaires, révisions, texte masqué, noms d\'auteur.', ['→ Catégorie Documents & archives (docx = ZIP).', '.doc ancien : `strings -n 6` + `olevba`.']],
  ['Symboles et alphabets graphiques', 'Pigpen, dancing men, Templar, Wingdings, sémaphore, Braille, Alphabet Elfique, Futhark, Zodiac…', ['Identifie l\'alphabet : dcode.fr (reconnaissance), Wingdings = police à changer (tout sélectionner → Wingdings).', 'Braille Unicode (⠁⠃⠉) décodé dans Encodages.', 'Compare symbole par symbole avec une table (images) et compte les fréquences.']],
];
function tabTextHints() {
  return async box => {
    box.append(card('Techniques à faire « à la main »', h('p', { class: 'muted' }, 'Ces cas ne se décodent pas toujours automatiquement : voici quoi regarder et comment procéder. Méthode : 1) lis le texte plusieurs fois à voix haute (anomalie de style, mots étranges) ; 2) regarde la forme (lignes, longueurs, symboles) ; 3) teste les extractions ; 4) passe à l\'Unicode ; 5) pense aux couches d\'encodage.')));
    TEXT_HINTS.forEach(([t, d, steps], i) => box.append(details(t, h('div', {}, h('p', {}, d), h('ol', { class: 'steps' }, steps.map(s => h('li', {}, s)))), i < 2)));
    box.append(card('Outils externes (hors navigateur)', cmd('SNOW (whitespace)', 'stegsnow -C -p "motdepasse" fichier.txt'), cmd('SNOW sans mot de passe/compression', 'stegsnow -S -C fichier.txt'), cmd('Spaces/tabs en fin de ligne (vue)', 'cat -A fichier.txt | head'), cmd('Caractères non-ASCII (grep)', "grep -nP '[^\\x00-\\x7F]' fichier.txt"), cmd('Octets de chaque caractère', 'xxd fichier.txt | head -50'), cmd('Fréquences de lettres', "fold -w1 fichier.txt | sort | uniq -c | sort -rn"), cmd('Différence avec la version originale', 'diff <(fold -w1 original.txt) <(fold -w1 suspect.txt)')));
  };
}

/* ====================== DÉCODEUR TOUT-EN-UN ====================== */
function scrCls(c) { const k = c.codePointAt(0); if (k < 128) return 'A'; if (k >= 0xFF01 && k <= 0xFF5E) return 'F'; if (isInvis(k)) return 'I'; if (k >= 0x1D400 && k <= 0x1D7FF) return 'M'; const sc = scriptOf(c); return sc === 'Greek' ? 'G' : sc === 'Cyrillic' ? 'C' : sc === 'Latin' ? 'L' : 'O'; }
function uniStreams(s) {
  const ch = cp(s), S = {}; const isL = c => /\p{L}/u.test(c);
  const letters = ch.filter(isL), words = s.split(/\s+/).filter(Boolean);
  S['Alphabet de chaque lettre (latin/fullwidth/grec/cyrillique…)'] = letters.map(scrCls);
  S['Lettre remplacée par un homoglyphe ? (toutes les lettres)'] = letters.map(c => scrCls(c) === 'A' ? '0' : '1');
  S['Lettre remplacée ? (seulement les lettres confondables)'] = letters.filter(c => scrCls(c) !== 'A' || HOMO_REV[c]).map(c => scrCls(c) === 'A' ? '0' : '1');
  S['Casse (majuscule=1)'] = letters.filter(c => c.toLowerCase() !== c.toUpperCase()).map(c => c === c.toUpperCase() ? '1' : '0');
  const runs = s.match(/[^\S\n]+/g) || [];
  S['Espaces : longueur de chaque série'] = runs.map(r => String(Math.min(r.length, 6)));
  S['Espaces : type de caractère de chaque série'] = runs.map(r => cp(r).map(c => c.codePointAt(0).toString(16)).join('.'));
  S['Espaces entre mots : double=1 / simple=0'] = (s.match(/\S([^\S\n]+)(?=\S)/g) || []).map(x => /[^\S\n]{2,}|[^ \S\n]/.test(x.slice(1)) ? '1' : '0');
  S['Fin de ligne : espaces/tabs'] = s.split('\n').flatMap(l => cp((l.match(/[^\S\n]*$/) || [''])[0]).map(c => c === '\t' ? '1' : '0'));
  S['Caractères invisibles'] = ch.filter(c => { const k = c.codePointAt(0); return isInvis(k) && !/\s/.test(c) || k === 0xFEFF || k === 0x200B; }).map(c => c.codePointAt(0).toString(16));
  S['Ponctuation (type)'] = ch.filter(c => /[\p{P}\p{S}]/u.test(c)).map(c => c.normalize('NFKC') === c ? c : c + '*');
  S['Tous les caractères (alphabet ou espace)'] = ch.filter(c => c !== '\n').map(c => /\s/.test(c) ? 'S' + (c === ' ' ? '' : c.codePointAt(0).toString(16)) : scrCls(c));
  S['Mots contenant un homoglyphe'] = words.map(w => cp(w).some(c => isL(c) && scrCls(c) !== 'A') ? '1' : '0');
  S['Parité de la longueur des mots'] = words.map(w => String(cp(w).length % 2));
  S['Longueur des mots'] = words.map(w => String(cp(w.replace(/[^\p{L}\p{N}]/gu, '')).length));
  return Object.fromEntries(Object.entries(S).filter(([, v]) => v.length >= 4));
}
function perms(n) { if (n <= 1) return [[0]]; const r = []; const rec = (a, rest) => { if (!rest.length) return r.push(a); rest.forEach((x, i) => rec([...a, x], rest.filter((_, j) => j !== i))); }; rec([], [...Array(n).keys()]); return r; }
function uniDecodeStream(name, sym, expect) {
  const uniq = [...new Set(sym)], k = uniq.length; if (k < 2 || k > 6) return [];
  const bps = Math.ceil(Math.log2(k)), res = [], ps = k <= 4 ? perms(k) : [[...Array(k).keys()]], idx = new Map(uniq.map((u, i) => [u, i]));
  for (const p of ps) {
    const bits0 = sym.map(x => p[idx.get(x)].toString(2).padStart(bps, '0')).join('');
    for (const rev of [0, 1]) {
      const bits = rev ? bits0.split('').reverse().join('') : bits0, arr = Array.from(bits, Number);
      for (const g of [8, 7, 5]) for (let off = 0; off < g; off++) {
        const sl = arr.slice(off); const by = bitsToText(sl, g, true); if (by.length < 3) continue;
        const outs = g === 5 ? [by.map(v => v < 26 ? String.fromCharCode(97 + v) : '?').join(''), by.map(v => v >= 1 && v <= 26 ? String.fromCharCode(96 + v) : '?').join('')] : [by.map(v => String.fromCharCode(v)).join('')];
        for (const o of outs) {
          if (o.length < 3 || /\?/.test(o) && g === 5) continue; const dist = new Set(o).size; if (dist < Math.min(4, o.length) || (o.length > 6 && dist / o.length < 0.3)) continue;
          const pr = [...o].filter(c => c >= ' ' && c <= '~').length / o.length; if (pr < 1) continue;
          const lt = (o.match(/[A-Za-z ]/g) || []).length / o.length; if (lt < 0.6) continue;
          if (o.length >= 6) { const cnt = {}; for (const ch of o) cnt[ch] = (cnt[ch] || 0) + 1; if (Math.max(...Object.values(cnt)) / o.length > 0.3) continue; if (!/(the|and|at|on|of|to|is|you|rendez|vous|le|la|les|des|est|que|flag|ctf|key|pass|http|secret|hello|message|bonjour)/i.test(o)) continue; }
        let sc = o.length >= 6 ? textScore(o) + (/[A-Z]/.test(o.slice(1)) && /[a-z]/.test(o) && !/\s/.test(o) ? -30 : 0) + Math.min(o.length, 40) * 0.5 : (g === 8 && off === 0 && !rev && /^[\x20-\x7e]+$/.test(o) && lt >= 0.6 ? 90 : 0);
          if (expect && o.toLowerCase().includes(expect.toLowerCase())) sc += 500; if (sc > (g === 5 ? 95 : 85) || (o.length < 6 && sc >= 70)) res.push({ name, g, off, rev, perm: uniq.map((u, i) => u + '→' + p[i]).join(' '), text: o, sc });
        }
      }
    }
  }
  return res;
}
function uniDecode(s, expect) {
  const st = uniStreams(s), res = []; const bin = Object.entries(st).filter(([, v]) => new Set(v).size === 2 && v.every(x => x === '0' || x === '1'));
  const all = { ...st };
  for (let i = 0; i < bin.length; i++) for (let j = 0; j < bin.length; j++) if (i !== j) all[bin[i][0].split(' ')[0] + '… + ' + bin[j][0].split(' ')[0] + '…'] = bin[i][1].concat(bin[j][1]);
  all['Tous les canaux binaires à la suite'] = bin.flatMap(b => b[1]);
  for (const [n, v] of Object.entries(all)) res.push(...uniDecodeStream(n, v, expect));
  const seen = new Set(), uniq = []; res.sort((a, b) => b.sc - a.sc).forEach(r => { if (!seen.has(r.text)) { seen.add(r.text); uniq.push(r); } });
  return { streams: st, results: uniq.slice(0, 15) };
}

/* Décodeur exact de « Steg of the Dump » (holloway.nz/steg) */
const HW = (() => {
  const fw = c => String.fromCharCode(c.charCodeAt(0) + 0xFEE0), H = {};
  for (let c = 0x21; c <= 0x7e; c++) { const ch = String.fromCharCode(c); if (ch === '#') continue; H[ch] = [(0xFEE0 + c).toString(16).toUpperCase()]; }
  const add = (k, l) => H[k].push(...l);
  add('A', ['0391', '0410']); add('B', ['0392', '0412']); add('C', ['03F9', '216D']); add('E', ['0395', '0415']); add('H', ['0397', '041D']); add('I', ['0399', '0406']); add('K', ['039A', '212A']); add('M', ['039C', '041C']); add('O', ['039F', '041E']); add('P', ['03A1', '0420']); add('T', ['03A4', '0422']); add('V', ['0474', '2164']); add('X', ['03A7', '2169']); add('Y', ['03A5', '04AE']);
  add('c', ['03F2', '0441']); add('i', ['0456', '2170']); add('o', ['03BF', '043E']); add('v', ['03BD', '2174']); add('x', ['0445', '2179']);
  H[' '] = ['2000', '2001', '2002', '2003', '2004', '2005', '2006', '2007', '2008', '2009', '200A', '2028', '2029', '202F', '205F'];
  const ALPHA = " abcdefghijklmnopqrstuvwxyz123456789'0.:/\\%-_?&;".split(''), AB = ALPHA.length.toString(2).length;
  const zp = (v, l) => (new Array(l).join('0') + v).substr(-l, l), LK = {};
  for (const [c, o] of Object.entries(H)) { const bl = (o.length + 1).toString(2).length - 1; LK[c] = zp('0', bl); o.forEach((x, i) => LK[String.fromCharCode(parseInt(x, 16))] = zp((i + 1).toString(2), bl)); }
  return { decode(t) { let b = '', used = 0; for (const c of t) if (LK[c]) { b += LK[c]; used++; } let r = ''; while (b.length) { const d = parseInt(zp(b.substr(0, AB), AB), 2); if (ALPHA[d]) r += ALPHA[d]; b = b.substr(AB); } return { text: r, used }; }, AB };
})();
function tabUniversal() {
  return async box => {
    const tb = textBox(7), exp = txt('Message attendu (facultatif — améliore la recherche)', '', 320, 'ex: rendezvous'), res = h('div');
    function run() {
      const s = tb.t.value, nodes = []; if (!s) return;
      const { streams, results } = uniDecode(s, exp.q.value.trim());
      const F = [];
      const tags = cp(s).filter(c => isTag(c.codePointAt(0))); if (tags.length) F.push(h('div', {}, finding('bad', 'Caractères Tag : message ASCII invisible'), out(tags.map(c => String.fromCharCode(c.codePointAt(0) - 0xE0000)).join(''))));
      const vs = cp(s).filter(c => isVS(c.codePointAt(0))); if (vs.length) F.push(h('div', {}, finding('bad', 'Sélecteurs de variation : octets cachés'), out(bytesToStr(Uint8Array.from(vs.map(c => { const k = c.codePointAt(0); return k >= 0xE0100 ? k - 0xE0100 + 16 : k - 0xFE00; }))))));
      nodes.push(...F);
      nodes.push(h('h3', {}, '1. Traduction directe des homoglyphes'), out(deHomo(s).replace(/[ \t]{2,}/g, ' ')));
      { const hw = HW.decode(s), nonAsciiSp = [...s].filter(c => /[\u2000-\u200a\u2028\u2029\u202f\u205f]/.test(c)).length, sp = (s.match(/ /g) || []).length;
        nodes.push(h('h3', {}, '2. Décodage « Steg of the Dump » (holloway.nz/steg)'), out(hw.text.trim() ? hw.text : '(vide)'));
        if (sp > 3 && !nonAsciiSp) nodes.push(finding('warn', 'Les espaces sont tous des espaces ASCII : cet outil cache 4 bits dans CHAQUE espace (espaces cadratin/fine/insécable…). Le copier-coller les a probablement normalisés, donc le message est perdu. Recopie le texte depuis la zone de texte du site (Ctrl+A, Ctrl+C) sans passer par un messager/éditeur qui nettoie les espaces.')); }
      nodes.push(h('h3', {}, '3. Messages cachés trouvés (autres codages)'));
      if (results.length) nodes.push(h('p', { class: 'muted' }, 'Résultats classés par lisibilité. Chaque ligne = un canal + une règle de décodage (groupes de bits, ordre, polarité).'), table(['Score', 'Canal', 'Règle', 'Texte décodé'], results.map(r => [r.sc.toFixed(0), r.name, `${r.g} bits, décalage ${r.off}${r.rev ? ', inversé' : ''} · ${r.perm}`, h('b', {}, r.text.slice(0, 120))])));
      else nodes.push(finding('warn', 'Aucun texte lisible trouvé avec les codages simples.', 'Le message est peut-être compressé, chiffré, ou stocké dans des caractères perdus au copier-coller. Charge le fichier d\'origine plutôt qu\'un texte collé.'));
      const bitsCap = Object.values(streams).reduce((a, v) => a + v.length * Math.log2(Math.max(2, new Set(v).size)), 0);
      nodes.push(h('h3', {}, '3. Canaux détectés'), table(['Canal', 'Éléments', 'Valeurs distinctes', 'Aperçu'], Object.entries(streams).map(([n, v]) => [n, '' + v.length, '' + new Set(v).size, v.slice(0, 40).join(' ')])), h('p', { class: 'muted' }, `Capacité maximale théorique (tous canaux, ≈ ${Math.round(bitsCap)} bits ≈ ${Math.floor(bitsCap / 8)} caractères ASCII — en pratique bien moins car les canaux se recoupent).`));
      res.replaceChildren(...nodes);
    }
    box.append(card('Décodeur tout-en-un', h('p', { class: 'muted' }, 'Prend en compte tous les canaux d\'un coup : homoglyphes (chaque alphabet : latin, fullwidth, grec, cyrillique), espaces (simples/doubles/spéciaux), caractères invisibles, casse, ponctuation. Essaie les groupements 5/7/8 bits, tous les ordres et polarités, et classe ce qui ressemble à du texte.'), tb, h('div', { class: 'row' }, exp, btn('Décoder', run, 'pri')), res)); if (tb.t.value) run();
  };
}
