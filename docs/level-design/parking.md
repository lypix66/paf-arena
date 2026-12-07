# Parking Central : carte pilote multi-niveaux

> Identifiant : `parking`. Modes : `tdm`, `ffa`, `gun` (Zombies exclu en v1). Données de référence : [`parking_grid.json`](parking_grid.json), plan [`parking_plan.png`](parking_plan.png), générés par `tools/parking_plan.py`.
> Ce document vise à ce qu'un autre développeur ou un autre modèle construise la carte **sans réinventer l'architecture**. En cas de doute, la grille JSON fait foi, puis ce document.

---

## 4. Concept détaillé

### 4.1 Identité
- Parking public souterrain de 2 niveaux sous un quartier d'affaires, à 22 h.
- **P-1 (niveau haut)** : en service, propre.
  - sol époxy vert, marquages blancs neufs ;
  - 90 % des néons allumés ;
  - voitures récentes, bornes de paiement et de recharge ;
  - signalétique verte « sortie » et bleue « P-1 ».
- **P-2 (niveau bas)** : plus ancien, mal entretenu.
  - béton brut taché d'huile, marquages effacés ;
  - 60 % des néons allumés ; deux quadrants sombres (NE et SO, symétrie respectée) ; néons qui clignotent ;
  - locaux de pompes inondés (flaques) ;
  - plus d'utilitaires et de voitures bâchées ;
  - éclairage de secours rouge dans le noyau.
- Ambiance sonore (option) :
  - ronronnement de la ventilation ;
  - grésillement des néons défectueux ;
  - gouttes sur P-2 ;
  - réverbération courte.

### 4.2 Logique architecturale (pourquoi ça « tient debout »)
- **Trame porteuse réelle** :
  - poteaux de 0,8 m en 3 places de 3 m, soit des travées de 9 m ;
  - une travée centrale de 6 m au droit du noyau ;
  - poteaux uniquement sur les lignes de front de places, pour laisser les allées de circulation de 6 m libres (règle classique des parkings).
- **Circulation automobile** :
  - une boucle à sens unique ;
  - deux rampes droites à 15 % (21 m pour 3,2 m de dénivelé, valeur courante) ;
  - les rampes sont en symétrie centrale : R1 descend vers l'ouest, R2 vers l'est.
- **Circulation piétonne** :
  - 2 cages d'escalier de secours en coins opposés (S1 NO, S2 SE) ;
  - 1 escalier de service dans le noyau technique central (S3) ;
  - 2 halls d'ascenseurs (O et E), ascenseurs hors service (décor) ;
  - passages piétons zébrés dans les bandes centrales.
- **Locaux techniques** : coins NE et SO. Sur P-1, local électrique (TGBT) ; sur P-2, local de pompes de relevage, inondé.
- **Gaines** (blocs pleins `#` intérieurs) : ventilation et désenfumage, le long des cages et du noyau.

### 4.3 Intention de gameplay
| Zone | Distance d'engagement | Rôle |
|---|---|---|
| Allées principales N et S (r3-4 / r13-14) | 15–36 m, une voie de 54 m (r3, c1→c18) | Couloirs de fusil d'assaut, cassés par l'îlot de bornes, une voiture mal garée et un utilitaire en double file |
| Bandes de places (r1-2, r5-6, r11-12, r15-16) | 3–12 m | Couverture : voitures (accroupi) et utilitaires (debout), contournement entre les capots |
| Épine centrale (r7-10) : rampes et voies de service | 6–24 m | Verticalité : trémies au-dessus des rampes, tirs de haut en bas, sauts de 3,2 m |
| Noyau S3 | 1,5–6 m | Combat rapproché (fusil à pompe, PM) : sas, couloir de 1,6 m, volées d'escalier |
| Cages S1/S2, halls, locaux techniques | 2–6 m | Flancs, embuscades, couloirs étroits |
| Niveau P-2 | 6–25 m, pénombre | Flanc lent et sombre : reprendre l'avantage en passant sous l'ennemi |

**Équité** : chaque niveau est symétrique par rotation de 180° autour du centre (0, 0), ce qui est vérifié par le script. Les équipes apparaissent sur P-1 dans les halls O (A) et E (B). Seul le noyau S3 n'est pas strictement symétrique (escalier droit), ce qui est compensé : le pied de l'escalier sur P-2 est côté ouest et l'arrivée sur P-1 côté est.

---

## 5. Plan de level design coté

