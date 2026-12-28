// src/lib/embarques-storage.ts — fotos de solicitudes y comprobantes de pago de Embarques. SERVER ONLY.
// Bucket privado aparte de 'affiliate-media' (que es público): un comprobante o la foto de una casa no deben quedar en una
// URL abierta. Se crea la primera vez que hace falta, igual que el de los PDF de impresión (print/storage.ts).
import { supabaseAdmin } from '@/lib/supabase/admin';

export const EMBARQUES_BUCKET = 'embarques-private';
/** Igual que Pickups.MaxPhotoBytes en maalca-api. */
const MAX_BYTES = 5 * 1024 * 1024;
const VIEW_SECONDS = 300;

let ensured = false;

export async function ensureEmbarquesBucket() {
  if (ensured) return;
  const supabase = supabaseAdmin();
  const { data } = await supabase.storage.getBucket(EMBARQUES_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(EMBARQUES_BUCKET, {
      public: false,
      fileSizeLimit: MAX_BYTES,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
    });
    if (error && !/already exists/i.test(error.message)) throw new Error(error.message);
  }
  ensured = true;
}

/** Las rutas las genera el API (Pickups.NewPhotoPath) y llevan el id del negocio: solo se acepta una del propio. */
export function isOwnPhotoPath(affiliateId: string, path: string): boolean {
  const m = /^embarques\/([0-9a-f-]{36})\/(?:requests|payments)\/[0-9a-f]{32}\.(?:jpg|png|webp|heic)$/i.exec(path);
  return m !== null && m[1].toLowerCase() === affiliateId.toLowerCase();
}

/** Enlace temporal para ver una foto, o null si la ruta no es del negocio o la foto no existe. */
export async function signEmbarquesPhoto(affiliateId: string, path: string): Promise<string | null> {
  if (!isOwnPhotoPath(affiliateId, path)) return null;
  await ensureEmbarquesBucket();
  const { data } = await supabaseAdmin().storage.from(EMBARQUES_BUCKET).createSignedUrl(path, VIEW_SECONDS);
  return data?.signedUrl ?? null;
}
