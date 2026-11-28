// Estado de la app, cálculos, copia local (IndexedDB) y sincronización con Firebase.
//
// Cómo se sincroniza:
// - Todo cambio se guarda primero en el teléfono y se anota en una bandeja de salida (outbox).
// - Con sesión iniciada, la bandeja se envía a Firebase; cada cambio sale de la bandeja cuando
//   el servidor lo confirma. Si no hay internet o se cierra la app, se reenvía al volver.
// - La app escucha gastos/<uid>/{tx,cats,rems,settings} en tiempo real y actualiza la copia local.
import * as db from './db.js';
import * as Cloud from './cloud.js';
import { DEFAULT_CATEGORIES } from './icons.js';
import { setFormat, defaultFormat, guessCurrency, round } from './currency.js';
import { todayISO, occurrence, addDays, monthKey, startOfMonth, addMonths } from './dates.js';
import { blobToDataURL, dataURLToBlob } from './files.js';

export const S = { tx: [], cats: [], rems: [], settings: null, catMap: new Map() };

const FORMAT_KEYS = ['currency', 'symbol', 'symbolPos', 'space', 'decimalSep', 'groupSep', 'decimals'];
// Ajustes que viajan con la cuenta. El PIN, el tema y los avisos son de cada teléfono.
const SHARED_KEYS = [...FORMAT_KEYS, 'weekStart', 'initialBalance', 'onboarded'];
const CLOUD_PATH = { tx: 'tx', cats: 'cats', rem: 'rems' };
const KINDS = ['tx', 'cats', 'rems', 'settings'];

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
const clean = v => JSON.parse(JSON.stringify(v));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function defaultSettings() {
  return {
    id: 'settings', ...defaultFormat(guessCurrency()),
    weekStart: 1, theme: 'auto', pin: null, lockAfter: 0,
    initialBalance: 0, lastBackup: null, onboarded: false, hideInstallHint: false
  };
}

/* ======================= Sincronización ======================= */

const sync = { uid: null, live: false, online: false, unsub: [], out: new Set(), listeners: new Set(), lastT: 0 };

export function onSync(fn) { sync.listeners.add(fn); }
function emit(what) { sync.listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } }); }
export function syncInfo() { return { uid: sync.uid, live: sync.live, online: sync.online, pending: sync.out.size }; }

function nextT() { sync.lastT = Math.max(Date.now() * 1000, sync.lastT + 1); return sync.lastT; }

// Anota cambios en la bandeja de salida y, si hay sesión activa, los envía.
async function queue(entries) {
  if (!sync.uid || !entries.length) return;
  const uid = sync.uid;
  const ops = entries.map(([path, value]) => ({ id: `${uid}|${path}`, uid, path, value: value == null ? null : clean(value), t: nextT() }));
  await db.putMany('outbox', ops);
  ops.forEach(op => sync.out.add(op.id));
  emit('pending');
  if (sync.live) ops.forEach(send);
}

function send(op) {
  Cloud.write(op.uid, op.path, op.value).then(async () => {
    const cur = await db.get('outbox', op.id);
    if (cur && cur.t === op.t) {
      await db.del('outbox', op.id);
      sync.out.delete(op.id);
      emit('pending');
    }
  }).catch(err => emit({ error: err, path: op.path }));
}

async function flushOutbox() {
  const ops = (await db.getAll('outbox')).filter(o => o.uid === sync.uid).sort((a, b) => a.t - b.t);
  ops.forEach(send);
}

function listFrom(val) { return val && typeof val === 'object' ? Object.entries(val).map(([id, o]) => ({ ...o, id })) : []; }
function normTx(t) {
  return { ...t, amount: Number(t.amount) || 0, note: t.note || '', photos: Array.isArray(t.photos) ? t.photos.filter(Boolean) : Object.values(t.photos || {}) };
}
function normRem(r) { return { ...r, amount: Number(r.amount) || 0, k: r.k || 0, interval: r.interval || 1, note: r.note || '' }; }