### 5.1 Repère et dimensions
- Grille de **28 colonnes × 18 rangées**, cellule de 3 m. Emprise de **84 × 54 m**, intérieur utile de **78 × 48 m** par niveau (enceinte d'une cellule).
- Axes : x vers l'est, z vers le sud, y vers le haut.
  - Bords de cellule : `X(c) = 3c − 42`, `Z(r) = 3r − 27`.
  - Centres de cellule : `x = 3c − 40,5`, `z = 3r − 25,5`.
- Rotation de symétrie : `(r, c) → (17 − r, 27 − c)`, soit `(x, z) → (−x, −z)`.

| Niveau | Sol (dessus) | Sous-face de la dalle supérieure | Hauteur libre |
|---|---|---|---|
| P-2 | y = 0 | 2,9 | 2,9 m |
| P-1 | y = 3,2 (dalle de 0,3 m : 2,9 → 3,2) | 6,1 (toit, `ceilY`) | 2,9 m |

Ce que cela implique pour le gameplay :
- un joueur debout mesure 1,75 m et son saut monte de 1,45 m ; il touche donc le plafond (2,9 m) en sautant ;
- une voiture `v` (1,45 m) protège un joueur accroupi (yeux à 1,08 m), et un joueur debout (yeux à 1,62 m) peut tirer par-dessus ;
- un utilitaire `V` (2,1 m) protège un joueur debout.

### 5.2 Grilles (copie de `parking_grid.json`)
```
         0         1         2
         0123456789012345678901234567
P-1 (y=3,2)
r00      ############################
r01      #SS#v-vVv--vv-v-vV-vv-Vv#m.#
r02      #SD#v-vVv--vv-v-vV-vv-Vv#mD#
r03      #....*..........*..V.......#
r04      #......v.....KK............#
r05      #...vV-vv-v_v--v_v-vvV-v...#
r06      #...vV-vv-v_v--v_v-vvV-v...#
r07      #1L.OOOOOOR.####.....*v..L2#
r08      #11.OOOOOOR.DSSD....b....22#
r09      #11....b....DSSD.ROOOOOO.22#
r10      #1L..v*.....####.ROOOOOO.L2#
r11      #...v-Vvv-v_v--v_v-vv-Vv...#
r12      #...v-Vvv-v_v--v_v-vv-Vv...#
r13      #............KK.....v......#
r14      #.......V..*..........*....#
r15      #Dm#vV-vv-Vv-v-vv--vVv-v#DS#
r16      #.m#vV-vv-Vv-v-vv--vVv-v#SS#
r17      ############################
P-2 (y=0)
r00      ############################
r01      #SS#V--v-V-v--V-v--vV--v#mw#
r02      #SD#V--v-V-v--V-v--vV--v#mD#
r03      #........w.........V.*.....#
r04      #......v..*.*KK............#
r05      #...v--V-v-_V--v_-v--v-V...#
r06      #...v--V-v-_V--v_-v--v-V...#
r07      #LL.RRRRRRR.####......V..LL#
r08      #LL.RRRRRRR.DSSD.w..b...*LL#
r09      #LL*...b..w.DSSD.RRRRRRR.LL#
r10      #LL..V......####.RRRRRRR.LL#
r11      #...V-v--v-_v--V_-v-V--v...#
r12      #...V-v--v-_v--V_-v-V--v...#
r13      #............KK*.*..v......#
r14      #.....*.V.........w........#
r15      #Dm#v--Vv--v-V--v-V-v--V#DS#
r16      #wm#v--Vv--v-V--v-V-v--V#SS#
r17      ############################
```
Légende complète dans `parking_grid.json → legend`.

Interprétation de `#` :
- **bloc plein d'une cellule, de y = 0 à 6,1** : enceinte, gaines c3/c24 r1-2 et r15-16, blocs du noyau r7/r10 c12-15 ;
- il n'y a pas de cloison fine dans cette carte : les cloisons fines sont décrites explicitement ci-dessous.

### 5.3 Zones cotées

**Bandes de stationnement.** Places de 3 m × 6 m. Les voitures sont centrées dans la place et orientées selon z (capot côté allée, sens tiré au hasard à graine fixe).

| Bande | Rangées | z de la bande | z du centre des voitures |
|---|---|---|---|
| Nord | r1-2 | [−24, −18] | −21 |
| Centrale nord | r5-6 | [−12, −6] | −9 |
| Centrale sud | r11-12 | [6, 12] | 9 |
| Sud | r15-16 | [18, 24] | 21 |

- Colonnes c4 à c23, soit x de −30 à +30.
- Une voiture correspond aux deux cellules (r, c) et (r+1, c) qui portent la même lettre `v`/`V` dans la bande.
- Passages piétons `_` en c11 et c16, sur les bandes centrales uniquement.

**Allées et voies.**
- Allées principales :
  - r3-4 : z ∈ [−18, −12], x ∈ [−39, 39] ;
  - r13-14 : z ∈ [12, 18], x ∈ [−39, 39].
- Transversales :
  - c1-3 : x ∈ [−39, −30], z ∈ [−18, 18], hall compris ;
  - c24-26 : x ∈ [30, 39], z ∈ [−18, 18], hall compris.
- Voies de service de l'épine :
  - P-1 r9-10, c3-11 : x ∈ [−33, −9], z ∈ [0, 6] ;
  - P-1 r7-8, c16-24 : x ∈ [9, 33], z ∈ [−6, 0], par rotation ;
  - même emprise sur P-2.
- Obstacles d'allée (orientés selon x, longueur 4,5 ou 5 m) :

| Objet | Cellule | Rotation | Rôle |
|---|---|---|---|
| Voiture mal garée `v` | (4, 7) | (13, 20) | Casse la ligne de vue de l'allée |
| Utilitaire en double file `V` | (3, 19) | (14, 8) | Couverture debout |
| Îlot de bornes `K` | (4, 13-14) : 2 bornes de 1,0 × 1,4 × 1,15 m centrées en x = ±0,55, z = −13,5 | (13, 13-14) | Couverture accroupi au centre de l'allée |
| Séparateur `b` | 0,75 × 2,85 × 1,0, axe selon z | — | Couverture sur la voie de service |
| Voiture de la voie de service, axe x | (7, 22) | (10, 5) | `v` sur P-1, `V` sur P-2 |

**Rampes** : largeur 6 m (2 cellules), longueur 21 m (7 cellules), pente de 15,2 %.

| Rampe | Emprise | Haut (y = 3,2) | Bas (y = 0) | Entrée haute (P-1) | Entrée basse (P-2) |
|---|---|---|---|---|---|
| R1 | x ∈ [−30, −9], z ∈ [−6, 0] | x = −9 | x = −30 | cellules P-1 (7-8, 11) | cellules P-2 (7-8, 3) |
| R2 | x ∈ [9, 30], z ∈ [0, 6] | x = 9 | x = 30 | P-1 (9-10, 16) | P-2 (9-10, 24) |

- Surface de R1 : `y(x) = 3,2 · (x + 30) / 21`. R2 par rotation.
- Rampe pleine : en dessous, c'est du béton (il n'y a rien sous la rampe).
- **Parapets** : béton de 0,3 m sur les deux côtés longs (z = −6 et z = 0 pour R1), sur toute la longueur, avec un sommet à `surface + 1,0 m` (découpé par cellule en paliers).
- Côté haut sur P-2 : la rampe forme un mur de 3,2 m face aux cellules (7-8, 11), sans ouverture.
- **Trémie `O`** (P-1, R1 c4-9 et R2 c18-23) : pas de dalle P-1. Garde-corps métalliques de 1,1 m (y 3,2 → 4,3) :
  - le long de z = −6 et z = 0 pour x ∈ [−30, −12] ;
  - le long de x = −30 pour z ∈ [−6, 0] (bord ouest, face à la transversale).
  - Collision : corps seulement, les balles passent (`nr`, voir §6).
  - Saut par-dessus possible (apogée 1,45 m) : chute de 3,2 m sur la rampe, voulu.

