'use client';

// src/app/space/[slug]/imprint/ContractTemplatePanel.tsx
// Plantilla del contrato de edición del sello (ImprintContractService en el API). Texto en español e inglés con
// etiquetas {{Clave}} que se llenan con los términos de cada autor al firmar. Sin plantilla propia se usa la base
// de MaalCa. Cambiarla no toca los contratos ya firmados: cada firma guarda su copia del texto.
import { useEffect, useState } from 'react';
import type { ImprintContractTemplate } from '@/lib/creator';

interface Props {
  slug: string;
  getText: (es: string, en: string) => string;
  lang: 'es' | 'en';
  toastError: (m: string) => void;
  toastSuccess: (m: string) => void;
}

const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

export function ContractTemplatePanel({ slug, getText, lang, toastError, toastSuccess }: Props) {
  const [tpl, setTpl] = useState<ImprintContractTemplate | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'es' | 'en'>('es');
  const [form, setForm] = useState({ title: '', body: '', titleEn: '', bodyEn: '', signerName: '' });
  const [busy, setBusy] = useState(false);

  function apply(t: ImprintContractTemplate) {
    setTpl(t);
    setForm({ title: t.title, body: t.body, titleEn: t.titleEn, bodyEn: t.bodyEn, signerName: t.signerName ?? '' });
  }

  useEffect(() => {
    fetch(`/api/space/${slug}/imprint/contract-template`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((t: ImprintContractTemplate | null) => { if (t) apply(t); })
      .catch(() => { /* sin plantilla: no se muestra */ });
  }, [slug]);

  async function call(method: 'PUT' | 'DELETE') {
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/imprint/contract-template`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ ...form, signerName: form.signerName || null }) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      apply(data as ImprintContractTemplate);
      toastSuccess(method === 'PUT' ? getText('Plantilla guardada.', 'Template saved.') : getText('Se volvió a la plantilla base.', 'Back to the base template.'));
    } catch (e) {
      toastError(e instanceof Error ? e.message : getText('No se pudo guardar.', 'Could not save.'));
    } finally {
      setBusy(false);
    }
  }

  if (!tpl) return null;
  const titleKey = tab === 'es' ? 'title' : 'titleEn';
  const bodyKey = tab === 'es' ? 'body' : 'bodyEn';

  return (
    <section className={`${cardClass} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold">{getText('Contrato de edición', 'Publishing agreement')}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
            {tpl.isCustom
              ? getText('Usas tu propia plantilla.', 'You use your own template.')
              : getText('Usas la plantilla base de MaalCa. Revísala con tu abogado antes de firmar con autores.', 'You use the MaalCa base template. Review it with your lawyer before signing with authors.')}
            {' '}{getText('El autor la firma en línea al aceptar la invitación; cada firma guarda su copia del texto.', 'The author signs it online when accepting the invitation; each signature keeps its own copy of the text.')}
          </p>
        </div>
        <button type="button" className={secondaryBtn} onClick={() => setOpen((v) => !v)}>
          {open ? getText('Cerrar', 'Close') : getText('Editar plantilla', 'Edit template')}
        </button>
      </div>

      {open && (
        <div className="space-y-4">
          <label className="block max-w-md"><span className={labelClass}>{getText('Firma por el sello (nombre y cargo)', 'Signs for the imprint (name and title)')}</span>
            <input className={inputClass} maxLength={200} value={form.signerName} onChange={(e) => setForm({ ...form, signerName: e.target.value })}
              placeholder={getText('Ej. Ciriaco Pichardo, director editorial', 'e.g. Jane Doe, Publisher')} /></label>

          <div className="flex gap-2">
            {(['es', 'en'] as const).map((l) => (
              <button key={l} type="button" onClick={() => setTab(l)}
                className={`rounded-full px-3 py-1 text-sm font-medium ${tab === l ? 'bg-brand-primary text-white' : 'border border-gray-300 dark:border-neutral-700'}`}>
                {l === 'es' ? 'Español' : 'English'}
              </button>
            ))}
          </div>

          <label className="block"><span className={labelClass}>{getText('Título', 'Title')}</span>
            <input className={inputClass} maxLength={200} value={form[titleKey]} onChange={(e) => setForm({ ...form, [titleKey]: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>{getText('Texto del contrato', 'Agreement text')} · {form[bodyKey].length}/30000</span>
            <textarea className={`${inputClass} min-h-96 font-mono text-xs leading-relaxed`} maxLength={30000} value={form[bodyKey]}
              onChange={(e) => setForm({ ...form, [bodyKey]: e.target.value })} /></label>

          <div>
            <span className={labelClass}>{getText('Etiquetas (se llenan con los términos de cada autor)', 'Tags (filled with each author\'s terms)')}</span>
            <div className="flex flex-wrap gap-2">
              {tpl.tags.map((t) => (
                <button key={t.key} type="button" title={lang === 'es' ? t.labelEs : t.labelEn}
                  onClick={() => setForm({ ...form, [bodyKey]: `${form[bodyKey]}{{${t.key}}}` })}
                  className="rounded-full border border-gray-300 px-2 py-0.5 font-mono text-xs dark:border-neutral-700">
                  {`{{${t.key}}}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} disabled={busy} onClick={() => void call('PUT')}>{busy ? getText('Guardando…', 'Saving…') : getText('Guardar plantilla', 'Save template')}</button>
            {tpl.isCustom && (
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void call('DELETE')}>{getText('Volver a la base de MaalCa', 'Back to MaalCa base')}</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
