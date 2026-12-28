'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { downloadProposalPdf, proposalText, type ProposalDocument } from '@/lib/proposal-document';

/** Respuesta de /api/public/proposals/{token} (ver lib/proposal-document). */
export type PublicProposal = ProposalDocument;

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Página pública de aceptación de propuesta — sin login. El cliente escribe su nombre y hace
// clic en Aceptar; esto NO es una firma dibujada/certificada, es la misma simplicidad usada en
// booking/reservas/checkout público de este proyecto. Ver ProposalService.AcceptPublicProposalAsync.
// Documento comercial (fase 2 del plan de Brechen): partes con su RNC, precio unitario, impuesto con su nombre,
// validez y condiciones antes del botón; moneda por país y textos en el idioma del lector (botón ES/EN).
export function PublicProposalContent({ token, initial }: { token: string; initial: PublicProposal }) {
  const { language, setLanguage } = useSimpleLanguage();
  const lang = language === 'en' ? 'en' : 'es';
  const [proposal, setProposal] = useState(initial);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const x = proposalText(proposal, lang);
  const { t } = x;
  const lines = proposal.items ?? [];
  const seller = proposal.seller;
  const buyer = proposal.buyer;
  const hasTerms = !!proposal.terms?.trim();
  const sellerLine = [
    seller?.legalName && seller.legalName !== proposal.businessName ? seller.legalName : null,
    seller?.taxId ? `${x.idName} ${seller.taxId}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  async function handleAccept() {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/public/proposals/${token}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signedByName: name.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? t('No se pudo aceptar.', "Couldn't accept it."));
      }
      setProposal((prev) => ({
        ...prev,
        status: 'Accepted',
        acceptedAt: data.acceptedAt,
        acceptedByName: data.acceptedByName,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('No se pudo aceptar.', "Couldn't accept it."));
    } finally {
      setSaving(false);
    }
  }

  const muted = 'text-gray-400 dark:text-neutral-500';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-neutral-950 px-6 py-12">
      <div className={`w-full ${lines.length > 0 ? 'max-w-2xl' : 'max-w-md'} rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-xs uppercase tracking-widest font-semibold ${muted}`}>{proposal.businessName}</p>
            {sellerLine && <p className={`mt-0.5 text-[11px] ${muted}`}>{sellerLine}</p>}
          </div>
          <button
            type="button"
            onClick={() => setLanguage(lang === 'es' ? 'en' : 'es')}
            className="shrink-0 rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 py-1 text-[11px] font-semibold text-gray-500 dark:text-neutral-400"
            aria-label={t('Cambiar idioma', 'Change language')}
          >
            {lang === 'es' ? 'EN' : 'ES'}
          </button>
        </div>
        <p className={`mt-3 text-[11px] font-semibold uppercase tracking-wide ${muted}`}>{x.kind}</p>
        <h1 className="mt-0.5 text-xl font-bold text-gray-900 dark:text-white">{proposal.title}</h1>
        {proposal.description && (
          <p className="mt-2 text-sm text-gray-600 dark:text-neutral-300 whitespace-pre-line">{proposal.description}</p>
        )}

        {buyer?.name && (
          <div className="mt-4 rounded-xl bg-gray-50 dark:bg-neutral-800/60 px-4 py-3 text-sm">
            <p className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>{t('Cliente', 'Customer')}</p>
            <p className="font-semibold text-gray-900 dark:text-white">{buyer.name}</p>
            {(buyer.contactName || buyer.taxId) && (
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {[buyer.contactName ? t(`Contacto: ${buyer.contactName}`, `Contact: ${buyer.contactName}`) : null, buyer.taxId ? `${x.idName} ${buyer.taxId}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        )}

        <p className={`mt-3 text-[11px] ${muted}`}>
          {t(`Emitida el ${x.date(proposal.createdAt)}`, `Issued ${x.date(proposal.createdAt)}`)}
          {proposal.expiresAt && proposal.status === 'Sent' && (
            <>{' · '}{t(`Válida hasta el ${x.date(proposal.expiresAt)}`, `Valid until ${x.date(proposal.expiresAt)}`)}</>
          )}
        </p>
        {proposal.attachmentUrl && (
          <a
            href={proposal.attachmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold"
            style={{ color: '#045AFE' }}
          >
            📎 {t('Ver documento adjunto', 'View attached document')}
          </a>
        )}
        {lines.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={`border-b border-gray-200 text-left text-[11px] uppercase tracking-wide dark:border-neutral-800 ${muted}`}>
                  <th className="py-2 pr-2 font-semibold">{t('Descripción', 'Description')}</th>
                  <th className="hidden py-2 px-2 text-right font-semibold sm:table-cell">{t('Cant.', 'Qty')}</th>
                  <th className="hidden py-2 px-2 text-right font-semibold sm:table-cell">{t('Precio', 'Price')}</th>
                  <th className="py-2 pl-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i} className="border-b border-gray-100 align-top text-gray-700 dark:border-neutral-800 dark:text-neutral-200">
                    <td className="py-2 pr-2">
                      {l.description}
                      {/* En el teléfono no caben cuatro columnas: cantidad y precio van bajo la descripción. */}
                      <span className={`block text-xs tabular-nums sm:hidden ${muted}`}>{x.qty.format(l.quantity)} × {x.money(l.unitPrice)}</span>
                      {(l.discountPercent > 0 || l.taxRate > 0) && <span className={`block text-[11px] ${muted}`}>{x.lineNote(l)}</span>}
                    </td>
                    <td className="hidden py-2 px-2 text-right tabular-nums sm:table-cell">{x.qty.format(l.quantity)}</td>
                    <td className="hidden py-2 px-2 text-right tabular-nums whitespace-nowrap sm:table-cell">{x.money(l.unitPrice)}</td>
                    <td className="py-2 pl-2 text-right tabular-nums whitespace-nowrap">{x.money(l.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {proposal.subtotal != null && (
              <dl className="mt-3 ml-auto max-w-xs space-y-1 text-sm text-gray-500 dark:text-neutral-400">
                <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{x.money(proposal.subtotal)}</dd></div>
                <div className="flex justify-between"><dt>{x.taxName}</dt><dd className="tabular-nums">{x.money(proposal.tax ?? 0)}</dd></div>
              </dl>
            )}
          </div>
        )}
        <p className={`mt-4 text-2xl font-bold text-gray-900 dark:text-white ${lines.length > 0 ? 'text-right' : ''}`}>{x.money(proposal.amount)}</p>

        {hasTerms && (
          <div className="mt-4 rounded-xl border border-gray-200 dark:border-neutral-800 px-4 py-3">
            <p className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>{t('Condiciones', 'Terms')}</p>
            <p className="mt-1 text-sm text-gray-700 dark:text-neutral-200 whitespace-pre-line">{proposal.terms}</p>
          </div>
        )}

        {proposal.status === 'Accepted' && (
          <div className="mt-6 rounded-xl bg-green-50 dark:bg-green-950/40 p-4 text-center">
            <p className="text-sm font-semibold text-green-700 dark:text-green-300">{x.accepted} ✓</p>
            {proposal.acceptedByName && (
              <p className="mt-1 text-xs text-green-600 dark:text-green-400">
                {t('Firmado por', 'Signed by')} {proposal.acceptedByName}
                {proposal.acceptedAt ? ` · ${x.date(proposal.acceptedAt)}` : ''}
              </p>
            )}
          </div>
        )}

        {proposal.status === 'Expired' && (
          <div className="mt-6 rounded-xl bg-gray-100 dark:bg-neutral-800 p-4 text-center">
            <p className="text-sm font-semibold text-gray-600 dark:text-neutral-300">{t('Esta propuesta venció.', 'This proposal expired.')}</p>
            <p className={`mt-1 text-xs ${muted}`}>{t('Pide al negocio una nueva.', 'Ask the business for a new one.')}</p>
          </div>
        )}

        {proposal.status === 'Draft' && (
          <div className="mt-6 rounded-xl bg-gray-100 dark:bg-neutral-800 p-4 text-center">
            <p className="text-sm text-gray-500 dark:text-neutral-400">{t('Esta propuesta todavía no ha sido enviada.', "This proposal hasn't been sent yet.")}</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => downloadProposalPdf(proposal, lang)}
          className="mt-4 w-full rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2.5 text-sm font-semibold text-gray-600 dark:text-neutral-300"
        >
          {t('Descargar PDF', 'Download PDF')}
        </button>

        {proposal.status === 'Sent' && (
          <div className="mt-6 space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('Tu nombre completo', 'Your full name')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2.5 text-sm"
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="button"
              onClick={handleAccept}
              disabled={!name.trim() || saving}
              className="w-full rounded-full px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
              style={{ backgroundColor: '#045AFE' }}
            >
              {saving ? t('Aceptando…', 'Accepting…') : x.quote ? t('Aceptar cotización', 'Accept quote') : t('Aceptar propuesta', 'Accept proposal')}
            </button>
            <p className={`text-center text-[11px] ${muted}`}>
              {hasTerms
                ? t('Al aceptar confirmas las líneas, el monto y las condiciones.', 'By accepting you confirm the lines, the amount and the terms.')
                : t('Al aceptar confirmas las líneas y el monto.', 'By accepting you confirm the lines and the amount.')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