**Cage d'escalier S1 (NO)** : cellules (1,1), (1,2), (2,1) et la porte (2,2). Emprise x ∈ [−39, −33], z ∈ [−24, −18]. S2 = rotation `(x, z) → (−x, −z)`.

| Élément | Emprise (m) | y |
|---|---|---|
| Palier bas P-2 | x ∈ [−39, −33], z ∈ [−19,5, −18] | 0 |
| Volée 1 (monte vers le nord) | x ∈ [−38,7, −36,3], z de −19,5 → −22,3 | 0 → 1,6 (10 marches de 0,16 × 0,28) |
| Palier intermédiaire | x ∈ [−39, −33], z ∈ [−24, −22,3] | 1,6 (plein dessous) |
| Mur d'échiffre | x ∈ [−36,3, −35,7], z ∈ [−22,3, −19,5] | 0 → 4,3 |
| Volée 2 (monte vers le sud) | x ∈ [−35,7, −33,3], z de −22,3 → −19,5 | 1,6 → 3,2 (plein dessous) |
| Palier haut P-1 | x ∈ [−35,7, −33], z ∈ [−19,5, −18] | 3,2 |
| Garde-corps du palier haut | x = −35,7, z ∈ [−19,5, −18] | 3,2 → 4,3 |
| Portes coupe-feu (×2) | façade z = −18, x ∈ [−35,3, −33,7] (1,6 × 2,1 m) | P-2 : 0 → 2,1 ; P-1 : 3,2 → 5,3 |

Pas de dalle P-1 au-dessus des cellules S, sauf au palier haut. Le mur de la cage le long de z = −18, hors porte, est un voile de 0,3 m sur toute la hauteur (y 0 → 6,1).

**Noyau technique S3 (centre)** : x ∈ [−6, 6], z ∈ [−6, 6].
- Les blocs `#` r7 (z ∈ [−6, −3]) et r10 (z ∈ [3, 6]) sont pleins (gaines).
- Intérieur : x ∈ [−6, 6], z ∈ [−3, 3].

| Élément | Emprise | y |
|---|---|---|
| Façades O et E | voiles de 0,3 m à x = ±6, z ∈ [−3, 3] | 0 → 6,1 |
| Portes doubles | une par façade et par niveau, z ∈ [−1,2, 1,2] (2,4 × 2,1 m) | P-2 : 0 → 2,1 ; P-1 : 3,2 → 5,3 |
| Sas O / E (cellules `D`) | x ∈ [−6, −3] / [3, 6], z ∈ [−3, 3] | P-2 : sol 0 ; P-1 : dalle 3,2 |
| Volée A (monte vers le nord) | x ∈ [−3, −0,3], z de 1,4 → −1,4 | 0 → 1,6 |
| Palier intermédiaire | x ∈ [−3, 3], z ∈ [−3, −1,4] | 1,6 |
| Mur d'échiffre | x ∈ [−0,3, 0,3], z ∈ [−1,4, 1,4] | 0 → 4,3 |
| Volée B (monte vers le sud) | x ∈ [0,3, 3], z de −1,4 → 1,4 | 1,6 → 3,2 |
| **Couloir bas P-2** (couloir étroit de 1,6 m) | x ∈ [−3, 3], z ∈ [1,4, 3] | sol 0, plafond 2,9 |
| Passerelle P-1 (dalle au-dessus du couloir) | x ∈ [−3, 3], z ∈ [1,4, 3] | 3,2 |
| Garde-corps P-1 | z = 1,4 pour x ∈ [−3, 0,3] ; x = −3 et x = 3 pour z ∈ [−3, 1,4] | 3,2 → 4,3 |

- Pas de dalle P-1 au-dessus de x ∈ [−3, 3], z ∈ [−3, 1,4] : c'est la cage, ouverte jusqu'à 6,1.
- Éclairage : néons blancs sur P-1, gyrophare de secours rouge sur P-2.

**Halls d'ascenseurs.** Le hall O occupe les cellules c1-2, r7-10 : x ∈ [−39, −33], z ∈ [−6, 6], sur les deux niveaux. Le hall E s'obtient par rotation.
- **Murs** : voiles de 0,3 m sur toute la hauteur d'un niveau, sur trois côtés :
  - au nord, z = −6, x ∈ [−39, −33] ;
  - au sud, z = 6 ;
  - à l'est, x = −33.
- **Ouvertures** : une ouverture de 2,4 m par mur :
  - nord et sud : x ∈ [−37,2, −34,8] ;
  - est : z ∈ [−1,2, 1,2].
  - Ces trois sorties limitent les blocages au spawn.
  - Le pan plein du mur est (2 × 4,8 m) protège le spawn des lignes de vue de la voie de service.