async function applyRemote(kind, val) {
  if (kind === 'settings') {
    if (val) {
      S.settings = { ...S.settings, ...pick(val, SHARED_KEYS) };
      await db.put('meta', S.settings);
      applyFormat();
    }
  } else if (kind === 'tx') {
    S.tx = listFrom(val).map(normTx); sortTx();
    await db.replaceAll('tx', S.tx);
  } else if (kind === 'cats') {
    S.cats = listFrom(val); indexCats();
    await db.replaceAll('cats', S.cats);
  } else if (kind === 'rems') {
    S.rems = listFrom(val).map(normRem);
    await db.replaceAll('rem', S.rems);
  }
  emit(kind);
}

// Lo que hay en el teléfono, listo para subir.
async function localEntries({ catRemap = null, onlyUsedCats = false } = {}) {
  const entries = [];
  const used = new Set([...S.tx.map(t => t.catId), ...S.rems.map(r => r.catId)]);
  for (const c of S.cats) {
    if (catRemap && catRemap.get(c.id) !== c.id) continue;
    if (onlyUsedCats && !used.has(c.id)) continue;
    entries.push([`cats/${c.id}`, c]);
  }
  const remap = id => (catRemap && catRemap.get(id)) || id;
  S.tx.forEach(t => entries.push([`tx/${t.id}`, { ...t, catId: remap(t.catId) }]));
  S.rems.forEach(r => entries.push([`rems/${r.id}`, { ...r, catId: remap(r.catId) }]));
  for (const id of new Set(S.tx.flatMap(t => t.photos || []))) {
    const rec = await db.get('photos', id);
    if (rec && rec.blob) entries.push([`photos/${id}`, { data: await blobToDataURL(rec.blob), created: rec.created || Date.now() }]);
  }
  return entries;
}

/**
 * Conecta la cuenta `uid`. confirmMerge(n) se llama si este teléfono tiene datos
 * que no son de esa cuenta y la cuenta ya tiene datos en la nube.
 * Lanza Error('offline') si es la primera vez de la cuenta aquí y no hay conexión.
 */
export async function startCloud(uid, { confirmMerge } = {}) {
  stopCloud();
  if (sync.uid && sync.uid !== uid) await resetLocal();
  if (sync.uid !== uid) {
    let cloud;
    try {
      const vals = await Promise.all(KINDS.map(k => Cloud.read(uid, k)));
      cloud = Object.fromEntries(KINDS.map((k, i) => [k, vals[i]]));
    } catch (e) {
      throw Object.assign(new Error('offline'), { cause: e });
    }
    const cloudEmpty = !cloud.tx && !cloud.cats && !cloud.rems;
    const hasLocal = S.tx.length > 0 || S.rems.length > 0;
    let merged = false;
    sync.uid = uid;
    await db.put('meta', { id: 'sync', uid });
    if (cloudEmpty) {
      await queue([...(await localEntries()), ['settings', pick(S.settings, SHARED_KEYS)]]);
    } else if (hasLocal && confirmMerge && await confirmMerge(S.tx.length)) {
      const byKey = new Map(listFrom(cloud.cats).map(c => [`${c.type}|${norm(c.name)}`, c.id]));
      const remap = new Map(S.cats.map(c => [c.id, byKey.get(`${c.type}|${norm(c.name)}`) || c.id]));
      await queue(await localEntries({ catRemap: remap, onlyUsedCats: true }));
      merged = true;
    }
    if (!cloudEmpty) {
      if (!merged) for (const k of KINDS) await applyRemote(k, cloud[k]);
      else await applyRemote('settings', cloud.settings);
    }
  }
  sync.uid = uid;
  sync.live = true;
  await flushOutbox();
  sync.unsub = KINDS.map(k => Cloud.watch(uid, k, v => applyRemote(k, v), err => emit({ error: err, path: k })));
  sync.unsub.push(Cloud.watchConnection(on => { sync.online = on; emit('connection'); }));
  emit('live');
}

export function stopCloud() {
  sync.unsub.forEach(fn => { try { fn(); } catch (e) { /* ya cerrado */ } });
  sync.unsub = [];
  sync.live = false;
  sync.online = false;
}

// Al cerrar sesión: se borra la copia local para que nadie más la vea en este teléfono.
export async function signOutLocal() {
  stopCloud();
  await resetLocal();
}

