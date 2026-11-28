// Estado de la app, cálculos y persistencia.
import * as db from './db.js';
import { DEFAULT_CATEGORIES } from './icons.js';
import { setFormat, defaultFormat, guessCurrency, round } from './currency.js';
import { todayISO, occurrence, addDays, monthKey, startOfMonth, addMonths } from './dates.js';
import { blobToDataURL, dataURLToBlob } from './files.js';

export const S = { tx: [], cats: [], rems: [], settings: null, catMap: new Map() };

const FORMAT_KEYS = ['currency', 'symbol', 'symbolPos', 'space', 'decimalSep', 'groupSep', 'decimals'];

function defaultSettings() {
  return {
    id: 'settings', ...defaultFormat(guessCurrency()),
    weekStart: 1, theme: 'auto', pin: null, lockAfter: 0,
    initialBalance: 0, lastBackup: null, onboarded: false, hideInstallHint: false
  };
}

export async function load() {
  const [tx, cats, rems, meta] = await Promise.all([db.getAll('tx'), db.getAll('cats'), db.getAll('rem'), db.get('meta', 'settings')]);
  S.settings = { ...defaultSettings(), ...(meta || {}) };
  S.tx = tx || []; S.cats = cats || []; S.rems = rems || [];
  if (!S.cats.length) await seedCategories();
  indexCats(); sortTx(); applyFormat();
}

function applyFormat() {
  const f = {};
  FORMAT_KEYS.forEach(k => { f[k] = S.settings[k]; });
  setFormat(f);
}

export async function saveSettings(patch) {
  S.settings = { ...S.settings, ...patch };
  await db.put('meta', S.settings);
  applyFormat();
}

async function seedCategories() {
  S.cats = DEFAULT_CATEGORIES.map(([type, name, icon, color], i) => ({ id: db.uid(), type, name, icon, color, order: i }));
  await db.putMany('cats', S.cats);
}

function indexCats() {
  S.cats.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));
  S.catMap = new Map(S.cats.map(c => [c.id, c]));
}

function sortTx() {
  S.tx.sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
}

export const FALLBACK_CAT = { id: '', name: 'Sin categoría', icon: 'dots', color: '#78716c' };
export function cat(id) { return S.catMap.get(id) || FALLBACK_CAT; }
export function catsOf(type) { return S.cats.filter(c => c.type === type); }

/* ---------- Movimientos ---------- */

export async function saveTx(t) {
  const now = Date.now();
  const rec = { photos: [], note: '', ...t, amount: round(Math.abs(t.amount), 8), updated: now };
  if (!rec.id) { rec.id = db.uid(); rec.created = now; }
  await db.put('tx', rec);
  const i = S.tx.findIndex(x => x.id === rec.id);
  if (i >= 0) S.tx[i] = rec; else S.tx.push(rec);
  sortTx();
  return rec;
}

export async function deleteTx(id) {
  const t = S.tx.find(x => x.id === id);
  if (!t) return null;
  await db.del('tx', id);
  S.tx = S.tx.filter(x => x.id !== id);
  return t;
}

export async function purgePhotos(ids) { for (const id of ids || []) await db.del('photos', id); }

export async function savePhoto(blob) {
  const rec = { id: db.uid(), blob, created: Date.now() };
  await db.put('photos', rec);
  return rec.id;
}
export async function getPhoto(id) { const r = await db.get('photos', id); return r ? r.blob : null; }

export function txBetween(from, to) { return S.tx.filter(t => t.date >= from && t.date <= to); }

export function totals(list) {
  let inc = 0, exp = 0;
  for (const t of list) { if (t.type === 'income') inc += t.amount; else exp += t.amount; }
  return { inc, exp, net: inc - exp };
}

export function balanceTotal(upTo = null) {
  const list = upTo ? S.tx.filter(t => t.date <= upTo) : S.tx;
  return (Number(S.settings.initialBalance) || 0) + totals(list).net;
}

export function byDay(from, to) {
  const map = new Map();
  for (const t of txBetween(from, to)) {
    const d = map.get(t.date) || { inc: 0, exp: 0 };
    if (t.type === 'income') d.inc += t.amount; else d.exp += t.amount;
    map.set(t.date, d);
  }
  return map;
}

export function byCategory(from, to, type) {
  const map = new Map();
  for (const t of txBetween(from, to)) {
    if (t.type !== type) continue;
    const e = map.get(t.catId) || { cat: cat(t.catId), value: 0, count: 0 };
    e.value += t.amount; e.count++;
    map.set(t.catId, e);
  }
  return [...map.values()].sort((a, b) => b.value - a.value);
}

