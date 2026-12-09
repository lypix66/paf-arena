# Registre des ressources (ASSET_CATALOG)

Ce registre recense les ressources tierces intégrées au jeu : origine, licence, usage et modifications.
**Règle du projet : aucun fichier n'est intégré si ses droits sont incertains.**

Ressources acceptées :
- licence CC0 / domaine public confirmé ;
- ou licence autorisant explicitement l'usage commercial dans un jeu.

Ressources refusées :
- éléments extraits de jeux commerciaux (Call of Duty, Counter-Strike, etc.) ;
- remakes de cartes réalisés par des fans ;
- fichiers sans licence identifiable ;
- licences « non commercial ».

Les cartes s'inspirent de principes de conception (circulation, lignes de vue, symétrie), jamais de fichiers, géométries, textures, noms ou logos existants.

## Phase 9 : carte « Site d'essai »

Toutes ces ressources viennent de **Poly Haven** (https://polyhaven.com, licence CC0 1.0 sur l'ensemble du site) :
- usage commercial autorisé ;
- aucune attribution obligatoire, mais créditée ici volontairement ;
- redistribution libre, y compris modifiée.

Licence vérifiée sur https://polyhaven.com/license, et auteurs relevés via l'API publique `api.polyhaven.com/info/<id>`.

### Modèles 3D (mobilier et équipements)

| Ressource | Créateur | Source | Licence | Usage commercial | Attribution requise | Format | Taille intégrée | Utilisation | Modifications |
|---|---|---|---|---|---|---|---|---|---|
| Sofa 02 (`sofa_02`) | Kirill Sannikov | https://polyhaven.com/a/sofa_02 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_sofa_02.txt` + 3 JPG 512 px | 160 Ko | Site d'essai — Canapé du salon | Conversion `gltf2xm.py` (positions int16, textures 512 px), 2728 triangles |
| Modern Coffee Table 01 (`modern_coffee_table_01`) | Amin | https://polyhaven.com/a/modern_coffee_table_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_modern_coffee_table_01.txt` + 3 JPG 512 px | 193 Ko | Site d'essai — Table basse | Conversion `gltf2xm.py` (positions int16, textures 512 px), 4504 triangles |
| Side Table 01 (`side_table_01`) | James Ray Cock | https://polyhaven.com/a/side_table_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_side_table_01.txt` + 3 JPG 512 px | 188 Ko | Site d'essai — Guéridon | Conversion `gltf2xm.py` (positions int16, textures 512 px), 2756 triangles |
| Painted Wooden Cabinet (`painted_wooden_cabinet`) | Kirill Sannikov | https://polyhaven.com/a/painted_wooden_cabinet | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_painted_wooden_cabinet.txt` + 3 JPG 512 px | 192 Ko | Site d'essai — Buffet TV | Conversion `gltf2xm.py` (positions int16, textures 512 px), 2227 triangles |
| Television 01 (`Television_01`) | Gabriel Radić | https://polyhaven.com/a/Television_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_television_01.txt` + 3 JPG 512 px | 175 Ko | Site d'essai — Téléviseur | Conversion `gltf2xm.py` (positions int16, textures 512 px), 1918 triangles |
| Hanging Picture Frame 01 (`hanging_picture_frame_01`) | James Ray Cock | https://polyhaven.com/a/hanging_picture_frame_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_hanging_picture_frame_01.txt` + 9 JPG 512 px | 200 Ko | Site d'essai — Cadres muraux | Conversion `gltf2xm.py` (positions int16, textures 512 px), 2586 triangles |
| Wooden Bookshelf Worn (`wooden_bookshelf_worn`) | Ulan Cabanilla | https://polyhaven.com/a/wooden_bookshelf_worn | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_wooden_bookshelf_worn.txt` + 3 JPG 512 px | 387 Ko | Site d'essai — Bibliothèque | Conversion `gltf2xm.py` (positions int16, textures 512 px), 10106 triangles |
| Painted Wooden Shelves (`painted_wooden_shelves`) | Kirill Sannikov | https://polyhaven.com/a/painted_wooden_shelves | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_painted_wooden_shelves.txt` + 3 JPG 512 px | 133 Ko | Site d'essai — Étagère | Conversion `gltf2xm.py` (positions int16, textures 512 px), 524 triangles |
| Vintage Day Bed (`vintage_day_bed`) | Aron Łyczek | https://polyhaven.com/a/vintage_day_bed | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_vintage_day_bed.txt` + 3 JPG 512 px | 228 Ko | Site d'essai — Lit de la chambre | Conversion `gltf2xm.py` (positions int16, textures 512 px), 2715 triangles |
| Painted Wooden Nightstand (`painted_wooden_nightstand`) | Kirill Sannikov | https://polyhaven.com/a/painted_wooden_nightstand | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_painted_wooden_nightstand.txt` + 3 JPG 512 px | 146 Ko | Site d'essai — Table de chevet | Conversion `gltf2xm.py` (positions int16, textures 512 px), 470 triangles |
| Electric Stove (`electric_stove`) | Kuutti Siitonen | https://polyhaven.com/a/electric_stove | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_electric_stove.txt` + 6 JPG 512 px | 615 Ko | Site d'essai — Gazinière | Conversion `gltf2xm.py` (positions int16, textures 512 px), 13914 triangles |
| Metal Tool Chest (`metal_tool_chest`) | Yann Kervran, John Hutcheson | https://polyhaven.com/a/metal_tool_chest | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_metal_tool_chest.txt` + 3 JPG 512 px | 478 Ko | Site d'essai — Servante d'atelier (garage) | Conversion `gltf2xm.py` (positions int16, textures 512 px), 14576 triangles |
| Wooden Picnic Table (`wooden_picnic_table`) | Ulan Cabanilla | https://polyhaven.com/a/wooden_picnic_table | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_wooden_picnic_table.txt` + 6 JPG 512 px | 443 Ko | Site d'essai — Table de pique-nique (jardin) | Conversion `gltf2xm.py` (positions int16, textures 512 px), 10210 triangles |
| Outdoor Table Chair Set 01 (`outdoor_table_chair_set_01`) | James Ray Cock | https://polyhaven.com/a/outdoor_table_chair_set_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_outdoor_table_chair_set_01.txt` + 6 JPG 512 px | 555 Ko | Site d'essai — Salon de jardin | Conversion `gltf2xm.py` (positions int16, textures 512 px), 9828 triangles |
| Exterior Aircon Unit (`exterior_aircon_unit`) | Monsta3D | https://polyhaven.com/a/exterior_aircon_unit | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_exterior_aircon_unit.txt` + 12 JPG 512 px | 1052 Ko | Site d'essai — Climatiseurs extérieurs | Conversion `gltf2xm.py` (positions int16, textures 512 px), 18986 triangles |
| Security Light (`security_light`) | Maximilian Schuster | https://polyhaven.com/a/security_light | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_security_light.txt` + 9 JPG 512 px | 598 Ko | Site d'essai — Projecteurs de façade | Conversion `gltf2xm.py` (positions int16, textures 512 px), 4668 triangles |
| Modern Ceiling Lamp 01 (`modern_ceiling_lamp_01`) | James Ray Cock | https://polyhaven.com/a/modern_ceiling_lamp_01 | CC0 1.0 | Oui | Non (crédit volontaire) | glTF 1k → `ph_modern_ceiling_lamp_01.txt` + 9 JPG 512 px | 344 Ko | Site d'essai — Suspensions | Conversion `gltf2xm.py` (positions int16, textures 512 px), 5602 triangles |

### Textures PBR (couleur, relief, rugosité)

Les textures sont téléchargées en 1k, puis converties en JPG.

| Ressource | Créateur | Source | Licence | Usage commercial | Attribution requise | Format | Taille intégrée | Utilisation | Modifications |
|---|---|---|---|---|---|---|---|---|---|
| Wood Floor (`wood_floor`) | Dimitrios Savva | https://polyhaven.com/a/wood_floor | CC0 1.0 | Oui | Non | JPG 1024 px ×3 → `tex/woodfl_*` | 264 Ko | Parquet des séjours | Aucune |
| Leafy Grass (`leafy_grass`) | Charlotte Baglioni | https://polyhaven.com/a/leafy_grass | CC0 1.0 | Oui | Non | JPG 512 px ×3 → `tex/grass_*` | 180 Ko | Pelouses, haies, feuillages | Réduite à 512 px |
| Clay Roof Tiles 02 (`clay_roof_tiles_02`) | Amal Kumar | https://polyhaven.com/a/clay_roof_tiles_02 | CC0 1.0 | Oui | Non | JPG 1024 px ×3 → `tex/rooft_*` | 440 Ko | Toitures, abri de jardin | Aucune |
| White Planks Clean (`white_planks_clean`) | Rob Tuytel | https://polyhaven.com/a/white_planks_clean | CC0 1.0 | Oui | Non | JPG 1024 px ×3 → `tex/siding_*` | 240 Ko | Bardage des façades, palissades | Image transposée (lames horizontales), canaux du relief permutés |
| Dirty Carpet (`dirty_carpet`) | Rohit Seervi | https://polyhaven.com/a/dirty_carpet | CC0 1.0 | Oui | Non | JPG 512 px ×3 → `tex/carpet_*` | 144 Ko | Moquette des chambres | Réduite à 512 px |

### Ressources déjà présentes, réutilisées sur la carte

- **Poly Haven (CC0)**, intégrées lors des phases précédentes (détail dans le README, section « Crédits textures et objets 3D ») :
  - textures `plaster`, `tiles`, `concrete`, `walk`, `road`, `brickp`, `boards`, `bark`, `ground` ;
  - objets `covered_car`, `concrete_road_barrier`, `barrel_03`, `wooden_crate_02`, `metal_trash_can`, `trashbag`, `old_tyre`, `steel_frame_shelves_01`.
- **Créations originales (procédurales, dans le code)** :
  - architecture : murs avec ouvertures, encadrements, volets, battants de porte, sols, plafonds, toits à deux pans, cheminées, gouttières ;
  - toits-terrasses, escaliers, garde-corps ;
  - cuisines (plans de travail, placards, hotte) ;
  - extérieurs : haies, palissades, arbres feuillus, abri de jardin, camion fourgon, grillage de l'enceinte, poteaux électriques, château d'eau, tour d'observation, collines ;
  - marquage routier, trottoirs et bordures.
  - Aucun de ces éléments ne reproduit un modèle existant.

## Sources explorées et non retenues

| Source | Résultat | Raison |
|---|---|---|
| ambientCG (CC0) | Accessible | Non utilisé pour cette carte : Poly Haven couvrait les besoins. Reste une source valide pour les prochaines cartes. |
| OpenGameArt | Accessible | Licences variables (CC0, CC-BY, GPL…) à vérifier fichier par fichier. Rien de nécessaire pour cette carte. |
| Kenney.nl, Quaternius, KayKit (Kay Lousberg), Sketchfab, itch.io, 3dvalley | **Inaccessibles** depuis l'environnement de développement (connexion refusée par le pare-feu réseau) | Non téléchargées. Kenney, Quaternius et KayKit sont en CC0 et restent de bons candidats si l'accès réseau est ouvert. |
| github.com/petroulacl/fps-buildings-env-kit, github.com/Touhid-HZ/shooter-asset-library | API GitHub inaccessible (403) | **Licence non vérifiée, donc non intégrées.** |
| Remakes de cartes célèbres (Nuketown, Shipment, Rust, Dust II…) | Non téléchargés | Droits incompatibles : géométrie et identité appartiennent à leurs éditeurs. Consultés uniquement comme principes de conception (symétrie, rue centrale, maisons traversantes). |

## Phase 10 : sources réexaminées pour les cartes

Pour cette phase, aucun nouveau fichier tiers n'a été intégré dans les cartes. Les améliorations du Site d'essai sont des créations procédurales originales : végétation, camion, rambardes, finitions intérieures. S'y ajoutent les objets Poly Haven déjà présents, réutilisés.

| Source | Accès | Licence vérifiée | Décision |
|---|---|---|---|
| github.com/petroulacl/fps-buildings-env-kit : packs Kenney (City Kit Suburban, Modular Buildings, Tiny Town, City Kit Roads, Desert Shooter) | Clone git accessible | **CC0 1.0** : fichiers `License.txt` d'origine de Kenney présents dans chaque pack | **Non intégrés.** Style jouet (couleurs unies, toits verts, proportions arrondies), incompatible avec la direction réaliste en PBR de PAF ARENA. Licence sûre : utilisables pour un futur mode stylisé. |
| Même dépôt : `environment/vegetation/polypizza-stylized-nature-gltf` (attribué à Quaternius) | Clone git accessible | **Non vérifiée.** Le CC0 n'est affirmé que dans le README du dépôt tiers. Aucun fichier de licence, et les fichiers viennent d'une redistribution (poly.pizza). | **Rejeté** : droits incertains. Style low-poly de toute façon. |
| Même dépôt : textures ambientCG, HDRI Poly Haven | Clone git accessible | CC0 (politique des deux sites) | Non nécessaires : les mêmes familles de matériaux Poly Haven sont déjà intégrées. |
| Poly Haven, catalogue de modèles (API) | Accessible | CC0 | Végétation examinée : `shrub_02` à `04`, `fir_sapling`, `tree_stump_01`, `fern_02`. **Non intégrée** : 17 000 à 2,3 millions de triangles par plante, feuillage à transparence par carte, trop lourd pour un S24 à 60 i/s. Aucun véhicule en dehors de `covered_car`, déjà présent. |
| Kenney.nl, 3dassets.dev, Sketchfab, itch.io, Quaternius.com | Refusés par le pare-feu réseau (403 / pas de réponse) | — | Non téléchargés. |
| github.com/JaronKBragg | Dépôt introuvable ou privé (authentification demandée) | — | Non téléchargé. |

### Créations procédurales originales ajoutées (Site d'essai)

- **Haies taillées et houppiers** : volumes organiques (superellipsoïde bruitée, normales lissées), à la place des boîtes et des sphères lisses.
- **Arbres** : tronc conique avec empattement et branches maîtresses orientées.
- **Herbe sèche en touffes** : texture de brins dessinée dans le code, cartes croisées, une seule `InstancedMesh`.
- **Camion fourgon** : cabine profilée avec capot et pare-brise incliné, roues à jantes, calandre, phares, rétroviseurs, réservoir, caisse à raidisseurs.
- **Rambardes ajourées** des toits-terrasses.
- **Intérieurs** : corniches, radiateurs à ailettes, rideaux plissés et tringles, tapis, mobilier d'appoint Poly Haven (déjà présent) le long des murs pleins.
