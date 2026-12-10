# Moteur graphique : audit r128, étude de migration, pipeline (phase 11)

Branche : `phase11-graphics`. Point de restauration : `backup/pre-phase11` (1f74ad4).
Mesures faites sous Chromium + SwiftShader (rendu logiciel, sans GPU). Les durées absolues
ne représentent pas un Galaxy S24 ; seules les comparaisons à scène identique ont un sens.
Aucun test n'a été fait sur un S24 réel au moment de la rédaction.

## 1. Audit du moteur actuel

| Élément | État r128 dans PAF ARENA |
|---|---|
| Version | Three.js r128 (UMD `www/three.min.js`), script classique, jeu dans `www/index.html` |
| Contexte | WebGL 2 si disponible (sinon WebGL 1), `powerPreference:'high-performance'` |
| Gestion des couleurs | textures couleur en `sRGBEncoding`, sortie linéaire, conversion gamma 2.2 faite à la main dans le post |
| Tone mapping | ACES (approximation de Narkowicz) dans le shader de post, pas celui de Three |
| Lumières | modèle « legacy » (pas de `physicallyCorrectLights`) : hémisphère + soleil directionnel + flash de bouche ; scène du viewmodel séparée |
| Ombres | une carte directionnelle, PCFSoft, 1024 / 2048 selon le profil, mise à jour 1 image sur 2 en Équilibré |
| Matériaux | `MeshStandardMaterial` (PBR métal/rugosité) : couleur, normale, rugosité Poly Haven ; matériaux procéduraux ; toon en mode simple |
| Textures | JPEG 1k/2k, anisotropie 8, cartes `_m` au format ARM (R = occlusion, G = rugosité, B = métal) dont le canal d'occlusion n'était pas exploité |
| Environnement | PMREM d'un ciel dessiné sur canvas, ou HDRI équirectangulaire pour les cartes qui en ont |
| Anticrénelage | MSAA x4 sur ordinateur seulement ; **FXAA seul sur mobile**, donc sur S24 |
| Post-traitement | cible demi-flottante (WebGL 2) → bloom 1/4 de résolution → passe finale : tone mapping, gamma, FXAA, effets CAMF (distorsion, vignettage, grain, aberration chromatique, flou de mouvement), caméra zombie |
| Shaders maison | post, bloom, camouflages animés (`onBeforeCompile`, `vUv`), liseré toon (`onBeforeCompile`), lunettes et réticules (`ShaderMaterial`) |
| Viewmodel | rendu après `clearDepth` dans la même cible que la scène, donc il reçoit le même post |

### Limites réelles de r128

1. Pas de cible multi-échantillonnée avec texture de profondeur : un SSAO propre impose une pré-passe de profondeur (environ +130 appels de dessin) ou la perte du MSAA.
2. Pas d'AgX ni de Khronos Neutral intégrés. Ce n'est pas bloquant : le jeu a son propre post, où ils ont été ajoutés.
3. Éclairage legacy : les intensités ne sont pas physiques. Équilibrer intérieur et extérieur se fait à la main.
4. `WebGLMultisampleRenderTarget` est une classe à part, retirée en r138.
5. Pas de WebGPU, pas de nœuds TSL, pas de `BatchedMesh`.

Ce que r128 **sait** faire et que le jeu n'utilisait pas : MSAA sur mobile en WebGL 2, carte
d'occlusion (`aoMap` + `uv2`), étalonnage dans un shader de post. Le prototype exploite ces trois points.

## 2. Étude des options

| | A. Garder r128 et moderniser | B. Migration progressive (r187) | C. WebGPU |
|---|---|---|---|
| Effort | faible, déjà prototypé | moyen : adaptateur + corrections | élevé : réécriture des shaders en TSL/WGSL |
| Risque gameplay | nul (trajectoire, RCL, CAMF intacts) | modéré : voir la liste ci-dessous | fort |
| Gains visuels | MSAA mobile, AO, tone mapping, étalonnage | idem + MSAA avec profondeur (SSAO possible), éclairage physique, couleurs gérées | potentiellement plus, mais rien de mesurable aujourd'hui sur le WebView du S24 |
| Compatibilité S24 | identique à l'actuel | WebGL 2, même chemin | WebGPU dans le WebView Android : non vérifié ici |