async function resetLocal() {
  const theme = S.settings ? S.settings.theme : 'auto';
  await db.clearAll();
  sync.uid = null; sync.out.clear();
  S.tx = []; S.rems = []; S.cats = [];
  S.settings = { ...defaultSettings(), theme };
  await db.put('meta', S.settings);
  await seedCategories();
  indexCats(); applyFormat();
  emit('reset');
}

/* ======================= Carga y ajustes ======================= */

export async function load() {
  const [tx, cats, rems, meta, syncMeta, outbox] = await Promise.all([
    db.getAll('tx'), db.getAll('cats'), db.getAll('rem'), db.get('meta', 'settings'), db.get('meta', 'sync'), db.getAll('outbox')
  ]);
  S.settings = { ...defaultSettings(), ...(meta || {}) };
  S.tx = (tx || []).map(normTx); S.cats = cats || []; S.rems = (rems || []).map(normRem);
  sync.uid = syncMeta ? syncMeta.uid : null;
  sync.out = new Set((outbox || []).filter(o => o.uid === sync.uid).map(o => o.id));
  if (!S.cats.length && !sync.uid) await seedCategories();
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
  if (Object.keys(patch).some(k => SHARED_KEYS.includes(k))) await queue([['settings', pick(S.settings, SHARED_KEYS)]]);
}

async function seedCategories() {
  S.cats = DEFAULT_CATEGORIES.map(([type, name, icon, color], i) => ({ id: db.uid(), type, name, icon, color, order: i }));
  await db.putMany('cats', S.cats);
  await queue(S.cats.map(c => [`cats/${c.id}`, c]));
}

function indexCats() {
  S.cats.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name), 'es'));
  S.catMap = new Map(S.cats.map(c => [c.id, c]));
}

function sortTx() {
  S.tx.sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
}

async function putRec(store, rec) {
  await db.put(store, rec);
  await queue([[`${CLOUD_PATH[store]}/${rec.id}`, rec]]);
}
async function delRec(store, id) {
  await db.del(store, id);
  await queue([[`${CLOUD_PATH[store]}/${id}`, null]]);
}

export const FALLBACK_CAT = { id: '', name: 'Sin categoría', icon: 'dots', color: '#78716c' };
export function cat(id) { return S.catMap.get(id) || FALLBACK_CAT; }
export function catsOf(type) { return S.cats.filter(c => c.type === type); }

/* ======================= Movimientos ======================= */

export async function saveTx(t) {
  const now = Date.now();
  const rec = { photos: [], note: '', ...t, amount: round(Math.abs(t.amount), 8), updated: now };
  if (!rec.id) rec.id = db.uid();
  if (!rec.created) rec.created = now;
  await putRec('tx', rec);
  const i = S.tx.findIndex(x => x.id === rec.id);
  if (i >= 0) S.tx[i] = rec; else S.tx.push(rec);
  sortTx();
  return rec;
}

export async function deleteTx(id) {
  const t = S.tx.find(x => x.id === id);
  if (!t) return null;
  await delRec('tx', id);
  S.tx = S.tx.filter(x => x.id !== id);
  return t;
}

export async function purgePhotos(ids) {
  if (!ids || !ids.length) return;
  for (const id of ids) await db.del('photos', id);
  await queue(ids.map(id => [`photos/${id}`, null]));
}

export async function savePhoto(blob) {
  const rec = { id: db.uid(), blob, created: Date.now() };
  await db.put('photos', rec);
  if (sync.uid) await queue([[`photos/${rec.id}`, { data: await blobToDataURL(blob), created: rec.created }]]);
  return rec.id;
}

// Foto desde el teléfono; si no está (tomada en otro dispositivo), se baja de la nube.
export async function getPhoto(id) {
  const r = await db.get('photos', id);
  if (r) return r.blob;
  if (sync.uid && sync.live) {
    try {
      const v = await Cloud.read(sync.uid, `photos/${id}`);
      if (v && typeof v.data === 'string' && v.data.startsWith('data:image/')) {
        const blob = await dataURLToBlob(v.data);
        await db.put('photos', { id, blob, created: v.created || Date.now() });
        return blob;
      }
    } catch (e) { /* sin conexión */ }
  }
  return null;
}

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

/* ======================= Categorías ======================= */

