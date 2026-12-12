import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  convertMinor,
  currencySymbol,
  currencyPickerCodes,
  displayCycle,
  extraCycleOptions,
  equalizeSelected,
  formatMoney,
  nextDisplayCurrency,
  parseAmountInput,
  amountInputText,
  isPositiveMinor,
  selectedIdsAfterAmount,
  whoMemberCount,
  quickCurrencyOrder,
  ratesWithSpread,
  secondaryDisplayCurrency,
  splitDiff,
  splitEvenly,
  splitsBalanced,
  scaleSplits,
  splitsForMembers,
  splitsSum,
  toMinor,
} from '../js/money.js';

test('parseAmountInput accepts spaces and comma', () => {
  assert.equal(parseAmountInput('4 800'), 480000);
  assert.equal(parseAmountInput('4800,50'), 480050);
  assert.equal(parseAmountInput('10 000.25'), 1000025);
  assert.equal(parseAmountInput(''), null);
  assert.equal(parseAmountInput('abc'), null);
  assert.equal(parseAmountInput('0.5'), 50);
  assert.equal(parseAmountInput('0,5'), 50);
  assert.equal(parseAmountInput('0.'), 0);
  assert.equal(parseAmountInput('0,'), 0);
});

test('amountInputText leaves zero empty for placeholder', () => {
  assert.equal(amountInputText(0), '');
  assert.equal(amountInputText(null), '');
  assert.equal(amountInputText(50), '0,5');
  assert.match(amountInputText(480000), /4\s?800/);
});

test('toMinor rounds to cents', () => {
  assert.equal(toMinor(4800), 480000);
  assert.equal(toMinor(12.345), 1235);
});

test('formatMoney groups ru-RU and minus sign', () => {
  assert.match(formatMoney(4850000, 'RUB'), /48 500/);
  assert.match(formatMoney(4850000, 'RUB'), /₽/);
  assert.equal(formatMoney(-200000, 'THB').includes('−'), true);
  assert.equal(formatMoney(1100000, 'THB', { withSign: true }).startsWith('+'), true);
});

test('convertMinor THB 2.60 → RUB exact', () => {
  const rates = { RUB: 1, THB: 2.6, USD: 80 };
  assert.equal(convertMinor(480000, 'THB', 'RUB', rates), 1_248_000);
  assert.equal(convertMinor(1_248_000, 'RUB', 'THB', rates), 480000);
  assert.equal(convertMinor(10000, 'USD', 'RUB', rates), 800000);
  assert.equal(convertMinor(100, 'RUB', 'RUB', rates), 100);
});

test('splitEvenly distributes remainder in cents', () => {
  const rows = splitEvenly(100, ['a', 'b', 'c']);
  assert.equal(splitsSum(rows), 100);
  assert.deepEqual(rows.map((r) => r.amountMinor).sort((a, b) => a - b), [33, 33, 34]);
});

test('equal split of 10 000 among 4', () => {
  const rows = splitEvenly(1_000_000, ['a', 'b', 'c', 'd']);
  assert.equal(splitsSum(rows), 1_000_000);
  assert.ok(rows.every((r) => r.amountMinor === 250000));
});

test('manual split: one 2 000, rest even of 10 000 / 4', () => {
  const locked = splitsForMembers(1_000_000, ['a', 'b', 'c', 'd'], [{ memberId: 'a', amountMinor: 200000 }]);
  assert.equal(locked.diff, 800000);
  assert.equal(splitsBalanced(1_000_000, locked.splits), false);
  const restIds = ['b', 'c', 'd'];
  const rest = equalizeSelected(800000, restIds).splits;
  const all = [{ memberId: 'a', amountMinor: 200000 }, ...rest];
  assert.equal(splitsSum(all), 1_000_000);
  assert.ok(splitsBalanced(1_000_000, all));
  const amounts = rest.map((r) => r.amountMinor).sort((a, b) => a - b);
  assert.deepEqual(amounts, [266666, 266667, 266667]);
});

test('splitDiff leftover and overflow', () => {
  assert.equal(splitDiff(1000, [{ amountMinor: 400 }, { amountMinor: 400 }]), 200);
  assert.equal(splitDiff(1000, [{ amountMinor: 600 }, { amountMinor: 500 }]), -100);
  assert.equal(splitDiff(1000, [{ amountMinor: 500 }, { amountMinor: 500 }]), 0);
});

test('scaleSplits keeps proportions and total', () => {
  const out = scaleSplits(
    [
      { memberId: 'a', amountMinor: 3000 },
      { memberId: 'b', amountMinor: 3000 },
      { memberId: 'c', amountMinor: 3000 },
      { memberId: 'd', amountMinor: 3000 },
    ],
    4000,
  );
  assert.equal(splitsSum(out), 4000);
  assert.ok(out.every((row) => row.amountMinor === 1000));
});

