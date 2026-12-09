# Uber & Uber Eats Wrapped (100 % Local)

Application web statique permettant de transformer vos exports de données **Uber** et **Uber Eats** (`.csv` ou `.json`) en une rétrospective animée style *Wrapped* au format vertical **9:16** (`1080×1920`).

---

## Confidentialité absolue

- **100 % côté client :** aucune donnée n'est envoyée vers un serveur externe, ni stockée à distance.
- Le parsing des fichiers, le calcul des statistiques, le rendu `<canvas>` et la génération des images/vidéos s'exécutent intégralement dans votre navigateur.
- Le fichier `.gitignore` est configuré pour ignorer vos exports personnels (`*.csv`, `*.json`, `*.zip`, `exports/`, `data/personal*`) tout en conservant les fichiers fictifs de `sample-data/`.

---

## Récupérer vos données Uber / Uber Eats

1. Connectez-vous sur [account.uber.com](https://account.uber.com/) ou dans l'application Uber.
2. Allez dans **Confidentialité** → **Centre de Confidentialité**  → **Souhaitez-vous obtenir une copie de vos données personnelles?** → **Faire une demande**.
3. Demandez l'export de votre archive et téléchargez-la une fois prête.
4. **Déposez directement le fichier `.zip`** dans l'application (ou extrayez `Uber Data/Eats/eats_order_details-0.csv` et `Uber Data/Rider/rider_lifetime_trips-0.csv`).

---

## Fonctionnalités

- **Import direct `.zip`, `.csv` et `.json` :** déposez l'archive `.zip` Uber complète — le dézippage s'effectue 100 % en local dans le navigateur (via `DecompressionStream`), en ignorant automatiquement les fichiers de télémétrie (`*_app_analytics*.csv`) et en dédupliquant les commandes Uber Eats par `Order_UUID`.
- **Filtre par année :** si vos données couvrent plusieurs années, choisissez « Toutes les années » ou une année précise.
- **Mode démo intégré :** bouton **« Charger la démo »** utilisant `sample-data/sample_eats.csv` et `sample-data/sample_trips.json`.
- **5 diapositives animées (`1080×1920`) :**
  1. **Intro** (volume total et répartition Eats / Courses)
  2. **Budget total** (addition globale, ticket moyen, jauge Eats vs Courses)
  3. **Top Favoris** (top 5 restaurants ou destinations)
  4. **Rythme & Habitudes** (activité mensuelle et heure favorite)
  5. **Carte récapitulative** (synthèse prête à partager)
- **Exports :**
  - Téléchargement de la carte active en **PNG** (`1080×1920`).
  - Téléchargement des **5 cartes PNG** en une seule action.
  - Enregistrement et téléchargement d'une **vidéo animée** via `canvas.captureStream(30)` et `MediaRecorder`.

### Limites du format vidéo selon le navigateur

L'application détecte automatiquement le premier `mimeType` supporté par votre navigateur (`video/webm;codecs=vp9`, `video/webm;codecs=vp8`, `video/webm` ou `video/mp4`) :
- **Chrome / Edge / Firefox :** exportent généralement en `.webm` (VP9/VP8).
- **Safari :** selon la version, `MediaRecorder` peut exporter en `.mp4` ou ne pas supporter `captureStream` sur certains environnements.

---

## Lancer en local

Comme le bouton **« Charger la démo »** utilise `fetch()` sur `sample-data/`, servez le dossier via un petit serveur HTTP local (au lieu d'ouvrir `index.html` en `file://`) :

```bash
python -m http.server 8080
```

Puis ouvrez `http://localhost:8080` dans votre navigateur.

---

## Déployer sur GitHub Pages

1. Créez un dépôt GitHub et poussez ce projet à la racine (avec `index.html`, `assets/`, `sample-data/`, `.gitignore` et `README.md`).
2. Dans **Settings → Pages** de votre dépôt :
   - **Source :** *Deploy from a branch*
   - **Branch :** `main` (ou `master`) et dossier `/ (root)`
3. Enregistrez : votre site statique sera accessible à l'adresse `https://<votre-utilisateur>.github.io/<votre-depot>/`.
