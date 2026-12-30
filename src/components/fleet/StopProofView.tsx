'use client';

import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { safeHttps } from '@/lib/fleet';
import type { StopProof } from '@/lib/delivery';

/**
 * Prueba de entrega de una parada: quién recibió, quién firmó, la firma y las fotos.
 * Solo enlaces https (validados en el API y otra vez aquí); la firma va sobre blanco para que se lea en modo oscuro.
 */
export function StopProofView({ proof, compact = false }: { proof: StopProof; compact?: boolean }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const signature = safeHttps(proof.signatureUrl);
  const photos = proof.photos.map(safeHttps).filter((p): p is string => !!p);
  const who = [
    proof.receivedBy ? `${t('Recibió', 'Received by')}: ${proof.receivedBy}` : null,
    proof.signedByName ? `${t('Firmó', 'Signed by')}: ${proof.signedByName}` : null,
  ].filter(Boolean).join(' · ');
  if (!who && !signature && photos.length === 0) return null;

  return (
    <div className="mt-1.5 rounded-lg border border-gray-200 p-2 dark:border-neutral-800">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">{t('Prueba de entrega', 'Proof of delivery')}</p>
      {who && <p className="mt-0.5 break-words text-xs text-gray-700 dark:text-neutral-300">{who}</p>}
      {(signature || photos.length > 0) && (
        <div className="mt-1.5 flex flex-wrap gap-2">
          {signature && (
            <a href={signature} target="_blank" rel="noopener noreferrer" title={t('Ver firma', 'View signature')}
              className="block rounded-md border border-gray-200 bg-white p-1 dark:border-neutral-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={signature} alt={t('Firma', 'Signature')} className={`${compact ? 'h-10' : 'h-14'} w-auto object-contain`} loading="lazy" />
            </a>
          )}
          {photos.map((p, i) => (
            <a key={p} href={p} target="_blank" rel="noopener noreferrer" title={t(`Foto ${i + 1}`, `Photo ${i + 1}`)}
              className="block overflow-hidden rounded-md border border-gray-200 dark:border-neutral-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} className={`${compact ? 'h-10 w-10' : 'h-14 w-14'} object-cover`} loading="lazy" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
