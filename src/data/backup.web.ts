import {openStore, prepareDiaryWrite, transactionDone} from './db.web';
import {storeNames, validateBackup} from './backup-schema';

export async function exportDiary() {
  const db = await openStore();
  const tx = db.transaction(storeNames);
  const requests = storeNames.map(name=>[name,tx.objectStore(name).getAll()] as const);
  await transactionDone(tx);
  const tables = Object.fromEntries(requests.map(([name,request])=>[name,request.result]));
  const backup = {format:'fuel-diary',version:1,tables};
  validateBackup(backup);
  return backup;
}

export async function replaceDiary(input:unknown, confirm:()=>boolean) {
  const entries = validateBackup(input);
  if (!confirm()) return false;
  prepareDiaryWrite();
  const db = await openStore();
  const tx = db.transaction(storeNames,'readwrite');
  const done = transactionDone(tx);
  try {
    for (const {name,rows} of entries) {
      const store = tx.objectStore(name);
      store.clear();
      for (const row of rows) store.add(row);
    }
  } catch (error) {
    tx.abort();
    await done.catch(()=>{});
    throw error;
  }
  await done;
  return true;
}
