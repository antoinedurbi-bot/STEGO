/* ====================== VIDÉO ====================== */
const MP4_CONT = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta', 'edts', 'dinf', 'mvex', 'moof', 'traf', 'ilst', 'meta', 'covr', 'aART', 'sinf', 'schi']);
function mp4Boxes(b, s = 0, e = b.length, depth = 0, out = []) {
  let p = s;
  while (p + 8 <= e && out.length < 3000) {
    let size = u32(b, p, false); const type = latin1(b, p + 4, p + 8); let hl = 8;
    if (size === 1) { size = u32(b, p + 8, false) * 4294967296 + u32(b, p + 12, false); hl = 16; } else if (size === 0) size = e - p;
    if (size < hl || !/^[\x20-\x7e\xa9]{4}$/.test(type)) break; size = Math.min(size, e - p);
    out.push({ type, off: p, size, depth, hl });
    if (MP4_CONT.has(type) || type[0] === '\xa9') mp4Boxes(b, p + hl + (type === 'meta' ? 4 : 0), p + size, depth + 1, out);
    p += size;
  }
  out.end = p; return out;
}
function mp4Nodes(b) {
  const bx = mp4Boxes(b), nodes = [], F = []; const top = bx.filter(x => x.depth === 0); const end = top.length ? top[top.length - 1].off + top[top.length - 1].size : 0;
  const tracks = []; const rows = bx.map(x => {
    let info = ''; const d = b.subarray(x.off + x.hl, x.off + x.size);
    if (x.type === 'ftyp') info = 'marque ' + latin1(d, 0, 4) + ' · compatibles ' + latin1(d, 8, Math.min(d.length, 40));
    else if (x.type === 'hdlr') { const t = latin1(d, 8, 12); tracks.push(t); info = 'type de piste : ' + t + ' ' + latin1(d, 24, Math.min(d.length, 60)).replace(/[^\x20-\x7e]/g, ''); }
    else if (x.type === 'mvhd') { const ts = u32(d, 12, false), du = u32(d, 16, false); info = 'durée ' + (du / ts).toFixed(2) + ' s'; }
    else if (x.type === 'uuid') info = 'GUID ' + hex(d.subarray(0, 16), ''); else if (x.type === 'data' && x.depth > 0) info = bytesToStr(d.subarray(8)).slice(0, 120);
    else if (['free', 'skip', 'wide'].includes(x.type)) { if (d.some(v => v)) { info = 'NON NUL : ' + visible(d, 80); F.push(['bad', `Boîte « ${x.type} » à l'offset ${x.off} contient des données non nulles (${d.length} octets) : zone de remplissage détournée ?`]); } else info = 'zéros (' + d.length + ')'; }
    else if (x.type === 'mdat') info = 'données médias';
    return ['  '.repeat(x.depth) + x.type, '0x' + x.off.toString(16), '' + x.size, info];
  });
  if (end && end < b.length) { const extra = b.subarray(end); if (extra.some(v => v)) F.push(['bad', `${b.length - end} octets après la dernière boîte MP4 (offset ${end}) : données ajoutées (ZIP, texte, fichier…).`]); }
  for (const t of tracks) if (['text', 'sbtl', 'subt', 'tmcd', 'meta', 'priv', 'data', 'gpmd'].includes(t)) F.push(['warn', 'Piste de type « ' + t + ' » (sous-titres/données) : extrais-la avec ffmpeg (voir Guide).']);
  if (tracks.filter(t => t === 'soun').length > 1) F.push(['warn', 'Plusieurs pistes audio : écoute/analyse chacune.']); if (tracks.filter(t => t === 'vide').length > 1) F.push(['warn', 'Plusieurs pistes vidéo.']);
  const free = bx.filter(x => x.type === 'udta' || x.type === 'meta'); if (free.length) F.push(['info', 'Métadonnées utilisateur (udta/meta) présentes : lis la colonne « Détail ».']);
  nodes.push(renderFindings(F), h('h3', {}, 'Boîtes MP4 / MOV'), table(['Boîte', 'Offset', 'Taille', 'Détail'], rows)); return nodes;
}
EXTRA_TRIAGE.video = async (box, f) => {
  box.append(card('Lecture', h('video', { controls: true, src: fileUrl(), style: { maxWidth: '100%', maxHeight: '360px', background: '#000' } })));
  if (f.info.name.startsWith('MP4')) box.append(card('Conteneur MP4', ...mp4Nodes(f.bytes)));
  else if (f.info.name.startsWith('Matroska')) box.append(finding('info', 'Matroska/WebM : utilise `mkvinfo` et `mkvextract attachments` (voir Guide) — les fichiers joints et pistes cachées y sont fréquents.'));
};
function tabVidBoxes() { return async box => { const f = needFile(box); if (!f) return; if (f.info.name.startsWith('MP4')) box.append(card('Structure du conteneur', ...mp4Nodes(f.bytes))); else if (f.info.name === 'AVI') { const r = parseRIFF(f.bytes); box.append(card('Chunks RIFF/AVI', table(['ID', 'Taille', 'Offset'], r.chunks.map(c => [c.id + (c.form ? ' (' + c.form + ')' : ''), '' + c.size, '0x' + c.off.toString(16)])))); } else box.append(finding('info', 'Analyseur de conteneur dispo pour MP4/MOV et AVI. Pour MKV/WebM : voir Guide (mkvinfo). Vérifie aussi Fichier brut → Signatures.')); }; }
function tabVidFrames() {
  return async box => {
    const f = needFile(box); if (!f) return;
    const v = h('video', { src: fileUrl(), controls: true, muted: true, style: { maxWidth: '100%', background: '#000' }, preload: 'auto' }), fps = num('Images/s', 25, 1, 120, 1, 70), info = h('span', { class: 'mono muted' }), res = h('div');
    const upd = () => info.textContent = `t = ${v.currentTime.toFixed(3)} s · image ≈ ${Math.round(v.currentTime * +fps.q.value)} · durée ${isFinite(v.duration) ? v.duration.toFixed(2) : '?'} s`;
    v.addEventListener('timeupdate', upd); v.addEventListener('seeked', upd);
    const step = n => { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + n / +fps.q.value)); };
    const cvs = h('div'); const grab = async () => { if (!v.videoWidth) return toast('Vidéo non décodable par le navigateur'); const c = h('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); cvs.replaceChildren(c, h('div', { class: 'row' }, btn('⬇ PNG', async () => download('frame.png', await canvasBlob(c)), 'sm'), btn('Analyser comme image', async () => { const bl = await canvasBlob(c); setFileBytes(new Uint8Array(await bl.arrayBuffer()), 'frame_' + v.currentTime.toFixed(2) + '.png', 'image/png'); go('image/triage'); }, 'sm'))); };
    let cancel = false;
    async function scan() {
      cancel = false; if (!v.videoWidth) return res.replaceChildren(finding('bad', 'Le navigateur ne peut pas décoder cette vidéo (codec non supporté). Extrais les images avec ffmpeg (voir Guide).')); const F = +fps.q.value, dur = v.duration, N = Math.min(4000, Math.floor(dur * F)), c = h('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d', { willReadFrequently: true }); let prev = null; const diffs = [];
      for (let i = 0; i < N && !cancel; i++) { await new Promise(r => { const on = () => { v.removeEventListener('seeked', on); r(); }; v.addEventListener('seeked', on); v.currentTime = i / F + 0.0001; }); x.drawImage(v, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; if (prev) { let s = 0; for (let k = 0; k < d.length; k += 4) s += Math.abs(d[k] - prev[k]) + Math.abs(d[k + 1] - prev[k + 1]) + Math.abs(d[k + 2] - prev[k + 2]); diffs.push([i / F, s / (64 * 36 * 3)]); } prev = d; if (i % 5 === 0) res.replaceChildren(h('p', { class: 'muted' }, `Analyse… ${Math.round(i / N * 100)} %`)); }
      const mean = diffs.reduce((a, b) => a + b[1], 0) / Math.max(1, diffs.length); const top = [...diffs].sort((a, b) => b[1] - a[1]).slice(0, 15);
      res.replaceChildren(h('p', { class: 'muted' }, 'Images dont la différence avec la précédente est la plus forte (coupes, flashs, image insérée). Un saut isolé sur 1 seule image dans un plan fixe = image subliminale/cachée.'), table(['Temps (s)', 'Image n°', 'Écart', ''], top.map(([t, d]) => [t.toFixed(3), '' + Math.round(t * F), d.toFixed(1) + (d > mean * 4 ? ' ⚠' : ''), btn('Aller', () => { v.currentTime = t; v.scrollIntoView(); }, 'sm')])));
    }
    box.append(card('Lecteur image par image', v, h('div', { class: 'row' }, btn('⏮ −10', () => step(-10), 'sm'), btn('◀ −1', () => step(-1), 'sm'), btn('+1 ▶', () => step(1), 'sm'), btn('+10 ⏭', () => step(10), 'sm'), fps, btn('📸 Capturer', grab, 'pri'), info), cvs),
      card('Détecter les images « bizarres » (flash, insertion)', h('p', { class: 'muted' }, 'Parcourt la vidéo image par image et signale les plus forts changements. Durée max ≈ 4000 images.'), h('div', { class: 'row' }, btn('Scanner', scan, 'pri'), btn('Annuler', () => cancel = true, 'sm')), res));
  };
}
function tabVidAudio() { return async box => { const f = needFile(box); if (!f) return; box.append(card('Piste audio de la vidéo', h('p', {}, 'L\'audio d\'une vidéo est un support classique : spectrogramme (texte dessiné), SSTV, Morse, DTMF…'), h('p', { class: 'muted' }, 'Les outils Audio essaient de décoder directement ce fichier (fonctionne avec la plupart des MP4/WebM). Sinon : extrais avec ffmpeg (voir Guide).'), h('div', { class: 'row' }, btn('→ Spectrogramme', () => go('audio/spec'), 'pri'), btn('→ Morse & DTMF', () => go('audio/morse')), btn('→ Forme d\'onde', () => go('audio/wave'))), cmd('Extraire en WAV', `ffmpeg -i "${f.name}" -vn -acodec pcm_s16le audio.wav`))); }; }
