import { pickFromLibrary } from '@/services/camera.web';
export { persistPhoto } from '@/services/camera.web';
export async function pickRecipePhoto() { return (await pickFromLibrary())?.uri ?? null; }
