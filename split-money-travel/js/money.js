/** Деньги — целые минорные единицы (копейки / центы). 1 единица валюты = 100 минор. */

export const RATE_SCALE = 1_000_000;

export const CURRENCIES = [
  { code: 'RUB', symbol: '₽', name: 'Российский рубль' },
  { code: 'THB', symbol: '฿', name: 'Тайский бат' },
  { code: 'USD', symbol: '$', name: 'Доллар США' },
  { code: 'EUR', symbol: '€', name: 'Евро' },
  { code: 'TRY', symbol: '₺', name: 'Турецкая лира' },
  { code: 'AED', symbol: 'AED', name: 'Дирхам ОАЭ' },
  { code: 'CNY', symbol: '元', name: 'Юань' },
  { code: 'VND', symbol: '₫', name: 'Донг' },
  { code: 'GBP', symbol: '£', name: 'Фунт стерлингов' },
  { code: 'JPY', symbol: '¥', name: 'Иена' },
  { code: 'KZT', symbol: '₸', name: 'Тенге' },
  { code: 'GEL', symbol: '₾', name: 'Лари' },
  { code: 'AMD', symbol: '֏', name: 'Драм' },
  { code: 'UZS', symbol: 'сўм', name: 'Сум' },
  { code: 'KRW', symbol: '₩', name: 'Вона' },
  { code: 'CHF', symbol: 'CHF', name: 'Франк' },
];

export const QUICK_CURRENCIES = ['THB', 'RUB', 'USD', 'EUR'];
export const POPULAR_CURRENCIES = ['RUB', 'THB', 'USD', 'EUR', 'TRY', 'AED', 'CNY', 'VND', 'GBP', 'JPY', 'KZT', 'GEL'];
export const DEFAULT_FX_SPREAD_PERCENT = 3;
export const FX_SPREAD_PRESETS = [0, 2, 3, 5];

function uniqueCodes(codes) {
  const out = [];
  for (const code of codes || []) {
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

/** Всегда в цикле: своя валюта и валюта поездки, без повторов. */
export function lockedCycleCodes(homeCode, tripCode) {
  return uniqueCodes([homeCode, tripCode]);
}

export function normalizeCycleExtras(raw) {
  const allowed = new Set(CURRENCIES.map((item) => item.code));
  if (!Array.isArray(raw)) return [];
  return uniqueCodes(raw.filter((code) => typeof code === 'string' && allowed.has(code)));
}

export function displayCycle(homeCode, tripCode, extraCodes = []) {
  const locked = lockedCycleCodes(homeCode, tripCode);
  const extras = normalizeCycleExtras(extraCodes).filter((code) => !locked.includes(code));
  return [...locked, ...extras];
}

/** Тот же список, что displayCycle — шторки и переключатели отображения. */
export function quickCurrencyOrder(homeCode, tripCode, extraCodes = []) {
  return displayCycle(homeCode, tripCode, extraCodes);
}

/** Список выбора в шторке: цикл плюс текущая валюта операции, если её уже нет в списке. */
export function currencyPickerCodes(homeCode, tripCode, extraCodes = [], currentCode) {
  return uniqueCodes([...displayCycle(homeCode, tripCode, extraCodes), currentCode]);
}

export function extraCycleOptions(homeCode, tripCode) {
  const locked = new Set(lockedCycleCodes(homeCode, tripCode));
  return CURRENCIES.map((item) => item.code).filter((code) => !locked.has(code));
}

export function nextDisplayCurrency(current, cycle) {
  const list = Array.isArray(cycle) && cycle.length ? cycle : ['RUB'];
  const i = list.indexOf(current);
  return list[(i < 0 ? 0 : i + 1) % list.length];
}

/**
 * Крупно — выбранная валюта цикла.
 * Серым снизу: валюта поездки; если уже она (или другая) — наша валюта вниз.
 */
export function secondaryDisplayCurrency(primary, homeCode, tripCode) {
  if (!primary) return tripCode && tripCode !== homeCode ? tripCode : homeCode || null;
  if (primary === homeCode) return tripCode && tripCode !== primary ? tripCode : null;
  if (homeCode && homeCode !== primary) return homeCode;
  return tripCode && tripCode !== primary ? tripCode : null;
}

export function tripSpreadPercent(trip) {
  const n = Number(trip?.fxSpreadPercent);
  if (!Number.isFinite(n)) return DEFAULT_FX_SPREAD_PERCENT;
  return Math.min(20, Math.max(0, n));
}

/** Рабочий курс: ЦБ × (1 + запас). Кому должны — не уходят в минус на комиссии. */
export function ratesWithSpread(perRub, spreadPercent) {
  const k = 1 + Math.max(0, Number(spreadPercent) || 0) / 100;
  const out = { ...(perRub || {}), RUB: 1 };
  for (const [code, value] of Object.entries(out)) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) continue;
    out[code] = code === 'RUB' ? 1 : n * k;
  }
  return out;
}

