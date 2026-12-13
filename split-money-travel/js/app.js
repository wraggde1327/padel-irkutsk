import { renderApp } from './render.js';
import {
  activeTrip,
  addLink,
  addMember,
  addOperation,
  applyImport,
  clearState,
  emptyUi,
  loadState,
  memberUsed,
  newTrip,
  removeOperation,
  saveState,
  STORAGE_KEY,
  touchTrip,
  updateOperation,
} from './state.js';
import { buildExportPayload, exportBackup, exportFileName, parseImportJson } from './backup.js';
import { ACCOUNT, computeTrip, expensePayerIds, lockSettlementBaseMinor, OP } from './calc.js';
import {
  amountInputText,
  convertMinor,
  displayCycle,
  equalizeSelected,
  formatMoney,
  nextDisplayCurrency,
  parseAmountInput,
  currencyPickerCodes,
  isPositiveMinor,
  selectedIdsAfterAmount,
  splitEvenly,
  splitsForMembers,
  splitsSum,
  tripSpreadPercent,
  viewRatesForTrip,
  whoMemberCount,
} from './money.js';
import { loadRates } from './currency.js';
import { ru, t } from './i18n.js';
import {
  appFrameHeight,
  keyboardAccessoryInset,
  keyboardInset,
  scrollDeltaToReveal,
  sheetBottomPad,
  shouldBlockOverscroll,
} from './viewport.js';

const root = document.getElementById('app');
const CCY_HOLD_MS = 420;
let store = loadState();
let lastRouteKey = '';
let lastSheetKey = '';
let lastOverlayKind = '';
let chromeObserver = null;
let pendingImport = null;
let ccyHold = null;
let revealTimers = [];
let frozenPageScroll = 0;
let sheetTouchY = 0;
let restVisualHeight = 0;

function routeKey() {
  return `${store.ui.screen}|${store.ui.activeId}|${store.ui.tab || ''}`;
}

function sheetKey() {
  return `${store.ui.sheet?.type || ''}|${store.ui.sheet?.step || ''}|${store.ui.backupOpen ? 'b' : ''}|${store.ui.ratesOpen ? 'r' : ''}`;
}

function overlayOpen() {
  return Boolean(store.ui.sheet || store.ui.backupOpen || store.ui.ratesOpen);
}

function overlayKind() {
  if (store.ui.sheet) return store.ui.sheet.type;
  if (store.ui.backupOpen) return 'backup';
  if (store.ui.ratesOpen) return 'rates';
  return '';
}

function lockDocumentScroll() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function readScrollState() {
  const page = document.getElementById('page-scroll');
  const sheet = document.querySelector('.picker-sheet');
  return {
    page: page ? page.scrollTop : 0,
    sheet: sheet ? sheet.scrollTop : 0,
  };
}

function restoreScroll(state, { keepPage, keepSheet }) {
  const apply = () => {
    lockDocumentScroll();
    const page = document.getElementById('page-scroll');
    if (page) page.scrollTop = keepPage ? state.page : 0;
    const sheet = document.querySelector('.picker-sheet');
    if (sheet && keepSheet) sheet.scrollTop = state.sheet;
  };
  apply();
  requestAnimationFrame(() => {
    apply();
    requestAnimationFrame(apply);
  });
}

function syncViewportChrome() {
  if (!root) return;
  const vv = window.visualViewport;
  const innerHeight = window.innerHeight || 0;
  const visHeight = vv ? vv.height : innerHeight;
  const offsetTop = vv ? vv.offsetTop : 0;
  if (visHeight >= restVisualHeight - 24) {
    restVisualHeight = Math.max(restVisualHeight, visHeight, innerHeight);
  }
  const kb = keyboardInset(innerHeight, vv ? { height: visHeight, offsetTop } : null, restVisualHeight);
  const accessory = keyboardAccessoryInset(kb);
  const appH = appFrameHeight({
    overlayOpen: overlayOpen() || document.documentElement.classList.contains('is-sheet-open'),
    innerHeight,
    visualHeight: visHeight,
    restHeight: restVisualHeight,
  });
  const tabs = root.querySelector('.tabs');
  const botH = tabs ? Math.round(tabs.getBoundingClientRect().height) : 0;
  document.documentElement.classList.toggle('is-keyboard', kb >= 80);
  document.documentElement.style.setProperty('--kb-inset', `${kb}px`);
  document.documentElement.style.setProperty('--kb-pad', `${sheetBottomPad(kb)}px`);
  document.documentElement.style.setProperty('--kb-accessory', `${accessory}px`);
  document.documentElement.style.setProperty('--vv-height', `${Math.round(visHeight)}px`);
  document.documentElement.style.setProperty('--vv-offset', `${Math.round(offsetTop)}px`);
  document.documentElement.style.setProperty('--app-height', `${appH}px`);
  root.style.setProperty('--chrome-bottom', `${botH}px`);
}

function watchChromeInsets() {
  syncViewportChrome();
  if (typeof ResizeObserver === 'undefined') return;
  if (!chromeObserver) chromeObserver = new ResizeObserver(() => syncViewportChrome());
  chromeObserver.disconnect();
  const tabs = root.querySelector('.tabs');
  if (tabs) chromeObserver.observe(tabs);
}

function focusedFieldBox(el) {
  const wrap = el.closest('label.field, .field, .person-split, .amount-field') || el;
  return wrap.getBoundingClientRect();
}

function revealFocusedField() {
  const el = document.activeElement;
  if (!el || !el.matches?.('input, textarea, select')) return;
  const sheet = el.closest('.picker-sheet');
  const scroller = sheet || document.getElementById('page-scroll');
  if (!scroller) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return;
  }
  const vv = window.visualViewport;
  const viewTop = vv ? vv.offsetTop : 0;
  const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const field = focusedFieldBox(el);
  const box = scroller.getBoundingClientRect();
  const delta = scrollDeltaToReveal({
    fieldTop: field.top,
    fieldBottom: field.bottom,
    scrollerTop: box.top,
    scrollerBottom: box.bottom,
    viewTop,
    viewBottom,
    padTop: 16,
    padBottom: 12,
  });
  if (delta) scroller.scrollTop += delta;
}

function scheduleRevealFocusedField() {
  revealTimers.forEach((id) => window.clearTimeout(id));
  revealTimers = [0, 160, 320].map((ms) =>
    window.setTimeout(() => {
      syncViewportChrome();
      requestAnimationFrame(revealFocusedField);
    }, ms),
  );
}

function sheetScrollerFromEvent(target) {
  const node = target instanceof Element ? target : target?.parentElement;
  if (!(node instanceof Element)) return null;
  return node.closest('.picker-sheet');
}

function freezeBackgroundScroll(top) {
  frozenPageScroll = Math.max(0, Number(top) || 0);
}

function pinBackgroundScroll() {
  if (!overlayOpen()) return;
  const page = document.getElementById('page-scroll');
  if (page && page.scrollTop !== frozenPageScroll) page.scrollTop = frozenPageScroll;
}

function onOverlayTouchStart(event) {
  if (!overlayOpen()) return;
  sheetTouchY = event.touches?.[0]?.clientY ?? 0;
}

function onOverlayTouchMove(event) {
  if (!overlayOpen()) return;
  const y = event.touches?.[0]?.clientY ?? sheetTouchY;
  const dy = y - sheetTouchY;
  if (Math.abs(dy) < 12) {
    pinBackgroundScroll();
    return;
  }
  const scroller = sheetScrollerFromEvent(event.target);
  const goingDown = dy < 0;
  if (
    shouldBlockOverscroll({
      hasScroller: Boolean(scroller),
      scrollTop: scroller?.scrollTop ?? 0,
      clientHeight: scroller?.clientHeight ?? 0,
      scrollHeight: scroller?.scrollHeight ?? 0,
      goingDown,
    })
  ) {
    event.preventDefault();
  }
  pinBackgroundScroll();
}

