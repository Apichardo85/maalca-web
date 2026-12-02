'use client';

// src/app/space/[slug]/works/MetadataPanel.tsx
// Metadatos de tienda de la obra: lo que piden KDP, IngramSpark, Lulu y Draft2Digital para que el libro se
// encuentre. "Sugerir con IA" llena el formulario (no guarda); el autor o el sello revisa y guarda. Abajo, la hoja
// para KDP / IngramSpark con botones de copiar, campo por campo.
import { useCallback, useEffect, useState } from 'react';
import type { WorkMetadata, WorkMetadataSuggestion } from '@/lib/creator';

interface Props {
  base: string; // /api/space/{slug}/works
  workId: string;
  getText: (es: string, en: string) => string;
  lang: 'es' | 'en';
}

const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

interface Form {
  language: 'es' | 'en';
  keywords: string[];
  bisac: string[];
  description: string;
  descriptionEn: string;
  bio: string;
}

const toForm = (m: WorkMetadata): Form => ({
  language: m.language,
  keywords: [...m.keywords, ...Array(7).fill('')].slice(0, 7),
  bisac: [...m.bisacCodes, '', '', ''].slice(0, 3),
  description: m.storeDescription ?? '',
  descriptionEn: m.storeDescriptionEn ?? '',
  bio: m.authorBio ?? '',
});

