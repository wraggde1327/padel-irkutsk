import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ACCOUNT,
  assignDebtsToPayers,
  computeBalances,
  computeExpenses,
  computePot,
  computeTrip,
  hasFixedSettlementBase,
  lockSettlementBaseMinor,
  minTransfers,
  OP,
  previewExpense,
  settlementAmountIn,
  spendForViewer,
} from '../js/calc.js';
import { convertMinor, viewRatesForTrip } from '../js/money.js';
import { normalizeTrip } from '../js/state.js';

const rates = { RUB: 1, THB: 2.6, USD: 80 };

function trip(ops, extra = {}) {
  return {
    baseCurrency: 'RUB',
    localCurrency: 'THB',
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'o', name: 'Оля' },
      { id: 's', name: 'Саша' },
      { id: 'm', name: 'Маша' },
    ],
    links: [{ id: 'l1', kind: 'couple', memberIds: ['n', 'o'] }],
    operations: ops,
    rates: { perRub: rates },
    ...extra,
  };
}

function exp({ amount, currency = 'THB', account = 'shared', payerId = null, payerIds, paidShares, coverShares, splits, category = 'food', description = '', forSelf = false }) {
  return {
    type: OP.EXPENSE,
    amountMinor: amount,
    currency,
    account,
    payerId,
    payerIds,
    paidShares,
    coverShares,
    splits,
    category,
    description,
    forSelf,
    createdAt: '2026-12-12T10:00:00Z',
  };
}