function onOverlayWheel(event) {
  if (!overlayOpen()) return;
  const scroller = sheetScrollerFromEvent(event.target);
  if (
    shouldBlockOverscroll({
      hasScroller: Boolean(scroller),
      scrollTop: scroller?.scrollTop ?? 0,
      clientHeight: scroller?.clientHeight ?? 0,
      scrollHeight: scroller?.scrollHeight ?? 0,
      goingDown: event.deltaY > 0,
    })
  ) {
    event.preventDefault();
  }
  pinBackgroundScroll();
}

function persist() {
  saveState(store);
}

function trip() {
  return activeTrip(store);
}

function displayOf(t0 = trip()) {
  if (!t0) return 'RUB';
  const cycle = displayCycle(t0.baseCurrency, t0.localCurrency, t0.cycleExtraCodes);
  const cur = store.ui.displayCurrency;
  if (cur && cycle.includes(cur)) return cur;
  return t0.baseCurrency || cycle[0];
}

function clearCcyHold() {
  if (ccyHold?.timer) window.clearTimeout(ccyHold.timer);
  ccyHold = null;
}

function cycleDisplayCcy() {
  const t0 = trip();
  if (!t0) return;
  const cycle = displayCycle(t0.baseCurrency, t0.localCurrency, t0.cycleExtraCodes);
  store.ui.displayCurrency = nextDisplayCurrency(displayOf(t0), cycle);
  store.ui.ccyMenu = null;
  paint();
}

function cycleSheetCcy() {
  const sheet = store.ui.sheet;
  const t0 = trip();
  if (!sheet || !t0) return;
  sheetAmountFromDom();
  const cycle = currencyPickerCodes(
    t0.baseCurrency || 'RUB',
    t0.localCurrency || 'THB',
    t0.cycleExtraCodes,
    sheet.currency,
  );
  sheet.currency = nextDisplayCurrency(sheet.currency, cycle);
  store.ui.ccyMenu = null;
  paint();
}

function onCcyPointerDown(event) {
  const btn = event.target.closest?.('[data-action="cycle-or-pick-ccy"]');
  if (!btn || (event.button != null && event.button !== 0)) return;
  const menuId = btn.dataset.menu || 'display';
  if (store.ui.ccyMenu === menuId) {
    clearCcyHold();
    store.ui.ccyMenu = null;
    paint();
    return;
  }
  clearCcyHold();
  const kind = menuId === 'sheet' ? 'sheet' : 'display';
  ccyHold = {
    kind,
    menuId,
    opened: false,
    timer: window.setTimeout(() => {
      if (!ccyHold) return;
      ccyHold.opened = true;
      store.ui.ccyMenu = menuId;
      paint();
    }, CCY_HOLD_MS),
  };
}

function onCcyPointerUp(event) {
  if (!ccyHold) return;
  const hold = ccyHold;
  window.clearTimeout(hold.timer);
  ccyHold = null;
  if (hold.opened) return;
  const el = typeof event.clientX === 'number' ? document.elementFromPoint(event.clientX, event.clientY) : null;
  if (!el?.closest?.('[data-action="cycle-or-pick-ccy"]')) return;
  if (hold.kind === 'sheet') cycleSheetCcy();
  else cycleDisplayCcy();
}

function onCcyPointerCancel() {
  clearCcyHold();
}

function toast(message) {
  store.ui.toast = message;
  paint();
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => {
    if (store.ui.toast === message) {
      store.ui.toast = '';
      paint();
    }
  }, 2800);
}

function closeOverlays() {
  store.ui.sheet = null;
  store.ui.backupOpen = false;
  store.ui.ratesOpen = false;
  store.ui.importAsk = null;
  store.ui.exportCopy = null;
  store.ui.membersOpen = false;
}

async function runExport(filename, payload) {
  const result = await exportBackup(filename, payload);
  if (result.method === 'copy') {
    store.ui.exportCopy = { filename: result.filename, json: result.json };
    store.ui.backupOpen = true;
    toast(ru.exportSaveFailed);
    return;
  }
}

async function copyExportText() {
  const text = store.ui.exportCopy?.json || '';
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      toast(ru.exportCopied);
      return;
    }
  } catch {
    /* запасной путь через textarea */
  }
  const area = document.querySelector('[data-testid="export-json-text"]');
  if (!area || typeof area.select !== 'function') {
    toast(ru.exportSaveFailed);
    return;
  }
  area.focus();
  area.select();
  try {
    const ok = document.execCommand('copy');
    toast(ok ? ru.exportCopied : ru.exportSaveFailed);
  } catch {
    toast(ru.exportSaveFailed);
  }
}

function openMembersSheet() {
  store.ui.sheet = { type: 'members' };
  store.ui.membersOpen = true;
}

function finishSheet(fromMembers) {
  closeOverlays();
  if (fromMembers) openMembersSheet();
}

function ensureDraft() {
  if (!store.ui.createDraft) {
    store.ui.createDraft = {
      name: '',
      startDate: '',
      endDate: '',
      baseCurrency: 'RUB',
      localCurrency: 'THB',
      members: [],
      memberInput: '',
      meId: null,
      nextId: 1,
    };
  }
  return store.ui.createDraft;
}

function readDraftFromDom() {
  const d = ensureDraft();
  const name = document.getElementById('draft-name');
  const start = document.getElementById('draft-start');
  const end = document.getElementById('draft-end');
  const base = document.getElementById('draft-base');
  const local = document.getElementById('draft-local');
  const member = document.getElementById('draft-member');
  if (name) d.name = name.value;
  if (start) d.startDate = start.value;
  if (end) d.endDate = end.value;
  if (base) d.baseCurrency = base.value;
  if (local) d.localCurrency = local.value;
  if (member) d.memberInput = member.value;
  return d;
}

function sheetAmountFromDom() {
  const sheet = store.ui.sheet;
  if (!sheet) return;
  const input = document.getElementById('sheet-amount');
  if (!input) return;
  sheet.amountText = input.value;
  const parsed = parseAmountInput(input.value);
  sheet.amountMinor = parsed == null ? 0 : parsed;
}

function descFromDom() {
  const el = document.getElementById('sheet-desc');
  if (el && store.ui.sheet) store.ui.sheet.description = el.value;
}

