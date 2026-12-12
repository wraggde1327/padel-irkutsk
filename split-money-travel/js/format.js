import { ru } from './i18n.js';

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

export function parseIsoDate(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function ymdLocal(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDayMonth(date) {
  const d = date instanceof Date ? date : parseIsoDate(date);
  if (!d) return '';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function formatDateRange(start, end) {
  const a = parseIsoDate(start);
  const b = parseIsoDate(end);
  if (!a && !b) return '';
  if (a && !b) return formatDayMonth(a);
  if (!a && b) return formatDayMonth(b);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    if (a.getDate() === b.getDate()) return formatDayMonth(a);
    return `${a.getDate()}–${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`;
  }
  return `${formatDayMonth(a)} — ${formatDayMonth(b)}`;
}

export function ruPeople(n) {
  const v = Math.abs(Number(n)) % 100;
  const d = v % 10;
  if (v > 10 && v < 20) return `${n} участников`;
  if (d === 1) return `${n} участник`;
  if (d >= 2 && d <= 4) return `${n} участника`;
  return `${n} участников`;
}

export function ruTransfers(n) {
  const v = Math.abs(Number(n)) % 100;
  const d = v % 10;
  if (v > 10 && v < 20) return `${n} переводов`;
  if (d === 1) return `${n} перевод`;
  if (d >= 2 && d <= 4) return `${n} перевода`;
  return `${n} переводов`;
}

export function headerDateLabel(iso, now = new Date()) {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = ymdLocal(now);
  const yest = ymdLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const key = ymdLocal(d);
  const day = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`.toUpperCase();
  if (key === today) return `${ru.today.toUpperCase()}, ${day}`;
  if (key === yest) return `${ru.yesterday.toUpperCase()}, ${day}`;
  return day;
}

export function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0].slice(0, 1) + parts[1].slice(0, 1)).toUpperCase();
}

export function joinNames(names) {
  const list = (names || []).filter(Boolean);
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} + ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} и ${list[list.length - 1]}`;
}

export function memberById(trip, id) {
  return (trip?.members || []).find((m) => m.id === id) || null;
}

export function memberName(trip, id) {
  return memberById(trip, id)?.name || id;
}

export function linkForMember(trip, memberId) {
  return (trip?.links || []).find((link) => (link.memberIds || []).includes(memberId)) || null;
}

export function pairPartnerName(trip, memberId) {
  const link = linkForMember(trip, memberId);
  if (!link) return '';
  const other = (link.memberIds || []).filter((id) => id !== memberId);
  return other.map((id) => memberName(trip, id)).join(', ');
}