// Serie temporal por día o por mes.
export function series(from, to, unit) {
  const out = [];
  if (unit === 'day') {
    const map = byDay(from, to);
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const v = map.get(d) || { inc: 0, exp: 0 };
      out.push({ key: d, inc: v.inc, exp: v.exp });
    }
  } else {
    const map = new Map();
    for (const t of txBetween(from, to)) {
      const k = monthKey(t.date);
      const v = map.get(k) || { inc: 0, exp: 0 };
      if (t.type === 'income') v.inc += t.amount; else v.exp += t.amount;
      map.set(k, v);
    }
    for (let m = startOfMonth(from); m <= to; m = addMonths(m, 1)) {
      const v = map.get(monthKey(m)) || { inc: 0, exp: 0 };
      out.push({ key: monthKey(m), inc: v.inc, exp: v.exp });
    }
  }
  return out;
}

/* ---------- Categorías ---------- */

export async function saveCat(c) {
  const rec = { ...c };
  if (!rec.id) { rec.id = db.uid(); rec.order = Math.max(0, ...S.cats.map(x => x.order || 0)) + 1; }
  await db.put('cats', rec);
  const i = S.cats.findIndex(x => x.id === rec.id);
  if (i >= 0) S.cats[i] = rec; else S.cats.push(rec);
  indexCats();
  return rec;
}

export function catUsage(id) {
  return S.tx.filter(t => t.catId === id).length + S.rems.filter(r => r.catId === id).length;
}

// Elimina la categoría; sus movimientos pasan a moveTo.
export async function deleteCat(id, moveTo) {
  const moved = S.tx.filter(t => t.catId === id).map(t => ({ ...t, catId: moveTo }));
  const remMoved = S.rems.filter(r => r.catId === id).map(r => ({ ...r, catId: moveTo }));
  if (moved.length) await db.putMany('tx', moved);
  if (remMoved.length) await db.putMany('rem', remMoved);
  moved.forEach(m => { const i = S.tx.findIndex(x => x.id === m.id); S.tx[i] = m; });
  remMoved.forEach(m => { const i = S.rems.findIndex(x => x.id === m.id); S.rems[i] = m; });
  await db.del('cats', id);
  S.cats = S.cats.filter(c => c.id !== id);
  indexCats();
}

export async function moveCat(id, dir) {
  const c = S.catMap.get(id); if (!c) return;
  const list = catsOf(c.type);
  const i = list.findIndex(x => x.id === id), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((x, k) => { x.order = k; });
  await db.putMany('cats', list);
  indexCats();
}

/* ---------- Recordatorios y pagos recurrentes ---------- */

export function nextDate(r) { return occurrence(r.start, r.freq, r.interval, r.k || 0); }

export async function saveRem(r) {
  const rec = { active: true, auto: false, interval: 1, k: 0, note: '', ...r };
  if (!rec.id) rec.id = db.uid();
  await db.put('rem', rec);
  const i = S.rems.findIndex(x => x.id === rec.id);
  if (i >= 0) S.rems[i] = rec; else S.rems.push(rec);
  return rec;
}

export async function deleteRem(id) { await db.del('rem', id); S.rems = S.rems.filter(r => r.id !== id); }

// Registra automáticamente los recurrentes vencidos marcados como "automático".
export async function processAutoReminders() {
  const today = todayISO();
  let created = 0;
  for (const r of S.rems) {
    if (!r.active || !r.auto) continue;
    let guard = 0;
    while (nextDate(r) <= today && guard++ < 400) {
      await saveTx({ type: r.type, amount: r.amount, catId: r.catId, date: nextDate(r), note: r.title + (r.note ? ' · ' + r.note : ''), remId: r.id });
      r.k = (r.k || 0) + 1;
      created++;
    }
    if (guard) await db.put('rem', r);
  }
  return created;
}

