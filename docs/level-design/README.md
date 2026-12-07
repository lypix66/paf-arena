# PAF ARENA : direction artistique et level design

Branche : `design-maps`. Ce dossier contient **uniquement de la conception**. Le jeu n'est pas modifié, aucune carte n'est supprimée et rien n'est fusionné sur `main`.

| Fichier | Contenu |
|---|---|
| `README.md` (ce fichier) | 1. Audit des cartes existantes · 2. Cartes conservées · 3. Cartes à refaire · Fiches des nouveaux concepts · Ressources 3D communes |
| [`parking.md`](parking.md) | 4. Concept détaillé du parking · 5. Plan de level design coté · 6. Stratégie Three.js r128 · 7. Ressources 3D du parking · 8. Risques, performances, phases et retour arrière |
| `parking_grid.json` | Grilles ASCII des deux niveaux, légende, cotes et poteaux. C'est la **source de vérité** pour le constructeur. |
| `parking_plan.png` | Plan couleur des deux niveaux, poteaux en jaune |
| `../../tools/parking_plan.py` | Régénère le JSON et le PNG et vérifie la symétrie : `python3 tools/parking_plan.py` |

Point de retour : la branche `backup/main-pre-maps` pointe sur `ad5a077` (état de `main` à la v1.0.13, avant toute modification des cartes).

---

## 1. Audit des cartes existantes

### 1.1 Moteur de cartes (index.html, état `ad5a077`)

**Déclaration** : l'objet `MAPS` (environ ligne 936) décrit chaque carte sous forme de grille ASCII.
- Les clés `half` (moitié miroir, `1`→`2`) et `full` donnent la grille.
- Les autres champs : thème, couleurs, ciel, brouillard, `night`, `zm` (zombies), `RP` (lampadaires).
- Les cellules font `CS = 3 m`. Le centre d'une cellule est `x = (c − cols/2 + .5)·3`, `z = (r − rows/2 + .5)·3`.

**Construction** : `buildMap(id)` (environ ligne 2446).

Tuiles communes :

| Tuile | Objet | Dimensions |
|---|---|---|
| `#` | mur | 4,6 m de haut ; la ville utilise `K.cityH` ; dans le Bourg, cloisons de 0,5 m qui relient les voisins |
| `.` `1` `2` `+` | sol, apparitions, portes | — |
| `c` | caisse | 2,2 × 1,25 |
| `C` | conteneur | 3 × 2,7 |
| `h` | muret | 1,1 m |
| `p` | pilier | 1,4 × 4,6 |
| `o` | baril | — |

Tuiles réservées aux cartes zombies et ville : `v` voiture (1,85 × 1,45 × 3), `t` arbre, `g` tombe, `f` clôture, `b` barrière, `x` gravats, `l` poteau, `k` caisse, `F` fontaine.

Détails de construction :
- **Encombrement** : le décor pseudo-aléatoire (étagères, racks, palettes, sacs de ciment, armoires…) est plaqué contre les murs, et des îlots de couverture rendent certaines cellules non praticables.
- **Rendu** :
  - géométries fusionnées par type ;
  - accessoires Poly Haven via `phPlace` ;
  - plan de sol avec une texture d'occlusion peinte sur canvas (`aoT`, uv2) ;
  - décor hors enceinte ;
  - `buildLamps` : PointLights, 0 hors RP, sinon 6 en qualité 1 et 8 en qualité 2 ;
  - brouillard, dôme de ciel, mini-carte canvas `MAP.mini`.
- **Champs produits** : `MAP = {id, def, grid, rows, cols, boxes, cb, walk, spawns, cells, barrels, clut, deco, wins, group, W, H, mini, ms, cx, cz, doors}`.

**Physique et IA** : ces contraintes valent pour toute nouvelle carte.

