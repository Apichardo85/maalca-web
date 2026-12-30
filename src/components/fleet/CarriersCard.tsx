'use client';

// Transportistas del negocio y sus despachos (R4 de Rutas y flota): Domex, Vimenpaq, Caribe Tours… cualquiera. Con el
// enlace de rastreo, la guía sale como link para el cliente ({guia} se reemplaza por el número). Se despacha desde
// Pedidos; aquí se ven los despachos y se marcan entregados o devueltos.
import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDate, readApiError } from '@/lib/receivables';
import { safeHttps, type Carrier, type Shipment } from '@/lib/fleet';

const input = 'w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-brand-primary';
const chip = 'min-h-9 rounded-full border border-border px-3 text-xs font-medium text-text-primary hover:border-brand-primary disabled:opacity-50';

export function CarriersCard({ slug, notify }: { slug: string; notify: { success: (m: string) => void; error: (m: string) => void } }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/api/space/${slug}/fleet`;
  const [carriers, setCarriers] = useState<Carrier[] | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [form, setForm] = useState<{ id: string | null; name: string; template: string; phone: string; isActive: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([
        fetch(`${base}/carriers`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
        fetch(`${base}/shipments`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
      ]);
      setCarriers(Array.isArray(c) ? c : []);
      setShipments(Array.isArray(s) ? s : []);
    } catch {
      setCarriers([]);
    }
  }, [base]);

  useEffect(() => { void load(); }, [load]);

  async function send(url: string, method: string, body: unknown, ok: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar.', "Couldn't save.")));
        return false;
      }
      notify.success(ok);
      await load();
      return true;
    } catch {
      notify.error(t('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!form || !form.name.trim()) {
      notify.error(t('Escribe el nombre del transportista.', 'Enter the carrier name.'));
      return;
    }
    const body = { name: form.name.trim(), trackingUrlTemplate: form.template.trim() || null, phone: form.phone.trim() || null, isActive: form.isActive };
    if (await send(form.id ? `${base}/carriers/${form.id}` : `${base}/carriers`, form.id ? 'PUT' : 'POST', body, t('Transportista guardado.', 'Carrier saved.'))) setForm(null);
  }

  const statusLabel: Record<Shipment['status'], string> = {
    shipped: t('En camino', 'In transit'),
    delivered: t('Entregado', 'Delivered'),
    returned: t('Devuelto', 'Returned'),
  };

  if (carriers === null) return null;

  return (
    <section className="mt-8 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-text-primary">{t('Transportistas propios', 'Your carriers')}</h2>
        {!form && (
          <button type="button" onClick={() => setForm({ id: null, name: '', template: '', phone: '', isActive: true })} className={chip}>
            {t('Agregar transportista', 'Add carrier')}
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-text-muted">
        {t(
          'Para despachar con una empresa de envíos con la que tienes cuenta. Al despachar desde Pedidos anotas la guía y el cliente la ve en su seguimiento.',
          'To dispatch with a shipping company you have an account with. When you dispatch from Orders you enter the tracking number and the customer sees it in their tracking.',
        )}
      </p>

      {form && (
        <div className="mt-3 space-y-2">
          <input className={input} placeholder={t('Nombre (ej. Domex)', 'Name (e.g. Domex)')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input
            className={input}
            placeholder={t('Enlace de rastreo con {guia} (opcional)', 'Tracking link with {guia} (optional)')}
            value={form.template}
            onChange={(e) => setForm({ ...form, template: e.target.value })}
          />
          <p className="text-xs text-text-muted">
            {t('Ejemplo: https://empresa.com/rastreo?numero={guia}. Debe empezar con https.', 'Example: https://company.com/track?number={guia}. Must start with https.')}
          </p>
          <input className={input} type="tel" placeholder={t('Teléfono (opcional)', 'Phone (optional)')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          {form.id && (
            <label className="flex items-center gap-2 text-sm text-text-primary">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              {t('Activo', 'Active')}
            </label>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => setForm(null)} className={chip}>{t('Cancelar', 'Cancel')}</button>
            <button type="button" disabled={busy} onClick={save} className="min-h-9 rounded-full bg-brand-primary px-4 text-xs font-semibold text-white disabled:opacity-50">
              {t('Guardar', 'Save')}
            </button>
          </div>
        </div>
      )}

      {carriers.length > 0 && (
        <ul className="mt-3 space-y-2">
          {carriers.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm">
              <span className={`min-w-0 flex-1 break-words ${c.isActive ? 'text-text-primary' : 'text-text-muted line-through'}`}>
                {c.name}{c.phone ? ` · ${c.phone}` : ''}{c.trackingUrlTemplate ? ` · ${t('con rastreo', 'with tracking')}` : ''}
              </span>
              <button type="button" onClick={() => setForm({ id: c.id, name: c.name, template: c.trackingUrlTemplate ?? '', phone: c.phone ?? '', isActive: c.isActive })} className={chip}>
                {t('Editar', 'Edit')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {shipments.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-text-primary">{t('Despachos', 'Dispatches')}</h3>
          <ul className="mt-2 space-y-2">
            {shipments.map((s) => {
              const url = safeHttps(s.trackingUrl);
              return (
                <li key={s.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-text-primary">
                      #{s.orderCode}{s.customerName ? ` · ${s.customerName}` : ''}
                    </span>
                    <span className="text-xs font-semibold text-text-muted">{statusLabel[s.status]}</span>
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    {s.carrierName} · {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{s.trackingNumber}</a> : s.trackingNumber}
                    {' · '}{formatDate(s.shippedAt)}{s.cost != null ? ` · ${s.cost.toFixed(2)}` : ''}
                  </p>
                  {s.status === 'shipped' && (
                    <div className="mt-2 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => send(`${base}/shipments/${s.id}`, 'PATCH', { status: 'delivered' }, t('Marcado entregado.', 'Marked delivered.'))} className={chip}>
                        {t('Entregado', 'Delivered')}
                      </button>
                      <button type="button" disabled={busy} onClick={() => send(`${base}/shipments/${s.id}`, 'PATCH', { status: 'returned' }, t('Marcado devuelto.', 'Marked returned.'))} className={chip}>
                        {t('Devuelto', 'Returned')}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
