import { convertMinor, scaleSplits, splitEvenly, splitsSum, viewRatesForTrip } from './money.js';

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

function pairKey(fromId, toId) {
  return `${fromId}\0${toId}`;
}

/** fromId должен toId. Встречный долг той же пары гасится, третьих не трогаем. */
function addOwed(owed, fromId, toId, amount) {
  const n = Math.round(Number(amount) || 0);
  if (!fromId || !toId || fromId === toId || !n) return;
  const rev = pairKey(toId, fromId);
  const revHave = owed.get(rev) || 0;
  if (revHave > 0) {
    if (revHave >= n) {
      owed.set(rev, revHave - n);
      return;
    }
    owed.set(rev, 0);
    amount = n - revHave;
  } else {
    amount = n;
  }
  const k = pairKey(fromId, toId);
  owed.set(k, (owed.get(k) || 0) + amount);
}

function takeOwed(owed, fromId, toId, amount) {
  const n = Math.round(Number(amount) || 0);
  if (!fromId || !toId || fromId === toId || n <= 0) return n;
  const k = pairKey(fromId, toId);
  const have = owed.get(k) || 0;
  const use = Math.min(have, n);
  if (use) owed.set(k, have - use);
  return n - use;
}

function owedToPairs(owed) {
  const pairs = [];
  for (const [k, amount] of owed) {
    const n = Math.round(Number(amount) || 0);
    if (n <= 0) continue;
    const [fromId, toId] = k.split('\0');
    pairs.push({ fromId, toId, amountMinor: n });
  }
  pairs.sort((a, b) => b.amountMinor - a.amountMinor || String(a.fromId).localeCompare(String(b.fromId)));
  return pairs;
}

/** Сложить переводы; встречные у одной пары взаимозачёт, чужих людей не склеиваем. */
export function mergeDirected(rows) {
  const owed = new Map();
  for (const row of rows || []) {
    addOwed(owed, row.fromId, row.toId, row.amountMinor);
  }
  return owedToPairs(owed);
}

/**
 * Каждая операция переводится в валюту `base` (минорные единицы).
 * Связи пар/семей на расчёт не влияют — только личные балансы.
 */
export function opAmountIn(op, toCurrency, rubPerUnit) {
  return convertMinor(op.amountMinor, op.currency, toCurrency, rubPerUnit);
}

/** Зафиксированная сумма возврата в валюте кассы; нет поля — живой курс. */
export function hasFixedSettlementBase(op) {
  return op?.fixedBaseMinor != null && Number.isFinite(Number(op.fixedBaseMinor));
}

export function settlementAmountIn(op, baseCurrency, rubPerUnit) {
  const base = baseCurrency || 'RUB';
  if (hasFixedSettlementBase(op)) return Math.round(Number(op.fixedBaseMinor));
  return opAmountIn(op, base, rubPerUnit);
}

export function lockSettlementBaseMinor(amountMinor, currency, trip, rubPerUnit) {
  const base = trip?.baseCurrency || 'RUB';
  const view = viewRatesForTrip(trip, rubPerUnit || trip?.rates?.perRub);
  return convertMinor(amountMinor, currency, base, view);
}

export function splitAmountIn(split, op, toCurrency, rubPerUnit) {
  return convertMinor(split.amountMinor, op.currency, toCurrency, rubPerUnit);
}

function shareRows(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((row) => row && typeof row.memberId === 'string' && row.memberId)
    .map((row) => ({ memberId: row.memberId, amountMinor: Math.round(Number(row.amountMinor) || 0) }));
}

/** Кто заплатил из кармана. Несколько человек делят оплату поровну, если нет paidShares. */
export function expensePayerIds(op) {
  const ids = [];
  const push = (id) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  for (const row of shareRows(op?.paidShares)) {
    if (row.amountMinor) push(row.memberId);
  }
  if (ids.length) return ids;
  if (Array.isArray(op?.payerIds) && op.payerIds.length) {
    op.payerIds.forEach(push);
  } else {
    push(op?.payerId);
  }
  return ids;
}

