import type { SoundRow } from './types';

const DASH = '—';

export function fmt(value: number | null | undefined, digits = 1): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DASH;
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInt(value: number | null | undefined): string {
  return fmt(value, 0);
}

export function fmtSigned(value: number | null | undefined, digits = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DASH;
  const sign = value > 0 ? '+' : '';
  return `${sign}${fmt(value, digits)}`;
}

export function parseDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = value.trim();
  if (!text) return null;
  // Horodatage PC sans fuseau (« 2026-12-16 21:47:08 ») : interprété en heure locale.
  const ts = Date.parse(text.includes(' ') ? text.replace(' ', 'T') : text);
  return Number.isFinite(ts) ? ts : null;
}

/** Date locale jj/mm/aaaa. */
export function formatDate(value: string | number | null | undefined): string {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return DASH;
  return new Date(ts).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Date et heure locales : « 16/12/2026 à 21:47:08 ». */
export function formatDateTimeFull(value: string | number | null | undefined): string {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return DASH;
  return `${formatDate(ts)} à ${formatClock(ts)}`;
}

/** Écart en jours calendaires avec aujourd'hui (0 = aujourd'hui, 1 = hier). */
export function calendarDayOffset(
  value: string | number | null | undefined,
  now = Date.now(),
): number | null {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return null;
  const then = new Date(ts);
  then.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((today.getTime() - then.getTime()) / 86_400_000);
}

/** Libellé par rapport à aujourd'hui : « Aujourd'hui », « Hier », « Il y a 3 jours »… */
export function relativeDayLabel(
  value: string | number | null | undefined,
  now = Date.now(),
): string {
  const days = calendarDayOffset(value, now);
  if (days === null) return DASH;
  if (days === 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days === 2) return 'Avant-hier';
  if (days > 2) return `Il y a ${days} jours`;
  const future = Math.abs(days);
  return `Dans ${future} jour${future > 1 ? 's' : ''}`;
}

/** Libellé court par rapport à aujourd'hui : « Aujourd'hui », « Hier », « Il y a 3 j ». */
export function shortDayLabel(
  value: string | number | null | undefined,
  now = Date.now(),
): string {
  const days = calendarDayOffset(value, now);
  if (days === null) return DASH;
  if (days === 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days === 2) return 'Avant-hier';
  if (days > 2) return `Il y a ${days} j`;
  return `Dans ${Math.abs(days)} j`;
}

/** Jour relatif + heure : « Hier 21:47:08 ». */
export function formatRelativeDayClock(
  value: string | number | null | undefined,
  now = Date.now(),
): string {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return DASH;
  return `${shortDayLabel(ts, now)} ${formatClock(ts)}`;
}

/** Horodatage ISO ou ms → HH:MM:SS (heure locale du navigateur). */
export function formatClock(value: string | number | null | undefined): string {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return DASH;
  return new Date(ts).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateTime(value: string | number | null | undefined): string {
  const ts = typeof value === 'number' ? value : parseDate(value);
  if (ts === null) return DASH;
  return new Date(ts).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Durée lisible à partir de secondes (ex. « 3 s », « 2 min 05 s », « 1 h 12 min »). */
export function formatAge(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return DASH;
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  if (m < 60) return `${m} min ${String(rest).padStart(2, '0')} s`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Durée lisible à partir de minutes (ex. « 1 h 12 min »). */
export function formatMinutes(min: number | null | undefined): string {
  if (typeof min !== 'number' || !Number.isFinite(min)) return DASH;
  const total = Math.max(0, Math.round(min));
  if (total < 60) return `${total} min`;
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  if (days > 0) return `${days} j ${hours} h`;
  return minutes > 0 ? `${hours} h ${String(minutes).padStart(2, '0')} min` : `${hours} h`;
}

/** Horodatage d'une mesure acoustique : cree_le si présent, sinon date + heure. */
export function soundTimestamp(row: SoundRow | null | undefined): number | null {
  if (!row) return null;
  const fromCreated = parseDate(row.cree_le);
  if (fromCreated !== null) return fromCreated;
  if (row.date && row.heure) {
    const ts = Date.parse(`${row.date}T${row.heure}`);
    return Number.isFinite(ts) ? ts : null;
  }
  return null;
}

/** Libellé d'axe pour une mesure acoustique. */
export function soundLabel(row: SoundRow): string {
  const ts = soundTimestamp(row);
  if (ts !== null) return formatClock(ts);
  return row.heure ?? DASH;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
