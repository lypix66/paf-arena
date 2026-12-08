# Pipeline des créatures et du bunker (phase 6)

Scripts hors ligne qui produisent les fichiers de `www/models/`. Ils ne s'exécutent pas dans le jeu.

| Script | Sortie | Source (CC0) |
|---|---|---|
| `build_giant.py` | `zgiant.txt`, `zgiant_c/_n.jpg` (Colosse) | « Giant Mutant », Eldritch Grim, OpenGameArt |
| `build_darsh.py` | `zexp.txt`, `zexp_c/_n.jpg` (Expérimentation) | « Darsh - Undead Creature », Eldritch Grim, OpenGameArt |
| `build_extra.py` | `zmbx.txt` (animations supplémentaires du zombie humain) | Quaternius, Universal Animation Library 1 et 2 |
| `recolor.py` | `zsol_*`, `zrun_*` (variantes de tenue) | dérivées des textures AnyRPG « Male City Zombie » |
| `btex.py` | `tex/{bwall,bfloor,tiles,metalp}_{c,n,m}.jpg` | textures procédurales originales |
| `bmap.py` | contrôle de la grille du bunker (portes, secteurs) | - |

`zpipe.py` contient le reciblage, la mise au sol, la décimation et l'écriture des packs. `ual.py` lit les GLB Quaternius, `glbmesh.py` lit les maillages GLB.
Les archives sources ne sont pas versionnées : télécharger depuis OpenGameArt ou quaternius.com dans `dl/`, puis lancer chaque script avec le dossier de sortie en argument.