- **Ascenseurs** : deux portes inox (1,1 × 2,1 m) sur la face x = −39, en z = −3 et z = 3. Elles sont décoratives et portent un panneau « HORS SERVICE » (canvas).
- **Finitions** : sol carrelé clair ; plafond en dalles émissives (2 panneaux).

**Locaux techniques**
- NE : c25-26, r1-2, soit x ∈ [33, 39], z ∈ [−24, −18].
- SO : obtenu par rotation.
- Les blocs `m` sont des armoires ou des pompes de 0,9 × 2,4 × 2,0 m, contre le mur ouest du local.
- La porte (2, 26) ouvre au sud, x ∈ [34,7, 36,3].
- Sur P-2, flaques `w` : sol miroir sombre (rugosité basse, couleur 0x1a2024). Un décalque suffit ; aucun réflecteur.

**Poteaux** : 0,8 × 0,8 m, de y = 0 à 6,1. Ils traversent la dalle et se trouvent aux intersections suivantes :
- x ∈ {−30, −21, −12, −3, 3, 12, 21, 30} ;
- z ∈ {−18, −6, 6, 18}.

Cela fait 32 poteaux. Les 4 poteaux de x = ±3 avec z = ±6 sont noyés dans les blocs du noyau : il ne faut pas les construire. Il en reste 28.

Décor des poteaux :
- bande jaune et noire de 0 à 1 m ;
- numéro de zone peint (« A1 »…« D7 ») et niveau (« -1 », « -2 »).

### 5.4 Apparitions (y inclus)
| Liste | Cellules | Positions (x, y, z) |
|---|---|---|
| Équipe A, principal (hall O, P-1) | (7..10, 1), (8..9, 2) | (−37,5, 3,2, −4,5), (−37,5, 3,2, −1,5), (−37,5, 3,2, 1,5), (−37,5, 3,2, 4,5), (−34,5, 3,2, −1,5), (−34,5, 3,2, 1,5) |
| Équipe B, principal | rotation | (37,5, 3,2, 4,5), (37,5, 3,2, 1,5), (37,5, 3,2, −1,5), (37,5, 3,2, −4,5), (34,5, 3,2, 1,5), (34,5, 3,2, −1,5) |
| Équipe A, secours (hall O, P-2) | mêmes cellules, y = 0 | — |
| Équipe B, secours | rotation, y = 0 | — |
| Chacun pour soi P-1 | (3,5), (3,16), (7,21), (10,6), (14,11), (14,22) | y = 3,2 |
| Chacun pour soi P-2 | (3,21), (4,10), (4,12), (8,24), (9,3), (13,15), (13,17), (14,6) | y = 0 |

Règles d'apparition :
- **TDM** : choisir dans la liste principale de l'équipe une position à plus de 14 m de tout ennemi (règle actuelle). S'il n'y en a aucune, prendre la liste de secours. Sinon, la règle actuelle s'applique.
- **Chacun pour soi et Course aux armes** : tirage dans les 14 apparitions `*`, avec le même filtre de 14 m, puis repli sur les cellules praticables des deux niveaux (sans rampes ni escaliers).
- Distance hall à hall : 72 m à vol d'oiseau. Au centre (noyau), il y a environ 36 m, soit environ 6 s à `BASE = 6,2 m/s`.

### 5.5 Éclairage (plan)
**Lumières réelles** : nombre fixe, jamais ajouté ni retiré en jeu, pour éviter de recompiler les shaders.

| # | Position (x, y, z) | Couleur | Distance / décroissance | Qualité 2 | Qualité 1 | Profil Performance (RP = 0) |
|---|---|---|---|---|---|---|
| L1 | (−36, 5,6, 0), hall O P-1 | 0xeaf4ff | 4,5 / 2 | oui | oui | non |
| L2 | (36, 5,6, 0), hall E P-1 | 0xeaf4ff | 4,5 / 2 | oui | oui | non |
| L3 | (−10,5, 5,6, −3), haut R1 | 0xdff3ff | 4,5 / 2 | oui | oui | non |
| L4 | (10,5, 5,6, 3), haut R2 | 0xdff3ff | 4,5 / 2 | oui | oui | non |
| L5 | (−31,5, 2,5, −3), bas R1 P-2 | 0xcfe6ff | 5,5 / 2 | oui | oui | non |
| L6 | (31,5, 2,5, 3), bas R2 P-2 | 0xcfe6ff | 5,5 / 2 | oui | oui | non |
| L7 | (0, 2,4, 2,2), couloir du noyau P-2 | 0xff2a1a (rouge secours, pulsation 0,8 Hz) | 5 / 2 | oui | intensité 0 | non |
| L8 | (36, 2,5, −21), local de pompes NE P-2 | 0x9fc8ff | 4,5 / 2 | oui | intensité 0 | non |

- **Fuites à travers les dalles** : sans ombres, une lumière traverse le béton.
  - Les lumières de P-1 sont à y = 5,6 avec une distance de 4,5 : elles n'atteignent P-2 qu'au-dessus de 1,1 m, et seulement sous les halls et le haut des rampes. Or les rampes sont pleines et les halls vides.
  - Les faces inférieures de P-2 regardent vers le bas, donc elles restent sombres (N·L < 0).
