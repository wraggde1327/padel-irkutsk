import { ACCOUNT, computeTrip, expensePayerIds, previewExpense, spendForViewer } from './calc.js';
import { icon, opIconName } from './icons.js';
import { CATEGORIES, categoryById, ru, t } from './i18n.js';
import {
  amountInputText,
  convertMinor,
  CURRENCIES,
  displayCycle,
  extraCycleOptions,
  FX_SPREAD_PRESETS,
  formatMoney,
  formatRate,
  POPULAR_CURRENCIES,
  currencyPickerCodes,
  ratesWithSpread,
  secondaryDisplayCurrency,
  splitDiff,
  splitsBalanced,
  splitsSum,
  currencySymbol,
  isPositiveMinor,
  whoMemberCount,
  tripSpreadPercent,
  viewRatesForTrip,
} from './money.js';
import {
  formatDateRange,
  headerDateLabel,
  initials,
  joinNames,
  linkForMember,
  memberName,
  pairPartnerName,
  ruPeople,
  ruTransfers,
} from './format.js';
import { activeTrip } from './state.js';

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function currencyMenu({ selected, codes, action, open, menuId = 'display' }) {
  const list = Array.isArray(codes) && codes.length ? codes : [selected].filter(Boolean);
  return `<div class="ccy-menu${open ? ' is-open' : ''}" data-testid="ccy-menu">
    <button class="ccy-menu-btn" type="button" data-action="cycle-or-pick-ccy" data-menu="${esc(menuId)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${esc(ru.ccyPressHint)}">
      <span>${esc(currencySymbol(selected))}</span>
      ${icon('down', 14)}
    </button>
    ${
      open
        ? `<div class="ccy-menu-list" role="listbox">
      ${list
        .map((code) => {
          const meta = CURRENCIES.find((item) => item.code === code);
          const on = code === selected ? ' is-on' : '';
          return `<button class="ccy-menu-item${on}" type="button" role="option" data-action="${esc(action)}" data-code="${esc(code)}">
            <span class="ccy-sym">${esc(currencySymbol(code))}</span>
            <span>${esc(code)}</span>
            <span class="muted">${esc(meta?.name || '')}</span>
          </button>`;
        })
        .join('')}
    </div>`
        : ''
    }
  </div>`;
}

function topBar({ eyebrow, title, back, extra }) {
  return `
    <header class="top">
      <div class="top-row">
        ${back ? `<button class="icon-btn" type="button" data-action="${esc(back)}" aria-label="${esc(ru.back)}">${icon('back', 18)}</button>` : '<span class="icon-btn is-ghost"></span>'}
        <div class="top-title">
          ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
          <h1>${title}</h1>
        </div>
        ${extra || '<span class="icon-btn is-ghost"></span>'}
      </div>
    </header>`;
}

function toastHtml(message) {
  if (!message) return '';
  return `<div class="toast" role="status">${esc(message)}</div>`;
}

function tabsHtml(active) {
  const items = [
    { id: 'home', label: ru.tabHome, icon: 'home' },
    { id: 'accounts', label: ru.tabAccounts, icon: 'card' },
    { id: 'results', label: ru.tabResults, icon: 'bars' },
  ];
  return `
    <nav class="tabs" aria-label="Разделы">
      ${items
        .map(
          (item) => `
        <button class="tab${item.id === active ? ' is-on' : ''}" type="button" data-action="tab" data-tab="${item.id}">
          ${icon(item.icon, 26)}
          <span>${esc(item.label)}</span>
        </button>`,
        )
        .join('')}
    </nav>`;
}

function moneyPair({
  amountMinor,
  fromCode,
  trip,
  display,
  clickable = false,
  withSign = false,
  align = 'start',
  extraClass = '',
  layout = 'stack',
  testid = 'money-pair',
}) {
  const view = viewRatesForTrip(trip);
  const home = trip.baseCurrency;
  const local = trip.localCurrency;
  const primary = display || home;
  const secondary = secondaryDisplayCurrency(primary, home, local);
  const main = convertMinor(amountMinor, fromCode, primary, view);
  const sub = secondary ? convertMinor(amountMinor, fromCode, secondary, view) : null;
  const slash = layout === 'slash';
  const cls = [
    'money-pair',
    slash ? 'is-slash' : '',
    clickable ? 'money-tap' : '',
    align === 'end' ? 'is-end' : 'is-start',
    extraClass,
  ]
    .filter(Boolean)
    .join(' ');
  const subHtml =
    sub == null
      ? ''
      : slash
        ? `<span class="money-slash" aria-hidden="true">/</span><span class="money-sub">${esc(formatMoney(sub, secondary, { withSign }))}</span>`
        : `<span class="money-sub">${esc(formatMoney(sub, secondary, { withSign }))}</span>`;
  const inner = `<strong class="money-main">${esc(formatMoney(main, primary, { withSign }))}</strong>${subHtml}`;
  if (clickable) {
    return `<button class="${cls}" type="button" data-action="cycle-display" data-testid="${esc(testid)}" aria-label="${esc(ru.tapToSwitch)}">${inner}</button>`;
  }
  return `<span class="${cls}" data-testid="${esc(testid)}">${inner}</span>`;
}

function rateCaption(trip) {
  const local = trip.localCurrency;
  const home = trip.baseCurrency || 'RUB';
  const cb = Number(trip.rates.perRub[local]);
  const spread = tripSpreadPercent(trip);
  const view = ratesWithSpread(trip.rates.perRub, spread)[local];
  if (!cb || local === home) return '';
  if (!spread) return `1 ${local} = ${formatRate(cb)} ${home}`;
  return `${ru.spreadCbr} 1 ${local} = ${formatRate(cb)} ${home} · ${ru.spreadCalc} ${formatRate(view)} ${home} (+${spread}%)`;
}

function potCard(trip, summary, display, { compact = false, ratesStatus = '' } = {}) {
  const pot = summary.pot;
  const pct = Math.round(pot.ratio * 1000) / 10;
  const caption = rateCaption(trip);
  return `
    <section class="card pot-card" data-testid="pot-card">
      <div class="pot-head">
        <div class="pot-copy">
          <p class="card-kicker">${esc(ru.potTitle)}</p>
          ${moneyPair({
            amountMinor: pot.remaining,
            fromCode: pot.currency,
            trip,
            display,
            extraClass: 'sum-pair',
            layout: 'slash',
          })}
          <div class="rate-line">
            ${caption ? `<p class="muted small rate-text" data-testid="rate-caption">${esc(caption)}</p>` : ''}
            <button class="icon-btn rate-ico" type="button" data-action="refresh-rates" aria-label="${esc(ru.refreshRates)}">${icon('refresh', 12)}</button>
            <button class="icon-btn rate-ico" type="button" data-action="open-rates" aria-label="${esc(ru.editRates)}">${icon('pen', 12)}</button>
          </div>
          ${ratesStatus ? `<p class="muted small">${esc(ratesStatus)}</p>` : ''}
        </div>
        <button class="plus-btn" type="button" data-action="open-topup" aria-label="${esc(ru.topupTitle)}">${icon('plus', 16)}</button>
      </div>
      ${compact ? '' : `
      <div class="stat-row">
        <span>${esc(ru.deposited)} ${esc(formatMoney(pot.deposited, pot.currency))}</span>
        <span>${esc(ru.spentFromPot)} ${esc(formatMoney(pot.spent, pot.currency))}</span>
      </div>`}
      <div class="pot-bar" role="img" aria-label="${esc(ru.deposited)} ${pct}% ${esc(ru.potTitle)}">
        <div class="pot-bar-fill" style="width:${Math.max(0, Math.min(100, pct))}%"></div>
      </div>
    </section>`;
}