function paint() {
  if (!root) return;
  sheetAmountFromDom();
  descFromDom();
  const nextRoute = routeKey();
  const nextSheet = sheetKey();
  const keepPage = nextRoute === lastRouteKey;
  const keepSheet = keepPage && nextSheet === lastSheetKey;
  const savedScroll = readScrollState();
  const active = document.activeElement;
  const id = active && (active.id || active.getAttribute?.('data-id') || '');
  const tag = active && active.tagName;
  const restoreFocus = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  const start = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  const end = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
  const liveValue = restoreFocus && active && typeof active.value === 'string' ? active.value : null;
  const action = active?.getAttribute?.('data-action');
  const dataId = active?.getAttribute?.('data-id');
  renderApp(root, store);
  persist();
  const sheetChanged = nextSheet !== lastSheetKey;
  lastRouteKey = nextRoute;
  lastSheetKey = nextSheet;
  const overlay = overlayOpen();
  document.documentElement.classList.toggle('is-sheet-open', overlay);
  document.body.classList.toggle('is-sheet-open', overlay);
  const kind = overlayKind();
  const overlayJustOpened = Boolean(kind) && kind !== lastOverlayKind;
  lastOverlayKind = kind;
  if (overlayJustOpened) {
    const sheetEl = document.querySelector('.picker-sheet');
    if (sheetEl) {
      sheetEl.classList.add('is-entering');
      sheetEl.addEventListener('animationend', () => sheetEl.classList.remove('is-entering'), { once: true });
    }
  }
  restoreScroll(savedScroll, { keepPage, keepSheet });
  const page = document.getElementById('page-scroll');
  if (overlay) {
    freezeBackgroundScroll(keepPage ? savedScroll.page : page?.scrollTop || 0);
    page?.addEventListener('scroll', pinBackgroundScroll, { passive: true });
    page?.addEventListener('wheel', onOverlayWheel, { passive: false });
    page?.addEventListener('touchmove', onOverlayTouchMove, { passive: false });
  }
  watchChromeInsets();
  if (restoreFocus) {
    let el = id ? document.getElementById(id) : null;
    if (!el && action && dataId) {
      el = root.querySelector(`[data-action="${action}"][data-id="${dataId}"]`);
    }
    if (el && typeof el.focus === 'function') {
      if (liveValue != null && el.tagName !== 'SELECT' && 'value' in el) {
        el.value = liveValue;
      }
      el.focus({ preventScroll: true });
      if (start != null && typeof el.setSelectionRange === 'function') {
        try {
          el.setSelectionRange(start, end ?? start);
        } catch {
          /* ignore */
        }
      }
    }
  } else if (sheetChanged) {
    const amount = document.getElementById('sheet-amount');
    const sheet = store.ui.sheet;
    const focusAmount =
      amount &&
      sheet &&
      (sheet.type !== 'expense' || Number(sheet.step) === 1);
    if (focusAmount) amount.focus({ preventScroll: true });
  }
  updateLiveHints();
}

function updateLiveHints() {
  const sheet = store.ui.sheet;
  const t0 = trip();
  if (!sheet || !t0) return;
  const amountEl = document.getElementById('sheet-amount');
  const hint = document.getElementById('amount-hint');
  if (amountEl && hint && sheet.type === 'expense') {
    const parsed = parseAmountInput(amountEl.value) || 0;
    if (parsed > 0 && sheet.currency !== t0.baseCurrency) {
      const conv = convertMinor(parsed, sheet.currency, t0.baseCurrency, t0.rates.perRub);
      const rate = t0.rates.perRub[sheet.currency];
      const spread = tripSpreadPercent(t0);
      const extra = spread ? ` · +${spread}% ${ru.spreadTitle.toLowerCase()}` : '';
      hint.textContent = `≈ ${(conv / 100).toLocaleString('ru-RU')} ${t0.baseCurrency} · ${ru.spreadCbr} 1 ${sheet.currency} = ${rate} ${t0.baseCurrency === 'RUB' ? '₽' : t0.baseCurrency}${extra}`;
    } else hint.textContent = '';
  }
  const settleHint = document.getElementById('settle-hint');
  if (amountEl && settleHint && sheet.type === 'settle') {
    const parsed = parseAmountInput(amountEl.value) || 0;
    const display = sheet.displayCurrency || t0.localCurrency;
    const view = viewRatesForTrip(t0, t0.rates.perRub);
    const inDisplay = convertMinor(parsed, sheet.currency, display, view);
    const remain = (sheet.remainingMinor || 0) - inDisplay;
    settleHint.textContent = `= ${formatMoney(inDisplay, display)} · останется ${formatMoney(remain, display)}`;
  }
  const lockHint = document.getElementById('rate-lock-amount');
  if (lockHint && sheet.type === 'settle' && sheet.rateLocked) {
    lockHint.textContent = t('lockRateFixed', { amount: formatMoney(previewSettleLock(sheet, t0), t0.baseCurrency) });
  }
}

function tripMeId(t0 = trip()) {
  if (t0?.meId && t0.members.some((m) => m.id === t0.meId)) return t0.meId;
  return t0?.members[0]?.id || null;
}

function mePaysAll(total, memberIds, meId) {
  const ids = [...new Set([...(meId ? [meId] : []), ...(memberIds || [])])];
  if (!ids.length) return [];
  const payer = meId && ids.includes(meId) ? meId : ids[0];
  return ids.map((id) => ({ memberId: id, amountMinor: id === payer ? total : 0 }));
}

function inferWhoMode(op, trip) {
  if (op?.forSelf) return 'self';
  const ids = (op?.splits || []).map((row) => row.memberId).filter(Boolean);
  const all = (trip?.members || []).map((m) => m.id);
  const me = tripMeId(trip);
  if (ids.length === 1 && me && ids[0] === me) return 'self';
  if (all.length && ids.length === all.length && all.every((id) => ids.includes(id))) return 'all';
  return 'pick';
}

function inferPaidMode(op, trip) {
  if (op?.account !== ACCOUNT.PERSONAL) return 'me';
  const me = tripMeId(trip);
  const payers = expensePayerIds(op);
  if (payers.length === 1 && me && payers[0] === me) return 'me';
  const all = (trip?.members || []).map((m) => m.id);
  if (all.length && payers.length === all.length && all.every((id) => payers.includes(id))) return 'all';
  return 'pick';
}

function amountsMatchEven(rows, total, ids) {
  const even = splitEvenly(Math.round(Number(total) || 0), ids || []);
  if (!even.length) return !(rows || []).length;
  const map = new Map((rows || []).map((row) => [row.memberId, row.amountMinor]));
  return even.every((row) => (map.get(row.memberId) || 0) === row.amountMinor);
}

function openExpense(op) {
  const t0 = trip();
  if (!t0) return;
  const members = t0.members.map((m) => m.id);
  const me = tripMeId(t0);
  if (op) {
    const payerIds = expensePayerIds(op);
    store.ui.sheet = {
      type: 'expense',
      step: 1,
      editingId: op.id,
      amountText: amountInputText(op.amountMinor),
      amountMinor: op.amountMinor,
      currency: op.currency,
      category: op.category || 'food',
      description: op.description || '',
      account: op.account || ACCOUNT.SHARED,
      payerId: payerIds[0] || null,
      payerIds,
      selectedIds: (op.splits || []).map((s) => s.memberId),
      splits: (op.splits || []).map((s) => ({ ...s })),
      splitTouched:
        inferWhoMode(op, t0) === 'pick' &&
        !amountsMatchEven(
          op.splits,
          op.amountMinor,
          (op.splits || []).map((s) => s.memberId),
        ),
      paidShares: (op.paidShares || []).map((s) => ({ ...s })),
      paidTouched: inferPaidMode(op, t0) === 'pick',
      paidEqual: inferPaidMode(op, t0) === 'all',
      coverShares: (op.coverShares || []).map((s) => ({ ...s })),
      coverTouched: Boolean(op.coverShares?.length),
      forSelf: Boolean(op.forSelf) || inferWhoMode(op, t0) === 'self',
      whoMode: inferWhoMode(op, t0),
      paidMode: inferPaidMode(op, t0),
      error: '',
    };
  } else {
    const eq = equalizeSelected(0, members);
    store.ui.sheet = {
      type: 'expense',
      step: 1,
      editingId: null,
      amountText: '',
      amountMinor: 0,
      currency: t0.localCurrency || 'THB',
      category: 'food',
      description: '',
      account: ACCOUNT.SHARED,
      payerId: me,
      payerIds: me ? [me] : [],
      selectedIds: [...members],
      splits: eq.splits,
      splitTouched: false,
      paidShares: mePaysAll(0, members, me),
      paidTouched: false,
      paidEqual: false,
      coverShares: mePaysAll(0, members, me),
      coverTouched: false,
      forSelf: false,
      whoMode: 'all',
      paidMode: 'me',
      error: '',
    };
  }
  paint();
}

