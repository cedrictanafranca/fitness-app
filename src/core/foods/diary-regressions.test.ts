import { afterEach, expect, it, vi } from 'vitest';
import { expandUpce, normalizeBarcode } from './barcode';
import { validateBackup, storeNames } from '../../data/backup-schema';
import { Alert } from '../../services/alert.web';
import type { Meal } from '../types';

vi.mock('@/data/ids',()=>({newId:()=> 'new-id'}));
afterEach(()=>vi.unstubAllGlobals());

it('keeps a UPC-A and its EAN-13 lookup in the same cache entry',()=>{
  expect(normalizeBarcode('012345678905')).toBe('0012345678905');
  expect(normalizeBarcode('0012345678905')).toBe('0012345678905');
  expect(expandUpce('01234558')).toBe('012345000058');
  expect(normalizeBarcode('01234565')).toBe('01234565');
});

const meal:Meal = {id:'old',date:'2026-11-01',timestamp:'2026-11-01T12:00:00Z',mealType:'lunch',items:[],
  photoUri:'data:image/jpeg;base64,/9j/',createdAt:'2026-11-01T12:00:00Z',updatedAt:'2026-11-01T12:00:00Z'};
it('recovers only a create draft after editing, cancellation and reload',async()=>{
  const map = new Map<string,string>();
  vi.stubGlobal('window',{sessionStorage:{getItem:(k:string)=>map.get(k),setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)}});
  vi.resetModules();
  const {draftFor} = await import('../../features/log/draft-store');
  draftFor().updateDraft({inputText:'fresh barcode meal'});
  draftFor(meal.id).loadMealIntoDraft(meal);
  draftFor(meal.id).updateDraft({name:'unsaved edit'});
  expect(draftFor().getDraft().mealId).toBeUndefined();
  expect(draftFor().getDraft().photoUri).toBeUndefined();
  draftFor(meal.id).resetDraft();
  vi.resetModules();
  const reloaded = (await import('../../features/log/draft-store')).draftFor;
  expect(reloaded().getDraft().inputText).toBe('fresh barcode meal');
  expect(reloaded().getDraft().mealId).toBeUndefined();
  expect(reloaded(meal.id).getDraft().name).toBe('');
  reloaded().resetDraft();
  expect(map.size).toBe(0);
});

it('validates all backup tables including photos and water before replacement',()=>{
  const tables = {...Object.fromEntries(storeNames.map(name=>[name,[]])), meals:[meal],water:[{id:meal.date,ml:250}]};
  const backup = {format:'fuel-diary',version:1,tables};
  const rows = validateBackup(JSON.parse(JSON.stringify(backup)));
  expect(rows.find(r=>r.name==='meals')?.rows).toEqual([meal]);
  expect(rows.find(r=>r.name==='water')?.rows).toEqual(tables.water);
  for (const patch of [{water:undefined},{water:[{id:meal.date,ml:-1}]},{meals:[meal,meal]},{meals:[{...meal,items:[{}]}]}])
    expect(()=>validateBackup({...backup,tables:{...tables,...patch}})).toThrow();
});

it('dispatches destructive actions only on confirm, and acknowledges a successful save once',()=>{
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  const alert = vi.fn();
  vi.stubGlobal('window',{confirm,alert});
  const remove = vi.fn(), navigate = vi.fn();
  const buttons = [{style:'cancel' as const},{style:'destructive' as const,onPress:remove}];
  Alert.alert('Remove?',undefined,buttons);
  expect(remove).not.toHaveBeenCalled();
  Alert.alert('Remove?',undefined,buttons);
  expect(remove).toHaveBeenCalledOnce();
  Alert.alert('Logged','1 portion',[{text:'OK',onPress:navigate}]);
  expect(alert).toHaveBeenCalledOnce();
  expect(navigate).toHaveBeenCalledOnce();
});
