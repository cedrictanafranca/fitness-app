import { useState } from 'react';
import { exportDiary, replaceDiary } from '@/data/backup.web';
import { resetComposer } from '@/features/log/composer-store';
import { resetDraft } from '@/features/log/draft-store';

async function download() {
  const backup = await exportDiary();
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
  const replaced = await replaceDiary(JSON.parse(await file.text()), ()=>
    window.confirm('Replace the entire local diary with this backup, including photos and water?'));
  if (!replaced) return;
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
