'use client';

// src/app/space/[slug]/works/ImprintAgreementModal.tsx
// Contrato de edición entre sello y autor (ImprintContractService en el API).
//   - Autor con invitación pendiente: lee el contrato ya llenado con sus términos (ES o EN), escribe su nombre
//     legal, marca que acepta y firma. La firma guarda una copia exacta del texto con su huella.
//   - Contrato firmado (autor o sello): se muestra la copia firmada con el bloque de firmas y la huella.
// "Imprimir / PDF" usa el diálogo del navegador; el CSS de impresión deja visible solo la hoja.
import { useCallback, useEffect, useState } from 'react';
import type { ImprintContractDocument } from '@/lib/creator';

interface Props {
  slug: string;
  contractId: string;
  /** author = el autor ve su contrato (y firma); imprint = el sello ve el contrato con un autor. */
  side: 'author' | 'imprint';
  getText: (es: string, en: string) => string;
  lang: 'es' | 'en';
  onClose: () => void;
  onSigned?: () => void;
}

const inputClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900';

function fmt(iso: string, lang: 'es' | 'en') {
  return new Date(iso).toLocaleString(lang === 'es' ? 'es-DO' : 'en-US', { dateStyle: 'long', timeStyle: 'short' });
}

export function ImprintAgreementModal({ slug, contractId, side, getText, lang, onClose, onSigned }: Props) {
  const [docLang, setDocLang] = useState<'es' | 'en'>(lang);
  const [doc, setDoc] = useState<ImprintContractDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const base = `/api/space/${slug}/imprint/${side === 'author' ? 'contracts' : 'authors'}/${contractId}`;

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`${base}/document?lang=${docLang}`, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? getText('No se pudo cargar el contrato.', "Couldn't load the agreement."));
      setDoc(data as ImprintContractDocument);
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo cargar el contrato.', "Couldn't load the agreement."));
    }
  }, [base, docLang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  async function sign() {
    if (!doc) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, agree, documentHash: doc.documentHash, language: doc.language }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? getText('No se pudo firmar.', 'Could not sign.'));
      setDoc(data as ImprintContractDocument);
      onSigned?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo firmar.', 'Could not sign.'));
    } finally {
      setBusy(false);
    }
  }

  const canSign = side === 'author' && doc?.status === 'invited';
  const sig = doc?.signature ?? null;
  const L = (es: string, en: string) => ((doc?.language ?? docLang) === 'es' ? es : en);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-4 print:static print:bg-transparent print:p-0">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #agreement-sheet, #agreement-sheet * { visibility: visible !important; }
          #agreement-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; }
        }
      `}</style>
      <div className="w-full max-w-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2 print:hidden">
          {canSign && (
            <div className="mr-auto flex overflow-hidden rounded-full bg-white text-sm">
              {(['es', 'en'] as const).map((l) => (
                <button key={l} type="button" onClick={() => setDocLang(l)}
                  className={`px-3 py-1.5 font-semibold ${docLang === l ? 'bg-brand-primary text-white' : 'text-gray-700'}`}>
                  {l === 'es' ? 'Español' : 'English'}
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => window.print()} disabled={!doc}
            className="rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {getText('Imprimir / PDF', 'Print / PDF')}
          </button>
          <button type="button" onClick={onClose} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800">
            {getText('Cerrar', 'Close')}
          </button>
        </div>

        {error && <p role="alert" className="mb-3 rounded-xl bg-white p-4 text-sm text-red-600">{error}</p>}
        {!doc && !error && <p className="rounded-xl bg-white p-6 text-sm text-gray-500">{getText('Cargando…', 'Loading…')}</p>}

        {doc && (
          <div id="agreement-sheet" className="rounded-xl bg-white p-8 text-gray-900 shadow-xl">
            <div className="flex items-center gap-3 border-b-2 border-gray-800 pb-4">
              {doc.imprintLogoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={doc.imprintLogoUrl} alt="" className="h-12 w-auto max-w-[8rem] object-contain" />
              )}
              <p className="text-base font-bold">{doc.imprintName}</p>
            </div>

            <h2 className="mt-6 text-center text-xl font-extrabold">{doc.title}</h2>
            <p className="mt-6 whitespace-pre-wrap break-words font-serif text-sm leading-relaxed">{doc.body}</p>

            <div className="mt-12 grid grid-cols-1 gap-8 text-xs sm:grid-cols-2">
              <div>
                <p className="font-semibold">{L('Por el Sello', 'For the Imprint')}</p>
                <p className="mt-6 border-t border-gray-800 pt-1">{doc.imprintSignerName ?? L('Representante autorizado', 'Authorized representative')}</p>
                <p className="text-gray-500">{doc.imprintName}</p>
              </div>
              <div>
                <p className="font-semibold">{L('El Autor', 'The Author')}</p>
                {sig ? (
                  <>
                    <p className="mt-2 font-serif text-lg italic">{sig.signedByName}</p>
                    <p className="border-t border-gray-800 pt-1">{sig.signedByName}</p>
                    <p className="text-gray-500">{L('Firmado electrónicamente el', 'Signed electronically on')} {fmt(sig.signedAt, doc.language)}</p>
                    {sig.signedByEmail && <p className="text-gray-500">{sig.signedByEmail}</p>}
                  </>
                ) : (
                  <p className="mt-6 border-t border-gray-800 pt-1 text-gray-500">{doc.authorName}</p>
                )}
              </div>
            </div>

            {sig && (
              <p className="mt-8 break-all border-t border-gray-200 pt-3 text-[10px] text-gray-500">
                {L('Huella del documento (SHA-256)', 'Document fingerprint (SHA-256)')}: {sig.documentHash}
                {sig.ip ? ` · IP ${sig.ip}` : ''}
              </p>
            )}
          </div>
        )}

        {doc && canSign && (
          <div className="mt-4 space-y-3 rounded-xl bg-white p-5 text-gray-900 print:hidden">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">{getText('Tu nombre legal completo (firma)', 'Your full legal name (signature)')}</span>
              <input className={inputClass} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{getText(
                'Leí el contrato completo, acepto sus términos y firmo electrónicamente con el nombre escrito arriba.',
                'I have read the whole agreement, accept its terms and sign electronically with the name above.',
              )}</span>
            </label>
            <button type="button" disabled={busy || name.trim().length < 3 || !agree} onClick={() => void sign()}
              className="w-full rounded-full bg-brand-primary px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? getText('Firmando…', 'Signing…') : getText('Firmar contrato', 'Sign agreement')}
            </button>
          </div>
        )}

        {doc && doc.history.length > 1 && (
          <p className="mt-3 text-center text-xs text-white print:hidden">
            {getText(`${doc.history.length} firmas en total (los términos cambiaron y se volvió a firmar).`,
              `${doc.history.length} signatures in total (terms changed and it was signed again).`)}
          </p>
        )}
      </div>
    </div>
  );
}