function applyWhoMode(mode) {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet || sheet.type !== 'expense') return;
  const me = tripMeId(t0) || t0.members[0]?.id || null;
  const all = t0.members.map((m) => m.id);
  sheet.whoMode = mode;
  if (mode === 'all') {
    sheet.forSelf = false;
    sheet.selectedIds = [...all];
    sheet.splitTouched = false;
  } else if (mode === 'self') {
    if (!me) return;
    sheet.forSelf = true;
    sheet.selectedIds = [me];
    sheet.splitTouched = false;
    if (sheet.account === ACCOUNT.PERSONAL) applyPaidMode('me');
  } else {
    sheet.forSelf = false;
    if (!(sheet.selectedIds || []).length) sheet.selectedIds = me ? [me] : all.slice(0, 1);
  }
  refreshExpenseSplits();
}

function applyPaidMode(mode) {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet || sheet.type !== 'expense') return;
  const me = tripMeId(t0) || t0.members[0]?.id || null;
  const all = t0.members.map((m) => m.id);
  const total = Math.round(Number(sheet.amountMinor) || 0);
  sheet.paidMode = mode;
  if (mode === 'all') {
    sheet.paidTouched = false;
    sheet.paidEqual = true;
    sheet.payerIds = [...all];
    sheet.paidShares = splitEvenly(total, all);
  } else if (mode === 'pick') {
    sheet.paidTouched = true;
    sheet.paidEqual = false;
    sheet.payerIds = [...all];
    sheet.paidShares = all.map((id) => ({ memberId: id, amountMinor: 0 }));
  } else {
    sheet.paidTouched = false;
    sheet.paidEqual = false;
    sheet.payerIds = me ? [me] : [];
    sheet.paidShares = all.map((id) => ({ memberId: id, amountMinor: id === me ? total : 0 }));
  }
  sheet.payerId = sheet.payerIds[0] || null;
}

function applyForSelf() {
  applyWhoMode('self');
}

function refreshExpenseSplits() {
  const sheet = store.ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  if (sheet.splitTouched) {
    const next = splitsForMembers(sheet.amountMinor, sheet.selectedIds, sheet.splits);
    sheet.splits = next.splits;
  } else {
    sheet.splits = equalizeSelected(sheet.amountMinor, sheet.selectedIds).splits;
  }
  refreshPaidShares();
  refreshCoverShares();
}

function refreshPaidShares() {
  const sheet = store.ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  if (sheet.account !== ACCOUNT.PERSONAL) {
    sheet.payerId = sheet.payerIds?.[0] || null;
    return;
  }
  const t0 = trip();
  const all = (t0?.members || []).map((m) => m.id);
  const total = Math.round(Number(sheet.amountMinor) || 0);
  const me = tripMeId(t0);
  const mode = sheet.paidMode || 'me';
  if (mode === 'pick' || sheet.paidTouched) {
    const prev = new Map((sheet.paidShares || []).map((row) => [row.memberId, row.amountMinor]));
    sheet.paidShares = all.map((id) => ({ memberId: id, amountMinor: prev.get(id) || 0 }));
    sheet.payerIds = sheet.paidShares.filter((row) => row.amountMinor > 0).map((row) => row.memberId);
    sheet.payerId = sheet.payerIds[0] || null;
    return;
  }
  if (mode === 'all') {
    sheet.paidShares = splitEvenly(total, all);
    sheet.payerIds = [...all];
  } else {
    sheet.paidShares = all.map((id) => ({ memberId: id, amountMinor: id === me ? total : 0 }));
    sheet.payerIds = me ? [me] : [];
  }
  sheet.payerId = sheet.payerIds[0] || null;
}

function refreshCoverShares() {
  const sheet = store.ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  const t0 = trip();
  if (!t0) return;
  const summary = computeTrip(t0, t0.rates.perRub, t0.baseCurrency);
  let remainingBase = summary.pot.remaining;
  if (sheet.editingId) {
    const op = t0.operations.find((item) => item.id === sheet.editingId);
    if (op && op.account !== ACCOUNT.PERSONAL) {
      const cover = splitsSum(op.coverShares || []);
      remainingBase += convertMinor(Math.max(0, op.amountMinor - cover), op.currency, t0.baseCurrency, t0.rates.perRub);
    }
  }
  const potLeft = convertMinor(remainingBase, t0.baseCurrency, sheet.currency, t0.rates.perRub);
  const shortfall = Math.max(0, Math.round(Number(sheet.amountMinor) || 0) - potLeft);
  sheet.shortfallMinor = shortfall;
  const me = tripMeId(t0);
  const ids = t0.members.map((m) => m.id);
  if (!shortfall) {
    sheet.coverShares = [];
    return;
  }
  if (sheet.coverTouched) {
    sheet.coverShares = splitsForMembers(shortfall, ids, sheet.coverShares).splits;
  } else {
    sheet.coverShares = mePaysAll(shortfall, ids, me);
  }
}

function saveExpense() {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet) return;
  sheetAmountFromDom();
  descFromDom();
  if (!sheet.amountMinor) {
    sheet.error = ru.amountNeeded;
    paint();
    return;
  }
  if (!(sheet.selectedIds || []).length) {
    sheet.error = ru.pickPeople;
    paint();
    return;
  }
  refreshExpenseSplits();
  const payerIds = sheet.account === ACCOUNT.PERSONAL ? (sheet.paidShares || []).filter((row) => row.amountMinor > 0).map((row) => row.memberId) : [];
  if (sheet.account === ACCOUNT.PERSONAL && splitsSum(sheet.paidShares || []) !== sheet.amountMinor) {
    sheet.error = ru.splitsOff;
    paint();
    return;
  }
  if (sheet.account !== ACCOUNT.PERSONAL && splitsSum(sheet.coverShares || []) !== (sheet.shortfallMinor || 0)) {
    sheet.error = ru.splitsOff;
    paint();
    return;
  }
  if (!sheet.splits || sheet.splits.reduce((s, r) => s + r.amountMinor, 0) !== sheet.amountMinor) {
    sheet.error = ru.splitsOff;
    paint();
    return;
  }
  const payload = {
    type: OP.EXPENSE,
    amountMinor: sheet.amountMinor,
    currency: sheet.currency,
    description: sheet.description || '',
    category: sheet.category,
    account: sheet.account,
    payerId: payerIds[0] || null,
    payerIds,
    paidShares: sheet.account === ACCOUNT.PERSONAL ? sheet.paidShares || [] : [],
    coverShares: sheet.account === ACCOUNT.PERSONAL ? [] : (sheet.coverShares || []).filter((row) => row.amountMinor),
    splits: sheet.splits,
    forSelf: sheet.whoMode === 'self' || Boolean(sheet.forSelf),
  };
  if (sheet.editingId) updateOperation(t0, sheet.editingId, payload);
  else addOperation(t0, payload);
  closeOverlays();
  toast(ru.toastSaved);
}

function openTopup(op) {
  const t0 = trip();
  if (!t0) return;
  store.ui.sheet = {
    type: 'topup',
    editingId: op?.id || null,
    amountText: op ? amountInputText(op.amountMinor) : '',
    amountMinor: op?.amountMinor || 0,
    currency: op?.currency || t0.baseCurrency,
    description: op?.description || '',
    error: '',
  };
  paint();
}

function saveTopup() {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet) return;
  sheetAmountFromDom();
  descFromDom();
  if (!sheet.amountMinor) {
    sheet.error = ru.amountNeeded;
    paint();
    return;
  }
  const payload = {
    type: OP.TOPUP,
    amountMinor: sheet.amountMinor,
    currency: sheet.currency,
    description: sheet.description || '',
    contributorIds: t0.members.map((m) => m.id),
  };
  if (sheet.editingId) updateOperation(t0, sheet.editingId, payload);
  else addOperation(t0, payload);
  closeOverlays();
  toast(ru.toastSaved);
}

