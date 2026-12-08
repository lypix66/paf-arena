# Protocole de benchmark PAF ARENA (Phase 5)

Deux familles de mesures, à ne **jamais** mélanger :

| | Ordinateur (ces scripts) | Android (banc d'essai intégré) |
|---|---|---|
| Où | Chromium sans écran, GPU émulé par le CPU (SwiftShader) | Sur le téléphone, dans l'APK |
| Ce qui est fiable | coût JS par image, allocations, mémoire GPU (nombre de textures), draw calls, triangles, coûts **relatifs** d'une fonction graphique | FPS réels, 1 % bas, temps d'image, mémoire, chargement |
| Ce qui ne l'est pas | les FPS absolus (2 à 20 img/s en rendu logiciel) | — |

## 1. Sur le téléphone (Samsung Galaxy S24 ou autre)

1. Installer l'APK de test, lancer le jeu, attendre la fin du chargement.
2. Fermer les autres applications, laisser le téléphone refroidir 5 minutes, batterie > 50 %, luminosité fixe,
   mode économie d'énergie **désactivé**.
3. Réglages › **Banc d'essai** › **Complet ≈ 3 min** (10 s de mesure par scénario après 2 s de mise en route).
4. À la fin : **Copier** et coller le texte (il contient le modèle d'appareil, le GPU, l'écran et toutes les mesures).
5. Recommencer 2 fois pour juger la dispersion ; la 3e passe, téléphone chaud, montre l'effet de la chauffe.

Scénarios (identiques à chaque passe) :

| id | scénario |
|---|---|
| leg | carte légère : Entrepôt (jour) |
| urb | carte urbaine : Centre-ville (soir, 7 lampes) |
| int | intérieur : Entrepôt (nuit, lampes) |
| cbt | combat : Médina, 9 ennemis, tir continu |
| zmb | Zombies : Bourg maudit, vague 8 |
| fx | effets de tir simultanés : M60 en rafale, impacts |
| bc0 / bc50 / bc100 | bodycam 0, 50 et 100 % sur Centre-ville |
| gpP / gpB / gpR | profils Performance / Équilibré / Réaliste en combat |

Pendant la mesure : joueur invulnérable, caméra qui pivote à vitesse fixe, résolution dynamique figée à la valeur
nominale du profil, limite d'images du joueur conservée (60 par défaut). Les réglages du joueur sont restaurés à la fin.
Colonnes : FPS moyens, **1 % bas** (FPS équivalent à la moyenne des 1 % d'images les plus lentes), temps d'image
moyen / p95 / p99 / max, temps JS par image, appels de dessin, triangles, mémoire JS (si la WebView l'expose),
textures GPU, temps de chargement de la carte, taille de rendu.

## 2. Sur ordinateur (avant / après une modification)

Chaque script prend un dossier `www` (copie de la version à mesurer) :

```bash
node tools/bench/dyn.js     <www> "tdm:ville_s,tdm:entrepot_n,tdm:medina,zomb:bourg" 1   # JS par image, allocations, GC
node tools/bench/toggles.js <www> entrepot_n,ville_s,bourg 1     # coût relatif : ombres, bloom, post, lampes, résolution...
node tools/bench/perfcmp.js <www> etiquette "tdm:medina:1:1;tdm:ville_s:0:0" 10   # images réelles, résolution figée
node tools/bench/leak.js    <www>      # textures GPU non libérées d'une partie à l'autre
node tools/bench/shaders.js <www> "tdm:medina,zomb:bourg"   # shaders compilés en plein combat
node tools/bench/alloc.js   <www> tdm:ville_s             # allocations par fonction (profil d'échantillonnage)
node tools/bench/audit.js   <www> real 1                  # inventaire par carte : objets, textures, lumières, ombres
node tools/bench/benchrun.js <www> leg,zmb 3              # banc d'essai intégré, en rendu logiciel
```

Pour mesurer une version antérieure à la Phase 5, ajouter d'abord à `window.__paf` (fin de `www/index.html`) :
`MAPS,bloomPass,postRT,updHUD,BLOOM`.

Viewport utilisé : 780 × 360 CSS à densité 3, soit l'écran du Galaxy S24 en paysage (2340 × 1080).
Mesures toujours lancées **l'une après l'autre** (deux navigateurs en parallèle faussent tout).
