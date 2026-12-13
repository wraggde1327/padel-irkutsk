import assert from 'node:assert/strict';
import { createReadStream, mkdirSync, statSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const screenshotDir = join(appRoot, 'screenshots');
const artifactsDir = '/opt/cursor/artifacts';
const STORAGE_KEY = 'split-money-travel-v1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

function demoStore() {
  const members = [
    { id: 'm1', name: 'Никита' },
    { id: 'm2', name: 'Оля' },
    { id: 'm3', name: 'Саша' },
    { id: 'm4', name: 'Маша' },
  ];
  const even = (total, currency = 'THB') =>
    members.map((m, i) => ({
      memberId: m.id,
      amountMinor: Math.trunc(total / 4) + (i < total % 4 ? 1 : 0),
    }));
  return {
    version: 1,
    nextTripNum: 2,
    trips: [
      {
        id: 'trip1',
        name: 'Пхукет 2026',
        startDate: '2026-12-10',
        endDate: '2026-12-18',
        baseCurrency: 'RUB',
        localCurrency: 'THB',
        fxSpreadPercent: 0,
        cycleExtraCodes: [],
        meId: 'm1',
        members,
        links: [{ id: 'l1', kind: 'couple', memberIds: ['m1', 'm2'] }],
        nextMemberNum: 5,
        nextOpNum: 7,
        nextLinkNum: 2,
        createdAt: '2026-12-10T08:00:00Z',
        updatedAt: '2026-12-12T12:00:00Z',
        rates: {
          perRub: {
            RUB: 1,
            THB: 2.6,
            USD: 78.5,
            EUR: 85,
            TRY: 2.3,
            AED: 21.4,
            CNY: 11,
            VND: 0.0031,
            GBP: 100,
            JPY: 0.52,
            KZT: 0.16,
            GEL: 28,
          },
          fetchedAt: '2026-12-12T00:00:00Z',
          source: 'manual',
          manual: true,
        },
        operations: [
          {
            id: 'op1',
            type: 'topup',
            amountMinor: 8_000_000,
            currency: 'RUB',
            description: 'Скинулись в кассу',
            contributorIds: ['m1', 'm2', 'm3', 'm4'],
            createdAt: '2026-12-10T08:00:00Z',
            splits: [],
            account: 'shared',
            category: 'other',
          },
          {
            id: 'op2',
            type: 'expense',
            amountMinor: 1_902_000,
            currency: 'RUB',
            account: 'shared',
            category: 'housing',
            description: 'Жильё',
            splits: even(1_902_000).map((row) => ({ ...row })),
            createdAt: '2026-12-11T09:00:00Z',
          },
          {
            id: 'op3',
            type: 'expense',
            amountMinor: 480000,
            currency: 'THB',
            account: 'shared',
            category: 'food',
            description: 'Ужин на пляже',
            splits: even(480000),
            createdAt: '2026-12-12T12:00:00Z',
          },
          {
            id: 'op4',
            type: 'expense',
            amountMinor: 65000,
            currency: 'THB',
            account: 'personal',
            payerId: 'm1',
            category: 'taxi',
            description: 'Такси до Каты',
            splits: [{ memberId: 'm1', amountMinor: 65000 }],
            createdAt: '2026-12-12T13:10:00Z',
          },
          {
            id: 'op5',
            type: 'loan',
            amountMinor: 200000,
            currency: 'THB',
            fromId: 'm2',
            toId: 'm3',
            description: 'Саша взял в долг у Оли',
            createdAt: '2026-12-12T14:00:00Z',
            splits: [],
            account: 'shared',
            category: 'other',
          },
          {
            id: 'op6',
            type: 'expense',
            amountMinor: 1_200_000,
            currency: 'THB',
            account: 'personal',
            payerId: 'm1',
            category: 'fun',
            description: 'Снорклинг',
            splits: [
              { memberId: 'm3', amountMinor: 600000 },
              { memberId: 'm4', amountMinor: 600000 },
            ],
            createdAt: '2026-12-12T16:00:00Z',
          },
        ],
      },
    ],
    ui: {
      screen: 'trip',
      activeId: 'trip1',
      tab: 'home',
      exportCopy: null,
      toast: '',
      sheet: null,
      historyOpenId: 'op3',
      expensesOpen: true,
      confirmDeleteId: null,
      importAsk: null,
      backupOpen: false,
      ratesOpen: false,
      createDraft: null,
      ratesStatus: '',
      displayCurrency: 'RUB',
      membersOpen: false,
    },
  };
}

function shanghaiRates() {
  return {
    perRub: { RUB: 1, CNY: 12.6, THB: 2.6, USD: 78.5, EUR: 85 },
    fetchedAt: '2026-12-13T00:00:00Z',
    source: 'manual',
    manual: true,
  };
}

function shanghaiTrip(members, operations) {
  return {
    id: 'trip1',
    name: 'Шанхай 13-18',
    startDate: '2026-12-13',
    endDate: '2026-12-18',
    baseCurrency: 'RUB',
    localCurrency: 'CNY',
    fxSpreadPercent: 0,
    cycleExtraCodes: [],
    meId: 'm1',
    members,
    links: [],
    nextMemberNum: members.length + 1,
    nextOpNum: operations.length + 1,
    nextLinkNum: 1,
    createdAt: '2026-12-13T08:00:00Z',
    updatedAt: '2026-12-13T12:00:00Z',
    rates: shanghaiRates(),
    operations,
  };
}

function shanghaiUi() {
  return {
    screen: 'trip',
    activeId: 'trip1',
    tab: 'accounts',
    toast: '',
    sheet: null,
    historyOpenId: null,
    expensesOpen: true,
    confirmDeleteId: null,
    importAsk: null,
    exportCopy: null,
    backupOpen: false,
    ratesOpen: false,
    createDraft: null,
    ratesStatus: '',
    displayCurrency: 'CNY',
    membersOpen: false,
  };
}

function shanghaiCleanStore() {
  const members = [
    { id: 'm1', name: 'Никита' },
    { id: 'm2', name: 'Алена' },
  ];
  const operations = [
    {
      id: 'op1',
      type: 'expense',
      amountMinor: 9000,
      currency: 'CNY',
      account: 'personal',
      category: 'food',
      description: 'Ужин',
      paidShares: [
        { memberId: 'm1', amountMinor: 9000 },
        { memberId: 'm2', amountMinor: 0 },
      ],
      splits: [
        { memberId: 'm1', amountMinor: 4500 },
        { memberId: 'm2', amountMinor: 4500 },
      ],
      createdAt: '2026-12-13T12:00:00Z',
    },
  ];
  return { version: 1, nextTripNum: 2, trips: [shanghaiTrip(members, operations)], ui: shanghaiUi() };
}

function shanghaiIrinaStore() {
  const members = [
    { id: 'm1', name: 'Никита' },
    { id: 'm2', name: 'Алена' },
    { id: 'm3', name: 'Саня' },
    { id: 'm4', name: 'Ирина' },
  ];
  const operations = [
    {
      id: 'op1',
      type: 'expense',
      amountMinor: 8000,
      currency: 'CNY',
      account: 'personal',
      category: 'food',
      description: 'Такси',
      payerId: 'm4',
      splits: [
        { memberId: 'm1', amountMinor: 4000 },
        { memberId: 'm3', amountMinor: 4000 },
      ],
      createdAt: '2026-12-13T10:00:00Z',
    },
    {
      id: 'op2',
      type: 'expense',
      amountMinor: 9000,
      currency: 'CNY',
      account: 'personal',
      category: 'food',
      description: 'Ужин',
      paidShares: [
        { memberId: 'm1', amountMinor: 9000 },
        { memberId: 'm2', amountMinor: 0 },
      ],
      splits: [
        { memberId: 'm1', amountMinor: 4500 },
        { memberId: 'm2', amountMinor: 4500 },
      ],
      createdAt: '2026-12-13T12:00:00Z',
    },
  ];
  return { version: 1, nextTripNum: 2, trips: [shanghaiTrip(members, operations)], ui: shanghaiUi() };
}

async function importPlaywright() {
  try {
    return await import('playwright');
  } catch {
    execSync('npx --yes playwright@1.65.1 --version', { stdio: 'inherit' });
    const path = execSync(
      'find /home/ubuntu/.npm/_npx /root/.npm/_npx -path "*/node_modules/playwright/index.mjs" 2>/dev/null | head -1',
      { encoding: 'utf8' },
    ).trim();
    if (!path) throw new Error('playwright not found');
    return import(pathToFileURL(path).href);
  }
}

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    let rel = url === '/' ? '/index.html' : url;
    if (rel.endsWith('/')) rel += 'index.html';
    const file = join(appRoot, rel.replace(/^\/+/, ''));
    if (!file.startsWith(appRoot)) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      if (!statSync(file).isFile()) throw new Error('not file');
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function shot(page, name) {
  const local = join(screenshotDir, name);
  await page.screenshot({ path: local, fullPage: false });
  try {
    mkdirSync(artifactsDir, { recursive: true });
    copyFileSync(local, join(artifactsDir, name));
  } catch {
    /* artifacts may be missing outside cloud */
  }
  return local;
}

async function tap(page, selector, options = {}) {
  await page.locator(selector).first().tap(options);
}

async function waitSheetSettled(page) {
  await page.waitForSelector('[data-testid="picker-sheet"]');
  await page.locator('[data-testid="picker-sheet"]').evaluate(async (el) => {
    await Promise.all((el.getAnimations?.() || []).map((a) => a.finished.catch(() => {})));
  });
}

const SAMPLE_IMPORT = JSON.stringify({
  app: 'split-money-travel',
  version: 1,
  trips: [{ name: 'Импорт Тест', members: [{ id: 'm1', name: 'Аня' }], operations: [] }],
});

async function runBackupChecks(page, { expectCopy, prefix }) {
  if (!(await page.locator('[data-action="open-backup"]').count())) {
    if (await page.locator('[data-tab="results"]').count()) await tap(page, '[data-tab="results"]');
    else if (await page.locator('[data-action="go-home"]').count()) await tap(page, '[data-action="go-home"]');
  }
  await tap(page, '[data-action="open-backup"]');
  await waitSheetSettled(page);
  await page.waitForSelector('[data-testid="backup-sheet"]');
  assert.equal(await page.locator('#import-file').getAttribute('hidden'), null);
  const fileCss = await page.locator('#import-file').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { display: cs.display, opacity: cs.opacity };
  });
  assert.notEqual(fileCss.display, 'none');
  const accept = (await page.locator('#import-file').getAttribute('accept')) || '';
  assert.match(accept, /text\/plain|\*\/\*/);
  assert.equal(await page.locator('[data-testid="import-json"]').count(), 1);
  assert.equal(await page.locator('label[for="import-file"]').count(), 1);
  await page.waitForSelector('.toast', { state: 'detached', timeout: 4000 }).catch(() => {});
  await shot(page, `${prefix}-backup-sheet.png`);

  const downloadWait = page.waitForEvent('download', { timeout: 2500 }).catch(() => null);
  await tap(page, '[data-testid="export-json"]');
  if (expectCopy) {
    await page.waitForSelector('[data-testid="export-json-text"]');
    const jsonText = await page.locator('[data-testid="export-json-text"]').inputValue();
    assert.match(jsonText, /split-money-travel/);
    await shot(page, `${prefix}-export-copy.png`);
    await tap(page, '[data-action="close-export-copy"]');
    await page.waitForSelector('[data-testid="export-json"]');
  } else {
    await downloadWait;
    assert.equal(await page.locator('[data-testid="picker-sheet"]').count(), 1);
    assert.equal(await page.locator('[data-testid="export-json-text"]').count(), 0);
  }

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    tap(page, '[data-testid="import-json"]'),
  ]);
  await chooser.setFiles({ name: 'trips.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE_IMPORT) });
  await page.waitForSelector('[data-testid="import-ask"]');
  assert.match(await page.locator('[data-testid="import-ask"]').innerText(), /Добавить к текущим/);
  await shot(page, `${prefix}-backup-import-ask.png`);

  const [badChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    tap(page, '[data-testid="import-json"]'),
  ]);
  await badChooser.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('not-json') });
  await page.waitForFunction(() => /не JSON/i.test(document.querySelector('.toast')?.textContent || ''));
  await tap(page, '[data-action="close-backup"]');
  await page.waitForSelector('[data-testid="backup-sheet"]', { state: 'detached' });
}