function openLoan(op) {
  const t0 = trip();
  if (!t0) return;
  store.ui.sheet = {
    type: 'loan',
    editingId: op?.id || null,
    amountText: op ? amountInputText(op.amountMinor) : '',
    amountMinor: op?.amountMinor || 0,
    currency: op?.currency || t0.localCurrency,
    description: op?.description || '',
    fromId: op?.fromId || t0.members[1]?.id || t0.members[0]?.id,
    toId: op?.toId || t0.members[0]?.id,
    error: '',
  };
  paint();
}

function saveLoan() {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet) return;
  sheetAmountFromDom();
  descFromDom();
  const toEl = document.getElementById('loan-to');
  const fromEl = document.getElementById('loan-from');
  if (toEl) sheet.toId = toEl.value;
  if (fromEl) sheet.fromId = fromEl.value;
  if (!sheet.amountMinor) {
    sheet.error = ru.amountNeeded;
    paint();
    return;
  }
  if (!sheet.fromId || !sheet.toId || sheet.fromId === sheet.toId) {
    sheet.error = ru.loanNeedPeople;
    paint();
    return;
  }
  const payload = {
    type: OP.LOAN,
    amountMinor: sheet.amountMinor,
    currency: sheet.currency,
    description: sheet.description || '',
    fromId: sheet.fromId,
    toId: sheet.toId,
  };
  if (sheet.editingId) updateOperation(t0, sheet.editingId, payload);
  else addOperation(t0, payload);
  closeOverlays();
  toast(ru.toastSaved);
}

function previewSettleLock(sheet, trip) {
  if (!sheet?.rateLocked) return 0;
  const unchanged =
    !sheet.lockResnap &&
    sheet.fixedBaseMinor != null &&
    sheet.amountMinor === sheet.lockSourceAmount &&
    sheet.currency === sheet.lockSourceCurrency;
  if (unchanged) return Math.round(Number(sheet.fixedBaseMinor));
  return lockSettlementBaseMinor(sheet.amountMinor || 0, sheet.currency, trip, trip.rates?.perRub);
}

function resolveSettleFixedBase(sheet, trip) {
  if (!sheet.rateLocked) return null;
  return previewSettleLock(sheet, trip);
}

function openSettle(fromId, toId) {
  const t0 = trip();
  if (!t0) return;
  const display = displayOf(t0);
  const summary = computeTrip(t0, t0.rates.perRub, display);
  const row = summary.transfers.find((item) => item.fromId === fromId && item.toId === toId);
  if (!row) return;
  store.ui.sheet = {
    type: 'settle',
    fromId,
    toId,
    remainingMinor: row.amountDisplay,
    remainingBase: row.amountMinor,
    displayCurrency: display,
    amountText: amountInputText(row.amountDisplay),
    amountMinor: row.amountDisplay,
    currency: display,
    rateLocked: false,
    fixedBaseMinor: null,
    lockSourceAmount: row.amountDisplay,
    lockSourceCurrency: display,
    lockResnap: true,
    error: '',
  };
  paint();
}

function saveSettle() {
  const t0 = trip();
  const sheet = store.ui.sheet;
  if (!t0 || !sheet) return;
  sheetAmountFromDom();
  if (!sheet.amountMinor) {
    sheet.error = ru.amountNeeded;
    paint();
    return;
  }
  const payload = {
    type: OP.SETTLEMENT,
    amountMinor: sheet.amountMinor,
    currency: sheet.currency,
    fromId: sheet.fromId,
    toId: sheet.toId,
    description: `${t0.members.find((m) => m.id === sheet.fromId)?.name || ''} → ${t0.members.find((m) => m.id === sheet.toId)?.name || ''}`,
    fixedBaseMinor: resolveSettleFixedBase(sheet, t0),
  };
  if (sheet.editingId) updateOperation(t0, sheet.editingId, payload);
  else addOperation(t0, payload);
  closeOverlays();
  toast(ru.toastSaved);
}

function openOp(op) {
  if (op.type === OP.EXPENSE) openExpense(op);
  else if (op.type === OP.TOPUP) openTopup(op);
  else if (op.type === OP.LOAN) openLoan(op);
  else if (op.type === OP.SETTLEMENT) {
    store.ui.sheet = {
      type: 'settle',
      editingId: op.id,
      fromId: op.fromId,
      toId: op.toId,
      amountText: amountInputText(op.amountMinor),
      amountMinor: op.amountMinor,
      currency: op.currency,
      remainingMinor: op.amountMinor,
      remainingBase: op.amountMinor,
      displayCurrency: op.currency,
      rateLocked: op.fixedBaseMinor != null,
      fixedBaseMinor: op.fixedBaseMinor ?? null,
      lockSourceAmount: op.amountMinor,
      lockSourceCurrency: op.currency,
      lockResnap: false,
      error: '',
    };
    paint();
  }
}

function deleteCurrentOp() {
  const t0 = trip();
  const id = store.ui.sheet?.editingId;
  if (!t0 || !id) return;
  removeOperation(t0, id);
  closeOverlays();
  toast(ru.toastDeleted);
}

async function refreshRates(force = true) {
  const t0 = trip();
  store.ui.ratesStatus = '…';
  paint();
  try {
    const rates = await loadRates({ force, now: new Date() });
    if (t0) {
      t0.rates = {
        perRub: { ...t0.rates.perRub, ...rates.perRub, RUB: 1 },
        fetchedAt: rates.fetchedAt,
        source: rates.source,
        manual: false,
      };
      touchTrip(t0);
    }
    store.ui.ratesStatus = rates.source === 'fallback' ? ru.ratesOffline : ru.ratesUpdated;
  } catch {
    store.ui.ratesStatus = ru.ratesOffline;
  }
  paint();
}

