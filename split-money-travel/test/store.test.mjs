import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildExportPayload, exportFileName, parseImportJson } from '../js/backup.js';
import {
  applyImport,
  emptyStore,
  loadState,
  newTrip,
  STORAGE_KEY,
  addMember,
  addOperation,
} from '../js/state.js';
import { OP } from '../js/calc.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('export filename slug', () => {
  const name = exportFileName('Пхукет 2026', new Date('2026-12-12T10:00:00Z'));
  assert.match(name, /^split-money-пхукет-2026-\d{4}-\d{2}-\d{2}\.json$/);
});

test('parseImport accepts payload and raw trip', () => {
  const v1 = parseImportJson(
    JSON.stringify({
      app: 'split-money-travel',
      version: 1,
      trips: [{ name: 'А', members: [{ id: 'm1', name: 'Никита' }], operations: [] }],
    }),
  );
  assert.equal(v1.length, 1);
  const raw = parseImportJson(JSON.stringify({ name: 'Б', members: [{ id: 'm1', name: 'Оля' }] }));
  assert.equal(raw[0].name, 'Б');
});

test('parseImport rejects garbage and foreign app', () => {
  assert.throws(() => parseImportJson('not-json'), /не JSON/i);
  assert.throws(
    () => parseImportJson(JSON.stringify({ app: 'other', trips: [] })),
    /не файл Split Money Travel/i,
  );
  assert.throws(() => parseImportJson(JSON.stringify({ app: 'split-money-travel', trips: [] })), /нет поездок/i);
});

test('import add never overwrites; replace-all is explicit', () => {
  const store = emptyStore();
  const first = newTrip(store, { name: 'Старая' });
  first.members = [{ id: 'm1', name: 'Анна' }];
  const incoming = [{ name: 'Новая', members: [{ id: 'm1', name: 'Боря' }] }];
  const added = applyImport(store, incoming, 'add');
  assert.equal(added.added, 1);
  assert.equal(store.trips.length, 2);
  assert.equal(store.trips[0].name, 'Старая');
  const replaced = applyImport(store, incoming, 'replace-all');
  assert.equal(store.trips.length, 1);
  assert.equal(store.trips[0].name, 'Новая');
  assert.notEqual(store.trips[0].id, first.id);
});

test('loadState migrates empty and roundtrips a trip', () => {
  const storage = memoryStorage();
  assert.equal(loadState(storage).trips.length, 0);
  const store = emptyStore();
  const trip = newTrip(store, { name: 'Пхукет 2026', baseCurrency: 'RUB', localCurrency: 'THB' });
  addMember(trip, 'Никита');
  addOperation(trip, { type: OP.TOPUP, amountMinor: 1000, currency: 'RUB' });
  storage.setItem(STORAGE_KEY, JSON.stringify(store));
  const loaded = loadState(storage);
  assert.equal(loaded.trips[0].name, 'Пхукет 2026');
  assert.equal(loaded.trips[0].members[0].name, 'Никита');
  assert.equal(loaded.trips[0].operations[0].type, OP.TOPUP);
  const payload = buildExportPayload(loaded.trips);
  assert.equal(payload.app, 'split-money-travel');
});
