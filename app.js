(() => {
  'use strict';

  const Core = window.UberWrappedCore;
  const {
    shouldReadZipEntry,
    parseCSV,
    extractJsonRecords,
    normalizeRecords,
    computeStats,
    buildZipBytes
  } = Core;

  // =========================================================================
  // Constants, I18N & Themes
  // =========================================================================
  const CANVAS_W = 1080;
  const CANVAS_H = 1920;
  const SLIDE_COUNT = 5;
  const SLIDE_DURATION_MS = 3800;
  const TRANSITION_MS = 360;

  const SLIDE_META = [
    { id: 'intro' },
    { id: 'uber-eats' },
    { id: 'uber-courses' },
    { id: 'rhythm' },
    { id: 'summary' }
  ];

  const THEMES = {
    default: {
      intro: ['#071b16', '#0c2c24', '#080b12', '#06c167', '#38bdf8'],
      eats: ['#071b16', '#0e2d23', '#080b12', '#06c167', '#34d399'],
      eatsAccent: '#06c167',
      eatsEyebrow: '#7ef3b5',
      eatsBg: 'rgba(6, 193, 103, 0.2)',
      trips: ['#0b1633', '#132659', '#080b14', '#276ef1', '#38bdf8'],
      tripsAccent: '#38bdf8',
      tripsEyebrow: '#7dd3fc',
      tripsBg: 'rgba(56, 189, 248, 0.2)',
      rhythm: ['#121829', '#1b2640', '#090b12', '#f59e0b', '#06c167'],
      summary: ['#071915', '#101d35', '#090a10', '#06c167', '#8b5cf6']
    },
    midnight: {
      intro: ['#0f0720', '#1d1042', '#07060d', '#a855f7', '#ec4899'],
      eats: ['#120826', '#211145', '#07060d', '#c084fc', '#38bdf8'],
      eatsAccent: '#c084fc',
      eatsEyebrow: '#e9d5ff',
      eatsBg: 'rgba(192, 132, 252, 0.2)',
      trips: ['#081029', '#131d4a', '#06070e', '#38bdf8', '#818cf8'],
      tripsAccent: '#60a5fa',
      tripsEyebrow: '#bfdbfe',
      tripsBg: 'rgba(96, 165, 250, 0.2)',
      rhythm: ['#1a0b2e', '#2c134a', '#08060e', '#f472b6', '#a855f7'],
      summary: ['#0d0821', '#1b1240', '#07060d', '#a855f7', '#38bdf8']
    },
    coral: {
      intro: ['#240b14', '#3d1320', '#0d0709', '#ff6b35', '#fb7185'],
      eats: ['#220c12', '#3a141d', '#0c0708', '#fb923c', '#f43f5e'],
      eatsAccent: '#fb923c',
      eatsEyebrow: '#fed7aa',
      eatsBg: 'rgba(251, 146, 60, 0.22)',
      trips: ['#1c1124', '#33193f', '#0b070e', '#f472b6', '#fbbf24'],
      tripsAccent: '#f472b6',
      tripsEyebrow: '#fbcfe8',
      tripsBg: 'rgba(244, 114, 182, 0.2)',
      rhythm: ['#261209', '#3f1e0e', '#0d0806', '#fbbf24', '#fb7185'],
      summary: ['#210b16', '#331228', '#0b0609', '#ff6b35', '#fbbf24']
    }
  };

  const I18N = {
    fr: {
      appTitle: 'Uber & Uber Eats Wrapped',
      appSubtitle: 'Générez votre rétrospective animée en local, sans aucun envoi de données.',
      privacyBadge: '100 % local & privé',
      privacyTitle: 'Aucun serveur externe : tout est traité dans votre navigateur.',
      step1Title: '1. Vos données (.zip / .csv / .json)',
      dropTitle: 'Glissez-déposez votre export Uber ici',
      dropHint: 'Archive <code>.zip</code> directe ou fichiers <code>.csv</code> / <code>.json</code>',
      btnDemo: '✨ Charger la démo',
      btnReset: 'Réinitialiser',
      yearLabel: 'Période affichée :',
      allYears: 'Toutes les années',
      themeLabel: 'Thème visuel :',
      themeDefault: 'Classique (Émeraude & Bleu)',
      themeMidnight: 'Minuit Néon',
      themeCoral: 'Sunset Corail',
      nameLabel: 'Prénom (optionnel) :',
      hideAddresses: 'Masquer les adresses exactes (mode partage)',
      statusEmpty: 'Aucun fichier chargé. Déposez votre archive .zip Uber ou testez avec la démo.',
      statusDemoLoading: 'Chargement des données de démonstration...',
      statusDemoError: 'Impossible de charger les fichiers de démo (lancez un serveur local ou déposez vos fichiers manuellement).',
      statusNoRows: 'Aucune ligne exploitable trouvée.',
      step2Title: '2. Lecture & Diapositives',
      pill0: '1. Intro',
      pill1: '2. Uber Eats',
      pill2: '3. Uber Courses',
      pill3: '4. Rythme',
      pill4: '5. Récap',
      btnPrev: '◀ Préc.',
      btnPlay: '▶ Lecture auto',
      btnPause: '⏸ Pause',
      btnNext: 'Suiv. ▶',
      shortcutHint: 'Raccourcis : ← / → pour naviguer, Espace pour lecture/pause.',
      stageHint: 'Astuce : cliquez gauche/droite ou glissez sur l’aperçu pour naviguer.',
      step3Title: '3. Exporter (1080×1920)',
      videoAudioLabel: 'Ajouter une ambiance sonore synthétique (vidéo)',
      btnExportPng: '🖼️ Télécharger cette carte (PNG)',
      btnExportZip: '📦 Télécharger toutes les cartes (ZIP)',
      btnSharePng: '📲 Partager cette carte',
      btnExportVideo: '🎬 Enregistrer la vidéo complète',
      btnCancel: 'Annuler',
      exportNote: 'La vidéo est capturée directement depuis le canvas à 30 ips (format <code>.webm</code> ou <code>.mp4</code> selon votre navigateur).',
      videoUnsupported: 'Enregistrement vidéo non supporté sur ce navigateur (captureStream / MediaRecorder absent).',
      videoNoMime: 'Aucun format vidéo compatible (WebM/MP4) détecté sur ce navigateur.',
      videoRecording: 'Enregistrement',
      videoCancelled: 'Enregistrement vidéo annulé.',
      videoError: 'Erreur lors de l’enregistrement vidéo.',
      months: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
      monthShort: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'],
      weekdays: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
      locale: 'fr-FR',
      canvasWatermark: 'Généré 100 % localement dans le navigateur',
      emptyTitle1: 'Prêt pour votre',
      emptyTitle2: 'rétrospective ?',
      emptySub1: 'Déposez votre archive .zip / .csv / .json',
      emptySub2: 'ou cliquez sur « Charger la démo ».',
      introEyebrow: 'VOTRE RÉTROSPECTIVE',
      introEyebrowNamed: 'LA RÉTROSPECTIVE DE',
      introAnalyzed: 'commandes & trajets analysés',
      introEatsWord: 'Eats',
      introTripsWord: 'Courses',
      introSub1: 'Découvrons ce qui a rythmé',
      introSub2: 'vos déplacements et vos envies.',
      persona_nightOwl: '🌙 Oiseau de nuit',
      persona_lunchRegular: '🥗 Team Midi',
      persona_foodieSupreme: '🍔 Fin Gourmet',
      persona_roadWarrior: '🚗 Globe-trotteur',
      persona_dinnerConnoisseur: '🍽️ Gourmet du soir',
      persona_cityExplorer: '✨ Explorateur Urbain',
      eatsEyebrow: '01 / UBER EATS WRAPPED',
      eatsTitle: 'Vos commandes Eats',
      eatsListTitle: 'Top restos & supermarchés',
      eatsEmpty: 'Aucune commande Uber Eats détectée',
      eatsUnitOne: 'commande',
      eatsUnitMany: 'commandes',
      eatsFavItem: '🍽️ Article favori :',
      tripsEyebrow: '02 / UBER COURSES WRAPPED',
      tripsTitle: 'Vos trajets Uber',
      tripsListTitleMasked: 'Top zones & villes',
      tripsListTitleFull: 'Top destinations',
      tripsEmpty: 'Aucun trajet Uber détecté',
      tripsUnitOne: 'trajet',
      tripsUnitMany: 'trajets',
      avgLabel: 'Moyenne',
      timesWord: 'fois',
      rhythmEyebrow: '03 / RYTHME & HABITUDES',
      rhythmTitle1: 'Quand passez-vous',
      rhythmTitle2: 'à l’action ?',
      rhythmMonthly: 'Activité par mois',
      rhythmPeak: 'Pic :',
      rhythmFavDay: 'Jour favori :',
      rhythmFavHour: 'HEURE FAVORITE',
      rhythmHourSub: 'commandes/trajets sur ce créneau',
      summaryEyebrow: 'CARTE RÉCAPITULATIVE',
      summaryTitle: 'Mon Wrapped',
      sumBudget: 'Budget global (Eats + Courses)',
      sumEats: 'Uber Eats',
      sumTopRest: 'Resto / Magasin N°1',
      sumTrips: 'Uber Courses',
      sumPeakDay: 'Jour & Mois favoris',
      sumRecord: 'Record (plus gros montant)'
    },
    en: {
      appTitle: 'Uber & Uber Eats Wrapped',
      appSubtitle: 'Generate your animated recap locally in your browser—zero data uploaded.',
      privacyBadge: '100% local & private',
      privacyTitle: 'No external server: everything runs locally in your browser.',
      step1Title: '1. Your data (.zip / .csv / .json)',
      dropTitle: 'Drag & drop your Uber export here',
      dropHint: 'Direct <code>.zip</code> archive or <code>.csv</code> / <code>.json</code> files',
      btnDemo: '✨ Load demo',
      btnReset: 'Reset',
      yearLabel: 'Time period:',
      allYears: 'All years',
      themeLabel: 'Visual theme:',
      themeDefault: 'Classic (Emerald & Blue)',
      themeMidnight: 'Midnight Neon',
      themeCoral: 'Sunset Coral',
      nameLabel: 'Name (optional):',
      hideAddresses: 'Hide exact street addresses (share mode)',
      statusEmpty: 'No file loaded. Drop your Uber .zip archive or try the demo.',
      statusDemoLoading: 'Loading demo dataset...',
      statusDemoError: 'Could not load demo files (serve via a local HTTP server or drop files manually).',
      statusNoRows: 'No usable rows found.',
      step2Title: '2. Playback & Slides',
      pill0: '1. Intro',
      pill1: '2. Uber Eats',
      pill2: '3. Uber Rides',
      pill3: '4. Rhythm',
      pill4: '5. Summary',
      btnPrev: '◀ Prev',
      btnPlay: '▶ Autoplay',
      btnPause: '⏸ Pause',
      btnNext: 'Next ▶',
      shortcutHint: 'Shortcuts: ← / → to switch slides, Space to play/pause.',
      stageHint: 'Tip: tap left/right or swipe on the preview to navigate.',
      step3Title: '3. Export (1080×1920)',
      videoAudioLabel: 'Add synthetic chill soundtrack (video)',
      btnExportPng: '🖼️ Download this card (PNG)',
      btnExportZip: '📦 Download all cards (ZIP)',
      btnSharePng: '📲 Share this card',
      btnExportVideo: '🎬 Record full video',
      btnCancel: 'Cancel',
      exportNote: 'Video is captured directly from the canvas at 30 fps (<code>.webm</code> or <code>.mp4</code> depending on browser support).',
      videoUnsupported: 'Video recording is unsupported in this browser (missing captureStream / MediaRecorder).',
      videoNoMime: 'No compatible video format (WebM/MP4) found in this browser.',
      videoRecording: 'Recording',
      videoCancelled: 'Video recording cancelled.',
      videoError: 'An error occurred during video recording.',
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      monthShort: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'],
      weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      locale: 'en-US',
      canvasWatermark: 'Generated 100% locally in your browser',
      emptyTitle1: 'Ready for your',
      emptyTitle2: 'Wrapped recap?',
      emptySub1: 'Drop your .zip / .csv / .json export',
      emptySub2: 'or click “Load demo”.',
      introEyebrow: 'YOUR YEAR IN REVIEW',
      introEyebrowNamed: 'WRAPPED FOR',
      introAnalyzed: 'orders & rides analyzed',
      introEatsWord: 'Eats',
      introTripsWord: 'Rides',
      introSub1: 'Let’s see what shaped',
      introSub2: 'your rides and cravings.',
      persona_nightOwl: '🌙 Night Owl',
      persona_lunchRegular: '🥗 Lunch Regular',
      persona_foodieSupreme: '🍔 Ultimate Foodie',
      persona_roadWarrior: '🚗 Road Warrior',
      persona_dinnerConnoisseur: '🍽️ Dinner Connoisseur',
      persona_cityExplorer: '✨ City Explorer',
      eatsEyebrow: '01 / UBER EATS WRAPPED',
      eatsTitle: 'Your Eats Orders',
      eatsListTitle: 'Top Restaurants & Stores',
      eatsEmpty: 'No Uber Eats orders found',
      eatsUnitOne: 'order',
      eatsUnitMany: 'orders',
      eatsFavItem: '🍽️ Favorite item:',
      tripsEyebrow: '02 / UBER RIDES WRAPPED',
      tripsTitle: 'Your Uber Rides',
      tripsListTitleMasked: 'Top Areas & Cities',
      tripsListTitleFull: 'Top Destinations',
      tripsEmpty: 'No Uber rides found',
      tripsUnitOne: 'ride',
      tripsUnitMany: 'rides',
      avgLabel: 'Average',
      timesWord: 'times',
      rhythmEyebrow: '03 / RHYTHM & HABITS',
      rhythmTitle1: 'When do you',
      rhythmTitle2: 'make your move?',
      rhythmMonthly: 'Monthly activity',
      rhythmPeak: 'Peak:',
      rhythmFavDay: 'Favorite day:',
      rhythmFavHour: 'FAVORITE HOUR',
      rhythmHourSub: 'orders/rides in this window',
      summaryEyebrow: 'FINAL SUMMARY CARD',
      summaryTitle: 'My Wrapped',
      sumBudget: 'Total Spent (Eats + Rides)',
      sumEats: 'Uber Eats',
      sumTopRest: '#1 Restaurant / Store',
      sumTrips: 'Uber Rides',
      sumPeakDay: 'Peak Month & Day',
      sumRecord: 'Biggest Single Spend'
    }
  };

  const state = {
    lang: 'fr',
    theme: 'default',
    userName: '',
    allRecords: [],
    records: [],
    selectedYear: 'all',
    hideAddresses: true,
    isDemo: false,
    stats: null,
    loadedFiles: [],
    currentSlide: 0,
    prevSlide: 0,
    slideStartTime: performance.now(),
    transitionStartTime: 0,
    isPlaying: false,
    isRecording: false,
    isExporting: false,
    cancelRecording: false,
    activeRecorder: null,
    statusState: { mode: 'empty', addedCount: 0, warnings: [], customKey: null, customText: null, type: '' },
    rafId: null
  };

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.fr[key] || key;
  }

  // =========================================================================
  // DOM Elements
  // =========================================================================
  const canvas = document.getElementById('wrapped-canvas');
  const ctx = canvas.getContext('2d');

  const prevCanvas = document.createElement('canvas');
  prevCanvas.width = CANVAS_W;
  prevCanvas.height = CANVAS_H;
  const prevCtx = prevCanvas.getContext('2d');

  const btnLangFr = document.getElementById('btn-lang-fr');
  const btnLangEn = document.getElementById('btn-lang-en');

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  const btnDemo = document.getElementById('btn-demo');
  const btnReset = document.getElementById('btn-reset');
  const yearFilterRow = document.getElementById('year-filter-row');
  const yearSelect = document.getElementById('year-select');
  const themeSelect = document.getElementById('theme-select');
  const userNameInput = document.getElementById('user-name-input');
  const chkHideAddresses = document.getElementById('chk-hide-addresses');
  const chkVideoAudio = document.getElementById('chk-video-audio');
  const fileStatus = document.getElementById('file-status');

  const slidePills = document.getElementById('slide-pills');
  const btnPrev = document.getElementById('btn-prev');
  const btnPlay = document.getElementById('btn-play');
  const btnNext = document.getElementById('btn-next');

  const btnExportPng = document.getElementById('btn-export-png');
  const btnExportAllPng = document.getElementById('btn-export-all-png');
  const btnSharePng = document.getElementById('btn-share-png');
  const btnExportVideo = document.getElementById('btn-export-video');
  const btnCancelVideo = document.getElementById('btn-cancel-video');
  const progressWrap = document.getElementById('export-progress-wrap');
  const progressLabel = document.getElementById('export-progress-label');
  const progressPct = document.getElementById('export-progress-pct');
  const progressFill = document.getElementById('export-progress-fill');

  // =========================================================================
  // Browser ZIP Extraction (Deflate-Raw via DecompressionStream)
  // =========================================================================
  async function decompressRawDeflate(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('DecompressionStream unsupported.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function extractZipTextEntries(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);

    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('Invalid ZIP archive.');
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder('utf-8');
    const results = [];

    for (let idx = 0; idx < totalEntries; idx += 1) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;

      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localHeaderOffset = view.getUint32(cdOffset + 42, true);

      const entryName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (!shouldReadZipEntry(entryName)) continue;

      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compData = bytes.subarray(dataStart, dataStart + compSize);

      let rawData;
      if (method === 0) {
        rawData = compData;
      } else if (method === 8) {
        rawData = await decompressRawDeflate(compData);
      } else {
        continue;
      }

      results.push({
        name: entryName,
        text: decoder.decode(rawData)
      });
    }

    return results;
  }

  // =========================================================================
  // Canvas Drawing Helpers (1080 x 1920)
  // =========================================================================
  function easeOutCubic(tVal) {
    const x = Math.max(0, Math.min(1, tVal));
    return 1 - Math.pow(1 - x, 3);
  }

  function formatMoney(amount, symbol = '€') {
    const formatted = amount.toLocaleString(t('locale'), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return symbol === '$' || symbol === '£' ? `${symbol}${formatted}` : `${formatted} ${symbol}`;
  }

  function formatDuration(totalSeconds) {
    const mins = Math.round((totalSeconds || 0) / 60);
    if (mins <= 0) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`;
  }

  function roundRectPath(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + w, y, x + w, y + h, radius);
    c.arcTo(x + w, y + h, x, y + h, radius);
    c.arcTo(x, y + h, x, y, radius);
    c.arcTo(x, y, x + w, y, radius);
    c.closePath();
  }

  function truncateText(c, text, maxWidth) {
    if (c.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 3 && c.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  function getTheme() {
    return THEMES[state.theme] || THEMES.default;
  }

  function drawWrappedBackground(c, palette, animTime) {
    const grad = c.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(0.55, palette[1]);
    grad.addColorStop(1, palette[2]);
    c.fillStyle = grad;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Soft radial ambient glows
    const drift = Math.sin(animTime * 0.0012) * 35;
    c.save();

    const gx1 = 860 + drift;
    const gy1 = 340 - drift * 0.5;
    const rad1 = c.createRadialGradient(gx1, gy1, 20, gx1, gy1, 460);
    rad1.addColorStop(0, palette[3]);
    rad1.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.28;
    c.fillStyle = rad1;
    c.beginPath();
    c.arc(gx1, gy1, 460, 0, Math.PI * 2);
    c.fill();

    const gx2 = 200 - drift * 0.6;
    const gy2 = 1520 + drift;
    const rad2 = c.createRadialGradient(gx2, gy2, 20, gx2, gy2, 520);
    rad2.addColorStop(0, palette[4]);
    rad2.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.22;
    c.fillStyle = rad2;
    c.beginPath();
    c.arc(gx2, gy2, 520, 0, Math.PI * 2);
    c.fill();

    // Subtle editorial dot-grid texture
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,0.045)';
    for (let x = 72; x < CANVAS_W; x += 72) {
      for (let y = 180; y < CANVAS_H - 120; y += 72) {
        c.beginPath();
        c.arc(x, y, 2, 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  function drawSlideChrome(c, slideIdx, yearLabel, storyProgress = 1) {
    const padX = 64;
    const gap = 14;
    const barW = (CANVAS_W - padX * 2 - gap * (SLIDE_COUNT - 1)) / SLIDE_COUNT;
    const clampedProg = Math.max(0, Math.min(1, storyProgress));

    for (let i = 0; i < SLIDE_COUNT; i += 1) {
      const bx = padX + i * (barW + gap);
      roundRectPath(c, bx, 56, barW, 8, 4);
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.fill();

      if (i < slideIdx) {
        roundRectPath(c, bx, 56, barW, 8, 4);
        c.fillStyle = '#ffffff';
        c.fill();
      } else if (i === slideIdx && clampedProg > 0) {
        const fillW = Math.max(8, barW * clampedProg);
        roundRectPath(c, bx, 56, fillW, 8, 4);
        c.fillStyle = '#ffffff';
        c.fill();
      }
    }

    c.fillStyle = 'rgba(255,255,255,0.78)';
    c.font = '700 28px Inter, Segoe UI, sans-serif';
    c.textAlign = 'left';
    c.fillText(`UBER WRAPPED • ${yearLabel}`, 64, 128);

    c.fillStyle = 'rgba(255,255,255,0.52)';
    c.font = '600 24px Inter, Segoe UI, sans-serif';
    c.textAlign = 'center';
    c.fillText(t('canvasWatermark'), CANVAS_W / 2, CANVAS_H - 56);
  }

  function drawEmptyState(c, animTime) {
    drawWrappedBackground(c, getTheme().intro, animTime);

    c.textAlign = 'center';
    c.fillStyle = getTheme().eatsAccent;
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('UBER & UBER EATS WRAPPED', CANVAS_W / 2, 740);

    c.fillStyle = '#ffffff';
    c.font = '800 66px Inter, Segoe UI, sans-serif';
    c.fillText(t('emptyTitle1'), CANVAS_W / 2, 870);
    c.fillText(t('emptyTitle2'), CANVAS_W / 2, 955);

    c.fillStyle = 'rgba(255,255,255,0.72)';
    c.font = '500 34px Inter, Segoe UI, sans-serif';
    c.fillText(t('emptySub1'), CANVAS_W / 2, 1080);
    c.fillText(t('emptySub2'), CANVAS_W / 2, 1135);
  }

  // =========================================================================
  // Slide Renderers
  // =========================================================================
  function renderSlide0Intro(c, stats, p, animTime, storyProgress) {
    const theme = getTheme();
    drawWrappedBackground(c, theme.intro, animTime);
    drawSlideChrome(c, 0, stats.yearLabel, storyProgress);

    const e1 = easeOutCubic(p * 1.4);
    const e2 = easeOutCubic((p - 0.15) * 1.4);
    const e3 = easeOutCubic((p - 0.3) * 1.5);

    const eyebrowText = state.userName
      ? `${t('introEyebrowNamed')} ${state.userName.toUpperCase()}`
      : t('introEyebrow');

    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'center';
    c.fillStyle = theme.eatsEyebrow;
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText(truncateText(c, eyebrowText, CANVAS_W - 140), CANVAS_W / 2, 410 + (1 - e1) * 40);

    c.fillStyle = '#ffffff';
    c.font = '900 108px Inter, Segoe UI, sans-serif';
    c.fillText('UBER', CANVAS_W / 2, 555 + (1 - e1) * 40);
    c.fillStyle = theme.eatsAccent;
    c.fillText('WRAPPED', CANVAS_W / 2, 675 + (1 - e1) * 40);
    c.restore();

    c.save();
    c.globalAlpha = e2;
    roundRectPath(c, 110, 790 + (1 - e2) * 50, CANVAS_W - 220, 470, 44);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 3;
    c.stroke();

    const animatedCount = Math.round(stats.count * easeOutCubic(p));
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '900 165px Inter, Segoe UI, sans-serif';
    c.fillText(String(animatedCount), CANVAS_W / 2, 1020);

    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = '700 38px Inter, Segoe UI, sans-serif';
    c.fillText(t('introAnalyzed'), CANVAS_W / 2, 1110);

    c.fillStyle = theme.eatsEyebrow;
    c.font = '600 30px Inter, Segoe UI, sans-serif';
    c.fillText(`${stats.eatsCount} ${t('introEatsWord')}  •  ${stats.tripsCount} ${t('introTripsWord')}`, CANVAS_W / 2, 1190);
    c.restore();

    // Persona badge pill
    const personaLabel = t(`persona_${stats.personaKey || 'cityExplorer'}`);
    c.save();
    c.globalAlpha = e3;
    roundRectPath(c, 220, 1345 + (1 - e3) * 24, CANVAS_W - 440, 82, 41);
    c.fillStyle = theme.eatsBg;
    c.fill();
    c.strokeStyle = theme.eatsAccent;
    c.lineWidth = 2;
    c.stroke();

    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText(personaLabel, CANVAS_W / 2, 1398 + (1 - e3) * 24);

    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.font = '500 34px Inter, Segoe UI, sans-serif';
    c.fillText(t('introSub1'), CANVAS_W / 2, 1525);
    c.fillText(t('introSub2'), CANVAS_W / 2, 1580);
    c.restore();
  }

  function renderCategoryWrappedSlide(c, stats, p, animTime, storyProgress, cfg) {
    drawWrappedBackground(c, cfg.palette, animTime);
    drawSlideChrome(c, cfg.slideIdx, stats.yearLabel, storyProgress);

    const e1 = easeOutCubic(p * 1.4);
    const e2 = easeOutCubic((p - 0.12) * 1.35);

    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'left';
    c.fillStyle = cfg.eyebrowColor;
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText(cfg.eyebrow, 80, 290);

    c.fillStyle = '#ffffff';
    c.font = '800 66px Inter, Segoe UI, sans-serif';
    c.fillText(cfg.title, 80, 382);
    c.restore();

    const animSpent = cfg.spent * easeOutCubic(p);
    c.save();
    c.globalAlpha = e2;
    roundRectPath(c, 80, 435, CANVAS_W - 160, 295, 36);
    c.fillStyle = 'rgba(255,255,255,0.09)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 2;
    c.stroke();

    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '900 100px Inter, Segoe UI, sans-serif';
    c.fillText(formatMoney(animSpent, stats.currencySymbol), CANVAS_W / 2, 565);

    c.fillStyle = cfg.eyebrowColor;
    c.font = '700 34px Inter, Segoe UI, sans-serif';
    c.fillText(
      `${cfg.count} ${cfg.unitLabel} • ${t('avgLabel')} ${formatMoney(cfg.avg, stats.currencySymbol)}`,
      CANVAS_W / 2,
      642
    );

    if (cfg.extraLine) {
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.font = '600 28px Inter, Segoe UI, sans-serif';
      c.fillText(truncateText(c, cfg.extraLine, CANVAS_W - 220), CANVAS_W / 2, 698);
    }
    c.restore();

    c.save();
    c.globalAlpha = easeOutCubic((p - 0.18) * 1.4);
    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.font = '700 36px Inter, Segoe UI, sans-serif';
    c.fillText(cfg.listTitle, 80, 815);
    c.restore();

    const places = cfg.places.slice(0, 4);
    if (places.length === 0) {
      c.save();
      c.globalAlpha = e2;
      roundRectPath(c, 80, 870, CANVAS_W - 160, 200, 30);
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fill();
      c.textAlign = 'center';
      c.fillStyle = 'rgba(255,255,255,0.65)';
      c.font = '600 32px Inter, Segoe UI, sans-serif';
      c.fillText(cfg.emptyText, CANVAS_W / 2, 982);
      c.restore();
      return;
    }

    const maxCount = Math.max(1, places[0].count);
    places.forEach((place, idx) => {
      const itemProgress = easeOutCubic((p - idx * 0.08) * 1.5);
      const y = 860 + idx * 215;

      c.save();
      c.globalAlpha = itemProgress;
      roundRectPath(c, 80, y + (1 - itemProgress) * 28, CANVAS_W - 160, 182, 28);
      c.fillStyle = idx === 0 ? cfg.highlightBg : 'rgba(255,255,255,0.08)';
      c.fill();

      roundRectPath(c, 112, y + 36, 86, 86, 22);
      c.fillStyle = idx === 0 ? cfg.accentColor : 'rgba(255,255,255,0.16)';
      c.fill();
      c.textAlign = 'center';
      c.fillStyle = idx === 0 ? '#06110b' : '#ffffff';
      c.font = '900 40px Inter, Segoe UI, sans-serif';
      c.fillText(`#${idx + 1}`, 155, y + 94);

      c.textAlign = 'left';
      c.fillStyle = '#ffffff';
      c.font = '700 35px Inter, Segoe UI, sans-serif';
      c.fillText(truncateText(c, place.name, 620), 224, y + 76);

      c.fillStyle = 'rgba(255,255,255,0.78)';
      c.font = '600 28px Inter, Segoe UI, sans-serif';
      c.fillText(
        `${place.count} ${t('timesWord')} • ${formatMoney(place.spent, stats.currencySymbol)}`,
        224,
        y + 122
      );

      const trackW = CANVAS_W - 360;
      const fillW = trackW * (place.count / maxCount) * itemProgress;
      roundRectPath(c, 224, y + 144, trackW, 12, 6);
      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.fill();

      roundRectPath(c, 224, y + 144, Math.max(12, fillW), 12, 6);
      c.fillStyle = cfg.accentColor;
      c.fill();
      c.restore();
    });
  }

  function renderSlide1Eats(c, stats, p, animTime, storyProgress) {
    const theme = getTheme();
    const favItemLine = stats.topEatsItem
      ? `${t('eatsFavItem')} ${stats.topEatsItem.name} (${stats.topEatsItem.count}x)`
      : '';

    renderCategoryWrappedSlide(c, stats, p, animTime, storyProgress, {
      slideIdx: 1,
      palette: theme.eats,
      eyebrow: t('eatsEyebrow'),
      eyebrowColor: theme.eatsEyebrow,
      title: t('eatsTitle'),
      spent: stats.eatsSpent,
      count: stats.eatsCount,
      avg: stats.eatsAvg,
      unitLabel: stats.eatsCount > 1 ? t('eatsUnitMany') : t('eatsUnitOne'),
      extraLine: favItemLine,
      listTitle: t('eatsListTitle'),
      places: stats.topEatsPlaces,
      emptyText: t('eatsEmpty'),
      highlightBg: theme.eatsBg,
      accentColor: theme.eatsAccent
    });
  }

  function renderSlide2Trips(c, stats, p, animTime, storyProgress) {
    const theme = getTheme();
    const kmStr = stats.totalDistanceKm > 0 ? `${Math.round(stats.totalDistanceKm)} km` : '';
    const durStr = formatDuration(stats.totalDurationSec);
    const prodStr = stats.topProductType ? stats.topProductType.name : '';
    const extraParts = [kmStr, durStr, prodStr].filter(Boolean);
    const tripExtraLine = extraParts.length > 0 ? `🛣️ ${extraParts.join(' • ')}` : '';

    renderCategoryWrappedSlide(c, stats, p, animTime, storyProgress, {
      slideIdx: 2,
      palette: theme.trips,
      eyebrow: t('tripsEyebrow'),
      eyebrowColor: theme.tripsEyebrow,
      title: t('tripsTitle'),
      spent: stats.tripsSpent,
      count: stats.tripsCount,
      avg: stats.tripsAvg,
      unitLabel: stats.tripsCount > 1 ? t('tripsUnitMany') : t('tripsUnitOne'),
      extraLine: tripExtraLine,
      listTitle: state.hideAddresses ? t('tripsListTitleMasked') : t('tripsListTitleFull'),
      places: stats.topTripPlaces,
      emptyText: t('tripsEmpty'),
      highlightBg: theme.tripsBg,
      accentColor: theme.tripsAccent
    });
  }

  function renderSlide3Rhythm(c, stats, p, animTime, storyProgress) {
    const theme = getTheme();
    drawWrappedBackground(c, theme.rhythm, animTime);
    drawSlideChrome(c, 3, stats.yearLabel, storyProgress);

    c.save();
    c.globalAlpha = easeOutCubic(p * 1.5);
    c.textAlign = 'left';
    c.fillStyle = '#fcd34d';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText(t('rhythmEyebrow'), 80, 310);

    c.fillStyle = '#ffffff';
    c.font = '800 62px Inter, Segoe UI, sans-serif';
    c.fillText(t('rhythmTitle1'), 80, 405);
    c.fillText(t('rhythmTitle2'), 80, 480);
    c.restore();

    const months = t('months');
    const mShort = t('monthShort');
    const weekdays = t('weekdays');

    const chartProgress = easeOutCubic((p - 0.1) * 1.35);
    c.save();
    c.globalAlpha = chartProgress;
    roundRectPath(c, 80, 550, CANVAS_W - 160, 625, 36);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 2;
    c.stroke();

    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.font = '700 34px Inter, Segoe UI, sans-serif';
    c.fillText(t('rhythmMonthly'), 124, 622);

    c.fillStyle = '#fcd34d';
    c.font = '700 28px Inter, Segoe UI, sans-serif';
    c.fillText(
      `${t('rhythmPeak')} ${months[stats.topMonth.index]} (${stats.topMonth.count} • ${formatMoney(stats.topMonth.spent, stats.currencySymbol)})`,
      124,
      674
    );

    const maxMonth = Math.max(1, ...stats.monthlyCounts);
    const chartLeft = 124;
    const chartBottom = 1070;
    const maxBarH = 310;
    const colW = (CANVAS_W - 248) / 12;

    for (let m = 0; m < 12; m += 1) {
      const val = stats.monthlyCounts[m];
      const h = (val / maxMonth) * maxBarH * chartProgress;
      const x = chartLeft + m * colW + 8;
      const w = colW - 16;
      const isPeak = m === stats.topMonth.index;

      roundRectPath(c, x, chartBottom - Math.max(10, h), w, Math.max(10, h), 10);
      c.fillStyle = isPeak ? '#f59e0b' : 'rgba(255,255,255,0.28)';
      c.fill();

      c.textAlign = 'center';
      c.fillStyle = isPeak ? '#fcd34d' : 'rgba(255,255,255,0.7)';
      c.font = '700 24px Inter, Segoe UI, sans-serif';
      c.fillText(mShort[m], x + w / 2, chartBottom + 42);
    }
    c.restore();

    const hourProgress = easeOutCubic((p - 0.25) * 1.4);
    c.save();
    c.globalAlpha = hourProgress;
    roundRectPath(c, 80, 1230, CANVAS_W - 160, 440, 36);
    c.fillStyle = 'rgba(245, 158, 11, 0.16)';
    c.fill();
    c.strokeStyle = 'rgba(252, 211, 77, 0.35)';
    c.lineWidth = 3;
    c.stroke();

    c.textAlign = 'center';
    c.fillStyle = '#fcd34d';
    c.font = '800 32px Inter, Segoe UI, sans-serif';
    c.fillText(t('rhythmFavHour'), CANVAS_W / 2, 1320);

    c.fillStyle = '#ffffff';
    c.font = '900 108px Inter, Segoe UI, sans-serif';
    c.fillText(stats.favoriteHour.label, CANVAS_W / 2, 1455);

    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.font = '600 30px Inter, Segoe UI, sans-serif';
    c.fillText(
      `${stats.favoriteHour.count} ${t('rhythmHourSub')}`,
      CANVAS_W / 2,
      1535
    );

    c.fillStyle = '#fde68a';
    c.font = '700 32px Inter, Segoe UI, sans-serif';
    c.fillText(
      `${t('rhythmFavDay')} ${weekdays[stats.favWeekday.index]} (${stats.favWeekday.count}x)`,
      CANVAS_W / 2,
      1610
    );
    c.restore();
  }

  function renderSlide4Summary(c, stats, p, animTime, storyProgress) {
    const theme = getTheme();
    drawWrappedBackground(c, theme.summary, animTime);
    drawSlideChrome(c, 4, stats.yearLabel, storyProgress);

    const e1 = easeOutCubic(p * 1.4);
    let summaryHeading = `${t('summaryTitle')} ${stats.yearLabel}`;
    if (state.userName) {
      summaryHeading = state.lang === 'en'
        ? `${state.userName}’s Wrapped ${stats.yearLabel}`
        : `Wrapped de ${state.userName} ${stats.yearLabel}`;
    }

    const personaLabel = t(`persona_${stats.personaKey || 'cityExplorer'}`);

    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'center';
    c.fillStyle = theme.eatsEyebrow;
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText(t('summaryEyebrow'), CANVAS_W / 2, 265);

    c.fillStyle = '#ffffff';
    c.font = '900 66px Inter, Segoe UI, sans-serif';
    c.fillText(truncateText(c, summaryHeading, CANVAS_W - 120), CANVAS_W / 2, 355);

    c.fillStyle = 'rgba(255,255,255,0.82)';
    c.font = '700 30px Inter, Segoe UI, sans-serif';
    c.fillText(personaLabel, CANVAS_W / 2, 415);
    c.restore();

    const months = t('months');
    const weekdays = t('weekdays');
    const recordText = stats.biggestRecord
      ? `${formatMoney(stats.biggestRecord.amount, stats.currencySymbol)} (${stats.biggestRecord.label})`
      : '—';

    const cards = [
      { label: t('sumBudget'), value: formatMoney(stats.totalSpent, stats.currencySymbol), color: '#ffffff' },
      { label: t('sumEats'), value: `${stats.eatsCount} ${t('eatsUnitMany')} • ${formatMoney(stats.eatsSpent, stats.currencySymbol)}`, color: theme.eatsAccent },
      { label: t('sumTopRest'), value: stats.topEatsPlaces[0] ? `${stats.topEatsPlaces[0].name} (${stats.topEatsPlaces[0].count}x)` : '—', color: '#34d399' },
      { label: t('sumTrips'), value: `${stats.tripsCount} ${t('tripsUnitMany')} • ${formatMoney(stats.tripsSpent, stats.currencySymbol)}`, color: theme.tripsAccent },
      { label: t('sumPeakDay'), value: `${months[stats.topMonth.index]} • ${weekdays[stats.favWeekday.index]}`, color: '#fbbf24' },
      { label: t('sumRecord'), value: recordText, color: '#fb7185' }
    ];

    cards.forEach((item, idx) => {
      const itemP = easeOutCubic((p - idx * 0.06) * 1.5);
      const y = 470 + idx * 205;

      c.save();
      c.globalAlpha = itemP;
      roundRectPath(c, 80, y + (1 - itemP) * 24, CANVAS_W - 160, 175, 30);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.14)';
      c.lineWidth = 2;
      c.stroke();

      roundRectPath(c, 80, y + (1 - itemP) * 24, 16, 175, 8);
      c.fillStyle = item.color;
      c.fill();

      c.textAlign = 'left';
      c.fillStyle = 'rgba(255,255,255,0.68)';
      c.font = '700 28px Inter, Segoe UI, sans-serif';
      c.fillText(item.label.toUpperCase(), 126, y + 66);

      c.fillStyle = '#ffffff';
      c.font = '800 42px Inter, Segoe UI, sans-serif';
      c.fillText(truncateText(c, item.value, CANVAS_W - 240), 126, y + 128);
      c.restore();
    });
  }

  function renderSlideToContext(targetCtx, slideIndex, progress, animTime, storyProgress = 1) {
    if (!state.stats) {
      drawEmptyState(targetCtx, animTime);
      return;
    }
    switch (slideIndex) {
      case 0:
        renderSlide0Intro(targetCtx, state.stats, progress, animTime, storyProgress);
        break;
      case 1:
        renderSlide1Eats(targetCtx, state.stats, progress, animTime, storyProgress);
        break;
      case 2:
        renderSlide2Trips(targetCtx, state.stats, progress, animTime, storyProgress);
        break;
      case 3:
        renderSlide3Rhythm(targetCtx, state.stats, progress, animTime, storyProgress);
        break;
      case 4:
      default:
        renderSlide4Summary(targetCtx, state.stats, progress, animTime, storyProgress);
        break;
    }
  }

  function renderFrame(slideIndex, progress, animTime, transitionAlpha = 1, storyProgress = 1) {
    if (transitionAlpha < 1 && state.stats && state.prevSlide !== slideIndex) {
      renderSlideToContext(prevCtx, state.prevSlide, 1, animTime, 1);
      renderSlideToContext(ctx, slideIndex, progress, animTime, storyProgress);
      ctx.save();
      ctx.globalAlpha = 1 - transitionAlpha;
      ctx.drawImage(prevCanvas, 0, 0);
      ctx.restore();
    } else {
      renderSlideToContext(ctx, slideIndex, progress, animTime, storyProgress);
    }
  }

  // =========================================================================
  // Playback, Language & Animation Loop
  // =========================================================================
  function updateSlidePills() {
    const pills = slidePills.querySelectorAll('.pill');
    pills.forEach((pill, idx) => {
      const active = idx === state.currentSlide;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function goToSlide(index, withTransition = true) {
    const nextIdx = ((index % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;
    if (withTransition && nextIdx !== state.currentSlide) {
      state.prevSlide = state.currentSlide;
      state.transitionStartTime = performance.now();
    }
    state.currentSlide = nextIdx;
    state.slideStartTime = performance.now();
    updateSlidePills();
  }

  function togglePlay(forceState) {
    if (!state.stats) return;
    state.isPlaying = forceState !== undefined ? forceState : !state.isPlaying;
    btnPlay.textContent = state.isPlaying ? t('btnPause') : t('btnPlay');
    if (state.isPlaying) {
      state.slideStartTime = performance.now();
    }
  }

  function renderStatus() {
    const st = state.statusState;
    let msg = '';
    if (st.mode === 'empty') {
      msg = t('statusEmpty');
    } else if (st.mode === 'loaded') {
      const summary = state.lang === 'en'
        ? `${state.allRecords.length} unique item(s) loaded (${st.addedCount} added) from ${state.loadedFiles.length} source(s).`
        : `${state.allRecords.length} élément(s) unique(s) (${st.addedCount} ajouté(s)) depuis ${state.loadedFiles.length} source(s).`;
      msg = st.warnings.length > 0 ? `${summary} ${st.warnings.join(' ')}` : summary;
    } else if (st.mode === 'i18n' && st.customKey) {
      msg = t(st.customKey);
    } else {
      msg = st.customText || t('statusEmpty');
    }

    fileStatus.textContent = msg;
    fileStatus.className = `status-box ${st.type || ''}`.trim();
  }

  function setStatusI18n(key, type = '') {
    state.statusState = { mode: 'i18n', addedCount: 0, warnings: [], customKey: key, customText: null, type };
    renderStatus();
  }

  function setStatusRaw(message, type = '') {
    state.statusState = { mode: 'raw', addedCount: 0, warnings: [], customKey: null, customText: message, type };
    renderStatus();
  }

  function applyLanguage(lang) {
    state.lang = lang === 'en' ? 'en' : 'fr';
    document.documentElement.lang = state.lang;
    btnLangFr.classList.toggle('active', state.lang === 'fr');
    btnLangEn.classList.toggle('active', state.lang === 'en');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key === 'dropHint' || key === 'exportNote') {
        el.innerHTML = t(key);
      } else {
        el.textContent = t(key);
      }
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      el.setAttribute('title', t(key));
    });

    const allOpt = yearSelect.querySelector('option[value="all"]');
    if (allOpt) allOpt.textContent = t('allYears');
    btnPlay.textContent = state.isPlaying ? t('btnPause') : t('btnPlay');
    renderStatus();
  }

  function tick(now) {
    if (!state.isRecording && !state.isExporting) {
      const elapsed = now - state.slideStartTime;
      const animProgress = Math.min(1, elapsed / 1100);
      const transElapsed = now - state.transitionStartTime;
      const transAlpha = state.transitionStartTime > 0 ? Math.min(1, transElapsed / TRANSITION_MS) : 1;
      const storyProgress = state.isPlaying ? Math.min(1, elapsed / SLIDE_DURATION_MS) : 1;

      if (state.isPlaying && state.stats && elapsed >= SLIDE_DURATION_MS) {
        goToSlide(state.currentSlide + 1, true);
      }

      renderFrame(state.currentSlide, animProgress, now, transAlpha, storyProgress);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  // =========================================================================
  // File Loading & Demo
  // =========================================================================
  function updateControlsAvailability() {
    const hasData = Boolean(state.stats);
    const busy = state.isRecording || state.isExporting;
    btnReset.disabled = !hasData || busy;
    btnExportPng.disabled = !hasData || busy;
    btnExportAllPng.disabled = !hasData || busy;
    btnExportVideo.disabled = !hasData || busy;
    btnSharePng.disabled = !hasData || busy;
  }

  function updateYearFilter() {
    const years = Array.from(
      new Set(state.allRecords.filter((r) => r.date).map((r) => r.date.getFullYear()))
    ).sort((a, b) => b - a);

    if (state.selectedYear !== 'all' && !years.includes(Number(state.selectedYear))) {
      state.selectedYear = 'all';
    }

    yearSelect.innerHTML = `<option value="all">${t('allYears')}</option>`;
    for (const y of years) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearSelect.appendChild(opt);
    }

    if (years.length > 1) {
      yearFilterRow.classList.remove('hidden');
      yearSelect.value = state.selectedYear;
    } else {
      yearFilterRow.classList.add('hidden');
      state.selectedYear = 'all';
    }
  }

  function applyYearFilter() {
    if (state.selectedYear === 'all') {
      state.records = state.allRecords.slice();
    } else {
      const targetYear = Number(state.selectedYear);
      state.records = state.allRecords.filter((r) => r.date && r.date.getFullYear() === targetYear);
    }
    state.stats = computeStats(state.records, { hideAddresses: state.hideAddresses });
    goToSlide(0, false);
    updateControlsAvailability();
  }

  function applyLoadedRecords(newRecords, fileNames, warnings = [], isDemoLoad = false) {
    if (newRecords.length === 0) {
      if (warnings.length > 0) {
        setStatusRaw(warnings.join(' '), 'warn');
      } else {
        setStatusI18n('statusNoRows', 'warn');
      }
      return;
    }

    if (state.isDemo && !isDemoLoad) {
      resetAll(false);
    }
    state.isDemo = isDemoLoad;

    const existingSigs = new Set(state.allRecords.map((r) => r.sig).filter(Boolean));
    let addedCount = 0;
    for (const rec of newRecords) {
      if (rec.sig && existingSigs.has(rec.sig)) continue;
      if (rec.sig) existingSigs.add(rec.sig);
      state.allRecords.push(rec);
      addedCount += 1;
    }

    for (const name of fileNames) {
      if (!state.loadedFiles.includes(name)) {
        state.loadedFiles.push(name);
      }
    }

    updateYearFilter();
    applyYearFilter();
    togglePlay(true);

    state.statusState = {
      mode: 'loaded',
      addedCount,
      warnings: warnings.slice(),
      customKey: null,
      customText: null,
      type: warnings.length > 0 ? 'warn' : 'ok'
    };
    renderStatus();
  }

  function parseTextByName(text, fileName) {
    const lower = fileName.toLowerCase();
    let rawItems = [];
    if (lower.endsWith('.json')) {
      rawItems = extractJsonRecords(JSON.parse(text));
    } else if (lower.endsWith('.csv')) {
      rawItems = parseCSV(text);
    } else {
      try {
        rawItems = extractJsonRecords(JSON.parse(text));
      } catch {
        rawItems = parseCSV(text);
      }
    }
    return normalizeRecords(rawItems, fileName);
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const collected = [];
    const okNames = [];
    const warnings = [];

    for (const file of files) {
      try {
        const lower = file.name.toLowerCase();

        if (lower.endsWith('.zip')) {
          setStatusRaw(
            state.lang === 'en'
              ? `Extracting "${file.name}" locally...`
              : `Extraction de l'archive « ${file.name} » en local...`
          );
          const buf = await file.arrayBuffer();
          const entries = await extractZipTextEntries(buf);
          let zipCount = 0;

          for (const entry of entries) {
            try {
              const normalized = parseTextByName(entry.text, entry.name);
              if (normalized.length > 0) {
                collected.push(...normalized);
                okNames.push(entry.name.split('/').pop());
                zipCount += normalized.length;
              }
            } catch {
              // Ignore non-tabular entries inside the archive
            }
          }

          if (zipCount === 0) {
            warnings.push(
              state.lang === 'en'
                ? `No usable rides/orders found in "${file.name}".`
                : `Aucun trajet ou commande exploitable trouvé dans « ${file.name} ».`
            );
          }
          continue;
        }

        const text = await file.text();
        const normalized = parseTextByName(text, file.name);
        if (normalized.length === 0) {
          warnings.push(
            state.lang === 'en'
              ? `"${file.name}" contains no usable rows.`
              : `« ${file.name} » ne contient aucune ligne exploitable.`
          );
        } else {
          collected.push(...normalized);
          okNames.push(file.name);
        }
      } catch (err) {
        warnings.push(`${file.name}: ${err.message}`);
      }
    }

    applyLoadedRecords(collected, okNames, warnings);
  }

  async function loadDemoData() {
    resetAll(false);
    setStatusI18n('statusDemoLoading');

    try {
      const [eatsRes, tripsRes] = await Promise.all([
        fetch('sample-data/sample_eats.csv'),
        fetch('sample-data/sample_trips.json')
      ]);

      const collected = [];
      const names = [];

      if (eatsRes.ok) {
        const csvText = await eatsRes.text();
        collected.push(...normalizeRecords(parseCSV(csvText), 'sample_eats.csv'));
        names.push('sample_eats.csv');
      }
      if (tripsRes.ok) {
        const jsonData = await tripsRes.json();
        collected.push(...normalizeRecords(extractJsonRecords(jsonData), 'sample_trips.json'));
        names.push('sample_trips.json');
      }

      applyLoadedRecords(collected, names, [], true);
    } catch {
      setStatusI18n('statusDemoError', 'warn');
    }
  }

  function resetAll(updateMsg = true) {
    state.allRecords = [];
    state.records = [];
    state.selectedYear = 'all';
    state.isDemo = false;
    state.stats = null;
    state.loadedFiles = [];
    state.isPlaying = false;
    btnPlay.textContent = t('btnPlay');
    yearFilterRow.classList.add('hidden');
    goToSlide(0, false);
    updateControlsAvailability();
    if (updateMsg) {
      state.statusState = { mode: 'empty', addedCount: 0, warnings: [], customKey: null, customText: null, type: '' };
      renderStatus();
    }
  }

  // =========================================================================
  // PNG, ZIP, Web Share & Video (with optional Web Audio Soundtrack)
  // =========================================================================
  function triggerDownload(blobOrUrl, filename) {
    const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof blobOrUrl !== 'string') {
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  }

  function renderSlideToBlob(slideIndex) {
    return new Promise((resolve) => {
      renderSlideToContext(ctx, slideIndex, 1, performance.now(), 1);
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }

  async function exportSlidePng(slideIndex) {
    if (state.isExporting || state.isRecording) return;
    const blob = await renderSlideToBlob(slideIndex);
    if (blob) {
      const slug = SLIDE_META[slideIndex]?.id || `slide-${slideIndex + 1}`;
      triggerDownload(blob, `uber-wrapped-${slideIndex + 1}-${slug}.png`);
    }
  }

  async function shareCurrentPng() {
    if (!state.stats || state.isRecording || state.isExporting || typeof navigator.share !== 'function') return;
    const blob = await renderSlideToBlob(state.currentSlide);
    if (!blob) return;
    const slug = SLIDE_META[state.currentSlide]?.id || 'card';
    const file = new File([blob], `uber-wrapped-${slug}.png`, { type: 'image/png' });
    try {
      await navigator.share({
        title: 'Uber & Uber Eats Wrapped',
        files: [file]
      });
    } catch {
      // User cancelled share sheet
    }
  }

  async function exportAllPngs() {
    if (!state.stats || state.isRecording || state.isExporting) return;
    const wasPlaying = state.isPlaying;
    togglePlay(false);
    state.isExporting = true;
    updateControlsAvailability();

    try {
      progressWrap.classList.remove('hidden');
      btnCancelVideo.classList.add('hidden');
      const zipEntries = [];

      for (let i = 0; i < SLIDE_COUNT; i += 1) {
        const pct = Math.round(((i + 1) / SLIDE_COUNT) * 100);
        progressLabel.textContent = `PNG ${i + 1}/${SLIDE_COUNT}...`;
        progressPct.textContent = `${pct} %`;
        progressFill.style.width = `${pct}%`;

        const blob = await renderSlideToBlob(i);
        if (blob) {
          const slug = SLIDE_META[i]?.id || `slide-${i + 1}`;
          const bytes = new Uint8Array(await blob.arrayBuffer());
          zipEntries.push({ name: `uber-wrapped-${i + 1}-${slug}.png`, bytes });
        }
      }

      const zipBytes = buildZipBytes(zipEntries);
      const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
      triggerDownload(zipBlob, 'uber-wrapped-cartes.zip');

      progressLabel.textContent = state.lang === 'en' ? 'ZIP downloaded!' : 'Archive .zip téléchargée !';
      setTimeout(() => progressWrap.classList.add('hidden'), 2500);
    } finally {
      state.isExporting = false;
      updateControlsAvailability();
      goToSlide(state.currentSlide, false);
      if (wasPlaying) togglePlay(true);
    }
  }

  function createSynthAudioTrack(durationMs) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    const master = audioCtx.createGain();
    const totalSec = durationMs / 1000;
    const now = audioCtx.currentTime;

    master.gain.setValueAtTime(0.14, now);
    master.gain.setValueAtTime(0.14, Math.max(now, now + totalSec - 0.25));
    master.gain.linearRampToValueAtTime(0.001, now + totalSec);
    master.connect(dest);

    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
      [164.81, 196.0, 246.94, 329.63] // Em7
    ];

    const stepSec = SLIDE_DURATION_MS / 1000;
    const beatSec = 0.475; // ~126 BPM pulse

    for (let s = 0; s < SLIDE_COUNT; s += 1) {
      const slideStart = now + s * stepSec;
      const slideEnd = Math.min(now + totalSec, slideStart + stepSec);
      const chord = chords[s % chords.length];

      // Warm bassline pulse on every beat
      const bassFreq = chord[0] / 2;
      for (let bt = slideStart; bt < slideEnd - 0.05; bt += beatSec) {
        const bassOsc = audioCtx.createOscillator();
        const bassGain = audioCtx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(bassFreq, bt);
        bassGain.gain.setValueAtTime(0.001, bt);
        bassGain.gain.exponentialRampToValueAtTime(0.32, bt + 0.03);
        bassGain.gain.exponentialRampToValueAtTime(0.001, Math.min(slideEnd, bt + beatSec * 0.85));
        bassOsc.connect(bassGain);
        bassGain.connect(master);
        bassOsc.start(bt);
        bassOsc.stop(Math.min(slideEnd, bt + beatSec * 0.9));
      }

      // Soft pad + arpeggiated chord tones on half-beats
      chord.forEach((freq, idx) => {
        const arpStart = Math.min(slideEnd - 0.1, slideStart + idx * (beatSec * 0.5));
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, arpStart);
        g.gain.setValueAtTime(0.001, arpStart);
        g.gain.exponentialRampToValueAtTime(0.14, arpStart + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, slideEnd - 0.04);
        osc.connect(g);
        g.connect(master);
        osc.start(arpStart);
        osc.stop(slideEnd);
      });
    }

    return {
      audioCtx,
      track: dest.stream.getAudioTracks()[0] || null
    };
  }

  function pickSupportedVideoMimeType(withAudio) {
    if (typeof MediaRecorder === 'undefined') return { mimeType: null, supportsAudio: false };

    if (withAudio) {
      const avCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4'
      ];
      const avMatch = avCandidates.find((type) => MediaRecorder.isTypeSupported(type));
      if (avMatch) {
        return { mimeType: avMatch, supportsAudio: true };
      }
    }

    const vCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    const vMatch = vCandidates.find((type) => MediaRecorder.isTypeSupported(type)) || null;
    return { mimeType: vMatch, supportsAudio: false };
  }

  function exportFullVideo() {
    if (!state.stats || state.isRecording || state.isExporting) return;

    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setStatusI18n('videoUnsupported', 'warn');
      return;
    }

    const { mimeType, supportsAudio } = pickSupportedVideoMimeType(chkVideoAudio.checked);
    if (!mimeType) {
      setStatusI18n('videoNoMime', 'warn');
      return;
    }

    togglePlay(false);
    state.isRecording = true;
    state.cancelRecording = false;
    updateControlsAvailability();

    const totalDuration = SLIDE_COUNT * SLIDE_DURATION_MS;
    progressWrap.classList.remove('hidden');
    btnCancelVideo.classList.remove('hidden');
    progressLabel.textContent = `${t('videoRecording')} (${mimeType.split(';')[0]})...`;
    progressPct.textContent = '0 %';
    progressFill.style.width = '0%';

    const stream = canvas.captureStream(30);
    let synth = null;
    if (chkVideoAudio.checked && supportsAudio) {
      try {
        synth = createSynthAudioTrack(totalDuration);
        if (synth && synth.track) {
          stream.addTrack(synth.track);
        }
      } catch {
        synth = null;
      }
    }

    const cleanupRecording = () => {
      if (synth && synth.audioCtx) {
        synth.audioCtx.close().catch(() => {});
      }
      state.isRecording = false;
      state.activeRecorder = null;
      btnCancelVideo.classList.add('hidden');
      updateControlsAvailability();
    };

    const chunks = [];
    let recorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 6_000_000
      });
    } catch {
      cleanupRecording();
      progressWrap.classList.add('hidden');
      setStatusI18n('videoError', 'warn');
      return;
    }

    state.activeRecorder = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = () => {
      cleanupRecording();
      progressWrap.classList.add('hidden');
      setStatusI18n('videoError', 'warn');
      goToSlide(0, false);
    };

    recorder.onstop = () => {
      const wasCancelled = state.cancelRecording;
      cleanupRecording();

      if (wasCancelled) {
        progressLabel.textContent = t('videoCancelled');
        setTimeout(() => progressWrap.classList.add('hidden'), 2000);
        goToSlide(0, false);
        return;
      }

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      triggerDownload(blob, `uber-wrapped-video.${ext}`);

      progressLabel.textContent = state.lang === 'en' ? `Video ready (.${ext})!` : `Vidéo prête (.${ext}) !`;
      progressPct.textContent = '100 %';
      progressFill.style.width = '100%';
      setTimeout(() => progressWrap.classList.add('hidden'), 3000);
      goToSlide(0, false);
    };

    recorder.start(250);

    const recordStart = performance.now();
    let lastRecordedSlide = 0;
    state.prevSlide = 0;

    function stepRecord(now) {
      if (!state.isRecording || state.cancelRecording) return;

      const elapsed = now - recordStart;
      const ratio = Math.min(1, elapsed / totalDuration);
      const slideIdx = Math.min(SLIDE_COUNT - 1, Math.floor(elapsed / SLIDE_DURATION_MS));
      const slideElapsed = elapsed - slideIdx * SLIDE_DURATION_MS;
      const slideProgress = Math.min(1, slideElapsed / 1100);
      const storyProgress = Math.min(1, slideElapsed / SLIDE_DURATION_MS);

      if (slideIdx !== lastRecordedSlide) {
        state.prevSlide = lastRecordedSlide;
        lastRecordedSlide = slideIdx;
      }
      const transAlpha = slideIdx > 0 ? Math.min(1, slideElapsed / TRANSITION_MS) : 1;

      renderFrame(slideIdx, slideProgress, now, transAlpha, storyProgress);

      const pct = Math.round(ratio * 100);
      progressPct.textContent = `${pct} %`;
      progressFill.style.width = `${pct}%`;

      if (elapsed < totalDuration) {
        requestAnimationFrame(stepRecord);
      } else if (recorder.state === 'recording') {
        recorder.stop();
      }
    }

    requestAnimationFrame(stepRecord);
  }

  // =========================================================================
  // Event Listeners, Canvas Gestures & Shortcuts
  // =========================================================================
  btnLangFr.addEventListener('click', () => applyLanguage('fr'));
  btnLangEn.addEventListener('click', () => applyLanguage('en'));

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });

  fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fileInput.value = '';
  });

  btnDemo.addEventListener('click', loadDemoData);
  btnReset.addEventListener('click', () => resetAll(true));

  yearSelect.addEventListener('change', () => {
    state.selectedYear = yearSelect.value;
    applyYearFilter();
  });

  themeSelect.addEventListener('change', () => {
    state.theme = themeSelect.value;
  });

  userNameInput.addEventListener('input', () => {
    state.userName = userNameInput.value.trim();
  });

  chkHideAddresses.addEventListener('change', () => {
    state.hideAddresses = chkHideAddresses.checked;
    if (state.records.length > 0) {
      state.stats = computeStats(state.records, { hideAddresses: state.hideAddresses });
    }
  });

  btnPrev.addEventListener('click', () => {
    togglePlay(false);
    goToSlide(state.currentSlide - 1, true);
  });

  btnNext.addEventListener('click', () => {
    togglePlay(false);
    goToSlide(state.currentSlide + 1, true);
  });

  btnPlay.addEventListener('click', () => togglePlay());

  slidePills.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    const idx = Number(pill.dataset.slide);
    if (!Number.isNaN(idx)) {
      togglePlay(false);
      goToSlide(idx, true);
    }
  });

  btnExportPng.addEventListener('click', () => {
    if (!state.stats || state.isRecording || state.isExporting) return;
    exportSlidePng(state.currentSlide);
  });

  btnExportAllPng.addEventListener('click', exportAllPngs);
  btnSharePng.addEventListener('click', shareCurrentPng);
  btnExportVideo.addEventListener('click', exportFullVideo);
  btnCancelVideo.addEventListener('click', () => {
    if (!state.isRecording || !state.activeRecorder) return;
    state.cancelRecording = true;
    if (state.activeRecorder.state === 'recording') {
      state.activeRecorder.stop();
    }
  });

  // Direct Canvas tap & swipe navigation (Story UX)
  let touchStartX = null;
  let touchStartY = null;
  let suppressNextCanvasClick = false;

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    if (touchStartX === null || !state.stats || state.isRecording || state.isExporting) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    touchStartX = null;
    touchStartY = null;

    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      suppressNextCanvasClick = true;
      togglePlay(false);
      if (dx < 0) {
        goToSlide(state.currentSlide + 1, true);
      } else {
        goToSlide(state.currentSlide - 1, true);
      }
    }
  }, { passive: true });

  canvas.addEventListener('click', (e) => {
    if (suppressNextCanvasClick) {
      suppressNextCanvasClick = false;
      return;
    }
    if (!state.stats || state.isRecording || state.isExporting) return;
    const rect = canvas.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    togglePlay(false);
    if (relX < 0.35) {
      goToSlide(state.currentSlide - 1, true);
    } else {
      goToSlide(state.currentSlide + 1, true);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.closest('input, select, textarea, button, a, [role="button"]')) return;
    if (e.key === 'ArrowLeft') {
      togglePlay(false);
      goToSlide(state.currentSlide - 1, true);
    } else if (e.key === 'ArrowRight') {
      togglePlay(false);
      goToSlide(state.currentSlide + 1, true);
    } else if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    }
  });

  // Show Web Share button if supported on this device/browser
  if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
    try {
      const dummy = new File([new Uint8Array(1)], 'test.png', { type: 'image/png' });
      if (navigator.canShare({ files: [dummy] })) {
        btnSharePng.classList.remove('hidden');
      }
    } catch {
      // Keep hidden if file sharing is unsupported
    }
  }

  // Start render loop
  applyLanguage('fr');
  updateControlsAvailability();
  state.rafId = requestAnimationFrame(tick);
})();
