import { TIMEZONE } from '../config.js';

const dtf = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const pad = (n) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" no fuso de Brasília. */
export const dayKey = (d = new Date()) => dtf.format(d);

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Segunda-feira da semana de `key`. */
export function weekStart(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return addDays(key, -((dow + 6) % 7));
}

export const monthStart = (key) => `${key.slice(0, 8)}01`;

/** "01:23:45" (cronômetro). */
export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

/** "3h12" / "42 min" / "35 s" (resultados). */
export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h${pad(m)}`;
  if (m > 0) return `${m} min`;
  return `${sec} s`;
}

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const fmtNum = (n) => new Intl.NumberFormat('pt-BR').format(n ?? 0);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
