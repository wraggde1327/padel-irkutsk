import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BACKUP_APP,
  buildExportFile,
  buildExportPayload,
  canShareFiles,
  exportBackup,
  exportFileName,
  isShareAbort,
  stringifyExport,
} from '../js/backup.js';

test('buildExportFile is sync File with JSON text', async () => {
  const payload = buildExportPayload([{ name: 'Пхукет' }], new Date('2026-12-13T03:00:00Z'));
  const name = exportFileName('Пхукет', new Date('2026-12-13T03:00:00Z'));
  const file = buildExportFile(name, payload);
  assert.equal(file.name, name);
  assert.match(file.type, /json/);
  const text = await file.text();
  assert.equal(text, stringifyExport(payload));
  assert.match(text, new RegExp(`"app": "${BACKUP_APP}"`));
  assert.match(text, /Пхукет/);
});

test('canShareFiles requires canShare({ files })', () => {
  const file = buildExportFile('a.json', { app: BACKUP_APP, trips: [] });
  assert.equal(canShareFiles(undefined, file), false);
  assert.equal(canShareFiles({ share() {} }, file), false);
  assert.equal(
    canShareFiles(
      {
        canShare: () => true,
        share() {},
      },
      file,
    ),
    true,
  );
  assert.equal(
    canShareFiles(
      {
        canShare: () => false,
        share() {},
      },
      file,
    ),
    false,
  );
  assert.equal(
    canShareFiles(
      {
        canShare: () => {
          throw new Error('no files');
        },
        share() {},
      },
      file,
    ),
    false,
  );
});

test('isShareAbort only AbortError', () => {
  assert.equal(isShareAbort({ name: 'AbortError' }), true);
  assert.equal(isShareAbort({ name: 'NotAllowedError' }), false);
  assert.equal(isShareAbort(null), false);
});

function fakeDoc() {
  const clicks = [];
  return {
    clicks,
    createElement() {
      const el = {
        download: '',
        rel: '',
        href: '',
        style: {},
        click() {
          clicks.push({ href: el.href, download: el.download });
        },
        remove() {},
      };
      return el;
    },
    body: { appendChild() {} },
  };
}

test('exportBackup without share downloads on desktop', async () => {
  const doc = fakeDoc();
  const result = await exportBackup('x.json', { hello: 1 }, { navigator: {}, document: doc, isIos: false, standalone: false });
  assert.equal(result.method, 'download');
  assert.equal(doc.clicks.length, 1);
  assert.equal(doc.clicks[0].download, 'x.json');
});

test('exportBackup without share on iOS returns copy, no download', async () => {
  const doc = fakeDoc();
  const result = await exportBackup('x.json', { hello: 1 }, {
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    document: doc,
    isIos: true,
    standalone: true,
  });
  assert.equal(result.method, 'copy');
  assert.match(result.json, /hello/);
  assert.equal(doc.clicks.length, 0);
});

test('exportBackup uses share from the click path', async () => {
  const fileSeen = [];
  const nav = {
    canShare: ({ files }) => files?.length === 1,
    share: async (payload) => {
      fileSeen.push(payload);
    },
  };
  const doc = fakeDoc();
  const result = await exportBackup('x.json', { a: 1 }, { navigator: nav, document: doc, isIos: true, standalone: true });
  assert.equal(result.method, 'share');
  assert.equal(fileSeen.length, 1);
  assert.equal(fileSeen[0].files[0].name, 'x.json');
  assert.equal(doc.clicks.length, 0);
});

test('exportBackup AbortError is not a failure', async () => {
  const nav = {
    canShare: () => true,
    share: async () => {
      const err = new Error('Share canceled');
      err.name = 'AbortError';
      throw err;
    },
  };
  const doc = fakeDoc();
  const result = await exportBackup('x.json', { a: 1 }, { navigator: nav, document: doc, isIos: true, standalone: true });
  assert.equal(result.method, 'share-cancel');
  assert.equal(doc.clicks.length, 0);
});

test('exportBackup share failure falls back to copy on iOS', async () => {
  const nav = {
    canShare: () => true,
    share: async () => {
      throw new Error('boom');
    },
  };
  const doc = fakeDoc();
  const result = await exportBackup('x.json', { a: 1 }, { navigator: nav, document: doc, isIos: true, standalone: true });
  assert.equal(result.method, 'copy');
  assert.equal(doc.clicks.length, 0);
});
