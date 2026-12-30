'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { WorkOrderSummary } from '@/components/equipment/WorkOrderCard';
import { WorkOrderCompleteForm } from '@/components/equipment/WorkOrderCompleteForm';
import { equipApi, ui, type WorkOrder } from '@/lib/equipment';

// Hoja del técnico: sus órdenes abiertas por fecha; abrir una, empezarla y terminarla con lecturas, piezas, fotos y firma.
export function MisOrdenesContent({ slug }: { slug: string }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<WorkOrder | null>(null);
  const [completing, setCompleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOrders(await equipApi<WorkOrder[]>(slug, 'work-orders/mine'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  const start = async (o: WorkOrder) => {
    setError(null);
    try {
      setOpen(await equipApi<WorkOrder>(slug, `work-orders/${o.id}/start`, 'POST', {}));
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (open) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-4">
        <button type="button" className="text-sm font-semibold underline" onClick={() => { setOpen(null); setCompleting(false); }}>← {t('Mis órdenes', 'My work orders')}</button>
        <div className={ui.card}><WorkOrderSummary order={open} language={language} full /></div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {completing ? (
          <div className={ui.card}>
            <WorkOrderCompleteForm slug={slug} order={open} language={language} onCancel={() => setCompleting(false)}
              onDone={() => { setOpen(null); setCompleting(false); setMessage(t('Orden terminada.', 'Work order finished.')); void load(); }} />
          </div>
        ) : (
          <div className="flex gap-2">
            {open.status !== 'in_progress' && <button type="button" className={ui.secondary} onClick={() => start(open)}>{t('Empezar', 'Start')}</button>}
            <button type="button" className={ui.primary} onClick={() => setCompleting(true)}>{t('Terminar', 'Finish')}</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-xl font-bold">{t('Mis órdenes', 'My work orders')}</h1>
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">{message}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {loading ? <p className={ui.muted}>{t('Cargando…', 'Loading…')}</p>
        : orders.length === 0 ? (
          <div className={ui.card}>
            <p className="text-sm">{t('No tienes órdenes abiertas.', 'You have no open work orders.')}</p>
            <p className={ui.muted}>{t('Si esperabas alguna, pide al dueño que te la asigne y que tu cuenta esté enlazada a tu ficha del equipo.', 'If you expected one, ask the owner to assign it and to link your account to your team profile.')}</p>
          </div>
        ) : orders.map((o) => (
          <button key={o.id} type="button" className={`${ui.card} block w-full text-left`} onClick={() => { setMessage(null); setOpen(o); }}>
            <WorkOrderSummary order={o} language={language} />
          </button>
        ))}
    </div>
  );
}