export function viewRatesForTrip(trip, perRub) {
  const rates = perRub || trip?.rates?.perRub || FALLBACK_RUB_PER_UNIT;
  return ratesWithSpread(rates, tripSpreadPercent(trip));
}

/** Запасные курсы: сколько рублей за 1 единицу валюты. */
export const FALLBACK_RUB_PER_UNIT = {
  RUB: 1,
  USD: 78.5,
  EUR: 85,
  THB: 2.6,
  TRY: 2.3,
  AED: 21.4,
  CNY: 11,
  VND: 0.0031,
  GBP: 100,
  JPY: 0.52,
  KZT: 0.16,
  GEL: 28,
  AMD: 0.2,
  UZS: 0.0062,
  KRW: 0.056,
  CHF: 90,
};

export function currencyByCode(code) {
  return CURRENCIES.find((item) => item.code === code) || { code, symbol: code, name: code };
}

export function currencySymbol(code) {
  return currencyByCode(code).symbol;
}

export function toMinor(major) {
  const n = Number(major);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromMinor(minor) {
  return (Number(minor) || 0) / 100;
}

export function parseAmountInput(raw) {
  if (raw == null) return null;
  const text = String(raw)
    .trim()
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!text) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(text) && !/^-?\d+\.$/.test(text)) {
    if (!/^-?\d+\.\d+$/.test(text)) return null;
  }
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** Текст числового поля: пусто при 0, иначе локализованная сумма без валюты. */
export function amountInputText(minor) {
  const n = Math.round(Number(minor) || 0);
  if (!n) return '';
  return String((n / 100).toLocaleString('ru-RU')).replace(/\u00a0/g, ' ');
}

export function formatGrouped(major, { fractionDigits = null } = {}) {
  const n = Number(major) || 0;
  const abs = Math.abs(n);
  const digits =
    fractionDigits == null ? (Math.round(abs * 100) % 100 === 0 ? 0 : 2) : fractionDigits;
  const body = abs.toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).replace(/\u00a0/g, ' ');
  return n < 0 ? `−${body}` : body;
}

export function formatMoney(minor, currency, { withSign = false, fractionDigits = null } = {}) {
  const amount = Number(minor) || 0;
  const sign = withSign && amount > 0 ? '+' : '';
  const grouped = formatGrouped(amount / 100, { fractionDigits });
  return `${sign}${grouped} ${currencySymbol(currency)}`;
}

export function formatRate(rate, digits = 2) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return '—';
  const auto = n >= 10 ? 2 : n >= 1 ? 2 : n >= 0.01 ? 4 : 6;
  return n.toLocaleString('ru-RU', {
    minimumFractionDigits: digits ?? auto,
    maximumFractionDigits: digits ?? auto,
  }).replace(/\u00a0/g, ' ');
}

export function rateToMicro(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * RATE_SCALE);
}

/**
 * Перевод минорных единиц из одной валюты в другую.
 * `rubPerUnit[code]` — сколько рублей за 1 единицу валюты.
 */
export function convertMinor(amountMinor, fromCode, toCode, rubPerUnit) {
  if (fromCode === toCode) return Math.round(Number(amountMinor) || 0);
  const fromMicro = rateToMicro(rubPerUnit?.[fromCode]);
  const toMicro = rateToMicro(rubPerUnit?.[toCode]);
  if (!fromMicro || !toMicro) return 0;
  return Math.round(((Number(amountMinor) || 0) * fromMicro) / toMicro);
}

