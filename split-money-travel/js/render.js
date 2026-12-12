import { ACCOUNT, computeTrip, expensePayerIds, previewExpense } from './calc.js';
import { CATEGORIES, categoryById, ru, t } from './i18n.js';
import {
  convertMinor,
  CURRENCIES,
  displayCycle,
  extraCycleOptions,
  FX_SPREAD_PRESETS,
  formatMoney,
  formatRate,
  POPULAR_CURRENCIES,
  quickCurrencyOrder,
  ratesWithSpread,
  secondaryDisplayCurrency,
  splitDiff,
  splitsBalanced,
  splitsSum,
  currencySymbol,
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

function icon(name) {
  const common = 'width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if (name === 'home') {
    return `<svg ${common}><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/></svg>`;
  }
  if (name === 'card') {
    return `<svg ${common}><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/></svg>`;
  }
  if (name === 'bars') {
    return `<svg ${common}><path d="M4 19V10"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M20 19V8"/></svg>`;
  }
  if (name === 'back') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>`;
  }
  if (name === 'gear') {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96c-.5-.4-1.04-.7-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.14.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.81 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.24.42.34.68.22l2.39-.96c.5.39 1.04.7 1.63.94l.36 2.54c.06.24.26.42.5.42h3.8c.24 0 .44-.18.5-.42l.36-2.54c.59-.24 1.14-.55 1.63-.94l2.39.96c.26.12.55.02.68-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>`;
  }
  if (name === 'plus') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
  }
  if (name === 'close') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
  }
  if (name === 'pen') {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>`;
  }
  if (name === 'people') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="16" cy="9" r="2.4"/><path d="M4 19c.5-3 2.6-5 5-5s4.5 2 5 5"/><path d="M14.5 14.2c1.9.3 3.6 1.8 4.1 4.8"/></svg>`;
  }
  if (name === 'check') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg>`;
  }
  if (name === 'check-sm') {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg>`;
  }
  if (name === 'down') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
  }
  if (name === 'refresh') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.2-5.5"/><path d="M20 4v6h-6"/></svg>`;
  }
  return '';
}