/** Кто сколько внёс из своих. Ноль допустим — человек всё равно в расходе. */
export function expensePaidShares(op) {
  const explicit = shareRows(op?.paidShares);
  if (explicit.length) return explicit;
  const ids = expensePayerIds(op);
  return splitEvenly(Math.round(Number(op?.amountMinor) || 0), ids);
}

/** Доплата из своих, если кассы не хватило. */
export function expenseCoverShares(op) {
  return shareRows(op?.coverShares);
}

/** Доли расхода в базовой валюте, с тем же drift, что у балансов. */
function expenseSharesInBase(op, base, rubPerUnit) {
  const total = opAmountIn(op, base, rubPerUnit);
  const splitBase = (op.splits || []).map((row) => ({
    memberId: row.memberId,
    amountMinor: splitAmountIn(row, op, base, rubPerUnit),
  }));
  const consumedSum = splitsSum(splitBase);
  const drift = total - consumedSum;
  if (drift && splitBase.length) splitBase[0].amountMinor += drift;

  const paidShares = expensePaidShares(op).map((row) => ({
    memberId: row.memberId,
    amountMinor: convertMinor(row.amountMinor, op.currency, base, rubPerUnit),
  }));
  const paidSum = splitsSum(paidShares);
  const paidDrift = total - paidSum;
  if (paidDrift && paidShares.length) paidShares[0].amountMinor += paidDrift;

  const covers = expenseCoverShares(op).map((row) => ({
    memberId: row.memberId,
    amountMinor: convertMinor(row.amountMinor, op.currency, base, rubPerUnit),
  }));
  const coverSum = splitsSum(covers);
  return { total, splitBase, paidShares, covers, coverSum };
}

/** Разложить сумму по весам (остаток — крупнейшим долям). */
export function splitByWeights(totalMinor, weights) {
  const total = Math.round(Number(totalMinor) || 0);
  const items = (weights || []).filter((row) => row && row.id && row.amount > 0);
  const weight = items.reduce((s, row) => s + row.amount, 0);
  if (!total || !weight) return [];
  const parts = items.map((row) => {
    const exact = (total * row.amount) / weight;
    const amount = Math.floor(exact);
    return { id: row.id, amount, frac: exact - amount };
  });
  let remain = total - parts.reduce((s, row) => s + row.amount, 0);
  parts.sort((a, b) => b.frac - a.frac || String(a.id).localeCompare(String(b.id)));
  for (let i = 0; i < parts.length && remain > 0; i += 1) {
    parts[i].amount += 1;
    remain -= 1;
  }
  return parts.filter((row) => row.amount > 0).map(({ id, amount }) => ({ id, amount }));
}

/**
 * Неоплаченная доля → тем, кто внёс больше своей доли, пропорционально излишку.
 * Себе не должны. § личные счета / кто заплатил.
 */
export function assignDebtsToPayers(owed, paidRows, consumedRows) {
  const paid = {};
  const consumed = {};
  for (const row of paidRows || []) add(paid, row.memberId, Math.round(Number(row.amountMinor) || 0));
  for (const row of consumedRows || []) add(consumed, row.memberId, Math.round(Number(row.amountMinor) || 0));
  const ids = new Set([...Object.keys(paid), ...Object.keys(consumed)]);
  const creditors = [];
  const debtors = [];
  for (const id of ids) {
    const delta = (paid[id] || 0) - (consumed[id] || 0);
    if (delta > 0) creditors.push({ id, amount: delta });
    else if (delta < 0) debtors.push({ id, amount: -delta });
  }
  const surplus = creditors.reduce((s, row) => s + row.amount, 0);
  if (!surplus || !debtors.length) return;
  for (const debtor of debtors) {
    for (const part of splitByWeights(debtor.amount, creditors)) {
      if (part.id === debtor.id) continue;
      addOwed(owed, debtor.id, part.id, part.amount);
    }
  }
}