export function MetadataPanel({ base, workId, getText, lang }: Props) {
  const [meta, setMeta] = useState<WorkMetadata | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<'save' | 'ai' | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${base}/${workId}/metadata`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as WorkMetadata;
      setMeta(data);
      setForm(toForm(data));
    } catch { /* sin datos: no se muestra */ }
  }, [base, workId]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!form) return;
    setBusy('save');
    setMsg(null);
    try {
      const res = await fetch(`${base}/${workId}/metadata`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: form.language,
          keywords: form.keywords.filter((k) => k.trim()),
          bisacCodes: form.bisac.filter((c) => c.trim()),
          storeDescription: form.description || null,
          storeDescriptionEn: form.descriptionEn || null,
          authorBio: form.bio || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setMeta(data as WorkMetadata);
      setForm(toForm(data as WorkMetadata));
      setMsg({ kind: 'ok', text: getText('Guardado.', 'Saved.') });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : getText('No se pudo guardar.', 'Could not save.') });
    } finally {
      setBusy(null);
    }
  }

  async function suggest() {
    if (!form) return;
    setBusy('ai');
    setMsg(null);
    try {
      const res = await fetch(`${base}/${workId}/metadata/suggest`, { method: 'POST' });
      const data = (await res.json().catch(() => null)) as WorkMetadataSuggestion | { error?: { message?: string } } | null;
      if (!res.ok || !data || !('keywords' in data)) throw new Error((data as { error?: { message?: string } } | null)?.error?.message ?? `HTTP ${res.status}`);
      setForm({
        ...form,
        keywords: [...data.keywords, ...Array(7).fill('')].slice(0, 7),
        bisac: data.bisacCodes.length ? [...data.bisacCodes, '', '', ''].slice(0, 3) : form.bisac,
        description: data.storeDescription ?? form.description,
        descriptionEn: data.storeDescriptionEn ?? form.descriptionEn,
        bio: data.authorBio ?? form.bio,
      });
      setMsg({ kind: 'ok', text: getText(`Propuesta lista (costó $${data.costUsd.toFixed(3)}). Revísala, corrige lo que haga falta y guarda.`, `Suggestion ready (cost $${data.costUsd.toFixed(3)}). Review it, fix what you need and save.`) });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : getText('La IA no respondió.', 'The AI did not respond.') });
    } finally {
      setBusy(null);
    }
  }

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch { /* el navegador no dejó copiar */ }
  }

  if (!meta || !form) return null;
  const bisacLabel = (code: string) => {
    const o = meta.bisacOptions.find((b) => b.code === code);
    return o ? `${code} — ${lang === 'es' ? o.es : o.en}` : code;
  };
  const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const sheet: { key: string; label: string; value: string }[] = [
    { key: 'title', label: getText('Título', 'Title'), value: meta.title },
    { key: 'subtitle', label: getText('Subtítulo', 'Subtitle'), value: meta.subtitle ?? '' },
    { key: 'author', label: getText('Autor', 'Author'), value: meta.byline },
    { key: 'imprint', label: getText('Sello / editorial', 'Imprint / publisher'), value: meta.imprint ?? '' },
    { key: 'language', label: getText('Idioma', 'Language'), value: meta.language === 'en' ? 'English' : 'Spanish (Español)' },
    { key: 'isbn', label: 'ISBN ebook', value: meta.isbn ?? '' },
    { key: 'printIsbn', label: getText('ISBN impreso', 'ISBN print'), value: meta.printIsbn ?? '' },
    { key: 'desc', label: getText('Descripción (HTML para KDP)', 'Description (HTML for KDP)'), value: meta.storeDescription ?? '' },
    { key: 'descPlain', label: getText('Descripción (texto, IngramSpark)', 'Description (plain, IngramSpark)'), value: plain(meta.storeDescription ?? '') },
    { key: 'descEn', label: getText('Descripción en inglés', 'English description'), value: meta.storeDescriptionEn ?? '' },
    { key: 'keywords', label: getText('Palabras clave (una por casilla en KDP)', 'Keywords (one per box in KDP)'), value: meta.keywords.join('\n') },
    { key: 'bisac', label: 'BISAC', value: meta.bisacCodes.map(bisacLabel).join('\n') },
    { key: 'bio', label: getText('Biografía del autor', 'Author bio'), value: meta.authorBio ?? '' },
    { key: 'prices', label: getText('Precios de MaalCa', 'MaalCa prices'), value: [meta.ebookPriceUsd != null ? `EPUB $${meta.ebookPriceUsd}` : '', meta.printPriceUsd != null ? `${getText('Impreso', 'Print')} $${meta.printPriceUsd}` : ''].filter(Boolean).join(' · ') },
  ].filter((r) => r.value);

  return (
    <section className={`${cardClass} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">{getText('Metadatos de tienda', 'Store metadata')}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
            {getText('Lo que piden Amazon KDP, IngramSpark, Apple Books y Kobo para que el libro se encuentre: palabras clave, categorías, descripción y biografía.',
              'What Amazon KDP, IngramSpark, Apple Books and Kobo ask for so the book can be found: keywords, categories, description and bio.')}
          </p>
        </div>
        {meta.aiAvailable && (
          <button type="button" className={secondaryBtn} disabled={busy !== null} onClick={() => void suggest()}>
            {busy === 'ai' ? getText('La IA está leyendo el libro…', 'The AI is reading the book…') : getText('✦ Sugerir con IA', '✦ Suggest with AI')}
          </button>
        )}
      </div>

      <label className="block max-w-xs"><span className={labelClass}>{getText('Idioma del libro', 'Book language')}</span>
        <select className={inputClass} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as 'es' | 'en' })}>
          <option value="es">{getText('Español', 'Spanish')}</option>
          <option value="en">{getText('Inglés', 'English')}</option>
        </select></label>

      <div>
        <span className={labelClass}>{getText('Palabras clave (hasta 7, frases que un lector buscaría)', 'Keywords (up to 7, phrases a reader would search)')}</span>
        <div className="grid gap-2 sm:grid-cols-2">
          {form.keywords.map((k, i) => (
            <input key={i} className={inputClass} maxLength={50} value={k} placeholder={`${i + 1}`}
              onChange={(e) => setForm({ ...form, keywords: form.keywords.map((x, j) => (j === i ? e.target.value : x)) })} />
          ))}
        </div>
      </div>

      <div>
        <span className={labelClass}>{getText('Categorías BISAC (hasta 3, la más específica primero)', 'BISAC categories (up to 3, most specific first)')}</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {form.bisac.map((c, i) => {
            const known = !c || meta.bisacOptions.some((b) => b.code === c);
            return known ? (
              <select key={i} className={inputClass} value={c} onChange={(e) => setForm({ ...form, bisac: form.bisac.map((x, j) => (j === i ? e.target.value : x)) })}>
                <option value="">—</option>
                {meta.bisacOptions.map((b) => <option key={b.code} value={b.code}>{lang === 'es' ? b.es : b.en}</option>)}
              </select>
            ) : (
              <input key={i} className={inputClass} value={c} onChange={(e) => setForm({ ...form, bisac: form.bisac.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)) })} />
            );
          })}
        </div>
      </div>

      <label className="block"><span className={labelClass}>{getText('Descripción para la tienda', 'Store description')} · {form.description.length}/4000</span>
        <textarea className={`${inputClass} min-h-40`} maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block"><span className={labelClass}>{getText('Descripción en inglés', 'English description')} · {form.descriptionEn.length}/4000</span>
        <textarea className={`${inputClass} min-h-32`} maxLength={4000} value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} /></label>
      <label className="block"><span className={labelClass}>{getText('Biografía del autor', 'Author bio')} · {form.bio.length}/2000</span>
        <textarea className={`${inputClass} min-h-24`} maxLength={2000} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primaryBtn} disabled={busy !== null} onClick={() => void save()}>{busy === 'save' ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}</button>
        {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${msg.kind === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{msg.text}</p>}
      </div>

      {sheet.length > 0 && (
        <details className="rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
          <summary className="cursor-pointer text-sm font-semibold">{getText('Hoja para KDP / IngramSpark (copiar campo por campo)', 'Sheet for KDP / IngramSpark (copy field by field)')}</summary>
          <dl className="mt-3 space-y-3 text-sm">
            {sheet.map((r) => (
              <div key={r.key}>
                <dt className="flex items-center justify-between gap-2 text-xs font-medium text-gray-500 dark:text-neutral-400">
                  {r.label}
                  <button type="button" className="text-brand-primary hover:underline" onClick={() => void copy(r.key, r.value)}>
                    {copied === r.key ? getText('copiado ✓', 'copied ✓') : getText('copiar', 'copy')}
                  </button>
                </dt>
                <dd className="mt-1 whitespace-pre-line break-words text-gray-800 dark:text-neutral-200">{r.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}
