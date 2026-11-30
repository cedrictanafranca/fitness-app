import { notify, type Table } from './events';

const tables: Table[] = ['profile','foods','recipes','recipe_batches','meals','calibrations','weight_records','activity_records'];
let pending: Promise<IDBDatabase> | undefined;

export function openStore() {
  if (!pending) pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('fuel-diary', 1);
    request.onupgradeneeded = () => {
      for (const name of [...tables, 'water']) request.result.createObjectStore(name, {keyPath:'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { pending = undefined; reject(request.error); };
  });
  return pending;
}

export async function transact<T>(table: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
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
}
