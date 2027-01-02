'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { WorkOrderSummary } from '@/components/equipment/WorkOrderCard';
import { WorkOrderCompleteForm } from '@/components/equipment/WorkOrderCompleteForm';
import { equipApi, ui, type WorkOrder } from '@/lib/equipment';
import { ArrowLeft } from 'lucide-react';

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
        <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold underline" onClick={() => { setOpen(null); setCompleting(false); }}><ArrowLeft className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {t('Mis órdenes', 'My work orders')}</button>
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
      <ModuleIntro
        id="mis-ordenes"
        summary={t(
          'Aquí ves las órdenes de servicio que te asignaron y las cierras desde el teléfono.',
          'Here you see the work orders assigned to you and close them from your phone.',
        )}
        steps={[
          t('Toca una orden para ver el equipo, el cliente y qué hay que hacer.', 'Tap an order to see the equipment, the customer and what needs to be done.'),
          t('Al llegar, toca Empezar.', 'When you arrive, tap Start.'),
          t('Al acabar, toca Terminar y llena lo que aplique: lecturas, piezas usadas, fotos, firma del cliente y qué se hizo.', 'When you are done, tap Finish and fill in what applies: readings, parts used, photos, customer signature and what was done.'),
          t('Toca Terminar orden para cerrarla.', 'Tap Finish work order to close it.'),
        ]}
      />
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