async function setFakeKeyboard(page, height) {
  await page.evaluate((h) => {
    const orig = window.visualViewport;
    if (!window.__origVisualViewport) window.__origVisualViewport = orig;
    const base = window.__origVisualViewport || orig;
    const fake = {
      get height() {
        return h;
      },
      get width() {
        return base?.width || 390;
      },
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      addEventListener: (type, fn, opt) => base?.addEventListener(type, fn, opt),
      removeEventListener: (type, fn, opt) => base?.removeEventListener(type, fn, opt),
      dispatchEvent: (ev) => (base ? base.dispatchEvent(ev) : true),
    };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: fake });
    window.dispatchEvent(new Event('resize'));
  }, height);
}

async function restoreKeyboard(page) {
  await page.evaluate(() => {
    const orig = window.__origVisualViewport;
    if (orig) Object.defineProperty(window, 'visualViewport', { configurable: true, value: orig });
    window.dispatchEvent(new Event('resize'));
  });
}

async function longPress(page, locator) {
  const box = await locator.boundingBox();
  assert.ok(box, 'longPress: no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await new Promise((resolve) => setTimeout(resolve, 500));
  await page.mouse.up();
}

async function seedDemo(page) {
  await page.evaluate(
    ({ key, store }) => {
      localStorage.setItem(key, JSON.stringify(store));
    },
    { key: STORAGE_KEY, store: demoStore() },
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="pot-card"]');
}

async function pageScroll(page) {
  return page.evaluate(() => {
    const el = document.getElementById('page-scroll');
    return {
      top: el ? el.scrollTop : window.scrollY,
      max: el ? Math.max(0, el.scrollHeight - el.clientHeight) : 0,
      win: window.scrollY,
    };
  });
}

async function setPageScroll(page, top) {
  return page.evaluate((value) => {
    const el = document.getElementById('page-scroll');
    if (el) el.scrollTop = value;
    else window.scrollTo(0, value);
    return el ? el.scrollTop : window.scrollY;
  }, top);
}

async function makePageScrollable(page) {
  let info = await pageScroll(page);
  if (info.max > 140) return info;
  await page.evaluate(() => {
    const api = window.splitMoneyTravel;
    const st = api.getState();
    const trip = st.trips[0];
    if (!trip) return;
    const extra = [];
    for (let i = 0; i < 12; i += 1) {
      extra.push({
        id: `scroll-op-${i}`,
        type: 'expense',
        amountMinor: 11000 + i,
        currency: 'THB',
        account: 'shared',
        category: 'food',
        description: `Прокрутка ${i + 1}`,
        splits: trip.members.map((m) => ({ memberId: m.id, amountMinor: 0 })),
        createdAt: `2026-12-12T18:0${i}:00Z`,
      });
    }
    trip.operations = [...trip.operations, ...extra];
    api.setState(st);
  });
  await page.waitForSelector('[data-testid="page-scroll"]');
  info = await pageScroll(page);
  return info;
}

async function main() {
  mkdirSync(screenshotDir, { recursive: true });
  mkdirSync(artifactsDir, { recursive: true });
  const { chromium, devices } = await importPlaywright();
  const { server, url } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'ru-RU',
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(15000);

  try {
    await page.route(/open\.er-api|cbr-xml-daily|frankfurter/, (route) => route.abort());
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('#app');
    await page.evaluate(() => window.splitMoneyTravel.reset());
    await page.waitForSelector('[data-action="go-create"]');

    await tap(page, '[data-action="go-create"]');
    await page.waitForSelector('#draft-name');
    await page.fill('#draft-name', 'Пхукет 2026');
    await page.fill('#draft-start', '2026-12-10');
    await page.fill('#draft-end', '2026-12-18');
    for (const name of ['Никита', 'Оля', 'Саша', 'Маша']) {
      await page.fill('#draft-member', name);
      await tap(page, '[data-action="draft-add-member"]');
    }
    await tap(page, '[data-submit="create-trip"] .btn-primary, form.stack .btn-primary');
    await page.waitForSelector('[data-testid="pot-card"]');
    assert.match(await page.locator('h1').innerText(), /Пхукет 2026/);

    await tap(page, '[data-action="open-topup"]');
    await waitSheetSettled(page);
    await page.waitForSelector('#sheet-amount');
    assert.equal(await page.locator('#sheet-amount').inputValue(), '');
    assert.equal(await page.locator('#sheet-amount').getAttribute('placeholder'), '0');
    await page.fill('#sheet-amount', '80000');
    await longPress(page, page.locator('.picker-sheet [data-action="cycle-or-pick-ccy"]'));
    await page.waitForSelector('[data-action="sheet-currency"][data-code="RUB"]');
    const topupCodes = await page.locator('[data-action="sheet-currency"]').evaluateAll((els) => els.map((el) => el.dataset.code));
    assert.deepEqual(topupCodes, ['RUB', 'THB']);
    await tap(page, '[data-action="sheet-currency"][data-code="RUB"]');
    await tap(page, '[data-action="topup-save"]');
    await page.waitForSelector('[data-testid="pot-card"]');
    await page.waitForSelector('.toast', { state: 'detached', timeout: 4000 }).catch(() => {});
    const potText = await page.locator('[data-testid="pot-card"]').innerText();
    assert.match(potText, /80 000/);

    await tap(page, '[data-action="open-expense"]');
    await waitSheetSettled(page);
    await page.waitForSelector('#sheet-amount');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'sheet-amount');
    assert.equal(await page.locator('#sheet-amount').inputValue(), '');
    assert.equal(await page.locator('#sheet-amount').getAttribute('placeholder'), '0');
    await longPress(page, page.locator('.picker-sheet [data-action="cycle-or-pick-ccy"]'));
    await page.waitForSelector('[data-action="sheet-currency"]');
    const expenseTwo = await page.locator('[data-action="sheet-currency"]').evaluateAll((els) => els.map((el) => el.dataset.code));
    assert.deepEqual(expenseTwo, ['RUB', 'THB']);
    assert.equal(expenseTwo.includes('USD'), false);
    assert.equal(expenseTwo.includes('EUR'), false);
    await shot(page, 'mobile-390-expense-ccy-two.png');
    await tap(page, '.picker-sheet [data-action="cycle-or-pick-ccy"]');
    await page.waitForSelector('[data-action="sheet-currency"]', { state: 'detached' });
    await shot(page, 'mobile-390-expense-amount-placeholder.png');
    await page.fill('#sheet-amount', '0.');
    await tap(page, '[data-action="sheet-category"][data-id="food"]');
    assert.equal(await page.locator('#sheet-amount').inputValue(), '0.');
    await page.fill('#sheet-amount', '0,5');
    assert.equal(await page.locator('#sheet-amount').inputValue(), '0,5');
    await page.fill('#sheet-amount', '');
    const sheetPad = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
    assert.ok(sheetPad >= 32, `expense sheet padding-bottom ${sheetPad}`);
    const sheetGeo = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { h: r.height, top: r.top, vh: window.innerHeight };
    });
    assert.ok(sheetGeo.h / sheetGeo.vh >= 0.88, `expense sheet should be nearly full height ${JSON.stringify(sheetGeo)}`);
    assert.ok(sheetGeo.top >= 8, `expense sheet needs top gap ${JSON.stringify(sheetGeo)}`);
    const catGap = await page.locator('.cat-grid').evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        row: parseFloat(cs.rowGap),
        col: parseFloat(cs.columnGap),
        mt: parseFloat(cs.marginTop),
        mb: parseFloat(cs.marginBottom),
      };
    });
    assert.ok(catGap.row >= 12, `cat row-gap ${JSON.stringify(catGap)}`);
    assert.ok(catGap.col >= 6 && catGap.col <= 8, `cat column-gap ${JSON.stringify(catGap)}`);
    assert.ok(catGap.mt >= 4, `cat margin-top ${JSON.stringify(catGap)}`);
    assert.ok(catGap.mb >= 4, `cat margin-bottom ${JSON.stringify(catGap)}`);
    await shot(page, 'mobile-390-expense-amount.png');
    await shot(page, 'mobile-390-expense-sheet-padding.png');
    await shot(page, 'mobile-390-expense-step1-full.png');
    await shot(page, 'mobile-390-expense-cats-gap.png');
    await setFakeKeyboard(page, 400);
    await page.locator('#sheet-desc').tap();
    await page.waitForFunction(() => {
      const field = document.querySelector('[data-testid="sheet-desc-field"]');
      if (!field) return false;
      const r = field.getBoundingClientRect();
      const vv = window.visualViewport;
      const vvH = vv?.height || 0;
      const vvBottom = (vv?.offsetTop || 0) + vvH;
      const kb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb-inset')) || 0;
      const padVar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb-pad')) || 0;
      const acc = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb-accessory')) || 0;
      const backdrop = document.querySelector('.picker-backdrop');
      const pad = backdrop ? parseFloat(getComputedStyle(backdrop).paddingBottom) : 0;
      const backH = backdrop ? backdrop.getBoundingClientRect().height : 0;
      const sheetEl = document.querySelector('[data-testid="picker-sheet"]');
      const sheetBox = sheetEl ? sheetEl.getBoundingClientRect() : { bottom: 0, top: 0 };
      const gap = vvBottom - sheetBox.bottom;
      const limit = vvH - 12;
      return (
        acc === 0 &&
        kb >= 80 &&
        Math.abs(pad - padVar) < 2 &&
        padVar >= kb + 8 &&
        padVar <= kb + 12 &&
        backH >= window.innerHeight - 8 &&
        sheetBox.top >= 8 &&
        sheetBox.top < 80 &&
        gap >= 0 &&
        gap <= 14 &&
        r.top >= 8 &&
        r.bottom <= limit &&
        /Описание/.test(field.textContent || '')
      );
    });
    await shot(page, 'mobile-390-expense-desc-keyboard.png');
    await restoreKeyboard(page);
    await page.fill('#sheet-amount', '4800');
    await tap(page, '[data-action="sheet-category"][data-id="food"]');
    await page.fill('#sheet-desc', 'Ужин на пляже');
    await tap(page, '[data-action="expense-next"]');
    await page.waitForSelector('[data-action="expense-save"]');
    assert.equal(await page.locator('[data-action="expense-save"]').isDisabled(), false);
    await page.waitForSelector('[data-testid="who-for-label"]');
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*4/);
    assert.equal(await page.locator('[data-testid="who-participated"]').count(), 0);
    assert.match(await page.locator('[data-testid="pay-from-label"]').innerText(), /Откуда платим/);
    assert.match(await page.locator('[data-testid="pay-from"]').innerText(), /Общая касса[\s\S]*Личные счета/);
    await page.waitForSelector('[data-testid="who-mode"]');
    assert.match(await page.locator('[data-testid="who-mode"]').innerText(), /Все[\s\S]*Выбрать[\s\S]*За себя лично/);
    assert.equal(await page.locator('[data-action="sheet-who"][data-id="all"]').evaluate((el) => el.classList.contains('is-on')), true);
    assert.equal(await page.locator('[data-testid="split-how"]').count(), 0);
    const chrome = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => {
      const head = el.querySelector('.sheet-head');
      const foot = el.querySelector('.sheet-footer');
      const mid = el.querySelector('.sheet-scroll');
      const cs = (node) => (node ? getComputedStyle(node) : null);
      return {
        sheetOverflow: getComputedStyle(el).overflowY,
        padRight: parseFloat(getComputedStyle(el).paddingRight) || 0,
        headPos: cs(head)?.position || '',
        footPos: cs(foot)?.position || '',
        midOverflow: cs(mid)?.overflowY || '',
      };
    });
    assert.match(chrome.sheetOverflow, /auto|scroll/);
    assert.ok(chrome.padRight >= 22, `sheet padding-right too tight ${chrome.padRight}`);
    assert.ok(['static', 'relative'].includes(chrome.headPos), `head pinned ${chrome.headPos}`);
    assert.ok(['static', 'relative'].includes(chrome.footPos), `footer pinned ${chrome.footPos}`);
    assert.ok(!/auto|scroll/.test(chrome.midOverflow), `inner pane still scrolls ${chrome.midOverflow}`);
    await shot(page, 'mobile-390-expense-split-equal.png');
    const step2Geo = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { h: r.height, top: r.top, vh: window.innerHeight };
    });
    assert.ok(step2Geo.h / step2Geo.vh >= 0.88, `step 2 sheet should be nearly full height ${JSON.stringify(step2Geo)}`);
    await shot(page, 'mobile-390-expense-step2-full.png');
    await tap(page, '[data-action="sheet-who"][data-id="pick"]');
    await page.waitForSelector('[data-testid="who-participated"]');
    await page.waitForSelector('[data-action="sheet-split"][data-id="m1"]');
    await tap(page, '[data-action="sheet-toggle-member"][data-id="m4"]');
    await page.waitForFunction(() => {
      const row = document.querySelector('[data-action="sheet-toggle-member"][data-id="m4"]');
      const wrap = document.querySelector('[data-member-id="m4"]');
      const label = document.querySelector('[data-testid="who-for-label"]');
      return row && !row.classList.contains('is-on') && wrap && !wrap.classList.contains('is-on') && /Участники\s*·\s*3/.test(label?.textContent || '');
    });
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*3/);
    await shot(page, 'mobile-390-expense-not-all.png');
    const splitM1 = page.locator('[data-action="sheet-split"][data-id="m1"]');
    await splitM1.evaluate((el) => {
      el.dataset.keep = '1';
    });
    await page.locator('[data-action="sheet-split"][data-id="m3"]').fill('');
    await page.locator('[data-action="sheet-split"][data-id="m4"]').fill('');
    await splitM1.tap();
    await splitM1.fill('2400');
    assert.equal(await splitM1.evaluate((el) => el.dataset.keep), '1', 'split input was remounted');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'm1');
    await page.locator('[data-action="sheet-split"][data-id="m2"]').fill('2400');
    await page.waitForFunction(() => {
      const label = document.querySelector('[data-testid="who-for-label"]');
      const on = (id) => document.querySelector(`[data-member-id="${id}"]`)?.classList.contains('is-on');
      return /Участники\s*·\s*2/.test(label?.textContent || '') && on('m1') && on('m2') && !on('m3') && !on('m4');
    });
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*2/);
    await shot(page, 'mobile-390-expense-pick-amounts.png');
    await tap(page, '[data-action="sheet-who"][data-id="all"]');
    await page.waitForFunction(() => !document.querySelector('[data-testid="who-participated"]'));
    await tap(page, '[data-action="sheet-account"][data-id="personal"]');
    await page.waitForSelector('[data-testid="who-paid-label"]');
    assert.match(await page.locator('[data-testid="who-paid-label"]').innerText(), /Кто оплачивал/);
    await tap(page, '[data-action="sheet-paid-mode"][data-id="pick"]');
    await page.waitForSelector('[data-action="sheet-paid"][data-id="m1"]');
    const paidM1 = page.locator('[data-action="sheet-paid"][data-id="m1"]');
    await paidM1.evaluate((el) => {
      el.dataset.keep = '1';
    });
    await paidM1.fill('2000');
    assert.equal(await paidM1.evaluate((el) => el.dataset.keep), '1', 'paid input was remounted');
    assert.equal(await page.locator('[data-testid="who-paid"] [data-member-id="m1"]').evaluate((el) => el.classList.contains('is-on')), true);
    assert.equal(await page.locator('[data-testid="who-paid"] [data-member-id="m2"]').evaluate((el) => el.classList.contains('is-on')), false);
    await page.waitForFunction(() => {
      const btn = document.querySelector('[data-action="expense-save"]');
      const diff = document.querySelector('[data-testid="split-diff"]');
      return btn && btn.disabled && diff && /осталось|перебор/i.test(diff.textContent || '');
    });
    const warn = await page.locator('[data-testid="split-diff"]').innerText();
    assert.match(warn, /осталось|перебор/i);
    await shot(page, 'mobile-390-expense-split-mismatch.png');
    await tap(page, '[data-action="sheet-paid-mode"][data-id="me"]');
    await page.waitForFunction(() => {
      const btn = document.querySelector('[data-action="expense-save"]');
      return btn && !btn.disabled;
    });
    await tap(page, '[data-action="sheet-account"][data-id="shared"]');
    await page.waitForFunction(() => {
      const btn = document.querySelector('[data-action="expense-save"]');
      return btn && !btn.disabled;
    });
    await tap(page, '[data-action="expense-save"]');
    await page.waitForSelector('.picker-sheet', { state: 'detached' });

    await seedDemo(page);
    await page.waitForSelector('[data-testid="page-scroll"]');
    const scrollInfo = await makePageScrollable(page);
    assert.ok(scrollInfo.max > 80, `home should scroll: ${JSON.stringify(scrollInfo)}`);
    const scrolledTo = Math.min(Math.max(180, Math.round(scrollInfo.max * 0.6)), scrollInfo.max);
    const beforeClick = await setPageScroll(page, scrolledTo);
    assert.ok(beforeClick > 40, `could not scroll home, top=${beforeClick}`);
    await tap(page, '.op-row:has-text("Ужин на пляже") .op-main');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const afterOp = await pageScroll(page);
    assert.ok(Math.abs(afterOp.top - beforeClick) < 80, `history click reset scroll ${beforeClick} -> ${afterOp.top}`);
    assert.equal(afterOp.win, 0);
    await tap(page, '[data-action="toggle-expenses"]');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const afterExp = await pageScroll(page);
    assert.ok(afterExp.top > 24, `expenses toggle reset scroll to ${afterExp.top}`);
    await tap(page, '[data-action="toggle-expenses"]');
    await tap(page, '[data-tab="home"]');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const afterSameTab = await pageScroll(page);
    assert.ok(afterSameTab.top > 24, `same-tab click reset scroll to ${afterSameTab.top}`);
    await setPageScroll(page, beforeClick);
    const dinnerRow = page.locator('.op-row:has-text("Ужин на пляже")');
    if (!(await dinnerRow.evaluate((el) => el.classList.contains('is-open')))) {
      await dinnerRow.locator('.op-main').tap({ force: true });
      await page.waitForSelector('.op-row.is-open [data-action="edit-op"]');
      await setPageScroll(page, beforeClick);
    }
    await dinnerRow.locator('[data-action="edit-op"]').tap({ force: true });
    await page.waitForSelector('[data-testid="picker-sheet"]');
    const whileSheet = await pageScroll(page);
    assert.ok(whileSheet.top > 24, `opening expense sheet reset scroll to ${whileSheet.top}`);
    const locked = await page.evaluate(() => {
      const pageEl = document.getElementById('page-scroll');
      const before = pageEl.scrollTop;
      const backdropWheel = new WheelEvent('wheel', { deltaY: 400, bubbles: true, cancelable: true });
      document.querySelector('.picker-backdrop')?.dispatchEvent(backdropWheel);
      const pageWheel = new WheelEvent('wheel', { deltaY: 400, bubbles: true, cancelable: true });
      pageEl.dispatchEvent(pageWheel);
      return {
        before,
        after: pageEl.scrollTop,
        backdropPrevented: backdropWheel.defaultPrevented,
        pagePrevented: pageWheel.defaultPrevented,
      };
    });
    assert.ok(Math.abs(locked.before - whileSheet.top) < 80, `background moved on open ${JSON.stringify(locked)}`);
    assert.equal(locked.after, locked.before, `wheel moved background while sheet open ${JSON.stringify(locked)}`);
    assert.equal(locked.backdropPrevented, true, `backdrop wheel not blocked ${JSON.stringify(locked)}`);
    assert.equal(locked.pagePrevented, true, `page-scroll wheel not blocked ${JSON.stringify(locked)}`);
    await tap(page, '.picker-sheet [data-action="close-sheet"]');
    await page.waitForSelector('[data-testid="picker-sheet"]', { state: 'detached' });
    const afterSheet = await pageScroll(page);
    assert.ok(afterSheet.top > 24, `closing expense sheet reset scroll to ${afterSheet.top}`);
    if (await dinnerRow.evaluate((el) => el.classList.contains('is-open'))) {
      await dinnerRow.locator('.op-main').tap({ force: true });
    }
    assert.ok(await page.locator('.op-amt.is-minus').count());
    assert.ok(await page.locator('.op-amt.is-loan').count());
    assert.ok(await page.locator('.op-row:has-text("Снорклинг") .op-amt .money-sub').count());
    assert.match(await page.locator('.op-row:has-text("Снорклинг") .op-amt .money-main').innerText(), /₽|฿/);
    assert.match(await page.locator('.op-row:has-text("Снорклинг") .op-amt .money-sub').innerText(), /₽|฿/);
    const dinnerSub = await page.locator('.op-row:has-text("Ужин на пляже") .muted.small').innerText();
    assert.doesNotMatch(dinnerSub, /Никита|Оля|Саша|Маша|Все/);
    assert.match(dinnerSub, /общая касса/i);
    const funSub = await page.locator('.op-row:has-text("Снорклинг") .muted.small').innerText();
    assert.doesNotMatch(funSub, /Никита|Оля|Саша|Маша|Все/);
    assert.match(funSub, /Развлечения/);
    assert.match(await page.locator('.op-row:has-text("Снорклинг") .op-who').innerText(), /Саша/);
    assert.match(await page.locator('.op-row:has-text("Ужин на пляже") .op-who').innerText(), /Все/);
    await tap(page, 'text=Ужин на пляже');
    await page.waitForSelector('.op-row.is-open .op-edit');
    const editBox = await page.locator('.op-row.is-open .op-edit').boundingBox();
    assert.ok(editBox && editBox.height <= 48 && editBox.width <= 90, `edit btn too large ${JSON.stringify(editBox)}`);
    const bar = await page.locator('.pot-bar-fill').evaluate((el) => el.style.width);
    assert.ok(Number.parseFloat(bar) > 40, `green bar ${bar}`);
    assert.ok(await page.locator('header [data-testid="ccy-menu"]').count());
    assert.ok(await page.locator('[data-testid="pot-card"] .money-slash').count());
    assert.ok(await page.locator('[data-testid="pot-card"] [data-action="refresh-rates"]').count());
    assert.ok(await page.locator('[data-testid="pot-card"] [data-action="open-rates"]').count());
    assert.match(await page.locator('[data-testid="rate-caption"]').innerText(), /1 THB = .+ RUB/);
    assert.match(await page.locator('[data-testid="who-spent"]').innerText(), /฿/);
    await tap(page, 'header [data-action="cycle-or-pick-ccy"]');
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="pot-card"] .money-main');
      return el && /฿/.test(el.textContent || '');
    });
    await longPress(page, page.locator('header [data-action="cycle-or-pick-ccy"]'));
    await page.waitForSelector('[data-action="set-display"][data-code="RUB"]');
    const homeCodes = await page.locator('[data-action="set-display"]').evaluateAll((els) => els.map((el) => el.dataset.code));
    assert.deepEqual(homeCodes, ['RUB', 'THB']);
    assert.equal(homeCodes.includes('USD'), false);
    await shot(page, 'mobile-390-home-ccy-two.png');
    await tap(page, '[data-action="set-display"][data-code="RUB"]');
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="pot-card"] .money-main');
      return el && /₽/.test(el.textContent || '');
    });
    await shot(page, 'mobile-390-home-pot-edit.png');

    await tap(page, '[data-action="open-settings"]');
    await waitSheetSettled(page);
    await page.waitForSelector('[data-testid="cycle-extras"]');
    assert.match(await page.locator('.picker-sheet').innerText(), /Всегда только своя и валюта поездки/);
    assert.ok(await page.locator('[data-action="cycle-extra"][data-code="USD"]').count());
    assert.ok(await page.locator('[data-action="cycle-extra"][data-code="EUR"]').count());
    assert.equal(await page.locator('[data-action="cycle-extra"][data-code="USD"]').evaluate((el) => el.classList.contains('is-on')), false);
    await shot(page, 'mobile-390-settings-cycle.png');
    await tap(page, '[data-action="cycle-extra"][data-code="USD"]');
    await page.waitForFunction(() => document.querySelector('[data-action="cycle-extra"][data-code="USD"]')?.classList.contains('is-on'));
    await tap(page, '[data-action="settings-save"]');
    await page.waitForSelector('.picker-sheet', { state: 'detached' });

    await tap(page, '[data-action="open-expense"]');
    await waitSheetSettled(page);
    await longPress(page, page.locator('.picker-sheet [data-action="cycle-or-pick-ccy"]'));
    await page.waitForSelector('[data-action="sheet-currency"][data-code="USD"]');
    const expenseThree = await page.locator('[data-action="sheet-currency"]').evaluateAll((els) => els.map((el) => el.dataset.code));
    assert.deepEqual(expenseThree, ['RUB', 'THB', 'USD']);
    await shot(page, 'mobile-390-expense-ccy-three.png');
    await tap(page, '.picker-sheet [data-action="cycle-or-pick-ccy"]');
    await page.waitForSelector('[data-action="sheet-currency"]', { state: 'detached' });
    await page.fill('#sheet-amount', '10000');
    await tap(page, '[data-action="expense-next"]');
    await page.waitForSelector('[data-testid="who-for-label"]');
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*4/);
    assert.equal(await page.locator('[data-testid="who-participated"]').count(), 0);
    await tap(page, '[data-action="sheet-who"][data-id="pick"]');
    await page.waitForSelector('[data-testid="who-participated"]');
    assert.equal(await page.locator('[data-testid="who-participated"] [data-action="sheet-toggle-member"]').count(), 4);
    await tap(page, '[data-action="sheet-account"][data-id="personal"]');
    await page.waitForSelector('[data-testid="who-paid"]');
    await page.waitForSelector('[data-testid="expense-review"]');
    assert.match(await page.locator('[data-testid="who-paid-label"]').innerText(), /Кто оплачивал/);
    assert.match(await page.locator('[data-testid="paid-mode"]').innerText(), /Все[\s\S]*Выбрать[\s\S]*Я оплатил/);
    await tap(page, '[data-action="sheet-paid-mode"][data-id="all"]');
    await page.waitForFunction(() => {
      const inputs = [...document.querySelectorAll('[data-testid="who-paid"] [data-action="sheet-paid"]')];
      if (inputs.length !== 4) return false;
      const values = inputs.map((el) => Number(String(el.value).replace(/\s/g, '').replace(',', '.')));
      return values.every((n) => n === 2500) && values.reduce((s, n) => s + n, 0) === 10000;
    });
    await tap(page, '[data-action="sheet-paid-mode"][data-id="pick"]');
    await page.waitForFunction(() => {
      const inputs = [...document.querySelectorAll('[data-testid="who-paid"] [data-action="sheet-paid"]')];
      return inputs.length === 4 && inputs.every((el) => el.value === '' && el.getAttribute('placeholder') === '0');
    });
    await page.fill('[data-action="sheet-paid"][data-id="m1"]', '4000');
    await page.waitForSelector('.total-box .is-warn');
    await page.locator('[data-testid="who-paid"]').evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await shot(page, 'mobile-390-expense-who-paid.png');
    await shot(page, 'mobile-390-expense-manual-split.png');
    await tap(page, '[data-action="sheet-paid-mode"][data-id="me"]');
    await page.waitForFunction(() => {
      const me = document.querySelector('[data-action="sheet-paid"][data-id="m1"]');
      const others = [...document.querySelectorAll('[data-testid="who-paid"] [data-action="sheet-paid"]:not([data-id="m1"])')];
      const meVal = Number(String(me?.value || '').replace(/\s/g, '').replace(',', '.'));
      return meVal === 10000 && others.every((el) => el.value === '' && el.getAttribute('placeholder') === '0');
    });
    await tap(page, '[data-action="sheet-who"][data-id="self"]');
    await page.waitForFunction(() => {
      const grid = document.querySelector('[data-testid="who-participated"]');
      const label = document.querySelector('[data-testid="who-for-label"]');
      return grid && grid.querySelectorAll('.people-cell').length === 1 && /Участники\s*·\s*1/.test(label?.textContent || '');
    });
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*1/);
    assert.equal(await page.locator('[data-testid="who-paid"]').count(), 1);
    await shot(page, 'mobile-390-expense-for-self.png');
    await tap(page, '[data-action="close-sheet"]');

    await tap(page, '[data-action="open-expense"]');
    await page.fill('#sheet-amount', '350');
    await tap(page, '[data-action="expense-next"]');
    await page.waitForSelector('[data-testid="for-self"]');
    await tap(page, '[data-testid="for-self"]');
    await page.waitForFunction(() => {
      const grid = document.querySelector('[data-testid="who-participated"]');
      return grid && grid.querySelectorAll('.people-cell').length === 1;
    });
    assert.equal(await page.locator('[data-testid="who-paid"]').count(), 0);
    await tap(page, '[data-action="close-sheet"]');

    await tap(page, '[data-tab="accounts"]');
    await page.waitForSelector('.balance-row');
    assert.match(await page.locator('h1').innerText(), /Счета/);
    assert.ok(await page.locator('.paid-pair').count());
    assert.ok(await page.locator('.debt-kind').count());
    assert.match(await page.locator('.debt-kind').first().innerText(), /переплата|долг|в расчёте/);
    assert.equal(await page.locator('[data-testid="pot-card"]').count(), 0);
    assert.ok(await page.locator('[data-testid="who-owes"]').count());
    assert.ok(await page.locator('.debt-names').count());
    assert.equal(await page.locator('.contrib').count(), 0);
    assert.equal(await page.locator('[data-testid="members-card"]').count(), 0);
    await shot(page, 'mobile-390-accounts-balances.png');
    const accBefore = await pageScroll(page);
    const accTop = accBefore.max > 40 ? await setPageScroll(page, Math.min(140, accBefore.max)) : accBefore.top;
    await tap(page, '[data-action="toggle-members"]');
    await waitSheetSettled(page);
    await page.waitForSelector('[data-testid="members-sheet"] .member-row');
    if (accTop > 24) {
      const accAfter = await pageScroll(page);
      assert.ok(accAfter.top > 10, `accounts members toggle reset scroll ${accTop} -> ${accAfter.top}`);
    }
    assert.ok(await page.locator('[data-testid="members-sheet"] .pair-tag, [data-testid="members-sheet"] .badge').count());
    const membersGeo = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, h: r.height, vh: window.innerHeight };
    });
    assert.ok(membersGeo.vh - membersGeo.bottom <= 16, `members sheet should sit at the bottom ${JSON.stringify(membersGeo)}`);
    await shot(page, 'mobile-390-accounts-members-sheet.png');
    await tap(page, '.picker-sheet [data-action="close-sheet"]');
    await page.waitForSelector('[data-testid="members-sheet"]', { state: 'detached' });
    await shot(page, 'mobile-390-accounts.png');
    await page.waitForSelector('[data-action="open-settle"]');
    assert.match(await page.locator('[data-action="open-settle"]').first().getAttribute('aria-label'), /Рассчитаться/);
    assert.equal((await page.locator('[data-action="open-settle"]').first().innerText()).trim(), '');
    await tap(page, '[data-action="open-settle"]');
    await waitSheetSettled(page);
    await page.waitForSelector('#sheet-amount');
    assert.match(await page.locator('[data-testid="settle-sheet"]').innerText(), /Рассчитаться/);
    const settleGeo = await page.locator('[data-testid="picker-sheet"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, h: r.height, vh: window.innerHeight };
    });
    assert.ok(settleGeo.vh - settleGeo.bottom <= 16, `settle should sit at the bottom ${JSON.stringify(settleGeo)}`);
    assert.ok(settleGeo.h < settleGeo.vh * 0.72, `settle should keep short height ${JSON.stringify(settleGeo)}`);
    await shot(page, 'mobile-390-accounts-settle.png');
    const settleH = settleGeo.h;
    await setFakeKeyboard(page, 400);
    await page.locator('#sheet-amount').tap();
    await page.waitForFunction((prevH) => {
      const sheet = document.querySelector('[data-testid="picker-sheet"]');
      const backdrop = document.querySelector('.picker-backdrop');
      if (!sheet || !backdrop) return false;
      const r = sheet.getBoundingClientRect();
      const vv = window.visualViewport;
      const vvBottom = (vv?.offsetTop || 0) + (vv?.height || 0);
      const backH = backdrop.getBoundingClientRect().height;
      const gap = vvBottom - r.bottom;
      return (
        document.documentElement.classList.contains('is-keyboard') &&
        backH >= window.innerHeight - 8 &&
        Math.abs(r.height - prevH) < 80 &&
        r.height > 180 &&
        gap >= 0 &&
        gap <= 14 &&
        r.top > 4
      );
    }, settleH);
    await shot(page, 'mobile-390-accounts-settle-keyboard.png');
    await restoreKeyboard(page);
    await page.fill('#sheet-amount', '500');
    await tap(page, '[data-action="settle-save"]');
    await page.waitForSelector('.picker-sheet', { state: 'detached' });

    await tap(page, '[data-tab="results"]');
    await page.waitForSelector('[data-testid="ccy-menu"]');
    await page.waitForSelector('[data-testid="results-trip"]');
    await page.waitForSelector('[data-testid="results-mine"]');
    await page.waitForSelector('[data-testid="results-linked"]');
    await page.waitForSelector('[data-testid="results-cats"]');
    assert.match(await page.locator('[data-testid="results-trip"]').innerText(), /все участник/);
    assert.match(await page.locator('[data-testid="results-group"]').innerText(), /Мои траты/);
    assert.match(await page.locator('[data-testid="results-linked"]').innerText(), /Связанные/);
    assert.match(await page.locator('[data-testid="results-from-pot"]').innerText(), /Из кассы/);
    assert.equal(await page.locator('.rate-actions').count(), 0);
    assert.equal(await page.locator('[data-action="refresh-rates"]').count(), 0);
    assert.ok(await page.locator('.cat-spend-row').count());
    assert.ok(await page.locator('.cat-spend-row:has-text("Развлечения")').count());
    assert.equal(await page.locator('.debt-names').count(), 0);
    await tap(page, '[data-testid="ccy-menu"] [data-action="cycle-or-pick-ccy"]');
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="money-pair"] .money-main');
      return el && /฿/.test(el.textContent || '');
    });
    await shot(page, 'mobile-390-results.png');
    const resBefore = await pageScroll(page);
    const resTop = resBefore.max > 40 ? await setPageScroll(page, Math.min(160, resBefore.max)) : resBefore.top;
    await tap(page, '[data-testid="cats-mine-toggle"]');
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('.cat-spend-row')];
      return rows.length && !rows.some((el) => /Развлечения/.test(el.textContent || ''));
    });
    assert.ok(await page.locator('.cat-spend-row:has-text("Жильё")').count());
    if (resTop > 24) {
      const resAfter = await pageScroll(page);
      assert.ok(resAfter.top > 10, `results filter reset scroll ${resTop} -> ${resAfter.top}`);
    }

    await tap(page, '[data-tab="home"]');
    await tap(page, 'text=Ужин на пляже');
    await tap(page, '.op-row.is-open [data-action="edit-op"]');
    await page.waitForSelector('[data-action="sheet-delete"]');
    await tap(page, '[data-action="expense-next"]');
    await page.waitForSelector('[data-testid="who-mode"]');
    assert.match(await page.locator('[data-testid="who-for-label"]').innerText(), /Участники\s*·\s*4/);
    assert.equal(await page.locator('[data-testid="who-participated"]').count(), 0);
    assert.match(await page.locator('[data-testid="pay-from"]').innerText(), /Общая касса/);
    await tap(page, '[data-action="sheet-account"][data-id="personal"]');
    await page.waitForSelector('[data-testid="paid-mode"]');
    assert.match(await page.locator('[data-testid="who-paid-label"]').innerText(), /Кто оплачивал/);
    await tap(page, '[data-action="close-sheet"]');

    const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
    assert.ok(state.trips[0].operations.some((op) => op.type === 'settlement'));

    await runBackupChecks(page, { expectCopy: false, prefix: 'mobile-390' });

    const iphoneProfile = devices['iPhone 13'] || {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1',
    };
    const iphone = await browser.newPage({ ...iphoneProfile, locale: 'ru-RU' });
    iphone.setDefaultTimeout(15000);
    try {
      await iphone.route(/open\.er-api|cbr-xml-daily|frankfurter/, (route) => route.abort());
      await iphone.goto(url, { waitUntil: 'networkidle' });
      await iphone.waitForSelector('#app');
      await iphone.evaluate((store) => window.splitMoneyTravel.setState(store), demoStore());
      await iphone.waitForSelector('[data-testid="pot-card"]');
      await runBackupChecks(iphone, { expectCopy: true, prefix: 'iphone-13' });
    } finally {
      await iphone.close();
    }

    await page.evaluate((store) => window.splitMoneyTravel.setState(store), shanghaiCleanStore());
    await page.waitForSelector('[data-testid="who-owes"]');
    const cleanOwes = await page.locator('[data-testid="who-owes"]').innerText();
    assert.match(cleanOwes, /Алена\s*→\s*Никита/);
    assert.equal(await page.locator('[data-testid="who-owes"] .debt-names').count(), 1);
    await shot(page, 'mobile-390-accounts-owes-clean.png');

    await page.evaluate((store) => window.splitMoneyTravel.setState(store), shanghaiIrinaStore());
    await page.waitForSelector('[data-testid="who-owes"]');
    const irinaOwes = await page.locator('[data-testid="who-owes"]').innerText();
    assert.match(irinaOwes, /Алена\s*→\s*Никита/);
    assert.equal(/Алена\s*→\s*Ирина/.test(irinaOwes), false);
    await shot(page, 'mobile-390-accounts-owes-irina.png');

    await page.evaluate((store) => window.splitMoneyTravel.setState(store), shanghaiCleanStore());
    await page.waitForSelector('[data-action="open-settle"]');
    await tap(page, '[data-action="open-settle"]');
    await waitSheetSettled(page);
    await page.waitForSelector('[data-testid="rate-lock"]');
    assert.match(await page.locator('[data-testid="settle-sheet"]').innerText(), /Возврат|Рассчитаться/);
    assert.match(await page.locator('[data-testid="rate-lock"]').innerText(), /Зафиксировать курс/);
    assert.equal(await page.locator('[data-testid="rate-lock"]').evaluate((el) => el.classList.contains('is-on')), false);
    assert.equal(await page.locator('[data-testid="rate-lock-amount"]').count(), 0);
    await shot(page, 'mobile-390-settle-lock-off.png');
    await tap(page, '[data-testid="rate-lock"]');
    await page.waitForSelector('[data-testid="rate-lock-amount"]');
    assert.equal(await page.locator('[data-testid="rate-lock"]').evaluate((el) => el.classList.contains('is-on')), true);
    assert.match(await page.locator('[data-testid="rate-lock-amount"]').innerText(), /Зафиксировано/);
    await shot(page, 'mobile-390-settle-lock-on.png');
    await tap(page, '[data-action="settle-save"]');
    await page.waitForSelector('.picker-sheet', { state: 'detached' });
    await page.waitForSelector('[data-testid="who-owes"]');
    assert.match(await page.locator('h1').innerText(), /Счета/);
    const lockedState = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
    const lockedOp = lockedState.trips[0].operations.find((op) => op.type === 'settlement');
    assert.ok(lockedOp);
    assert.ok(Number.isFinite(lockedOp.fixedBaseMinor));
    await shot(page, 'mobile-390-accounts-after-lock.png');

    console.log('e2e ok');
    console.log('screenshots', screenshotDir);
    console.log('artifacts', artifactsDir);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