function expensesCard(trip, summary, open, display) {
  const { expenses } = summary;
  const rows = trip.members
    .map((m) => ({ name: m.name, amount: expenses.consumed[m.id] || 0 }))
    .sort((a, b) => b.amount - a.amount);
  return `
    <section class="card">
      <div class="file-card-toggle">
        <div>
          <p class="card-kicker">${esc(ru.periodExpenses)}</p>
          ${moneyPair({
            amountMinor: expenses.total,
            fromCode: expenses.currency,
            trip,
            display,
            extraClass: 'sum-pair',
            layout: 'slash',
          })}
        </div>
        <button class="icon-btn ghost" type="button" data-action="toggle-expenses" aria-expanded="${open ? 'true' : 'false'}" aria-label="${esc(ru.periodExpenses)}">
          <span class="file-card-chevron${open ? ' is-open' : ''}">${icon('down', 16)}</span>
        </button>
      </div>
      ${
        open
          ? `<div class="who-grid" data-testid="who-spent">
        ${rows
          .map(
            (row) => `<div class="who-cell">
              <span>${esc(row.name)}</span>
              ${moneyPair({
                amountMinor: row.amount,
                fromCode: expenses.currency,
                trip,
                display,
                extraClass: 'tiny-pair',
                layout: 'slash',
              })}
            </div>`,
          )
          .join('')}
      </div>`
          : ''
      }
    </section>`;
}

function opSubtitle(trip, op) {
  if (op.type === 'expense') {
    const cat = categoryById(op.category);
    const acc = op.account === 'personal' ? ru.personalAccount : ru.sharedAccount;
    return `${cat.label} · ${acc}`;
  }
  if (op.type === 'topup') return ru.opTopup;
  if (op.type === 'loan') {
    return `${ru.opLoan} · ${memberName(trip, op.toId)} ← ${memberName(trip, op.fromId)}`;
  }
  if (op.type === 'settlement') {
    return `${ru.opSettlement} · ${memberName(trip, op.fromId)} → ${memberName(trip, op.toId)}`;
  }
  return '';
}

function opWhoFor(trip, op) {
  if (op.type !== 'expense') return '';
  const ids = (op.splits || []).map((row) => row.memberId).filter(Boolean);
  if (!ids.length) return '';
  const all = (trip.members || []).map((m) => m.id);
  if (all.length && ids.length === all.length && all.every((id) => ids.includes(id))) return ru.forAll;
  return ids.map((id) => memberName(trip, id)).join(', ');
}

function opTitle(trip, op) {
  if (op.description) return op.description;
  if (op.type === 'topup') return ru.opTopup;
  if (op.type === 'loan') return `${memberName(trip, op.toId)} взял в долг у ${memberName(trip, op.fromId)}`;
  if (op.type === 'settlement') return `${memberName(trip, op.fromId)} вернул ${memberName(trip, op.toId)}`;
  return categoryById(op.category).label;
}

function opGlyph(op) {
  return icon(opIconName(op), 18);
}

function opAmountClass(op) {
  if (op.type === 'topup' || op.type === 'settlement') return 'is-plus';
  if (op.type === 'loan') return 'is-loan';
  return 'is-minus';
}

function opAmountHtml(trip, op, display) {
  const signed = op.type === 'expense' ? -Math.abs(op.amountMinor) : op.amountMinor;
  return moneyPair({
    amountMinor: signed,
    fromCode: op.currency,
    trip,
    display,
    withSign: op.type === 'topup',
    align: 'end',
    extraClass: `op-amt ${opAmountClass(op)}`,
    testid: 'op-amt',
  });
}