export async function saveCat(c) {
  const rec = { ...c };
  if (!rec.id) { rec.id = db.uid(); rec.order = Math.max(0, ...S.cats.map(x => x.order || 0)) + 1; }
  await putRec('cats', rec);
  const i = S.cats.findIndex(x => x.id === rec.id);
  if (i >= 0) S.cats[i] = rec; else S.cats.push(rec);
  indexCats();
  return rec;
}

export function catUsage(id) {
  return S.tx.filter(t => t.catId === id).length + S.rems.filter(r => r.catId === id).length;
}

export async function deleteCat(id, moveTo) {
  const moved = S.tx.filter(t => t.catId === id).map(t => ({ ...t, catId: moveTo }));
  const remMoved = S.rems.filter(r => r.catId === id).map(r => ({ ...r, catId: moveTo }));
  if (moved.length) await db.putMany('tx', moved);
  if (remMoved.length) await db.putMany('rem', remMoved);
  moved.forEach(m => { const i = S.tx.findIndex(x => x.id === m.id); S.tx[i] = m; });
  remMoved.forEach(m => { const i = S.rems.findIndex(x => x.id === m.id); S.rems[i] = m; });
  await db.del('cats', id);
  S.cats = S.cats.filter(c => c.id !== id);
  await queue([...moved.map(m => [`tx/${m.id}`, m]), ...remMoved.map(m => [`rems/${m.id}`, m]), [`cats/${id}`, null]]);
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
  await queue(list.map(x => [`cats/${x.id}`, x]));
  indexCats();
}

/* ======================= Recordatorios ======================= */

export function nextDate(r) { return occurrence(r.start, r.freq, r.interval, r.k || 0); }

export async function saveRem(r) {
  const rec = { active: true, auto: false, interval: 1, k: 0, note: '', ...r };
  if (!rec.id) rec.id = db.uid();
  await putRec('rem', rec);
  const i = S.rems.findIndex(x => x.id === rec.id);
  if (i >= 0) S.rems[i] = rec; else S.rems.push(rec);
  return rec;
}

export async function deleteRem(id) { await delRec('rem', id); S.rems = S.rems.filter(r => r.id !== id); }

// El id de cada ocurrencia es fijo (r_<recordatorio>_<n>): si dos teléfonos la registran, no se duplica.
const occId = (r, k) => `r_${r.id}_${k}`;

function occTx(r) {
  return { id: occId(r, r.k || 0), type: r.type, amount: r.amount, catId: r.catId, date: nextDate(r), note: r.title + (r.note ? ' · ' + r.note : ''), remId: r.id };
}

export async function processAutoReminders() {
  const today = todayISO();
  let created = 0;
  for (const r of S.rems) {
    if (!r.active || !r.auto) continue;
    let guard = 0;
    while (nextDate(r) <= today && guard++ < 400) {
      if (!S.tx.some(t => t.id === occId(r, r.k || 0))) { await saveTx(occTx(r)); created++; }
      r.k = (r.k || 0) + 1;
    }
    if (guard) await putRec('rem', r);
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
  let tx = null;
  if (register) tx = await saveTx(occTx(r));
  r.k = (r.k || 0) + 1;
  await putRec('rem', r);
  return tx;
}

/* ======================= Respaldo ======================= */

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

// Reemplaza todo (en el teléfono y, con sesión, en la nube) por el contenido del respaldo.
export async function importBackup(o) {
  validateBackup(o);
  const uid = sync.uid;
  const keep = { pin: S.settings.pin, lockAfter: S.settings.lockAfter, theme: S.settings.theme };
  await db.clearAll();
  if (uid) await db.put('meta', { id: 'sync', uid });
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
  if (uid) await queue([['', null], ...(await localEntries()), ['settings', pick(S.settings, SHARED_KEYS)]]);
}

// Borra todo. Con sesión, también borra los datos de la cuenta en la nube.
export async function resetAll() {
  const uid = sync.uid;
  const theme = S.settings.theme;
  await db.clearAll();
  sync.out.clear();
  S.tx = []; S.rems = []; S.cats = [];
  S.settings = { ...defaultSettings(), theme };
  await db.put('meta', S.settings);
  if (uid) { await db.put('meta', { id: 'sync', uid }); await queue([['', null]]); }
  await seedCategories();
  indexCats(); applyFormat();
}

/* ======================= Datos de ejemplo ======================= */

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
