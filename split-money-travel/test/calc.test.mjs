import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCOUNT, computeBalances, computePot, computeTrip, minTransfers, OP, previewExpense } from '../js/calc.js';
import { convertMinor } from '../js/money.js';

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

function exp({ amount, currency = 'THB', account = 'shared', payerId = null, payerIds, paidShares, coverShares, splits, category = 'food', description = '' }) {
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
  const t = trip([
    { type: OP.LOAN, amountMinor: 200000, currency: 'THB', fromId: 'o', toId: 's' },
    { type: OP.SETTLEMENT, amountMinor: 50000, currency: 'THB', fromId: 's', toId: 'o' },
  ]);
  const { balances } = computeBalances(t, rates, 'RUB');
  const remainThb = convertMinor(balances.o, 'RUB', 'THB', rates);
  assert.equal(remainThb, 150000);
  assert.equal(balances.s, -balances.o);
  const transfers = minTransfers(balances);
  assert.equal(transfers[0].fromId, 's');
  assert.equal(transfers[0].toId, 'o');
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
  const paid = summary.transfers.reduce((s, r) => s + r.amountMinor, 0);
  const positive = Object.values(summary.balances).filter((n) => n > 0).reduce((s, n) => s + n, 0);
  assert.equal(paid, positive);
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
