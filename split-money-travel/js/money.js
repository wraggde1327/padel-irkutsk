/** Деньги — целые минорные единицы (копейки / центы). 1 единица валюты = 100 минор. */

export const RATE_SCALE = 1_000_000;

export const CURRENCIES = [
  { code: 'RUB', symbol: '₽', name: 'Российский рубль' },
  { code: 'THB', symbol: '฿', name: 'Тайский бат' },
  { code: 'USD', symbol: '$', name: 'Доллар США' },
  { code: 'EUR', symbol: '€', name: 'Евро' },
  { code: 'TRY', symbol: '₺', name: 'Турецкая лира' },
  { code: 'AED', symbol: 'AED', name: 'Дирхам ОАЭ' },
  { code: 'CNY', symbol: 'CN¥', name: 'Юань' },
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
