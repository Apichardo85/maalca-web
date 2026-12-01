'use client';

// src/app/space/[slug]/works/PrintSalePanel.tsx
// Venta impresa directa: el lector compra la tapa blanda en la página de la obra, Lulu la imprime y la envía.
// Quien vende (el sello si sale con sello, si no el autor) sube los dos PDF (interior y portada completa), elige
// tamaño/papel/acabado y pone el precio. Lulu revisa los archivos; el panel muestra cómo va y cuánto cuesta imprimir.
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { PrintEdition } from '@/lib/creator';

interface Props {
  base: string; // /api/space/{slug}/works
  slug: string;
  workId: string;
  getText: (es: string, en: string) => string;
}

const TRIMS = [
  { code: '0500X0800', label: '5″ × 8″' },
  { code: '0525X0800', label: '5.25″ × 8″' },
  { code: '0550X0850', label: '5.5″ × 8.5″' },
  { code: '0600X0900', label: '6″ × 9″' },
];

const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

export function PrintSalePanel({ base, slug, workId, getText }: Props) {
  const [ed, setEd] = useState<PrintEdition | null>(null);
  const [form, setForm] = useState({ trim: '0550X0850', paper: 'cream', finish: 'matte', price: '', enabled: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const apply = (d: PrintEdition) => {
    setEd(d);
    setForm({ trim: d.trim, paper: d.paper, finish: d.finish, price: d.priceUsd != null ? String(d.priceUsd) : '', enabled: d.enabled });
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${base}/${workId}/print-edition`, { cache: 'no-store' });
      if (res.ok) apply(await res.json());
    } catch { /* sin datos: no se muestra */ }
  }, [base, workId]);
  useEffect(() => { void load(); }, [load]);

  async function save(extra: Partial<{ interiorPath: string; coverPath: string }> = {}, enabled = form.enabled) {
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${base}/${workId}/print-edition`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trim: form.trim, paper: form.paper, finish: form.finish,
          priceUsd: form.price ? Number(form.price) : null, enabled, ...extra,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      apply(data as PrintEdition);
      setNotice(getText('Guardado.', 'Saved.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo guardar.', 'Could not save.'));
    } finally {
      setBusy(null);
    }
  }

  async function upload(kind: 'interior' | 'cover', file: File) {
    if (file.type !== 'application/pdf') { setError(getText('Tiene que ser un PDF.', 'It must be a PDF.')); return; }
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/space/${slug}/print-files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workId, kind }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      const { error: upErr } = await supabaseBrowser().storage.from(data.bucket).uploadToSignedUrl(data.path, data.token, file, { contentType: 'application/pdf' });
      if (upErr) throw new Error(upErr.message);
      setBusy(null);
      await save(kind === 'interior' ? { interiorPath: data.path } : { coverPath: data.path });
      setNotice(getText('Archivo subido. Lulu lo está revisando: tarda unos minutos.', 'File uploaded. Lulu is checking it: it takes a few minutes.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : getText('No se pudo subir.', 'Could not upload.'));
      setBusy(null);
    }
  }

  if (!ed) return null;
  const statusText = (s: string | null, ok: string) =>
    s == null ? getText('sin revisar', 'not checked')
      : s === ok ? getText('listo ✓', 'ready ✓')
        : s === 'ERROR' ? getText('con errores', 'has errors')
          : getText('Lulu lo está revisando…', 'Lulu is checking it…');
  const pending = (ed.interiorUploaded && ed.interiorStatus !== 'VALIDATED' && ed.interiorStatus !== 'ERROR')
    || (ed.coverUploaded && ed.interiorStatus === 'VALIDATED' && ed.coverStatus !== 'NORMALIZED' && ed.coverStatus !== 'ERROR');

  return (
    <section className={`${cardClass} space-y-4`}>
      <div>
        <h2 className="text-base font-bold">{getText('Venta impresa directa', 'Direct print sales')}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'El lector compra la tapa blanda en la página de la obra y paga libro + envío. Lulu la imprime bajo demanda y la envía; tú te quedas con el precio menos lo que cuesta imprimirla.',
            'The reader buys the paperback on the book page and pays book + shipping. Lulu prints it on demand and ships it; you keep the price minus the print cost.',
          )}
          {ed.luluSandbox && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">{getText('modo prueba', 'test mode')}</span>}
        </p>
      </div>

      {!ed.luluConfigured ? (
        <p className="text-sm text-gray-500">{getText('La impresión con Lulu todavía no está conectada en MaalCa.', 'Lulu printing is not connected on MaalCa yet.')}</p>
      ) : !ed.canSell ? (
        <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600 dark:border-neutral-800 dark:bg-neutral-950/40 dark:text-neutral-300">
          {getText(`Esta obra sale con ${ed.sellerName}: el sello sube los archivos y vende el impreso.`, `This book is published by ${ed.sellerName}: the imprint uploads the files and sells the print edition.`)}
        </p>
      ) : (
        <>
          {!ed.chargesEnabled && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {getText('Para vender, conecta tu cuenta de cobros (Stripe) en ', 'To sell, connect your payments account (Stripe) in ')}
              <a className="font-semibold underline" href={`/space/${slug}/settings`}>{getText('Ajustes', 'Settings')}</a>.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className={labelClass}>{getText('Tamaño', 'Trim size')}</span>
              <select className={inputClass} value={form.trim} onChange={(e) => setForm({ ...form, trim: e.target.value })}>
                {TRIMS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </select></label>
            <label><span className={labelClass}>{getText('Papel', 'Paper')}</span>
              <select className={inputClass} value={form.paper} onChange={(e) => setForm({ ...form, paper: e.target.value })}>
                <option value="cream">{getText('Crema (novela)', 'Cream (fiction)')}</option>
                <option value="white">{getText('Blanco', 'White')}</option>
              </select></label>
            <label><span className={labelClass}>{getText('Portada', 'Cover')}</span>
              <select className={inputClass} value={form.finish} onChange={(e) => setForm({ ...form, finish: e.target.value })}>
                <option value="matte">{getText('Mate', 'Matte')}</option>
                <option value="gloss">{getText('Brillo', 'Gloss')}</option>
              </select></label>
          </div>
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            {getText('El PDF del interior tiene que ser de este mismo tamaño. Lo armas en ', 'The interior PDF must be this same size. Build it in ')}
            <a className="font-medium text-brand-primary hover:underline" href={`/imprimir/${slug}/${workId}`} target="_blank" rel="noopener">{getText('Edición impresa', 'Print edition')}</a>.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {(['interior', 'cover'] as const).map((kind) => {
              const uploaded = kind === 'interior' ? ed.interiorUploaded : ed.coverUploaded;
              const status = kind === 'interior' ? statusText(ed.interiorStatus, 'VALIDATED') : statusText(ed.coverStatus, 'NORMALIZED');
              return (
                <div key={kind} className="rounded-xl border border-gray-200 p-3 text-sm dark:border-neutral-800">
                  <p className="font-medium">{kind === 'interior' ? getText('Interior (PDF)', 'Interior (PDF)') : getText('Portada completa (PDF)', 'Full cover (PDF)')}</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                    {uploaded ? status : getText('sin subir', 'not uploaded')}
                    {kind === 'interior' && ed.pageCount ? ` · ${ed.pageCount} ${getText('páginas', 'pages')}` : ''}
                  </p>
                  {kind === 'cover' && ed.coverWidthIn && ed.coverHeightIn && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                      {getText('Medida exacta (contra + lomo + portada, con sangrado)', 'Exact size (back + spine + front, with bleed)')}: {ed.coverWidthIn}″ × {ed.coverHeightIn}″
                    </p>
                  )}
                  {kind === 'cover' && !ed.pageCount && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">{getText('La medida sale cuando Lulu cuente las páginas del interior.', 'The size appears once Lulu counts the interior pages.')}</p>
                  )}
                  <label className={`${secondaryBtn} mt-2 inline-block cursor-pointer`}>
                    {busy === kind ? getText('Subiendo…', 'Uploading…') : uploaded ? getText('Cambiar PDF', 'Replace PDF') : getText('Subir PDF', 'Upload PDF')}
                    <input type="file" accept="application/pdf" className="sr-only" disabled={busy !== null || (kind === 'cover' && !ed.interiorUploaded)}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(kind, f); e.target.value = ''; }} />
                  </label>
                </div>
              );
            })}
          </div>

          {ed.errors.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {ed.errors.map((e) => <li key={e}>✕ {e}</li>)}
            </ul>
          )}
          {pending && (
            <button type="button" className="text-sm font-medium text-brand-primary hover:underline" onClick={() => void load()}>
              {getText('Ver cómo va la revisión', 'Check review status')}
            </button>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-500 dark:text-neutral-400">{getText('Precio del ejemplar (USD)', 'Copy price (USD)')}</span>
              <input type="number" min={1} max={999} step="0.01" className="w-28 rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
                value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </label>
            {ed.unitCostUsd != null && (
              <span className="pb-2 text-xs text-gray-500 dark:text-neutral-400">
                {getText('Imprimir un ejemplar cuesta', 'Printing one copy costs')} ${ed.unitCostUsd.toFixed(2)}
                {form.price && Number(form.price) > ed.unitCostUsd ? ` · ${getText('te quedan', 'you keep')} ~$${(Number(form.price) - ed.unitCostUsd).toFixed(2)} ${getText('antes de la comisión de Stripe', 'before the Stripe fee')}` : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtn} disabled={busy !== null} onClick={() => void save()}>{getText('Guardar', 'Save')}</button>
            {ed.enabled ? (
              <button type="button" className={secondaryBtn} disabled={busy !== null} onClick={() => void save({}, false)}>{getText('Dejar de vender', 'Stop selling')}</button>
            ) : (
              <button type="button" className={primaryBtn} disabled={busy !== null || !ed.ready || !form.price || !ed.chargesEnabled} onClick={() => void save({}, true)}>
                {getText('Empezar a vender', 'Start selling')}
              </button>
            )}
          </div>
          {ed.enabled && !ed.ready && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{getText('Encendida, pero no sale en la página hasta que Lulu apruebe los dos archivos.', 'Turned on, but it does not show on the page until Lulu approves both files.')}</p>
          )}
        </>
      )}

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
    </section>
  );
}
