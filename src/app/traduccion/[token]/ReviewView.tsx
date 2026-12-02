'use client';

// Vista de la revisora: índice de capítulos (validado / pendiente / cambió el original) y, al abrir uno, el
// original al lado del borrador para corregir y validar. Todo pasa por /api/traduccion/{token} (proxy al API).
import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { RichTextEditor } from '@/components/ui/RichTextEditor';
import { sanitizeLiteraryHtml } from '@/lib/sanitize-html';

export interface PublicTranslationReview {
  workTitle: string;
  byline: string;
  language: string;
  reviewerName: string;
  brief: string | null;
  glossary: string | null;
  chapters: { chapterId: string; number: number; sourceTitle: string; sourceWords: number; status: string | null; title: string | null; stale: boolean; validated: boolean }[];
}

interface Chapter {
  chapterId: string;
  number: number;
  sourceTitle: string;
  sourceHtml: string | null;
  status: string | null;
  title: string | null;
  contentHtml: string | null;
  stale: boolean;
  validatedAt: string | null;
}

const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-border px-4 py-2 text-sm font-medium text-text-secondary disabled:opacity-40';
const inputClass = 'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm';

export function ReviewView({ token, initial }: { token: string; initial: PublicTranslationReview }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'en' ? en : es);
  const [review, setReview] = useState(initial);
  const [open, setOpen] = useState<Chapter | null>(null);
  const [draft, setDraft] = useState({ title: '', html: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const base = `/api/traduccion/${encodeURIComponent(token)}`;

  async function refresh() {
    const res = await fetch(base, { cache: 'no-store' });
    if (res.ok) setReview((await res.json()) as PublicTranslationReview);
  }

  async function openChapter(id: string) {
    setMsg(null);
    const res = await fetch(`${base}/chapters/${id}`, { cache: 'no-store' });
    const data = await res.json().catch(() => null);
    if (!res.ok) { setMsg({ kind: 'error', text: data?.error?.message ?? t('No se pudo abrir el capítulo.', 'Could not open the chapter.') }); return; }
    const ch = data as Chapter;
    setOpen(ch);
    setDraft({ title: ch.title ?? '', html: ch.contentHtml ?? '' });
    window.scrollTo({ top: 0 });
  }

  async function save(validate: boolean) {
    if (!open) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`${base}/chapters/${open.chapterId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: draft.title, contentHtml: draft.html, validate }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setOpen(data as Chapter);
      setMsg({ kind: 'ok', text: validate ? t('Guardado y validado.', 'Saved and validated.') : t('Guardado.', 'Saved.') });
      void refresh();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : t('No se pudo guardar.', 'Could not save.') });
    } finally {
      setBusy(false);
    }
  }

  async function unvalidate() {
    if (!open) return;
    setBusy(true);
    try {
      const res = await fetch(`${base}/chapters/${open.chapterId}/validate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ validated: false }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
      setOpen(data as Chapter);
      void refresh();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : t('No se pudo cambiar.', 'Could not change.') });
    } finally {
      setBusy(false);
    }
  }

  const validated = review.chapters.filter((c) => c.validated).length;
  const idx = open ? review.chapters.findIndex((c) => c.chapterId === open.chapterId) : -1;
  const next = idx >= 0 ? review.chapters[idx + 1] : undefined;

  return (
    <main className="min-h-screen bg-background text-text-primary">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-primary">{t('Revisión de traducción', 'Translation review')} · {review.language.toUpperCase()}</p>
          <h1 className="mt-1 font-serif text-3xl font-bold">{review.workTitle}</h1>
          <p className="text-sm text-text-secondary">{review.byline} · {t('Revisora', 'Reviewer')}: {review.reviewerName} · {validated}/{review.chapters.length} {t('validados', 'validated')}</p>
        </header>

        {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${msg.kind === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{msg.text}</p>}

        {open ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className={secondaryBtn} onClick={() => { setOpen(null); setMsg(null); }}>← {t('Capítulos', 'Chapters')}</button>
              {open.validatedAt && <span className="text-sm text-emerald-700 dark:text-emerald-400">✓ {t('Validado', 'Validated')}</span>}
            </div>
            {open.stale && (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                {t('El autor cambió el original después de este borrador. Revísalo contra el texto de la izquierda antes de validar.', 'The author changed the original after this draft. Check it against the text on the left before validating.')}
              </p>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-text-muted">{t('Original', 'Original')} · {open.number}</p>
                <h2 className="mb-2 font-semibold">{open.sourceTitle}</h2>
                <div className="max-h-[75vh] overflow-y-auto rounded-lg border border-border p-3 font-serif text-sm leading-relaxed [&_p]:mb-3"
                  dangerouslySetInnerHTML={{ __html: sanitizeLiteraryHtml(open.sourceHtml ?? '') }} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-muted">{t('Título traducido', 'Translated title')}</label>
                <input className={`${inputClass} mb-2`} value={draft.title} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
                <RichTextEditor key={open.chapterId} value={draft.html} onChange={(html) => setDraft((d) => ({ ...d, html }))} getText={t} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primaryBtn} disabled={busy || !draft.title.trim()} onClick={() => void save(true)}>{t('Guardar y validar', 'Save and validate')}</button>
              <button type="button" className={secondaryBtn} disabled={busy || !draft.title.trim()} onClick={() => void save(false)}>{t('Guardar sin validar', 'Save without validating')}</button>
              {open.validatedAt && <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void unvalidate()}>{t('Quitar validación', 'Remove validation')}</button>}
              {next && <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void openChapter(next.chapterId)}>{t('Siguiente', 'Next')} →</button>}
            </div>
          </section>
        ) : (
          <>
            {(review.brief || review.glossary) && (
              <section className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2">
                {review.brief && <div><h2 className="text-sm font-semibold">{t('Guía del autor', "Author's guide")}</h2><p className="mt-1 whitespace-pre-line text-sm text-text-secondary">{review.brief}</p></div>}
                {review.glossary && <div><h2 className="text-sm font-semibold">{t('Glosario fijo', 'Fixed glossary')}</h2><p className="mt-1 whitespace-pre-line font-mono text-xs text-text-secondary">{review.glossary}</p></div>}
              </section>
            )}
            <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {review.chapters.map((c) => (
                <li key={c.chapterId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <span className="mr-2 font-mono text-xs text-text-muted">{c.number}</span>
                    <span className="text-sm">{c.sourceTitle}</span>
                    {c.title && <span className="ml-2 text-xs italic text-text-muted">{c.title}</span>}
                    {c.stale && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">· {t('el original cambió', 'original changed')}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${c.validated ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : c.status ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-neutral-400'}`}>
                      {c.validated ? t('Validado', 'Validated') : c.status ? t('Por revisar', 'To review') : t('Sin borrador', 'No draft')}
                    </span>
                    <button type="button" className="text-sm font-medium text-brand-primary underline" onClick={() => void openChapter(c.chapterId)}>
                      {c.status ? t('Revisar', 'Review') : t('Traducir', 'Translate')}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </main>
  );
}