function topBar({ eyebrow, title, back, extra }) {
  return `
    <header class="top">
      <div class="top-row">
        ${back ? `<button class="icon-btn" type="button" data-action="${esc(back)}" aria-label="${esc(ru.back)}">${icon('back')}</button>` : '<span class="icon-btn is-ghost"></span>'}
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
          ${icon(item.icon)}
          <span>${esc(item.label)}</span>
        </button>`,
        )
        .join('')}
    </nav>`;
}

function currencyChips(selected, codes, action) {
  return `<div class="ccy-row">
    ${codes
      .map((code) => {
        const on = code === selected ? ' is-on' : '';
        return `<button class="ccy-chip${on}" type="button" data-action="${esc(action)}" data-code="${esc(code)}">${esc(currencySymbol(code))}</button>`;
      })
      .join('')}
  </div>`;
}

function moneyPair({
  amountMinor,
  fromCode,
  trip,
  display,
  clickable = true,
  withSign = false,
  align = 'start',
  extraClass = '',
  testid = 'money-pair',
}) {
  const view = viewRatesForTrip(trip);
  const home = trip.baseCurrency;
  const local = trip.localCurrency;
  const primary = display || home;
  const secondary = secondaryDisplayCurrency(primary, home, local);
  const main = convertMinor(amountMinor, fromCode, primary, view);
  const sub = secondary ? convertMinor(amountMinor, fromCode, secondary, view) : null;
  const cls = [
    'money-pair',
    clickable ? 'money-tap' : '',
    align === 'end' ? 'is-end' : 'is-start',
    extraClass,
  ]
    .filter(Boolean)
    .join(' ');
  const inner = `
    <strong class="money-main">${esc(formatMoney(main, primary, { withSign }))}</strong>
    ${sub != null ? `<span class="money-sub">${esc(formatMoney(sub, secondary, { withSign }))}</span>` : ''}`;
  if (clickable) {
    return `<button class="${cls}" type="button" data-action="cycle-display" data-testid="${esc(testid)}" aria-label="${esc(ru.tapToSwitch)}">${inner}</button>`;
  }
  return `<span class="${cls}" data-testid="${esc(testid)}">${inner}</span>`;
}

function rateCaption(trip) {
  const local = trip.localCurrency;
  const cb = Number(trip.rates.perRub[local]);
  const spread = tripSpreadPercent(trip);
  const view = ratesWithSpread(trip.rates.perRub, spread)[local];
  if (!cb || local === 'RUB') return '';
  if (!spread) return `1 ${currencySymbol(local)} = ${formatRate(cb)} ₽`;
  return `${ru.spreadCbr} 1 ${currencySymbol(local)} = ${formatRate(cb)} ₽ · ${ru.spreadCalc} ${formatRate(view)} ₽ (+${spread}%)`;
}

function potCard(trip, summary, display, { compact = false } = {}) {
  const pot = summary.pot;
  const pct = Math.round(pot.ratio * 1000) / 10;
  const caption = rateCaption(trip);
  return `
    <section class="card pot-card" data-testid="pot-card">
      <div class="pot-head">
        <div>
          <p class="card-kicker">${esc(ru.potTitle)}</p>
          ${moneyPair({ amountMinor: pot.remaining, fromCode: pot.currency, trip, display, extraClass: 'sum-pair' })}
          ${caption ? `<p class="muted small">${esc(caption)}</p>` : ''}
        </div>
        <button class="plus-btn" type="button" data-action="open-topup" aria-label="${esc(ru.topupTitle)}">${icon('plus')}</button>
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
          ${moneyPair({ amountMinor: expenses.total, fromCode: expenses.currency, trip, display, extraClass: 'sum-pair' })}
        </div>
        <button class="icon-btn ghost" type="button" data-action="toggle-expenses" aria-expanded="${open ? 'true' : 'false'}" aria-label="${esc(ru.periodExpenses)}">
          <span class="file-card-chevron${open ? ' is-open' : ''}">${icon('down')}</span>
        </button>
      </div>
      ${
        open
          ? `<div class="who-grid">
        ${rows
          .map(
            (row) => `<div class="who-cell"><span>${esc(row.name)}</span><strong>${esc(formatMoney(row.amount, expenses.currency))}</strong></div>`,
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
    const payers = expensePayerIds(op).map((id) => memberName(trip, id));
    const payer = op.account === 'personal' && payers.length ? ` · ${payers.join(', ')}` : '';
    return `${cat.label} · ${acc}${payer}`;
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

function opTitle(trip, op) {
  if (op.description) return op.description;
  if (op.type === 'topup') return ru.opTopup;
  if (op.type === 'loan') return `${memberName(trip, op.toId)} взял в долг у ${memberName(trip, op.fromId)}`;
  if (op.type === 'settlement') return `${memberName(trip, op.fromId)} вернул ${memberName(trip, op.toId)}`;
  return categoryById(op.category).label;
}

function opEmoji(op) {
  if (op.type === 'expense') return categoryById(op.category).emoji;
  if (op.type === 'topup') return '💰';
  if (op.type === 'loan') return '🤝';
  if (op.type === 'settlement') return '✅';
  return '•';
}

function opAmountClass(op) {
  if (op.type === 'topup' || op.type === 'settlement') return 'is-plus';
  if (op.type === 'loan') return 'is-loan';
  return 'is-minus';
}

function opAmountText(op) {
  const money = formatMoney(op.amountMinor, op.currency);
  if (op.type === 'expense') return `−${money}`;
  if (op.type === 'topup') return `+${money}`;
  return money;
}

function historyHtml(trip, openId) {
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
              return `
              <div class="op-row${open ? ' is-open' : ''}" data-op-id="${esc(op.id)}">
                <button class="op-main" type="button" data-action="toggle-op" data-id="${esc(op.id)}">
                  <span class="op-emoji" aria-hidden="true">${opEmoji(op)}</span>
                  <span class="op-text">
                    <strong>${esc(opTitle(trip, op))}</strong>
                    <span class="muted small">${esc(opSubtitle(trip, op))}</span>
                  </span>
                  <span class="op-amt ${opAmountClass(op)}">${esc(opAmountText(op))}</span>
                </button>
                <button class="op-edit" type="button" data-action="edit-op" data-id="${esc(op.id)}">${icon('pen')} ${esc(ru.edit)}</button>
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
      extra: `<button class="icon-btn" type="button" data-action="open-settings" aria-label="${esc(ru.settings)}">${icon('gear')}</button>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        ${potCard(trip, summary, display)}
        ${expensesCard(trip, summary, store.ui.expensesOpen !== false, display)}
        <div class="cta-row">
          <button class="btn btn-primary" type="button" data-action="open-expense">${esc(ru.addExpense)}</button>
          <button class="btn btn-ghost btn-compact" type="button" data-action="open-loan">${esc(ru.toLoan)}</button>
        </div>
        ${historyHtml(trip, store.ui.historyOpenId)}
      </div>
    </main>
    ${tabsHtml('home')}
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
              <span class="badge subtle">${esc(kind)}</span>
            </button>`,
            )
            .join('')}
          <p class="pair-note"><span class="badge">${esc(link.kind === 'family' ? ru.linkKindFamily : ru.linkKindCouple)}</span> ${esc(joinNames(people.map((p) => p.name)))} — ${esc(ru.pairCalc)}</p>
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

