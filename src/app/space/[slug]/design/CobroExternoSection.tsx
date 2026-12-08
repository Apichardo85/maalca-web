'use client';
// Cobro externo del botón de donar (Community) -- ver ExternalCheckout.cs en maalca-api y
// components/public/community/ExternalCheckout.tsx.
//
// Se guarda solo, aparte del botón "Guardar" de Contenido: es su propia entidad con su propio endpoint
// (mismo criterio que Causas). El dueño pega el link tal como lo copia (de Zeffy o de un post); el API lo
// limpia, lo valida contra su lista blanca y devuelve las URLs con las que se arma el iframe.
import { useEffect, useState } from 'react';

type DisplayMode = 'modal' | 'embedded' | 'link';
type ProgressSource = 'hidden' | 'maalca';

type Checkout = {
  id: string;
  provider: string;
  formType: string;
  campaignSlug: string;
  locale: string | null;
  displayMode: DisplayMode;
  progressSource: ProgressSource;
  embedUrl: string;
  pageUrl: string;
};

type Preview = { provider: string; embedUrl: string; pageUrl: string };

const ERRORS: Record<string, { es: string; en: string }> = {
  EMPTY_LINK: { es: 'Pega el link de tu campaña.', en: 'Paste your campaign link.' },
  INVALID_LINK: { es: 'Eso no parece un link válido.', en: "That doesn't look like a valid link." },
  UNSUPPORTED_PROVIDER: {
    es: 'Esa plataforma todavía no se puede incrustar. Por ahora: Zeffy.',
    en: "That platform can't be embedded yet. For now: Zeffy.",
  },
  UNRECOGNIZED_LINK: {
    es: 'No reconocemos ese link como un formulario. Copia el link de compartir de tu campaña.',
    en: "We don't recognize that link as a form. Copy your campaign's share link.",
  },
};

const INPUT =
  'w-full rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-neutral-500';

