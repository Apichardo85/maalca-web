// src/lib/print/storage.ts — PDF de la edición impresa (interior y portada). SERVER ONLY.
// Bucket privado aparte de 'affiliate-media' (que es público): el libro entero no debe quedar en una URL abierta.
// Se crea la primera vez que hace falta. Lulu baja los archivos con enlaces firmados temporales.
import { supabaseAdmin } from '@/lib/supabase/admin';

export const PRINT_BUCKET = 'print-files';
const MAX_BYTES = 200 * 1024 * 1024;

let ensured = false;

export async function ensurePrintBucket() {
  if (ensured) return;
  const supabase = supabaseAdmin();
  const { data } = await supabase.storage.getBucket(PRINT_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(PRINT_BUCKET, {
      public: false,
      fileSizeLimit: MAX_BYTES,
      allowedMimeTypes: ['application/pdf'],
    });
    if (error && !/already exists/i.test(error.message)) throw new Error(error.message);
  }
  ensured = true;
}
