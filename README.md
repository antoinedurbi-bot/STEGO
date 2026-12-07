# STEGO.lab

Boîte à outils de stéganographie / analyse de fichiers **100 % locale** : un seul fichier `index.html`,
sans serveur, sans dépendance, sans réseau. Double-clique dessus (Chrome, Edge, Firefox récents) et dépose un fichier.

Rien n'est envoyé nulle part : tout est calculé dans le navigateur.

## Contenu

| Catégorie | Outils intégrés |
|---|---|
| **Image** | Triage auto, EXIF/XMP/commentaires/chunks texte, structure PNG/JPEG/GIF/BMP, réparation des dimensions PNG (CRC), plans de bits + filtres (type Stegsolve), extraction LSB manuelle + brute-force des paramètres, χ², carte d'aléa LSB, histogramme, palette PNG, ELA, cacher/lire un message LSB, comparer deux images |
| **Audio** | Triage, tags ID3 / chunks WAV / blocs FLAC, spectrogramme (FFT, palettes, log/lin, plage), forme d'onde, L−R, inverser/ralentir/accélérer, LSB WAV + brute-force, décodeur Morse, DTMF, fréquence dominante, cacher dans un WAV |
| **Texte** | Inspecteur Unicode, zéro-largeur / caractères Tag / variation selectors, homoglyphes, whitespace (SNOW) & casse, extracteur acrostiche / 1 mot sur N / longueurs, pipeline d'encodages (base64/32/58/85, hex, binaire, Morse, Bacon, Vigenère, rail fence, Polybius, NATO…) + **Magic**, cacher dans du texte, aide-mémoire des techniques « à la main » |
| **Documents** | PDF (révisions %%EOF, flux décompressés, texte caché, JavaScript, pièces jointes), Office/OpenDocument/ZIP (métadonnées, texte masqué, macros, trous dans l'archive), HTML/SVG |
| **Vidéo** | Boîtes MP4/MOV, lecteur image par image, détection d'images « bizarres », lien vers les outils audio |
| **Fichier brut** | Hex, strings, signatures/carving, entropie, octets→image, XOR brute-force, ZIP |

Chaque catégorie a un onglet **Guide pas à pas** : méthode, commandes à copier pour les cas que le navigateur ne couvre pas
(steghide, stegseek, outguess, jsteg, F5, OpenStego, zsteg, binwalk, DeepSound, SSTV, MP3Stego, pdf-parser, bkcrack, ffmpeg…).

## Utilisation

1. Ouvre `index.html`.
2. Dépose un fichier sur la page d'accueil : le type est détecté et tu arrives sur le **Triage**.
3. Parcours les onglets de la catégorie. Les fichiers d'essai sont dans `examples/`.

## Limites à connaître

- Le LSB sur **JPEG/MP3** n'a pas de sens (compression avec perte) : les outils JPEG (steghide…) agissent sur les coefficients DCT → voir les guides.
- Pas de déchiffrement par mot de passe des outils tiers (steghide, DeepSound…) : le guide donne les commandes.
- La lecture vidéo image par image dépend des codecs du navigateur.
- Copier-coller de texte avec caractères invisibles : certaines applis les suppriment ; charge le fichier plutôt que de le coller.

## Développement

Les sources sont dans `src/` ; `index.html` est généré :

```bash
node build.js
```
