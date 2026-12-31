'use client';

// src/app/space/[slug]/works/TranslationReviewersPanel.tsx
// Revisora humana de la traducción (TranslationReviewService en el API). El autor la asigna con nombre y correo;
// a ella le llega un enlace que solo abre esta obra (sin cuenta de MaalCa), donde compara, corrige y valida
// capítulo por capítulo. Con revisora activa solo se publican capítulos validados. Cotización por palabra.
import { useCallback, useEffect, useState } from 'react';
import type { TranslationReviewPanel } from '@/lib/creator';
import { formatDate } from '@/lib/format';

interface Props {
  /** /api/space/{slug}/works/{workId}/translations/{lang} */
  url: string;
  getText: (es: string, en: string) => string;
  toastError: (m: string) => void;
  toastSuccess: (m: string) => void;
  /** Avisa para recargar el índice (cambia la regla de publicar). */
  onChange?: () => void;
}

const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';
const linkBtn = 'text-xs font-medium text-brand-primary underline disabled:opacity-40';

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function TranslationReviewersPanel({ url, getText, toastError, toastSuccess, onChange }: Props) {
  const [panel, setPanel] = useState<TranslationReviewPanel | null>(null);
  const [form, setForm] = useState({ name: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${url}/reviewers`, { cache: 'no-store' });
      if (res.ok) setPanel((await res.json()) as TranslationReviewPanel);
    } catch { /* sin panel */ }
  }, [url]);
  useEffect(() => { void load(); }, [load]);

  async function post(path: string, body?: unknown, ok?: string) {
    setBusy(true);
    try {
      const res = await fetch(`${url}/reviewers${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setPanel(data as TranslationReviewPanel);
      if (ok) toastSuccess(ok);
      onChange?.();
      return true;
    } catch (e) {
      toastError(e instanceof Error ? e.message : getText('No se pudo completar.', 'Could not complete.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
    } catch { /* el navegador no dejó copiar */ }
  }

  if (!panel) return null;
  const active = panel.reviewers.find((r) => r.status === 'active');
  const past = panel.reviewers.filter((r) => r.status !== 'active');

  return (
    <fieldset className="space-y-3 border-t border-gray-200 pt-4 dark:border-neutral-800">
      <div>
        <h3 className="text-sm font-semibold">{getText('Revisión humana', 'Human review')}</h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'Una traductora revisa el borrador contra el original y valida cada capítulo. Entra con un enlace que solo abre esta obra; no necesita cuenta. Mientras esté asignada, solo se publican capítulos validados.',
            'A translator reviews the draft against the original and validates each chapter. She uses a link that only opens this work; no account needed. While assigned, only validated chapters can be published.',
          )}
        </p>
        <p className="mt-1 text-sm text-gray-600 dark:text-neutral-300">
          {panel.sourceWords.toLocaleString('en-US')} {getText('palabras en el original', 'words in the original')}
          {panel.pricePer1000Usd != null && panel.quoteUsd != null
            ? ` × ${money(panel.pricePer1000Usd)} / 1,000 = ${money(panel.quoteUsd)}`
            : ` · ${getText('sin precio: créalo en /ops/precios con la clave editorial-traduccion, unidad "por 1,000 palabras"', 'no price: create it in /ops/precios with key editorial-traduccion, unit "per 1,000 words"')}`}
        </p>
      </div>

      {active ? (
        <div className="space-y-2 rounded-xl border border-gray-200 p-3 text-sm dark:border-neutral-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><span className="font-semibold">{active.name}</span> <span className="text-gray-500">· {active.email}</span></span>
            <span className="text-xs text-gray-500 dark:text-neutral-400">
              {active.validatedChapters}/{panel.chapters} {getText('validados', 'validated')}
              {active.quoteUsd != null && ` · ${getText('cotizado', 'quoted')} ${money(active.quoteUsd)}`}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            {active.lastSentAt ? `${getText('Enlace enviado', 'Link sent')} ${formatDate(active.lastSentAt)}` : getText('El correo no salió: copia el enlace y mándaselo.', 'The email did not go out: copy the link and send it.')}
            {active.lastSeenAt && ` · ${getText('entró', 'last visit')} ${formatDate(active.lastSeenAt)}`}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={linkBtn} onClick={() => void copy(active.id, active.url)}>{copied === active.id ? getText('copiado ✓', 'copied ✓') : getText('Copiar enlace', 'Copy link')}</button>
            <button type="button" className={linkBtn} disabled={busy} onClick={() => void post(`/${active.id}/resend`, undefined, getText('Enlace reenviado.', 'Link resent.'))}>{getText('Reenviar correo', 'Resend email')}</button>
            <button type="button" className={`${linkBtn} text-red-600`} disabled={busy} onClick={() => void post(`/${active.id}/revoke`, undefined, getText('Revisora retirada; su enlace ya no abre.', 'Reviewer removed; her link no longer opens.'))}>{getText('Retirar', 'Remove')}</button>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await post('', form, getText('Revisora asignada; le llegó el enlace.', 'Reviewer assigned; the link was sent.'))) setForm({ name: '', email: '' });
          }}
        >
          <label className="block"><span className={labelClass}>{getText('Nombre', 'Name')}</span>
            <input className={inputClass} required maxLength={160} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>{getText('Correo', 'Email')}</span>
            <input className={inputClass} required type="email" maxLength={256} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <button type="submit" className={secondaryBtn} disabled={busy}>{busy ? getText('Asignando…', 'Assigning…') : getText('Asignar revisora', 'Assign reviewer')}</button>
        </form>
      )}

      {past.length > 0 && (
        <p className="text-xs text-gray-400">
          {getText('Antes', 'Previously')}: {past.map((r) => `${r.name} (${r.validatedChapters} ${getText('validados', 'validated')})`).join(' · ')}
        </p>
      )}
    </fieldset>
  );
}
