// Almacenamiento local con IndexedDB (con respaldo en memoria si no está disponible).
// Stores: tx (movimientos), cats (categorías), rem (recordatorios), photos (Blobs), meta (ajustes),
// outbox (cambios pendientes de subir a la nube).

const DB_NAME = 'control-gastos';
const DB_VERSION = 2;
const STORES = ['tx', 'cats', 'rem', 'photos', 'meta', 'outbox'];

let dbPromise = null;
const memory = Object.fromEntries(STORES.map(s => [s, new Map()]));
let useMemory = false;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      useMemory = true; resolve(null); return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { useMemory = true; resolve(null); };
    req.onblocked = () => { useMemory = true; resolve(null); };
  });
  return dbPromise;
}

function wrap(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

async function store(name, mode = 'readonly') {
  const db = await open();
  if (!db || useMemory) return null;
  return db.transaction(name, mode).objectStore(name);
}

export async function getAll(name) {
  const s = await store(name);
  if (!s) return [...memory[name].values()];
  return wrap(s.getAll());
}

export async function get(name, id) {
  const s = await store(name);
  if (!s) return memory[name].get(id);
  return wrap(s.get(id));
}

export async function put(name, value) {
  const s = await store(name, 'readwrite');
  if (!s) { memory[name].set(value.id, value); return value; }
  await wrap(s.put(value));
  return value;
}

export async function putMany(name, values) {
  const db = await open();
  if (!db || useMemory) { values.forEach(v => memory[name].set(v.id, v)); return; }
  await new Promise((res, rej) => {
    const t = db.transaction(name, 'readwrite');
    const s = t.objectStore(name);
    values.forEach(v => s.put(v));
    t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}

// Reemplaza todo el contenido de un store (copia local de lo que hay en la nube).
export async function replaceAll(name, values) {
  const db = await open();
  if (!db || useMemory) { memory[name].clear(); values.forEach(v => memory[name].set(v.id, v)); return; }
  await new Promise((res, rej) => {
    const t = db.transaction(name, 'readwrite');
    const s = t.objectStore(name);
    s.clear();
    values.forEach(v => s.put(v));
    t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}

export async function del(name, id) {
  const s = await store(name, 'readwrite');
  if (!s) { memory[name].delete(id); return; }
  await wrap(s.delete(id));
}

export async function clearAll() {
  const db = await open();
  if (!db || useMemory) { STORES.forEach(s => memory[s].clear()); return; }
  await new Promise((res, rej) => {
    const t = db.transaction(STORES, 'readwrite');
    STORES.forEach(s => t.objectStore(s).clear());
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
}

export function isPersistent() { return !useMemory; }

// Pide al navegador que no borre los datos automáticamente.
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch (e) { /* sin soporte */ }
  return false;
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
