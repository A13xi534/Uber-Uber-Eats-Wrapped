'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Core = require('../assets/core.js');

test('parseCSV handles quotes, commas inside quotes, escaped quotes, semicolons, and BOM', () => {
  const bomComma = '\uFEFFName,Amount,Note\n"Burger ""Classic""",12.50,"Extra, sauce"';
  const rows1 = Core.parseCSV(bomComma);
  assert.equal(rows1.length, 1);
  assert.equal(rows1[0].Name, 'Burger "Classic"');
  assert.equal(rows1[0].Amount, '12.50');
  assert.equal(rows1[0].Note, 'Extra, sauce');

  const semicolonCsv = 'Restaurant;Prix;Statut\nPokawa;18,90 €;Completed';
  const rows2 = Core.parseCSV(semicolonCsv);
  assert.equal(rows2.length, 1);
  assert.equal(rows2[0].Restaurant, 'Pokawa');
  assert.equal(rows2[0].Prix, '18,90 €');
});

test('parseDate supports ISO, Safari-safe YYYY-MM-DD HH:mm:ss, and DD/MM/YYYY HH:mm', () => {
  const iso = Core.parseDate('2025-05-14T20:22:00Z');
  assert.ok(iso instanceof Date);
  assert.equal(iso.getUTCFullYear(), 2025);

  const spaceIso = Core.parseDate('2026-12-03 17:36:42');
  assert.ok(spaceIso instanceof Date);
  assert.equal(spaceIso.getFullYear(), 2026);
  assert.equal(spaceIso.getMonth(), 11);
  assert.equal(spaceIso.getDate(), 3);
  assert.equal(spaceIso.getHours(), 17);
  assert.equal(spaceIso.getMinutes(), 36);

  const frDate = Core.parseDate('06/04/2024 21:52');
  assert.ok(frDate instanceof Date);
  assert.equal(frDate.getFullYear(), 2024);
  assert.equal(frDate.getMonth(), 3);
  assert.equal(frDate.getDate(), 6);
  assert.equal(frDate.getHours(), 21);
  assert.equal(frDate.getMinutes(), 52);

  assert.equal(Core.parseDate(''), null);
});

test('parseAmount handles EU, US, numeric, and invalid values', () => {
  assert.equal(Core.parseAmount('22,49 €'), 22.49);
  assert.equal(Core.parseAmount('$1,234.56'), 1234.56);
  assert.equal(Core.parseAmount(18.4), 18.4);
  assert.equal(Core.parseAmount('abc'), null);
  assert.equal(Core.parseAmount(''), null);
});

test('simplifyAddress strips street numbers/names and keeps city/area or airport', () => {
  assert.equal(
    Core.simplifyAddress('90B Rue Denis Papin, 92700 Colombes, France', 'Paris'),
    'Colombes'
  );
  assert.equal(
    Core.simplifyAddress('Aéroport Charles-de-Gaulle T2', 'Paris'),
    'Aéroport Charles-de-Gaulle T2'
  );
  assert.equal(Core.simplifyAddress('', 'Lyon'), 'Lyon');
});

test('normalizeRecords deduplicates Eats Order_UUID, filters cancelled rows, and converts trip miles', () => {
  const rawEats = [
    {
      Order_UUID: 'uuid-1',
      Restaurant_Name: 'Big Fernand',
      Request_Time_Local: '2025-05-10 20:15:00',
      Order_Status: 'completed',
      Order_Price: '28.50',
      Currency: 'EUR',
      Item_Name: 'Burger',
      Item_quantity: '1'
    },
    {
      Order_UUID: 'uuid-1',
      Restaurant_Name: 'Big Fernand',
      Request_Time_Local: '2025-05-10 20:15:00',
      Order_Status: 'completed',
      Order_Price: '28.50',
      Currency: 'EUR',
      Item_Name: 'Frites',
      Item_quantity: '2'
    },
    {
      Order_UUID: 'uuid-2',
      Restaurant_Name: 'Cancelled Place',
      Request_Time_Local: '2025-05-11 20:00:00',
      Order_Status: 'cancelled',
      Order_Price: '15.00',
      Currency: 'EUR'
    }
  ];

  const eatsNorm = Core.normalizeRecords(rawEats, 'eats_order_details-0.csv');
  assert.equal(eatsNorm.length, 1);
  assert.equal(eatsNorm[0].amount, 28.5);
  assert.equal(eatsNorm[0].items.length, 2);

  const rawTrips = [
    {
      request_timestamp_local: '2025-05-12 23:30:00',
      status: 'completed',
      is_completed: 'true',
      destination_string: '12 Rue de Rivoli, 75001 Paris, France',
      city_name: 'Paris',
      product_type_name: 'UberX Share',
      original_fare_local: '16.00',
      currency_code: 'EUR',
      trip_distance_miles: '10',
      trip_duration_seconds: '1200'
    },
    {
      request_timestamp_local: '2025-05-13 10:00:00',
      status: 'rider_canceled',
      is_completed: 'false',
      destination_string: 'Gare du Nord',
      original_fare_local: '0',
      currency_code: 'EUR'
    }
  ];

  const tripsNorm = Core.normalizeRecords(rawTrips, 'rider_lifetime_trips-0.csv');
  assert.equal(tripsNorm.length, 1);
  assert.ok(Math.abs(tripsNorm[0].distanceKm - 16.0934) < 0.001);
  assert.equal(tripsNorm[0].durationSec, 1200);
  assert.equal(tripsNorm[0].areaLabel, 'Paris');
  assert.equal(tripsNorm[0].productType, 'UberX Share');
});