- **Néons** (émissifs, sans lumière réelle) : réglettes de 1,5 × 0,12 × 0,08 m à y = sous-face − 0,1.

  | Emplacement | Disposition | Néons par niveau |
  |---|---|---|
  | Allées | Axe z = ±15, tous les 6 m de x = −36 à 36 | 26 |
  | Bandes de places | Axes z = ±21 et ±9, entre poteaux, x = −25,5 + 9k (k = 0..6) | 28 |
  | Voies de service | Tous les 6 m | 8 |
  | Halls | 2 panneaux par hall | 4 |
  | Sas du noyau | 1 par sas | 2 |
  | **Total** | | **≈ 68** |

  - **P-1** : 61 allumés et 7 éteints, tirés à graine fixe.
  - **P-2** : environ 41 allumés. Les quadrants NE (x > 0, z < 0) et SO sont éteints à 70 %. 6 néons clignotent (variation de `instanceColor`).
- **Lumière précalculée** : une texture `lightMap` canvas de 896 × 576 px (32 px par cellule) par niveau pour le sol et une pour le plafond.
  - Base : 0,30 (P-1) ou 0,18 (P-2).
  - Disque radial de 5 m (pic 1,0) sous chaque néon allumé, avec une demi-intensité pour les clignotants.
  - Occlusion : bande sombre de 0,6 m au pied des murs, ombre floue sous les voitures (rectangle de 2,2 × 4,8 m, 0,35) et autour des poteaux.
  - Les **marquages** (lignes de places, flèches, zébras, numéros) sont peints dans la `map` du sol sur le même canvas : aucun draw call en plus.
- **Ambiance** :
  - `HemisphereLight(0x9aa3ad, 0x22262a, .55)` ;
  - pas de soleil, aucune ombre portée temps réel ;
  - `scene.background = 0x07080a` ;
  - brouillard `0x0b0d10`, 10 → 60 m sur P-1 et 8 → 45 m sur P-2, interpolé selon le y du joueur.
- **Bodycam** : `CAMF` mesure l'exposition par rayons vers le haut, ce qui donne une valeur constante en souterrain. Option : échantillonner le canvas de `lightMap` sous le joueur pour piloter `ae` (zones claires et sombres réelles).

---

## 6. Stratégie de construction Three.js r128

### 6.1 Principe : ne rien casser
- Tout le code nouveau est **conditionné par `def.levels`**. Pour les autres cartes, chaque condition ajoutée vaut `false` ou `undefined`, donc **le comportement est identique**.
- Un test de non-régression compare, pour toutes les cartes existantes, `boxes.length`, `walk`, `spawns` et `cells` avant et après.
- `buildMap(id)` reçoit une seule ligne en tête : `if (MAPS[id].levels) return buildParking(id);`.
- `buildParking` renvoie un objet `MAP` qui a **tous les champs actuels** (`grid, rows, cols, boxes, cb, walk, spawns, cells, barrels, clut, deco, wins, group, W, H, mini, ms, cx, cz, doors`) plus :
  - `levels: [0, 3.2]` ;
  - `ceilY: 6.1` ;
  - `nav` (graphe multi-niveaux) ;
  - `minis: [canvasP2, canvasP1]` ;
  - `lvlGroups: [groupP2, groupP1]`.
  - `walk` et `grid` contiennent ceux de P-1, ce qui suffit pour les fonctions qui les lisent sans connaître les niveaux.

### 6.2 Modifications du moteur
Ces modifications sont minimales et conditionnelles.

