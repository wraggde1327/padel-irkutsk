import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaultRates,
  fetchRates,
  FX_STORAGE_KEY,
  loadCachedRates,
  loadRates,
  mergePerRub,
  saveCachedRates,
} from '../js/currency.js';
import { convertMinor, FALLBACK_RUB_PER_UNIT } from '../js/money.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function jsonResponse(data) {
  return {
    ok: true,
    json: async () => data,
  };
}

test('mergePerRub keeps RUB=1 and ignores junk', () => {
  const merged = mergePerRub({ RUB: 1, THB: 2 }, { THB: 2.6, USD: 80, BAD: -1, RUB: 9 });
  assert.equal(merged.RUB, 1);
  assert.equal(merged.THB, 2.6);
  assert.equal(merged.USD, 80);
  assert.equal(merged.BAD, undefined);
});

test('fetchRates: er-api success, invert RUB→XXX', async () => {
  const fetchImpl = async (url) => {
    if (String(url).includes('open.er-api.com')) {
      return jsonResponse({ result: 'success', rates: { USD: 0.0125, THB: 1 / 2.6, EUR: 0.011 } });
    }
    throw new Error('offline');
  };
  const rates = await fetchRates({ fetchImpl, now: new Date('2026-12-12T00:00:00Z') });
  assert.match(rates.source, /open.er-api.com/);
  assert.ok(Math.abs(rates.perRub.THB - 2.6) < 1e-9);
  assert.ok(Math.abs(rates.perRub.USD - 80) < 1e-9);
  assert.equal(convertMinor(10000, 'USD', 'RUB', rates.perRub), 800000);
});

test('fetchRates falls back to CBR then Frankfurter', async () => {
  const fetchImpl = async (url) => {
    if (String(url).includes('cbr-xml-daily')) {
      return jsonResponse({
        Valute: {
          USD: { CharCode: 'USD', Nominal: 1, Value: 90 },
          THB: { CharCode: 'THB', Nominal: 100, Value: 260 },
        },
      });
    }
    if (String(url).includes('frankfurter')) {
      return jsonResponse({ rates: { EUR: 0.01 } });
    }
    throw new Error('no er-api');
  };
  const rates = await fetchRates({ fetchImpl });
  assert.equal(rates.perRub.USD, 90);
  assert.equal(rates.perRub.THB, 2.6);
  assert.ok(Math.abs(rates.perRub.EUR - 100) < 1e-9);
  assert.match(rates.source, /cbr/);
});

test('loadRates uses cache when fresh', async () => {
  const storage = memoryStorage();
  saveCachedRates({ perRub: { ...FALLBACK_RUB_PER_UNIT, USD: 70 }, fetchedAt: new Date().toISOString(), source: 'cache' }, storage);
  const cached = loadCachedRates(storage, new Date());
  assert.equal(cached.stale, false);
  assert.equal(cached.perRub.USD, 70);
  const loaded = await loadRates({
    storage,
    fetchImpl: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.equal(loaded.perRub.USD, 70);
});

test('defaultRates include popular travel currencies', () => {
  const r = defaultRates();
  for (const code of ['RUB', 'USD', 'EUR', 'THB', 'TRY', 'AED', 'CNY', 'VND']) {
    assert.ok(r.perRub[code] > 0, code);
  }
});

test('FX_STORAGE_KEY is stable', () => {
  assert.equal(FX_STORAGE_KEY, 'split-money-travel-fx-v1');
});
