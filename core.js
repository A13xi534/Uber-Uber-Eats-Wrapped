(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UberWrappedCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CURRENCY_TO_EUR = {
    '€': 1,
    '$': 0.92,
    '£': 1.17,
    'zł': 0.233,
    'CHF': 1.05
  };

  const IGNORED_ZIP_PATTERNS = [
    'app_analytics',
    'communications_',
    'customer_support',
    'payment_methods',
    'saved_locations',
    'profile_information',
    'ratings_received'
  ];

  /**
   * Determines whether a ZIP entry should be parsed for ride/order records.
   */
  function shouldReadZipEntry(entryName) {
    const lower = String(entryName || '').toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) return false;
    return !IGNORED_ZIP_PATTERNS.some((pat) => lower.includes(pat));
  }

  /**
   * Detects the likely CSV delimiter from the header line.
   */
  function detectDelimiter(headerLine) {
    const commas = (headerLine.match(/,/g) || []).length;
    const semicolons = (headerLine.match(/;/g) || []).length;
    return semicolons > commas ? ';' : ',';
  }

  /**
   * Parses CSV text into an array of keyed row objects, handling quoted fields and BOM.
   */
  function parseCSV(rawText) {
    const text = String(rawText || '').replace(/^\uFEFF/, '');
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

  /**
   * Extracts the primary array of record objects from a parsed JSON structure.
   */
  function extractJsonRecords(parsed) {
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => item && typeof item === 'object');
    }
    if (!parsed || typeof parsed !== 'object') return [];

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

  /**
   * Normalizes an object key for tolerant column matching.
   */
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

  /**
   * Parses numeric or formatted currency strings (EU/US) into a float or null.
   */
  function parseAmount(rawValue) {
    if (typeof rawValue === 'number') {
      return Number.isFinite(rawValue) ? rawValue : null;
    }
    if (rawValue === null || rawValue === undefined) return null;

    let str = String(rawValue).trim();
    if (!str) return null;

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

  /**
   * Parses date strings safely across browsers (including Safari ISO space-separated timestamps).
   */
  function parseDate(rawValue) {
    if (!rawValue) return null;
    if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) return rawValue;

    const str = String(rawValue).trim();
    if (!str) return null;

    // Check DD/MM/YYYY [HH:mm[:ss]] before native Date() so V8 doesn't misread it as MM/DD/YYYY
    const frMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (frMatch) {
      const day = Number(frMatch[1]);
      const month = Number(frMatch[2]) - 1;
      if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        let year = Number(frMatch[3]);
        if (year < 100) year += 2000;
        const hour = Number(frMatch[4] || 12);
        const min = Number(frMatch[5] || 0);
        const sec = Number(frMatch[6] || 0);
        const d = new Date(year, month, day, hour, min, sec);
        if (!Number.isNaN(d.getTime())) return d;
      }
    }

    // Normalize "YYYY-MM-DD HH:mm[:ss]" to ISO "YYYY-MM-DDTHH:mm[:ss]" for Safari/WebKit compatibility
    const isoLike = str.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/, '$1T$2');
    const direct = new Date(isoLike);
    if (!Number.isNaN(direct.getTime())) return direct;

    return null;
  }

  function detectCurrencySymbol(rawAmount, rawCurrency) {
    const curr = String(rawCurrency || '').toUpperCase();
    const amt = String(rawAmount || '');
    if (curr.includes('PLN') || amt.includes('zł')) return 'zł';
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

  /**
   * Strips street-level details from an address for privacy-safe sharing.
   */
  function simplifyAddress(rawDest, cityName) {
    const cityFallback = cityName ? String(cityName).trim() : '';
    if (!rawDest) return cityFallback || 'Uber';

    const parts = String(rawDest)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !/^(france|fr|poland|pl|uk|usa|united states)$/i.test(s));

    if (parts.length >= 2) {
      const firstLooksStreet = /^\d+|^(rue|avenue|av\.|boulevard|bd|all[eé]e|impasse|place|ul\.|aleja|al\.)\b/i.test(parts[0]);
      const candidate = firstLooksStreet ? parts[1] : parts[0];
      const cleaned = candidate.replace(/\b\d{4,5}\b|\b\d{2}-\d{3}\b/g, '').trim();
      if (cleaned) return cleaned;
    }

    const single = parts[0] ? parts[0].replace(/\b\d{4,5}\b|\b\d{2}-\d{3}\b/g, '').trim() : '';
    return single || cityFallback || 'Uber';
  }

  /**
   * Normalizes raw CSV/JSON records into unified Uber Eats / Uber Trips entries and deduplicates Eats orders by Order_UUID.
   */
  function normalizeRecords(rawItems, sourceName = '') {
    const normalized = [];
    const eatsOrderMap = new Map();
    const lowerSource = String(sourceName || '').toLowerCase();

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
      const cityName = pickField(map, ['cityname', 'city']);
      const productType = pickField(map, ['producttypename', 'producttype', 'service', 'type', 'tripproduct']);

      let category = 'trips';
      if (restaurant || lowerSource.includes('eat') || lowerSource.includes('order')) {
        category = 'eats';
      } else if (destination || productType || lowerSource.includes('trip') || lowerSource.includes('ride')) {
        category = 'trips';
      }

      const label = String(
        restaurant || destination || productType || pickField(map, ['items', 'itemname', 'title', 'name']) || 'Uber'
      ).trim();
      const areaLabel = category === 'trips' ? simplifyAddress(destination, cityName) : label;

      const distKmRaw = parseAmount(pickField(map, ['distancekm']));
      const distMilesRaw = parseAmount(pickField(map, ['tripdistancemiles', 'faredistancemiles']));
      const distanceKm = distKmRaw !== null
        ? Math.max(0, distKmRaw)
        : (distMilesRaw !== null ? Math.max(0, distMilesRaw * 1.60934) : 0);

      const durSecRaw = parseAmount(pickField(map, ['tripdurationseconds']));
      const durMinRaw = parseAmount(pickField(map, ['faredurationminutes']));
      const durationSec = durSecRaw !== null
        ? Math.max(0, durSecRaw)
        : (durMinRaw !== null ? Math.max(0, durMinRaw * 60) : 0);

      const itemNameRaw = pickField(map, ['itemname']);
      const itemQtyRaw = parseAmount(pickField(map, ['itemquantity', 'quantity']));
      const itemQty = itemQtyRaw !== null && itemQtyRaw > 0 ? Math.round(itemQtyRaw) : 1;
      const rowItems = itemNameRaw ? [{ name: String(itemNameRaw).trim(), qty: itemQty }] : [];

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
            sig: `eats:${key}`,
            category,
            date,
            amount: safeAmount,
            hasOrderTotal: orderPriceRaw !== null,
            currencySymbol,
            label,
            areaLabel,
            productType: null,
            distanceKm: 0,
            durationSec: 0,
            items: rowItems.slice()
          });
        } else {
          if (!existing.hasOrderTotal && orderPriceRaw === null) {
            existing.amount += safeAmount;
          }
          if (rowItems.length > 0) {
            existing.items.push(...rowItems);
          }
        }
        continue;
      }

      const sig = orderUuid
        ? `eats:${orderUuid}`
        : `${category}:${date ? date.toISOString() : ''}:${amount !== null ? amount.toFixed(2) : ''}:${label}`;

      normalized.push({
        sig,
        category,
        date,
        amount: amount !== null ? Math.max(0, amount) : 0,
        currencySymbol,
        label,
        areaLabel,
        productType: productType ? String(productType).trim() : null,
        distanceKm,
        durationSec,
        items: rowItems
      });
    }

    for (const entry of eatsOrderMap.values()) {
      normalized.push(entry);
    }

    return normalized;
  }

  function convertAmount(amount, fromSymbol, toSymbol) {
    if (!fromSymbol || !toSymbol || fromSymbol === toSymbol) return amount;
    const fromRate = CURRENCY_TO_EUR[fromSymbol] || 1;
    const toRate = CURRENCY_TO_EUR[toSymbol] || 1;
    return amount * (fromRate / toRate);
  }

  /**
   * Derives a user persona key from aggregated stats.
   */
  function computePersonaKey(stats) {
    if (stats.favoriteHour && stats.favoriteHour.count > 0 &&
        (stats.favoriteHour.hour >= 22 || stats.favoriteHour.hour <= 4)) {
      return 'nightOwl';
    }
    if (stats.favoriteHour && stats.favoriteHour.count > 0 &&
        stats.favoriteHour.hour >= 11 && stats.favoriteHour.hour <= 14) {
      return 'lunchRegular';
    }
    if (stats.eatsCount >= 3 && stats.eatsCount >= stats.tripsCount * 2) {
      return 'foodieSupreme';
    }
    if (stats.tripsCount >= 3 && stats.tripsCount > stats.eatsCount) {
      return 'roadWarrior';
    }
    if (stats.favoriteHour && stats.favoriteHour.count > 0 &&
        stats.favoriteHour.hour >= 18 && stats.favoriteHour.hour <= 21) {
      return 'dinnerConnoisseur';
    }
    return 'cityExplorer';
  }

  /**
   * Computes Wrapped statistics from normalized records.
   */
  function computeStats(records, options = {}) {
    if (!records || records.length === 0) return null;
    const hideAddresses = options.hideAddresses !== undefined ? Boolean(options.hideAddresses) : true;

    let totalSpent = 0;
    let eatsCount = 0;
    let tripsCount = 0;
    let eatsSpent = 0;
    let tripsSpent = 0;
    let totalDistanceKm = 0;
    let totalDurationSec = 0;
    let biggestRecord = null;

    const eatsPlaceMap = new Map();
    const tripPlaceMap = new Map();
    const eatsItemMap = new Map();
    const productMap = new Map();
    const monthlyCounts = new Array(12).fill(0);
    const monthlySpent = new Array(12).fill(0);
    const hourlyCounts = new Array(24).fill(0);
    const weekdayCounts = new Array(7).fill(0);
    const years = new Set();

    const currencies = new Set(records.map((r) => r.currencySymbol).filter(Boolean));
    const currencySymbol = currencies.has('€')
      ? '€'
      : (records.find((r) => r.currencySymbol)?.currencySymbol || '€');

    for (const r of records) {
      const amount = convertAmount(r.amount, r.currencySymbol, currencySymbol);
      totalSpent += amount;

      const key = (r.category === 'trips' && hideAddresses)
        ? (r.areaLabel || r.label || 'Uber')
        : (r.label || 'Uber');

      if (!biggestRecord || amount > biggestRecord.amount) {
        biggestRecord = {
          amount,
          category: r.category,
          label: key
        };
      }

      if (r.category === 'eats') {
        eatsCount += 1;
        eatsSpent += amount;
        const prev = eatsPlaceMap.get(key) || { name: key, count: 0, spent: 0 };
        prev.count += 1;
        prev.spent += amount;
        eatsPlaceMap.set(key, prev);

        if (Array.isArray(r.items)) {
          for (const it of r.items) {
            if (!it.name) continue;
            eatsItemMap.set(it.name, (eatsItemMap.get(it.name) || 0) + (it.qty || 1));
          }
        }
      } else {
        tripsCount += 1;
        tripsSpent += amount;
        totalDistanceKm += r.distanceKm || 0;
        totalDurationSec += r.durationSec || 0;
        const prev = tripPlaceMap.get(key) || { name: key, count: 0, spent: 0 };
        prev.count += 1;
        prev.spent += amount;
        tripPlaceMap.set(key, prev);

        if (r.productType) {
          productMap.set(r.productType, (productMap.get(r.productType) || 0) + 1);
        }
      }

      if (r.date) {
        years.add(r.date.getFullYear());
        monthlyCounts[r.date.getMonth()] += 1;
        monthlySpent[r.date.getMonth()] += amount;
        hourlyCounts[r.date.getHours()] += 1;
        weekdayCounts[r.date.getDay()] += 1;
      }
    }

    const count = records.length;
    const avgSpent = count > 0 ? totalSpent / count : 0;
    const eatsAvg = eatsCount > 0 ? eatsSpent / eatsCount : 0;
    const tripsAvg = tripsCount > 0 ? tripsSpent / tripsCount : 0;

    const topEatsPlaces = Array.from(eatsPlaceMap.values())
      .sort((a, b) => b.count - a.count || b.spent - a.spent)
      .slice(0, 5);

    const topTripPlaces = Array.from(tripPlaceMap.values())
      .sort((a, b) => b.count - a.count || b.spent - a.spent)
      .slice(0, 5);

    const topEatsItems = Array.from(eatsItemMap.entries())
      .map(([name, cnt]) => ({ name, count: cnt }))
      .sort((a, b) => b.count - a.count);

    const topProducts = Array.from(productMap.entries())
      .map(([name, cnt]) => ({ name, count: cnt }))
      .sort((a, b) => b.count - a.count);

    let topMonthIdx = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthlyCounts[i] > monthlyCounts[topMonthIdx] ||
          (monthlyCounts[i] === monthlyCounts[topMonthIdx] && monthlySpent[i] > monthlySpent[topMonthIdx])) {
        topMonthIdx = i;
      }
    }

    let favHour = 0;
    for (let h = 1; h < 24; h += 1) {
      if (hourlyCounts[h] > hourlyCounts[favHour]) favHour = h;
    }

    let favWeekday = 0;
    for (let d = 1; d < 7; d += 1) {
      if (weekdayCounts[d] > weekdayCounts[favWeekday]) favWeekday = d;
    }

    const sortedYears = Array.from(years).sort((a, b) => a - b);
    let yearLabel = 'Wrapped';
    if (sortedYears.length === 1) {
      yearLabel = String(sortedYears[0]);
    } else if (sortedYears.length > 1) {
      yearLabel = `${sortedYears[0]} – ${sortedYears[sortedYears.length - 1]}`;
    }

    const stats = {
      count,
      totalSpent,
      avgSpent,
      currencySymbol,
      eatsCount,
      tripsCount,
      eatsSpent,
      tripsSpent,
      eatsAvg,
      tripsAvg,
      totalDistanceKm,
      totalDurationSec,
      biggestRecord,
      topEatsItem: topEatsItems[0] || null,
      topProductType: topProducts[0] || null,
      topEatsPlaces,
      topTripPlaces,
      monthlyCounts,
      monthlySpent,
      topMonth: {
        index: topMonthIdx,
        count: monthlyCounts[topMonthIdx],
        spent: monthlySpent[topMonthIdx]
      },
      favWeekday: {
        index: favWeekday,
        count: weekdayCounts[favWeekday]
      },
      favoriteHour: {
        hour: favHour,
        count: hourlyCounts[favHour],
        label: `${String(favHour).padStart(2, '0')}h – ${String((favHour + 1) % 24).padStart(2, '0')}h`
      },
      yearLabel
    };

    stats.personaKey = computePersonaKey(stats);
    return stats;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let b = 0; b < 8; b += 1) {
        crc = (crc & 1) ? ((crc >>> 1) ^ 0xedb88320) : (crc >>> 1);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * Builds an uncompressed (Store-mode) ZIP archive Uint8Array from { name, bytes } entries.
   */
  function buildZipBytes(files) {
    const encoder = new TextEncoder();
    const parts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const data = file.bytes;
      const sum = crc32(data);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, sum, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      localHeader.set(nameBytes, 30);

      parts.push(localHeader, data);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, sum, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    }

    const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const allParts = [...parts, ...centralParts, eocd];
    const totalLength = allParts.reduce((acc, part) => acc + part.length, 0);
    const result = new Uint8Array(totalLength);
    let cursor = 0;
    for (const part of allParts) {
      result.set(part, cursor);
      cursor += part.length;
    }
    return result;
  }

  return {
    CURRENCY_TO_EUR,
    IGNORED_ZIP_PATTERNS,
    shouldReadZipEntry,
    detectDelimiter,
    parseCSV,
    extractJsonRecords,
    normalizeKey,
    buildNormalizedMap,
    pickField,
    parseAmount,
    parseDate,
    detectCurrencySymbol,
    isCancelledStatus,
    simplifyAddress,
    normalizeRecords,
    convertAmount,
    computePersonaKey,
    computeStats,
    crc32,
    buildZipBytes
  };
}));