function onClick(event) {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'cycle-or-pick-ccy') {
    if (event.detail === 0) {
      const menuId = btn.dataset.menu || 'display';
      if (menuId === 'sheet') cycleSheetCcy();
      else cycleDisplayCcy();
    }
    return;
  }
  if (action === 'backdrop') {
    if (event.target === btn) {
      closeOverlays();
      paint();
    }
    return;
  }
  if (action === 'go-home') {
    closeOverlays();
    store.ui.screen = 'home';
    store.ui.activeId = store.ui.activeId;
    paint();
    return;
  }
  if (action === 'go-create') {
    store.ui.screen = 'create';
    store.ui.createDraft = null;
    ensureDraft();
    paint();
    return;
  }
  if (action === 'open-trip') {
    store.ui.screen = 'trip';
    store.ui.activeId = btn.dataset.id;
    store.ui.tab = 'home';
    store.ui.displayCurrency = trip()?.baseCurrency;
    closeOverlays();
    paint();
    refreshRates(false);
    return;
  }
  if (action === 'tab') {
    store.ui.tab = btn.dataset.tab;
    store.ui.historyOpenId = null;
    paint();
    return;
  }
  if (action === 'toggle-expenses') {
    store.ui.expensesOpen = store.ui.expensesOpen === false;
    paint();
    return;
  }
  if (action === 'toggle-op') {
    store.ui.historyOpenId = store.ui.historyOpenId === btn.dataset.id ? null : btn.dataset.id;
    paint();
    return;
  }
  if (action === 'edit-op') {
    const op = trip()?.operations.find((item) => item.id === btn.dataset.id);
    if (op) openOp(op);
    return;
  }
  if (action === 'focus-amount') {
    const amount = document.getElementById('sheet-amount');
    if (amount && event.target !== amount) amount.focus({ preventScroll: true });
    scheduleRevealFocusedField();
    return;
  }
  if (action === 'open-expense') {
    openExpense();
    return;
  }
  if (action === 'open-loan') {
    openLoan();
    return;
  }
  if (action === 'open-topup') {
    openTopup();
    return;
  }
  if (action === 'open-settings') {
    const t0 = trip();
    store.ui.sheet = {
      type: 'settings',
      cycleExtraCodes: [...(t0?.cycleExtraCodes || [])],
      fxSpreadPercent: tripSpreadPercent(t0),
    };
    paint();
    return;
  }
  if (action === 'toggle-members') {
    if (store.ui.sheet?.type === 'members') {
      closeOverlays();
    } else {
      openMembersSheet();
    }
    paint();
    return;
  }
  if (action === 'toggle-cats-mine') {
    store.ui.resultsCatsMine = store.ui.resultsCatsMine !== true;
    paint();
    return;
  }
  if (action === 'cycle-display') {
    const t0 = trip();
    if (!t0) return;
    const cycle = displayCycle(t0.baseCurrency, t0.localCurrency, t0.cycleExtraCodes);
    store.ui.displayCurrency = nextDisplayCurrency(displayOf(t0), cycle);
    paint();
    return;
  }
  if (action === 'toggle-ccy-menu') {
    const id = btn.dataset.menu || 'display';
    store.ui.ccyMenu = store.ui.ccyMenu === id ? null : id;
    paint();
    return;
  }
  if (action === 'set-spread') {
    if (store.ui.sheet?.type === 'settings') {
      store.ui.sheet.fxSpreadPercent = Number(btn.dataset.id) || 0;
      paint();
    }
    return;
  }
  if (action === 'cycle-extra') {
    if (store.ui.sheet?.type !== 'settings') return;
    const code = btn.dataset.code;
    const set = new Set(store.ui.sheet.cycleExtraCodes || []);
    if (set.has(code)) set.delete(code);
    else set.add(code);
    store.ui.sheet.cycleExtraCodes = [...set];
    paint();
    return;
  }
  if (action === 'open-member') {
    const fromMembers = store.ui.sheet?.type === 'members';
    store.ui.sheet = { type: 'member', name: '', memberId: null, error: '', fromMembers };
    paint();
    return;
  }
  if (action === 'edit-member') {
    const m = trip()?.members.find((item) => item.id === btn.dataset.id);
    const fromMembers = store.ui.sheet?.type === 'members';
    store.ui.sheet = { type: 'member', name: m?.name || '', memberId: m?.id || null, error: '', fromMembers };
    paint();
    return;
  }
  if (action === 'open-link') {
    const fromMembers = store.ui.sheet?.type === 'members';
    store.ui.sheet = { type: 'link', linkIds: [], linkKind: 'couple', error: '', fromMembers };
    paint();
    return;
  }
  if (action === 'open-backup') {
    store.ui.backupOpen = true;
    paint();
    return;
  }
  if (action === 'close-backup') {
    store.ui.backupOpen = false;
    store.ui.importAsk = null;
    store.ui.exportCopy = null;
    paint();
    return;
  }
  if (action === 'close-export-copy') {
    store.ui.exportCopy = null;
    store.ui.backupOpen = true;
    paint();
    return;
  }
  if (action === 'copy-export') {
    void copyExportText();
    return;
  }
  if (action === 'open-rates') {
    store.ui.ratesOpen = true;
    paint();
    return;
  }
  if (action === 'close-rates') {
    store.ui.ratesOpen = false;
    paint();
    return;
  }
  if (action === 'close-sheet') {
    finishSheet(Boolean(store.ui.sheet?.fromMembers));
    paint();
    return;
  }
  if (action === 'sheet-currency') {
    sheetAmountFromDom();
    store.ui.sheet.currency = btn.dataset.code;
    store.ui.ccyMenu = null;
    paint();
    return;
  }
  if (action === 'sheet-category') {
    store.ui.sheet.category = btn.dataset.id;
    paint();
    return;
  }
  if (action === 'expense-next') {
    sheetAmountFromDom();
    descFromDom();
    if (!store.ui.sheet.amountMinor) {
      store.ui.sheet.error = ru.amountNeeded;
      paint();
      return;
    }
    store.ui.sheet.error = '';
    store.ui.sheet.step = 2;
    refreshExpenseSplits();
    paint();
    return;
  }
  if (action === 'expense-back') {
    sheetAmountFromDom();
    store.ui.sheet.step = 1;
    paint();
    return;
  }
  if (action === 'sheet-account') {
    store.ui.sheet.account = btn.dataset.id;
    store.ui.sheet.paidTouched = false;
    store.ui.sheet.coverTouched = false;
    if (btn.dataset.id === ACCOUNT.PERSONAL) {
      applyPaidMode(store.ui.sheet.paidMode || 'me');
    }
    refreshExpenseSplits();
    paint();
    return;
  }
  if (action === 'sheet-paid-mode') {
    applyPaidMode(btn.dataset.id);
    paint();
    return;
  }
  if (action === 'sheet-paid-me') {
    applyPaidMode('me');
    paint();
    return;
  }
  if (action === 'sheet-paid-equal') {
    applyPaidMode('all');
    paint();
    return;
  }
  if (action === 'sheet-paid-custom') {
    applyPaidMode('pick');
    paint();
    return;
  }
  if (action === 'sheet-cover-me') {
    store.ui.sheet.coverTouched = false;
    refreshCoverShares();
    paint();
    return;
  }
  if (action === 'sheet-cover-equal') {
    store.ui.sheet.coverTouched = false;
    const t0 = trip();
    const shortfall = store.ui.sheet.shortfallMinor || 0;
    store.ui.sheet.coverShares = splitEvenly(shortfall, (t0?.members || []).map((m) => m.id));
    store.ui.sheet.coverTouched = true;
    paint();
    return;
  }
  if (action === 'sheet-toggle-payer') {
    const id = btn.dataset.id;
    const set = new Set(store.ui.sheet.payerIds || []);
    if (set.has(id)) {
      if (set.size <= 1) return;
      set.delete(id);
    } else {
      set.add(id);
    }
    store.ui.sheet.payerIds = [...set];
    store.ui.sheet.payerId = store.ui.sheet.payerIds[0] || null;
    if (!store.ui.sheet.paidTouched) store.ui.sheet.paidEqual = true;
    refreshPaidShares();
    paint();
    return;
  }
  if (action === 'sheet-payer') {
    store.ui.sheet.payerIds = [btn.dataset.id];
    store.ui.sheet.payerId = btn.dataset.id;
    store.ui.sheet.paidTouched = false;
    store.ui.sheet.paidEqual = false;
    refreshPaidShares();
    paint();
    return;
  }
  if (action === 'sheet-who' || action === 'sheet-for-self' || action === 'sheet-for-all' || action === 'sheet-equalize') {
    const mode = action === 'sheet-who' ? btn.dataset.id : action === 'sheet-for-self' ? 'self' : 'all';
    applyWhoMode(mode);
    paint();
    return;
  }
  if (action === 'sheet-toggle-member') {
    const sheet = store.ui.sheet;
    if (sheet.whoMode === 'self') return;
    const id = btn.dataset.id;
    const set = new Set(sheet.selectedIds || []);
    if (set.has(id)) {
      if (set.size <= 1) return;
      set.delete(id);
    } else {
      set.add(id);
    }
    sheet.whoMode = 'pick';
    sheet.forSelf = false;
    sheet.selectedIds = [...set];
    refreshExpenseSplits();
    paint();
    return;
  }
  if (action === 'sheet-split-mode') {
    applyWhoMode('pick');
    paint();
    return;
  }
  if (action === 'expense-save') {
    saveExpense();
    return;
  }
  if (action === 'topup-save') {
    saveTopup();
    return;
  }
  if (action === 'loan-save') {
    saveLoan();
    return;
  }
  if (action === 'toggle-rate-lock') {
    const sheet = store.ui.sheet;
    if (!sheet || sheet.type !== 'settle') return;
    sheetAmountFromDom();
    sheet.rateLocked = !sheet.rateLocked;
    if (sheet.rateLocked) sheet.lockResnap = true;
    paint();
    return;
  }
  if (action === 'settle-save') {
    saveSettle();
    return;
  }
  if (action === 'sheet-delete') {
    deleteCurrentOp();
    return;
  }
  if (action === 'open-settle') {
    openSettle(btn.dataset.from, btn.dataset.to);
    return;
  }
  if (action === 'set-display') {
    store.ui.displayCurrency = btn.dataset.code;
    store.ui.ccyMenu = null;
    paint();
    return;
  }
  if (action === 'refresh-rates') {
    refreshRates(true);
    return;
  }
  if (action === 'set-me') {
    const t0 = trip();
    if (t0 && btn.dataset.id) {
      t0.meId = btn.dataset.id;
      touchTrip(t0);
    }
    paint();
    return;
  }
  if (action === 'member-save') {
    const t0 = trip();
    const name = document.getElementById('member-name')?.value.trim();
    if (!name) {
      store.ui.sheet.error = ru.memberName;
      paint();
      return;
    }
    const fromMembers = Boolean(store.ui.sheet.fromMembers);
    if (store.ui.sheet.memberId) {
      const m = t0.members.find((item) => item.id === store.ui.sheet.memberId);
      if (m) m.name = name;
      touchTrip(t0);
    } else {
      const added = addMember(t0, name);
      if (added && !t0.meId) t0.meId = added.id;
    }
    finishSheet(fromMembers);
    toast(ru.toastSaved);
    return;
  }
  if (action === 'member-delete') {
    const t0 = trip();
    const id = store.ui.sheet.memberId;
    if (memberUsed(t0, id)) {
      store.ui.sheet.error = ru.memberInUse;
      paint();
      return;
    }
    t0.members = t0.members.filter((m) => m.id !== id);
    t0.links = t0.links.filter((l) => !l.memberIds.includes(id));
    if (t0.meId === id) t0.meId = t0.members[0]?.id || null;
    touchTrip(t0);
    finishSheet(Boolean(store.ui.sheet.fromMembers));
    toast(ru.toastDeleted);
    return;
  }
  if (action === 'link-kind') {
    store.ui.sheet.linkKind = btn.dataset.id;
    paint();
    return;
  }
  if (action === 'link-toggle') {
    const set = new Set(store.ui.sheet.linkIds || []);
    if (set.has(btn.dataset.id)) set.delete(btn.dataset.id);
    else set.add(btn.dataset.id);
    store.ui.sheet.linkIds = [...set];
    paint();
    return;
  }
  if (action === 'link-save') {
    const ids = store.ui.sheet.linkIds || [];
    if (ids.length < 2) {
      store.ui.sheet.error = ru.needTwoForLink;
      paint();
      return;
    }
    const fromMembers = Boolean(store.ui.sheet.fromMembers);
    addLink(trip(), ids, store.ui.sheet.linkKind);
    finishSheet(fromMembers);
    toast(ru.toastSaved);
    return;
  }
  if (action === 'unlink') {
    const t0 = trip();
    t0.links = t0.links.filter((l) => l.id !== btn.dataset.id);
    touchTrip(t0);
    paint();
    return;
  }
  if (action === 'settings-save') {
    const t0 = trip();
    t0.name = document.getElementById('set-name')?.value.trim() || t0.name;
    t0.startDate = document.getElementById('set-start')?.value || '';
    t0.endDate = document.getElementById('set-end')?.value || '';
    t0.baseCurrency = document.getElementById('set-base')?.value || t0.baseCurrency;
    t0.localCurrency = document.getElementById('set-local')?.value || t0.localCurrency;
    const sheet = store.ui.sheet || {};
    t0.fxSpreadPercent = Number.isFinite(Number(sheet.fxSpreadPercent))
      ? Number(sheet.fxSpreadPercent)
      : tripSpreadPercent(t0);
    t0.cycleExtraCodes = Array.isArray(sheet.cycleExtraCodes) ? sheet.cycleExtraCodes : t0.cycleExtraCodes;
    const cycle = displayCycle(t0.baseCurrency, t0.localCurrency, t0.cycleExtraCodes);
    if (!cycle.includes(store.ui.displayCurrency)) store.ui.displayCurrency = t0.baseCurrency;
    touchTrip(t0);
    closeOverlays();
    toast(ru.toastSaved);
    return;
  }
  if (action === 'rates-save') {
    const t0 = trip();
    const inputs = root.querySelectorAll('[data-rate-code]');
    for (const input of inputs) {
      const n = Number(String(input.value).replace(',', '.').replace(/\s/g, ''));
      if (Number.isFinite(n) && n > 0) t0.rates.perRub[input.dataset.rateCode] = n;
    }
    t0.rates.manual = true;
    t0.rates.fetchedAt = new Date().toISOString();
    t0.rates.source = 'manual';
    touchTrip(t0);
    store.ui.ratesOpen = false;
    toast(ru.ratesSaved);
    return;
  }
  if (action === 'export') {
    const payload = buildExportPayload(store.trips);
    const filename = exportFileName(trip()?.name || 'poezdki');
    void runExport(filename, payload);
    return;
  }
  if (action === 'import-mode') {
    try {
      applyImport(store, pendingImport, btn.dataset.mode);
      pendingImport = null;
      store.ui.importAsk = null;
      store.ui.backupOpen = false;
      toast(ru.toastSaved);
    } catch (err) {
      toast(err.message);
    }
    return;
  }
  if (action === 'draft-add-member') {
    const d = readDraftFromDom();
    const name = (d.memberInput || '').trim();
    if (!name) return;
    const id = `tmp${d.nextId++}`;
    d.members.push({ id, name });
    d.memberInput = '';
    if (!d.meId) d.meId = id;
    paint();
    return;
  }
  if (action === 'draft-remove-member') {
    const d = readDraftFromDom();
    d.members = d.members.filter((m) => m.id !== btn.dataset.id);
    if (d.meId === btn.dataset.id) d.meId = d.members[0]?.id || null;
    paint();
    return;
  }
  if (action === 'draft-me') {
    const d = readDraftFromDom();
    d.meId = btn.dataset.id;
    paint();
    return;
  }
  if (action === 'ask-delete-trip') {
    const item = store.trips.find((x) => x.id === btn.dataset.id) || trip();
    store.ui.sheet = {
      type: 'confirm',
      title: ru.deleteTrip,
      message: t('confirmDeleteTrip', { name: item?.name || '' }),
      okAction: 'delete-trip',
      okId: item?.id,
      okLabel: ru.deleteTrip,
    };
    paint();
    return;
  }
  if (action === 'delete-trip') {
    const id = btn.dataset.id;
    store.trips = store.trips.filter((x) => x.id !== id);
    if (store.ui.activeId === id) {
      store.ui.activeId = null;
      store.ui.screen = 'home';
    }
    closeOverlays();
    toast(ru.toastDeleted);
    return;
  }
}