function historyHtml(trip, openId, display) {
  const ops = [...(trip.operations || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (!ops.length) {
    return `<section><div class="section-head"><h2>${esc(ru.history)}</h2></div><div class="card muted">${esc('Пока нет операций.')}</div></section>`;
  }
  const groups = [];
  for (const op of ops) {
    const key = headerDateLabel(op.createdAt || new Date().toISOString());
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) groups.push({ key, items: [op] });
    else last.items.push(op);
  }
  return `
    <section>
      <div class="section-head">
        <h2>${esc(ru.history)}</h2>
        <span class="muted small">${esc(ru.historyAll)} · ${ops.length}</span>
      </div>
      <div class="card history-card">
        ${groups
          .map(
            (group) => `
          <p class="hist-day">${esc(group.key)}</p>
          ${group.items
            .map((op) => {
              const open = openId === op.id;
              const who = opWhoFor(trip, op);
              return `
              <div class="op-row${open ? ' is-open' : ''}" data-op-id="${esc(op.id)}">
                <button class="op-main" type="button" data-action="toggle-op" data-id="${esc(op.id)}">
                  <span class="op-ico" aria-hidden="true">${opGlyph(op)}</span>
                  <span class="op-text">
                    <strong>${esc(opTitle(trip, op))}</strong>
                    <span class="muted small">${esc(opSubtitle(trip, op))}</span>
                    ${who ? `<span class="op-who">${esc(who)}</span>` : ''}
                  </span>
                  ${opAmountHtml(trip, op, display)}
                </button>
                <button class="op-edit" type="button" data-action="edit-op" data-id="${esc(op.id)}" aria-label="${esc(ru.edit)}">${icon('pen', 18)}</button>
              </div>`;
            })
            .join('')}
        `,
          )
          .join('')}
      </div>
    </section>`;
}

function tripHome(store, trip, summary, display) {
  const eyebrow = `${esc(formatDateRange(trip.startDate, trip.endDate))} · ${esc(ruPeople(trip.members.length))}`;
  return `
    ${topBar({
      eyebrow,
      title: esc(trip.name),
      back: 'go-home',
      extra: `<div class="top-extra">
        ${currencyMenu({
          selected: display,
          codes: displayCycle(trip.baseCurrency, trip.localCurrency, trip.cycleExtraCodes),
          action: 'set-display',
          open: store.ui.ccyMenu === 'display',
          menuId: 'display',
        })}
        <button class="icon-btn" type="button" data-action="open-settings" aria-label="${esc(ru.settings)}">${icon('gear', 20)}</button>
      </div>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        ${potCard(trip, summary, display, { ratesStatus: store.ui.ratesStatus })}
        ${expensesCard(trip, summary, store.ui.expensesOpen !== false, display)}
        <div class="cta-row">
          <button class="btn btn-soft" type="button" data-action="open-expense">${esc(ru.addExpense)}</button>
          <button class="btn btn-ghost btn-compact" type="button" data-action="open-loan">${esc(ru.toLoan)}</button>
        </div>
        ${historyHtml(trip, store.ui.historyOpenId, display)}
      </div>
    </main>
  `;
}

function memberRows(trip) {
  const used = new Set();
  const blocks = [];
  for (const member of trip.members) {
    if (used.has(member.id)) continue;
    const link = linkForMember(trip, member.id);
    if (link) {
      const people = link.memberIds.map((id) => trip.members.find((m) => m.id === id)).filter(Boolean);
      people.forEach((p) => used.add(p.id));
      const kind = link.kind === 'family' ? ru.inFamily : ru.inPair;
      blocks.push(`
        <div class="member-group">
          ${people
            .map(
              (p) => `
            <button class="member-row" type="button" data-action="edit-member" data-id="${esc(p.id)}">
              <span class="avatar">${esc(initials(p.name))}</span>
              <span class="grow">
                ${nameLine(trip, p.name, p.id)}
              </span>
              <span class="badge subtle">${esc(pairPartnerName(trip, p.id) || kind)}</span>
            </button>`,
            )
            .join('')}
        </div>`);
    } else {
      used.add(member.id);
      blocks.push(`
        <button class="member-row" type="button" data-action="edit-member" data-id="${esc(member.id)}">
          <span class="avatar">${esc(initials(member.name))}</span>
          <span class="grow">${nameLine(trip, member.name, member.id)}</span>
        </button>`);
    }
  }
  return blocks.join('');
}

function whoOwesCard(trip, summary, display) {
  return `
        <section class="card" data-testid="who-owes">
          <div class="section-head tight">
            <h2>${esc(ru.whoOwes)}</h2>
            <span class="muted small">${esc(ruTransfers(summary.transfers.length))}</span>
          </div>
          ${
            summary.transfers.length
              ? summary.transfers
                  .map((row) => {
                    const from = memberName(trip, row.fromId);
                    const to = memberName(trip, row.toId);
                    return `
                    <div class="debt-row">
                      <div class="grow">
                        <span class="debt-names">${esc(from)} → ${esc(to)}</span>
                        ${moneyPair({
                          amountMinor: row.amountMinor,
                          fromCode: summary.base,
                          trip,
                          display,
                          extraClass: 'debt-amt',
                          layout: 'slash',
                        })}
                      </div>
                      <button class="icon-btn settle-btn" type="button" data-action="open-settle" data-from="${esc(row.fromId)}" data-to="${esc(row.toId)}" aria-label="${esc(ru.settleTitle)}">${icon('settle', 14)}</button>
                    </div>`;
                  })
                  .join('')
              : `<p class="muted">${esc(ru.noTransfers)}</p>`
          }
        </section>`;
}

function accountsTab(store, trip, summary, display) {
  const membersOpen = store.ui.sheet?.type === 'members' || store.ui.membersOpen === true;
  const eyebrow = `${esc(trip.name)} · ${esc(formatDateRange(trip.startDate, trip.endDate))}`;
  return `
    ${topBar({
      eyebrow,
      title: esc(ru.accountsTitle),
      back: 'go-home',
      extra: `<div class="top-extra">
        <button class="linkish members-btn${membersOpen ? ' is-on' : ''}" type="button" data-action="toggle-members">${esc(ru.membersShort)} · ${trip.members.length}</button>
        <button class="icon-btn" type="button" data-action="open-member" aria-label="${esc(ru.addMember)}">${icon('plus', 18)}</button>
      </div>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        <section class="card">
          <div class="section-head tight">
            <h2>${esc(ru.personalBalances)}</h2>
            <div class="top-extra">
              ${currencyMenu({
                selected: display,
                codes: displayCycle(trip.baseCurrency, trip.localCurrency, trip.cycleExtraCodes),
                action: 'set-display',
                open: store.ui.ccyMenu === 'display',
                menuId: 'display',
              })}
              <button class="btn btn-ghost btn-tiny" type="button" data-action="open-loan">${esc(ru.takeLoan)}</button>
            </div>
          </div>
          ${trip.members
            .map((m) => {
              const value = summary.balances[m.id] || 0;
              const shown = summary.balancesDisplay[m.id] || 0;
              const spent = summary.consumedAll?.[m.id] || 0;
              const cls = shown > 0 ? 'is-plus' : shown < 0 ? 'is-minus' : '';
              const kind = shown > 0 ? ru.overpaid : shown < 0 ? ru.debt : ru.allSettled;
              return `
                <div class="balance-row">
                  <span class="avatar">${esc(initials(m.name))}</span>
                  <div class="balance-body">
                    <div class="balance-top">
                      ${nameLine(trip, m.name, m.id)}
                      ${moneyPair({
                        amountMinor: spent,
                        fromCode: summary.base,
                        trip,
                        display,
                        clickable: false,
                        align: 'end',
                        extraClass: 'paid-pair',
                        layout: 'slash',
                        testid: 'balance-spent',
                      })}
                    </div>
                    <div class="balance-debt">
                      <span class="debt-kind">${esc(kind)}</span>
                      ${moneyPair({
                        amountMinor: value,
                        fromCode: summary.base,
                        trip,
                        display,
                        withSign: true,
                        align: 'end',
                        extraClass: `debt-pair ${cls}`,
                        layout: 'slash',
                      })}
                    </div>
                  </div>
                </div>`;
            })
            .join('')}
        </section>
        ${whoOwesCard(trip, summary, display)}
      </div>
    </main>
  `;
}

function resultsAmount(trip, display, fromCode, amountMinor) {
  return moneyPair({
    amountMinor,
    fromCode,
    trip,
    display,
    extraClass: 'tiny-pair',
    layout: 'slash',
    align: 'end',
  });
}

function resultsTab(store, trip, summary, display) {
  const view = spendForViewer(trip, summary.expenses);
  const fromCode = summary.expenses.currency;
  const catsMine = store.ui.resultsCatsMine === true;
  const eyebrow = `${esc(trip.name)} · ${esc(formatDateRange(trip.startDate, trip.endDate))}`;
  const mineBlock = view.meId
    ? `<p class="results-row is-lead" data-testid="results-group">
            <span>${esc(ru.resultsMineTitle)}</span>
            ${resultsAmount(trip, display, fromCode, view.combined)}
          </p>
          <p class="results-sub" data-testid="results-mine">${esc(ru.resultsMine)}
            ${resultsAmount(trip, display, fromCode, view.mine)}
          </p>
          ${
            view.linkedIds.length
              ? `<p class="results-sub" data-testid="results-linked">${esc(ru.resultsLinked)}
            ${resultsAmount(trip, display, fromCode, view.linkedSum)}
          </p>`
              : ''
          }
          <p class="results-sub" data-testid="results-from-pot">${esc(ru.resultsFromPot)}
            ${resultsAmount(trip, display, fromCode, view.fromPot)}
          </p>`
    : '';
  return `
    ${topBar({
      eyebrow,
      title: esc(ru.tabResults),
      back: 'go-home',
      extra: `<div class="top-extra">
        ${currencyMenu({
          selected: display,
          codes: displayCycle(trip.baseCurrency, trip.localCurrency, trip.cycleExtraCodes),
          action: 'set-display',
          open: store.ui.ccyMenu === 'display',
          menuId: 'display',
        })}
        <button class="icon-btn" type="button" data-action="open-backup" aria-label="${esc(ru.backupTitle)}">${icon('download', 18)}</button>
      </div>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        <section class="card">
          <p class="results-row is-lead" data-testid="results-trip">
            <span>${esc(ru.resultsTrip)}</span>
            ${resultsAmount(trip, display, fromCode, summary.expenses.total)}
          </p>
          ${mineBlock}
          <p class="muted small results-avg">${esc(t('resultsAvg', { amount: formatMoney(view.perPerson, display) }))}</p>
        </section>
        ${categorySpendCard(trip, summary.expenses, view, display, catsMine)}
      </div>
    </main>
  `;
}

function categorySpendCard(trip, expenses, view, display, mineOnly) {
  const fromCode = expenses.currency;
  const byCategory = mineOnly ? view.byCategoryMine || {} : expenses.byCategory || {};
  const rows = CATEGORIES.map((item) => ({
    ...item,
    amount: byCategory[item.id] || 0,
  }))
    .concat(
      Object.keys(byCategory)
        .filter((id) => !CATEGORIES.some((item) => item.id === id))
        .map((id) => ({ ...categoryById(id), amount: byCategory[id] || 0 })),
    )
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  return `
        <section class="card" data-testid="results-cats">
          <div class="section-head tight">
            <h2>${esc(ru.resultsByCategory)}</h2>
            <button class="linkish members-btn${mineOnly ? ' is-on' : ''}" type="button" data-action="toggle-cats-mine" data-testid="cats-mine-toggle">${esc(ru.resultsCatsMine)}</button>
          </div>
          ${
            rows.length
              ? rows
                  .map(
                    (row) => `
            <div class="cat-spend-row">
              <span class="cat-spend-ico" aria-hidden="true">${icon(row.icon, 20)}</span>
              <span class="grow">${esc(row.label)}</span>
              ${moneyPair({
                amountMinor: row.amount,
                fromCode,
                trip,
                display,
                align: 'end',
                extraClass: 'tiny-pair',
              })}
            </div>`,
                  )
                  .join('')
              : `<p class="muted small">${esc(ru.resultsCatsEmpty)}</p>`
          }
        </section>`;
}

function homeScreen(store) {
  const trips = [...store.trips].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return `
    ${topBar({
      eyebrow: esc(ru.homeEyebrow),
      title: esc(ru.homeTitle),
      extra: `<button class="icon-btn" type="button" data-action="open-backup" aria-label="${esc(ru.backupTitle)}">${icon('download', 18)}</button>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        ${
          trips.length
            ? `<ul class="home-list">
          ${trips
            .map((trip) => {
              const summary = computeTrip(trip, trip.rates.perRub, trip.baseCurrency);
              return `<li class="card home-item">
                <button class="home-open" type="button" data-action="open-trip" data-id="${esc(trip.id)}">
                  <strong>${esc(trip.name)}</strong>
                  <span>${esc(formatDateRange(trip.startDate, trip.endDate) || 'Без дат')} · ${esc(ruPeople(trip.members.length))} · ${esc(formatMoney(summary.pot.remaining, trip.baseCurrency))}</span>
                </button>
                <div class="home-item-actions">
                  <button class="btn btn-primary" type="button" data-action="open-trip" data-id="${esc(trip.id)}">${esc(ru.openTrip)}</button>
                  <button class="btn btn-ghost" type="button" data-action="ask-delete-trip" data-id="${esc(trip.id)}">${esc(ru.deleteTrip)}</button>
                </div>
              </li>`;
            })
            .join('')}
        </ul>`
            : `<section class="card"><p class="muted">${esc(ru.emptyTrips)}</p></section>`
        }
        <button class="btn btn-primary" type="button" data-action="go-create">${esc(ru.createTrip)}</button>
      </div>
    </main>
  `;
}

function createScreen(store) {
  const d = store.ui.createDraft || {
    name: '',
    startDate: '',
    endDate: '',
    baseCurrency: 'RUB',
    localCurrency: 'THB',
    members: [],
    memberInput: '',
    meId: null,
  };
  return `
    ${topBar({
      eyebrow: esc(ru.createTrip),
      title: esc(d.name || ru.tripNamePh),
      back: 'go-home',
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <form class="stack" data-submit="create-trip">
        <label class="field">
          <span>${esc(ru.tripName)}</span>
          <input class="input" id="draft-name" name="name" value="${esc(d.name)}" placeholder="${esc(ru.tripNamePh)}" autocomplete="off" />
        </label>
        <div class="two-col">
          <label class="field">
            <span>${esc(ru.startDate)}</span>
            <input class="input" id="draft-start" type="date" value="${esc(d.startDate)}" />
          </label>
          <label class="field">
            <span>${esc(ru.endDate)}</span>
            <input class="input" id="draft-end" type="date" value="${esc(d.endDate)}" />
          </label>
        </div>
        <div class="field">
          <span>${esc(ru.baseCurrency)}</span>
          <select class="input" id="draft-base">${CURRENCIES.map((c) => `<option value="${c.code}" ${c.code === d.baseCurrency ? 'selected' : ''}>${esc(c.code)} ${esc(c.name)}</option>`).join('')}</select>
        </div>
        <div class="field">
          <span>${esc(ru.localCurrency)}</span>
          <select class="input" id="draft-local">${CURRENCIES.map((c) => `<option value="${c.code}" ${c.code === d.localCurrency ? 'selected' : ''}>${esc(c.code)} ${esc(c.name)}</option>`).join('')}</select>
        </div>
        <section class="card">
          <h2>${esc(ru.members)}</h2>
          <p class="hint tight">${esc(ru.pickMeHint)}</p>
          <ul class="chip-list">
            ${(d.members || [])
              .map(
                (m) => `<li class="name-chip${d.meId === m.id ? ' is-me' : ''}">
              <button type="button" data-action="draft-me" data-id="${esc(m.id)}">${esc(m.name)}${d.meId === m.id ? ` · ${esc(ru.iAm)}` : ''}</button>
              <button type="button" data-action="draft-remove-member" data-id="${esc(m.id)}" aria-label="${esc(ru.remove)}">×</button>
            </li>`,
              )
              .join('')}
          </ul>
          <div class="add-row">
            <input class="input" id="draft-member" placeholder="${esc(ru.memberName)}" value="${esc(d.memberInput || '')}" autocomplete="off" />
            <button class="btn btn-ghost" type="button" data-action="draft-add-member">${esc(ru.add)}</button>
          </div>
        </section>
        <button class="btn btn-primary" type="submit">${esc(ru.create)}</button>
      </form>
    </main>
  `;
}

function tick(on) {
  return on
    ? `<span class="tick tick-on" aria-hidden="true">${icon('check', 12)}</span>`
    : `<span class="tick tick-off" aria-hidden="true"></span>`;
}

function isMe(trip, id) {
  return Boolean(trip?.meId && id && trip.meId === id);
}

function meBadge(trip, id) {
  return isMe(trip, id) ? `<span class="me-badge">${esc(ru.iAm)}</span>` : '';
}

function nameLine(trip, name, id, { pair = false } = {}) {
  const partner = pair ? pairPartnerName(trip, id) : '';
  return `<span class="name-line"><strong>${esc(name)}</strong>${meBadge(trip, id)}${partner ? `<span class="pair-tag">${esc(partner)}</span>` : ''}</span>`;
}

function amountField(sheet, trip, { id = 'sheet-amount', menuOpen = false } = {}) {
  const codes = currencyPickerCodes(
    trip?.baseCurrency || 'RUB',
    trip?.localCurrency || 'THB',
    trip?.cycleExtraCodes,
    sheet?.currency,
  );
  return `
    <div class="field amount-field">
      <span>${esc(ru.amount)}</span>
      <div class="amount-box" data-action="focus-amount">
        <input class="amount-input" id="${id}" inputmode="decimal" autocomplete="off" value="${esc(sheet.amountText || '')}" placeholder="0" />
        ${currencyMenu({
          selected: sheet.currency,
          codes,
          action: 'sheet-currency',
          open: menuOpen,
          menuId: 'sheet',
        })}
      </div>
    </div>`;
}

function minorInput(valueMinor, action, id) {
  return `<input class="split-input" inputmode="decimal" data-action="${esc(action)}" data-id="${esc(id)}" value="${esc(amountInputText(valueMinor))}" placeholder="0" />`;
}

function potLeftForSheet(trip, sheet) {
  const summary = computeTrip(trip, trip.rates.perRub, trip.baseCurrency);
  let remainingBase = summary.pot.remaining;
  if (sheet.editingId) {
    const op = (trip.operations || []).find((item) => item.id === sheet.editingId);
    if (op && op.account !== ACCOUNT.PERSONAL) {
      const cover = splitsSum(op.coverShares || []);
      const fromPot = Math.max(0, op.amountMinor - cover);
      remainingBase += convertMinor(fromPot, op.currency, trip.baseCurrency, trip.rates.perRub);
    }
  }
  return convertMinor(remainingBase, trip.baseCurrency, sheet.currency, trip.rates.perRub);
}

function reviewBlock(trip, sheet) {
  const ids = trip.members.map((m) => m.id);
  const preview = previewExpense(
    {
      amountMinor: sheet.amountMinor,
      currency: sheet.currency,
      account: sheet.account,
      splits: sheet.splits,
      paidShares: sheet.paidShares,
      coverShares: sheet.account === ACCOUNT.PERSONAL ? [] : sheet.coverShares,
    },
    ids,
  );
  const hasPersonal = sheet.account === ACCOUNT.PERSONAL || preview.coverSum > 0;
  if (!hasPersonal) {
    const hint = (sheet.selectedIds || []).length < trip.members.length ? ru.hintNotAllWent : ru.hintPotAllEqual;
    return `<p class="hint tight" data-testid="logic-hint">${esc(hint)}</p>`;
  }
  const rows = trip.members.filter((m) => {
    const consumed = preview.consumed[m.id] || 0;
    const paid = preview.paid[m.id] || 0;
    const delta = preview.deltas[m.id] || 0;
    return consumed || paid || delta;
  });
  if (!rows.length) {
    return `<p class="hint tight" data-testid="logic-hint">${esc(ru.hintPotAllEqual)}</p>`;
  }
  return `
    <div class="review-grid" data-testid="expense-review">
      ${rows
        .map((m) => {
          const delta = preview.deltas[m.id] || 0;
          const cls = delta > 0 ? 'is-plus' : delta < 0 ? 'is-minus' : '';
          return `<div class="review-cell">
            <span>${esc(m.name)}${isMe(trip, m.id) ? ` · ${esc(ru.iAm)}` : ''}</span>
            <strong class="${cls}">${esc(formatMoney(delta, sheet.currency, { withSign: true }))}</strong>
          </div>`;
        })
        .join('')}
    </div>`;
}

function peopleGrid({ members, trip, selectedIds, action, testid }) {
  const selected = new Set(selectedIds || []);
  return `<div class="people-grid" data-testid="${esc(testid)}">
    ${members
      .map((m) => {
        const on = selected.has(m.id) ? ' is-on' : '';
        return `<button class="people-cell${on}" type="button" data-action="${esc(action)}" data-id="${esc(m.id)}">
        <span>${esc(m.name)}${isMe(trip, m.id) ? ` · ${esc(ru.iAm)}` : ''}</span>
      </button>`;
      })
      .join('')}
  </div>`;
}

function memberAmountRow({ trip, member, amountMinor, action, toggleAction, testid }) {
  const on = isPositiveMinor(amountMinor);
  const name = toggleAction
    ? `<button class="person-row${on ? ' is-on' : ''}" type="button" data-action="${esc(toggleAction)}" data-id="${esc(member.id)}">
        <span class="avatar">${esc(initials(member.name))}</span>
        <span class="grow">${nameLine(trip, member.name, member.id)}</span>
      </button>`
    : `<div class="person-row${on ? ' is-on' : ''}">
        <span class="avatar">${esc(initials(member.name))}</span>
        <span class="grow">${nameLine(trip, member.name, member.id)}</span>
      </div>`;
  return `<div class="person-split is-custom${on ? ' is-on' : ''}" data-member-id="${esc(member.id)}"${testid ? ` data-testid="${esc(testid)}"` : ''}>
    ${name}
    ${minorInput(amountMinor, action, member.id)}
  </div>`;
}

function paidRowsHtml(trip, sheet) {
  const byId = new Map((sheet.paidShares || []).map((row) => [row.memberId, row.amountMinor]));
  return `<div class="select-list" data-testid="who-paid">
    ${trip.members
      .map((m) =>
        memberAmountRow({
          trip,
          member: m,
          amountMinor: byId.get(m.id) || 0,
          action: 'sheet-paid',
        }),
      )
      .join('')}
  </div>`;
}

function whoPickRows(trip, sheet) {
  const byId = new Map((sheet.splits || []).map((row) => [row.memberId, row.amountMinor]));
  return `<div class="select-list" data-testid="who-participated">
    ${trip.members
      .map((m) =>
        memberAmountRow({
          trip,
          member: m,
          amountMinor: byId.get(m.id) || 0,
          action: 'sheet-split',
          toggleAction: 'sheet-toggle-member',
        }),
      )
      .join('')}
  </div>`;
}

function expenseSheet(trip, sheet, ccyMenu) {
  const editing = Boolean(sheet.editingId);
  const step = Number(sheet.step) || 1;
  const title = editing ? ru.editExpense : ru.newExpense;
  const total = Math.round(Number(sheet.amountMinor) || 0);
  const splits = sheet.splits || [];
  const diff = splitDiff(total, splits);
  const whoMode = sheet.whoMode || (sheet.forSelf ? 'self' : 'all');
  const whoCount = whoMemberCount({
    whoMode,
    memberCount: trip.members.length,
    selectedIds: sheet.selectedIds,
  });
  const paidMode = sheet.paidMode || 'me';
  const coverCustom = Boolean(sheet.coverTouched);
  const potLeft = potLeftForSheet(trip, sheet);
  const shortfall = sheet.account === ACCOUNT.PERSONAL ? 0 : Math.max(0, total - potLeft);
  const paidSum = splitsSum(sheet.paidShares || []);
  const coverSum = splitsSum(sheet.coverShares || []);
  const paidDiff = sheet.account === ACCOUNT.PERSONAL ? total - paidSum : 0;
  const coverDiff = shortfall ? shortfall - coverSum : 0;
  const ok =
    splitsBalanced(total, splits) &&
    (sheet.selectedIds || []).length > 0 &&
    (sheet.account !== ACCOUNT.PERSONAL || paidDiff === 0) &&
    (sheet.account === ACCOUNT.PERSONAL || coverDiff === 0);
  const per = splits.length ? Math.round(total / splits.length) : 0;
  const cat = categoryById(sheet.category);
  if (step === 1) {
    return `
      <div class="sheet-head">
        <h2>${esc(title)}</h2>
        <span class="muted small">${esc(t('stepOf', { n: 1, m: 2 }))}</span>
        <button class="icon-btn ghost" type="button" data-action="close-sheet" aria-label="${esc(ru.close)}">${icon('close', 16)}</button>
      </div>
      <div class="sheet-scroll">
      ${amountField(sheet, trip, { menuOpen: ccyMenu === 'sheet' })}
      <p class="hint tight">${esc(ru.amountHint)}</p>
      <p class="muted small" id="amount-hint"></p>
      <p class="field-label">${esc(ru.category)}</p>
      <div class="cat-grid">
        ${CATEGORIES.map((item) => {
          const on = item.id === sheet.category ? ' is-on' : '';
          return `<button class="cat${on}" type="button" data-action="sheet-category" data-id="${item.id}">${icon(item.icon, 22)}<span>${esc(item.label)}</span></button>`;
        }).join('')}
      </div>
      <label class="field" data-testid="sheet-desc-field">
        <span>${esc(ru.description)}</span>
        <input class="input" id="sheet-desc" value="${esc(sheet.description || '')}" placeholder="${esc(ru.descriptionPh)}" autocomplete="off" />
      </label>
      <p class="hint tight">${esc(ru.descriptionHint)}</p>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      </div>
      <div class="sheet-footer">
      <button class="btn btn-primary" type="button" data-action="expense-next">${esc(ru.next)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
      </div>
    `;
  }
  const footerDiff = sheet.account === ACCOUNT.PERSONAL ? paidDiff : coverDiff || diff;
  const me = trip.members.find((m) => isMe(trip, m.id)) || trip.members[0];
  return `
    <div class="sheet-head">
      <h2>${esc(title)}</h2>
      <span class="muted small">${esc(t('stepOf', { n: 2, m: 2 }))}</span>
      <button class="icon-btn ghost" type="button" data-action="close-sheet" aria-label="${esc(ru.close)}">${icon('close', 16)}</button>
    </div>
    <div class="sheet-scroll">
    <div class="summary-line-row">
      <div>
        <p class="muted small cat-line">${icon(cat.icon, 14)} ${esc(cat.label)}${sheet.description ? ` · ${esc(sheet.description)}` : ''}</p>
        <p class="sum">${esc(formatMoney(total, sheet.currency))}</p>
      </div>
      <button class="linkish" type="button" data-action="expense-back">${esc(ru.edit)}</button>
    </div>
    <p class="field-label" data-testid="who-for-label">${esc(t('membersDot', { n: whoCount }))}</p>
    <div class="toggle-triple" data-testid="who-mode">
      <button class="tog${whoMode === 'all' ? ' is-on' : ''}" type="button" data-action="sheet-who" data-id="all">${esc(ru.forAll)}</button>
      <button class="tog${whoMode === 'pick' ? ' is-on' : ''}" type="button" data-action="sheet-who" data-id="pick">${esc(ru.whoPick)}</button>
      <button class="tog${whoMode === 'self' ? ' is-on' : ''}" type="button" data-action="sheet-who" data-id="self" data-testid="for-self">${esc(ru.forSelfLong)}</button>
    </div>
    ${
      whoMode === 'pick'
        ? whoPickRows(trip, sheet)
        : whoMode === 'self' && me
          ? peopleGrid({
              members: [me],
              trip,
              selectedIds: [me.id],
              action: 'sheet-toggle-member',
              testid: 'who-participated',
            })
          : ''
    }
    <p class="field-label" data-testid="pay-from-label">${esc(ru.payFrom)}</p>
    <div class="toggle-pair" data-testid="pay-from">
      <button class="tog${sheet.account !== 'personal' ? ' is-on' : ''}" type="button" data-action="sheet-account" data-id="shared">${esc(ru.shared)}</button>
      <button class="tog${sheet.account === 'personal' ? ' is-on' : ''}" type="button" data-action="sheet-account" data-id="personal">${esc(ru.personal)}</button>
    </div>
    ${
      sheet.account === 'personal'
        ? `<p class="hint tight">${esc(ru.whoPaidHint)}</p>
    <p class="field-label" data-testid="who-paid-label">${esc(ru.whoPaid)}</p>
    <div class="toggle-triple" data-testid="paid-mode">
      <button class="tog${paidMode === 'all' ? ' is-on' : ''}" type="button" data-action="sheet-paid-mode" data-id="all">${esc(ru.paidAll)}</button>
      <button class="tog${paidMode === 'pick' ? ' is-on' : ''}" type="button" data-action="sheet-paid-mode" data-id="pick">${esc(ru.paidPick)}</button>
      <button class="tog${paidMode === 'me' ? ' is-on' : ''}" type="button" data-action="sheet-paid-mode" data-id="me">${esc(ru.paidMe)}</button>
    </div>
    ${paidRowsHtml(trip, sheet)}`
        : `<p class="hint tight">${esc(shortfall ? t('hintPotShort', { amount: formatMoney(shortfall, sheet.currency) }) : t('hintPotOk', { amount: formatMoney(potLeft, sheet.currency) }))}</p>`
    }
    ${
      sheet.account !== 'personal' && shortfall > 0
        ? `<div class="section-head tight">
        <p class="field-label flush">${esc(ru.coverTitle)}</p>
        <div class="mini-tog">
          <button class="mini-tog-btn${!coverCustom ? ' is-on' : ''}" type="button" data-action="sheet-cover-me">${esc(ru.paidMe)}</button>
          <button class="mini-tog-btn${coverCustom ? ' is-on' : ''}" type="button" data-action="sheet-cover-equal">${esc(ru.paidEqual)}</button>
        </div>
      </div>
      <div class="select-list" data-testid="who-cover">
        ${trip.members
          .map((m) => {
            const row = (sheet.coverShares || []).find((item) => item.memberId === m.id);
            return memberAmountRow({
              trip,
              member: m,
              amountMinor: row ? row.amountMinor : 0,
              action: 'sheet-cover',
            });
          })
          .join('')}
      </div>`
        : ''
    }
    ${reviewBlock(trip, sheet)}
    </div>
    <div class="sheet-footer">
    <div class="total-box">
      <div>
        <span>${esc(ru.total)}</span>
        <strong>${esc(formatMoney(total, sheet.currency))}</strong>
      </div>
      <p class="muted small ${footerDiff === 0 ? '' : 'is-warn'}" data-testid="split-diff">${
        footerDiff === 0
          ? esc(t('perPerson', { amount: formatMoney(per, sheet.currency) }))
          : footerDiff > 0
            ? esc(t('leftover', { amount: formatMoney(footerDiff, sheet.currency) }))
            : esc(t('overflow', { amount: formatMoney(-footerDiff, sheet.currency) }))
      }</p>
    </div>
    ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
    <div class="sheet-actions">
      <button class="icon-btn" type="button" data-action="expense-back" aria-label="${esc(ru.back)}">${icon('back', 18)}</button>
      <button class="btn btn-primary" type="button" data-action="expense-save" ${ok ? '' : 'disabled'}>${esc(ru.confirm)}</button>
    </div>
    ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    </div>
  `;
}

function simpleOpSheet(trip, sheet, ccyMenu) {
  const editing = Boolean(sheet.editingId);
  if (sheet.type === 'members') {
    return `
      <div class="sheet-head">
        <h2>${esc(ru.members)} · ${trip.members.length}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet" aria-label="${esc(ru.close)}">${icon('close', 16)}</button>
      </div>
      <div class="sheet-scroll" data-testid="members-sheet">
        ${memberRows(trip) || `<p class="muted">${esc(ru.needMembers)}</p>`}
        <p class="muted small">${esc(ru.linkHint)}</p>
      </div>
      <div class="sheet-footer">
        <button class="btn btn-primary" type="button" data-action="open-member">${esc(ru.addMember)}</button>
        <button class="btn btn-ghost" type="button" data-action="open-link">${esc(ru.linkAction)}</button>
      </div>
    `;
  }
  if (sheet.type === 'topup') {
    return `
      <div class="sheet-head">
        <h2>${esc(editing ? ru.editOp : ru.topupTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <p class="muted">${esc(ru.topupHint)}</p>
      ${amountField(sheet, trip, { menuOpen: ccyMenu === 'sheet' })}
      <label class="field">
        <span>${esc(ru.description)}</span>
        <input class="input" id="sheet-desc" value="${esc(sheet.description || '')}" autocomplete="off" />
      </label>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="topup-save">${esc(ru.topupSave)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    `;
  }
  if (sheet.type === 'loan') {
    return `
      <div class="sheet-head">
        <h2>${esc(editing ? ru.editOp : ru.loanTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <label class="field">
        <span>${esc(ru.loanWho)}</span>
        <select class="input" id="loan-to">${trip.members.map((m) => `<option value="${esc(m.id)}" ${m.id === sheet.toId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      </label>
      <label class="field">
        <span>${esc(ru.loanFrom)}</span>
        <select class="input" id="loan-from">${trip.members.map((m) => `<option value="${esc(m.id)}" ${m.id === sheet.fromId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      </label>
      ${amountField(sheet, trip, { menuOpen: ccyMenu === 'sheet' })}
      <label class="field">
        <span>${esc(ru.description)}</span>
        <input class="input" id="sheet-desc" value="${esc(sheet.description || '')}" autocomplete="off" />
      </label>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="loan-save">${esc(ru.loanSave)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    `;
  }
  if (sheet.type === 'settle') {
    const left = formatMoney(sheet.remainingMinor || 0, sheet.displayCurrency || trip.localCurrency);
    const leftBase = formatMoney(sheet.remainingBase || 0, trip.baseCurrency);
    return `
      <div class="sheet-head">
        <h2 data-testid="settle-sheet">${esc(ru.settleTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <p class="muted">${esc(memberName(trip, sheet.fromId))} возвращает ${esc(memberName(trip, sheet.toId))}</p>
      <p class="sum">${esc(t('settleLeft'))} ${esc(left)}</p>
      <p class="muted small">${esc(t('approx', { amount: leftBase }))}</p>
      ${amountField(sheet, trip, { menuOpen: ccyMenu === 'sheet' })}
      <p class="muted small" id="settle-hint"></p>
      <button class="lock-rate${sheet.rateLocked ? ' is-on' : ''}" type="button" data-action="toggle-rate-lock" data-testid="rate-lock" title="${esc(ru.lockRateHint)}">
        <span class="grow">
          <strong>${esc(ru.lockRate)}</strong>
          ${
            sheet.rateLocked
              ? `<span class="muted small" id="rate-lock-amount" data-testid="rate-lock-amount">${esc(
                  t('lockRateFixed', {
                    amount: formatMoney(
                      !sheet.lockResnap &&
                        sheet.fixedBaseMinor != null &&
                        sheet.amountMinor === sheet.lockSourceAmount &&
                        sheet.currency === sheet.lockSourceCurrency
                        ? Math.round(Number(sheet.fixedBaseMinor))
                        : convertMinor(
                            sheet.amountMinor || 0,
                            sheet.currency,
                            trip.baseCurrency,
                            viewRatesForTrip(trip, trip.rates?.perRub),
                          ),
                      trip.baseCurrency,
                    ),
                  }),
                )}</span>`
              : ''
          }
        </span>
        ${tick(Boolean(sheet.rateLocked))}
      </button>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="settle-save">${esc(ru.settleSave)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    `;
  }
  if (sheet.type === 'member') {
    return `
      <div class="sheet-head">
        <h2>${esc(sheet.memberId ? ru.edit : ru.addMember)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <label class="field">
        <span>${esc(ru.memberName)}</span>
        <input class="input" id="member-name" value="${esc(sheet.name || '')}" autocomplete="off" />
      </label>
      ${
        sheet.memberId
          ? `<button class="person-row${trip.meId === sheet.memberId ? ' is-on' : ''}" type="button" data-action="set-me" data-id="${esc(sheet.memberId)}">
        <span class="grow"><strong>${esc(ru.thisIsMe)}</strong><span class="muted small">${esc(ru.pickMeHint)}</span></span>
        ${tick(trip.meId === sheet.memberId)}
      </button>`
          : ''
      }
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="member-save">${esc(ru.save)}</button>
      ${sheet.memberId ? `<button class="btn btn-danger" type="button" data-action="member-delete">${esc(ru.remove)}</button>` : ''}
    `;
  }
  if (sheet.type === 'link') {
    const selected = new Set(sheet.linkIds || []);
    return `
      <div class="sheet-head">
        <h2>${esc(ru.linkTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <p class="muted">${esc(ru.linkHint)}</p>
      <div class="seg">
        <button class="seg-btn${sheet.linkKind !== 'family' ? ' is-on' : ''}" type="button" data-action="link-kind" data-id="couple">${esc(ru.linkKindCouple)}</button>
        <button class="seg-btn${sheet.linkKind === 'family' ? ' is-on' : ''}" type="button" data-action="link-kind" data-id="family">${esc(ru.linkKindFamily)}</button>
      </div>
      ${trip.members
        .map((m) => {
          const on = selected.has(m.id) ? ' is-on' : '';
          return `<button class="person-row${on}" type="button" data-action="link-toggle" data-id="${esc(m.id)}">
            <span class="avatar">${esc(initials(m.name))}</span>
            <span class="grow">${esc(m.name)}</span>
            ${on ? icon('check') : ''}
          </button>`;
        })
        .join('')}
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="link-save">${esc(ru.linkSave)}</button>
      ${(trip.links || [])
        .map(
          (link) => `<button class="btn btn-ghost" type="button" data-action="unlink" data-id="${esc(link.id)}">${esc(ru.unlink)}: ${esc(joinNames(link.memberIds.map((id) => memberName(trip, id))))}</button>`,
        )
        .join('')}
    `;
  }
  if (sheet.type === 'settings') {
    const extras = extraCycleOptions(trip.baseCurrency, trip.localCurrency);
    const onExtras = new Set(sheet.cycleExtraCodes || trip.cycleExtraCodes || []);
    const spread = Number.isFinite(Number(sheet.fxSpreadPercent)) ? Number(sheet.fxSpreadPercent) : tripSpreadPercent(trip);
    return `
      <div class="sheet-head">
        <h2>${esc(ru.tripSettings)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <div class="sheet-scroll">
      <label class="field"><span>${esc(ru.tripName)}</span><input class="input" id="set-name" value="${esc(trip.name)}" /></label>
      <div class="two-col">
        <label class="field"><span>${esc(ru.startDate)}</span><input class="input" id="set-start" type="date" value="${esc(trip.startDate)}" /></label>
        <label class="field"><span>${esc(ru.endDate)}</span><input class="input" id="set-end" type="date" value="${esc(trip.endDate)}" /></label>
      </div>
      <label class="field"><span>${esc(ru.baseCurrency)}</span>
        <select class="input" id="set-base">${CURRENCIES.map((c) => `<option value="${c.code}" ${c.code === trip.baseCurrency ? 'selected' : ''}>${esc(c.code)}</option>`).join('')}</select>
      </label>
      <label class="field"><span>${esc(ru.localCurrency)}</span>
        <select class="input" id="set-local">${CURRENCIES.map((c) => `<option value="${c.code}" ${c.code === trip.localCurrency ? 'selected' : ''}>${esc(c.code)}</option>`).join('')}</select>
      </label>
      <p class="field-label">${esc(ru.spreadTitle)}</p>
      <p class="hint tight">${esc(ru.spreadHint)}</p>
      <div class="mini-tog" data-testid="fx-spread">
        ${FX_SPREAD_PRESETS.map((n) => {
          const on = Number(spread) === n ? ' is-on' : '';
          return `<button class="mini-tog-btn${on}" type="button" data-action="set-spread" data-id="${n}">${n === 0 ? esc(ru.spreadOff) : `+${n}%`}</button>`;
        }).join('')}
      </div>
      <p class="field-label">${esc(ru.cycleTitle)}</p>
      <p class="hint tight">${esc(ru.cycleHint)} ${esc(ru.cycleLocked)}.</p>
      <div class="pill-row" data-testid="cycle-extras">
        ${extras
          .map((code) => {
            const on = onExtras.has(code) ? ' is-on' : '';
            return `<button class="pill${on}" type="button" data-action="cycle-extra" data-code="${esc(code)}">${esc(code)}</button>`;
          })
          .join('')}
      </div>
      </div>
      <button class="btn btn-primary" type="button" data-action="settings-save">${esc(ru.save)}</button>
      <button class="btn btn-ghost" type="button" data-action="open-backup">${esc(ru.backupTitle)}</button>
      <button class="btn btn-danger" type="button" data-action="ask-delete-trip" data-id="${esc(trip.id)}">${esc(ru.deleteTrip)}</button>
    `;
  }
  if (sheet.type === 'confirm') {
    return `
      <div class="sheet-head">
        <h2>${esc(sheet.title || ru.remove)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close', 16)}</button>
      </div>
      <p>${esc(sheet.message || '')}</p>
      <button class="btn btn-danger" type="button" data-action="${esc(sheet.okAction || 'close-sheet')}" data-id="${esc(sheet.okId || '')}">${esc(sheet.okLabel || ru.remove)}</button>
      <button class="btn btn-ghost" type="button" data-action="close-sheet">${esc(ru.cancel)}</button>
    `;
  }
  return '';
}

function backupSheet(store) {
  const ask = store.ui.importAsk;
  const copy = store.ui.exportCopy;
  if (copy) {
    return `
    <div class="sheet-head" data-testid="backup-sheet">
      <h2>${esc(ru.exportCopyTitle)}</h2>
      <button class="icon-btn ghost" type="button" data-action="close-export-copy">${icon('close', 16)}</button>
    </div>
    <p class="muted" data-testid="export-copy-hint">${esc(ru.exportSaveFailed)} ${esc(ru.exportCopyHint)}</p>
    <p class="muted">${esc(copy.filename || '')}</p>
    <textarea class="export-json" data-testid="export-json-text" readonly>${esc(copy.json || '')}</textarea>
    <button class="btn btn-primary" type="button" data-action="copy-export" data-testid="copy-export">${esc(ru.exportCopy)}</button>
    <button class="btn btn-ghost" type="button" data-action="close-export-copy">${esc(ru.back)}</button>
  `;
  }
  return `
    <div class="sheet-head" data-testid="backup-sheet">
      <h2>${esc(ru.backupTitle)}</h2>
      <button class="icon-btn ghost" type="button" data-action="close-backup">${icon('close', 16)}</button>
    </div>
    <p class="muted">${esc(ru.backupHint)}</p>
    ${
      ask
        ? `<div class="callout" data-testid="import-ask">
      <p>${esc(ru.importAskTitle)}</p>
      <button class="btn btn-primary" type="button" data-action="import-mode" data-mode="add">${esc(ru.importAdd)}</button>
      <button class="btn btn-ghost" type="button" data-action="import-mode" data-mode="replace-all">${esc(ru.importReplace)}</button>
    </div>`
        : ''
    }
    <button class="btn btn-primary" type="button" data-action="export" data-testid="export-json">${esc(ru.exportJson)}</button>
    <label class="btn btn-ghost file-label" for="import-file" data-testid="import-json">
      <input id="import-file" class="file-input-ios" type="file" accept="application/json,.json,text/plain,*/*" />
      ${esc(ru.importJson)}
    </label>
  `;
}

function ratesSheet(trip) {
  const codes = POPULAR_CURRENCIES.filter((c) => c !== 'RUB');
  return `
    <div class="sheet-head">
      <h2>${esc(ru.ratesTitle)}</h2>
      <button class="icon-btn ghost" type="button" data-action="close-rates">${icon('close', 16)}</button>
    </div>
    <p class="muted">${esc(ru.ratesHint)}</p>
    ${codes
      .map((code) => {
        const raw = trip.rates.perRub[code];
        const text = raw == null || raw === '' || Number(raw) === 0 ? '' : String(raw);
        return `<label class="rate-row"><span>1 ${esc(code)} =</span><input class="input" data-rate-code="${esc(code)}" inputmode="decimal" value="${esc(text)}" placeholder="0" /><span>₽</span></label>`;
      })
      .join('')}
    <button class="btn btn-primary" type="button" data-action="rates-save">${esc(ru.save)}</button>
  `;
}

function overlay(inner, extraClass = '') {
  return `<div class="picker-backdrop ${extraClass}" data-action="backdrop">
    <div class="picker-sheet" role="dialog" aria-modal="true" data-testid="picker-sheet">${inner}</div>
  </div>`;
}

export function renderApp(root, store) {
  const trip = activeTrip(store);
  const cycle = trip ? displayCycle(trip.baseCurrency, trip.localCurrency, trip.cycleExtraCodes) : ['RUB'];
  const display = trip
    ? cycle.includes(store.ui.displayCurrency) ? store.ui.displayCurrency : trip.baseCurrency || cycle[0]
    : 'RUB';
  let body = '';
  if (store.ui.screen === 'create') body = createScreen(store);
  else if (store.ui.screen === 'trip' && trip) {
    const summary = computeTrip(trip, trip.rates.perRub, display);
    if (store.ui.tab === 'accounts') body = accountsTab(store, trip, summary, display);
    else if (store.ui.tab === 'results') body = resultsTab(store, trip, summary, display);
    else body = tripHome(store, trip, summary, display);
  } else body = homeScreen(store);

  let extra = '';
  if (store.ui.backupOpen) extra += overlay(backupSheet(store));
  if (store.ui.ratesOpen && trip) extra += overlay(ratesSheet(trip));
  if (store.ui.sheet && trip) {
    const inner =
      store.ui.sheet.type === 'expense'
        ? expenseSheet(trip, store.ui.sheet, store.ui.ccyMenu)
        : simpleOpSheet(trip, store.ui.sheet, store.ui.ccyMenu);
    extra += overlay(inner, store.ui.sheet.type === 'expense' ? 'is-form-sheet is-expense-sheet' : 'is-form-sheet');
  } else if (store.ui.sheet && store.ui.sheet.type === 'confirm') {
    extra += overlay(simpleOpSheet({ members: [] }, store.ui.sheet));
  }
  const tabNav = store.ui.screen === 'trip' && trip ? tabsHtml(store.ui.tab || 'home') : '';
  root.innerHTML = `<div id="page-scroll" data-testid="page-scroll">${body}</div>${tabNav}${extra}`;
}
