import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { updateComposer } from '@/features/log/composer-store';
import { readPhoto } from '@/services/camera.web';
import { apiFetchJson } from '@/services/api-base';
import { foodSearchResponseSchema } from '@/server/schemas';
import { foodsRepo } from '@/data/repos';
import { cacheFood } from '@/services/foods';
import { createdFoodStore } from '@/features/log/created-food-store';

import { draftFor } from '@/features/log/draft-store';
import { normalizeBarcode } from '@/core/foods/barcode';
export default function Capture() {
  const { from, mealId } = useLocalSearchParams<{from?:string;mealId?:string}>();
  const review = from === 'review';
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace(review ? {pathname:'/log/review',params:{mealId}} : '/log');
  }
  const [code,setCode]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  async function lookup(value:string) {
    const canonical = normalizeBarcode(value);
    let food=await foodsRepo.bySourceRef('off:'+canonical);
    if (!food && /^0\d{12}$/.test(canonical)) food = await foodsRepo.bySourceRef('off:'+canonical.slice(1));
    if (!food) {
      const result=foodSearchResponseSchema.parse(await apiFetchJson('/api/foods/barcode?code='+encodeURIComponent(canonical)));
      food=await cacheFood(result.candidates[0]);
    }
    draftFor().resetDraft();
    createdFoodStore.set(food);
    router.replace('/log/search');
  }
  async function run(action:()=>Promise<void>) {
    setBusy(true); setMessage('Working…');
    try { await action(); } catch(e) { setMessage(e instanceof Error ? e.message : 'Try again or enter the digits below.'); }
    finally { setBusy(false); }
  }
  return <main className="fuel-form"><button disabled={busy} onClick={close}>Close</button><h1>{review ? 'Meal photo' : 'Scan food'}</h1><fieldset disabled={busy}>
    <label>Photograph your meal<input type="file" accept="image/*" capture="environment" onChange={e=>{
      const file=e.target.files?.[0]; if(file) void run(async()=>{ const photo = await readPhoto(file);
        if (review) {
          const store = draftFor(mealId);
          if (store.getDraft().mealId !== mealId) throw new Error('Reopen the meal before changing its photo.');
          store.updateDraft({photoUri:photo.uri});
        } else updateComposer({photo});
        close(); });
    }}/></label>
    {!review && <><label>Scan a package barcode<input type="file" accept="image/*" capture="environment" onChange={e=>{
      const file=e.target.files?.[0]; if(file) void run(async()=>{
        const {BrowserMultiFormatReader}=await import('@zxing/browser');
        const url=URL.createObjectURL(file);
        try { const result=await new BrowserMultiFormatReader().decodeFromImageUrl(url); setCode(result.getText()); await lookup(result.getText()); }
        finally { URL.revokeObjectURL(url); }
      });
    }}/></label>
    <form onSubmit={e=>{e.preventDefault(); void run(()=>lookup(code));}}>
      <label>Barcode digits<input required inputMode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" value={code} onChange={e=>setCode(e.target.value.trim())}/></label><button>Find product</button>
    </form></>}</fieldset><p role="status">{message}</p></main>;
}