test('computeStats converts mixed currencies, separates Eats/Trips, respects hideAddresses, and assigns personaKey', () => {
  const records = Core.normalizeRecords([
    {
      Order_UUID: 'e1',
      Restaurant_Name: 'Pokawa',
      Request_Time_Local: '2025-06-06 23:10:00',
      Order_Status: 'completed',
      Order_Price: '20.00',
      Currency: 'EUR',
      Item_Name: 'Poke Bowl',
      Item_quantity: '2'
    },
    {
      Order_UUID: 'e2',
      Restaurant_Name: 'Pokawa',
      Request_Time_Local: '2025-06-13 23:20:00',
      Order_Status: 'completed',
      Order_Price: '100.00',
      Currency: 'PLN',
      Item_Name: 'Poke Bowl',
      Item_quantity: '1'
    }
  ], 'eats.csv').concat(Core.normalizeRecords([
    {
      request_timestamp_local: '2025-06-14 23:45:00',
      status: 'completed',
      is_completed: 'true',
      destination_string: '90B Rue Denis Papin, 92700 Colombes, France',
      city_name: 'Paris',
      product_type_name: 'UberX',
      original_fare_local: '10.00',
      currency_code: 'USD',
      trip_distance_miles: '5',
      trip_duration_seconds: '600'
    }
  ], 'trips.csv'));

  const maskedStats = Core.computeStats(records, { hideAddresses: true });
  assert.equal(maskedStats.currencySymbol, '€');
  // 20 EUR + (100 * 0.233 = 23.3 EUR) + (10 * 0.92 = 9.2 EUR) = 52.5 EUR
  assert.ok(Math.abs(maskedStats.totalSpent - 52.5) < 0.001);
  assert.equal(maskedStats.topEatsPlaces[0].name, 'Pokawa');
  assert.equal(maskedStats.topEatsItem.name, 'Poke Bowl');
  assert.equal(maskedStats.topEatsItem.count, 3);
  assert.equal(maskedStats.topTripPlaces[0].name, 'Colombes');
  assert.equal(maskedStats.topProductType.name, 'UberX');
  assert.equal(maskedStats.favoriteHour.hour, 23);
  assert.equal(maskedStats.personaKey, 'nightOwl');

  const unmaskedStats = Core.computeStats(records, { hideAddresses: false });
  assert.equal(unmaskedStats.topTripPlaces[0].name, '90B Rue Denis Papin, 92700 Colombes, France');
});

test('buildZipBytes produces valid Store-mode ZIP header and EOCD entry count', () => {
  const bytes = Core.buildZipBytes([
    { name: 'hello.txt', bytes: new TextEncoder().encode('Hello Wrapped!') },
    { name: 'card.bin', bytes: new Uint8Array([1, 2, 3, 4]) }
  ]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});

test('end-to-end sample-data files parse and compute separated stats cleanly', () => {
  const eatsCsv = fs.readFileSync(path.join(__dirname, '..', 'sample-data', 'sample_eats.csv'), 'utf8');
  const tripsJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sample-data', 'sample_trips.json'), 'utf8'));

  const eatsRecords = Core.normalizeRecords(Core.parseCSV(eatsCsv), 'sample_eats.csv');
  const tripsRecords = Core.normalizeRecords(Core.extractJsonRecords(tripsJson), 'sample_trips.json');
  const stats = Core.computeStats(eatsRecords.concat(tripsRecords), { hideAddresses: true });

  assert.ok(stats);
  assert.equal(stats.eatsCount, 26); // 27 rows in sample_eats.csv minus 1 cancelled row
  assert.equal(stats.tripsCount, 11); // 12 items in sample_trips.json minus 1 CANCELED row
  assert.equal(stats.count, 37);
  assert.equal(stats.topEatsPlaces[0].name, 'Big Fernand - Opéra');
  assert.ok(stats.totalDistanceKm > 0);
  assert.ok(stats.personaKey);
});