| Système | Fonctionnement actuel | Conséquence pour les nouvelles cartes |
|---|---|---|
| `boxes` / `cb` | Chaque boîte `{min,max,type}` est rangée dans **une seule** cellule `cb[r*cols+c]`, celle de son centre. | **Toute boîte doit tenir dans sa cellule** (± rayon du joueur), sinon il faut la découper. |
| `nearBoxes` | Parcourt la cellule ±1. | Les collisions acceptent des boîtes qui débordent un peu, **mais pas les rayons** (ligne suivante). |
| `rayWorld` | DDA 2D sur les cellules traversées ; `rayBox` en 3D ; plan de sol y=0 ; **pas de plafond**. | Un rayon qui ne traverse que la partie débordante d'une boîte ne la touche pas. Il faut **découper** les voitures de 4,5 m et les poteaux à cheval sur plusieurs cellules. |
| `moveBody` | Gère les boîtes 3D, y compris `min.y > 0` : on peut monter dessus et la tête cogne la sous-face. Marche auto ≤ 0,35 m au sol. Sol dur à y = 0. Corps de 1,75 m (1,15 m accroupi). `GRAV=22`, `JUMP=8` : apogée d'un saut ≈ 1,45 m. `RAD=.38`. | Un étage de dalles fonctionne déjà. Une rampe se fait en marches ≤ 0,35 m. Un garde-corps de 1,1 m se franchit en sautant (voulu : chutes contrôlées). |
| `los` / `explode` / `updNades` | `los` repose sur `rayWorld`. Les grenades rebondissent sur les boîtes 3D proches et sur le sol (y < 0,12). | Les dalles bloquent déjà les tirs et les explosions. Il manque un plafond pour le dernier niveau : à ajouter, sous condition. |
| `pickSpawn` | En TDM : `MAP.spawns[team+1]` à plus de 14 m des ennemis. Sinon : une cellule `MAP.cells` au hasard. **y = 0 imposé.** | En multi-niveaux, les apparitions doivent porter leur y. |
| Navigation | `pathTo` → `nearestWalk` / `astar` sur la grille 2D `walk`, un seul niveau. | Il faut un graphe à étages pour les cartes à niveaux, sans toucher à l'A* actuel. |
| Zombies | `zRegions`, `zReach`, `zCells` en 2D, portes `zBuildDoor`. | Les cartes multi-niveaux sont **exclues du mode Zombies en v1**. |
| Modes | `tdm`, `ffa`, `gun`, `zomb`, plus le Hardcore transversal. | `tdm`, `ffa` et `gun` sont compatibles si spawns et cellules portent y. |

### 1.2 Mesures (Chromium headless SwiftShader, 10 bots)

Les chiffres sont mesurés par image et incluent les passes d'ombre et de post-traitement. **Ce ne sont pas des mesures sur téléphone.** Elles servent à comparer les cartes entre elles. Données brutes : `mapaudit.txt` (fichier de travail, non versionné).

| Carte | Grille | Taille (m) | Cellules praticables | Boîtes | Encombrement | Décor | Draw calls | k tris | Lumières | Spawns A/B |
|---|---|---|---|---|---|---|---|---|---|---|
| entrepot | 24×22 | 72×66 | 348 | 243 | 69 | 206 | 244 | 717 | 2 | 6/6 |
| village | 24×22 | 72×66 | 343 | 246 | 64 | 242 | 263 | 678 | 2 | 8/8 |
| docks | 24×22 | 72×66 | 334 | 238 | 48 | 148 | 323 | 815 | 10 | 6/6 |
| foire | 18×15 | 54×45 | 168 | 114 | 14 | 45 | 172 | 705 | 2 | 6/6 |
| medina | 26×25 | 78×75 | 421 | 345 | 127 | 539 | 382 | 1653 | 2 | 6/6 |
| polaire | 24×24 | 72×72 | 393 | 242 | 66 | 190 | 244 | 885 | 2 | 6/6 |
| ville | 32×26 | 96×78 | 412 | 481 | 69 | 301 | 432 | 1814 | 2 | 12/12 |
| ville_s | 32×26 | 96×78 | 410 | 482 | 70 | 325 | 417 | 1390 | 10 | 12/12 |
| entrepot_n | 24×22 | 72×66 | 349 | 238 | 64 | 195 | 310 | 864 | 10 | 6/6 |
| village_n | 24×22 | 72×66 | 341 | 238 | 56 | 278 | 333 | 957 | 10 | 8/8 |
| medina_n | 26×25 | 78×75 | 419 | 330 | 112 | 495 | 425 | 921 | 10 | 6/6 |
| polaire_n | 24×24 | 72×72 | 392 | 236 | 60 | 179 | 305 | 237 | 10 | 6/6 |
| bourg (zombies) | 28×24 | 84×72 | 425 | 398 | 29 | 107 | 629 | 647 | 8 | 4/2 |

