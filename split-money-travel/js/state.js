import { defaultRates } from './currency.js';
import { DEFAULT_FX_SPREAD_PERCENT, FALLBACK_RUB_PER_UNIT, normalizeCycleExtras } from './money.js';
import { OP } from './calc.js';

export const STORAGE_KEY = 'split-money-travel-v1';
export const STORE_VERSION = 1;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function nowIso(now = new Date()) {
  return now.toISOString();
}

export function emptyUi() {
  return {
    screen: 'home',
    activeId: null,
    tab: 'home',
    toast: '',
    sheet: null,
    historyOpenId: null,
    expensesOpen: true,
    membersOpen: false,
    resultsCatsMine: false,
    displayCurrency: null,
    ccyMenu: null,
    confirmDeleteId: null,
    importAsk: null,
    exportCopy: null,
    backupOpen: false,
    ratesOpen: false,
    createDraft: null,
    ratesStatus: '',
  };
}

export function emptyTrip() {
  return {
    id: 'trip1',
    name: '',
    startDate: '',
    endDate: '',
    baseCurrency: 'RUB',
    localCurrency: 'THB',
    fxSpreadPercent: DEFAULT_FX_SPREAD_PERCENT,
    cycleExtraCodes: [],
    members: [],
    meId: null,
    links: [],
    operations: [],
    rates: defaultRates(),
    nextMemberNum: 1,
    nextOpNum: 1,
    nextLinkNum: 1,
    createdAt: '',
    updatedAt: '',
  };
}

export function emptyStore() {
  return {
    version: STORE_VERSION,
    trips: [],
    nextTripNum: 1,
    ui: emptyUi(),
  };
}

export function normalizeMember(raw, fallbackId) {
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : fallbackId,
    name: typeof raw?.name === 'string' ? raw.name.trim() : '',
  };
}

export function normalizeLink(raw, fallbackId) {
  const memberIds = Array.isArray(raw?.memberIds) ? raw.memberIds.filter((id) => typeof id === 'string') : [];
  const kind = raw?.kind === 'family' ? 'family' : 'couple';
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : fallbackId,
    kind,
    memberIds,
  };
}

export function normalizeOp(raw, fallbackId) {
  const type = [OP.EXPENSE, OP.TOPUP, OP.LOAN, OP.SETTLEMENT].includes(raw?.type) ? raw.type : OP.EXPENSE;
  const splits = Array.isArray(raw?.splits)
    ? raw.splits
        .filter((row) => row && typeof row.memberId === 'string')
        .map((row) => ({ memberId: row.memberId, amountMinor: Math.round(Number(row.amountMinor) || 0) }))
    : [];
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : fallbackId,
    type,
    createdAt: typeof raw?.createdAt === 'string' ? raw.createdAt : '',
    amountMinor: Math.round(Number(raw?.amountMinor) || 0),
    currency: typeof raw?.currency === 'string' && raw.currency ? raw.currency : 'RUB',
    description: typeof raw?.description === 'string' ? raw.description : '',
    category: typeof raw?.category === 'string' ? raw.category : 'other',
    account: raw?.account === 'personal' ? 'personal' : 'shared',
    forSelf: Boolean(raw?.forSelf),
    payerId: typeof raw?.payerId === 'string' ? raw.payerId : Array.isArray(raw?.payerIds) ? raw.payerIds[0] || null : null,
    payerIds: Array.isArray(raw?.payerIds)
      ? raw.payerIds.filter((id) => typeof id === 'string' && id)
      : typeof raw?.payerId === 'string' && raw.payerId
        ? [raw.payerId]
        : [],
    splits,
    paidShares: Array.isArray(raw?.paidShares)
      ? raw.paidShares
          .filter((row) => row && typeof row.memberId === 'string' && row.memberId)
          .map((row) => ({ memberId: row.memberId, amountMinor: Math.round(Number(row.amountMinor) || 0) }))
      : [],
    coverShares: Array.isArray(raw?.coverShares)
      ? raw.coverShares
          .filter((row) => row && typeof row.memberId === 'string' && row.memberId)
          .map((row) => ({ memberId: row.memberId, amountMinor: Math.round(Number(row.amountMinor) || 0) }))
      : [],
    contributorIds: Array.isArray(raw?.contributorIds) ? raw.contributorIds.filter((id) => typeof id === 'string') : [],
    fromId: typeof raw?.fromId === 'string' ? raw.fromId : null,
    toId: typeof raw?.toId === 'string' ? raw.toId : null,
    fixedBaseMinor: (() => {
      if (raw?.fixedBaseMinor == null || raw.fixedBaseMinor === '') return null;
      const n = Math.round(Number(raw.fixedBaseMinor));
      return Number.isFinite(n) ? n : null;
    })(),
  };
}

