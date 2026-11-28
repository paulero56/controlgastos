// Utilidades de fechas. Las fechas se guardan como texto 'AAAA-MM-DD' en hora local.

const pad = n => String(n).padStart(2, '0');

export function toISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function fromISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
export function todayISO() { return toISO(new Date()); }

export function addDays(iso, n) { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }

function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }

// Suma meses respetando el fin de mes (31 ene + 1 mes = 28/29 feb).
export function addMonths(iso, n, anchorDay) {
  const d = fromISO(iso);
  const day = anchorDay || d.getDate();
  const total = d.getMonth() + n;
  const y = d.getFullYear() + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return toISO(new Date(y, m, Math.min(day, daysInMonth(y, m)), 12));
}

export function monthKey(iso) { return iso.slice(0, 7); }
export function startOfMonth(iso) { return iso.slice(0, 8) + '01'; }
export function endOfMonth(iso) { const d = fromISO(iso); return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); }

export function startOfWeek(iso, weekStart) {
  const d = fromISO(iso);
  const diff = (d.getDay() - weekStart + 7) % 7;
  return addDays(iso, -diff);
}

// Cuadrícula del mes: semanas completas de 7 días.
export function monthGrid(iso, weekStart) {
  const first = startOfMonth(iso);
  const last = endOfMonth(iso);
  let cur = startOfWeek(first, weekStart);
  const weeks = [];
  while (cur <= last) {
    const week = [];
    for (let i = 0; i < 7; i++) { week.push(cur); cur = addDays(cur, 1); }
    weeks.push(week);
  }
  return weeks;
}

const fmtCache = {};
function f(opts) {
  const k = JSON.stringify(opts);
  if (!fmtCache[k]) fmtCache[k] = new Intl.DateTimeFormat('es', opts);
  return fmtCache[k];
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function monthLabel(iso) { return cap(f({ month: 'long', year: 'numeric' }).format(fromISO(iso))).replace(' de ', ' '); }
export function monthShort(iso) { return cap(f({ month: 'short' }).format(fromISO(iso)).replace('.', '')); }
export function shortDate(iso) { return f({ day: 'numeric', month: 'short' }).format(fromISO(iso)).replace('.', ''); }
export function longDate(iso) { return cap(f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(fromISO(iso))); }

export function weekdayNames(weekStart) {
  const base = fromISO('2023-01-01'); // domingo
  const names = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(base); d.setDate(base.getDate() + ((weekStart + i) % 7));
    names.push(cap(f({ weekday: 'short' }).format(d).replace('.', '')).slice(0, 3));
  }
  return names;
}

export function dayLabel(iso) {
  const t = todayISO();
  if (iso === t) return 'Hoy';
  if (iso === addDays(t, -1)) return 'Ayer';
  if (iso === addDays(t, 1)) return 'Mañana';
  const sameYear = iso.slice(0, 4) === t.slice(0, 4);
  return cap(f(sameYear ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(fromISO(iso)).replace('.', ''));
}

// Fecha de la ocurrencia k (0, 1, 2…) de una regla de repetición.
export function occurrence(startISO, freq, interval, k) {
  const step = (interval || 1) * k;
  switch (freq) {
    case 'daily': return addDays(startISO, step);
    case 'weekly': return addDays(startISO, step * 7);
    case 'monthly': return addMonths(startISO, step, fromISO(startISO).getDate());
    case 'yearly': return addMonths(startISO, step * 12, fromISO(startISO).getDate());
    default: return startISO;
  }
}

export const FREQ_LABEL = { daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual', yearly: 'Anual' };
export function freqText(freq, interval) {
  const n = interval || 1;
  if (n === 1) return FREQ_LABEL[freq];
  const unit = { daily: 'días', weekly: 'semanas', monthly: 'meses', yearly: 'años' }[freq];
  return `Cada ${n} ${unit}`;
}
