/** Экспорт и импорт поездок. Без бэкенда, без тихой перезаписи. */

export const BACKUP_APP = 'split-money-travel';

export function ymd(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function exportFileName(label, now = new Date()) {
  const slug =
    String(label || 'poezdki')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\p{L}\p{N}-]+/gu, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'poezdki';
  return `split-money-${slug}-${ymd(now)}.json`;
}

export function buildExportPayload(trips, now = new Date()) {
  return {
    app: BACKUP_APP,
    version: 1,
    exportedAt: now.toISOString(),
    trips: Array.isArray(trips) ? trips : [],
  };
}

export function stringifyExport(data) {
  return typeof data === 'string' ? data : JSON.stringify(data, null, 2);
}

/** Синхронно: жест пользователя не теряется до navigator.share. */
export function buildExportFile(filename, data) {
  const json = stringifyExport(data);
  const type = 'application/json';
  if (typeof File === 'function') {
    return new File([json], filename, { type });
  }
  const blob = new Blob([json], { type });
  blob.name = filename;
  return blob;
}

export function isIosUserAgent(nav = globalThis.navigator) {
  const ua = nav?.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (nav?.platform === 'MacIntel' && Number(nav?.maxTouchPoints) > 1);
}

export function isStandaloneDisplay(win = globalThis) {
  try {
    return Boolean(win.navigator?.standalone) ||
      Boolean(win.matchMedia?.('(display-mode: standalone)')?.matches) ||
      Boolean(win.matchMedia?.('(display-mode: fullscreen)')?.matches);
  } catch {
    return false;
  }
}

export function canShareFiles(nav, file) {
  if (!nav || typeof nav.canShare !== 'function' || typeof nav.share !== 'function' || !file) return false;
  try {
    return Boolean(nav.canShare({ files: [file] }));
  } catch {
    return false;
  }
}

export function isShareAbort(err) {
  if (!err) return false;
  return err.name === 'AbortError';
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseImportJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Файл не JSON.');
  }
  if (!isPlainObject(data) && !Array.isArray(data)) {
    throw new Error('Неверный файл поездки.');
  }
  if (isPlainObject(data) && data.app && data.app !== BACKUP_APP) {
    throw new Error('Это не файл Split Money Travel.');
  }
  let list = [];
  if (Array.isArray(data)) list = data;
  else if (Array.isArray(data.trips)) list = data.trips;
  else if (isPlainObject(data.trip)) list = [data.trip];
  else if (isPlainObject(data) && (Array.isArray(data.members) || Array.isArray(data.operations))) {
    list = [data];
  }
  if (!list.length) throw new Error('В файле нет поездок.');
  const trips = list.filter(isPlainObject);
  if (!trips.length) throw new Error('В файле нет поездок.');
  for (const item of trips) {
    if (item.members != null && !Array.isArray(item.members)) {
      throw new Error('В файле повреждён список участников.');
    }
    if (item.operations != null && !Array.isArray(item.operations)) {
      throw new Error('В файле повреждена история операций.');
    }
    if (item.links != null && !Array.isArray(item.links)) {
      throw new Error('В файле повреждены связи участников.');
    }
  }
  return trips;
}

export function triggerAnchorDownload(doc, filename, json) {
  if (!doc?.createElement) return false;
  const blob = new Blob([json], { type: 'application/json' });
  const a = doc.createElement('a');
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  const url = URL.createObjectURL(blob);
  a.href = url;
  doc.body?.appendChild(a);
  a.click();
  globalThis.setTimeout?.(() => {
    a.remove?.();
    URL.revokeObjectURL(url);
  }, 1500);
  return true;
}

/**
 * Экспорт из жеста пользователя.
 * iOS / standalone: Web Share с файлом; если нельзя — копия текста, не только a[download].
 * AbortError (закрыли «Поделиться») — не ошибка.
 */
export async function exportBackup(filename, data, env = {}) {
  const nav = env.navigator ?? globalThis.navigator;
  const doc = env.document ?? globalThis.document;
  const json = stringifyExport(data);
  const file = buildExportFile(filename, json);

  if (canShareFiles(nav, file)) {
    try {
      const shared = nav.share({ files: [file], title: filename });
      await shared;
      return { method: 'share', filename, json };
    } catch (err) {
      if (isShareAbort(err)) return { method: 'share-cancel', filename, json };
    }
  }

  const ios = env.isIos ?? isIosUserAgent(nav);
  const standalone = env.standalone ?? isStandaloneDisplay(env.window ?? globalThis);
  if (!ios && !standalone) {
    triggerAnchorDownload(doc, filename, json);
    return { method: 'download', filename, json };
  }

  return { method: 'copy', filename, json };
}
