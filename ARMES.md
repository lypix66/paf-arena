# Architecture des armes (phase 10)

Ce document décrit comment une arme 3D importée est posée dans la main du joueur, et comment les accessoires s'y fixent.

Tout le code est dans `www/index.html`. Les noms de fonctions donnés ici permettent de le retrouver.

## 1. Le problème corrigé

Avant la phase 10, chaque accessoire était placé avec des décalages écrits à la main, arme par arme, dans le repère de l'ancien modèle procédural. Les modèles importés n'ont ni la même échelle, ni la même origine, ni la même inclinaison. Il en résultait :

- des optiques flottant au-dessus du rail ;
- des poignées sous le vide ;
- des chargeurs allongés détachés du puits ;
- des silencieux décalés du canon ;
- des mains de revolver qui masquaient les organes de visée.

## 2. Repère normalisé

- **Import** (`xmParse`, `xmLevel`) : chaque modèle source est ramené à une longueur 1, bouche du canon vers −z. Les modèles livrés inclinés sont remis à plat par une rotation mesurée (`XROT`, par exemple l'AR-15 de −0,089 rad).
- **Relevé par arme** (`WRIG`) : toutes les cotes sont mesurées sur le modèle, en unités source.
  - `L` : longueur réelle de l'arme (m).
  - `mz` : bouche du canon (z, y).
  - `top` / `bot` : rail supérieur et rail inférieur, avec leur type (`pic`, `base`, `slide`) et leur étendue.
  - `grip` / `tang` : poignée, ou queue de détente pour les armes de poing.
  - `lh` : main d'appui.
  - `mag` : puits de chargeur.
  - `ej` : fenêtre d'éjection.
  - `rm` : zones du modèle à masquer quand un accessoire les remplace (organes de visée fixes, poignée d'origine).
  - `no` : combinaisons interdites.
- **Transformation** (`xRig`) : T(v) = s·(v − m) + Q, avec s = L / étendue. Le point d'ancrage Q est, selon l'arme :
  - la queue de détente (armes de poing) ;
  - le centre de la poignée ;
  - le point de main historique.

  L'axe du canon est mesuré sur la géométrie (`S.mx`). Il est partagé par toutes les sondes.
- **Sondes** (`rigMounts`) : `top`, `bot`, `mz`, `rb`, `butt`, `ej`. La sonde `probe(haut/bas, z0, z1)` lit la surface réelle du modèle sur une plage, pour poser une embase ou une poignée au contact.

## 3. Métadonnées des accessoires (`AMETA`)

Chaque accessoire déclare :

- son emplacement : optique, bouche, sous le canon, chargeur ;
- le type de fixation attendu : rail Picatinny, embase, plaque de culasse, filetage coaxial ;
- ses dimensions ;
- ses exclusions (`lock`).

La compatibilité (`attOk`) est déduite des fixations présentes sur l'arme et de la liste `no`. Il n'y a donc plus de table d'exceptions arme par arme.

## 4. Construction (`attBuild`)

- **Optiques** :
  - sur rail, montées par un rehausseur qui ne passe sous la ligne de mire que si l'arme a des organes de visée fixes à masquer ;
  - sur une embase posée sur la carcasse, cotes lues par la sonde (fusils à verrou) ;
  - sur une plaque de culasse (armes de poing).
- **Bouche** : silencieux et freins coaxiaux à l'axe mesuré du canon.
- **Sous le canon** : la poignée est posée à la hauteur lue par la sonde sur sa longueur.
- **Chargeurs allongés** : prolongent le chargeur d'origine selon sa direction réelle. Les fragments parasites sous le puits sont filtrés, et la teinte reprend la moyenne de la texture d'origine.

## 5. Visée

`adsSolve` calcule la distance œil-viseur. La distance d'origine est conservée grâce à la correspondance vers l'ancien repère (`toOld`).

Les profils `ADSP` ajustent cette distance pour trois couples arme/optique où le corps de l'arme masquait trop le centre de l'écran :

- AR + holographique : 0,44 m ;
- RAK + holographique : 0,40 m ;
- SMG + organes fixes : 0,45 m.

**Aucune trajectoire, aucun centre optique, aucun recul et aucune sensibilité n'ont été modifiés.**

## 6. Validation

- **Banc d'essai** (Armurerie, onglet « Banc ») :
  - 7 vues de l'arme équipée : profil, face, dessus, optique, bouche, sous le canon, chargeur ;
  - bouton « Essai au stand » : première personne, visée et rechargement, sans bots.
- **Test automatique** `tests/arms10.js`, en CI : 76 combinaisons arme/accessoire. Il vérifie :
  - l'échelle à ±4 % ;
  - chaque accessoire fixé à moins de 3 mm de l'arme ;
  - les pièces de bouche coaxiales à 2 mm près ;
  - le viseur résolu ;
  - les combinaisons interdites refusées ;
  - l'absence d'erreur JavaScript.
- **Test de visée** `tests/ads.js` : centre de l'écran dégagé à 32 % au plus (36 % toléré pour le SMG, dont le corps est large).

Ces tests ne remplacent pas un essai sur un vrai téléphone : la validation sur S24 reste à faire.

## 7. Ajouter une arme

1. Convertir le modèle (`tools/wconv.py`). Vérifier qu'il est à plat ; sinon, ajouter un angle dans `XROT`.
2. Relever ses cotes dans `WRIG` en unités source, à l'aide des vues du banc.
3. Déclarer ses fixations (`top`, `bot`, `mz`, `mag`). La compatibilité des accessoires en découle.
4. Lancer `node tests/arms10.js` et `node tests/ads.js`, puis contrôler les 7 vues du banc.
