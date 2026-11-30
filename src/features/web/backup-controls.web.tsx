import { useState } from 'react';
import { openStore, prepareDiaryWrite, transactionDone } from '@/data/db.web';
import { storeNames, validateBackup } from '@/data/backup-schema';
import { resetComposer } from '@/features/log/composer-store';
import { resetDraft } from '@/features/log/draft-store';

async function download() {
  const db = await openStore();
  const tx = db.transaction(storeNames);
  const requests = storeNames.map(name=>[name,tx.objectStore(name).getAll()] as const);
  await transactionDone(tx);
  const tables = Object.fromEntries(requests.map(([name,request])=>[name,request.result]));
  const backup = {format:'fuel-diary',version:1,tables};
  validateBackup(backup);
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'fuel-diary-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

async function restore(file:File) {
  const entries = validateBackup(JSON.parse(await file.text()));
  if (!window.confirm('Replace the entire local diary with this backup, including photos and water?')) return;
  prepareDiaryWrite();
  const db = await openStore();
  const tx = db.transaction(storeNames,'readwrite');
  for (const {name,rows} of entries) {
    const store = tx.objectStore(name);
    store.clear();
    for (const row of rows) store.add(row);
  }
  await transactionDone(tx);
  resetDraft();
  resetComposer();
  window.location.replace('/');
}

export function BackupControls() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function run(action:()=>Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch { setError('Backup operation failed. Check the file and available storage.'); }
    finally { setBusy(false); }
  }
  return <fieldset className="fuel-form" disabled={busy}><legend>Local diary backup</legend>
    <button onClick={()=>void run(download)}>Download JSON with photos and water</button>
    <label>Restore from JSON<input type="file" accept=".json,application/json" onChange={event=>{
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) void run(()=>restore(file));
    }}/></label>{error && <p role="alert">{error}</p>}</fieldset>;
}
