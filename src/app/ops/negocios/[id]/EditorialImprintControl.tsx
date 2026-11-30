'use client';

import { useEffect, useState } from 'react';

// Sello de maalca.com/editorial: el catálogo y el correo de manuscritos de /editorial salen de este sello.
// Solo aparece en negocios tipo sello (publisher) y solo para el Owner. /ops es admin-only y en español.
export function EditorialImprintControl({ affiliateId }: { affiliateId: string }) {
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/ops/platform/settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCurrent(d ? (d.editorialImprintId ?? null) : undefined))
      .catch(() => {});
  }, []);

  async function set(next: string | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ops/platform/settings/editorial-imprint', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ affiliateId: next }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error?.message ?? 'No se pudo guardar.');
      setCurrent(d.editorialImprintId ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  if (current === undefined) return null;
  const on = current === affiliateId;
  return (
    <>
      <button
        type="button"
        onClick={() => set(on ? null : affiliateId)}
        disabled={busy}
        aria-pressed={on}
        title="Sello de maalca.com/editorial: su catálogo y su correo de manuscritos salen en /editorial. Solo un sello a la vez."
        className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
          on ? 'border-brand-primary text-brand-primary' : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-gray-400'
        }`}
      >
        {on ? 'Sello de /editorial ✓' : 'Usar en /editorial'}
      </button>
      {error && <span className="text-xs text-red-500">{error}</span>}
    </>
  );
}
