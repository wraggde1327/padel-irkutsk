import { CURRENCIES, FALLBACK_RUB_PER_UNIT } from './money.js';

export const FX_STORAGE_KEY = 'split-money-travel-fx-v1';
export const FX_TTL_MS = 6 * 60 * 60 * 1000;

const CODES = CURRENCIES.map((item) => item.code);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function defaultRates(now = new Date()) {
  return {
    perRub: { ...FALLBACK_RUB_PER_UNIT },
    fetchedAt: now.toISOString(),
    source: 'fallback',
    manual: false,
  };
}

export function mergePerRub(base, extra) {
  const out = { ...base };
  if (!isPlainObject(extra)) return out;
  for (const code of CODES) {
    const n = Number(extra[code]);
    if (Number.isFinite(n) && n > 0) out[code] = n;
  }
  out.RUB = 1;
  return out;
}

function invertMap(ratesFromRub) {
  const perRub = { RUB: 1 };
  if (!isPlainObject(ratesFromRub)) return perRub;
  for (const [code, value] of Object.entries(ratesFromRub)) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) continue;
    perRub[code] = code === 'RUB' ? 1 : 1 / n;
  }
  perRub.RUB = 1;
  return perRub;
}

async function getJson(fetchImpl, url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOpenErApi(fetchImpl = fetch) {
  const data = await getJson(fetchImpl, 'https://open.er-api.com/v6/latest/RUB');
  if (data?.result && data.result !== 'success') throw new Error('er-api fail');
  return { perRub: invertMap(data.rates), source: 'open.er-api.com' };
}

export async function fetchCbr(fetchImpl = fetch) {
  const data = await getJson(fetchImpl, 'https://www.cbr-xml-daily.ru/daily_json.js');
  const perRub = { RUB: 1 };
  for (const item of Object.values(data.Valute || {})) {
    const code = item.CharCode;
    const nominal = Number(item.Nominal) || 1;
    const value = Number(item.Value);
    if (!code || !Number.isFinite(value) || value <= 0) continue;
    perRub[code] = value / nominal;
  }
  return { perRub, source: 'cbr-xml-daily.ru' };
}

export async function fetchFrankfurter(fetchImpl = fetch) {
  const data = await getJson(fetchImpl, 'https://api.frankfurter.app/latest?from=RUB');
  return { perRub: invertMap(data.rates), source: 'api.frankfurter.app' };
}

export async function fetchRates({ fetchImpl = fetch, now = new Date() } = {}) {
  const sources = [fetchOpenErApi, fetchCbr, fetchFrankfurter];
  let perRub = { ...FALLBACK_RUB_PER_UNIT };
  const used = [];
  const errors = [];
  for (const fn of sources) {
    try {
      const part = await fn(fetchImpl);
      perRub = mergePerRub(perRub, part.perRub);
      used.push(part.source);
    } catch (err) {
      errors.push(`${fn.name}: ${err?.message || err}`);
    }
  }
  return {
    perRub,
    fetchedAt: now.toISOString(),
    source: used.length ? used.join(' + ') : 'fallback',
    manual: false,
    errors,
  };
}

export function loadCachedRates(storage = globalThis.localStorage, now = new Date()) {
  try {
    const raw = storage?.getItem(FX_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!isPlainObject(data) || !isPlainObject(data.perRub)) return null;
    const fetchedAt = Date.parse(data.fetchedAt || '') || 0;
    const stale = !fetchedAt || now.getTime() - fetchedAt > FX_TTL_MS;
    return {
      perRub: mergePerRub(FALLBACK_RUB_PER_UNIT, data.perRub),
      fetchedAt: data.fetchedAt || now.toISOString(),
      source: data.source || 'cache',
      manual: false,
      stale,
    };
  } catch {
    return null;
  }
}

export function saveCachedRates(rates, storage = globalThis.localStorage) {
  if (!rates) return;
  storage?.setItem(
    FX_STORAGE_KEY,
    JSON.stringify({
      perRub: rates.perRub,
      fetchedAt: rates.fetchedAt,
      source: rates.source,
    }),
  );
}

export async function loadRates({ fetchImpl = fetch, storage = globalThis.localStorage, now = new Date(), force = false } = {}) {
  const cached = loadCachedRates(storage, now);
  if (cached && !cached.stale && !force) return cached;
  try {
    const fresh = await fetchRates({ fetchImpl, now });
    if (fresh.source !== 'fallback') saveCachedRates(fresh, storage);
    return fresh;
  } catch {
    return cached || defaultRates(now);
  }
}

export function formatRateLine(perRub, codes = ['THB', 'USD', 'EUR'], asOf) {
  const parts = (codes || []).map((code) => {
    const rate = perRub?.[code];
    if (!rate) return null;
    return `1 ${code} = ${Number(rate).toLocaleString('ru-RU', { maximumFractionDigits: 4 }).replace(/\u00a0/g, ' ')} ₽`;
  }).filter(Boolean);
  const date = asOf
    ? new Date(asOf).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
    : '';
  return { date, parts, text: [date && `Курс на ${date}`, parts.join(' · ')].filter(Boolean).join(': ') };
}
