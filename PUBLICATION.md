# Préparation à la publication – PAF ARENA

## 1. Version candidate
- La branche `phase8-release` produit l'APK de test via `test-apk/*` (pré-version GitHub, jamais « latest »).
- La version affichée en jeu vient de l'APK : Réglages › À propos.
- `versionName` = `1.0.<numéro de run>` par défaut. Pour la fixer (ex. `1.1.0`), créer la variable de dépôt GitHub `PAF_VERSION`.
- `versionCode` = numéro de run GitHub Actions. Il augmente toujours, ce qui permet d'installer chaque mise à jour par-dessus la précédente.

## 2. Signature (OBLIGATOIRE avant tout store)
La clé `android/app/paf.keystore` et son mot de passe sont **publics**. Elle sert uniquement aux APK de test. Pour publier :
1. Créer une clé privée :
   `keytool -genkeypair -v -keystore paf-release.jks -alias paf -keyalg RSA -keysize 4096 -validity 10000`
2. La conserver hors du dépôt, avec une copie de sauvegarde : la perdre empêche toute mise à jour.
3. Dans GitHub › Settings › Secrets › Actions, ajouter :
   - `PAF_KEYSTORE_B64` : sortie de `base64 -w0 paf-release.jks` ;
   - `PAF_STORE_PASS`, `PAF_KEY_ALIAS`, `PAF_KEY_PASS`.
4. Le workflow les utilise automatiquement. Sur le Play Store, activer Play App Signing : cette clé devient alors la clé d'importation.
5. Attention : un APK signé avec la nouvelle clé ne s'installe pas par-dessus un APK de test. Il faut désinstaller la version de test, après avoir exporté la progression (Réglages › Sauvegarde › Exporter).

## 3. Format
- Le Play Store exige un **Android App Bundle (.aab)** : `gradle -p android bundleRelease`, à ajouter au workflow au moment de publier.
- Taille actuelle de l'APK : environ 41 Mo. Le Play Store accepte jusqu'à 200 Mo en AAB, sans fichiers d'extension.

## 4. Mise à jour
1. Travailler sur une branche, pousser sur `test-apk/<nom>`, installer l'APK de test sur l'appareil, valider.
2. Fusionner sur `main` (validation du responsable) : GitHub Actions publie `v1.0.<run>`.
3. La progression est conservée d'une version à l'autre (même signature, même `localStorage`, format de sauvegarde versionné `sv`).

## 5. Checklist de publication
| Point | État |
|---|---|
| Nom « Paf Arena », identifiant `com.pafarena.game` | prêt |
| Icône adaptative (Android 8+), icône monochrome (Android 13) | prête, à vérifier sur l'appareil |
| Écran de lancement | écran système d'Android 12+ (icône sur fond noir), puis écran de chargement du jeu |
| Permissions minimales (INTERNET pour la WebView, VIBRATE) | prêt |
| Jeu 100 % hors ligne, polices embarquées à la compilation | prêt (test rc8) |
| Politique de confidentialité | `CONFIDENTIALITE.md` : à publier sur une page web, ajouter l'e-mail de contact |
| Licences des ressources | README et écran Crédits en jeu ; CC-BY crédités |
| Clé de signature privée | **à faire par l'éditeur** (section 2) |
| Fichier AAB | **à ajouter au moment de publier** (section 3) |
| Test sur appareil réel (S24 et un appareil d'entrée de gamme) | **à faire** |
| Fiche store : captures, description, classification du contenu (violence) | **à faire** |
| `targetSdk 35`, `minSdk 24` | prêt |
