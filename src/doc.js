/* ====================== DOCUMENTS : PDF / OFFICE / HTML ====================== */
function pdfStr(x) { if (!x) return ''; if (x[0] === '<') { const hx = x.slice(1, -1).replace(/\s/g, ''); const by = Uint8Array.from((hx.match(/../g) || []).map(v => parseInt(v, 16))); return by[0] === 0xFE && by[1] === 0xFF ? new TextDecoder('utf-16be').decode(by.subarray(2)) : latin1(by); } let t = x.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3}|\r?\n)/g, (m, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c] ?? (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ''))); if (t.charCodeAt(0) === 0xFE && t.charCodeAt(1) === 0xFF) t = new TextDecoder('utf-16be').decode(fromLatin1(t.slice(2))); return t; }
async function pdfAnalyze(b) {
  const s = latin1(b), r = { version: (s.match(/%PDF-(\d\.\d)/) || [])[1], eofs: [...s.matchAll(/%%EOF/g)].map(m => m.index), objs: [], info: {}, kw: {} };
  const re = /(\d+)\s+(\d+)\s+obj\b/g; let m; let guard = 0;
  while ((m = re.exec(s)) && guard++ < 20000) {
    const st = m.index + m[0].length, e = s.indexOf('endobj', st); const body = s.slice(st, e < 0 ? Math.min(s.length, st + 5000) : e); const o = { num: +m[1], gen: +m[2], off: m.index, dict: body.slice(0, 600), stream: null };
    const si = body.indexOf('stream'); if (si >= 0 && /^stream\r?\n/.test(body.slice(si, si + 8)) || (si >= 0 && body.slice(si + 6, si + 8) === '\r\n')) {
      let ds = st + si + 6; if (s[ds] === '\r') ds++; if (s[ds] === '\n') ds++; const dict = body.slice(0, si); let de = s.indexOf('endstream', ds); const L = (dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/) || [])[1]; if (L && ds + +L <= (de < 0 ? b.length : de + 2)) de = ds + +L; if (de < 0) de = Math.min(b.length, ds + 1e6);
      o.dict = dict.slice(0, 800); o.raw = b.subarray(ds, de); const fm = dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/); o.filters = fm ? (fm[1].match(/\/\w+/g) || []).map(x => x.slice(1)) : []; o.type = /\/Subtype\s*\/Image/.test(dict) ? 'Image' : /\/EmbeddedFile/.test(dict) ? 'FICHIER INCORPORÉ' : /\/ObjStm/.test(dict) ? 'ObjStm' : /\/XRef/.test(dict) ? 'XRef' : /\/FontFile|\/Length1/.test(dict) ? 'Police' : /\/Metadata/.test(dict) ? 'XMP' : /\/Type\s*\/XObject/.test(dict) ? 'XObject' : 'flux';
      o.stream = true;
    }
    r.objs.push(o);
  }
  for (const o of r.objs) if (o.stream) { o.dec = null; if (!o.filters.length) o.dec = o.raw; else if (o.filters[0] === 'FlateDecode' || o.filters[0] === 'Fl') { o.dec = await inflate(o.raw, 'deflate'); if (o.filters.length > 1) o.partial = true; } else if (o.filters[0] === 'DCTDecode') o.dec = o.raw; }
  const all = s + r.objs.filter(o => o.dec && o.type === 'ObjStm').map(o => latin1(o.dec)).join('\n');
  for (const k of ['JavaScript', 'JS', 'OpenAction', 'AA', 'Launch', 'EmbeddedFile', 'EmbeddedFiles', 'Filespec', 'URI', 'SubmitForm', 'AcroForm', 'XFA', 'RichMedia', 'ObjStm', 'Encrypt', 'OCG', 'Annots', 'Hidden', 'Redact', 'GoToR', 'ImportData', 'JBIG2Decode', 'Names', 'Metadata']) { const n = (all.match(new RegExp('/' + k + '(?![A-Za-z])', 'g')) || []).length; if (n) r.kw[k] = n; }
  const ir = /\/(Title|Author|Subject|Keywords|Creator|Producer|CreationDate|ModDate)\s*(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>)/g; while ((m = ir.exec(all))) (r.info[m[1]] = r.info[m[1]] || []).push(pdfStr(m[2]));
  r.xmp = findXmp(b);
  // texte
  r.text = []; for (const o of r.objs) { if (!o.dec || o.type !== 'flux') continue; const t = latin1(o.dec); if (!/\bBT\b/.test(t)) continue; const parts = []; const rx = /\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj/g; let q; while ((q = rx.exec(t))) { if (q[1] != null) parts.push(pdfStr('(' + q[1] + ')')); else if (q[2] != null) parts.push((q[2].match(/\((?:\\.|[^\\)])*\)/g) || []).map(x => pdfStr(x)).join('')); else parts.push(pdfStr('<' + q[3] + '>')); }
    const flags = []; if (/\b3\s+Tr\b/.test(t)) flags.push('rendu texte invisible (3 Tr)'); if (/\b1\s+1\s+1\s+rg\b|\b1\s+g\b/.test(t)) flags.push('couleur blanche'); if (/\b0\s+Tf\b/.test(t)) flags.push('police taille 0'); if (/-?\d{4,}\s+-?\d{3,}\s+Td/.test(t) || /-\d{3,}\s+-?\d+\s+Td/.test(t)) flags.push('texte hors page ?'); r.text.push({ num: o.num, text: parts.join(' '), flags }); }
  return r;
}
function tabPdf() {
  return async box => {
    const f = needFile(box); if (!f) return; const b = f.bytes; if (latin1(b, 0, 5) !== '%PDF-') return box.append(finding('warn', 'Ce fichier n\'est pas un PDF (pas de %PDF- en tête). Il y a peut-être du contenu avant : regarde la page Fichier brut → Signatures.'));
    const wait = h('p', { class: 'muted' }, 'Analyse du PDF…'); box.append(wait); const r = await pdfAnalyze(b); wait.remove();
    const F = []; if (r.eofs.length > 1) F.push(['bad', `${r.eofs.length} marqueurs %%EOF : mises à jour incrémentales → les versions précédentes (contenu « supprimé ») sont récupérables.`]);
    const risky = { JavaScript: 'JavaScript', JS: 'JavaScript', OpenAction: 'action à l\'ouverture', Launch: 'lancement de programme', EmbeddedFile: 'fichier incorporé', EmbeddedFiles: 'fichiers incorporés', OCG: 'calques (peuvent être masqués)', XFA: 'formulaire XFA', RichMedia: 'média riche', Encrypt: 'chiffré', ObjStm: 'flux d\'objets compressés' };
    for (const k in r.kw) if (risky[k]) F.push([['Launch', 'JavaScript', 'JS', 'EmbeddedFile', 'EmbeddedFiles'].includes(k) ? 'bad' : 'warn', `/${k} ×${r.kw[k]} — ${risky[k]}`]);
    const end = logicalEnd(b); if (end && end < b.length) F.push(['bad', (b.length - end) + ' octets après le dernier %%EOF.']);
    const emb = r.objs.filter(o => o.type === 'FICHIER INCORPORÉ'); if (emb.length) F.push(['bad', emb.length + ' fichier(s) incorporé(s) : voir tableau des flux.']);
    const hid = r.text.filter(t => t.flags.length); if (hid.length) F.push(['bad', 'Texte potentiellement caché (blanc/invisible/hors page) dans ' + hid.length + ' flux.']);
    if (!F.length) F.push(['ok', 'Aucune anomalie évidente dans la structure PDF.']);
    box.append(card('Résumé', kv([['Version', r.version], ['Objets', r.objs.length], ['Flux', r.objs.filter(o => o.stream).length], ['Révisions (%%EOF)', r.eofs.length]]), renderFindings(F)));
    if (Object.keys(r.info).length) box.append(card('Informations du document', kv(Object.entries(r.info).map(([k, v]) => [k, v.join(' | ')]))));
    if (r.xmp) box.append(card('Métadonnées XMP', out(r.xmp.slice(0, 5000))));
    if (Object.keys(r.kw).length) box.append(card('Mots-clés PDF', table(['Clé', 'Occurrences'], Object.entries(r.kw).map(([k, v]) => ['/' + k, '' + v]))));
    if (r.eofs.length > 1) box.append(card('Révisions précédentes', h('p', { class: 'muted' }, 'Chaque version complète du fichier jusqu\'à un %%EOF. Ouvre-les pour voir ce qui existait avant les modifications.'), r.eofs.slice(0, -1).map((e, i) => h('div', { class: 'row' }, 'Version ' + (i + 1) + ' → offset ' + (e + 5), dl('revision_' + (i + 1) + '.pdf', b.subarray(0, e + 6), '⬇ Télécharger')))));
    if (r.text.length) box.append(card('Texte des flux de contenu (extraction brute)', h('p', { class: 'muted' }, 'Le texte réellement présent dans le fichier, même s\'il est blanc/caché à l\'affichage. Les ⚠ signalent un texte potentiellement invisible.'), r.text.map(t => h('div', {}, h('b', {}, 'Objet ' + t.num + (t.flags.length ? ' ⚠ ' + t.flags.join(', ') : '')), out(t.text.slice(0, 3000) || '(vide)')))));
    const prev = h('div'); const streams = r.objs.filter(o => o.stream);
    box.append(card('Flux (streams)', table(['Obj', 'Type', 'Filtres', 'Taille brute', 'Décodé', 'Actions'], streams.slice(0, 400).map(o => [o.num + ' ' + o.gen, o.type, o.filters.join('+') || '—', '' + o.raw.length, o.dec ? '' + o.dec.length : (o.filters.length ? 'filtre non géré' : '—'), h('span', {}, btn('Voir', () => { const d = o.dec || o.raw; const sg = sigAt(d); prev.replaceChildren(h('b', {}, `Objet ${o.num} — ${sg ? sg.n : printable(d) > .9 ? 'texte' : 'binaire'}`), h('p', { class: 'muted mono' }, o.dict.replace(/\s+/g, ' ').slice(0, 300)), out(printable(d.subarray(0, 4000)) > .85 ? latin1(d.subarray(0, 12000)) : hexdump(d, 0, 512)), dl('obj' + o.num + (sg ? '.' + sg.ext : '.bin'), d)); }, 'sm'), ' ', dl('obj' + o.num + '.bin', o.dec || o.raw, '⬇'))])), prev));
    box.append(card('Aperçu rendu', btn('Ouvrir le PDF dans un nouvel onglet', () => window.open(fileUrl(), '_blank'), 'sm'), h('p', { class: 'muted' }, 'Compare le rendu avec le texte extrait ci-dessus : les différences révèlent du contenu masqué. Essaie aussi Ctrl+A / Ctrl+F dans le lecteur.')));
  };
}