export function pendingReminders() {
  const today = todayISO();
  const out = [];
  for (const r of S.rems) {
    if (!r.active || r.auto) continue;
    const d = nextDate(r);
    if (d > today) continue;
    let extra = 0;
    while (extra < 99 && occurrence(r.start, r.freq, r.interval, (r.k || 0) + extra + 1) <= today) extra++;
    out.push({ rem: r, date: d, extra });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function upcomingReminders(days = 7) {
  const today = todayISO(), limit = addDays(today, days);
  return S.rems
    .filter(r => r.active)
    .map(r => ({ rem: r, date: nextDate(r) }))
    .filter(x => x.date > today && x.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function registerOccurrence(r, register = true) {
  const date = nextDate(r);
  let tx = null;
  if (register) tx = await saveTx({ type: r.type, amount: r.amount, catId: r.catId, date, note: r.title + (r.note ? ' · ' + r.note : ''), remId: r.id });
  r.k = (r.k || 0) + 1;
  await db.put('rem', r);
  return tx;
}

/* ---------- Respaldo ---------- */

export async function exportBackup(includePhotos) {
  const photos = [];
  if (includePhotos) {
    const ids = new Set(S.tx.flatMap(t => t.photos || []));
    for (const id of ids) {
      const b = await getPhoto(id);
      if (b) photos.push({ id, data: await blobToDataURL(b) });
    }
  }
  const { pin, ...settings } = S.settings;
  return {
    app: 'control-gastos', format: 1, exported: new Date().toISOString(),
    settings, categories: S.cats, transactions: S.tx, reminders: S.rems, photos
  };
}

export function validateBackup(o) {
  if (!o || o.app !== 'control-gastos' || !Array.isArray(o.transactions) || !Array.isArray(o.categories)) {
    throw new Error('El archivo no es un respaldo de Control de Gastos.');
  }
  const okTx = o.transactions.every(t => t && typeof t.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number.isFinite(Number(t.amount)) && (t.type === 'income' || t.type === 'expense'));
  if (!okTx) throw new Error('El respaldo tiene movimientos dañados.');
  return { tx: o.transactions.length, cats: o.categories.length, rems: (o.reminders || []).length, photos: (o.photos || []).length };
}

export async function importBackup(o) {
  validateBackup(o);
  const keep = { pin: S.settings.pin, lockAfter: S.settings.lockAfter };
  await db.clearAll();
  const settings = { ...defaultSettings(), ...(o.settings || {}), ...keep, id: 'settings', onboarded: true };
  await db.put('meta', settings);
  await db.putMany('cats', o.categories);
  await db.putMany('tx', o.transactions.map(t => ({ ...t, amount: Number(t.amount) })));
  await db.putMany('rem', o.reminders || []);
  for (const p of o.photos || []) {
    if (typeof p.data === 'string' && p.data.startsWith('data:image/')) {
      await db.put('photos', { id: p.id, blob: await dataURLToBlob(p.data), created: Date.now() });
    }
  }
  await load();
}

export async function resetAll() {
  await db.clearAll();
  S.tx = []; S.rems = []; S.cats = [];
  S.settings = defaultSettings();
  await db.put('meta', S.settings);
  await seedCategories();
  indexCats(); applyFormat();
}

/* ---------- Datos de ejemplo ---------- */

export async function seedSample() {
  const byName = n => S.cats.find(c => c.name === n)?.id;
  const today = todayISO();
  const list = [];
  const add = (monthsAgo, day, type, catName, amount, note = '') => {
    const base = addMonths(startOfMonth(today), -monthsAgo);
    const d = base.slice(0, 8) + String(day).padStart(2, '0');
    if (d > today) return;
    list.push({ type, catId: byName(catName), amount, date: d, note });
  };
  for (const m of [0, 1, 2]) {
    add(m, 1, 'income', 'Salario', 18500, 'Quincena');
    add(m, 15, 'income', 'Salario', 18500, 'Quincena');
    add(m, 2, 'expense', 'Casa y renta', 7500, 'Renta');
    add(m, 3, 'expense', 'Supermercado', 1840 + m * 120, 'Despensa semanal');
    add(m, 10, 'expense', 'Supermercado', 1320, 'Despensa');
    add(m, 17, 'expense', 'Supermercado', 1610);
    add(m, 24, 'expense', 'Supermercado', 1275);
    add(m, 5, 'expense', 'Servicios', 640, 'Luz');
    add(m, 6, 'expense', 'Internet y teléfono', 599, 'Internet');
    add(m, 8, 'expense', 'Comida', 285, 'Tacos con amigos');
    add(m, 12, 'expense', 'Comida', 420, 'Cena');
    add(m, 19, 'expense', 'Comida', 165, 'Café y pan');
    add(m, 9, 'expense', 'Auto y gasolina', 900, 'Gasolina');
    add(m, 22, 'expense', 'Auto y gasolina', 850, 'Gasolina');
    add(m, 14, 'expense', 'Entretenimiento', 349, 'Cine');
    add(m, 20, 'expense', 'Salud', 520 - m * 80, 'Farmacia');
    add(m, 26, 'expense', 'Ropa', 990 + m * 210);
    add(m, 27, 'income', 'Negocio', 2400 - m * 300, 'Venta en línea');
  }
  for (const t of list) await saveTx(t);
  await saveRem({ type: 'expense', title: 'Renta', amount: 7500, catId: byName('Casa y renta'), freq: 'monthly', interval: 1, start: addMonths(startOfMonth(today), 1).slice(0, 8) + '02', auto: false });
  await saveRem({ type: 'expense', title: 'Internet', amount: 599, catId: byName('Internet y teléfono'), freq: 'monthly', interval: 1, start: addMonths(startOfMonth(today), 1).slice(0, 8) + '06', auto: true });
}
