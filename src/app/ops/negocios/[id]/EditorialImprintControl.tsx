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

// Conexión de MaalCa con Lulu (imprime y envía la venta impresa directa). Muestra si está configurada, si es
// sandbox y si el aviso de cambios de estado está registrado; "Registrar aviso" lo crea en Lulu.
export function LuluControl() {
  const [st, setSt] = useState<{ configured: boolean; sandbox: boolean; webhooks: { id: string; url: string; active: boolean }[]; error: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/ops/lulu', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then(setSt).catch(() => {});
  }, []);

  async function register() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch('/api/ops/lulu', { method: 'POST' });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error?.message ?? 'No se pudo.');
      setSt(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo.');
    } finally {
      setBusy(false);
    }
  }

  if (!st) return null;
  const hook = st.webhooks.some((w) => w.active && w.url.includes('/api/webhooks/lulu'));
  return (
    <span className="flex items-center gap-2 text-xs text-gray-500 dark:text-neutral-400" title="Lulu imprime y envía la venta impresa directa.">
      Lulu: {st.configured ? (st.sandbox ? 'prueba' : 'real') : 'sin configurar'}
      {st.configured && (hook ? ' · avisos ✓' : (
        <button type="button" onClick={register} disabled={busy} className="rounded-full border border-gray-300 dark:border-neutral-700 px-2 py-0.5 hover:border-gray-400 disabled:opacity-50">
          Registrar avisos
        </button>
      ))}
      {(st.error || err) && <span className="text-red-500">{err ?? st.error}</span>}
    </span>
  );
}
