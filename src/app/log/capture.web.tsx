import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { expandUpce, normalizeBarcode } from '@/core/foods/barcode';
import { useFocusedRequest } from '@/features/log/use-focused-request';
import { mealsRepo, foodsRepo } from '@/data/repos';
import { updateComposer } from '@/features/log/composer-store';
import { createdFoodStore } from '@/features/log/created-food-store';
import { draftFor } from '@/features/log/draft-store';
import { foodSearchResponseSchema } from '@/server/schemas';
import { apiFetchJson } from '@/services/api-base';
import { readPhoto } from '@/services/camera.web';
import { cacheFood } from '@/services/foods';

export default function Capture() {
  const { from, mealId } = useLocalSearchParams<{ from?: string; mealId?: string }>();
  const review = from === 'review';
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const { busy, cancel, run: runFocused } = useFocusedRequest(JSON.stringify([from, mealId]));

  function run(action: (signal: AbortSignal) => Promise<void>) {
    setMessage('');
    return runFocused(action, error => setMessage(error instanceof Error ? error.message : 'Try again.'));
  }

  function close(photoAttached = false) {
    if (router.canGoBack()) router.back();
    else router.replace(review ? { pathname: '/log/review', params: { mealId, ...(photoAttached ? { resumePhoto: '1' } : {}) } } : '/log');
  }

  async function lookup(value: string, signal: AbortSignal) {
    const canonical = normalizeBarcode(value);
    let food = await foodsRepo.bySourceRef('off:' + canonical);
    if (signal.aborted) return;
    if (!food && /^0\d{12}$/.test(canonical)) {
      food = await foodsRepo.bySourceRef('off:' + canonical.slice(1));
    }
    if (signal.aborted) return;
    if (!food) {
      const response = await apiFetchJson('/api/foods/barcode?code=' + encodeURIComponent(canonical), {signal});
      if (signal.aborted) return;
      const candidate = foodSearchResponseSchema.parse(response).candidates[0];
      if (!candidate) throw new Error('Product unavailable. Search by name or add a custom food.');
      food = await cacheFood(candidate);
    }
    if (signal.aborted) return;
    draftFor().resetDraft();
    createdFoodStore.set(food);
    router.replace('/log/search');
  }

  async function attachPhoto(file: File, signal: AbortSignal) {
    const photo = await readPhoto(file);
    if (signal.aborted) return;
    if (review) {
      const store = draftFor(mealId);
      if (mealId && !store.getDraft().mealId) {
        const meal = await mealsRepo.get(mealId);
        if (signal.aborted) return;
        if (meal && !store.getDraft().mealId) store.loadMealIntoDraft(meal);
      }
      if (store.getDraft().mealId !== mealId) throw new Error('Reopen the meal before changing its photo.');
      store.updateDraft({ photoUri: photo.uri });
    } else updateComposer({ photo });
    close(true);
  }

  async function scan(file: File, signal: AbortSignal) {
    const { BarcodeFormat, BrowserMultiFormatReader } = await import('@zxing/browser');
    if (signal.aborted) return;
    const url = URL.createObjectURL(file);
    try {
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      if (signal.aborted) return;
      const digits = result.getBarcodeFormat() === BarcodeFormat.UPC_E ? expandUpce(result.getText()) : result.getText();
      setCode(digits);
      await lookup(digits, signal);
    } finally { URL.revokeObjectURL(url); }
  }

  return (
    <main className="fuel-form">
      <button onClick={() => { cancel(); close(); }}>Close</button>
      <h1>{review ? 'Meal photo' : 'Scan food'}</h1>
      <fieldset disabled={busy}>
        <label>Photograph your meal
          <input type="file" accept="image/*" capture="environment" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void run(signal => attachPhoto(file, signal));
          }} />
        </label>
        {!review && <>
          <label>Scan a package barcode
            <input type="file" accept="image/*" capture="environment" onChange={event => {
              const file = event.target.files?.[0];
              if (file) void run(signal => scan(file, signal));
            }} />
          </label>
          <form onSubmit={event => { event.preventDefault(); void run(signal => lookup(code, signal)); }}>
            <label>Barcode digits
              <input required inputMode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" value={code}
                onChange={event => setCode(event.target.value.trim())} />
            </label>
            <button>Find product</button>
          </form>
        </>}
      </fieldset>
      <p role="status">{busy ? 'Working…' : message}</p>
    </main>
  );
}
