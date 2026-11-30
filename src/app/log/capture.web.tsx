import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { expandUpce, normalizeBarcode } from '@/core/foods/barcode';
import { foodsRepo } from '@/data/repos';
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
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace(review ? { pathname: '/log/review', params: { mealId } } : '/log');
  }

  async function lookup(value: string) {
    const canonical = normalizeBarcode(value);
    let food = await foodsRepo.bySourceRef('off:' + canonical);
    if (!food && /^0\d{12}$/.test(canonical)) {
      food = await foodsRepo.bySourceRef('off:' + canonical.slice(1));
    }
    if (!food) {
      const response = await apiFetchJson('/api/foods/barcode?code=' + encodeURIComponent(canonical));
      const candidate = foodSearchResponseSchema.parse(response).candidates[0];
      if (!candidate) throw new Error('Product unavailable. Search by name or add a custom food.');
      food = await cacheFood(candidate);
    }
    draftFor().resetDraft();
    createdFoodStore.set(food);
    router.replace('/log/search');
  }

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('Working…');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Try again.'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  async function attachPhoto(file: File) {
    const photo = await readPhoto(file);
    if (review) {
      const store = draftFor(mealId);
      if (store.getDraft().mealId !== mealId) throw new Error('Reopen the meal before changing its photo.');
      store.updateDraft({ photoUri: photo.uri });
    } else updateComposer({ photo });
    close();
  }

  async function scan(file: File) {
    const { BarcodeFormat, BrowserMultiFormatReader } = await import('@zxing/browser');
    const url = URL.createObjectURL(file);
    try {
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      const digits = result.getBarcodeFormat() === BarcodeFormat.UPC_E ? expandUpce(result.getText()) : result.getText();
      setCode(digits);
      await lookup(digits);
    } finally { URL.revokeObjectURL(url); }
  }

  return (
    <main className="fuel-form">
      <button disabled={busy} onClick={close}>Close</button>
      <h1>{review ? 'Meal photo' : 'Scan food'}</h1>
      <fieldset disabled={busy}>
        <label>Photograph your meal
          <input type="file" accept="image/*" capture="environment" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void run(() => attachPhoto(file));
          }} />
        </label>
        {!review && <>
          <label>Scan a package barcode
            <input type="file" accept="image/*" capture="environment" onChange={event => {
              const file = event.target.files?.[0];
              if (file) void run(() => scan(file));
            }} />
          </label>
          <form onSubmit={event => { event.preventDefault(); void run(() => lookup(code)); }}>
            <label>Barcode digits
              <input required inputMode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" value={code}
                onChange={event => setCode(event.target.value.trim())} />
            </label>
            <button>Find product</button>
          </form>
        </>}
      </fieldset>
      <p role="status">{message}</p>
    </main>
  );
}
