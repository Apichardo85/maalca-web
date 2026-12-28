// src/lib/embarques-storage.ts — fotos privadas de Embarques. SERVER ONLY.
// Bucket privado aparte de 'affiliate-media' (que es público): un comprobante de pago no debe quedar en una URL abierta.
// La ruta siempre la da el API: embarques/{affiliateId}/requests|payments/{32 hex}.{ext}.
import sharp from 'sharp';
import { optimizeImage } from '@/lib/optimize-image';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const CARGO_BUCKET = 'cargo-files';

const PHOTO_FILE = /^(requests|payments)\/[0-9a-f]{32}\.(jpg|png|webp|heic)$/;

/** La foto es de este negocio y tiene la forma que genera el API (nada de "..", ni rutas de otro). */
export function isCargoPhotoOf(affiliateId: string, path: string): boolean {
  const prefix = `embarques/${affiliateId}/`;
  return path.startsWith(prefix) && PHOTO_FILE.test(path.slice(prefix.length));
}

const CARGO_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Lee el campo "file" de un formulario, comprueba que de verdad sea una imagen (el tipo lo declara quien sube) y la optimiza. */
export async function readCargoPhoto(req: Request): Promise<{ buffer: Buffer; contentType: string } | { error: string; status: number }> {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return { error: 'no_file', status: 400 };
  if (!CARGO_PHOTO_TYPES.includes(file.type)) return { error: 'bad_type', status: 400 };
  if (file.size > MAX_UPLOAD_BYTES) return { error: 'too_large', status: 413 };
  const raw = Buffer.from(await file.arrayBuffer());
  try {
    await sharp(raw).metadata();
  } catch {
    return { error: 'bad_type', status: 400 };
  }
  return optimizeImage(raw, file.type);
}

/**
 * Guarda una foto en la ruta que dio el API. El bucket privado se crea solo la primera vez (sin pasos manuales en Supabase).
 * upsert: el reintento de la misma foto no falla. Devuelve false si no se pudo.
 */
export async function uploadCargoPhoto(path: string, body: Buffer, contentType: string): Promise<boolean> {
  const storage = supabaseAdmin().storage;
  const put = () => storage.from(CARGO_BUCKET).upload(path, body, { contentType, upsert: true });
  let { error } = await put();
  if (error && /not found/i.test(error.message)) {
    await storage.createBucket(CARGO_BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: CARGO_PHOTO_TYPES });
    ({ error } = await put());
  }
  if (error) console.error('[embarques] no se pudo guardar la foto:', error.message);
  return !error;
}
