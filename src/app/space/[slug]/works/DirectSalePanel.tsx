'use client';

// src/app/space/[slug]/works/DirectSalePanel.tsx
// Venta directa del EPUB en la página de la obra. Lo ven el autor y el sello; el precio lo pone quien vende (el
// sello si la obra sale con sello, si no el autor) y el cobro entra a su cuenta Stripe. Abajo, las compras con
// "Reenviar enlace". Mismo `base` que ExportPanel: `/api/space/{slug}/works`.
import { useCallback, useEffect, useState } from 'react';
import type { WorkDirectSale, WorkPurchaseRow } from '@/lib/creator';

interface Props {
  base: string;
  /** Slug del espacio, para mandar a Cobros (Stripe) cuando falta conectar la cuenta. */
  slug: string;
  workId: string;
  getText: (es: string, en: string) => string;
  /** Cambia cuando cambian capítulos o la ficha: se vuelve a revisar. */
  refreshKey?: string | number;
}

const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

export function DirectSalePanel({ base, slug, workId, getText, refreshKey }: Props) {
  const [sale, setSale] = useState<WorkDirectSale | null>(null);
  const [purchases, setPurchases] = useState<WorkPurchaseRow[]>([]);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        fetch(`${base}/${workId}/direct-sale`, { cache: 'no-store' }),
        fetch(`${base}/purchases?workId=${workId}`, { cache: 'no-store' }),
      ]);
      if (s.ok) {
        const data = (await s.json()) as WorkDirectSale;
        setSale(data);
        setPrice(data.ebookPriceUsd != null ? String(data.ebookPriceUsd) : '');
      }
      if (p.ok) setPurchases((await p.json()) as WorkPurchaseRow[]);
    } catch { /* sin datos: el panel no se muestra */ }
  }, [base, workId]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  async function save(next: number | null) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${base}/${workId}/direct-sale`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ebookPriceUsd: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setSale(data as WorkDirectSale);
      setPrice(data.ebookPriceUsd != null ? String(data.ebookPriceUsd) : '');
      setNotice(next == null ? getText('La venta directa quedó apagada.', 'Direct sales are off.') : getText('Listo: ya se vende en la página de la obra.', 'Done: it now sells on the book page.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo guardar.', 'Could not save.'));
    } finally {
      setBusy(false);
    }
  }

  async function resend(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${base}/purchases/${id}/resend`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setNotice(getText('Enlace reenviado; se le devolvieron las descargas.', 'Link resent; downloads were reset.'));
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo reenviar.', 'Could not resend.'));
    } finally {
      setBusy(false);
    }
  }

  const [confirmRefund, setConfirmRefund] = useState<string | null>(null);
  async function refund(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${base}/purchases/${id}/refund`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setNotice(getText('Reembolsada. Si hubo reparto, las transferencias se revirtieron.', 'Refunded. If it was split, the transfers were reversed.'));
      setConfirmRefund(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo reembolsar.', 'Could not refund.'));
    } finally {
      setBusy(false);
    }
  }

  async function fulfill(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${base}/purchases/${id}/fulfill`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setNotice(getText('Enviado a Lulu.', 'Sent to Lulu.'));
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo.', 'Could not.'));
    } finally {
      setBusy(false);
    }
  }

  if (!sale) return null;
  const selling = sale.ebookPriceUsd != null;
  const money = (n: number) => new Intl.NumberFormat(getText('es-DO', 'en-US'), { style: 'currency', currency: 'USD' }).format(n);
  const date = (s: string) => new Date(s).toLocaleDateString(getText('es-DO', 'en-US'), { day: 'numeric', month: 'short', year: 'numeric' });
  const statusLabel = (s: WorkPurchaseRow['status']) =>
    s === 'paid' ? getText('Pagada', 'Paid') : s === 'refunded' ? getText('Reembolsada', 'Refunded') : getText('Pendiente', 'Pending');

  return (
    <section className={`${cardClass} space-y-4`}>
      <div>
        <h2 className="text-base font-bold">{getText('Venta directa (EPUB)', 'Direct sales (EPUB)')}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'Se vende en la página de la obra: el lector paga con tarjeta y le llega el EPUB por correo, con su nombre en los créditos. Si lo vendes aquí, no lo metas en KDP Select (Kindle Unlimited): Amazon exige exclusividad.',
            'It sells on the book page: the reader pays by card and gets the EPUB by email, with their name on the copyright page. If you sell it here, do not enroll it in KDP Select (Kindle Unlimited): Amazon requires exclusivity.',
          )}
        </p>
      </div>

      <p className="text-sm">
        {getText('Vende y cobra', 'Sold and collected by')}: <span className="font-medium">{sale.sellerName}</span>
        {selling && <> · <span className="font-medium">{money(sale.ebookPriceUsd!)}</span></>}
        {sale.paidCount > 0 && <> · {sale.paidCount} {getText('vendidos', 'sold')} ({money(sale.paidTotal)})</>}
      </p>

      {!sale.canSell ? (
        <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600 dark:border-neutral-800 dark:bg-neutral-950/40 dark:text-neutral-300">
          {getText(`Esta obra sale con ${sale.sellerName}: el sello pone el precio y cobra la venta.`, `This book is published by ${sale.sellerName}: the imprint sets the price and collects the sale.`)}
        </p>
      ) : !sale.chargesEnabled ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {getText('Para vender, conecta primero tu cuenta de cobros (Stripe) en ', 'To sell, first connect your payments account (Stripe) in ')}
          <a className="font-semibold underline" href={`/space/${slug}/settings`}>{getText('Ajustes', 'Settings')}</a>.
        </p>
      ) : !sale.ready && !selling ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <p className="font-medium">{getText('Antes de venderlo, el EPUB tiene que pasar la revisión:', 'Before selling it, the EPUB must pass the check:')}</p>
          <ul className="mt-1 space-y-1">{sale.issues.map((i) => <li key={i}>✕ {i}</li>)}</ul>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-gray-500 dark:text-neutral-400">{getText('Precio (USD)', 'Price (USD)')}</span>
            <input
              type="number" min={0.99} max={999} step="0.01" inputMode="decimal" value={price} disabled={busy}
              onChange={(e) => setPrice(e.target.value)}
              className="w-28 rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            />
          </label>
          <button type="button" className={primaryBtn} disabled={busy || !price || Number(price) < 0.99} onClick={() => void save(Number(price))}>
            {selling ? getText('Guardar precio', 'Save price') : getText('Empezar a vender', 'Start selling')}
          </button>
          {selling && (
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void save(null)}>
              {getText('Dejar de vender', 'Stop selling')}
            </button>
          )}
          {sale.languages.length > 1 && (
            <span className="basis-full text-xs text-gray-500 dark:text-neutral-400">
              {getText('Con una compra se descarga en español y en inglés.', 'One purchase downloads in Spanish and English.')}
            </span>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}

      {purchases.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">{getText('Compras', 'Purchases')}</h3>
          <ul className="mt-2 divide-y divide-gray-100 text-sm dark:divide-neutral-800">
            {purchases.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-medium">{p.buyerName || p.buyerEmail}</span>
                {p.buyerName && <span className="text-gray-500 dark:text-neutral-400">{p.buyerEmail}</span>}
                <span>{money(p.amount)}</span>
                <span className="text-xs text-gray-500 dark:text-neutral-400">
                  {statusLabel(p.status)} · {date(p.paidAt ?? p.createdAt)} · {p.downloadCount} {getText('descargas', 'downloads')}
                </span>
                {p.format === 'print' && (
                  <span className="text-xs text-gray-500 dark:text-neutral-400">
                    {getText('Impreso', 'Print')} ×{p.quantity ?? 1} → {[p.shipCity, p.shipCountry].filter(Boolean).join(', ')}
                    {p.luluStatus ? ` · Lulu: ${p.luluStatus}` : ''}
                    {p.trackingUrl && <> · <a className="text-brand-primary hover:underline" href={p.trackingUrl} target="_blank" rel="noopener">{getText('rastreo', 'tracking')}</a></>}
                  </span>
                )}
                {p.format === 'print' && p.fulfillmentError && (
                  <span className="basis-full text-xs text-red-600 dark:text-red-400">{p.fulfillmentError}</span>
                )}
                {p.paymentMode === 'split' && p.authorShareUsd != null && (
                  <span className={`basis-full text-xs ${p.splitStatus === 'failed' ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-neutral-400'}`}>
                    {getText('Repartida al momento', 'Split instantly')}: {getText('autor', 'author')} {money(p.authorShareUsd)} · {getText('sello', 'imprint')} {money(p.imprintShareUsd ?? 0)}
                    {p.splitNetUsd != null && ` (${getText('neto', 'net')} ${money(p.splitNetUsd)})`}
                    {p.splitStatus === 'failed' && ` · ${getText('una transferencia falló: la parte del autor quedó en el sello y su regalía, pendiente', 'a transfer failed: the author’s share went to the imprint and the royalty is pending')}`}
                    {p.splitStatus === 'reversed' && ` · ${getText('revertida', 'reversed')}`}
                  </span>
                )}
                {p.status === 'paid' && sale.canSell && p.format !== 'print' && (
                  <button type="button" disabled={busy} onClick={() => void resend(p.id)} className="ml-auto text-xs font-medium text-brand-primary hover:underline disabled:opacity-50">
                    {getText('Reenviar enlace', 'Resend link')}
                  </button>
                )}
                {p.status === 'paid' && (confirmRefund === p.id ? (
                  <span className="flex items-center gap-2 text-xs">
                    {getText('¿Reembolsar?', 'Refund?')}
                    <button type="button" disabled={busy} onClick={() => void refund(p.id)} className="font-semibold text-red-600 hover:underline disabled:opacity-50 dark:text-red-400">{getText('Sí, reembolsar', 'Yes, refund')}</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmRefund(null)} className="text-gray-500 hover:underline">{getText('No', 'No')}</button>
                  </span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setConfirmRefund(p.id)} className="text-xs text-gray-500 hover:underline disabled:opacity-50 dark:text-neutral-400">
                    {getText('Reembolsar', 'Refund')}
                  </button>
                ))}
                {p.status === 'paid' && sale.canSell && p.format === 'print' && p.fulfillmentError && !p.luluStatus && (
                  <button type="button" disabled={busy} onClick={() => void fulfill(p.id)} className="ml-auto text-xs font-medium text-brand-primary hover:underline disabled:opacity-50">
                    {getText('Mandar a imprimir otra vez', 'Send to print again')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
