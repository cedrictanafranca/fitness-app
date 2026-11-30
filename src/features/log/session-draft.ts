import type { Store } from './store';

/** Keep an unfinished create flow in this tab. Never restore a persisted edit. */
export function recoverSessionDraft<T>(key:string, store:Store<T>, accept:(value:unknown)=>value is T, hasContent:(value:T)=>boolean) {
  if (typeof window === 'undefined') return;
  try {
    const value:unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    if (accept(value)) store.set(value);
  } catch { /* Browser storage can be unavailable. */ }
  store.subscribe(()=>{
    try {
      const value = store.get();
      window.sessionStorage.removeItem(key);
      if (hasContent(value)) window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch { /* Quota-limited tabs can still save the in-memory meal. */ }
  });
}