function accountsTab(store, trip, summary, display) {
  const membersOpen = store.ui.membersOpen === true;
  const eyebrow = `${esc(trip.name)} · ${esc(formatDateRange(trip.startDate, trip.endDate))}`;
  return `
    ${topBar({
      eyebrow,
      title: esc(ru.accountsTitle),
      back: 'go-home',
      extra: `<div class="top-extra">
        <button class="linkish members-btn${membersOpen ? ' is-on' : ''}" type="button" data-action="toggle-members">${esc(ru.membersShort)} · ${trip.members.length}</button>
        <button class="icon-btn" type="button" data-action="open-member" aria-label="${esc(ru.addMember)}">${icon('plus')}</button>
      </div>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        <section class="card">
          <div class="section-head tight">
            <h2>${esc(ru.personalBalances)}</h2>
            <button class="btn btn-ghost btn-tiny" type="button" data-action="open-loan">${esc(ru.takeLoan)}</button>
          </div>
          ${trip.members
            .map((m) => {
              const value = summary.balances[m.id] || 0;
              const shown = summary.balancesDisplay[m.id] || 0;
              const spent = summary.consumedAll[m.id] || 0;
              const cls = shown > 0 ? 'is-plus' : shown < 0 ? 'is-minus' : '';
              const status = shown > 0 ? ru.inPlus : shown < 0 ? ru.inMinus : ru.even;
              const partner = pairPartnerName(trip, m.id);
              return `
                <div class="balance-row">
                  <span class="avatar">${esc(initials(m.name))}</span>
                  <span class="grow">
                    ${nameLine(trip, m.name, m.id)}
                    <span class="spent-line">
                      <span class="muted small">${esc(ru.spentLabel)}</span>
                      ${moneyPair({
                        amountMinor: spent,
                        fromCode: summary.base,
                        trip,
                        display,
                        clickable: true,
                        extraClass: 'tiny-pair',
                      })}
                    </span>
                    ${partner ? `<span class="muted small">${esc(linkForMember(trip, m.id)?.kind === 'family' ? ru.inFamily : ru.inPair)} · ${esc(partner)}</span>` : ''}
                  </span>
                  <span class="bal ${cls}">
                    ${moneyPair({
                      amountMinor: value,
                      fromCode: summary.base,
                      trip,
                      display,
                      withSign: true,
                      align: 'end',
                      extraClass: cls,
                    })}
                    <span class="muted small">${esc(status)}</span>
                  </span>
                </div>`;
            })
            .join('')}
        </section>
        ${potCard(trip, summary, display)}
        <div class="contrib-row">
          ${trip.members
            .map((m) => {
              const amt = summary.pot.contributions[m.id] || 0;
              return `<div class="contrib"><span>${esc(m.name)}</span>${moneyPair({
                amountMinor: amt,
                fromCode: summary.base,
                trip,
                display,
                align: 'end',
                extraClass: 'tiny-pair',
              })}</div>`;
            })
            .join('')}
        </div>
        ${
          membersOpen
            ? `<section class="card" data-testid="members-card">
          <div class="section-head tight">
            <h2>${esc(ru.members)} · ${trip.members.length}</h2>
            <button class="linkish" type="button" data-action="open-link">${esc(ru.linkAction)}</button>
          </div>
          ${memberRows(trip) || `<p class="muted">${esc(ru.needMembers)}</p>`}
          <p class="muted small">Связи только визуальные: долги считаются у каждого отдельно.</p>
        </section>`
            : ''
        }
      </div>
    </main>
    ${tabsHtml('accounts')}
  `;
}

function resultsTab(store, trip, summary, display) {
  const n = Math.max(1, trip.members.length);
  const avg = Math.round(summary.expenses.total / n);
  const asOf = trip.rates.fetchedAt;
  const date = asOf
    ? new Date(asOf).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
    : '';
  const caption = rateCaption(trip);
  const eyebrow = `${esc(trip.name)} · ${esc(formatDateRange(trip.startDate, trip.endDate))}`;
  return `
    ${topBar({
      eyebrow,
      title: esc(ru.tabResults),
      back: 'go-home',
      extra: `<button class="icon-btn" type="button" data-action="open-backup" aria-label="${esc(ru.backupTitle)}">↓</button>`,
    })}
    ${toastHtml(store.ui.toast)}
    <main id="main">
      <div class="stack">
        <section class="card">
          <p class="card-kicker">${esc(ru.resultsSpent)}</p>
          ${moneyPair({ amountMinor: summary.expenses.total, fromCode: summary.expenses.currency, trip, display, extraClass: 'sum-pair huge-pair' })}
          <p class="muted small">${esc(t('resultsAvg', { amount: formatMoney(avg, display) }))} · ${esc(ru.tapToSwitch)}</p>
          <p class="muted tiny">${esc([date && `Курс на ${date}`, caption].filter(Boolean).join(': '))}</p>
          <div class="rate-actions">
            <button class="btn btn-ghost btn-tiny" type="button" data-action="refresh-rates">${icon('refresh')} ${esc(ru.refreshRates)}</button>
            <button class="btn btn-ghost btn-tiny" type="button" data-action="open-rates">${esc(ru.editRates)}</button>
          </div>
          ${store.ui.ratesStatus ? `<p class="muted small">${esc(store.ui.ratesStatus)}</p>` : ''}
        </section>
        <section class="card">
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
                        <strong>${esc(from)} → ${esc(to)}</strong>
                        ${moneyPair({
                          amountMinor: row.amountMinor,
                          fromCode: summary.base,
                          trip,
                          display,
                          extraClass: 'sum-pair',
                        })}
                      </div>
                      <button class="btn btn-primary btn-tiny" type="button" data-action="open-settle" data-from="${esc(row.fromId)}" data-to="${esc(row.toId)}">${esc(ru.settleTitle)}</button>
                    </div>`;
                  })
                  .join('')
              : `<p class="muted">${esc(ru.noTransfers)}</p>`
          }
        </section>
      </div>
    </main>
    ${tabsHtml('results')}
  `;
}