export function CobroExternoSection({
  slug,
  getText,
}: {
  slug: string;
  getText: (es: string, en: string) => string;
}) {
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState<Checkout | null>(null);
  const [url, setUrl] = useState('');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('modal');
  const [progressSource, setProgressSource] = useState<ProgressSource>('hidden');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'validate' | 'save' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/space/${slug}/donation-checkout`, { cache: 'no-store' });
        if (!cancelled && res.status === 200) {
          const data: Checkout = await res.json();
          setCurrent(data);
          setUrl(data.pageUrl);
          setDisplayMode(data.displayMode);
          setProgressSource(data.progressSource);
          setPreview({ provider: data.provider, embedUrl: data.embedUrl, pageUrl: data.pageUrl });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  function errorText(data: unknown) {
    const code = (data as { error?: { code?: string } } | null)?.error?.code;
    const known = code ? ERRORS[code] : undefined;
    return known ? getText(known.es, known.en) : getText('No se pudo guardar.', 'Could not save.');
  }

  async function validate() {
    setBusy('validate');
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/space/${slug}/donation-checkout/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPreview(null);
        setError(errorText(data));
        return;
      }
      setPreview(data);
      setUrl(data.pageUrl);
    } catch {
      setError(getText('No se pudo comprobar el link.', 'Could not check the link.'));
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy('save');
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/space/${slug}/donation-checkout`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, displayMode, progressSource }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(errorText(data));
        return;
      }
      setCurrent(data);
      setUrl(data.pageUrl);
      setPreview({ provider: data.provider, embedUrl: data.embedUrl, pageUrl: data.pageUrl });
      setSaved(true);
    } catch {
      setError(getText('No se pudo guardar.', 'Could not save.'));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy('remove');
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/space/${slug}/donation-checkout`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        setError(getText('No se pudo quitar.', 'Could not remove.'));
        return;
      }
      setCurrent(null);
      setUrl('');
      setPreview(null);
      setDisplayMode('modal');
      setProgressSource('hidden');
    } finally {
      setBusy(null);
    }
  }

  const modes: { key: DisplayMode; es: string; en: string; hintEs: string; hintEn: string }[] = [
    { key: 'modal', es: 'Botón con ventana', en: 'Button with window', hintEs: 'El botón Donar abre el formulario encima de tu página.', hintEn: 'The Donate button opens the form over your page.' },
    { key: 'embedded', es: 'Incrustado', en: 'Embedded', hintEs: 'El formulario se ve directo en la sección de donar.', hintEn: 'The form shows right in the donate section.' },
    { key: 'link', es: 'Link', en: 'Link', hintEs: 'Abre la página de la plataforma en otra pestaña.', hintEn: "Opens the platform's page in a new tab." },
  ];

  if (loading) {
    return (
      <div>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{getText('Cobro de donaciones', 'Donation collection')}</h2>
        <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">{getText('Cargando…', 'Loading…')}</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
        {getText('Cobro de donaciones con otra plataforma', 'Collect donations with another platform')}
      </h2>
      <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
        {getText(
          'Si ya cobras con Zeffy, pega aquí el link de tu campaña y tu botón Donar usará ese formulario. El dinero va directo a tu cuenta de esa plataforma; MaalCa no lo toca ni lo ve.',
          'If you already collect with Zeffy, paste your campaign link here and your Donate button will use that form. The money goes straight to your account on that platform; MaalCa never touches or sees it.',
        )}
      </p>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setPreview(null);
            setSaved(false);
          }}
          placeholder="https://www.zeffy.com/en-US/donation-form/…"
          className={INPUT}
          inputMode="url"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={validate}
          disabled={!url.trim() || busy !== null}
          className="shrink-0 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200"
        >
          {busy === 'validate' ? getText('Comprobando…', 'Checking…') : getText('Comprobar', 'Check')}
        </button>
      </div>

      <fieldset className="mt-4">
        <legend className="text-xs font-semibold text-gray-700 dark:text-neutral-300">{getText('Cómo se muestra', 'How it shows')}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {modes.map((m) => (
            <label
              key={m.key}
              className={`cursor-pointer rounded-lg border p-3 text-xs ${
                displayMode === m.key
                  ? 'border-brand-primary bg-brand-primary/5'
                  : 'border-gray-200 dark:border-neutral-700'
              }`}
            >
              <input
                type="radio"
                name="cobro-display-mode"
                value={m.key}
                checked={displayMode === m.key}
                onChange={() => setDisplayMode(m.key)}
                className="sr-only"
              />
              <span className="block font-semibold text-gray-900 dark:text-white">{getText(m.es, m.en)}</span>
              <span className="mt-0.5 block text-gray-500 dark:text-neutral-400">{getText(m.hintEs, m.hintEn)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-3 flex items-start gap-2 text-xs text-gray-700 dark:text-neutral-300">
        <input
          type="checkbox"
          checked={progressSource === 'maalca'}
          onChange={(e) => setProgressSource(e.target.checked ? 'maalca' : 'hidden')}
          className="mt-0.5"
        />
        <span>
          {getText(
            'Mostrar también la barra "Recaudado este mes" de MaalCa (con el monto que reportas a mano). Déjalo apagado si el formulario ya muestra su propio progreso, para no enseñar dos números distintos.',
            'Also show MaalCa\'s "Raised this month" bar (with the amount you report by hand). Leave it off if the form already shows its own progress, so visitors don\'t see two different numbers.',
          )}
        </span>
      </label>

      {preview && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-700 dark:text-neutral-300">{getText('Vista previa', 'Preview')}</p>
          <div className="mt-2 h-[420px] overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-neutral-700">
            <iframe
              title={getText('Vista previa del formulario', 'Form preview')}
              src={preview.embedUrl}
              sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              allow="payment"
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>}
      {saved && <p className="mt-3 text-xs text-green-700 dark:text-green-400">{getText('Guardado. Tu página ya usa este formulario.', 'Saved. Your page now uses this form.')}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={!url.trim() || busy !== null}
          className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === 'save' ? getText('Guardando…', 'Saving…') : getText('Guardar cobro', 'Save')}
        </button>
        {current && (
          <button
            type="button"
            onClick={remove}
            disabled={busy !== null}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200"
          >
            {busy === 'remove' ? getText('Quitando…', 'Removing…') : getText('Quitar y volver al cobro normal', 'Remove and go back to normal collection')}
          </button>
        )}
      </div>
    </div>
  );
}
