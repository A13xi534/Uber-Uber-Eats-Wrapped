# Uber & Uber Eats Wrapped (100 % Local)

Application web statique permettant de transformer vos exports de données **Uber** et **Uber Eats** (`.zip`, `.csv` ou `.json`) en une rétrospective animée style *Wrapped* au format vertical **9:16** (`1080×1920`).

*[English version below / Version anglaise ci-dessous](#uber--uber-eats-wrapped-100-client-side)*

---

## Confidentialité absolue

- **100 % côté client :** aucune donnée n'est envoyée vers un serveur externe, ni stockée à distance.
- Le dézippage, le parsing, le calcul des statistiques, le rendu `<canvas>` et la génération des images/vidéos s'exécutent intégralement dans votre navigateur.
- **Mode partage :** une option activée par défaut masque les adresses de rue exactes sur vos courses Uber (affiche uniquement la ville/zone).
- Le fichier `.gitignore` ignore vos exports personnels (`*.csv`, `*.json`, `*.zip`, `exports/`, `data/personal*`) tout en conservant `sample-data/`.

---

## Récupérer vos données Uber / Uber Eats

1. Connectez-vous sur [account.uber.com](https://account.uber.com/) ou dans l'application Uber.
2. Allez dans **Confidentialité** → **Télécharger vos données** (*Download your data*).
3. Demandez l'export de votre archive et téléchargez-la une fois prête.
4. **Déposez directement le fichier `.zip`** dans l'application (ou extrayez `eats_order_details-0.csv` et `rider_lifetime_trips-0.csv`).

---

## Fonctionnalités

- **Bilingue FR / EN :** basculez à tout moment entre le français et l'anglais (interface + cartes générées).
- **Import direct `.zip`, `.csv` et `.json` :** dézippage local sans librairie externe, déduplication automatique par `Order_UUID`, conversion multi-devises (`€`, `$`, `£`, `zł`, `CHF`) et filtre par année.
- **Personnalisation & Profil (Persona) :** ajoutez optionnellement votre prénom pour personnaliser la rétrospective et découvrez votre profil dynamique (*Oiseau de nuit*, *Team Midi*, *Fin Gourmet*, *Globe-trotteur*, etc.).
- **3 thèmes visuels :** Classique (Émeraude & Bleu), Minuit Néon, Sunset Corail.
- **5 diapositives animées (`1080×1920`) avec barre de progression type Story et transitions fluides :**
  1. **Intro** (volume total Eats + Courses + badge Persona)
  2. **Uber Eats Wrapped** (budget, panier moyen, article favori, top 4 restaurants & supermarchés)
  3. **Uber Courses Wrapped** (budget, prix moyen, distance en km, temps passé, gamme favorite, top 4 zones/destinations)
  4. **Rythme & Habitudes** (activité mensuelle, jour de la semaine favori, heure favorite)
  5. **Carte récapitulative finale** (synthèse + record de dépense)
- **Exports & Partage :**
  - Téléchargement de la carte active en **PNG** (`1080×1920`) ou partage natif sur mobile (`Web Share API`).
  - Téléchargement des **5 cartes PNG dans une seule archive `.zip`**.
  - Enregistrement vidéo annulable (`canvas.captureStream(30)` + `MediaRecorder`) avec **ambiance sonore synthétique rythmée optionnelle** (basse + arpèges) générée localement via Web Audio API.
- **Navigation tactile & clavier :** cliquez à gauche/droite ou glissez sur l'aperçu 9:16 pour naviguer, ou utilisez `←` / `→` et `Espace` (lecture/pause).

### Limites du format vidéo selon le navigateur

L'application détecte automatiquement le premier `mimeType` supporté (`video/webm;codecs=vp9`, `video/webm;codecs=vp8`, `video/webm` ou `video/mp4`) :
- **Chrome / Edge / Firefox :** exportent généralement en `.webm` (VP9/VP8).
- **Safari :** selon la version, `MediaRecorder` peut exporter en `.mp4` ou limiter `captureStream`.

---

## Lancer en local, Tester & Déployer sur GitHub Pages

```bash
python -m http.server 8080
```
Ouvrez `http://localhost:8080`. Pour exécuter les tests unitaires en local (Node.js ≥ 18) :

```bash
node --test tests/core.test.js
```

Pour GitHub Pages : poussez le dépôt sur GitHub puis activez **Settings → Pages → Deploy from a branch (`main` / `/root`)**.

---
---

# Uber & Uber Eats Wrapped (100% Client-Side)

A static, 100% client-side web app that turns your **Uber** and **Uber Eats** data exports (`.zip`, `.csv`, or `.json`) into an animated **9:16** (`1080×1920`) *Wrapped*-style recap.

---

## Absolute Privacy

- **100% client-side:** zero files or personal data are ever sent to an external server.
- ZIP extraction, CSV/JSON parsing, statistics, `<canvas>` rendering, and PNG/video encoding all run locally inside your browser.
- **Share mode:** enabled by default, it hides exact street addresses on Uber rides and displays only the city or area.
- `.gitignore` excludes personal exports (`*.csv`, `*.json`, `*.zip`, `exports/`, `data/personal*`) while keeping `sample-data/`.

---

## How to Get Your Uber / Uber Eats Data

1. Sign in at [account.uber.com](https://account.uber.com/) or in the Uber app.
2. Go to **Privacy** → **Download your data**.
3. Request your archive and download it once ready.
4. **Drop the `.zip` file directly** into the app (or extract `eats_order_details-0.csv` and `rider_lifetime_trips-0.csv`).

---

## Features

- **Bilingual EN / FR:** switch seamlessly between English and French for both the UI and the generated Wrapped cards.
- **Direct `.zip`, `.csv` & `.json` import:** dependency-free in-browser ZIP reader, automatic `Order_UUID` deduplication, multi-currency normalization (`€`, `$`, `£`, `zł`, `CHF`), and year filter.
- **Custom Name & Dynamic Persona:** optionally enter your name to personalize the recap and get your dynamic Persona badge (*Night Owl*, *Lunch Regular*, *Ultimate Foodie*, *Road Warrior*, etc.).
- **3 Visual Themes:** Classic (Emerald & Blue), Midnight Neon, and Sunset Coral.
- **5 Animated Slides (`1080×1920`) with live Story progress bar and smooth crossfade transitions:**
  1. **Intro** (total Eats orders + Uber rides + Persona badge)
  2. **Uber Eats Wrapped** (total spent, average order, favorite item, top 4 restaurants & stores)
  3. **Uber Rides Wrapped** (total spent, average ride, distance in km, total time, favorite ride tier, top 4 areas/destinations)
  4. **Rhythm & Habits** (monthly bar chart, favorite weekday, favorite hour)
  5. **Final Summary Card** (combined highlights + biggest single spend)
- **Exports & Sharing:**
  - Download the active slide as **PNG** (`1080×1920`) or share directly on mobile (`Web Share API`).
  - Download **all 5 PNG cards in a single `.zip`**.
  - Cancelable full video recording (`canvas.captureStream(30)` + `MediaRecorder`) with an **optional rhythmic local synth soundtrack** (bassline + arpeggiated chords) generated via the Web Audio API.
- **Touch, Click & Keyboard Navigation:** tap left/right or swipe directly on the 9:16 preview, or use `←` / `→` and `Space` to play/pause.

### Browser Video Format Notes

The app auto-detects the first supported `mimeType` (`video/webm;codecs=vp9`, `video/webm;codecs=vp8`, `video/webm`, or `video/mp4`):
- **Chrome / Edge / Firefox:** typically export `.webm` (VP9/VP8).
- **Safari:** depending on the version, `MediaRecorder` may export `.mp4` or have partial `captureStream` support.

---

## Run Locally, Test & Deploy to GitHub Pages

```bash
python -m http.server 8080
```
Open `http://localhost:8080`. To run the zero-dependency unit tests locally (Node.js ≥ 18):

```bash
node --test tests/core.test.js
```

For GitHub Pages: push this repository to GitHub and enable **Settings → Pages → Deploy from a branch (`main` / `/root`)**.