function applyMemberAmountChrome(memberId, on) {
  if (!root || !memberId) return;
  for (const node of root.querySelectorAll(`[data-member-id="${memberId}"]`)) {
    node.classList.toggle('is-on', on);
    node.querySelector('.person-row')?.classList.toggle('is-on', on);
  }
  for (const node of root.querySelectorAll(`[data-action="sheet-toggle-member"][data-id="${memberId}"]`)) {
    node.classList.toggle('is-on', on);
  }
}

function applyWhoCountLabel(sheet, memberCount) {
  const el = root?.querySelector('[data-testid="who-for-label"]');
  if (!el || !sheet) return;
  const n = whoMemberCount({
    whoMode: sheet.whoMode || (sheet.forSelf ? 'self' : 'all'),
    memberCount,
    selectedIds: sheet.selectedIds,
  });
  el.textContent = t('membersDot', { n });
}

function onInput(event) {
  const el = event.target;
  if (el && el.isConnected === false) return;
  if (el.id === 'draft-name' || el.id === 'draft-start' || el.id === 'draft-end' || el.id === 'draft-member') {
    readDraftFromDom();
    return;
  }
  if (el.id === 'sheet-amount' || el.id === 'sheet-desc') {
    if (el.id === 'sheet-amount') sheetAmountFromDom();
    else descFromDom();
    updateLiveHints();
    return;
  }
  if (el.dataset.action === 'sheet-split' || el.dataset.action === 'sheet-paid' || el.dataset.action === 'sheet-cover') {
    const sheet = store.ui.sheet;
    if (!sheet) return;
    const parsed = parseAmountInput(el.value);
    const amount = parsed == null ? 0 : parsed;
    const id = el.dataset.id;
    const writeList = (key, touchedKey) => {
      sheet[touchedKey] = true;
      sheet[key] = (sheet[key] || []).map((row) => (row.memberId === id ? { ...row, amountMinor: amount } : row));
      if (!(sheet[key] || []).some((row) => row.memberId === id)) sheet[key].push({ memberId: id, amountMinor: amount });
      return splitsSum(sheet[key]);
    };
    let target = sheet.amountMinor;
    let sum = 0;
    if (el.dataset.action === 'sheet-split') {
      sheet.splitTouched = true;
      writeList('splits', 'splitTouched');
      if ((sheet.whoMode || 'all') === 'pick') {
        sheet.selectedIds = selectedIdsAfterAmount({
          selectedIds: sheet.selectedIds,
          memberId: id,
          amountMinor: amount,
        });
      }
      const selectedIds = sheet.selectedIds || [];
      sum = (sheet.splits || []).filter((s) => selectedIds.includes(s.memberId)).reduce((s, r) => s + r.amountMinor, 0);
    } else if (el.dataset.action === 'sheet-paid') {
      sheet.paidEqual = false;
      sum = writeList('paidShares', 'paidTouched');
    } else {
      sum = writeList('coverShares', 'coverTouched');
      target = sheet.shortfallMinor || 0;
    }
    applyMemberAmountChrome(id, isPositiveMinor(amount));
    applyWhoCountLabel(sheet, trip()?.members.length || 0);
    const diff = target - sum;
    const totalBox = root.querySelector('[data-testid="split-diff"]');
    const saveBtn = root.querySelector('[data-action="expense-save"]');
    const selectedIds = sheet.selectedIds || [];
    if (saveBtn) saveBtn.disabled = diff !== 0 || !selectedIds.length;
    if (totalBox) {
      totalBox.classList.toggle('is-warn', diff !== 0);
      if (diff === 0) totalBox.textContent = t('perPerson', { amount: formatMoney(Math.round(sheet.amountMinor / Math.max(1, selectedIds.length)), sheet.currency) });
      else if (diff > 0) totalBox.textContent = t('leftover', { amount: formatMoney(diff, sheet.currency) });
      else totalBox.textContent = t('overflow', { amount: formatMoney(-diff, sheet.currency) });
    }
  }
}

