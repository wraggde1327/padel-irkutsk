import { convertMinor, splitEvenly, splitsSum } from './money.js';

export const OP = {
  EXPENSE: 'expense',
  TOPUP: 'topup',
  LOAN: 'loan',
  SETTLEMENT: 'settlement',
};

export const ACCOUNT = {
  SHARED: 'shared',
  PERSONAL: 'personal',
};

function memberIdsOf(trip) {
  return (trip?.members || []).map((m) => m.id);
}

function emptyLedger(ids) {
  const balances = {};
  for (const id of ids) balances[id] = 0;
  return balances;
}

function add(map, id, delta) {
  if (!id) return;
  map[id] = (map[id] || 0) + delta;
}

/**
 * Каждая операция переводится в валюту `base` (минорные единицы).
 * Связи пар/семей на расчёт не влияют — только личные балансы.
 */
export function opAmountIn(op, toCurrency, rubPerUnit) {
  return convertMinor(op.amountMinor, op.currency, toCurrency, rubPerUnit);
}

export function splitAmountIn(split, op, toCurrency, rubPerUnit) {
  return convertMinor(split.amountMinor, op.currency, toCurrency, rubPerUnit);
}

/** Кто заплатил из кармана. Несколько человек делят оплату поровну. */
export function expensePayerIds(op) {
  const ids = [];
  const push = (id) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  if (Array.isArray(op?.payerIds) && op.payerIds.length) {
    op.payerIds.forEach(push);
  } else {
    push(op?.payerId);
  }
  return ids;
}

export function computePot(trip, rubPerUnit, baseCurrency) {
  const base = baseCurrency || trip.baseCurrency || 'RUB';
  const members = memberIdsOf(trip);
  const contributions = emptyLedger(members);
  let deposited = 0;
  let spent = 0;
  for (const op of trip.operations || []) {
    if (op.type === OP.TOPUP) {
      const amount = opAmountIn(op, base, rubPerUnit);
      deposited += amount;
      const ids = (op.contributorIds && op.contributorIds.length ? op.contributorIds : members).filter((id) =>
        members.includes(id),
      );
      const parts = splitEvenly(amount, ids.length ? ids : members);
      for (const row of parts) add(contributions, row.memberId, row.amountMinor);
    }
    if (op.type === OP.EXPENSE && op.account === ACCOUNT.SHARED) {
      spent += opAmountIn(op, base, rubPerUnit);
    }
  }
  const remaining = deposited - spent;
  const ratio = deposited > 0 ? Math.max(0, Math.min(1, remaining / deposited)) : 0;
  return { deposited, spent, remaining, ratio, contributions, currency: base };
}

export function computeExpenses(trip, rubPerUnit, displayCurrency) {
  const currency = displayCurrency || trip.localCurrency || trip.baseCurrency || 'RUB';
  const members = memberIdsOf(trip);
  const consumed = emptyLedger(members);
  let total = 0;
  for (const op of trip.operations || []) {
    if (op.type !== OP.EXPENSE) continue;
    total += opAmountIn(op, currency, rubPerUnit);
    for (const row of op.splits || []) {
      add(consumed, row.memberId, splitAmountIn(row, op, currency, rubPerUnit));
    }
  }
  return { total, consumed, currency };
}

/**
 * Личный нетто-баланс в базовой валюте: плюс = ему должны, минус = он должен.
 *
 * Правила:
 * - личная оплата: paid − consumed (как Splitwise);
 * - оплата с общака за всех поровну → 0;
 * - оплата с общака не поровну / не за всех → относительно равной доли трат из общака;
 * - долг A у B: A− B+;
 * - возврат A→B уменьшает долг A.
 */
