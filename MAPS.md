# Cartes de PAF ARENA : audit, catalogue et méthode (phase 9)

## 1. Fonctionnement du moteur de cartes (inspecté dans `www/index.html`)

- **Définition.** Chaque carte est une entrée de `MAPS` : une grille de caractères en cases de **3 m** (`CS`), des palettes, un éclairage « réaliste » et un thème de décor (`deco`).
- **Collisions.** Ce sont des boîtes alignées (AABB), rangées dans une grille d'accès rapide (`cb`). Elles servent à la fois au déplacement (`moveBody`, montée automatique des marches ≤ 35 cm), aux tirs (`rayWorld`) et aux lignes de vue (`los`).
- **IA.** Les bots utilisent un A* sur la grille des cases praticables (`walk`), avec diagonales seulement si les deux côtés sont libres. Les apparitions viennent des cases `1` / `2`, les réapparitions et les zombies de la liste `cells`.
- **Rendu.** Les géométries sont fusionnées par matériau, ce qui fait **un appel de dessin par matériau**. Les objets Poly Haven sont instanciés par tuiles de 15 m (élimination hors champ par tuile), et une occlusion du sol est peinte une fois par carte.
- **Deux rendus.**
  - Le rendu **réaliste** utilise des textures photo, une carte d'environnement et des ombres.
  - Le rendu **simple** utilise des couleurs par sommet, sans modèles photo.
  - Ce choix est indépendant du profil Performance / Équilibré / Réaliste, qui règle la résolution, les ombres, le bloom et les lampes.

## 2. Audit des cartes existantes

Les mesures ont été prises en rendu réaliste. Le nombre de boîtes inclut le décor.

| Carte | Fichier / thème | Taille | Boîtes | Cases | Modes | Constat | Classement |
|---|---|---|---|---|---|---|---|
| Centre-ville (+ Crépuscule) | `MAPS.ville`, `deco:'city'` | 32×26 | 481 | 412 | Arcade, Hardcore | Vraies façades texturées, lampadaires, voitures, place. Immeubles **non accessibles** (blocs pleins) et trop hauts en vue aérienne. | **A, à conserver** (ajouter plus tard quelques rez-de-chaussée ouverts) |
| Bourg maudit | `MAPS.bourg`, `deco:'zomb'` | 28×24 | 398 | 432 | Zombies | Murs fins formant des pièces, cimetière, épaves, portes payantes. Identité forte. | **A, à conserver** |
| Bunker Lazare | `MAPS.bunker`, `deco:'bunker'` | 30×21 | 469 | 381 | Zombies | Intérieur complet (plafond, tuyaux, mobilier, pochoirs), adapté à la bodycam. | **A, à conserver** |
| Entrepôt (+ Nuit) | `MAPS.entrepot`, `deco:'indus'` | 24×22 (moitié en miroir) | 243 | 348 | Arcade, Hardcore | Blocs de béton et conteneurs. Lisible mais « cubique ». | **A, conservée comme carte d'entraînement / de test** (une des deux cartes cubiques autorisées) |
| Docks Néon | `MAPS.docks`, `deco:'docks'` | 24×22 | 238 | 334 | Arcade, Hardcore | Conteneurs néon, très stylisés. Bonne base pour un dépôt logistique. | **C, à transformer** en **Cargo District** (carte 2) |
| Médina (+ Nuit) | `MAPS.medina`, `deco:'medina'` | 26×25 | 345 | 421 | Arcade, Hardcore | Bonne circulation (ruelles + avenue), mais bâtiments en blocs pleins. | **C, à transformer** en **Old Quarter** (carte 6) |
| Station Polaire (+ Aurore) | `MAPS.polaire`, `deco:'snow'` | 24×24 | 242 | 393 | Arcade, Hardcore | Blocs et conteneurs sur la neige, peu d'identité au sol. | **B, à reconstruire** (base possible pour **Refinery**, version hivernale) |
| Village (+ Nuit) | `MAPS.village`, `deco:'desert'` | 24×22 | 246 | 343 | Arcade, Hardcore | Gros cubes ocre, fait doublon avec la Médina. | **D, suppression proposée après validation** (remplacée par Old Quarter) |
| Fête foraine | `MAPS.foire`, `deco:'fair'` | 18×15 | 114 | 168 | Arcade | Ton cartoon incompatible avec la direction artistique actuelle. | **D, suppression proposée après validation** (ou conservée comme seconde carte cubique de test) |

**Aucune carte n'a été supprimée ni modifiée** : les anciennes cartes restent toutes jouables.

Constats communs :
- Les bâtiments sont des blocs pleins (sauf Bourg et Bunker). Aucun intérieur n'est accessible, et il n'y a ni portes, ni fenêtres traversables, ni mobilier.
- Il n'y a aucune verticalité jouable.
- L'IA et les collisions fonctionnent bien : la nouvelle méthode les réutilise sans les réécrire.

## 3. Catalogue des nouvelles cartes