function homeScreen(store) {
  const trips = [...store.trips].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return `
    ${topBar({
      eyebrow: esc(ru.homeEyebrow),
      title: esc(ru.homeTitle),
      extra: `<button class="icon-btn" type="button" data-action="open-backup" aria-label="${esc(ru.backupTitle)}">↓</button>`,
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
    ? `<span class="tick tick-on" aria-hidden="true">${icon('check-sm')}</span>`
    : `<span class="tick tick-off" aria-hidden="true"></span>`;
}

function isMe(trip, id) {
  return Boolean(trip?.meId && id && trip.meId === id);
}

function meBadge(trip, id) {
  return isMe(trip, id) ? `<span class="me-badge">${esc(ru.iAm)}</span>` : '';
}

function nameLine(trip, name, id) {
  return `<span class="name-line"><strong>${esc(name)}</strong>${meBadge(trip, id)}</span>`;
}

function amountField(sheet, trip, id = 'sheet-amount') {
  const codes = quickCurrencyOrder(trip?.baseCurrency || 'RUB', trip?.localCurrency || 'THB');
  return `
    <div class="field amount-field">
      <span>${esc(ru.amount)}</span>
      <div class="amount-box" data-action="focus-amount">
        <input class="amount-input" id="${id}" inputmode="decimal" autocomplete="off" value="${esc(sheet.amountText || '')}" placeholder="0" />
        ${currencyChips(sheet.currency, codes, 'sheet-currency')}
      </div>
    </div>`;
}

function minorInput(valueMinor, action, id) {
  const text = valueMinor ? String((valueMinor / 100).toLocaleString('ru-RU')).replace(/\u00a0/g, ' ') : '0';
  return `<input class="split-input" inputmode="decimal" data-action="${esc(action)}" data-id="${esc(id)}" value="${esc(text)}" />`;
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

function expenseSheet(trip, sheet) {
  const editing = Boolean(sheet.editingId);
  const step = Number(sheet.step) || 1;
  const title = editing ? ru.editExpense : ru.newExpense;
  const selected = new Set(sheet.selectedIds || []);
  const allOn = trip.members.length > 0 && trip.members.every((m) => selected.has(m.id));
  const total = Math.round(Number(sheet.amountMinor) || 0);
  const splits = sheet.splits || [];
  const diff = splitDiff(total, splits);
  const custom = Boolean(sheet.splitTouched);
  const paidCustom = Boolean(sheet.paidTouched);
  const paidEqual = Boolean(sheet.paidEqual);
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
  const paidPeople = (() => {
    const ids = new Set(sheet.selectedIds || []);
    if (trip.meId) ids.add(trip.meId);
    for (const row of sheet.paidShares || []) ids.add(row.memberId);
    return trip.members.filter((m) => ids.has(m.id));
  })();
  if (step === 1) {
    return `
      <div class="sheet-head">
        <h2>${esc(title)}</h2>
        <span class="muted small">${esc(t('stepOf', { n: 1, m: 2 }))}</span>
        <button class="icon-btn ghost" type="button" data-action="close-sheet" aria-label="${esc(ru.close)}">${icon('close')}</button>
      </div>
      ${amountField(sheet, trip)}
      <p class="hint tight">${esc(ru.amountHint)}</p>
      <p class="muted small" id="amount-hint"></p>
      <p class="field-label">${esc(ru.category)}</p>
      <div class="cat-grid">
        ${CATEGORIES.map((item) => {
          const on = item.id === sheet.category ? ' is-on' : '';
          return `<button class="cat${on}" type="button" data-action="sheet-category" data-id="${item.id}"><span>${item.emoji}</span>${esc(item.label)}</button>`;
        }).join('')}
      </div>
      <label class="field">
        <span>${esc(ru.description)}</span>
        <input class="input" id="sheet-desc" value="${esc(sheet.description || '')}" placeholder="${esc(ru.descriptionPh)}" autocomplete="off" />
      </label>
      <p class="hint tight">${esc(ru.descriptionHint)}</p>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="expense-next">${esc(ru.next)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    `;
  }
  const footerDiff = sheet.account === ACCOUNT.PERSONAL ? paidDiff : coverDiff || (custom ? diff : 0);
  return `
    <div class="sheet-head">
      <h2>${esc(title)}</h2>
      <span class="muted small">${esc(t('stepOf', { n: 2, m: 2 }))}</span>
      <button class="icon-btn ghost" type="button" data-action="close-sheet" aria-label="${esc(ru.close)}">${icon('close')}</button>
    </div>
    <div class="sheet-scroll">
    <div class="summary-line-row">
      <div>
        <p class="muted small">${esc(cat.emoji)} ${esc(cat.label)}${sheet.description ? ` · ${esc(sheet.description)}` : ''}</p>
        <p class="sum">${esc(formatMoney(total, sheet.currency))}</p>
      </div>
      <button class="linkish" type="button" data-action="expense-back">${esc(ru.edit)}</button>
    </div>
    <div class="section-head tight">
      <p class="field-label flush">${esc(ru.whoParticipated)}</p>
      <div class="mini-tog">
        <button class="mini-tog-btn${!custom ? ' is-on' : ''}" type="button" data-action="sheet-equalize">${esc(ru.splitEqual)}</button>
        <button class="mini-tog-btn${custom ? ' is-on' : ''}" type="button" data-action="sheet-split-mode" data-id="custom">${esc(ru.splitCustom)}</button>
      </div>
    </div>
    <p class="hint tight">${esc(ru.whoParticipatedHint)}</p>
    <div class="pill-row" data-testid="who-participated">
      <button class="pill${allOn ? ' is-on' : ''}" type="button" data-action="sheet-for-all">${esc(ru.forAll)}</button>
      ${trip.members
        .map((m) => {
          const on = selected.has(m.id);
          return `<button class="pill${on ? ' is-on' : ''}" type="button" data-action="sheet-toggle-member" data-id="${esc(m.id)}">${esc(m.name)}${isMe(trip, m.id) ? ` · ${esc(ru.iAm)}` : ''}</button>`;
        })
        .join('')}
    </div>
    ${
      custom
        ? `<div class="select-list">
        ${trip.members
          .filter((m) => selected.has(m.id))
          .map((m) => {
            const split = splits.find((s) => s.memberId === m.id);
            return `<div class="person-split is-custom">
              <div class="person-row is-on">
                <span class="avatar">${esc(initials(m.name))}</span>
                <span class="grow">${nameLine(trip, m.name, m.id)}</span>
              </div>
              ${minorInput(split?.amountMinor || 0, 'sheet-split', m.id)}
            </div>`;
          })
          .join('')}
      </div>`
        : ''
    }
    <p class="field-label">${esc(ru.payFrom)}</p>
    <div class="toggle-pair">
      <button class="tog${sheet.account !== 'personal' ? ' is-on' : ''}" type="button" data-action="sheet-account" data-id="shared">${esc(ru.shared)}</button>
      <button class="tog${sheet.account === 'personal' ? ' is-on' : ''}" type="button" data-action="sheet-account" data-id="personal">${esc(ru.personal)}</button>
    </div>
    ${
      sheet.account === 'personal'
        ? paidCustom || paidEqual
          ? `<p class="hint tight">${esc(ru.whoPaidHint)}</p>`
          : ''
        : `<p class="hint tight">${esc(shortfall ? t('hintPotShort', { amount: formatMoney(shortfall, sheet.currency) }) : t('hintPotOk', { amount: formatMoney(potLeft, sheet.currency) }))}</p>`
    }
    ${
      sheet.account === 'personal'
        ? `<div class="section-head tight">
        <p class="field-label flush">${esc(ru.whoPaid)}</p>
        <div class="mini-tog">
          <button class="mini-tog-btn${!paidCustom && !paidEqual ? ' is-on' : ''}" type="button" data-action="sheet-paid-me">${esc(ru.paidMe)}</button>
          <button class="mini-tog-btn${paidEqual && !paidCustom ? ' is-on' : ''}" type="button" data-action="sheet-paid-equal">${esc(ru.paidEqual)}</button>
        </div>
      </div>
      <div class="select-list" data-testid="who-paid">
        ${paidPeople
          .filter((m) => paidCustom || paidEqual || ((sheet.paidShares || []).find((item) => item.memberId === m.id)?.amountMinor || 0) > 0)
          .map((m) => {
            const row = (sheet.paidShares || []).find((item) => item.memberId === m.id);
            const amount = row ? row.amountMinor : 0;
            return `<div class="person-split is-custom">
              <div class="person-row${amount ? ' is-on' : ''}">
                <span class="avatar">${esc(initials(m.name))}</span>
                <span class="grow">${nameLine(trip, m.name, m.id)}</span>
              </div>
              ${minorInput(amount, 'sheet-paid', m.id)}
            </div>`;
          })
          .join('')}
      </div>
      ${!paidCustom && !paidEqual ? `<p class="hint tight">${esc(ru.othersPaidZero)}</p>` : ''}`
        : ''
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
            const amount = row ? row.amountMinor : 0;
            return `<div class="person-split is-custom">
              <div class="person-row${amount ? ' is-on' : ''}">
                <span class="avatar">${esc(initials(m.name))}</span>
                <span class="grow">${nameLine(trip, m.name, m.id)}</span>
              </div>
              ${minorInput(amount, 'sheet-cover', m.id)}
            </div>`;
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
      <button class="icon-btn" type="button" data-action="expense-back" aria-label="${esc(ru.back)}">${icon('back')}</button>
      <button class="btn btn-primary" type="button" data-action="expense-save" ${ok ? '' : 'disabled'}>${esc(ru.confirm)}</button>
    </div>
    ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    </div>
  `;
}

function simpleOpSheet(trip, sheet) {
  const editing = Boolean(sheet.editingId);
  if (sheet.type === 'topup') {
    return `
      <div class="sheet-head">
        <h2>${esc(editing ? ru.editOp : ru.topupTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
      </div>
      <p class="muted">${esc(ru.topupHint)}</p>
      ${amountField(sheet, trip)}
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
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
      </div>
      <label class="field">
        <span>${esc(ru.loanWho)}</span>
        <select class="input" id="loan-to">${trip.members.map((m) => `<option value="${esc(m.id)}" ${m.id === sheet.toId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      </label>
      <label class="field">
        <span>${esc(ru.loanFrom)}</span>
        <select class="input" id="loan-from">${trip.members.map((m) => `<option value="${esc(m.id)}" ${m.id === sheet.fromId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      </label>
      ${amountField(sheet, trip)}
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
        <h2>${esc(ru.settleTitle)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
      </div>
      <p class="muted">${esc(memberName(trip, sheet.fromId))} возвращает ${esc(memberName(trip, sheet.toId))}</p>
      <p class="sum">${esc(t('settleLeft'))} ${esc(left)}</p>
      <p class="muted small">${esc(t('approx', { amount: leftBase }))}</p>
      ${amountField(sheet, trip)}
      <p class="muted small" id="settle-hint"></p>
      ${sheet.error ? `<p class="error">${esc(sheet.error)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="settle-save">${esc(ru.settleSave)}</button>
      ${editing ? `<button class="btn btn-danger" type="button" data-action="sheet-delete">${esc(ru.deleteOp)}</button>` : ''}
    `;
  }
  if (sheet.type === 'member') {
    return `
      <div class="sheet-head">
        <h2>${esc(sheet.memberId ? ru.edit : ru.addMember)}</h2>
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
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
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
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
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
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
      <div class="pill-row">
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
        <button class="icon-btn ghost" type="button" data-action="close-sheet">${icon('close')}</button>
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
  return `
    <div class="sheet-head">
      <h2>${esc(ru.backupTitle)}</h2>
      <button class="icon-btn ghost" type="button" data-action="close-backup">${icon('close')}</button>
    </div>
    <p class="muted">${esc(ru.backupHint)}</p>
    ${
      ask
        ? `<div class="callout">
      <p>${esc(ru.importAskTitle)}</p>
      <button class="btn btn-primary" type="button" data-action="import-mode" data-mode="add">${esc(ru.importAdd)}</button>
      <button class="btn btn-ghost" type="button" data-action="import-mode" data-mode="replace-all">${esc(ru.importReplace)}</button>
    </div>`
        : ''
    }
    <button class="btn btn-primary" type="button" data-action="export">${esc(ru.exportJson)}</button>
    <button class="btn btn-ghost" type="button" data-action="import">${esc(ru.importJson)}</button>
  `;
}

function ratesSheet(trip) {
  const codes = POPULAR_CURRENCIES.filter((c) => c !== 'RUB');
  return `
    <div class="sheet-head">
      <h2>${esc(ru.ratesTitle)}</h2>
      <button class="icon-btn ghost" type="button" data-action="close-rates">${icon('close')}</button>
    </div>
    <p class="muted">${esc(ru.ratesHint)}</p>
    ${codes
      .map((code) => {
        const value = trip.rates.perRub[code] ?? '';
        return `<label class="rate-row"><span>1 ${esc(code)} =</span><input class="input" data-rate-code="${esc(code)}" inputmode="decimal" value="${esc(String(value))}" /><span>₽</span></label>`;
      })
      .join('')}
    <button class="btn btn-primary" type="button" data-action="rates-save">${esc(ru.save)}</button>
  `;
}

function overlay(inner, extraClass = '') {
  return `<div class="picker-backdrop ${extraClass}" data-action="backdrop">
    <div class="picker-sheet" role="dialog" aria-modal="true">${inner}</div>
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
    const inner = store.ui.sheet.type === 'expense' ? expenseSheet(trip, store.ui.sheet) : simpleOpSheet(trip, store.ui.sheet);
    extra += overlay(inner, 'is-form-sheet');
  } else if (store.ui.sheet && store.ui.sheet.type === 'confirm') {
    extra += overlay(simpleOpSheet({ members: [] }, store.ui.sheet));
  }
  root.innerHTML = body + extra;
}