/** Парные долги по операциям: личный расход — кто заплатил; заём — пара; касса — без личного долга. */
export function computeDirectedTransfers(trip, rubPerUnit, baseCurrency) {
  const base = baseCurrency || trip.baseCurrency || 'RUB';
  const owed = new Map();
  for (const op of trip.operations || []) {
    if (op.type === OP.EXPENSE) {
      const { splitBase, paidShares, covers, coverSum } = expenseSharesInBase(op, base, rubPerUnit);
      if (op.account === ACCOUNT.PERSONAL) {
        assignDebtsToPayers(owed, paidShares, splitBase);
      } else if (coverSum > 0) {
        assignDebtsToPayers(owed, covers, scaleSplits(splitBase, coverSum));
      }
    } else if (op.type === OP.LOAN) {
      addOwed(owed, op.toId, op.fromId, opAmountIn(op, base, rubPerUnit));
    } else if (op.type === OP.SETTLEMENT) {
      const amount = settlementAmountIn(op, base, rubPerUnit);
      const leftover = takeOwed(owed, op.fromId, op.toId, amount);
      if (leftover) addOwed(owed, op.toId, op.fromId, leftover);
    }
  }
  return owedToPairs(owed);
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
      const total = opAmountIn(op, base, rubPerUnit);
      const cover = splitsSum(
        expenseCoverShares(op).map((row) => ({
          memberId: row.memberId,
          amountMinor: convertMinor(row.amountMinor, op.currency, base, rubPerUnit),
        })),
      );
      spent += Math.max(0, total - cover);
    }
  }
  const remaining = deposited - spent;
  const ratio = deposited > 0 ? Math.max(0, Math.min(1, remaining / deposited)) : 0;
  return { deposited, spent, remaining, ratio, contributions, currency: base };
}

/** Личная трата «за себя»: не делится и не создаёт долгов другим. */
export function expenseIsForSelf(op) {
  return Boolean(op?.forSelf);
}

export function computeExpenses(trip, rubPerUnit, displayCurrency) {
  const currency = displayCurrency || trip.localCurrency || trip.baseCurrency || 'RUB';
  const members = memberIdsOf(trip);
  const consumed = emptyLedger(members);
  const consumedShared = emptyLedger(members);
  const consumedFromPot = emptyLedger(members);
  const byCategory = {};
  const consumedByCategory = {};
  for (const id of members) consumedByCategory[id] = {};
  let total = 0;
  let selfTotal = 0;
  for (const op of trip.operations || []) {
    if (op.type !== OP.EXPENSE) continue;
    const amount = opAmountIn(op, currency, rubPerUnit);
    const cat = op.category || 'other';
    total += amount;
    add(byCategory, cat, amount);
    const self = expenseIsForSelf(op);
    if (self) selfTotal += amount;
    const splitBase = (op.splits || []).map((row) => ({
      memberId: row.memberId,
      amountMinor: splitAmountIn(row, op, currency, rubPerUnit),
    }));
    for (const row of splitBase) {
      add(consumed, row.memberId, row.amountMinor);
      if (!consumedByCategory[row.memberId]) consumedByCategory[row.memberId] = {};
      add(consumedByCategory[row.memberId], cat, row.amountMinor);
      if (!self) add(consumedShared, row.memberId, row.amountMinor);
    }
    if (op.account === ACCOUNT.SHARED) {
      const coverDisp = splitsSum(
        expenseCoverShares(op).map((row) => ({
          memberId: row.memberId,
          amountMinor: splitAmountIn(row, op, currency, rubPerUnit),
        })),
      );
      const fromPot = Math.max(0, amount - coverDisp);
      if (fromPot) {
        const potParts = fromPot === amount ? splitBase : scaleSplits(splitBase, fromPot);
        for (const row of potParts) add(consumedFromPot, row.memberId, row.amountMinor);
      }
    }
  }
  return {
    total,
    selfTotal,
    sharedTotal: total - selfTotal,
    consumed,
    consumedShared,
    consumedFromPot,
    byCategory,
    consumedByCategory,
    currency,
  };
}