| # | Endroit | Changement | Effet sur les anciennes cartes |
|---|---|---|---|
| E1 | `MAPS` | Ajouter `parking: {name:'Parking Central', levels:true, modes:['tdm','ffa','gun'], grids:{P1:[…],P2:[…]}, …}`. Les grilles sont copiées du JSON. | Aucun |
| E2 | `buildMap` | Ajouter `if(def.levels)return buildParking(id)`. | Aucun |
| E3 | Nouvelle fonction `addBoxSplit(min,max,type,flags)` | **Découpe** la boîte aux bords de cellule (x et z multiples de 3 m) et range chaque morceau dans sa cellule. | Aucun (non utilisée ailleurs) |
| E4 | `moveBody` | Après le sol, ajouter `if(MAP.ceilY!=null&&e.pos.y+h>MAP.ceilY){e.pos.y=MAP.ceilY-h;if(e.vel.y>0)e.vel.y=0}`. | `ceilY` indéfini, donc aucun |
| E5 | `rayWorld` | Ajouter un plan de plafond symétrique au plan de sol, si `MAP.ceilY`. Dans la boucle, ajouter `if(b.dead\|\|b.nr)continue`. | Aucun : aucune boîte n'a `nr` |
| E6 | `updNades` | Rebond sur `MAP.ceilY` si défini. | Aucun |
| E7 | `pickSpawn` | Conserver le `y` de la position choisie (aujourd'hui y = 0). Ajouter la liste de secours `MAP.spawnsAlt` si elle existe. Garder le y des cellules. | Les anciennes positions ont déjà y = 0 |
| E8 | `pathTo` (IA) | Ajouter `if(MAP.nav)return navPath(e,target)`. | Aucun |
| E9 | Mini-carte | Utiliser `MAP.minis?.[lvlOf(PL)] ?? MAP.mini`. Afficher les entités de l'autre niveau en cercle creux avec ▲ ou ▼ (sauf en Hardcore). | Aucun |
| E10 | Caméra | Lisser la marche : `e.stepY`, qui absorbe les montées de ≤ 0,35 m (rampes, marches) et décroît en 0,12 s. À appliquer seulement à l'œil, jamais à la physique. | `stepY` reste 0 pour les autres cartes. **Sans risque pour la visée** : la visée reste sur l'axe. |
| E11 | Sélecteurs de mode et de carte | Filtrer avec `def.modes` quand il existe. | Aucun |
| E12 | Mode Zombies | `P.zmap` inchangé ; le parking n'est pas proposé. | Aucun |

`lvlOf(e)` vaut 0 si la cellule de e est une cellule de rampe (couche 0), sinon `e.pos.y > 1.6 ? 1 : 0`.

### 6.3 Collision (boîtes)
| Élément | Boîtes | Nombre estimé |
|---|---|---|
| Blocs `#` | 1 boîte par cellule, y 0 → 6,1 | 104 |
| Dalle P-1 | 1 boîte par cellule P-1 qui n'est ni `#`, ni `O`, ni `R`, ni `S` (`min.y 2,9`, `max.y 3,2`) + palier haut des cages + passerelle du noyau | ≈ 365 |
| Poteaux | 28 poteaux × 4 quarts (découpés par E3) | 112 |
| Voitures | 2 boîtes par voiture : caisse (0 → 0,9, longueur totale) et habitacle (0,9 → 1,45 ou 2,1, longueur 2,6 m) ; puis découpe E3 | ≈ 90 voitures, ≈ 300 boîtes |
| Rampes | 32 marches de 0,1 m (pas de 0,656 m), **pleines** de y = 0 jusqu'au dessus de la marche, ×2 rangées, découpe E3 | ≈ 80 par rampe, 160 au total |
| Parapets de rampe | 1 par cellule et par côté, sommet = surface max + 1,0 | 28 |
| Garde-corps (`nr`) | Trémies, paliers, noyau | ≈ 40 |
| Escaliers (S1, S2, S3) | Marches pleines de 0,16 m (10 par volée) + paliers, découpe E3 | ≈ 3 × 30 = 90 |
| Voiles fins, halls, cages, noyau | Segments de 0,3 m entre ouvertures | ≈ 60 |
| Petits objets (bornes, séparateurs, armoires, barils) | — | ≈ 30 |
| **Total** | | **≈ 1 300 boîtes** (contre 114 à 482 aujourd'hui) |

Le coût par requête reste local :
- environ 2 à 6 boîtes par cellule ;
- `nearBoxes` lit 9 cellules ;
- `rayWorld` lit les cellules traversées.

Le nombre total de boîtes n'intervient pas dans la boucle. Il faut le vérifier en phase 2, avec le temps de `rayWorld` mesuré sur 1 000 rayons.

**Rampes et marches** : la montée automatique est de 0,35 m, et les marches font 0,1 m (rampes) et 0,16 m (escaliers). Les joueurs et les bots montent donc **sans code nouveau**. En descente, la chute est de 0,1 à 0,16 m par marche. La vitesse verticale reste au-dessus de −6, donc pas d'animation d'atterrissage. Le lissage E10 supprime les à-coups de l'œil. Le visuel de la rampe est un **plan incliné lisse** de 6 × 21,24 m ; les escaliers ont un visuel en marches réelles.

Alternative plus tard : un sol analytique `floorAt(x,z)` pour les rampes dans `moveBody`, plus propre mais plus intrusif.

### 6.4 Navigation à étages (`MAP.nav`)
- **Nœuds** : `id = L·(R·C) + r·C + c`, avec L = 0 pour P-2 et L = 1 pour P-1.
  - **Couche 0** : cellules praticables de la grille P-2, y compris `R` (c4-10 et c17-23).
  - **Couche 1** : cellules praticables de P-1 **sans** les `R` ni les `O`.
- **Arêtes 4-voisins** (plus les diagonales si les deux orthogonales sont libres, comme l'A* actuel), dans une même couche. Les exceptions :
  - une cellule `R` n'est reliée à ses voisines **que dans l'axe de la rampe**, côté bas (R1 : (7-8, 4) ↔ (7-8, 3)) ;
  - le haut de la rampe : (7-8, 10) couche 0 ↔ (7-8, 11) couche 1. R2 s'obtient par rotation ;
  - les arêtes (7-8, 10) ↔ (7-8, 11) en couche 0 sont **interdites** (mur de rampe).
- **Portails d'escalier** : arêtes de coût 14 m qui portent une **polyligne de points de passage** (x, y, z) suivie à la lettre par le bot.
  - S1 : P-2 (2, 2) ↔ P-1 (2, 2). Points : porte, palier bas (−37,5, 0, −18,8), pied de volée (−37,5, 0, −19,6), palier (−36, 1,6, −23,1), haut de volée 2 (−34,5, 3,2, −19,4), porte. S2 par rotation.
  - S3 : {P-2 (8, 12), (9, 12), (8, 15), (9, 15)} ↔ {P-1, mêmes cellules}. Points : couloir bas (x, 0, 2,2), pied de volée A (−1,6, 0, 1,8), palier (0, 1,6, −2,2), haut de volée B (1,6, 3,2, 1,8), passerelle (x, 3,2, 2,2), sas.
- **Sauts dans les trémies** (v2, à sens unique) : P-1 (r, 3) pour r = 7-8, vers R1 couche 0 (r, 4) ; P-1 (6 | 9, c) vers R1 (7 | 8, c). R2 par rotation.
- **A\*** : 1 008 nœuds au maximum (2 × 504). L'heuristique est la distance 3D, et le coût vertical est compté sur les rampes et les portails. On met en cache `nearestWalk` par couche.
- **Suivi** : le bot suit x et z ; `moveBody` gère y. Les détecteurs de blocage existants (saut au hasard puis recalcul) restent actifs. Si un bot est bloqué deux fois sur un portail, le portail est pénalisé (+30) pendant 10 s.
- **Perception** : `los` est déjà en 3D et les dalles le bloquent. Les bruits de tir ne tiennent pas compte des dalles, ce qui est acceptable : les bots « entendent » à travers les étages.

### 6.5 Rendu
- **Groupes** :
  - `lvlGroups[0]` (P-2) et `lvlGroups[1]` (P-1) ;
  - plus un groupe `openings` qui contient tout ce qui est dans un rayon de 6 m d'une cellule `O`, `R` ou `S`, toujours visible.
  - Si le joueur est sur P-2, les **objets** de P-1 (voitures, accessoires, néons) sont masqués hors `openings`. Les dalles restent visibles : c'est le plafond. Le principe est le même dans l'autre sens.
  - On ne fait aucun changement de matériau : seul `visible` change.
- **Fusion** :
  - béton (blocs, voiles, poteaux, parapets, dalles) fusionné **par niveau et par quadrant** (2 × 4 morceaux), pour que le frustum culling reste utile ;
  - un matériau `MeshLambertMaterial` par famille : béton mur, sol P-1, sol P-2, plafond.
- **InstancedMesh** (r128 accepte `setColorAt`) :
  - voitures : 3 variantes (citadine, berline, utilitaire), chacune une géométrie low-poly fusionnée (≈ 300–500 tris) avec couleurs de sommets ; couleur de carrosserie par instance ;
  - diffuseurs de néons : 1 par niveau, `MeshBasicMaterial` blanc, `instanceColor` à allumé, éteint (0x222) ou clignotant ;
  - roues de butée, tuyaux, chemins de câbles, extincteurs.
  - **`frustumCulled = false`** sur chaque InstancedMesh : en r128 la sphère englobante ne couvre pas les instances. Comme on découpe par niveau, cela coûte peu.
- **Voitures bâchées** : le modèle Poly Haven `covered_car` existant, 4 à 6 exemplaires sur P-2, via `phPlace`.
- **Accessoires Poly Haven existants**, placés à la main (liste au §7) avec une graine fixe.
- **Signalétique** : un atlas canvas de 1024 × 512 (sortie, P-1/P-2, flèches, « HAUTEUR LIMITÉE 2,0 m », numéros de place, « HORS SERVICE », pictogramme escalier). Les quads sont fusionnés en 1 draw call par niveau.
- **Ombres** : `castShadow`/`receiveShadow` sont faux partout. La `lightMap` les remplace.
- **Qualité** :
  - q2 : 8 lumières, flaques avec léger reflet du `envMap` (HDRI déjà chargé, sinon couleur seule) ;
  - q1 : 6 lumières ;
  - profil Performance (RP = 0) : 0 lumière ponctuelle, uniquement `lightMap` et émissifs. C'est le même rendu, en moins vivant.

### 6.6 Mini-carte
- Deux canvas, un par niveau, de 28 × 18 cellules :
  - rampes en orange, trémies hachurées, escaliers en violet ;
  - étiquette « P-1 » ou « P-2 » en haut à gauche.
- La mini-carte bascule selon `lvlOf(PL)`.

---

## 7. Ressources 3D du parking

| Ressource | Source | Quantité | Statut |
|---|---|---|---|
| Béton des murs et poteaux | `www/models/tex/concrete` (existant) | — | Réutilisé |
| Sol P-2 | `www/models/tex/floor` ou `concrete`, assombri, avec taches d'huile peintes sur canvas | — | Réutilisé + procédural |
| Sol P-1 en époxy vert | Procédural : canvas de base 0x3f6b4f, bruit, marquages | — | Nouveau, sans fichier |
| Plafond | `concrete`, répété, éclairci | — | Réutilisé |
| Voitures : citadine, berline, utilitaire | Procédural : boîtes chanfreinées + cylindres de roues + vitres sombres, fusionnés | 3 géométries | Nouveau, sans fichier |
| Voiture bâchée | `ph_covered_car` | 4–6 | Existant |
| Séparateurs GBA | `ph_concrete_road_barrier` (+_02) | 2 + quelques-uns en décor | Existant |
| Barils, bidons, sacs de ciment | `ph_barrel`, `ph_jerrycan`, `ph_cement_bag` | 6–10 | Existant |
| Panneau « sol glissant » | `ph_wet_floor_sign` | 2 (P-2, flaques) | Existant |
| Poubelles, sacs | `ph_trash_can`, `ph_trashbag` | 6 | Existant |
| Armoires et coffrets électriques | `ph_utility_box_01/02` | 4–8 (locaux, poteaux) | Existant |
| Étagères de local | `ph_steel_shelves`, `ph_metal_rack` | 2–4 | Existant |
| Rideaux métalliques (locaux fermés en décor) | `ph_rollershutter_door` | 2 | Existant |
| Néons | Procédural : boîtier + diffuseur | ≈ 136 | Nouveau |
| Tuyaux (sprinkleurs, eaux usées), chemins de câbles | Procédural : cylindres et boîtes, InstancedMesh | ≈ 120 segments | Nouveau |
| Butées de roues | Procédural : boîte arrondie jaune | ≈ 180 | Nouveau |
| Garde-corps | Procédural : tubes + montants | ≈ 120 m linéaires | Nouveau |
| Portes coupe-feu, portes d'ascenseur | Procédural : boîte + canvas | 12 + 4 | Nouveau |
| Bornes de paiement / recharge | Procédural : boîte + écran émissif | 4 | Nouveau |
| Extincteurs (sur poteaux) | Procédural : cylindre rouge | ≈ 14 | Nouveau |
| Signalétique | Atlas canvas | 1 | Nouveau, original et générique |
| Textures facultatives (phase 4) | ambientCG ou Poly Haven CC0 : béton taché, époxy | 2 × 1K JPG ≤ 300 Ko | À télécharger si le procédural ne suffit pas |

**Poids ajouté prévu : 0 octet** en phase 2 (maquette grise) et **≤ 1 Mo** en phase 4. Il n'y a aucune marque ni aucun logo, et aucun élément n'est repris d'un autre jeu.

---

## 8. Risques, performances, phases et retour arrière

### 8.1 Budget de performance
Ce sont des **cibles** à mesurer avec le même script d'audit (headless) que les autres cartes, puis sur appareil par APK de test.

| Indicateur | Référence actuelle (mesurée) | Cible parking (q2) | Estimation (non mesurée) |
|---|---|---|---|
| Draw calls | entrepot 244 · docks 323 · ville 432 | **≤ 300** | ≈ 200–280 (béton 16, sols et plafonds 8, voitures 6 + bâchées ≈ 12, néons 2, instanciés ≈ 8, accessoires ≈ 60, signalétique 2, plus personnages et effets comme ailleurs) |
| Triangles | entrepot 717 k · medina 1 653 k | **≤ 700 k** | Voitures ≈ 90 × 400 = 36 k ; décor statique < 100 k ; le reste comme ailleurs |
| Lumières ponctuelles | docks 10 · bourg 8 | **8 / 6 / 0** | Fixe |
| Boîtes de collision | 114–482 | ≤ 1 400 | ≈ 1 300 (coût local, voir §6.3) |
| Nouvelles données | — | ≤ 1 Mo | 0 en maquette |
| Ombres temps réel | Soleil sur les autres cartes | **Aucune** | Économise une passe complète |

### 8.2 Risques
| # | Risque | Probabilité | Impact | Parade |
|---|---|---|---|---|
| R1 | Rayons qui traversent une boîte débordant de sa cellule (voitures de 4,5 m, poteaux en coin) | Certaine sans parade | Balles qui traversent les voitures | `addBoxSplit` (E3) et un test qui vérifie que chaque boîte est incluse dans sa cellule |
| R2 | À-coups de caméra sur les rampes et escaliers | Moyenne | Inconfort, visée | Lissage `stepY` (E10) sur l'œil uniquement ; sol analytique en repli |
| R3 | Bots bloqués dans les escaliers et au haut des rampes | Moyenne | IA ridicule | Polylignes de portail, pénalité de portail, détecteur de blocage existant. Test : 10 bots, 3 min, aucun immobile plus de 5 s |
| R4 | Lumière qui traverse les dalles | Moyenne | Fausse impression | Positions et distances du §5.5 ; capture de contrôle sous chaque lumière |
| R5 | Coût GPU de 8 lumières par fragment sur mobile | Moyenne | FPS | 6 en q1, 0 en profil Performance ; coupure auto `lowFx` sous 40 FPS (existante) |
| R6 | Recompilation des shaders si le nombre de lumières change | Faible | Saccade | Nombre fixe, seule l'intensité passe à 0 |
| R7 | Blocage au spawn TDM (un seul hall par équipe) | Moyenne | Frustration | 3 sorties, pan plein face à la voie, apparitions de secours sur P-2, filtre de 14 m |
| R8 | P-2 trop sombre et illisible | Moyenne | Frustration | Plancher de lumière 0,18, flèches au sol claires, néons visibles, exposition bodycam (option) |
| R9 | Régression des cartes existantes | Faible | Grave | Tout est conditionné (§6.2), test de non-régression, smoke tests sur toutes les cartes et tous les modes |
| R10 | InstancedMesh qui disparaît (culling) | Certaine sans parade | Voitures invisibles | `frustumCulled = false` |
| R11 | Grenades et explosions entre niveaux | Faible | Incohérence | Déjà géré : rebond sur les boîtes 3D et dégâts via `los`. Il ne reste que le plafond (E6) |
| R12 | Mode Zombies incompatible | Certaine | — | Carte exclue en v1 (`modes`) ; adaptation plus tard avec des régions par couche |
| R13 | Hauteur libre de 2,9 m et sauts | Faible | Bosses de tête | Comportement voulu (`moveBody` gère les sous-faces) |
| R14 | Asymétrie du noyau S3 | Faible | Équité | Compensation pied ouest / arrivée est (§4.3), à valider en test |

### 8.3 Phases (une branche `map-parking` issue de `main`, un commit par phase)
| Phase | Contenu | Critère d'acceptation | Retour arrière |
|---|---|---|---|
| 0 (fait) | Conception : ce dossier, sur `design-maps` | Validation de l'utilisateur | Rien à défaire |
| 1 | Moteur : E1–E12 avec une carte vide de test | Non-régression identique sur toutes les cartes ; `tests/*.js` au vert | `git revert` du commit |
| 2 | Maquette grise : blocs, dalle, poteaux, rampes, escaliers, garde-corps, voitures en boîtes | Script Playwright : monter et descendre chaque rampe et escalier, sauter dans les trémies, tirer à travers les garde-corps et pas à travers les dalles, chaque boîte dans sa cellule | Revert |
| 3 | Navigation à étages et bots | 10 bots, 3 min, TDM et FFA : ≥ 40 % des combats sur P-2 ou dans l'épine, aucun bot bloqué plus de 5 s | Revert |
| 4 | Habillage : matériaux, `lightMap`, néons, voitures, accessoires, signalétique, mini-carte | Captures de jour type ; budget du §8.1 mesuré | Revert |
| 5 | Performance et finition : niveaux de qualité, profil Performance, son (option), APK de test via `test-apk/parking` | Mesures notées dans ce document ; essai sur appareil par l'utilisateur | Revert |
| 6 | Fusion sur `main` **uniquement après le mot « merge » de l'utilisateur** | — | Branche `backup/main-pre-maps` |

Aucune ancienne carte n'est supprimée à aucune phase. Les remplacements (README §3) passent par une section « Classique » du sélecteur.
