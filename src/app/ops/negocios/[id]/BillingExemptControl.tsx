'use client';

import { useState } from 'react';
import type { OpsAffiliate } from '../../types';

// Exoneración de cobro: MaalCa no le cobra el plan ni el setup a este negocio. Con motivo para saber qué se regala
// y por qué ("Regalado" en /ops). Community = MaalCa Comunidad (nonprofits, iglesias, centros comunitarios: el
// voluntariado de MaalCa). Courtesy = cortesía puntual. Incluye 1 pantalla; la 2.ª en adelante se paga normal.
// Solo Owner (lo valida también el API). /ops es admin-only y en español.

const REASONS = [
  { value: 'Community', label: 'MaalCa Comunidad' },
  { value: 'Courtesy', label: 'Cortesía' },
] as const;

const PLANS = [
  { value: 'Entrepreneur', label: 'Growth' },
  { value: 'Enterprise', label: 'Professional' },
] as const;

const date = (s: string) => new Date(s).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function BillingExemptControl({
  affiliate,
  onChange,
}: {
  affiliate: OpsAffiliate;
  onChange: (next: OpsAffiliate) => void;
}) {
  const exempt = !!affiliate.billingExemptReason;
  const [reason, setReason] = useState<string>(affiliate.billingExemptReason ?? 'Community');
  const [plan, setPlan] = useState<string>(affiliate.plan === 'Enterprise' ? 'Enterprise' : 'Entrepreneur');
  const [note, setNote] = useState(affiliate.billingExemptNote ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: 'PUT' | 'DELETE') {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${affiliate.id}/billing-exempt`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ reason, plan, note: note.trim() || null }) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo guardar la exoneración.');
      onChange(data as OpsAffiliate);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setBusy(false);
    }
  }

  const reasonLabel = REASONS.find((r) => r.value === affiliate.billingExemptReason)?.label;

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-neutral-300">Exoneración de cobro</h3>
        {exempt && (
          <span className="rounded-full border border-brand-primary px-2.5 py-0.5 text-xs font-medium text-brand-primary">
            Exonerado · {reasonLabel}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
        No se cobra el plan ni el setup y la prueba no aplica. Incluye 1 pantalla; las demás se pagan normal. Al
        exonerar se le avisa al negocio por correo y en su panel. Si ya paga por Stripe, cancela primero esa suscripción.
      </p>

      <div className="mt-3 rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-gray-500 dark:text-neutral-400">
            Motivo
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
              className="mt-1 w-full rounded-md border border-gray-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-gray-800 dark:text-neutral-100"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-500 dark:text-neutral-400">
            Plan que tendrá
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              disabled={busy}
              className="mt-1 w-full rounded-md border border-gray-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-gray-800 dark:text-neutral-100"
            >
              {PLANS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-500 dark:text-neutral-400">
            Nota (opcional)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              disabled={busy}
              placeholder="Ej. nonprofit 501(c)(3), aprobado por Ciriaco"
              className="mt-1 w-full rounded-md border border-gray-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-gray-800 dark:text-neutral-100"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={() => send('PUT')}
            disabled={busy}
            className="rounded-full bg-brand-primary px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {exempt ? 'Guardar cambios' : 'Exonerar'}
          </button>
          {exempt && (
            <button
              onClick={() => send('DELETE')}
              disabled={busy}
              title="Vuelve a Starter con 30 días de prueba desde hoy (si no paga por Stripe)."
              className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-red-400 hover:text-red-500 disabled:opacity-50"
            >
              Quitar exoneración
            </button>
          )}
          {exempt && affiliate.billingExemptAt && (
            <span className="text-xs text-gray-400 dark:text-neutral-500">Desde {date(affiliate.billingExemptAt)}</span>
          )}
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
