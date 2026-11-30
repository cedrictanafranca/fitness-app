import { useState } from 'react';
import { router } from 'expo-router';
import { updateComposer } from '@/features/log/composer-store';
import { readPhoto } from '@/services/camera.web';
import { apiFetchJson } from '@/services/api-base';
import { foodSearchResponseSchema } from '@/server/schemas';
import { foodsRepo } from '@/data/repos';
import { cacheFood } from '@/services/foods';
import { createdFoodStore } from '@/features/log/created-food-store';

export default function Capture() {
  const [code,setCode]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  async function lookup(value:string) {
    let food=await foodsRepo.bySourceRef('off:'+value);
    if (!food) {
      const result=foodSearchResponseSchema.parse(await apiFetchJson('/api/foods/barcode?code='+encodeURIComponent(value)));
      food=await cacheFood(result.candidates[0]);
    }
    createdFoodStore.set(food);
    router.replace('/log/search');
  }
  async function run(action:()=>Promise<void>) {
    setBusy(true); setMessage('Working…');
    try { await action(); } catch(e) { setMessage(e instanceof Error ? e.message : 'Try again or enter the digits below.'); }
    finally { setBusy(false); }
  }
  return <main className="fuel-form"><h1>Scan food</h1><fieldset disabled={busy}>
    <label>Photograph your meal<input type="file" accept="image/*" capture="environment" onChange={e=>{
      const file=e.target.files?.[0]; if(file) void run(async()=>{ updateComposer({photo:await readPhoto(file)}); router.replace('/log'); });
    }}/></label>
    <label>Scan a package barcode<input type="file" accept="image/*" capture="environment" onChange={e=>{
      const file=e.target.files?.[0]; if(file) void run(async()=>{
        const {BrowserMultiFormatReader}=await import('@zxing/browser');
        const url=URL.createObjectURL(file);
        try { const result=await new BrowserMultiFormatReader().decodeFromImageUrl(url); setCode(result.getText()); await lookup(result.getText()); }
        finally { URL.revokeObjectURL(url); }
      });
    }}/></label>
    <form onSubmit={e=>{e.preventDefault(); void run(()=>lookup(code));}}>
      <label>Barcode digits<input required inputMode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" value={code} onChange={e=>setCode(e.target.value.trim())}/></label><button>Find product</button>
    </form></fieldset><p role="status">{message}</p></main>;
}
