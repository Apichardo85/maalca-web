// src/lib/embarques-storage.ts — fotos privadas de Embarques. SERVER ONLY.
// Bucket privado aparte de 'affiliate-media' (que es público): un comprobante de pago no debe quedar en una URL abierta.
// La ruta siempre la da el API: embarques/{affiliateId}/requests|payments/{32 hex}.{ext}.
export const CARGO_BUCKET = 'cargo-files';

const PHOTO_FILE = /^(requests|payments)\/[0-9a-f]{32}\.(jpg|png|webp|heic)$/;

/** La foto es de este negocio y tiene la forma que genera el API (nada de "..", ni rutas de otro). */
export function isCargoPhotoOf(affiliateId: string, path: string): boolean {
  const prefix = `embarques/${affiliateId}/`;
  return path.startsWith(prefix) && PHOTO_FILE.test(path.slice(prefix.length));
}