/* ---------- Office / OpenDocument (ZIP) ---------- */
async function ooxmlAnalyze(box, f, z) {
  const names = z.entries.map(e => e.name), has = n => names.some(x => x === n || x.startsWith(n)); const get = async n => { const e = z.entries.find(x => x.name === n); if (!e) return null; const d = await zipExtract(f.bytes, e); return d ? bytesToStr(d) : null; };
  const kind = has('word/') ? 'Word (docx)' : has('xl/') ? 'Excel (xlsx)' : has('ppt/') ? 'PowerPoint (pptx)' : has('content.xml') && has('meta.xml') ? 'OpenDocument' : null; if (!kind) return;
  const nodes = [], F = []; const tag = (x, t) => ((x.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')) || [])[1] || '');
  const core = await get('docProps/core.xml'), app = await get('docProps/app.xml'), custom = await get('docProps/custom.xml'), meta = await get('meta.xml');
  if (core) nodes.push(h('h3', {}, 'docProps/core.xml'), kv(['dc:creator', 'cp:lastModifiedBy', 'dc:title', 'dc:subject', 'cp:keywords', 'dc:description', 'cp:category', 'dcterms:created', 'dcterms:modified', 'cp:revision'].map(t => [t, tag(core, t)])));
  if (app) nodes.push(h('h3', {}, 'docProps/app.xml'), kv(['Application', 'AppVersion', 'Company', 'Manager', 'Template', 'TotalTime', 'Words', 'Pages'].map(t => [t, tag(app, t)])));
  if (custom) { F.push(['warn', 'Propriétés personnalisées (docProps/custom.xml) présentes.']); nodes.push(h('h3', {}, 'custom.xml'), out(custom.slice(0, 3000))); }
  if (meta) nodes.push(h('h3', {}, 'meta.xml'), out(meta.slice(0, 3000)));
  for (const n of names) { if (/^(word|ppt|xl)\/embeddings\//.test(n) || /vbaProject\.bin$/.test(n) || /^customXml\//.test(n) || /\/(comments|commentAuthors)\.xml$/.test(n) || /activeX/.test(n) || /\.(bin|exe|zip|dll|ps1)$/i.test(n)) F.push(['warn', 'Entrée notable : ' + n]); }
  const media = names.filter(n => /\/media\//.test(n)); if (media.length) F.push(['info', media.length + ' fichier(s) média : ' + media.slice(0, 8).join(', ') + ' (analyse chacun comme une image !)']);
  const doc = await get(kind.startsWith('Word') ? 'word/document.xml' : kind.startsWith('OpenD') ? 'content.xml' : null);
  if (doc) { if (/<w:vanish\b/.test(doc)) F.push(['bad', 'Texte masqué (w:vanish) dans le document.']); if (/w:color w:val="FFFFFF"/i.test(doc)) F.push(['bad', 'Texte en blanc (FFFFFF).']); if (/<w:(ins|del)\b/.test(doc)) F.push(['warn', 'Révisions suivies (w:ins / w:del) : contenu supprimé encore présent.']); if (/<w:sz w:val="[12]"/.test(doc)) F.push(['warn', 'Texte de taille minuscule.']); nodes.push(h('h3', {}, 'Texte brut du document (balises retirées)'), out(doc.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').slice(0, 6000))); }
  if (kind.startsWith('Excel')) { const wb = await get('xl/workbook.xml'); if (wb && /state="(hidden|veryHidden)"/.test(wb)) F.push(['bad', 'Feuille(s) masquée(s) : ' + (wb.match(/<sheet [^>]*state="(?:very)?[Hh]idden"[^>]*>/g) || []).join(' ')]); const ss = await get('xl/sharedStrings.xml'); if (ss) nodes.push(h('h3', {}, 'Chaînes partagées (peuvent contenir du texte non affiché)'), out(ss.replace(/<\/si>/g, '\n').replace(/<[^>]+>/g, '').slice(0, 6000))); for (const n of names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) { const s = await get(n); if (s && /(hidden="1")/.test(s)) F.push(['warn', n + ' : lignes/colonnes masquées.']); } }
  if (kind.startsWith('PowerPoint')) { const nt = names.filter(n => /notesSlides\/notesSlide/.test(n)); if (nt.length) F.push(['info', nt.length + ' page(s) de notes du présentateur.']); for (const n of names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))) { const s = await get(n); if (s && /show="0"/.test(s)) F.push(['bad', n + ' : diapositive masquée.']); } }
  box.append(card('Analyse ' + kind, renderFindings(F.length ? F : [['ok', 'Rien de suspect dans les métadonnées et la structure.']]), nodes));
}
function tabOffice() { return async box => { const f = needFile(box); if (!f) return; const zb = h('div'); const z = zipUI(zb, f); if (z && z.entries.length) { await ooxmlAnalyze(box, f, z); box.append(zb); } else if (z) box.append(zb); else if (f.info.name.startsWith('OLE2')) box.append(card('Ancien format Office (OLE2)', h('p', {}, 'Les .doc/.xls/.ppt sont des conteneurs OLE : les données cachées sont dans les flux et les macros.'), cmd('', 'olevba fichier.doc'), cmd('', 'oledump.py fichier.doc'), cmd('', 'strings -n 6 -e l fichier.doc'), cmd('', 'exiftool fichier.doc'))); else box.append(finding('warn', 'Ce n\'est pas un conteneur ZIP/OOXML.')); }; }
function tabZipDoc() { return async box => { const f = needFile(box); if (!f) return; zipUI(box, f); }; }

/* ---------- HTML / SVG / XML ---------- */
function tabHtml() {
  return async box => {
    const tb = textBox(10, 'Colle le code HTML/SVG/XML ou charge un fichier…'), res = h('div');
    if (FILE.cur && (FILE.cur.info.kind === 'doc' && /HTML|SVG/.test(FILE.cur.info.name)) && !window.TEXTBUF) { tb.t.value = bytesToStr(FILE.cur.bytes); window.TEXTBUF = tb.t.value; }
    function run() {
      const s = tb.t.value, F = [], nodes = [];
      const cm = s.match(/<!--[\s\S]*?-->/g) || []; if (cm.length) F.push(['warn', cm.length + ' commentaire(s) HTML.']);
      const hid = s.match(/<[^>]+(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|\bhidden\b|aria-hidden|type=["']hidden["']|left\s*:\s*-\d{3,})[^>]*>[^<]*/gi) || []; if (hid.length) F.push(['bad', hid.length + ' élément(s) masqué(s) (display:none, hidden, taille 0, hors écran…).']);
      const white = s.match(/color\s*:\s*(?:#fff(?:fff)?|white|rgb\(255,\s*255,\s*255\))[^"'>]*/gi) || []; if (white.length) F.push(['warn', white.length + ' texte(s) en blanc (peut se confondre avec le fond).']);
      const data = s.match(/data:[a-z\/+\-]+;base64,[A-Za-z0-9+\/=]{40,}/g) || []; if (data.length) F.push(['bad', data.length + ' URI data: base64 (fichiers incorporés).']);
      const cd = s.match(/<!\[CDATA\[[\s\S]*?\]\]>/g) || []; if (cd.length) F.push(['info', cd.length + ' section(s) CDATA.']);
      const scripts = s.match(/<script[\s\S]*?<\/script>/gi) || []; if (scripts.length) F.push(['info', scripts.length + ' balise(s) script.']);
      const metas = s.match(/<meta[^>]+>/gi) || []; const long = s.match(/\b[\w-]+=["'][^"']{200,}["']/g) || []; if (long.length) F.push(['warn', long.length + ' attribut(s) très long(s) (données encodées ?).']);
      if (/<svg/i.test(s)) { const out_ = s.match(/<(?:text|desc|title|metadata)[\s\S]*?<\/(?:text|desc|title|metadata)>/gi) || []; if (out_.length) F.push(['info', out_.length + ' éléments texte/desc/metadata SVG.']); if (/<image[^>]+href=["']data:/i.test(s)) F.push(['bad', 'Image bitmap incorporée dans le SVG (data: URI) — extrais-la.']); }
      const trail = s.match(/\s{20,}$/); if (trail) F.push(['warn', 'Beaucoup d\'espaces/lignes vides en fin de fichier.']);
      if (!F.length) F.push(['ok', 'Rien d\'évident. Regarde quand même le rendu vs le source.']);
      nodes.push(renderFindings(F));
      if (cm.length) nodes.push(h('h3', {}, 'Commentaires'), out(cm.join('\n').slice(0, 5000)));
      if (hid.length) nodes.push(h('h3', {}, 'Éléments masqués'), out(hid.join('\n').slice(0, 5000)));
      if (data.length) nodes.push(h('h3', {}, 'Data URI'), table(['Début', ''], data.map(d => [d.slice(0, 60) + '…', btn('Décoder & télécharger', () => { const mm = d.match(/^data:([^;]+);base64,(.*)$/); const by = fromLatin1(atob(mm[2])); download('embedded.' + (sigAt(by)?.ext || 'bin'), by); }, 'sm')])));
      if (metas.length) nodes.push(h('h3', {}, 'Balises meta'), out(metas.join('\n')));
      try { const doc = new DOMParser().parseFromString(s, /<svg|<\?xml/i.test(s) ? 'image/svg+xml' : 'text/html'); const txt = (doc.body || doc.documentElement).textContent.replace(/\s+/g, ' ').trim(); nodes.push(h('h3', {}, 'Texte complet (y compris masqué)'), out(txt.slice(0, 5000))); } catch (e) { }
      res.replaceChildren(...nodes);
    }
    box.append(card('Inspecteur HTML / SVG / XML', h('p', { class: 'muted' }, 'Recherche commentaires, contenu masqué, texte blanc, data-URI base64, attributs gonflés.'), tb, btn('Analyser', run, 'pri')), res); if (tb.t.value) run();
  };
}

EXTRA_TRIAGE.doc = async (box, f) => {
  const b = f.bytes;
  if (latin1(b, 0, 5) === '%PDF-') { box.append(finding('info', 'PDF : va dans l\'onglet « PDF » pour l\'analyse complète (révisions, flux, texte caché).'), btn('Ouvrir l\'analyse PDF', () => go('doc/pdf'), 'pri')); }
  else if (b[0] === 0x50 && b[1] === 0x4B) { const z = parseZip(b); if (z.entries.length) box.append(finding('info', `Archive ZIP/OOXML (${z.entries.length} entrées).`), btn('Analyse Office / ZIP', () => go('doc/office'), 'pri')); }
};
