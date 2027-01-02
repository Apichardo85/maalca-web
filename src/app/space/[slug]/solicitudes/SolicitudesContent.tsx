'use client';

// Bandeja de solicitudes: cotizaciones pedidas desde la tienda (Nueva → Respondida → Aceptada / Vencida) y cuentas
// de miembro por aprobar. Reusa ProposalsContent (filtrado a Source = store_request: editar, enviar, PDF) y
// MembersPanel (solo la lista, sin los ajustes del registro).
import { useState, type ComponentProps } from 'react';
import Link from 'next/link';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { ProposalsContent } from '../proposals/ProposalsContent';
import { MembersPanel, type StoreCustomerRow, type StoreSettings } from '../price-lists/MembersPanel';
import type { PriceListRow } from '../price-lists/PriceListsContent';

interface Props {
  slug: string;
  hasQuotes: boolean;
  hasMembers: boolean;
  proposals: ComponentProps<typeof ProposalsContent>;
  lists: PriceListRow[];
  members: StoreCustomerRow[];
  storeSettings: StoreSettings | null;
}

type Tab = 'quotes' | 'members';

export function SolicitudesContent({ slug, hasQuotes, hasMembers, proposals, lists, members, storeSettings }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const newQuotes = proposals.initialProposals.filter((p) => p.source === 'store_request' && p.status === 'Draft').length;
  const pendingMembers = members.filter((m) => m.status === 'pending').length;
  // Abre en la pestaña que tiene algo por atender.
  const [tab, setTab] = useState<Tab>(hasQuotes && (newQuotes > 0 || !hasMembers || pendingMembers === 0) ? 'quotes' : 'members');

  const tabs: { key: Tab; label: string; count: number; show: boolean }[] = [
    { key: 'quotes', label: getText('Cotizaciones', 'Quotes'), count: newQuotes, show: hasQuotes },
    { key: 'members', label: getText('Miembros', 'Members'), count: pendingMembers, show: hasMembers },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <div className="px-6 py-8 max-w-3xl mx-auto">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">{getText('Tu espacio', 'Your space')}</p>
        <h1 className="mt-1 text-2xl font-bold">{getText('Solicitudes', 'Requests')}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'Lo que tus clientes te pidieron desde la página: cotizaciones por responder y cuentas por aprobar.',
            'What your customers asked for on your page: quotes to answer and accounts to approve.',
          )}
        </p>

        <ModuleIntro
          id="solicitudes"
          className="mt-4"
          summary={getText(
            'Aquí llegan las cotizaciones que tus clientes piden desde tu tienda y las cuentas de miembro que esperan tu aprobación.',
            'Quote requests your customers send from your store and member accounts waiting for your approval land here.',
          )}
          steps={[
            getText('En Cotizaciones, las que acaban de llegar salen como Nueva. Ábrela con Editar y complétala.', 'In Quotes, the ones that just arrived show as New. Open one with Edit and complete it.'),
            getText('Pulsa Enviar para mandarle la cotización al cliente; queda como Respondida.', 'Press Send to send the quote to the customer; it shows as Answered.'),
            getText('En Miembros, revisa cada solicitud, elige su lista de precios y pulsa Aprobar o Rechazar.', 'In Members, review each request, pick its price list and press Approve or Reject.'),
            getText('Las propuestas que creas tú no salen aquí: están en Propuestas.', 'Proposals you create yourself are not here: they are in Proposals.'),
          ]}
        />

        <div className="mt-5 flex gap-2" role="tablist">
          {tabs.filter((t) => t.show).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                tab === t.key ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
              }`}
            >
              {t.label}
              {t.count > 0 && (
                <span className={`ml-2 rounded-full px-1.5 py-0.5 text-xs ${tab === t.key ? 'bg-brand-primary/15' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>{t.count}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'quotes' && hasQuotes && (
          <div className="mt-4">
            <ProposalsContent {...proposals} sourceFilter="store_request" />
            <p className="mt-6 text-xs text-gray-500 dark:text-neutral-400">
              {getText('Las propuestas que creas tú están en', 'Proposals you create are in')}{' '}
              <Link href={`/space/${slug}/proposals`} className="font-semibold text-brand-primary hover:underline">{getText('Propuestas', 'Proposals')}</Link>.
            </p>
          </div>
        )}

        {tab === 'members' && hasMembers && (
          <MembersPanel
            slug={slug}
            lists={lists}
            initialMembers={members}
            initialSettings={storeSettings}
            getText={getText}
            language={language === 'en' ? 'en' : 'es'}
            onError={(m) => toast.error(m)}
            onSuccess={(m) => toast.success(m)}
            inboxMode
          />
        )}
      </div>
    </div>
  );
}
