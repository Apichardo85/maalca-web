'use client';

// src/app/space/[slug]/pagina/LiteraryContent.tsx
// Página literaria de un autor o de un sello (ver LiteraryService en maalca-api):
//   Autor: foto (blanco y negro en la página), texto del autor y un fragmento de una obra suya, en ES y EN.
//   Sello: además, el texto "el sello" (manifiesto) y la invitación a publicar con su correo.
// Todo es texto del dueño: se guarda tal cual, con sus saltos de línea (los versos no se pierden).
import { useEffect, useState, type ChangeEvent } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import type { LiteraryProfile, Work } from '@/lib/creator';

const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-4';
const primaryBtn = 'rounded-full bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

type Form = Required<{ [K in keyof LiteraryProfile]: string }>;

const empty: Form = {
  photoUrl: '', bio: '', bioEn: '', fragmentText: '', fragmentTextEn: '', fragmentWorkId: '',
  manifesto: '', manifestoEn: '', submissionsText: '', submissionsTextEn: '', submissionsEmail: '',
};

function toForm(p: LiteraryProfile | null): Form {
  if (!p) return empty;
  return Object.fromEntries(Object.keys(empty).map((k) => [k, (p as Record<string, string | null | undefined>)[k] ?? ''])) as Form;
}

export function LiteraryContent({ slug, isImprint }: { slug: string; isImprint: boolean }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const [form, setForm] = useState<Form>(empty);
  const [works, setWorks] = useState<Work[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState<'es' | 'en'>('es');

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch(`/api/space/${slug}/imprint/profile`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/space/${slug}/works`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([p, w]) => {
      if (!alive) return;
      setForm(toForm(p as LiteraryProfile | null));
      setWorks(Array.isArray(w) ? (w as Work[]) : []);
      setLoaded(true);
    });
    return () => { alive = false; };
  }, [slug]);

  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('itemId', 'literary-photo');
      const res = await fetch(`/api/space/${slug}/catalog/upload-image`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) throw new Error(data?.error ?? getText('No pudimos subir la foto.', "We couldn't upload the photo."));
      set('photoUrl', data.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : getText('No pudimos subir la foto.', "We couldn't upload the photo."));
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() ? v : null]));
    const res = await fetch(`/api/space/${slug}/imprint/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) {
      toast.error(data?.error?.message ?? getText('No se pudo guardar.', 'Could not save.'));
      return;
    }
    setForm(toForm(data as LiteraryProfile));
    toast.success(getText('Guardado. Tu página se actualiza en un minuto.', 'Saved. Your page updates within a minute.'));
  }

  const en = tab === 'en';
  const field = (es: keyof Form, enKey: keyof Form) => (en ? enKey : es);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <div>
        <h1 className="text-xl font-bold">{isImprint ? getText('Página del sello', 'Imprint page') : getText('Página de autor', 'Author page')}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {isImprint
            ? getText('Lo que tu página pública muestra además de Identidad y el catálogo: el texto del sello y cómo publicar con ustedes.', 'What your public page shows besides Identity and the catalog: the imprint’s text and how to publish with you.')
            : getText('Lo que tu página pública muestra además de Identidad y Obras: tu foto, tu texto y un fragmento. Lo que dejes vacío no sale.', 'What your public page shows besides Identity and Works: your photo, your text and an excerpt. Anything left empty is hidden.')}
        </p>
      </div>

      <ModuleIntro
        id="pagina"
        summary={isImprint
          ? getText('Aquí escribes los textos del sello que salen en tu página pública.', 'Here you write the imprint texts shown on your public page.')
          : getText('Aquí escribes lo que tu página pública cuenta de ti: tu foto, tu texto y un fragmento de tu obra.', 'Here you write what your public page tells about you: your photo, your text and an excerpt of your work.')}
        steps={[
          getText('Usa los botones Español e Inglés para escribir el texto en cada idioma.', 'Use the Spanish and English buttons to write the text in each language.'),
          isImprint
            ? getText('Llena El sello y Publicar con nosotros, y pon el correo para escribir al sello.', 'Fill in The imprint and Publish with us, and add the email to write to the imprint.')
            : getText('En El autor sube tu foto y tu texto; en El fragmento pega unos versos o un párrafo.', 'In The author upload your photo and text; in The excerpt paste a few lines or a paragraph.'),
          getText('Pulsa Guardar; tu página se actualiza en un minuto.', 'Press Save; your page updates within a minute.'),
          getText('Con Ver mi página revisas cómo quedó.', 'Use View my page to see how it looks.'),
        ]}
      />

      <div role="tablist" aria-label={getText('Idioma del texto', 'Text language')} className="inline-flex rounded-full border border-gray-300 p-1 dark:border-neutral-700">
        {(['es', 'en'] as const).map((l) => (
          <button key={l} type="button" role="tab" aria-selected={tab === l} onClick={() => setTab(l)}
            className={`min-h-9 rounded-full px-4 text-sm font-medium ${tab === l ? 'bg-brand-primary text-white' : 'text-gray-600 dark:text-neutral-300'}`}>
            {l === 'es' ? getText('Español', 'Spanish') : getText('Inglés', 'English')}
          </button>
        ))}
      </div>

      {!loaded ? (
        <p className="text-sm text-gray-500">{getText('Cargando…', 'Loading…')}</p>
      ) : (
        <form onSubmit={save} className="space-y-6">
          {isImprint && (
            <section className={cardClass}>
              <h2 className="text-base font-bold">{getText('El sello', 'The imprint')}</h2>
              <div>
                <label htmlFor="lp-manifesto" className={labelClass}>
                  {getText('Por qué existe el sello (la franja oscura de la página)', 'Why the imprint exists (the dark band on the page)')}{en ? ' — English' : ''}
                </label>
                <textarea id="lp-manifesto" className={inputClass} rows={7} maxLength={4000} value={form[field('manifesto', 'manifestoEn')]} onChange={(e) => set(field('manifesto', 'manifestoEn'), e.target.value)} />
              </div>
              <div>
                <label htmlFor="lp-sub" className={labelClass}>
                  {getText('Publicar con nosotros', 'Publish with us')}{en ? ' — English' : ''}
                </label>
                <textarea id="lp-sub" className={inputClass} rows={4} maxLength={2000} value={form[field('submissionsText', 'submissionsTextEn')]} onChange={(e) => set(field('submissionsText', 'submissionsTextEn'), e.target.value)}
                  placeholder={getText('Ej. Por ahora publicamos por invitación…', 'e.g. For now we publish by invitation…')} />
              </div>
              <div>
                <label htmlFor="lp-email" className={labelClass}>{getText('Correo para escribir al sello', 'Email to write to the imprint')}</label>
                <input id="lp-email" type="email" className={inputClass} value={form.submissionsEmail} onChange={(e) => set('submissionsEmail', e.target.value)} placeholder="sello@duendeediciones.com" />
              </div>
            </section>
          )}

          {!isImprint && (
            <>
              <section className={cardClass}>
                <h2 className="text-base font-bold">{getText('El autor', 'The author')}</h2>
                <div className="flex flex-wrap items-center gap-4">
                  {form.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.photoUrl} alt="" className="h-32 rounded object-cover grayscale" style={{ width: 104 }} />
                  ) : (
                    <div className="flex h-32 items-center justify-center rounded border border-dashed border-gray-300 text-center text-xs text-gray-500 dark:border-neutral-700" style={{ width: 104 }}>
                      {getText('Sin foto', 'No photo')}
                    </div>
                  )}
                  <div className="flex flex-col gap-2">
                    <label className={`${secondaryBtn} cursor-pointer text-center`}>
                      <input type="file" accept="image/*" className="sr-only" onChange={handlePhoto} disabled={uploading} />
                      {uploading ? getText('Subiendo…', 'Uploading…') : form.photoUrl ? getText('Cambiar foto', 'Change photo') : getText('Subir foto', 'Upload photo')}
                    </label>
                    {form.photoUrl && (
                      <button type="button" className="text-left text-xs text-red-600 dark:text-red-400" onClick={() => set('photoUrl', '')}>{getText('Quitar foto', 'Remove photo')}</button>
                    )}
                    <span className="text-xs text-gray-500 dark:text-neutral-400">{getText('En la página sale en blanco y negro.', 'It shows in black and white on the page.')}</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="lp-bio" className={labelClass}>
                    {getText('Tu texto, en primera persona', 'Your text, in first person')}{en ? ' — English' : ''}
                  </label>
                  <textarea id="lp-bio" className={inputClass} rows={7} maxLength={4000} value={form[field('bio', 'bioEn')]} onChange={(e) => set(field('bio', 'bioEn'), e.target.value)} />
                </div>
              </section>

              <section className={cardClass}>
                <h2 className="text-base font-bold">{getText('El fragmento', 'The excerpt')}</h2>
                <p className="text-sm text-gray-500 dark:text-neutral-400">
                  {getText('Unos versos o un párrafo tuyo, solo para leerse. Respeta tus saltos de línea.', 'A few lines or a paragraph of yours, just to be read. Your line breaks are kept.')}
                </p>
                <div>
                  <label htmlFor="lp-frag" className={labelClass}>{getText('Texto', 'Text')}{en ? ' — English' : ''}</label>
                  <textarea id="lp-frag" className={`${inputClass} font-serif`} rows={6} maxLength={2000} value={form[field('fragmentText', 'fragmentTextEn')]} onChange={(e) => set(field('fragmentText', 'fragmentTextEn'), e.target.value)} />
                </div>
                <div>
                  <label htmlFor="lp-frag-work" className={labelClass}>{getText('De qué obra', 'From which work')}</label>
                  <select id="lp-frag-work" className={inputClass} value={form.fragmentWorkId} onChange={(e) => set('fragmentWorkId', e.target.value)}>
                    <option value="">{getText('Sin indicar', 'Not specified')}</option>
                    {works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
                  </select>
                </div>
              </section>
            </>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="submit" className={primaryBtn} disabled={saving || uploading}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}</button>
            <a href={`/${slug}`} target="_blank" rel="noopener noreferrer" className={secondaryBtn}>{getText('Ver mi página', 'View my page')}</a>
          </div>
        </form>
      )}
    </div>
  );
}