/** Итоги для «я» и связанных: сумма, мои, по связи, общие на человека. */
export function spendForViewer(trip, expenses) {
  const members = memberIdsOf(trip);
  const meId = trip?.meId && members.includes(trip.meId) ? trip.meId : null;
  const link = meId ? (trip.links || []).find((row) => (row.memberIds || []).includes(meId)) : null;
  const linkedIds = link ? (link.memberIds || []).filter((id) => id !== meId && members.includes(id)) : [];
  const groupIds = meId ? [meId, ...linkedIds] : members;
  const consumed = expenses?.consumed || {};
  const shared = expenses?.consumedShared || consumed;
  const mine = meId ? consumed[meId] || 0 : expenses?.total || 0;
  const linked = linkedIds.map((id) => ({ id, amountMinor: consumed[id] || 0 }));
  const combined = groupIds.reduce((sum, id) => sum + (consumed[id] || 0), 0);
  const sharedCombined = groupIds.reduce((sum, id) => sum + (shared[id] || 0), 0);
  const fromPot = groupIds.reduce((sum, id) => sum + (expenses?.consumedFromPot?.[id] || 0), 0);
  const perPerson = Math.round(sharedCombined / Math.max(1, groupIds.length));
  const byCategory = {};
  for (const id of groupIds) {
    for (const [cat, amount] of Object.entries(expenses?.consumedByCategory?.[id] || {})) {
      add(byCategory, cat, amount);
    }
  }
  const byCategoryMine = meId ? { ...(expenses?.consumedByCategory?.[meId] || {}) } : {};
  const linkedSum = linked.reduce((sum, row) => sum + row.amountMinor, 0);
  return {
    meId,
    linkedIds,
    combined,
    mine,
    linked,
    linkedSum,
    fromPot,
    perPerson,
    groupSize: groupIds.length,
    byCategory,
    byCategoryMine,
  };
}

/**
 * Личный нетто-баланс в базовой валюте: плюс = ему должны, минус = он должен.
 *
 * Правила:
 * - личная оплата: paid − consumed; внёс 0, но был — всё равно доля (минус);
 * - оплата с кассы: личных долгов нет, кто не ходил в расчёт не входит;
 * - кассы не хватило: доплата из своих даёт Splitwise только на недостачу;
 * - долг: кто взял (to) должен тому, у кого взял (from); пару не проводим через третьего;
 * - возврат A→B сначала гасит долг A у B, остаток идёт в расходный нетто.
 */
export function computeBalances(trip, rubPerUnit, baseCurrency) {
  const base = baseCurrency || trip.baseCurrency || 'RUB';
  const members = memberIdsOf(trip);
  const balances = emptyLedger(members);
  const paidPersonal = emptyLedger(members);
  const paidOut = emptyLedger(members);
  const consumedAll = emptyLedger(members); // фактические расходы; пополнение кассы сюда не входит
  const consumedFromPot = emptyLedger(members);
  const owed = new Map();
  let potSpent = 0;

  for (const op of trip.operations || []) {
    if (op.type === OP.EXPENSE) {
      const { total, splitBase, paidShares, covers, coverSum } = expenseSharesInBase(op, base, rubPerUnit);
      for (const row of splitBase) add(consumedAll, row.memberId, row.amountMinor);

      if (op.account === ACCOUNT.PERSONAL) {
        for (const row of paidShares) {
          add(paidPersonal, row.memberId, row.amountMinor);
          add(paidOut, row.memberId, row.amountMinor);
          add(balances, row.memberId, row.amountMinor);
        }
        for (const row of splitBase) add(balances, row.memberId, -row.amountMinor);
      } else {
        const fromPot = Math.max(0, total - coverSum);
        potSpent += fromPot;
        const potSplits = fromPot === total ? splitBase : scaleSplits(splitBase, fromPot);
        for (const row of potSplits) add(consumedFromPot, row.memberId, row.amountMinor);
        if (coverSum > 0) {
          const shortSplits = scaleSplits(splitBase, coverSum);
          for (const row of covers) {
            add(paidPersonal, row.memberId, row.amountMinor);
            add(paidOut, row.memberId, row.amountMinor);
            add(balances, row.memberId, row.amountMinor);
          }
          for (const row of shortSplits) add(balances, row.memberId, -row.amountMinor);
        }
      }
    } else if (op.type === OP.LOAN) {
      const amount = opAmountIn(op, base, rubPerUnit);
      addOwed(owed, op.toId, op.fromId, amount);
    } else if (op.type === OP.SETTLEMENT) {
      const amount = settlementAmountIn(op, base, rubPerUnit);
      const leftover = takeOwed(owed, op.fromId, op.toId, amount);
      if (leftover) {
        add(balances, op.fromId, leftover);
        add(balances, op.toId, -leftover);
      }
    }
  }

  settleRounding(balances);
  const expenseBalances = { ...balances };
  const loanPairs = owedToPairs(owed);
  for (const row of loanPairs) {
    add(balances, row.fromId, -row.amountMinor);
    add(balances, row.toId, row.amountMinor);
  }
  settleRounding(balances);
  return {
    balances,
    expenseBalances,
    loanPairs,
    paidPersonal,
    paidOut,
    consumedAll,
    consumedFromPot,
    potSpent,
    currency: base,
  };
}