### 1.3 Diagnostic artistique et de level design

| Carte | Identité actuelle | Points forts | Défauts |
|---|---|---|---|
| entrepot | Hangar déco industrielle, jour | Lisible, rapide, bonne base de test | Plat, murs-cubes de 4,6 m, aucune verticalité |
| foire | Fête foraine, petite | Combats courts, bon pour l'entraînement | Petite, « cube » |
| village | Désert, jour | Ambiance chaude | Les maisons sont des blocs pleins sans intérieurs. Le plan en miroir se voit. |
| docks | Néons, nuit | Lumières colorées | Conteneurs posés en grille, rien de portuaire à l'échelle (pas de grues, quais ni eau jouable) |
| medina | Ruelles, grande | Densité, ruelles étroites | Carte la plus lourde (1,65 M tris), blocs pleins, pas de toits accessibles |
| polaire | Neige | Palette distincte | Mêmes cubes que l'entrepôt sous la neige |
| *_n (nuit) | Variantes de nuit | Réutilisation | Plus de draw calls (+70 à +100 à cause des lampadaires) |
| ville / ville_s | Ville réaliste, HDRI, accessoires Poly Haven | La plus réaliste | Très lourde (432 draw calls, 1,8 M tris), façades sans intérieurs |
| bourg | Village zombie, nuit | Vraies pièces (cloisons fines), portes à acheter | 629 draw calls, à optimiser, mais propre au mode Zombies |

**Constat général** :
- toutes les cartes sont **à un seul niveau** (y = 0) ;
- les murs sont des cubes de 4,6 m alignés sur la grille, ce qui donne l'effet « cubique » ;
- l'éclairage repose sur un soleil, un HDRI ou des lampadaires ;
- aucune carte ne propose d'intérieur crédible, de verticalité ou de combat entre étages.

---

## 2. Cartes conservées

| Carte | Rôle | Raison |
|---|---|---|
| **entrepot** (+ `_n`) | **Entraînement et tests** (carte cubique n° 1) | La plus légère et la plus lisible. Référence pour les tests automatiques (`tests/*.js`). |
| **foire** | **Entraînement rapide et test de performance** (carte cubique n° 2) | 54×45 m, 172 draw calls : la cible « bas de gamme ». |
| **ville / ville_s** | Carte réaliste actuelle | Base du futur « Quartier urbain » (concept 5), qui l'étendra sans la casser |
| **bourg** | Mode Zombies | Système de portes et de régions propre au mode |

**Rien n'est supprimé.** Les cartes « à refaire » restent jouables et passent dans une section **Classique** du sélecteur. Elles ne seront masquées (jamais effacées du code) qu'une fois leur remplaçante validée par l'utilisateur.

## 3. Cartes à refaire

| Ancienne carte | Devient | Concept | Priorité |
|---|---|---|---|
| — (nouvelle) | **Parking Central** | Parking souterrain à 2 niveaux (voir `parking.md`) | **1** |
| docks (+ néons) | **Zone industrielle « Raffinerie Nord »** | Jour : passerelles, cuves, quai | 2 |
| village (+ `_n`) | **Quartier résidentiel « Les Tilleuls »** | Lotissement ensoleillé avec maisons ouvertes | 4 |
| medina (+ `_n`) | **Centre commercial « Galerie Lumière »** | Atrium lumineux à 2 niveaux | 3 |
| polaire (+ `_n`) | **Station de recherche « Base Boréale »** | Jour neigeux, bâtiments modulaires, garage | 5 |
| — (nouvelle) | **Complexe de bureaux « Tour Atlas »** | 2 étages de plateaux de bureaux | 6 |
| — (nouvelle, concept proposé) | **Station de métro « Arsenal »** | Quais, tunnels, mezzanine | 7 |
| ville | **Quartier urbain** (extension) | Rez-de-chaussée accessibles, cour intérieure | 8 |

**Variété d'ambiance** (pas tout sombre ni abandonné) :

