import { normalizeBarcode } from '../../../core/foods/barcode';
import { normalizeOffProduct } from '../../../server/normalize';
import { json } from '../../../server/http';
import { fetchWithTimeout } from '../../../server/usda';

export async function GET(request:Request) {
  const code = new URL(request.url).searchParams.get('code') ?? '';
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return json({error:'Enter the package barcode digits.'},400);
  try {
    const response = await fetchWithTimeout('https://world.openfoodfacts.org/api/v2/product/'+normalizeBarcode(code)+'.json',{
      headers:{'User-Agent':'Fuel/1.0 (personal food diary)'}
    });
    if (!response.ok && response.status!==404) throw new Error();
    const product = response.ok ? (await response.json()).product : null;
    const food = product && normalizeOffProduct({...product,code:normalizeBarcode(code)});
    return food ? json({candidates:[food.candidate]}) : json({error:'Product unavailable. Search by name or add a custom food.'},404);
  } catch { return json({error:'Product lookup unavailable. Try again.'},503); }
}