export function computeBalances(trip, rubPerUnit, baseCurrency) {
  const base = baseCurrency || trip.baseCurrency || 'RUB';
  const members = memberIdsOf(trip);
  const balances = emptyLedger(members);
  const paidPersonal = emptyLedger(members);
  const consumedAll = emptyLedger(members);
  const consumedFromPot = emptyLedger(members);
  let potSpent = 0;

  for (const op of trip.operations || []) {
    if (op.type === OP.EXPENSE) {
      const total = opAmountIn(op, base, rubPerUnit);
      const splits = op.splits || [];
      const splitBase = splits.map((row) => ({
        memberId: row.memberId,
        amountMinor: splitAmountIn(row, op, base, rubPerUnit),
      }));
      const consumedSum = splitsSum(splitBase);
      const drift = total - consumedSum;
      if (drift && splitBase.length) {
        splitBase[0].amountMinor += drift;
      }
      for (const row of splitBase) add(consumedAll, row.memberId, row.amountMinor);

      if (op.account === ACCOUNT.PERSONAL) {
        const payers = expensePayerIds(op);
        const paidShares = splitEvenly(total, payers.length ? payers : []);
        for (const row of paidShares) {
          add(paidPersonal, row.memberId, row.amountMinor);
          add(balances, row.memberId, row.amountMinor);
        }
        for (const row of splitBase) add(balances, row.memberId, -row.amountMinor);
      } else {
        potSpent += total;
        for (const row of splitBase) add(consumedFromPot, row.memberId, row.amountMinor);
      }
    } else if (op.type === OP.LOAN) {
      const amount = opAmountIn(op, base, rubPerUnit);
      add(balances, op.fromId, amount);
      add(balances, op.toId, -amount);
    } else if (op.type === OP.SETTLEMENT) {
      const amount = opAmountIn(op, base, rubPerUnit);
      add(balances, op.fromId, amount);
      add(balances, op.toId, -amount);
    }
  }

  if (potSpent !== 0 && members.length) {
    const equal = splitEvenly(potSpent, members);
    const equalMap = Object.fromEntries(equal.map((row) => [row.memberId, row.amountMinor]));
    for (const id of members) {
      const share = equalMap[id] || 0;
      const used = consumedFromPot[id] || 0;
      add(balances, id, share - used);
    }
  }

  settleRounding(balances);
  return { balances, paidPersonal, consumedAll, consumedFromPot, potSpent, currency: base };
}

function settleRounding(balances) {
  const ids = Object.keys(balances);
  let sum = 0;
  for (const id of ids) sum += balances[id];
  if (!sum || !ids.length) return;
  let pick = ids[0];
  for (const id of ids) {
    if (Math.abs(balances[id]) > Math.abs(balances[pick])) pick = id;
  }
  balances[pick] -= sum;
}

/** Жадные минимальные переводы: должники → кредиторы. */
export function minTransfers(balances) {
  const debtors = [];
  const creditors = [];
  for (const [id, value] of Object.entries(balances || {})) {
    const n = Math.round(Number(value) || 0);
    if (n < 0) debtors.push({ id, amount: -n });
    else if (n > 0) creditors.push({ id, amount: n });
  }
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0) {
      transfers.push({ fromId: debtors[i].id, toId: creditors[j].id, amountMinor: pay });
      debtors[i].amount -= pay;
      creditors[j].amount -= pay;
    }
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }
  return transfers;
}

export function computeTrip(trip, rubPerUnit, displayCurrency) {
  const base = trip.baseCurrency || 'RUB';
  const display = displayCurrency || trip.localCurrency || base;
  const rates = rubPerUnit || trip.rates?.perRub || {};
  const pot = computePot(trip, rates, base);
  const expenses = computeExpenses(trip, rates, display);
  const { balances, paidPersonal, consumedAll } = computeBalances(trip, rates, base);
  const transfers = minTransfers(balances).map((row) => ({
    ...row,
    amountDisplay: convertMinor(row.amountMinor, base, display, rates),
  }));
  const balancesDisplay = {};
  for (const [id, value] of Object.entries(balances)) {
    balancesDisplay[id] = convertMinor(value, base, display, rates);
  }
  return {
    base,
    display,
    pot,
    expenses,
    balances,
    balancesDisplay,
    paidPersonal,
    consumedAll,
    transfers,
    potDisplay: {
      deposited: convertMinor(pot.deposited, base, display, rates),
      spent: convertMinor(pot.spent, base, display, rates),
      remaining: convertMinor(pot.remaining, base, display, rates),
    },
  };
}

export function remainingOnTransfer(trip, fromId, toId, rubPerUnit, currency) {
  const { transfers, base } = computeTrip(trip, rubPerUnit, currency);
  const row = transfers.find((item) => item.fromId === fromId && item.toId === toId);
  if (!row) return 0;
  return convertMinor(row.amountMinor, base, currency, rubPerUnit);
}