function onChange(event) {
  const el = event.target;
  if (el.id === 'import-file') {
    void onImportFile(event);
    return;
  }
  if (el.id === 'draft-base' || el.id === 'draft-local') readDraftFromDom();
}

function onSubmit(event) {
  event.preventDefault();
  const form = event.target.closest('[data-submit="create-trip"]');
  if (!form) return;
  const d = readDraftFromDom();
  if (!d.name.trim()) {
    toast(ru.needName);
    return;
  }
  if (!d.members.length) {
    toast(ru.needMembers);
    return;
  }
  const created = newTrip(store, {
    name: d.name.trim(),
    startDate: d.startDate,
    endDate: d.endDate,
    baseCurrency: d.baseCurrency,
    localCurrency: d.localCurrency,
    members: d.members.map((m, i) => ({ id: `m${i + 1}`, name: m.name })),
    meId: (() => {
      const idx = d.members.findIndex((m) => m.id === d.meId);
      return idx >= 0 ? `m${idx + 1}` : d.members[0] ? 'm1' : null;
    })(),
  });
  created.nextMemberNum = created.members.length + 1;
  store.ui.screen = 'trip';
  store.ui.activeId = created.id;
  store.ui.tab = 'home';
  store.ui.createDraft = null;
  store.ui.displayCurrency = created.baseCurrency;
  paint();
  refreshRates(false);
}

async function onImportFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    pendingImport = parseImportJson(text);
    store.ui.backupOpen = true;
    store.ui.importAsk = { count: pendingImport.length };
    paint();
  } catch (err) {
    toast(err.message || String(err));
  }
}

function onGuardMouseDown(event) {
  if (event.sourceCapabilities?.firesTouchEvents) return;
  const node = event.target;
  if (!(node instanceof Element)) return;
  if (node.closest('input, textarea, select, option')) return;
  if (node.closest('[data-action="cycle-or-pick-ccy"]')) return;
  if (!node.closest('button, [data-action], a')) return;
  event.preventDefault();
}

function onViewportChange() {
  syncViewportChrome();
  scheduleRevealFocusedField();
}

root?.addEventListener('click', onClick);
root?.addEventListener('pointerdown', onCcyPointerDown);
root?.addEventListener('mousedown', onGuardMouseDown);
window.addEventListener('pointerup', onCcyPointerUp);
window.addEventListener('pointercancel', onCcyPointerCancel);
root?.addEventListener('contextmenu', (event) => {
  if (event.target.closest?.('[data-action="cycle-or-pick-ccy"]')) event.preventDefault();
});
root?.addEventListener('input', onInput);
root?.addEventListener('change', onChange);
root?.addEventListener('submit', onSubmit);
root?.addEventListener('focusin', (event) => {
  if (event.target.matches?.('input, textarea, select')) scheduleRevealFocusedField();
});
window.addEventListener('resize', onViewportChange);
window.visualViewport?.addEventListener('resize', onViewportChange);
window.visualViewport?.addEventListener('scroll', onViewportChange);
window.addEventListener(
  'scroll',
  () => {
    if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) lockDocumentScroll();
  },
  { passive: true },
);
document.addEventListener('touchstart', onOverlayTouchStart, { passive: true, capture: true });
document.addEventListener('touchmove', onOverlayTouchMove, { passive: false, capture: true });
document.addEventListener('wheel', onOverlayWheel, { passive: false, capture: true });
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (store.ui.sheet || store.ui.backupOpen || store.ui.ratesOpen) {
    closeOverlays();
    paint();
  }
});

window.splitMoneyTravel = {
  reset() {
    store = clearState();
    store.ui = emptyUi();
    paint();
  },
  getState() {
    return store;
  },
  setState(next) {
    store = next;
    paint();
  },
  paint,
  STORAGE_KEY,
};

store.ui.sheet = null;
store.ui.backupOpen = false;
store.ui.ratesOpen = false;
paint();