| Carte | Moment | Palette | État |
|---|---|---|---|
| Parking Central | Souterrain : P-1 éclairé, P-2 pénombre | Gris béton, sol époxy vert, marquages blanc et jaune | En service (P-1) / vétuste (P-2) |
| Raffinerie Nord | Fin de matinée, soleil franc | Acier galvanisé, jaune sécurité, ciel bleu | En activité |
| Galerie Lumière | Journée, verrière | Blanc, bois clair, vitrines colorées | Neuf, propre |
| Les Tilleuls | Après-midi d'été | Crépi crème, tuiles, haies vertes | Habité |
| Base Boréale | Jour blanc, ciel bleu pâle | Rouge et orange des modules, neige | En service |
| Tour Atlas | Coucher de soleil par les baies | Moquette grise, verre, lumière dorée | Bureaux en service |
| Station Arsenal | Nuit, néons blancs | Carrelage blanc, signalétique bleue | En service |

Le moteur multi-niveaux construit pour le parking (`def.levels`, voir `parking.md` §6) sert ensuite à la Galerie, à la Tour, à la Raffinerie (passerelles) et au Métro. **Le parking est donc la carte pilote.**

---

## Fiches des autres concepts

Ces fiches sont plus courtes que celle du parking, mais cotées. Chacune sera détaillée au même niveau que `parking.md` au moment de sa construction.

Conventions communes :
- grille CS = 3 m ;
- hauteur d'étage 3,2 m (4,5 m pour le commerce) ;
- symétrie centrale (rotation 180°) pour l'équité TDM ;
- couloirs ≥ 1,5 m ;
- portes 1,6 m.

### A. Raffinerie Nord (remplace docks) : 84 × 66 m (28 × 22), 2 niveaux partiels
- **Identité** : unité de traitement en activité un matin clair : cuves cylindriques de 9 m de diamètre, racks de tuyauterie, quai fluvial avec péniche.
- **Architecture** :
  - au sol : bâtiments en bardage (atelier 18×12 m, salle de contrôle 9×9 m vitrée) ;
  - à 3,2 m : réseau de **passerelles** caillebotis de 1,5 m de large avec garde-corps 1,1 m, accessibles par 4 échelles-escaliers et 2 escaliers.
- **Circulation** : 3 voies est-ouest (route du quai, allée des cuves, allée des ateliers) et 2 traversées nord-sud. Les passerelles relient les deux moitiés au-dessus de l'allée des cuves.
- **Combat** :
  - allée des cuves en longue portée, 30–40 m ;
  - atelier en combat rapproché ;
  - passerelles en verticalité exposée, contrée par la couverture sous les racks.
- **Spawns** : A dans le parking du personnel ouest, B sur le quai est.
- **Lumière** : soleil, ombres (qualité 2 uniquement), ciel `sky_day`, brouillard léger 60–140 m.
- **Performance** : cuves en `CylinderGeometry` 24 segments fusionnées ; tuyaux en InstancedMesh ; passerelles en dalles par cellule (même technique que la dalle P-1 du parking).

### B. Galerie Lumière (remplace medina) : 78 × 54 m (26 × 18), 2 niveaux
- **Identité** : centre commercial neuf, verrière centrale, journée ensoleillée.
- **Architecture** :
  - atrium central 18 × 12 m, double hauteur (9 m) sous verrière ;
  - 2 galeries de 6 m de large de part et d'autre ;
  - boutiques de 9 × 6 m (grille de vitrines), dont 8 ouvertes et traversantes.
- **Liaisons** :
  - 2 escalators, modélisés comme des rampes de 1,2 m de large à 30°, en marches de 0,2 m ;
  - 1 escalier de secours par coin ;
  - mezzanine de restauration (food court) au niveau 1.
- **Combat** :
  - atrium : verticalité et longues diagonales ;
  - boutiques : combat rapproché ;
  - réserves arrière : couloirs de service de 1,5 m qui permettent de contourner.
- **Spawns** : entrées principales ouest et est (sas vitrés).
- **Lumière** :
  - verrière émissive et ciel ; lumière d'ambiance forte ;
  - spots encastrés émissifs (aucune lumière réelle) ;
  - 4 PointLights au maximum (vitrines phares).
