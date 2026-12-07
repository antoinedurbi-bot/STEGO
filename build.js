// Assemble src/* en un unique index.html autonome (aucune dépendance, aucun hébergement).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'src');
const js = ['core', 'generic', 'image', 'audio', 'text', 'doc', 'video', 'guides', 'main'].map(f => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n;\n').replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>STEGO.lab — boîte à outils de stéganographie</title>
<style>${css}</style></head>
<body>
<header class="top"><div class="logo">STEGO<span>.lab</span></div><div class="crumbs" id="crumbs"></div><div id="filebar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"></div></header>
<main id="app"></main>
<script>${js}</script>
</body></html>`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html :', (html.length / 1024).toFixed(0), 'Ko');