export function normalizeTrip(raw, fallbackId = 'trip1') {
  const base = emptyTrip();
  const members = Array.isArray(raw?.members)
    ? raw.members.map((item, i) => normalizeMember(item, `m${i + 1}`)).filter((m) => m.name)
    : [];
  const operations = Array.isArray(raw?.operations)
    ? raw.operations.map((item, i) => normalizeOp(item, `op${i + 1}`))
    : [];
  const links = Array.isArray(raw?.links)
    ? raw.links.map((item, i) => normalizeLink(item, `l${i + 1}`)).filter((l) => l.memberIds.length >= 2)
    : [];
  const ratesRaw = isPlainObject(raw?.rates) ? raw.rates : {};
  const perRub = { ...FALLBACK_RUB_PER_UNIT, ...(isPlainObject(ratesRaw.perRub) ? ratesRaw.perRub : {}) };
  perRub.RUB = 1;
  const maxMember = members.reduce((n, m) => {
    const found = /^m(\d+)$/.exec(m.id);
    return found ? Math.max(n, Number(found[1])) : n;
  }, 0);
  const maxOp = operations.reduce((n, op) => {
    const found = /^op(\d+)$/.exec(op.id);
    return found ? Math.max(n, Number(found[1])) : n;
  }, 0);
  const maxLink = links.reduce((n, l) => {
    const found = /^l(\d+)$/.exec(l.id);
    return found ? Math.max(n, Number(found[1])) : n;
  }, 0);
  return {
    ...base,
    id: typeof raw?.id === 'string' && raw.id ? raw.id : fallbackId,
    name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Поездка',
    startDate: typeof raw?.startDate === 'string' ? raw.startDate : '',
    endDate: typeof raw?.endDate === 'string' ? raw.endDate : '',
    baseCurrency: typeof raw?.baseCurrency === 'string' ? raw.baseCurrency : 'RUB',
    localCurrency: typeof raw?.localCurrency === 'string' ? raw.localCurrency : 'THB',
    fxSpreadPercent: (() => {
      const n = Number(raw?.fxSpreadPercent);
      if (!Number.isFinite(n)) return DEFAULT_FX_SPREAD_PERCENT;
      return Math.min(20, Math.max(0, n));
    })(),
    cycleExtraCodes: normalizeCycleExtras(raw?.cycleExtraCodes),
    members,
    meId: typeof raw?.meId === 'string' && members.some((m) => m.id === raw.meId) ? raw.meId : members[0]?.id || null,
    links,
    operations,
    rates: {
      perRub,
      fetchedAt: typeof ratesRaw.fetchedAt === 'string' ? ratesRaw.fetchedAt : '',
      source: typeof ratesRaw.source === 'string' ? ratesRaw.source : 'fallback',
      manual: ratesRaw.manual === true,
    },
    nextMemberNum: Math.max(Number(raw?.nextMemberNum) || 1, maxMember + 1),
    nextOpNum: Math.max(Number(raw?.nextOpNum) || 1, maxOp + 1),
    nextLinkNum: Math.max(Number(raw?.nextLinkNum) || 1, maxLink + 1),
    createdAt: typeof raw?.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

export function migrate(raw) {
  const base = emptyStore();
  if (!raw || typeof raw !== 'object') return base;
  if (Array.isArray(raw.trips) || raw.version === STORE_VERSION) {
    const trips = (raw.trips || []).map((item, i) => normalizeTrip(item, `trip${i + 1}`));
    const ui = { ...base.ui, ...(raw.ui || {}) };
    ui.toast = '';
    ui.sheet = null;
    ui.importAsk = null;
    ui.exportCopy = null;
    ui.backupOpen = false;
    ui.ratesOpen = false;
    ui.historyOpenId = null;
    ui.confirmDeleteId = null;
    ui.createDraft = ui.createDraft && isPlainObject(ui.createDraft) ? ui.createDraft : null;
    if (!['home', 'create', 'trip'].includes(ui.screen)) {
      ui.screen = ui.activeId ? 'trip' : 'home';
    }
    if (!['home', 'accounts', 'results'].includes(ui.tab)) ui.tab = 'home';
    if (ui.screen === 'trip' && !trips.some((t) => t.id === ui.activeId)) {
      ui.screen = 'home';
      ui.activeId = null;
    }
    const maxNum = trips.reduce((n, t) => {
      const m = /^trip(\d+)$/.exec(t.id);
      return m ? Math.max(n, Number(m[1])) : n;
    }, 0);
    return {
      version: STORE_VERSION,
      trips,
      nextTripNum: Math.max(Number(raw.nextTripNum) || 1, maxNum + 1),
      ui,
    };
  }
  return base;
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    return migrate(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  const copy = structuredClone(state);
  if (copy.ui) {
    copy.ui.toast = '';
    copy.ui.importAsk = null;
    copy.ui.exportCopy = null;
    copy.ui.backupOpen = false;
    copy.ui.ratesOpen = false;
    copy.ui.sheet = null;
    copy.ui.ccyMenu = null;
    copy.ui.historyOpenId = null;
    copy.ui.confirmDeleteId = null;
    copy.ui.ratesStatus = '';
  }
  storage?.setItem(STORAGE_KEY, JSON.stringify(copy));
}

export function clearState(storage = globalThis.localStorage) {
  storage?.removeItem(STORAGE_KEY);
  return emptyStore();
}

export function activeTrip(store) {
  if (!store?.ui?.activeId) return null;
  return store.trips.find((t) => t.id === store.ui.activeId) || null;
}

export function touchTrip(trip, now = new Date()) {
  trip.updatedAt = nowIso(now);
  return trip;
}

export function newTrip(store, fields = {}, now = new Date()) {
  const id = `trip${store.nextTripNum++}`;
  const trip = {
    ...emptyTrip(),
    id,
    name: (fields.name && String(fields.name).trim()) || 'Поездка',
    startDate: fields.startDate || '',
    endDate: fields.endDate || '',
    baseCurrency: fields.baseCurrency || 'RUB',
    localCurrency: fields.localCurrency || 'THB',
    fxSpreadPercent: Number.isFinite(Number(fields.fxSpreadPercent))
      ? Number(fields.fxSpreadPercent)
      : DEFAULT_FX_SPREAD_PERCENT,
    cycleExtraCodes: normalizeCycleExtras(fields.cycleExtraCodes),
    members: Array.isArray(fields.members) ? fields.members : [],
    meId: typeof fields.meId === 'string' ? fields.meId : null,
    rates: fields.rates || defaultRates(now),
    createdAt: nowIso(now),
    updatedAt: nowIso(now),
  };
  if (trip.members.length) {
    const max = trip.members.reduce((n, m) => {
      const found = /^m(\d+)$/.exec(m.id || '');
      return found ? Math.max(n, Number(found[1])) : n;
    }, 0);
    trip.nextMemberNum = Math.max(trip.nextMemberNum, max + 1);
    if (!trip.meId || !trip.members.some((m) => m.id === trip.meId)) trip.meId = trip.members[0].id;
  }
  store.trips.push(trip);
  return trip;
}

export function addMember(trip, name, now = new Date()) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const member = { id: `m${trip.nextMemberNum++}`, name: trimmed };
  trip.members.push(member);
  touchTrip(trip, now);
  return member;
}

export function addLink(trip, memberIds, kind = 'couple', now = new Date()) {
  const ids = [...new Set((memberIds || []).filter(Boolean))];
  if (ids.length < 2) return null;
  trip.links = (trip.links || []).filter((link) => !link.memberIds.some((id) => ids.includes(id)));
  const link = { id: `l${trip.nextLinkNum++}`, kind: kind === 'family' ? 'family' : 'couple', memberIds: ids };
  trip.links.push(link);
  touchTrip(trip, now);
  return link;
}

export function addOperation(trip, raw, now = new Date()) {
  const op = normalizeOp({ ...raw, id: `op${trip.nextOpNum++}`, createdAt: raw.createdAt || nowIso(now) }, `op${trip.nextOpNum}`);
  trip.operations.push(op);
  touchTrip(trip, now);
  return op;
}

export function updateOperation(trip, opId, patch, now = new Date()) {
  const index = trip.operations.findIndex((op) => op.id === opId);
  if (index < 0) return null;
  trip.operations[index] = normalizeOp({ ...trip.operations[index], ...patch, id: opId }, opId);
  touchTrip(trip, now);
  return trip.operations[index];
}

export function removeOperation(trip, opId, now = new Date()) {
  const before = trip.operations.length;
  trip.operations = trip.operations.filter((op) => op.id !== opId);
  if (trip.operations.length === before) return false;
  touchTrip(trip, now);
  return true;
}

export function cloneImportedTrips(store, imported, now = new Date()) {
  return imported.map((raw) => {
    const id = `trip${store.nextTripNum++}`;
    const trip = normalizeTrip(raw, id);
    trip.id = id;
    trip.createdAt = trip.createdAt || nowIso(now);
    trip.updatedAt = nowIso(now);
    return trip;
  });
}

export function applyImport(store, imported, mode, now = new Date()) {
  const list = Array.isArray(imported) ? imported : [];
  if (!list.length) throw new Error('В файле нет поездок.');
  if (mode === 'add') {
    const added = cloneImportedTrips(store, list, now);
    store.trips.push(...added);
    return { added: added.length, replaced: 0 };
  }
  if (mode === 'replace-all') {
    store.trips = [];
    store.ui.activeId = null;
    store.ui.screen = 'home';
    const added = cloneImportedTrips(store, list, now);
    store.trips = added;
    return { added: added.length, replaced: 1 };
  }
  if (mode === 'replace-one') {
    const current = activeTrip(store);
    if (!current) throw new Error('Нет открытой поездки для замены.');
    const next = normalizeTrip(list[0], current.id);
    next.id = current.id;
    next.createdAt = current.createdAt || nowIso(now);
    next.updatedAt = nowIso(now);
    const index = store.trips.findIndex((t) => t.id === current.id);
    store.trips[index] = next;
    return { added: 0, replaced: 1 };
  }
  throw new Error('Нужно выбрать: добавить или заменить.');
}

export function memberUsed(trip, memberId) {
  if ((trip.operations || []).some((op) => {
    if (op.payerId === memberId || (op.payerIds || []).includes(memberId) || op.fromId === memberId || op.toId === memberId) return true;
    if ((op.contributorIds || []).includes(memberId)) return true;
    if ((op.splits || []).some((row) => row.memberId === memberId)) return true;
    if ((op.paidShares || []).some((row) => row.memberId === memberId)) return true;
    if ((op.coverShares || []).some((row) => row.memberId === memberId)) return true;
    return false;
  })) return true;
  return false;
}