- **Performance** :
  - le verre est en `MeshBasicMaterial` transparent, opacité 0,15, sans réfraction ;
  - les rayons traversent le verre des vitrines (boîtes de type `glass` ignorées par `rayWorld`) ;
  - mannequins et rayonnages en InstancedMesh.

### C. Les Tilleuls (remplace village) : 72 × 66 m (24 × 22), plain-pied
- **Identité** : lotissement d'été, maisons en crépi avec jardins.
- **Architecture** :
  - 6 maisons de 9 × 9 m, dont **4 ouvertes** : 3 pièces, cloisons fines de 0,2 m ;
  - haies de 1,4 m, garages, rue centrale de 9 m, terrain de jeux.
- **Combat** :
  - rue : moyenne portée ;
  - maisons : rapproché ;
  - jardins : contournement.
- **Lumière** : soleil d'après-midi chaud, ciel `sky_day`.
- **Performance** : murs fins fusionnés ; toits en 2 pans non accessibles (`MeshLambert`).

### D. Base Boréale (remplace polaire) : 72 × 72 m, plain-pied et un étage partiel
- **Identité** : station scientifique en service.
- **Architecture** :
  - modules rouges et orange de 6 × 12 m sur pilotis de 0,6 m ;
  - coursives couvertes, garage à chenillettes de 12 × 9 m, mât radio, dôme radar.
- **Lumière** : jour blanc, ciel clair, brouillard de neige léger.

### E. Tour Atlas (nouvelle) : 60 × 42 m (20 × 14), 2 étages
- **Identité** : plateau de bureaux en open space à l'heure dorée.
- **Architecture** :
  - noyau central (ascenseurs et 2 escaliers) ;
  - open space avec bureaux bench de 1,15 m (couverture accroupi) ;
  - salles de réunion vitrées de 6 × 6 m, cafétéria, salle serveurs (rapproché, LED bleues).
- **Lumière** : baies vitrées sur 3 faces avec un soleil rasant orange ; à l'intérieur, panneaux LED émissifs.

### F. Station Arsenal (nouvelle, concept proposé) : 84 × 48 m, 2 niveaux
- **Architecture** :
  - quai central de 9 m entre deux voies (fosses de 1,2 m, rames arrêtées utilisables comme couvertures et couloirs) ;
  - mezzanine des guichets au-dessus, reliée par 2 escaliers et un escalier mécanique ;
  - tunnels de service latéraux.
- **Intérêt** : très lisible et très verticale, réutilise intégralement le moteur du parking.

### G. Quartier urbain (extension de ville) : même emprise que ville
- Ouvrir le rez-de-chaussée de 4 immeubles (boulangerie, laverie, hall, pharmacie) et une cour intérieure.
- Façades conservées.
- Cloisons fines selon la règle du Bourg.

---

## Ressources 3D communes

| Catégorie | Ressource | Origine | État |
|---|---|---|---|
| Textures | `concrete`, `floor`, `plaster`, `stucco`, `brick`, `brickp`, `road`, `walk`, `cobble`, `boards`, `shutter`, `facade`, `ground`, `bark`, `sky_day`, `sky_dusk` | `www/models/tex` | Existantes |
| Accessoires Poly Haven (CC0) | covered_car, concrete_road_barrier (+_02), barrel, cement_bag, fire_hydrant, jerrycan, trash_can, seating, old tyre, planter, plastic_crate, propane, rollershutter door/window, steel shelves, street_lamp 01/02, trashbag, utility_box 01/02, manhole, wet_floor_sign, wooden crates, military crate, table, metal rack | `www/models` (46 Mo) | Existants |
| Procédural (code) | voitures low-poly, néons, tuyaux, signalétique sur canvas, marquages au sol, garde-corps | À écrire | Nouveau, 0 octet ajouté |
| À télécharger plus tard (CC0, ambientCG ou Poly Haven) | sol époxy, béton taché d'huile, carrelage blanc, moquette, caillebotis, tôle ondulée, verre dépoli | Poly Haven / ambientCG | Au besoin, 1K et ≤ 300 Ko chacune |

Règle : **aucun nom, logo, marque ou élément tiré d'un jeu existant**. Toute signalétique est générique et dessinée en code (pictogrammes « sortie », numéros de place, « P-1 »).