export function splitEvenly(totalMinor, memberIds) {
  const ids = Array.isArray(memberIds) ? memberIds.filter(Boolean) : [];
  const total = Math.round(Number(totalMinor) || 0);
  const n = ids.length;
  if (!n) return [];
  const base = Math.trunc(total / n);
  let rem = total - base * n;
  return ids.map((memberId) => {
    let extra = 0;
    if (rem > 0) {
      extra = 1;
      rem -= 1;
    } else if (rem < 0) {
      extra = -1;
      rem += 1;
    }
    return { memberId, amountMinor: base + extra };
  });
}

export function splitsSum(splits) {
  return (splits || []).reduce((sum, row) => sum + (Math.round(Number(row.amountMinor) || 0)), 0);
}

export function splitDiff(totalMinor, splits) {
  return Math.round(Number(totalMinor) || 0) - splitsSum(splits);
}

export function splitsBalanced(totalMinor, splits) {
  return splitDiff(totalMinor, splits) === 0;
}

/**
 * Ручное деление: указанные доли фиксируются, остальные не трогаем.
 * Разница = total − сумма долей выбранных участников.
 */
export function splitsForMembers(totalMinor, memberIds, currentSplits = []) {
  const ids = Array.isArray(memberIds) ? memberIds.filter(Boolean) : [];
  const map = new Map((currentSplits || []).map((row) => [row.memberId, Math.round(Number(row.amountMinor) || 0)]));
  const splits = ids.map((memberId) => ({
    memberId,
    amountMinor: map.has(memberId) ? map.get(memberId) : 0,
  }));
  return {
    splits,
    diff: splitDiff(totalMinor, splits),
  };
}

export function equalizeSelected(totalMinor, memberIds) {
  const splits = splitEvenly(totalMinor, memberIds);
  return { splits, diff: 0 };
}

/** Пропорционально перенести доли на новую сумму (остаток — крупнейшим дробям). */
export function scaleSplits(splits, newTotalMinor) {
  const rows = (splits || []).filter((row) => row && row.memberId);
  const total = Math.round(Number(newTotalMinor) || 0);
  if (!rows.length) return [];
  const old = splitsSum(rows);
  if (!old) return splitEvenly(total, rows.map((row) => row.memberId));
  const exact = rows.map((row) => ({
    memberId: row.memberId,
    exact: (Math.round(Number(row.amountMinor) || 0) / old) * total,
  }));
  const out = exact.map((row) => ({
    memberId: row.memberId,
    amountMinor: Math.floor(row.exact),
  }));
  let rem = total - out.reduce((sum, row) => sum + row.amountMinor, 0);
  const order = exact
    .map((row, i) => ({ i, frac: row.exact - Math.floor(row.exact) }))
    .sort((a, b) => b.frac - a.frac);
  for (const item of order) {
    if (rem === 0) break;
    if (rem > 0) {
      out[item.i].amountMinor += 1;
      rem -= 1;
    } else {
      out[item.i].amountMinor -= 1;
      rem += 1;
    }
  }
  return out;
}

/** Сумма считается введённой, если > 0. Пустое и 0 — нет. */
export function isPositiveMinor(minor) {
  return Math.round(Number(minor) || 0) > 0;
}

/** Счётчик «Участники · N»: все / выбранные / 1. */
export function whoMemberCount({ whoMode, memberCount, selectedIds }) {
  if (whoMode === 'self') return 1;
  if (whoMode === 'all') return Math.max(0, Math.round(Number(memberCount) || 0));
  return (selectedIds || []).filter(Boolean).length;
}

/**
 * В режиме «Выбрать» сумма > 0 добавляет человека, 0/пусто снимает,
 * но последнего выбранного не выкидываем.
 */
export function selectedIdsAfterAmount({ selectedIds, memberId, amountMinor, min = 1 }) {
  const set = new Set((selectedIds || []).filter(Boolean));
  if (isPositiveMinor(amountMinor)) {
    if (memberId) set.add(memberId);
    return [...set];
  }
  if (memberId && set.has(memberId) && set.size > Math.max(1, min)) set.delete(memberId);
  return [...set];
}