| N° | Carte | Inspiration de conception (principe uniquement) | Statut | Base existante |
|---|---|---|---|---|
| 1 | **Site d'essai** | Deux maisons face à face, rue centrale, passages latéraux | **Livrée (phase 9)** | Nouvelle |
| 2 | Cargo District | Dépôt compact à conteneurs, combats rapides | À produire | Docks Néon |
| 3 | Refinery | Tour centrale, passerelles, verticalité | À produire (demande un niveau de passerelles praticables par les bots) | Station Polaire |
| 4 | Terminal 9 | Hall d'aéroport majoritairement intérieur | À produire | Nouvelle (le kit « résidentiel » sert de base : murs à ouvertures, plafonds, mobilier) |
| 5 | The Estate | Villa, piscine, cour, intérieur + extérieur | À produire (kit résidentiel + matériaux « luxe ») | Nouvelle |
| 6 | Old Quarter | Quartier méditerranéen, ruelles, cours intérieures | À produire | Médina |
| 7 | Blacksite | Bureaux et laboratoires connectés | À produire | Réutilise une partie du kit du Bunker |
| 8 | Underground | Station de métro, quais, tunnels, rames | À produire | Nouvelle |

Les cartes 4 et 5 sont les plus rapides à produire avec le kit livré.

## 4. Site d'essai : conception

![plan](tests/map9-reel.png)

**Grille de 22 × 21 cases (66 × 63 m).** La moitié sud est la **rotation de 180°** de la moitié nord : chaque camp a exactement les mêmes chemins, couvertures et distances.

```
######################   légende : # mur  w fenêtre  d porte  G porte de garage
#t...o11111.....t..q.#   i parquet  k carrelage  r moquette  g béton (garage)
#..h..........P..h...#   S canapé  V télévision  H bibliothèque  B lit  K cuisine  C établi
#.f.#wd#ww#:::...h...#   Z palier  z escalier (toit-terrasse)  , chaussée  : dalle
#.f.#Hi#Br##w#...t...#   h haie  f palissade  t arbre  v voiture  U fourgon  b glissière
#...wSi##d#gg#Z....c.#   P pique-nique  o fûts  c caisses  m poubelles  q abri de jardin
#.b.#VidKkdgC#z......#   1 / 2 apparitions
#...#wd##w#GG#..m..h.#
#t...h:...::::..f....#
#,,,,,,,,,,,,,,,,,,,,#
#,,v,,b,,,UU,,,b,,v,,#   ← rue centrale (fourgon, voitures, glissières)
… (moitié sud = rotation)
```

**Trois couloirs de circulation :**
1. **La rue centrale.** Elle offre de la moyenne distance (20 à 35 m). On s'y couvre derrière le fourgon, les voitures et les glissières. Elle est exposée depuis les fenêtres avant des deux maisons.
2. **La maison traversante.** La porte arrière et la porte d'entrée sont alignées, ce qui donne du combat rapproché dans le séjour, la cuisine, la chambre et le garage. On peut tirer par les fenêtres, mais pas les enjamber (allège à 0,95 m).
3. **Les passages latéraux.**
   - Côté ouest : un couloir étroit le long de la maison, avec palissade et glissière.
   - Côté est : un grand jardin, avec haies basses, arbres, abri, caisses et salon de jardin. On y contourne par l'arrière du garage.

**Verticalité.** Le toit-terrasse du garage (3 m, acrotère de 85 cm servant de couverture) est accessible par un escalier extérieur. Il domine la rue et le jardin. Le plafond bloque les tirs vers l'intérieur des maisons.

**Proportions bodycam.**
- Portes de 1 × 2,15 m, plafonds à 2,8 m, murs de 24 cm.
- Pièces de 5,7 à 8,8 m.
- Fenêtres à hauteur d'homme (0,95 à 2,15 m).
- Le mobilier est proche de la caméra dans les intérieurs.

**Lumière.** Plein soleil dans un désert, ciel photographique. Les intérieurs sont éclairés par un **faux éclairage indirect** (émission proportionnelle à la texture des murs, sols et plafonds) au lieu de lampes dynamiques coûteuses sur mobile.

**Règles du kit (réutilisables pour les cartes suivantes) :**
- Les murs sont posés sur l'axe des cases murales. Le mobilier occupe la bande de 1,4 m le long des murs, de sorte que les cases praticables des bots restent libres (vérifié par le test).
- Chaque tronçon de mur correspond à **une boîte de collision** et à **deux demi-épaisseurs visuelles** : bardage à l'extérieur, plâtre à l'intérieur. Le côté intérieur est déterminé par l'emprise des toits.
- Les ouvertures (portes, fenêtres, portes de garage) découpent le mur en tronçons. Les linteaux et allèges sont de vraies collisions.

## 5. Cartes restant à produire

Ordre recommandé :
1. **The Estate** et **Terminal 9** : elles réutilisent directement le kit intérieur.
2. **Cargo District** : transformation des Docks avec entrepôts accessibles.
3. **Old Quarter** : transformation de la Médina, avec maisons et cours intérieures accessibles.
4. **Blacksite**.
5. **Underground**.
6. **Refinery**, qui demande d'étendre la navigation des bots aux étages (aujourd'hui, l'IA ne se déplace que sur le sol).

Chaque carte suivra la même méthode : plan en grille avec symétrie ou équilibre vérifié, kit, captures, test automatique (collisions, accessibilité, partie avec bots, budget de rendu), puis test sur téléphone.