test('общак: внесли 80 000 ₽, потратили 31 500 ₽, остаток 48 500 ₽', () => {
  const t = trip([
    { type: OP.TOPUP, amountMinor: 8_000_000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
    exp({
      amount: 3_150_000,
      currency: 'RUB',
      account: 'shared',
      splits: [
        { memberId: 'n', amountMinor: 787500 },
        { memberId: 'o', amountMinor: 787500 },
        { memberId: 's', amountMinor: 787500 },
        { memberId: 'm', amountMinor: 787500 },
      ],
    }),
  ]);
  const pot = computePot(t, rates, 'RUB');
  assert.equal(pot.deposited, 8_000_000);
  assert.equal(pot.spent, 3_150_000);
  assert.equal(pot.remaining, 4_850_000);
  assert.ok(Math.abs(pot.ratio - 48500 / 80000) < 1e-9);
  assert.equal(pot.contributions.n, 2_000_000);
});

test('оплата с общака за всех поровну → долги 0', () => {
  const t = trip([
    { type: OP.TOPUP, amountMinor: 8_000_000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
    exp({
      amount: 480000,
      account: 'shared',
      splits: [
        { memberId: 'n', amountMinor: 120000 },
        { memberId: 'o', amountMinor: 120000 },
        { memberId: 's', amountMinor: 120000 },
        { memberId: 'm', amountMinor: 120000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, rates, 'RUB');
  for (const id of ['n', 'o', 's', 'm']) assert.equal(balances[id], 0);
  assert.equal(minTransfers(balances).length, 0);
});

test('оплата с кассы не за всех: личных долгов нет, кто не ходил consumed 0', () => {
  const two = {
    baseCurrency: 'RUB',
    members: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ],
    operations: [
      { type: OP.TOPUP, amountMinor: 10000, currency: 'RUB', contributorIds: ['a', 'b'] },
      exp({
        amount: 4000,
        currency: 'RUB',
        account: 'shared',
        splits: [{ memberId: 'a', amountMinor: 4000 }],
      }),
    ],
  };
  const { balances, consumedAll } = computeBalances(two, { RUB: 1 }, 'RUB');
  assert.equal(balances.a, 0);
  assert.equal(balances.b, 0);
  assert.equal(consumedAll.a, 4000);
  assert.equal(consumedAll.b, 0);
  assert.equal(minTransfers(balances).length, 0);
});

test('не все участвовали: кто не ходил, в расходе 0', () => {
  const t = trip([
    exp({
      amount: 4000,
      currency: 'RUB',
      account: 'shared',
      splits: [
        { memberId: 'n', amountMinor: 2000 },
        { memberId: 'o', amountMinor: 2000 },
      ],
    }),
  ]);
  const { balances, consumedAll } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(consumedAll.s, 0);
  assert.equal(consumedAll.m, 0);
  assert.equal(consumedAll.n, 2000);
  assert.equal(balances.n, 0);
  assert.equal(balances.s, 0);
});

test('сходили все, заплатили двое: остальные должны долю', () => {
  const t = trip([
    exp({
      amount: 12000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      payerIds: ['n', 'o'],
      splits: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 3000);
  assert.equal(balances.o, 3000);
  assert.equal(balances.s, -3000);
  assert.equal(balances.m, -3000);
});

test('внёс 0, но был: доля всё равно вешается', () => {
  const t = trip([
    exp({
      amount: 12000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      paidShares: [
        { memberId: 'n', amountMinor: 12000 },
        { memberId: 'o', amountMinor: 0 },
        { memberId: 's', amountMinor: 0 },
        { memberId: 'm', amountMinor: 0 },
      ],
      splits: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 9000);
  assert.equal(balances.o, -3000);
  assert.equal(balances.s, -3000);
  assert.equal(balances.m, -3000);
});

test('кассы не хватает: доплата из своих только на недостачу', () => {
  const t = trip([
    { type: OP.TOPUP, amountMinor: 8000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
    exp({
      amount: 12000,
      currency: 'RUB',
      account: 'shared',
      coverShares: [{ memberId: 'n', amountMinor: 4000 }],
      splits: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  const pot = computePot(t, { RUB: 1 }, 'RUB');
  assert.equal(pot.spent, 8000);
  assert.equal(pot.remaining, 0);
  assert.equal(balances.n, 3000);
  assert.equal(balances.o, -1000);
  assert.equal(balances.s, -1000);
  assert.equal(balances.m, -1000);
});

test('сверка: я за всех, остальные в минусе', () => {
  const preview = previewExpense(
    {
      amountMinor: 4800,
      account: ACCOUNT.PERSONAL,
      paidShares: [{ memberId: 'n', amountMinor: 4800 }],
      splits: [
        { memberId: 'n', amountMinor: 1200 },
        { memberId: 'o', amountMinor: 1200 },
        { memberId: 's', amountMinor: 1200 },
        { memberId: 'm', amountMinor: 1200 },
      ],
    },
    ['n', 'o', 's', 'm'],
  );
  assert.equal(preview.deltas.n, 3600);
  assert.equal(preview.deltas.o, -1200);
  assert.equal(preview.paid.o, 0);
});

test('личные все поровну: балансы 0', () => {
  const t = trip([
    exp({
      amount: 12000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      paidShares: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
      splits: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 0);
  assert.equal(balances.o, 0);
  assert.equal(balances.s, 0);
  assert.equal(balances.m, 0);
  assert.equal(minTransfers(balances).length, 0);
});

test('я оплатил за всех: остальные должны равные доли', () => {
  const t = trip([
    exp({
      amount: 12000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      paidShares: [
        { memberId: 'n', amountMinor: 12000 },
        { memberId: 'o', amountMinor: 0 },
        { memberId: 's', amountMinor: 0 },
        { memberId: 'm', amountMinor: 0 },
      ],
      splits: [
        { memberId: 'n', amountMinor: 3000 },
        { memberId: 'o', amountMinor: 3000 },
        { memberId: 's', amountMinor: 3000 },
        { memberId: 'm', amountMinor: 3000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 9000);
  assert.equal(balances.o, -3000);
  assert.equal(balances.s, -3000);
  assert.equal(balances.m, -3000);
});

test('за себя лично и я оплатил: долг 0', () => {
  const t = trip(
    [
      exp({
        amount: 7700,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        forSelf: true,
        paidShares: [
          { memberId: 'n', amountMinor: 7700 },
          { memberId: 'o', amountMinor: 0 },
          { memberId: 's', amountMinor: 0 },
          { memberId: 'm', amountMinor: 0 },
        ],
        splits: [{ memberId: 'n', amountMinor: 7700 }],
      }),
    ],
    { meId: 'n' },
  );
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 0);
  assert.equal(balances.o, 0);
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  assert.equal(expenses.selfTotal, 7700);
  assert.equal(expenses.consumed.n, 7700);
  const view = spendForViewer(t, expenses);
  assert.equal(view.mine, 7700);
  assert.equal(view.combined, 7700);
  assert.equal(view.perPerson, 0);
});

test('за себя с кассы: долгов нет, касса уменьшается', () => {
  const t = trip(
    [
      { type: OP.TOPUP, amountMinor: 20000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
      exp({
        amount: 5000,
        currency: 'RUB',
        account: ACCOUNT.SHARED,
        forSelf: true,
        splits: [{ memberId: 'n', amountMinor: 5000 }],
      }),
    ],
    { meId: 'n' },
  );
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  const pot = computePot(t, { RUB: 1 }, 'RUB');
  assert.equal(pot.spent, 5000);
  assert.equal(balances.n, 0);
  assert.equal(balances.o, 0);
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  assert.equal(expenses.selfTotal, 5000);
  const view = spendForViewer(t, expenses);
  assert.equal(view.mine, 5000);
  assert.equal(view.combined, 5000);
  assert.equal(view.perPerson, 0);
});

test('выбрали двоих, я оплатил: должны только они', () => {
  const t = trip(
    [
      exp({
        amount: 8000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        paidShares: [{ memberId: 'n', amountMinor: 8000 }],
        splits: [
          { memberId: 's', amountMinor: 4000 },
          { memberId: 'm', amountMinor: 4000 },
        ],
      }),
    ],
    { meId: 'n' },
  );
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 8000);
  assert.equal(balances.o, 0);
  assert.equal(balances.s, -4000);
  assert.equal(balances.m, -4000);
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  const view = spendForViewer(t, expenses);
  assert.equal(view.mine, 0);
  assert.equal(view.combined, 0);
});

test('личная оплата за других: они должны плательщику свои доли', () => {
  const t = trip([
    exp({
      amount: 9000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [
        { memberId: 'n', amountMinor: 1000 },
        { memberId: 'o', amountMinor: 2000 },
        { memberId: 's', amountMinor: 6000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 8000);
  assert.equal(balances.o, -2000);
  assert.equal(balances.s, -6000);
  assert.equal(balances.m, 0);
  const transfers = minTransfers(balances);
  const toN = transfers.filter((row) => row.toId === 'n');
  assert.equal(toN.reduce((s, r) => s + r.amountMinor, 0), 8000);
});

test('долг «А взял у Б» и частичный возврат', () => {
  const t = trip(
    [
      { type: OP.LOAN, amountMinor: 200000, currency: 'THB', fromId: 'o', toId: 's' },
      { type: OP.SETTLEMENT, amountMinor: 50000, currency: 'THB', fromId: 's', toId: 'o' },
    ],
    { fxSpreadPercent: 0 },
  );
  const { balances } = computeBalances(t, rates, 'RUB');
  const remainThb = convertMinor(balances.o, 'RUB', 'THB', rates);
  assert.equal(remainThb, 150000);
  assert.equal(balances.s, -balances.o);
  const summary = computeTrip(t, rates, 'THB');
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromId, 's');
  assert.equal(summary.transfers[0].toId, 'o');
  assert.equal(summary.transfers[0].amountDisplay, 150000);
});

test('заём не уходит на третьего: Алена дала Никите, Саня должен Никите', () => {
  const t = {
    baseCurrency: 'RUB',
    localCurrency: 'RUB',
    fxSpreadPercent: 0,
    members: [
      { id: 'a', name: 'Алена' },
      { id: 'n', name: 'Никита' },
      { id: 's', name: 'Саня' },
    ],
    operations: [
      { type: OP.LOAN, amountMinor: 100000, currency: 'RUB', fromId: 'a', toId: 'n' },
      exp({
        amount: 100000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [
          { memberId: 'n', amountMinor: 0 },
          { memberId: 's', amountMinor: 100000 },
        ],
      }),
    ],
    rates: { perRub: { RUB: 1 } },
  };
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  const pairs = summary.transfers.map((row) => `${row.fromId}->${row.toId}:${row.amountMinor}`).sort();
  assert.deepEqual(pairs, ['n->a:100000', 's->n:100000']);
  assert.equal(
    summary.transfers.some((row) => row.fromId === 's' && row.toId === 'a'),
    false,
  );
  assert.equal(summary.balances.a, 100000);
  assert.equal(summary.balances.n, 0);
  assert.equal(summary.balances.s, -100000);
});

test('возврат гасит только свою пару; чужой расходный долг остаётся', () => {
  const t = trip(
    [
      { type: OP.LOAN, amountMinor: 10000, currency: 'RUB', fromId: 'o', toId: 'n' },
      exp({
        amount: 4000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 's',
        splits: [
          { memberId: 's', amountMinor: 0 },
          { memberId: 'm', amountMinor: 4000 },
        ],
      }),
      { type: OP.SETTLEMENT, amountMinor: 10000, currency: 'RUB', fromId: 'n', toId: 'o' },
    ],
    { fxSpreadPercent: 0 },
  );
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromId, 'm');
  assert.equal(summary.transfers[0].toId, 's');
  assert.equal(summary.transfers[0].amountMinor, 4000);
});

test('два займа одной пары складываются, встречные гасятся', () => {
  const t = trip(
    [
      { type: OP.LOAN, amountMinor: 5000, currency: 'RUB', fromId: 'n', toId: 's' },
      { type: OP.LOAN, amountMinor: 3000, currency: 'RUB', fromId: 'n', toId: 's' },
      { type: OP.LOAN, amountMinor: 2000, currency: 'RUB', fromId: 's', toId: 'n' },
    ],
    { fxSpreadPercent: 0 },
  );
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromId, 's');
  assert.equal(summary.transfers[0].toId, 'n');
  assert.equal(summary.transfers[0].amountMinor, 6000);
});

test('переплата по займу уходит в расходный нетто', () => {
  const t = trip(
    [
      { type: OP.LOAN, amountMinor: 5000, currency: 'RUB', fromId: 'n', toId: 's' },
      { type: OP.SETTLEMENT, amountMinor: 8000, currency: 'RUB', fromId: 's', toId: 'n' },
    ],
    { fxSpreadPercent: 0 },
  );
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromId, 'n');
  assert.equal(summary.transfers[0].toId, 's');
  assert.equal(summary.transfers[0].amountMinor, 3000);
});

test('связи пары не сливают балансы — расчёт личный', () => {
  const t = trip([
    exp({
      amount: 10000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [
        { memberId: 'n', amountMinor: 5000 },
        { memberId: 'o', amountMinor: 5000 },
      ],
    }),
  ]);
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 5000);
  assert.equal(balances.o, -5000);
  assert.notEqual(balances.n, balances.o);
});

test('смешанный сценарий: общак + личное + долг, переводы сходятся в ноль', () => {
  const t = trip([
    { type: OP.TOPUP, amountMinor: 8_000_000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
    exp({
      amount: 480000,
      account: 'shared',
      splits: [
        { memberId: 'n', amountMinor: 120000 },
        { memberId: 'o', amountMinor: 120000 },
        { memberId: 's', amountMinor: 120000 },
        { memberId: 'm', amountMinor: 120000 },
      ],
    }),
    exp({
      amount: 65000,
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [{ memberId: 'n', amountMinor: 65000 }],
    }),
    exp({
      amount: 1800000,
      currency: 'THB',
      account: ACCOUNT.PERSONAL,
      payerId: 'o',
      splits: [
        { memberId: 'o', amountMinor: 600000 },
        { memberId: 's', amountMinor: 600000 },
        { memberId: 'm', amountMinor: 600000 },
      ],
    }),
    { type: OP.LOAN, amountMinor: 200000, currency: 'THB', fromId: 'o', toId: 's' },
  ]);
  const summary = computeTrip(t, rates, 'THB');
  const sumBal = Object.values(summary.balances).reduce((s, n) => s + n, 0);
  assert.equal(sumBal, 0);
  const loanRow = summary.transfers.find((row) => row.fromId === 's' && row.toId === 'o');
  assert.ok(loanRow, 'заём Саша → Оля должен остаться парой');
  assert.ok(loanRow.amountMinor > 0);
  const paid = summary.transfers.reduce((s, r) => s + r.amountMinor, 0);
  const positive = Object.values(summary.balances).filter((n) => n > 0).reduce((s, n) => s + n, 0);
  assert.ok(paid >= positive);
  assert.ok(summary.expenses.total > 0);
  assert.ok(summary.pot.remaining < summary.pot.deposited);
});

test('конвертация отображения итогов THB ↔ RUB', () => {
  const t = trip(
    [
      exp({
        amount: 7200000,
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [
          { memberId: 'n', amountMinor: 1800000 },
          { memberId: 'o', amountMinor: 1800000 },
          { memberId: 's', amountMinor: 1800000 },
          { memberId: 'm', amountMinor: 1800000 },
        ],
      }),
    ],
    { fxSpreadPercent: 0 },
  );
  const thb = computeTrip(t, rates, 'THB');
  const rub = computeTrip(t, rates, 'RUB');
  assert.equal(thb.expenses.total, 7_200_000);
  assert.equal(rub.expenses.total, convertMinor(7_200_000, 'THB', 'RUB', rates));
  assert.equal(rub.expenses.total, 18_720_000);
});

test('запас на обмен увеличивает рублёвый долг кредитору', () => {
  const ops = [
    exp({
      amount: 10000,
      currency: 'THB',
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [
        { memberId: 'n', amountMinor: 5000 },
        { memberId: 'o', amountMinor: 5000 },
      ],
    }),
  ];
  const flat = computeTrip(trip(ops, { fxSpreadPercent: 0 }), rates, 'RUB');
  const buffered = computeTrip(trip(ops, { fxSpreadPercent: 3 }), rates, 'RUB');
  assert.ok(buffered.balances.n > flat.balances.n);
  assert.ok(buffered.balances.o < flat.balances.o);
  assert.equal(flat.consumedAll.n + flat.consumedAll.o, convertMinor(10000, 'THB', 'RUB', rates));
});

test('оплатил из своих — без пополнения кассы', () => {
  const t = trip(
    [
      { type: OP.TOPUP, amountMinor: 80000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
      exp({
        amount: 12000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [
          { memberId: 'n', amountMinor: 3000 },
          { memberId: 'o', amountMinor: 3000 },
          { memberId: 's', amountMinor: 3000 },
          { memberId: 'm', amountMinor: 3000 },
        ],
      }),
    ],
    { fxSpreadPercent: 0 },
  );
  const { paidOut, paidPersonal, consumedAll, balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(paidPersonal.n, 12000);
  assert.equal(paidOut.n, 12000);
  assert.equal(paidOut.o, 0);
  assert.equal(consumedAll.n, 3000);
  assert.equal(balances.n, 9000);
  assert.equal(balances.o, -3000);
});

test('пополнение кассы не считается расходом в балансах', () => {
  const t = trip([{ type: OP.TOPUP, amountMinor: 8_000_000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] }]);
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  for (const id of ['n', 'o', 's', 'm']) {
    assert.equal(summary.consumedAll[id], 0);
    assert.equal(summary.paidOut[id], 0);
  }
  assert.equal(summary.expenses.total, 0);
  assert.equal(summary.pot.deposited, 8_000_000);
  assert.equal(summary.pot.spent, 0);
  assert.equal(summary.pot.remaining, 8_000_000);
});

test('итоги учитывают только потраченную кассу, не пополнение', () => {
  const t = trip(
    [
      { type: OP.TOPUP, amountMinor: 8_000_000, currency: 'RUB', contributorIds: ['n', 'o', 's', 'm'] },
      exp({
        amount: 1_000_000,
        currency: 'RUB',
        account: ACCOUNT.SHARED,
        splits: [
          { memberId: 'n', amountMinor: 250000 },
          { memberId: 'o', amountMinor: 250000 },
          { memberId: 's', amountMinor: 250000 },
          { memberId: 'm', amountMinor: 250000 },
        ],
      }),
    ],
    { fxSpreadPercent: 0, meId: 'n' },
  );
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  assert.equal(expenses.total, 1_000_000);
  assert.equal(expenses.consumed.n, 250000);
  assert.equal(expenses.consumed.o, 250000);
  assert.equal(expenses.consumed.s, 250000);
  assert.equal(expenses.consumed.m, 250000);
  const fromPotSum = ['n', 'o', 's', 'm'].reduce((s, id) => s + (expenses.consumedFromPot[id] || 0), 0);
  assert.equal(fromPotSum, 1_000_000);
  const view = spendForViewer(t, expenses);
  assert.equal(view.fromPot, 500000);
  assert.equal(view.mine, 250000);
  assert.notEqual(expenses.total, 8_000_000);
  const pot = computePot(t, { RUB: 1 }, 'RUB');
  assert.equal(pot.deposited, 8_000_000);
  assert.equal(pot.spent, 1_000_000);
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assert.equal(summary.consumedAll.n, 250000);
});

test('когда все рассчитались, балансы в нуле', () => {
  const t = trip(
    [
      exp({
        amount: 12000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [
          { memberId: 'n', amountMinor: 3000 },
          { memberId: 'o', amountMinor: 3000 },
          { memberId: 's', amountMinor: 3000 },
          { memberId: 'm', amountMinor: 3000 },
        ],
      }),
      { type: OP.LOAN, amountMinor: 5000, currency: 'RUB', fromId: 'o', toId: 's' },
    ],
    { fxSpreadPercent: 0 },
  );
  const first = computeTrip(t, { RUB: 1 }, 'RUB');
  assert.ok(first.transfers.length >= 2);
  for (const row of first.transfers) {
    t.operations.push({
      type: OP.SETTLEMENT,
      amountMinor: row.amountMinor,
      currency: 'RUB',
      fromId: row.fromId,
      toId: row.toId,
    });
  }
  const after = computeTrip(t, { RUB: 1 }, 'RUB');
  for (const id of ['n', 'o', 's', 'm']) {
    assert.equal(after.balances[id], 0);
  }
  assert.equal(after.transfers.length, 0);
});

test('за себя: только мой расход, долгов нет', () => {
  const t = trip(
    [
      exp({
        amount: 5000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        forSelf: true,
        splits: [{ memberId: 'n', amountMinor: 5000 }],
      }),
      exp({
        amount: 8000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [
          { memberId: 'n', amountMinor: 4000 },
          { memberId: 'o', amountMinor: 4000 },
        ],
      }),
    ],
    { fxSpreadPercent: 0, meId: 'n' },
  );
  const { balances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 4000);
  assert.equal(balances.o, -4000);
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  assert.equal(expenses.selfTotal, 5000);
  assert.equal(expenses.consumed.n, 9000);
  const view = spendForViewer(t, expenses);
  assert.equal(view.mine, 9000);
  assert.equal(view.linked.length, 1);
  assert.equal(view.linked[0].id, 'o');
  assert.equal(view.linked[0].amountMinor, 4000);
  assert.equal(view.combined, 13000);
  assert.equal(view.perPerson, 4000);
});

test('итоги по категориям: сумма мои+связанные', () => {
  const t = trip(
    [
      exp({
        amount: 8000,
        currency: 'RUB',
        category: 'food',
        splits: [
          { memberId: 'n', amountMinor: 2000 },
          { memberId: 'o', amountMinor: 2000 },
          { memberId: 's', amountMinor: 2000 },
          { memberId: 'm', amountMinor: 2000 },
        ],
      }),
      exp({
        amount: 4000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        category: 'taxi',
        splits: [{ memberId: 'n', amountMinor: 4000 }],
      }),
    ],
    { fxSpreadPercent: 0, meId: 'n' },
  );
  const expenses = computeExpenses(t, { RUB: 1 }, 'RUB');
  assert.equal(expenses.byCategory.food, 8000);
  assert.equal(expenses.byCategory.taxi, 4000);
  const view = spendForViewer(t, expenses);
  assert.equal(view.byCategory.food, 4000);
  assert.equal(view.byCategory.taxi, 4000);
  assert.equal(view.byCategory.housing, undefined);
  assert.equal(view.byCategoryMine.food, 2000);
  assert.equal(view.byCategoryMine.taxi, 4000);
  assert.equal(view.fromPot, 4000);
  assert.equal(view.linkedSum, 2000);
});

function assertZeroSumAndClosed(summary) {
  const ids = Object.keys(summary.balances);
  const sum = ids.reduce((s, id) => s + summary.balances[id], 0);
  assert.equal(sum, 0);
  const net = Object.fromEntries(ids.map((id) => [id, 0]));
  for (const row of summary.transfers) {
    net[row.fromId] = (net[row.fromId] || 0) - row.amountMinor;
    net[row.toId] = (net[row.toId] || 0) + row.amountMinor;
  }
  for (const id of ids) assert.equal(net[id] || 0, summary.balances[id], `transfer net ${id}`);
}

test('личный расход: Алена должна Никите 45, не третьему', () => {
  const t = {
    baseCurrency: 'RUB',
    localCurrency: 'CNY',
    fxSpreadPercent: 0,
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'a', name: 'Алена' },
    ],
    operations: [
      exp({
        amount: 9000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        paidShares: [
          { memberId: 'n', amountMinor: 9000 },
          { memberId: 'a', amountMinor: 0 },
        ],
        splits: [
          { memberId: 'n', amountMinor: 4500 },
          { memberId: 'a', amountMinor: 4500 },
        ],
      }),
    ],
    rates: { perRub: { RUB: 1, CNY: 12.6 } },
  };
  const summary = computeTrip(t, { RUB: 1, CNY: 12.6 }, 'RUB');
  assert.equal(summary.balances.n, 4500);
  assert.equal(summary.balances.a, -4500);
  assertZeroSumAndClosed(summary);
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromId, 'a');
  assert.equal(summary.transfers[0].toId, 'n');
  assert.equal(summary.transfers[0].amountMinor, 4500);
});

test('Ирина крупнейший кредитор, но доля Алены всё равно Никите', () => {
  const t = {
    baseCurrency: 'RUB',
    localCurrency: 'RUB',
    fxSpreadPercent: 0,
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'a', name: 'Алена' },
      { id: 's', name: 'Саня' },
      { id: 'i', name: 'Ирина' },
    ],
    operations: [
      exp({
        amount: 8000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'i',
        splits: [
          { memberId: 'n', amountMinor: 4000 },
          { memberId: 's', amountMinor: 4000 },
        ],
      }),
      exp({
        amount: 9000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        paidShares: [
          { memberId: 'n', amountMinor: 9000 },
          { memberId: 'a', amountMinor: 0 },
        ],
        splits: [
          { memberId: 'n', amountMinor: 4500 },
          { memberId: 'a', amountMinor: 4500 },
        ],
      }),
    ],
    rates: { perRub: { RUB: 1 } },
  };
  const { balances, expenseBalances } = computeBalances(t, { RUB: 1 }, 'RUB');
  assert.equal(balances.n, 500);
  assert.equal(balances.a, -4500);
  assert.equal(balances.s, -4000);
  assert.equal(balances.i, 8000);
  const greedy = minTransfers(expenseBalances);
  assert.ok(
    greedy.some((row) => row.fromId === 'a' && row.toId === 'i'),
    'старый minTransfers отправил бы Алену к Ирине',
  );
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assertZeroSumAndClosed(summary);
  const aToN = summary.transfers.find((row) => row.fromId === 'a' && row.toId === 'n');
  assert.ok(aToN);
  assert.equal(aToN.amountMinor, 4500);
  assert.equal(
    summary.transfers.some((row) => row.fromId === 'a' && row.toId === 'i'),
    false,
  );
});

test('несколько плательщиков: неоплаченная доля пропорциональна излишку', () => {
  const owed = new Map();
  assignDebtsToPayers(
    owed,
    [
      { memberId: 'n', amountMinor: 6000 },
      { memberId: 'o', amountMinor: 4000 },
    ],
    [
      { memberId: 'n', amountMinor: 2500 },
      { memberId: 'o', amountMinor: 2500 },
      { memberId: 's', amountMinor: 5000 },
    ],
  );
  const rows = [...owed.entries()].map(([k, amount]) => {
    const [fromId, toId] = k.split('\0');
    return { fromId, toId, amount };
  });
  const toN = rows.find((row) => row.fromId === 's' && row.toId === 'n');
  const toO = rows.find((row) => row.fromId === 's' && row.toId === 'o');
  assert.equal(toN.amount, 3500);
  assert.equal(toO.amount, 1500);
  assert.equal(
    rows.some((row) => row.fromId === row.toId),
    false,
  );
});

test('касса без доплаты не даёт личных переводов', () => {
  const t = trip([
    { type: OP.TOPUP, amountMinor: 20000, currency: 'RUB', contributorIds: ['n', 'o'] },
    exp({
      amount: 8000,
      currency: 'RUB',
      account: ACCOUNT.SHARED,
      splits: [
        { memberId: 'n', amountMinor: 4000 },
        { memberId: 'o', amountMinor: 4000 },
      ],
    }),
  ]);
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assertZeroSumAndClosed(summary);
  assert.equal(summary.transfers.length, 0);
});

test('недостача кассы: долг доплатившему, не жадному кредитору', () => {
  const t = {
    baseCurrency: 'RUB',
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'a', name: 'Алена' },
      { id: 'i', name: 'Ирина' },
    ],
    operations: [
      exp({
        amount: 10000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'i',
        splits: [{ memberId: 'i', amountMinor: 0 }, { memberId: 'n', amountMinor: 10000 }],
      }),
      { type: OP.TOPUP, amountMinor: 4000, currency: 'RUB', contributorIds: ['n', 'a'] },
      exp({
        amount: 10000,
        currency: 'RUB',
        account: ACCOUNT.SHARED,
        coverShares: [{ memberId: 'n', amountMinor: 6000 }],
        splits: [
          { memberId: 'n', amountMinor: 5000 },
          { memberId: 'a', amountMinor: 5000 },
        ],
      }),
    ],
    rates: { perRub: { RUB: 1 } },
  };
  const summary = computeTrip(t, { RUB: 1 }, 'RUB');
  assertZeroSumAndClosed(summary);
  const aToN = summary.transfers.find((row) => row.fromId === 'a' && row.toId === 'n');
  assert.ok(aToN);
  assert.equal(aToN.amountMinor, 3000);
  assert.equal(
    summary.transfers.some((row) => row.fromId === 'a' && row.toId === 'i'),
    false,
  );
});

test('зафиксированный возврат в CNY не плывёт с курсом, расход — плывёт', () => {
  const baseTrip = {
    baseCurrency: 'RUB',
    localCurrency: 'CNY',
    fxSpreadPercent: 3,
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'a', name: 'Алена' },
    ],
    rates: { perRub: { RUB: 1, CNY: 10 } },
  };
  const locked = lockSettlementBaseMinor(10000, 'CNY', baseTrip, baseTrip.rates.perRub);
  assert.equal(locked, convertMinor(10000, 'CNY', 'RUB', viewRatesForTrip(baseTrip, baseTrip.rates.perRub)));
  assert.equal(locked, 103000);
  const ops = [
    exp({
      amount: 103000,
      currency: 'RUB',
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [{ memberId: 'a', amountMinor: 103000 }],
    }),
    {
      type: OP.SETTLEMENT,
      amountMinor: 10000,
      currency: 'CNY',
      fromId: 'a',
      toId: 'n',
      fixedBaseMinor: locked,
    },
    exp({
      amount: 10000,
      currency: 'CNY',
      account: ACCOUNT.PERSONAL,
      payerId: 'n',
      splits: [{ memberId: 'a', amountMinor: 10000 }],
    }),
  ];
  const settleOnly = ops.slice(0, 2);
  const closedAtLock = computeTrip({ ...baseTrip, operations: settleOnly }, baseTrip.rates.perRub, 'RUB');
  assert.equal(closedAtLock.balances.a, 0);
  assert.equal(closedAtLock.balances.n, 0);
  assert.equal(closedAtLock.transfers.length, 0);

  const later = {
    ...baseTrip,
    fxSpreadPercent: 0,
    rates: { perRub: { RUB: 1, CNY: 20 } },
    operations: ops,
  };
  const stillClosed = computeTrip({ ...later, operations: settleOnly }, later.rates.perRub, 'RUB');
  assert.equal(stillClosed.balances.a, 0);
  assert.equal(stillClosed.transfers.length, 0);
  assert.equal(settlementAmountIn(ops[1], 'RUB', viewRatesForTrip(later, later.rates.perRub)), locked);

  const after = computeTrip(later, later.rates.perRub, 'RUB');
  const liveExpense = convertMinor(10000, 'CNY', 'RUB', viewRatesForTrip(later, later.rates.perRub));
  assert.equal(liveExpense, 200000);
  assert.notEqual(liveExpense, locked);
  assert.equal(after.balances.a, -liveExpense);
  assert.equal(after.balances.n, liveExpense);
  const aToN = after.transfers.find((row) => row.fromId === 'a' && row.toId === 'n');
  assert.ok(aToN);
  assert.equal(aToN.amountMinor, liveExpense);
});

test('возврат без фиксации считает живой курс', () => {
  const t = {
    baseCurrency: 'RUB',
    localCurrency: 'CNY',
    fxSpreadPercent: 0,
    members: [
      { id: 'n', name: 'Никита' },
      { id: 'a', name: 'Алена' },
    ],
    rates: { perRub: { RUB: 1, CNY: 10 } },
    operations: [
      exp({
        amount: 200000,
        currency: 'RUB',
        account: ACCOUNT.PERSONAL,
        payerId: 'n',
        splits: [{ memberId: 'a', amountMinor: 200000 }],
      }),
      { type: OP.SETTLEMENT, amountMinor: 10000, currency: 'CNY', fromId: 'a', toId: 'n' },
    ],
  };
  assert.equal(hasFixedSettlementBase(t.operations[1]), false);
  const first = computeTrip(t, t.rates.perRub, 'RUB');
  assert.equal(first.balances.a, -100000);
  t.rates.perRub.CNY = 20;
  const second = computeTrip(t, t.rates.perRub, 'RUB');
  assert.equal(second.balances.a, 0);
});

test('Шанхай op1–op9: зафиксированные 1000 元 закрывают 11800 и 12850 ₽', () => {
  const raw = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/shanghai-13-18-op1-op9.json'), 'utf8'),
  );
  const t = normalizeTrip(raw.trips[0]);
  t.fxSpreadPercent = 2;
  t.rates.perRub.CNY = 12.3578;
  const sanya = t.operations.find((op) => op.id === 'op6');
  const irina = t.operations.find((op) => op.id === 'op7');
  sanya.fixedBaseMinor = 1_285_000;
  irina.fixedBaseMinor = 1_180_000;
  const view = viewRatesForTrip(t, t.rates.perRub);
  const { balances } = computeBalances(t, view, 'RUB');
  assert.equal(balances.m3, 0);
  assert.equal(balances.m4, 0);
  const summary = computeTrip(t, t.rates.perRub, 'CNY');
  assert.equal(summary.balances.m3, 0);
  assert.equal(summary.balances.m4, 0);
  assert.notEqual(summary.balances.m2, 0);
  const only = summary.transfers.filter((row) => row.amountMinor > 0);
  assert.equal(only.length, 1);
  assert.equal(only[0].fromId, 'm2');
  assert.equal(only[0].toId, 'm1');
  assert.equal(only[0].amountDisplay, 4500);
  const unlocked = normalizeTrip(raw.trips[0]);
  unlocked.fxSpreadPercent = 2;
  unlocked.rates.perRub.CNY = 12.3578;
  const live = computeTrip(unlocked, unlocked.rates.perRub, 'CNY');
  assert.notEqual(live.balances.m3, 0);
  assert.notEqual(live.balances.m4, 0);
});
