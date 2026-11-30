import type { WeightRecord } from '../core/types';
import { notify, type Table } from './events';

const tables: Table[] = ['profile','foods','recipes','recipe_batches','meals','calibrations','weight_records','activity_records'];
let pending: Promise<IDBDatabase> | undefined;

export function openStore() {
  if (!pending) pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('fuel-diary', 2);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      pending = undefined;
      reject(new Error('Close older Fuel tabs, then retry the diary upgrade.'));
    };
    request.onupgradeneeded = () => {
      for (const name of [...tables, 'water']) {
        const store = request.result.objectStoreNames.contains(name)
          ? request.transaction!.objectStore(name) : request.result.createObjectStore(name,{keyPath:'id'});
        const indexes = name === 'weight_records' ? ['date'] : ['meals','activity_records'].includes(name) ? ['date','timestamp'] : [];
        for (const field of indexes) if (!store.indexNames.contains(field)) store.createIndex(field,field);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); pending = undefined; };
      resolve(db);
    };
    request.onerror = () => { pending = undefined; reject(request.error); };
  });
  return pending;
}

let storageRequested = false;
let persistenceGranted: boolean | undefined;
const persistenceListeners = new Set<() => void>();

export function subscribePersistence(listener: () => void) {
  persistenceListeners.add(listener);
  return () => { persistenceListeners.delete(listener); };
}

export async function hasPersistentStorage() {
  if (persistenceGranted !== undefined) return persistenceGranted;
  try { return await navigator.storage?.persisted?.() ?? false; }
  catch { return false; }
}

async function requestPersistence() {
  try { persistenceGranted = await navigator.storage?.persist?.() ?? false; }
  catch { persistenceGranted = false; }
  persistenceListeners.forEach(listener => listener());
}
export function prepareDiaryWrite() {
  if (storageRequested) return;
  let warned = false;
  try { warned = localStorage.getItem('fuel-browser-storage-ack') === '1'; } catch { /* optional */ }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!warned && ios && !window.matchMedia('(display-mode: standalone)').matches) {
    if (!window.confirm('This browser and the Home Screen app keep separate diaries. To log in the installed app, cancel and open Fuel from its icon. Continue in this browser?')) throw new Error('Save cancelled.');
    try { localStorage.setItem('fuel-browser-storage-ack','1'); } catch { /* optional */ }
  }
  storageRequested = true;
  void requestPersistence();
}

export async function listMealDates(): Promise<string[]> {
  const db = await openStore();
  const tx = db.transaction('meals');
  const dates:string[] = [];
  const cursor = tx.objectStore('meals').index('date').openKeyCursor(null,'nextunique');
  cursor.onsuccess = () => {
    if (cursor.result) { dates.push(String(cursor.result.key)); cursor.result.continue(); }
  };
  await transactionDone(tx);
  return dates;
}

export async function saveDailyWeight(record: WeightRecord): Promise<WeightRecord> {
  let saved = record;
  // IndexedDB serializes read-write transactions on this store, including across tabs.
  await transact('weight_records', 'readwrite', store => {
    const existingId = store.index('date').getKey(record.date);
    existingId.onsuccess = () => {
      if (typeof existingId.result === 'string') saved = { ...record, id: existingId.result };
      store.put(saved);
    };
    return existingId;
  });
  notify('weight_records');
  return saved;
}

export function transactionDone(tx:IDBTransaction) {
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Diary transaction aborted.'));
  });
}

export async function transact<T>(table: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  if (mode === 'readwrite') prepareDiaryWrite();
  const db = await openStore();
  const tx = db.transaction(table, mode);
  const request = action(tx.objectStore(table));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? request.error);
  });
}

export async function resetDatabase() {
  const db = await openStore();
  const tx = db.transaction([...tables, 'water'], 'readwrite');
  for (const table of tx.objectStoreNames) tx.objectStore(table).clear();
  await new Promise<void>((resolve,reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  tables.forEach(notify);
  notify('water');
}
