# Paf Arena

<img src="icon.png" width="96" align="right" alt="">

FPS mobile en solo contre l'IA, en un seul fichier HTML (Three.js r128) : match à mort par équipe, chacun pour soi, course aux armes, et un mode **Zombies** (caméra-piéton, nuit noire, vagues infinies, objectifs et extraction).

## Jouer sur Android

1. Ouvre l'onglet **Releases** du dépôt depuis ton téléphone.
2. Télécharge le dernier `PafArena-v1.0.X.apk`.
3. Ouvre-le et autorise l'installation d'applications inconnues si Android le demande.

Chaque `push` sur `main` recompile l'APK automatiquement (onglet **Actions**). Les nouvelles versions s'installent par-dessus l'ancienne sans perdre la progression : elles sont toutes signées avec la même clé, `android/app/paf.keystore`.

## Structure

| Dossier | Contenu |
|---|---|
| `www/` | Le jeu : `index.html`, `three.min.js`, `models/` (armes, soldat, lames, textures) |
| `android/` | Application Android : une WebView plein écran, en paysage, qui sert `www/` depuis l'APK |
| `.github/workflows/apk.yml` | Compilation de l'APK et publication dans les Releases |
| `.github/workflows/pages.yml` | (Optionnel) publication du jeu web sur GitHub Pages, à lancer à la main |

## Compiler soi-même

Prérequis : JDK 17, SDK Android (plateforme 35), Gradle 8.9 ou plus récent.

```sh
gradle -p android assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

## Note sur la clé de signature

`paf.keystore` (mot de passe `pafarena`) est volontairement publique. Elle sert uniquement à garder une signature constante d'une version à l'autre. Pour distribuer le jeu publiquement (Play Store), remplace-la par une clé privée stockée dans les secrets GitHub.

## Crédits sons (CC0, domaine public)
- OpenGameArt.org : artisticdude (Zombies Sound Pack), ianzazz (Zombie noises and moans), antumdeluge (Undead moans), darsycho (Zombie moans, Hungry ghoul), starninjas (16 monster growls), saturn91 (Zomby SFX pack), arcadeparty (Voice effects zombie/skeleton/monster)
- Kenney.nl : Impact Sounds, RPG Audio
- Tirs d'armes : Free Firearm Sound Library (CC0) ; rechargements et mécanismes : OpenGameArt (CC0) — assaultriflereload1, gunreload1, shotguncock, Shotgun Sounds, gun reload (starninjas), clipload/singlebullet, reload, equipment clicks

## Crédits textures et objets 3D (CC0, domaine public)
- Phase 9, carte « Site d'essai » : mobilier et textures Poly Haven (CC0), auteurs et détails dans [ASSET_CATALOG.md](ASSET_CATALOG.md) ; conception des cartes dans [MAPS.md](MAPS.md).
- Poly Haven (polyhaven.com) : textures dark_brick_wall, cobblestone_floor_08, forest_leaves_02, dark_planks, dirty_concrete, bark_brown_02 ; objets covered_car, metal_trash_can, old_tyre, trashbag, utility_box_01, barrel_03, metal_jerrycan_green
- Poly Haven, objets de décor : wooden_crate_01/02, plastic_crate_02, cement_bag, steel_frame_shelves_01, barrel_01, rollershutter_door, rollershutter_window_01, utility_box_02, propane_tank, water_manhole_cover, worn_metal_rack, wetfloorsign_01, woodentable_01
- Poly Haven, ville : textures asphalt_02, concrete_pavement, beige_wall_001, red_brick_plaster_patch_02, concrete_tile_facade, painted_metal_shutter, white_stucco ; objets street_lamp_01/02, fire_hydrant, concrete_road_barrier/02, planter_box_01, modular_street_seating, wooden_military_crate ; ciels HDRI kloofendal_48d_partly_cloudy_puresky, belfast_sunset_puresky
- Zombie : « Male City Zombie » (pack AnyRPG Characters, OpenGameArt, CC0), modèle et animations (marche, course, attaques, mort, cri, coup reçu). Converti par tools/glb2zmb.py

## Polices, moteur et confidentialité
- Polices Lilita One, Nunito, Rajdhani, Barlow Condensed : SIL Open Font License 1.1, embarquées dans l'APK à la compilation (`tools/fonts.py`).
- Moteur 3D three.js r128 : licence MIT.
- Jeu entièrement hors ligne, sans collecte de données : voir `CONFIDENTIALITE.md`. Publication : voir `PUBLICATION.md`.

## Crédits phase 6 : Zombies « Bodycam Horror » (CC0, domaine public)
- Colosse : « Giant Mutant », Eldritch Grim (OpenGameArt, CC0), modèle, textures et animations
- Expérimentation : « Darsh - Undead Creature », Eldritch Grim (OpenGameArt, CC0)
- Animations supplémentaires des zombies humains (marche traînante, griffure, relevé du sol, coups reçus, sprint, rampe) : Quaternius, Universal Animation Library 1 et 2 (CC0), reciblées sur le squelette AnyRPG
- Équipements des zombies (casques, sangles, masques à gaz, cages, fioles), variantes de tenue, carte « Bunker Lazare », textures du bunker et sons de créatures, d'alarme et d'ambiance : créations originales (procédurales et synthétisées)
- Insignes fictifs et neutres, aucun symbole historique réel. Pipeline : `tools/zombies/`

## Crédits armes 3D (OpenGameArt)
- CC0 : mold (fusil à canon scié), Julius (carabine de chasse), Snabisch (Lee-Enfield), Umplix (Desert Eagle), BigWhyaaa (M4A1), « Detective Special » (revolver .38)
- CC-BY 4.0 : Kutejnikov (« Bullpup submachine gun » → Frelon M11), Drummyfish (« Submachine gun Scorpion inspired »), MedicineStorm (« M60 machine gun »)
- CC-BY 3.0 : Julius (« Sten Mk2 »), Snabisch (« Webley Mark II revolver »)
- Modèles convertis et simplifiés par tools/wconv.py (orientation, textures recompressées, LOD pour les bots)