test('currency cycle defaults to home + trip, extras after', () => {
  assert.deepEqual(quickCurrencyOrder('RUB', 'THB'), ['RUB', 'THB']);
  assert.deepEqual(quickCurrencyOrder('USD', 'EUR'), ['USD', 'EUR']);
  assert.deepEqual(quickCurrencyOrder('CNY', 'CNY'), ['CNY']);
  assert.deepEqual(quickCurrencyOrder('RUB', 'THB', ['USD']), ['RUB', 'THB', 'USD']);
  assert.deepEqual(displayCycle('RUB', 'THB', []), ['RUB', 'THB']);
  assert.deepEqual(displayCycle('RUB', 'THB', ['EUR']), ['RUB', 'THB', 'EUR']);
  assert.deepEqual(displayCycle('RUB', 'THB', ['USD', 'RUB']), ['RUB', 'THB', 'USD']);
  assert.equal(nextDisplayCurrency('RUB', ['RUB', 'THB']), 'THB');
  assert.equal(nextDisplayCurrency('THB', ['RUB', 'THB']), 'RUB');
});

test('USD and EUR are extra options, not locked', () => {
  const extras = extraCycleOptions('RUB', 'THB');
  assert.ok(extras.includes('USD'));
  assert.ok(extras.includes('EUR'));
  assert.equal(extras.includes('RUB'), false);
  assert.equal(extras.includes('THB'), false);
  assert.deepEqual(currencyPickerCodes('RUB', 'THB', [], 'USD'), ['RUB', 'THB', 'USD']);
  assert.deepEqual(currencyPickerCodes('RUB', 'THB', ['EUR'], 'EUR'), ['RUB', 'THB', 'EUR']);
});

test('yuan uses 元, yen keeps ¥', () => {
  assert.equal(currencySymbol('CNY'), '元');
  assert.equal(currencySymbol('JPY'), '¥');
  assert.match(formatMoney(10000, 'CNY'), /元/);
  assert.equal(formatMoney(10000, 'CNY').includes('CN¥'), false);
});

test('click cycle follows displayCycle list', () => {
  assert.equal(nextDisplayCurrency('USD', ['RUB', 'THB']), 'RUB');
  assert.equal(nextDisplayCurrency('EUR', ['RUB', 'THB', 'EUR']), 'RUB');
});

test('secondary line: trip under home, home under anything else', () => {
  assert.equal(secondaryDisplayCurrency('RUB', 'RUB', 'THB'), 'THB');
  assert.equal(secondaryDisplayCurrency('THB', 'RUB', 'THB'), 'RUB');
  assert.equal(secondaryDisplayCurrency('USD', 'RUB', 'THB'), 'RUB');
  assert.equal(secondaryDisplayCurrency('RUB', 'RUB', 'RUB'), null);
});

test('spread makes foreign currency cost more rubles', () => {
  const cb = { RUB: 1, THB: 2.6, USD: 80 };
  const view = ratesWithSpread(cb, 3);
  assert.equal(convertMinor(10000, 'THB', 'RUB', cb), 26000);
  assert.equal(convertMinor(10000, 'THB', 'RUB', view), 26780);
  assert.ok(convertMinor(10000, 'RUB', 'THB', view) < convertMinor(10000, 'RUB', 'THB', cb));
});

test('Поровну restores equal shares', () => {
  const { splits, diff } = equalizeSelected(480000, ['n', 'o', 's', 'm']);
  assert.equal(diff, 0);
  assert.ok(splits.every((r) => r.amountMinor === 120000));
});

test('isPositiveMinor treats empty and 0 as off', () => {
  assert.equal(isPositiveMinor(0), false);
  assert.equal(isPositiveMinor(null), false);
  assert.equal(isPositiveMinor(''), false);
  assert.equal(isPositiveMinor(1), true);
  assert.equal(isPositiveMinor(120000), true);
});

test('whoMemberCount: all / pick / self', () => {
  assert.equal(whoMemberCount({ whoMode: 'all', memberCount: 4, selectedIds: ['a'] }), 4);
  assert.equal(whoMemberCount({ whoMode: 'pick', memberCount: 4, selectedIds: ['a', 'b'] }), 2);
  assert.equal(whoMemberCount({ whoMode: 'self', memberCount: 4, selectedIds: ['a'] }), 1);
  assert.equal(whoMemberCount({ whoMode: 'pick', memberCount: 4, selectedIds: [] }), 0);
});

test('selectedIdsAfterAmount adds on > 0 and drops 0 except last', () => {
  assert.deepEqual(
    selectedIdsAfterAmount({ selectedIds: ['a', 'b', 'c', 'd'], memberId: 'd', amountMinor: 0 }).sort(),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    selectedIdsAfterAmount({ selectedIds: ['a', 'b'], memberId: 'c', amountMinor: 500 }).sort(),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    selectedIdsAfterAmount({ selectedIds: ['a'], memberId: 'a', amountMinor: 0 }),
    ['a'],
  );
});
