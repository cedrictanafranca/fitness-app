import type { CapturedPhoto } from './camera';

export async function readPhoto(file: File): Promise<CapturedPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image conversion unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const uri = canvas.toDataURL('image/jpeg', 0.78);
    return { uri, base64: uri.split(',')[1], mimeType:'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
export function pickFromLibrary(): Promise<CapturedPhoto|null> {
  return new Promise((resolve,reject)=>{
    const input=document.createElement('input');
    input.type='file';
    input.accept='image/*';
    input.oncancel=()=>resolve(null);
    input.onchange=()=>{ const file=input.files?.[0]; if(file) readPhoto(file).then(resolve,reject); else resolve(null); };
    input.click();
  });
}
export async function persistPhoto(uri:string) { return uri; }
export function resolvePhotoUri(uri:string|undefined) { return uri; }
