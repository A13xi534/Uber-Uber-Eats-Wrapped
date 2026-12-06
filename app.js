(() => {
  'use strict';

  // =========================================================================
  // Constants & State
  // =========================================================================
  const CANVAS_W = 1080;
  const CANVAS_H = 1920;
  const SLIDE_COUNT = 5;
  const SLIDE_DURATION_MS = 3800;

  const MONTH_NAMES = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];
  const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

  const SLIDE_META = [
    { id: 'intro', label: 'Intro' },
    { id: 'budget', label: 'Budget' },
    { id: 'favorites', label: 'Top Favoris' },
    { id: 'rhythm', label: 'Rythme' },
    { id: 'summary', label: 'Récapitulatif' }
  ];

  const state = {
    allRecords: [],
    records: [],
    selectedYear: 'all',
    stats: null,
    loadedFiles: [],
    currentSlide: 0,
    slideStartTime: performance.now(),
    isPlaying: false,
    isRecording: false,
    rafId: null
  };

  // =========================================================================
  // DOM Elements
  // =========================================================================
  const canvas = document.getElementById('wrapped-canvas');
  const ctx = canvas.getContext('2d');

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  const btnDemo = document.getElementById('btn-demo');
  const btnReset = document.getElementById('btn-reset');
  const yearFilterRow = document.getElementById('year-filter-row');
  const yearSelect = document.getElementById('year-select');
  const fileStatus = document.getElementById('file-status');

  const slidePills = document.getElementById('slide-pills');
  const btnPrev = document.getElementById('btn-prev');
  const btnPlay = document.getElementById('btn-play');
  const btnNext = document.getElementById('btn-next');

  const btnExportPng = document.getElementById('btn-export-png');
  const btnExportAllPng = document.getElementById('btn-export-all-png');
  const btnExportVideo = document.getElementById('btn-export-video');
  const progressWrap = document.getElementById('export-progress-wrap');
  const progressLabel = document.getElementById('export-progress-label');
  const progressPct = document.getElementById('export-progress-pct');
  const progressFill = document.getElementById('export-progress-fill');

  // =========================================================================
  // Dependency-Free ZIP Reader (Deflate-Raw via DecompressionStream)
  // =========================================================================
  const IGNORED_ZIP_PATTERNS = [
    'app_analytics',
    'communications_',
    'customer_support',
    'payment_methods',
    'saved_locations',
    'profile_information',
    'ratings_received'
  ];

  function shouldReadZipEntry(entryName) {
    const lower = entryName.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) return false;
    return !IGNORED_ZIP_PATTERNS.some((pat) => lower.includes(pat));
  }

  async function decompressRawDeflate(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('DecompressionStream non supporté par ce navigateur.');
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

    // Find End of Central Directory (0x06054b50)
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('Archive ZIP invalide (EOCD introuvable).');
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
  // CSV & JSON Parsing
  // =========================================================================
  function detectDelimiter(headerLine) {
    const commas = (headerLine.match(/,/g) || []).length;
    const semicolons = (headerLine.match(/;/g) || []).length;
    return semicolons > commas ? ';' : ',';
  }

  function parseCSV(rawText) {
    const text = rawText.replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/, 1)[0] || '';
    const delimiter = detectDelimiter(firstLine);

    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && next === '\n') i += 1;
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map((h, idx) => h || `col_${idx}`);
    return rows.slice(1).map((values) => {
      const obj = {};
      headers.forEach((header, idx) => {
        obj[header] = values[idx] !== undefined ? values[idx] : '';
      });
      return obj;
    });
  }

  function extractJsonRecords(parsed) {
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => item && typeof item === 'object');
    }
    if (!parsed || typeof parsed !== 'object') return [];

    // Look for the largest array of objects inside the JSON payload
    let bestArray = [];
    const queue = [parsed];
    const visited = new Set();

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || typeof current !== 'object' || visited.has(current)) continue;
      visited.add(current);

      for (const value of Object.values(current)) {
        if (Array.isArray(value)) {
          const objItems = value.filter((v) => v && typeof v === 'object' && !Array.isArray(v));
          if (objItems.length > bestArray.length) {
            bestArray = objItems;
          }
        } else if (value && typeof value === 'object') {
          queue.push(value);
        }
      }
    }

    if (bestArray.length > 0) return bestArray;
    return [parsed];
  }

  // =========================================================================
  // Field Normalization
  // =========================================================================
  function normalizeKey(key) {
    return String(key)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function buildNormalizedMap(rawObj) {
    const map = {};
    for (const [k, v] of Object.entries(rawObj)) {
      map[normalizeKey(k)] = v;
    }
    return map;
  }

  function pickField(map, candidates) {
    for (const key of candidates) {
      const val = map[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return val;
      }
    }
    return null;
  }

  function parseAmount(rawValue) {
    if (typeof rawValue === 'number') {
      return Number.isFinite(rawValue) ? rawValue : null;
    }
    if (rawValue === null || rawValue === undefined) return null;

    let str = String(rawValue).trim();
    if (!str) return null;

    // Remove currency symbols and spaces
    str = str.replace(/[^\d.,-]/g, '');
    if (!str) return null;

    const lastComma = str.lastIndexOf(',');
    const lastDot = str.lastIndexOf('.');

    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (lastComma > -1) {
      str = str.replace(',', '.');
    }

    const num = Number.parseFloat(str);
    return Number.isFinite(num) ? num : null;
  }

  function parseDate(rawValue) {
    if (!rawValue) return null;
    if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) return rawValue;

    const str = String(rawValue).trim();
    if (!str) return null;

    // Standard ISO / RFC date
    const direct = new Date(str);
    if (!Number.isNaN(direct.getTime())) return direct;

    // DD/MM/YYYY [HH:mm[:ss]]
    const frMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (frMatch) {
      const day = Number(frMatch[1]);
      const month = Number(frMatch[2]) - 1;
      let year = Number(frMatch[3]);
      if (year < 100) year += 2000;
      const hour = Number(frMatch[4] || 12);
      const min = Number(frMatch[5] || 0);
      const sec = Number(frMatch[6] || 0);
      const d = new Date(year, month, day, hour, min, sec);
      if (!Number.isNaN(d.getTime())) return d;
    }

    return null;
  }

  function detectCurrencySymbol(rawAmount, rawCurrency) {
    const curr = String(rawCurrency || '').toUpperCase();
    const amt = String(rawAmount || '');
    if (curr.includes('USD') || amt.includes('$')) return '$';
    if (curr.includes('GBP') || amt.includes('£')) return '£';
    if (curr.includes('CHF')) return 'CHF';
    return '€';
  }

  function isCancelledStatus(statusRaw) {
    if (!statusRaw) return false;
    const s = String(statusRaw).toLowerCase();
    return (
      s.includes('cancel') ||
      s.includes('annul') ||
      s.includes('failed') ||
      s.includes('unfulfilled') ||
      s.includes('rejected')
    );
  }

  function normalizeRecords(rawItems, sourceName = '') {
    const normalized = [];
    const eatsOrderMap = new Map();
    const lowerSource = sourceName.toLowerCase();

    for (const item of rawItems) {
      if (!item || typeof item !== 'object') continue;
      const map = buildNormalizedMap(item);

      const status = pickField(map, ['orderstatus', 'tripstatus', 'status', 'state']);
      const isCompletedFlag = pickField(map, ['iscompleted']);
      if (isCancelledStatus(status) || String(isCompletedFlag).toLowerCase() === 'false') {
        continue;
      }

      const rawDate = pickField(map, [
        'ordertime', 'requesttime', 'requesttimelocal', 'requesttimestamplocal',
        'finaldeliverytimelocal', 'begintriptimelocal', 'begintriptimestamplocal',
        'begintriptime', 'dropofftime', 'dropofftimestamplocal', 'processeddate',
        'date', 'timestamp', 'createdat', 'time', 'orderdate', 'tripdate'
      ]);
      const date = parseDate(rawDate);

      const orderPriceRaw = pickField(map, [
        'orderprice', 'totalcharged', 'fareamount', 'originalfarelocal',
        'clientupfrontfarelocal', 'totalamount', 'amount', 'total', 'price', 'fare', 'cost'
      ]);
      const itemPriceRaw = pickField(map, ['itemprice', 'skupricelocal', 'subtotal']);
      const rawAmount = orderPriceRaw !== null ? orderPriceRaw : itemPriceRaw;
      const amount = parseAmount(rawAmount);

      const restaurant = pickField(map, [
        'restaurantname', 'restaurant', 'merchantname', 'merchant', 'storename', 'vendor'
      ]);
      const destination = pickField(map, [
        'dropoffaddress', 'destinationstring', 'destination', 'dropoff',
        'endaddress', 'begintripstring', 'pickupaddress', 'cityname', 'city'
      ]);
      const productType = pickField(map, ['producttypename', 'producttype', 'service', 'type', 'tripproduct']);

      let category = 'trips';
      if (restaurant || lowerSource.includes('eat') || lowerSource.includes('order')) {
        category = 'eats';
      } else if (destination || productType || lowerSource.includes('trip') || lowerSource.includes('ride')) {
        category = 'trips';
      }

      const label = String(
        restaurant || destination || productType || pickField(map, ['items', 'itemname', 'title', 'name']) || 'Trajet / Commande'
      ).trim();

      // Require at least a valid amount or a valid date to consider the row usable
      if (amount === null && date === null) continue;

      const rawCurrency = pickField(map, ['currency', 'currencycode', 'curr']);
      const currencySymbol = detectCurrencySymbol(rawAmount, rawCurrency);
      const orderUuid = pickField(map, ['orderuuid']);

      if (category === 'eats' && orderUuid) {
        const key = String(orderUuid);
        const existing = eatsOrderMap.get(key);
        const safeAmount = amount !== null ? Math.max(0, amount) : 0;
        if (!existing) {
          eatsOrderMap.set(key, {
            category,
            date,
            amount: safeAmount,
            hasOrderTotal: orderPriceRaw !== null,
            currencySymbol,
            label
          });
        } else if (!existing.hasOrderTotal && orderPriceRaw === null) {
          existing.amount += safeAmount;
        }
        continue;
      }

      normalized.push({
        category,
        date,
        amount: amount !== null ? Math.max(0, amount) : 0,
        currencySymbol,
        label
      });
    }

    for (const entry of eatsOrderMap.values()) {
      normalized.push({
        category: entry.category,
        date: entry.date,
        amount: entry.amount,
        currencySymbol: entry.currencySymbol,
        label: entry.label
      });
    }

    return normalized;
  }

  // =========================================================================
  // Statistics Computation
  // =========================================================================
  function computeStats(records) {
    if (!records || records.length === 0) return null;

    let totalSpent = 0;
    let eatsCount = 0;
    let tripsCount = 0;
    let eatsSpent = 0;
    let tripsSpent = 0;

    const placeMap = new Map();
    const monthlyCounts = new Array(12).fill(0);
    const monthlySpent = new Array(12).fill(0);
    const hourlyCounts = new Array(24).fill(0);
    const years = new Set();

    const currencySymbol = records.find((r) => r.currencySymbol)?.currencySymbol || '€';

    for (const r of records) {
      totalSpent += r.amount;

      if (r.category === 'eats') {
        eatsCount += 1;
        eatsSpent += r.amount;
      } else {
        tripsCount += 1;
        tripsSpent += r.amount;
      }

      const key = r.label || 'Autre';
      const prev = placeMap.get(key) || { name: key, count: 0, spent: 0 };
      prev.count += 1;
      prev.spent += r.amount;
      placeMap.set(key, prev);

      if (r.date) {
        years.add(r.date.getFullYear());
        monthlyCounts[r.date.getMonth()] += 1;
        monthlySpent[r.date.getMonth()] += r.amount;
        hourlyCounts[r.date.getHours()] += 1;
      }
    }

    const count = records.length;
    const avgSpent = count > 0 ? totalSpent / count : 0;

    const topPlaces = Array.from(placeMap.values())
      .sort((a, b) => b.count - a.count || b.spent - a.spent)
      .slice(0, 5);

    let topMonthIdx = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthlyCounts[i] > monthlyCounts[topMonthIdx] ||
          (monthlyCounts[i] === monthlyCounts[topMonthIdx] && monthlySpent[i] > monthlySpent[topMonthIdx])) {
        topMonthIdx = i;
      }
    }

    let favHour = 0;
    for (let h = 1; h < 24; h += 1) {
      if (hourlyCounts[h] > hourlyCounts[favHour]) {
        favHour = h;
      }
    }

    const sortedYears = Array.from(years).sort((a, b) => a - b);
    let yearLabel = 'Rétrospective';
    if (sortedYears.length === 1) {
      yearLabel = String(sortedYears[0]);
    } else if (sortedYears.length > 1) {
      yearLabel = `${sortedYears[0]} – ${sortedYears[sortedYears.length - 1]}`;
    }

    return {
      count,
      totalSpent,
      avgSpent,
      currencySymbol,
      eatsCount,
      tripsCount,
      eatsSpent,
      tripsSpent,
      topPlaces,
      monthlyCounts,
      monthlySpent,
      topMonth: {
        index: topMonthIdx,
        name: MONTH_NAMES[topMonthIdx],
        count: monthlyCounts[topMonthIdx],
        spent: monthlySpent[topMonthIdx]
      },
      hourlyCounts,
      favoriteHour: {
        hour: favHour,
        count: hourlyCounts[favHour],
        label: `${String(favHour).padStart(2, '0')}h – ${String((favHour + 1) % 24).padStart(2, '0')}h`
      },
      yearLabel
    };
  }

  // =========================================================================
  // Canvas Drawing Helpers (1080 x 1920)
  // =========================================================================
  function easeOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
  }

  function formatMoney(amount, symbol = '€') {
    const formatted = amount.toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return symbol === '$' ? `$${formatted}` : `${formatted} ${symbol}`;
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

  function drawWrappedBackground(c, palette, animTime) {
    const grad = c.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(0.55, palette[1]);
    grad.addColorStop(1, palette[2]);
    c.fillStyle = grad;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle animated ambient blobs
    const drift = Math.sin(animTime * 0.0012) * 35;
    c.save();
    c.globalAlpha = 0.22;
    c.fillStyle = palette[3];
    c.beginPath();
    c.arc(880 + drift, 320 - drift * 0.5, 340, 0, Math.PI * 2);
    c.fill();

    c.globalAlpha = 0.16;
    c.fillStyle = palette[4];
    c.beginPath();
    c.arc(180 - drift * 0.6, 1520 + drift, 420, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawSlideChrome(c, slideIdx, yearLabel) {
    // Top story progress bars
    const padX = 64;
    const gap = 14;
    const barW = (CANVAS_W - padX * 2 - gap * (SLIDE_COUNT - 1)) / SLIDE_COUNT;

    for (let i = 0; i < SLIDE_COUNT; i += 1) {
      roundRectPath(c, padX + i * (barW + gap), 56, barW, 8, 4);
      c.fillStyle = i <= slideIdx ? '#ffffff' : 'rgba(255,255,255,0.25)';
      c.fill();
    }

    // Header tag
    c.fillStyle = 'rgba(255,255,255,0.78)';
    c.font = '700 28px Inter, Segoe UI, sans-serif';
    c.textAlign = 'left';
    c.fillText(`UBER WRAPPED • ${yearLabel}`, 64, 128);

    // Footer watermark
    c.fillStyle = 'rgba(255,255,255,0.52)';
    c.font = '600 24px Inter, Segoe UI, sans-serif';
    c.textAlign = 'center';
    c.fillText('Généré 100 % localement dans le navigateur', CANVAS_W / 2, CANVAS_H - 56);
  }

  function drawEmptyState(c, animTime) {
    drawWrappedBackground(c, ['#0b1021', '#111936', '#090b12', '#06c167', '#276ef1'], animTime);

    c.textAlign = 'center';
    c.fillStyle = '#06c167';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('UBER & UBER EATS WRAPPED', CANVAS_W / 2, 740);

    c.fillStyle = '#ffffff';
    c.font = '800 66px Inter, Segoe UI, sans-serif';
    c.fillText('Prêt pour votre', CANVAS_W / 2, 870);
    c.fillText('rétrospective ?', CANVAS_W / 2, 955);

    c.fillStyle = 'rgba(255,255,255,0.72)';
    c.font = '500 34px Inter, Segoe UI, sans-serif';
    c.fillText('Déposez vos fichiers .csv / .json', CANVAS_W / 2, 1080);
    c.fillText('ou cliquez sur « Charger la démo ».', CANVAS_W / 2, 1135);
  }

  // =========================================================================
  // Slide Renderers
  // =========================================================================
  function renderSlide0Intro(c, stats, p, animTime) {
    drawWrappedBackground(c, ['#071b16', '#0c2c24', '#080b12', '#06c167', '#38bdf8'], animTime);
    drawSlideChrome(c, 0, stats.yearLabel);

    const e1 = easeOutCubic(p * 1.4);
    const e2 = easeOutCubic((p - 0.15) * 1.4);
    const e3 = easeOutCubic((p - 0.3) * 1.5);

    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'center';
    c.fillStyle = '#7ef3b5';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('VOTRE RÉTROSPECTIVE', CANVAS_W / 2, 420 + (1 - e1) * 40);

    c.fillStyle = '#ffffff';
    c.font = '900 108px Inter, Segoe UI, sans-serif';
    c.fillText('UBER', CANVAS_W / 2, 570 + (1 - e1) * 40);
    c.fillStyle = '#06c167';
    c.fillText('WRAPPED', CANVAS_W / 2, 690 + (1 - e1) * 40);
    c.restore();

    // Central KPI ring card
    c.save();
    c.globalAlpha = e2;
    roundRectPath(c, 110, 820 + (1 - e2) * 50, CANVAS_W - 220, 480, 44);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 3;
    c.stroke();

    const animatedCount = Math.round(stats.count * easeOutCubic(p));
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '900 165px Inter, Segoe UI, sans-serif';
    c.fillText(String(animatedCount), CANVAS_W / 2, 1060);

    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = '700 38px Inter, Segoe UI, sans-serif';
    c.fillText('commandes & trajets analysés', CANVAS_W / 2, 1150);

    c.fillStyle = '#7ef3b5';
    c.font = '600 30px Inter, Segoe UI, sans-serif';
    c.fillText(`${stats.eatsCount} Eats  •  ${stats.tripsCount} Courses`, CANVAS_W / 2, 1230);
    c.restore();

    c.save();
    c.globalAlpha = e3;
    c.textAlign = 'center';
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.font = '500 34px Inter, Segoe UI, sans-serif';
    c.fillText('Découvrons ce qui a rythmé', CANVAS_W / 2, 1490);
    c.fillText('vos déplacements et vos envies.', CANVAS_W / 2, 1545);
    c.restore();
  }

  function renderSlide1Budget(c, stats, p, animTime) {
    drawWrappedBackground(c, ['#0b1633', '#132454', '#080b14', '#276ef1', '#06c167'], animTime);
    drawSlideChrome(c, 1, stats.yearLabel);

    const e1 = easeOutCubic(p * 1.4);
    const e2 = easeOutCubic((p - 0.15) * 1.3);

    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'left';
    c.fillStyle = '#8ab4ff';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('01 / BUDGET TOTAL', 80, 320);

    c.fillStyle = '#ffffff';
    c.font = '800 66px Inter, Segoe UI, sans-serif';
    c.fillText('Votre addition', 80, 420);
    c.fillText('globale', 80, 500);
    c.restore();

    const currentTotal = stats.totalSpent * easeOutCubic(p);
    c.save();
    c.globalAlpha = e2;
    roundRectPath(c, 80, 600, CANVAS_W - 160, 420, 40);
    c.fillStyle = 'rgba(255,255,255,0.09)';
    c.fill();

    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '900 116px Inter, Segoe UI, sans-serif';
    c.fillText(formatMoney(currentTotal, stats.currencySymbol), CANVAS_W / 2, 815);

    c.fillStyle = '#9fc2ff';
    c.font = '700 36px Inter, Segoe UI, sans-serif';
    c.fillText(
      `Soit ${formatMoney(stats.avgSpent, stats.currencySymbol)} en moyenne par élément`,
      CANVAS_W / 2,
      925
    );
    c.restore();

    // Split bar Eats vs Trips
    const totalSafe = stats.totalSpent > 0 ? stats.totalSpent : 1;
    const eatsRatio = stats.eatsSpent / totalSafe;
    const barW = CANVAS_W - 160;
    const animBarW = barW * easeOutCubic((p - 0.25) * 1.4);

    c.save();
    c.globalAlpha = easeOutCubic((p - 0.2) * 1.5);
    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.font = '700 34px Inter, Segoe UI, sans-serif';
    c.fillText('Répartition Eats vs Courses', 80, 1160);

    roundRectPath(c, 80, 1200, barW, 56, 28);
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fill();

    if (animBarW > 0) {
      const eatsW = Math.max(0, animBarW * eatsRatio);
      if (eatsW > 0) {
        roundRectPath(c, 80, 1200, eatsW, 56, 28);
        c.fillStyle = '#06c167';
        c.fill();
      }
      const tripsW = Math.max(0, animBarW - eatsW);
      if (tripsW > 4) {
        roundRectPath(c, 80 + eatsW, 1200, tripsW, 56, 28);
        c.fillStyle = '#38bdf8';
        c.fill();
      }
    }

    // Legend cards
    roundRectPath(c, 80, 1320, (barW - 24) / 2, 230, 30);
    c.fillStyle = 'rgba(6, 193, 103, 0.16)';
    c.fill();
    c.fillStyle = '#7ef3b5';
    c.font = '800 30px Inter, Segoe UI, sans-serif';
    c.fillText('🍔 Uber Eats', 116, 1385);
    c.fillStyle = '#ffffff';
    c.font = '800 44px Inter, Segoe UI, sans-serif';
    c.fillText(formatMoney(stats.eatsSpent, stats.currencySymbol), 116, 1455);
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.font = '600 28px Inter, Segoe UI, sans-serif';
    c.fillText(`${stats.eatsCount} commandes`, 116, 1510);

    const rightX = 80 + (barW - 24) / 2 + 24;
    roundRectPath(c, rightX, 1320, (barW - 24) / 2, 230, 30);
    c.fillStyle = 'rgba(56, 189, 248, 0.16)';
    c.fill();
    c.fillStyle = '#7dd3fc';
    c.font = '800 30px Inter, Segoe UI, sans-serif';
    c.fillText('🚗 Uber Courses', rightX + 36, 1385);
    c.fillStyle = '#ffffff';
    c.font = '800 44px Inter, Segoe UI, sans-serif';
    c.fillText(formatMoney(stats.tripsSpent, stats.currencySymbol), rightX + 36, 1455);
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.font = '600 28px Inter, Segoe UI, sans-serif';
    c.fillText(`${stats.tripsCount} trajets`, rightX + 36, 1510);
    c.restore();
  }

  function renderSlide2Favorites(c, stats, p, animTime) {
    drawWrappedBackground(c, ['#240b2e', '#3b1046', '#0b0914', '#ff6b35', '#ec4899'], animTime);
    drawSlideChrome(c, 2, stats.yearLabel);

    c.save();
    c.globalAlpha = easeOutCubic(p * 1.5);
    c.textAlign = 'left';
    c.fillStyle = '#fda4af';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('02 / TOP FAVORIS', 80, 310);

    c.fillStyle = '#ffffff';
    c.font = '800 64px Inter, Segoe UI, sans-serif';
    c.fillText('Vos adresses', 80, 405);
    c.fillText('incontournables', 80, 482);
    c.restore();

    const places = stats.topPlaces;
    const maxCount = places.length > 0 ? Math.max(1, places[0].count) : 1;

    places.forEach((place, idx) => {
      const itemProgress = easeOutCubic((p - idx * 0.08) * 1.5);
      const y = 580 + idx * 215;

      c.save();
      c.globalAlpha = itemProgress;
      roundRectPath(c, 80, y + (1 - itemProgress) * 30, CANVAS_W - 160, 180, 30);
      c.fillStyle = idx === 0 ? 'rgba(255, 107, 53, 0.24)' : 'rgba(255,255,255,0.08)';
      c.fill();

      // Rank badge
      roundRectPath(c, 112, y + 36, 86, 86, 22);
      c.fillStyle = idx === 0 ? '#ff6b35' : 'rgba(255,255,255,0.16)';
      c.fill();
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = '900 40px Inter, Segoe UI, sans-serif';
      c.fillText(`#${idx + 1}`, 155, y + 94);

      // Name & stats
      c.textAlign = 'left';
      c.fillStyle = '#ffffff';
      c.font = '700 36px Inter, Segoe UI, sans-serif';
      c.fillText(truncateText(c, place.name, 620), 224, y + 76);

      c.fillStyle = 'rgba(255,255,255,0.78)';
      c.font = '600 28px Inter, Segoe UI, sans-serif';
      c.fillText(
        `${place.count} fois • ${formatMoney(place.spent, stats.currencySymbol)}`,
        224,
        y + 124
      );

      // Progress bar inside card
      const trackW = CANVAS_W - 360;
      const fillW = trackW * (place.count / maxCount) * itemProgress;
      roundRectPath(c, 224, y + 144, trackW, 12, 6);
      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.fill();

      roundRectPath(c, 224, y + 144, Math.max(12, fillW), 12, 6);
      c.fillStyle = idx === 0 ? '#ff8f66' : '#f472b6';
      c.fill();
      c.restore();
    });
  }

  function renderSlide3Rhythm(c, stats, p, animTime) {
    drawWrappedBackground(c, ['#121829', '#1b2640', '#090b12', '#f59e0b', '#06c167'], animTime);
    drawSlideChrome(c, 3, stats.yearLabel);

    c.save();
    c.globalAlpha = easeOutCubic(p * 1.5);
    c.textAlign = 'left';
    c.fillStyle = '#fcd34d';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('03 / RYTHME & HABITUDES', 80, 310);

    c.fillStyle = '#ffffff';
    c.font = '800 62px Inter, Segoe UI, sans-serif';
    c.fillText('Quand passez-vous', 80, 405);
    c.fillText('à l’action ?', 80, 480);
    c.restore();

    // Monthly bar chart card
    const chartProgress = easeOutCubic((p - 0.1) * 1.35);
    c.save();
    c.globalAlpha = chartProgress;
    roundRectPath(c, 80, 560, CANVAS_W - 160, 620, 36);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();

    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.font = '700 34px Inter, Segoe UI, sans-serif';
    c.fillText('Activité par mois', 124, 635);

    c.fillStyle = '#fcd34d';
    c.font = '700 30px Inter, Segoe UI, sans-serif';
    c.fillText(
      `Pic : ${stats.topMonth.name} (${stats.topMonth.count} • ${formatMoney(stats.topMonth.spent, stats.currencySymbol)})`,
      124,
      686
    );

    const maxMonth = Math.max(1, ...stats.monthlyCounts);
    const chartLeft = 124;
    const chartBottom = 1090;
    const maxBarH = 330;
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
      c.fillText(MONTH_SHORT[m], x + w / 2, chartBottom + 42);
    }
    c.restore();

    // Favorite hour card
    const hourProgress = easeOutCubic((p - 0.25) * 1.4);
    c.save();
    c.globalAlpha = hourProgress;
    roundRectPath(c, 80, 1240, CANVAS_W - 160, 420, 36);
    c.fillStyle = 'rgba(245, 158, 11, 0.16)';
    c.fill();
    c.strokeStyle = 'rgba(252, 211, 77, 0.35)';
    c.lineWidth = 3;
    c.stroke();

    c.textAlign = 'center';
    c.fillStyle = '#fcd34d';
    c.font = '800 32px Inter, Segoe UI, sans-serif';
    c.fillText('HEURE FAVORITE', CANVAS_W / 2, 1340);

    c.fillStyle = '#ffffff';
    c.font = '900 108px Inter, Segoe UI, sans-serif';
    c.fillText(stats.favoriteHour.label, CANVAS_W / 2, 1480);

    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.font = '600 32px Inter, Segoe UI, sans-serif';
    c.fillText(
      `${stats.favoriteHour.count} commandes/trajets sur ce créneau`,
      CANVAS_W / 2,
      1575
    );
    c.restore();
  }

  function renderSlide4Summary(c, stats, p, animTime) {
    drawWrappedBackground(c, ['#071915', '#101d35', '#090a10', '#06c167', '#8b5cf6'], animTime);
    drawSlideChrome(c, 4, stats.yearLabel);

    const e1 = easeOutCubic(p * 1.4);
    c.save();
    c.globalAlpha = e1;
    c.textAlign = 'center';
    c.fillStyle = '#7ef3b5';
    c.font = '800 34px Inter, Segoe UI, sans-serif';
    c.fillText('CARTE RÉCAPITULATIVE', CANVAS_W / 2, 290);

    c.fillStyle = '#ffffff';
    c.font = '900 72px Inter, Segoe UI, sans-serif';
    c.fillText(`Mon Wrapped ${stats.yearLabel}`, CANVAS_W / 2, 385);
    c.restore();

    const cards = [
      { label: 'Total dépensé', value: formatMoney(stats.totalSpent, stats.currencySymbol), color: '#06c167' },
      { label: 'Éléments', value: `${stats.count} (${stats.eatsCount} Eats • ${stats.tripsCount} Courses)`, color: '#38bdf8' },
      { label: 'Ticket moyen', value: formatMoney(stats.avgSpent, stats.currencySymbol), color: '#a78bfa' },
      { label: 'Favori N°1', value: stats.topPlaces[0] ? `${stats.topPlaces[0].name} (${stats.topPlaces[0].count}x)` : '—', color: '#fb7185' },
      { label: 'Mois le plus actif', value: `${stats.topMonth.name} (${stats.topMonth.count})`, color: '#fbbf24' },
      { label: 'Heure favorite', value: stats.favoriteHour.label, color: '#34d399' }
    ];

    cards.forEach((item, idx) => {
      const itemP = easeOutCubic((p - idx * 0.06) * 1.5);
      const y = 470 + idx * 205;

      c.save();
      c.globalAlpha = itemP;
      roundRectPath(c, 80, y + (1 - itemP) * 24, CANVAS_W - 160, 175, 30);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fill();

      roundRectPath(c, 80, y + (1 - itemP) * 24, 16, 175, 8);
      c.fillStyle = item.color;
      c.fill();

      c.textAlign = 'left';
      c.fillStyle = 'rgba(255,255,255,0.68)';
      c.font = '700 28px Inter, Segoe UI, sans-serif';
      c.fillText(item.label.toUpperCase(), 126, y + 66);

      c.fillStyle = '#ffffff';
      c.font = '800 44px Inter, Segoe UI, sans-serif';
      c.fillText(truncateText(c, item.value, CANVAS_W - 240), 126, y + 128);
      c.restore();
    });
  }

  function renderFrame(slideIndex, progress, animTime) {
    if (!state.stats) {
      drawEmptyState(ctx, animTime);
      return;
    }

    switch (slideIndex) {
      case 0:
        renderSlide0Intro(ctx, state.stats, progress, animTime);
        break;
      case 1:
        renderSlide1Budget(ctx, state.stats, progress, animTime);
        break;
      case 2:
        renderSlide2Favorites(ctx, state.stats, progress, animTime);
        break;
      case 3:
        renderSlide3Rhythm(ctx, state.stats, progress, animTime);
        break;
      case 4:
      default:
        renderSlide4Summary(ctx, state.stats, progress, animTime);
        break;
    }
  }

  // =========================================================================
  // Playback & Animation Loop
  // =========================================================================
  function updateSlidePills() {
    const pills = slidePills.querySelectorAll('.pill');
    pills.forEach((pill, idx) => {
      const active = idx === state.currentSlide;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function goToSlide(index) {
    state.currentSlide = ((index % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;
    state.slideStartTime = performance.now();
    updateSlidePills();
  }

  function togglePlay(forceState) {
    if (!state.stats) return;
    state.isPlaying = forceState !== undefined ? forceState : !state.isPlaying;
    btnPlay.textContent = state.isPlaying ? '⏸ Pause' : '▶ Lecture auto';
    if (state.isPlaying) {
      state.slideStartTime = performance.now();
    }
  }

  function tick(now) {
    if (!state.isRecording) {
      const elapsed = now - state.slideStartTime;
      const animProgress = Math.min(1, elapsed / 1100);

      if (state.isPlaying && state.stats && elapsed >= SLIDE_DURATION_MS) {
        goToSlide(state.currentSlide + 1);
      }

      renderFrame(state.currentSlide, animProgress, now);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  // =========================================================================
  // File Loading & Demo
  // =========================================================================
  function setStatus(message, type = '') {
    fileStatus.textContent = message;
    fileStatus.className = `status-box ${type}`.trim();
  }

  function updateControlsAvailability() {
    const hasData = Boolean(state.stats);
    const busy = state.isRecording;
    btnReset.disabled = !hasData || busy;
    btnExportPng.disabled = !hasData || busy;
    btnExportAllPng.disabled = !hasData || busy;
    btnExportVideo.disabled = !hasData || busy;
  }

  function updateYearFilter() {
    const years = Array.from(
      new Set(state.allRecords.filter((r) => r.date).map((r) => r.date.getFullYear()))
    ).sort((a, b) => b - a);

    yearSelect.innerHTML = '<option value="all">Toutes les années</option>';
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
    state.stats = computeStats(state.records);
    goToSlide(0);
    updateControlsAvailability();
  }

  function applyLoadedRecords(newRecords, fileNames, warnings = []) {
    if (newRecords.length === 0) {
      const warnMsg = warnings.length > 0
        ? warnings.join(' ')
        : 'Aucune ligne exploitable trouvée dans les fichiers sélectionnés.';
      setStatus(warnMsg, 'warn');
      return;
    }

    state.allRecords = state.allRecords.concat(newRecords);
    state.loadedFiles = state.loadedFiles.concat(fileNames);
    updateYearFilter();
    applyYearFilter();
    togglePlay(true);

    const summary = `${state.allRecords.length} élément(s) chargé(s) depuis ${state.loadedFiles.length} source(s).`;
    if (warnings.length > 0) {
      setStatus(`${summary} Avertissement : ${warnings.join(' ')}`, 'warn');
    } else {
      setStatus(summary, 'ok');
    }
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
          setStatus(`Extraction de l'archive « ${file.name} » en local...`);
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
            warnings.push(`Aucun trajet ou commande exploitable trouvé dans « ${file.name} ».`);
          }
          continue;
        }

        const text = await file.text();
        const normalized = parseTextByName(text, file.name);
        if (normalized.length === 0) {
          warnings.push(`« ${file.name} » ne contient aucune ligne exploitable.`);
        } else {
          collected.push(...normalized);
          okNames.push(file.name);
        }
      } catch (err) {
        warnings.push(`Impossible de lire « ${file.name} » (${err.message}).`);
      }
    }

    applyLoadedRecords(collected, okNames, warnings);
  }

  async function loadDemoData() {
    resetAll(false);
    setStatus('Chargement des données de démonstration...');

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

      applyLoadedRecords(collected, names);
    } catch {
      setStatus(
        'Impossible de charger les fichiers de démo (lancez un serveur local ou déposez vos fichiers manuellement).',
        'warn'
      );
    }
  }

  function resetAll(updateMsg = true) {
    state.allRecords = [];
    state.records = [];
    state.selectedYear = 'all';
    state.stats = null;
    state.loadedFiles = [];
    state.isPlaying = false;
    btnPlay.textContent = '▶ Lecture auto';
    yearFilterRow.classList.add('hidden');
    goToSlide(0);
    updateControlsAvailability();
    if (updateMsg) {
      setStatus('Aucun fichier chargé. Déposez votre archive .zip Uber ou testez avec la démo.');
    }
  }

  // =========================================================================
  // PNG & Video Exports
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

  function exportSlidePng(slideIndex) {
    return new Promise((resolve) => {
      renderFrame(slideIndex, 1, performance.now());
      canvas.toBlob((blob) => {
        if (blob) {
          const slug = SLIDE_META[slideIndex]?.id || `slide-${slideIndex + 1}`;
          triggerDownload(blob, `uber-wrapped-${slideIndex + 1}-${slug}.png`);
        }
        resolve();
      }, 'image/png');
    });
  }

  async function exportAllPngs() {
    if (!state.stats || state.isRecording) return;
    const wasPlaying = state.isPlaying;
    togglePlay(false);

    progressWrap.classList.remove('hidden');
    for (let i = 0; i < SLIDE_COUNT; i += 1) {
      const pct = Math.round(((i + 1) / SLIDE_COUNT) * 100);
      progressLabel.textContent = `Export PNG ${i + 1}/${SLIDE_COUNT}...`;
      progressPct.textContent = `${pct} %`;
      progressFill.style.width = `${pct}%`;

      await exportSlidePng(i);
      await new Promise((r) => setTimeout(r, 260));
    }

    progressLabel.textContent = 'Toutes les cartes PNG ont été téléchargées !';
    setTimeout(() => progressWrap.classList.add('hidden'), 2500);
    goToSlide(state.currentSlide);
    if (wasPlaying) togglePlay(true);
  }

  function pickSupportedVideoMimeType() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || null;
  }

  function exportFullVideo() {
    if (!state.stats || state.isRecording) return;

    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setStatus(
        'Votre navigateur ne supporte pas l’enregistrement vidéo via captureStream / MediaRecorder.',
        'warn'
      );
      return;
    }

    const mimeType = pickSupportedVideoMimeType();
    if (!mimeType) {
      setStatus('Aucun format vidéo compatible (WebM/MP4) détecté sur ce navigateur.', 'warn');
      return;
    }

    togglePlay(false);
    state.isRecording = true;
    updateControlsAvailability();

    progressWrap.classList.remove('hidden');
    progressLabel.textContent = `Enregistrement vidéo (${mimeType.split(';')[0]})...`;
    progressPct.textContent = '0 %';
    progressFill.style.width = '0%';

    const stream = canvas.captureStream(30);
    const chunks = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      triggerDownload(blob, `uber-wrapped-video.${ext}`);

      state.isRecording = false;
      updateControlsAvailability();
      progressLabel.textContent = `Vidéo prête (.${ext}) !`;
      progressPct.textContent = '100 %';
      progressFill.style.width = '100%';
      setTimeout(() => progressWrap.classList.add('hidden'), 3000);
      goToSlide(0);
    };

    recorder.start(250);

    const totalDuration = SLIDE_COUNT * SLIDE_DURATION_MS;
    const recordStart = performance.now();

    function stepRecord(now) {
      const elapsed = now - recordStart;
      const ratio = Math.min(1, elapsed / totalDuration);
      const slideIdx = Math.min(SLIDE_COUNT - 1, Math.floor(elapsed / SLIDE_DURATION_MS));
      const slideElapsed = elapsed - slideIdx * SLIDE_DURATION_MS;
      const slideProgress = Math.min(1, slideElapsed / 1100);

      renderFrame(slideIdx, slideProgress, now);

      const pct = Math.round(ratio * 100);
      progressPct.textContent = `${pct} %`;
      progressFill.style.width = `${pct}%`;

      if (elapsed < totalDuration) {
        requestAnimationFrame(stepRecord);
      } else {
        recorder.stop();
      }
    }

    requestAnimationFrame(stepRecord);
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================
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

  btnPrev.addEventListener('click', () => {
    togglePlay(false);
    goToSlide(state.currentSlide - 1);
  });

  btnNext.addEventListener('click', () => {
    togglePlay(false);
    goToSlide(state.currentSlide + 1);
  });

  btnPlay.addEventListener('click', () => togglePlay());

  slidePills.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    const idx = Number(pill.dataset.slide);
    if (!Number.isNaN(idx)) {
      togglePlay(false);
      goToSlide(idx);
    }
  });

  btnExportPng.addEventListener('click', () => {
    if (!state.stats || state.isRecording) return;
    exportSlidePng(state.currentSlide);
  });

  btnExportAllPng.addEventListener('click', exportAllPngs);
  btnExportVideo.addEventListener('click', exportFullVideo);

  // Start render loop
  updateControlsAvailability();
  state.rafId = requestAnimationFrame(tick);
})();