### Ce que la migration vers r187 casse (vérifié)

- Démarrage : r187 lance le jeu entier sans erreur JS via un module et `window.THREE`.
  Il n'existe plus de build UMD : il faut charger en module ou faire un bundle.
- Couleurs : ColorManagement est actif par défaut, `encoding` est remplacé par `colorSpace`.
  Sans adaptateur, l'image est délavée ; un adaptateur de six points (`compat.js`) retrouve les teintes de r128.
- Lumières : la suppression du mode legacy impose de multiplier les ponctuelles et directionnelles par π.
  La décroissance par défaut passe à 2.
- `PCFSoftShadowMap` a disparu : repli sur PCF, avec un avertissement.
- `skinning` n'existe plus comme propriété de matériau (avertissements).
- **Camouflages animés** : leurs injections lisent `vUv`, absent des matériaux standards de r187 (`vMapUv`).
  Le shader ne compile pas sur ces armes.
- **Liseré toon** : la ligne remplacée par `onBeforeCompile` est désormais dans le fragment inclus `opaque_fragment`.
  Le remplacement ne trouve rien et le liseré disparaît sans erreur.

## 3. Pipeline prototype (dans r128, piloté par les profils)

| Paramètre | Performance | Équilibré | Réaliste |
|---|---|---|---|
| `aa` anticrénelage | FXAA | MSAA x4 (repli FXAA vérifié) | MSAA x4 (repli FXAA vérifié) |
| `tm` tone mapping | ACES (actuel) | Khronos PBR Neutral | Khronos PBR Neutral |
| `grade` étalonnage | 0,5 | 1 | 1 |
| `ao` occlusion PBR (cartes ARM seulement) | non | oui | oui |
| résolution (inchangée) | 0,75 | 1,25 | 2 |

Réglages validés à l'image :
- Neutral avec une exposition de 1,3 : à 1,55 la chaussée était délavée, et AgX ternit l'image.
- Occlusion limitée aux 6 cartes ARM (`ARMK` : bark, boards, brick, concrete, floor, ground). Les 17 autres cartes `_m` sont des rugosités en niveaux de gris : lues comme de l'occlusion, elles assombrissaient à tort le parquet et le carrelage.

Mesures à scène identique (SwiftShader, 45 images par vue, résolution figée), avant → après :
- Performance : temps d'image inchangé (écarts de -5 à +9 %, dans le bruit).
- Équilibré : de +10 à +35 % ; coût du post-traitement de -35 % (FXAA retiré) ; tas JS de 93 à 78 Mo.
- Réaliste : de -1 à +28 % ; post-traitement de -40 à -50 %.

Le surcoût vient du MSAA ×4, calculé par le processeur en rendu logiciel. Sur un GPU mobile, la résolution des échantillons se fait sur la puce et coûte beaucoup moins : à mesurer sur le S24 avec le banc intégré (scénarios gpP, gpB, gpR).

Tout se bascule à chaud (`applyGP`) et le test `tests/gfx11.js` vérifie que chaque paramètre change l'état du rendu ou les pixels.

## 4. Recommandation et plan

Voir le rapport de phase 11 (artefact) pour les mesures. En résumé : garder r128 et livrer le prototype.
Préparer la migration en retirant d'abord, dans r128, les dépendances qui cassent :
lire `vUv` ou `vMapUv` selon ce qui est défini, poser le liseré par `#include <dithering_fragment>`,
remplacer `encoding` par un utilitaire unique. Ne migrer que si un gain mesuré sur le S24 le justifie
(par exemple le SSAO avec MSAA).
