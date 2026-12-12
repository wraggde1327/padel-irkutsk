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

function isIos() {
  const ua = globalThis.navigator?.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (globalThis.navigator?.platform === 'MacIntel' && globalThis.navigator?.maxTouchPoints > 1);
}

export function downloadJson(filename, data) {
  const json = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  if (isIos()) {
    const reader = new FileReader();
    reader.onloadend = () => {
      a.href = String(reader.result || '');
      a.click();
      a.remove();
    };
    reader.readAsDataURL(blob);
    return;
  }
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}