/** Сверка одного расхода в валюте операции: внёс, доля, плюс/минус. */
export function previewExpense(op, memberIds) {
  const ids = Array.isArray(memberIds) ? memberIds : [];
  const paid = emptyLedger(ids);
  const consumed = emptyLedger(ids);
  const deltas = emptyLedger(ids);
  const total = Math.round(Number(op?.amountMinor) || 0);
  for (const row of shareRows(op?.splits)) add(consumed, row.memberId, row.amountMinor);
  let fromPot = 0;
  let coverSum = 0;
  if (op?.account === ACCOUNT.PERSONAL) {
    for (const row of expensePaidShares(op)) add(paid, row.memberId, row.amountMinor);
    for (const id of ids) deltas[id] = (paid[id] || 0) - (consumed[id] || 0);
  } else {
    const covers = expenseCoverShares(op);
    coverSum = splitsSum(covers);
    fromPot = Math.max(0, total - coverSum);
    for (const row of covers) add(paid, row.memberId, row.amountMinor);
    if (coverSum > 0) {
      const shortSplits = scaleSplits(shareRows(op?.splits), coverSum);
      for (const id of ids) deltas[id] = (paid[id] || 0) - (shortSplits.find((row) => row.memberId === id)?.amountMinor || 0);
    }
  }
  return { paid, consumed, deltas, fromPot, coverSum, total };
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
  const display = displayCurrency || trip.baseCurrency || trip.localCurrency || base;
  const cb = rubPerUnit || trip.rates?.perRub || {};
  const view = viewRatesForTrip(trip, cb);
  const pot = computePot(trip, cb, base);
  const expenses = computeExpenses(trip, view, display);
  const { balances, paidPersonal, paidOut, consumedAll } = computeBalances(trip, view, base);
  const transfers = computeDirectedTransfers(trip, view, base).map((row) => ({
    ...row,
    amountDisplay: convertMinor(row.amountMinor, base, display, view),
  }));
  const balancesDisplay = {};
  for (const [id, value] of Object.entries(balances)) {
    balancesDisplay[id] = convertMinor(value, base, display, view);
  }
  return {
    base,
    display,
    pot,
    expenses,
    balances,
    balancesDisplay,
    paidPersonal,
    paidOut,
    consumedAll,
    transfers,
    potDisplay: {
      deposited: convertMinor(pot.deposited, base, display, view),
      spent: convertMinor(pot.spent, base, display, view),
      remaining: convertMinor(pot.remaining, base, display, view),
    },
  };
}

export function remainingOnTransfer(trip, fromId, toId, rubPerUnit, currency) {
  const { transfers, base } = computeTrip(trip, rubPerUnit, currency);
  const row = transfers.find((item) => item.fromId === fromId && item.toId === toId);
  if (!row) return 0;
  return convertMinor(row.amountMinor, base, currency, rubPerUnit);
}
