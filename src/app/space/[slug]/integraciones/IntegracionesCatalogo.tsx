'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Clover, Megaphone, Package, Plug, type LucideIcon } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';

// Capa común de integraciones (F0): todos los proveedores en un solo lugar, con el estado de la conexión del negocio,
// el último error y los trabajos que fallaron para reintentarlos. Conectar cada proveedor sigue en su pantalla propia
// (Clover aquí abajo, United Bridge en Envíos, Facebook lo conecta el equipo de MaalCa).

interface ConnectionSummary {
  id: string;
  status: string;
  isActive: boolean;
  lastError: string | null;
  lastSyncAt: string | null;
  credentialsLast4: string | null;
  externalName: string | null;
  connectedAt: string;
  failedJobs: number;
  deadJobs: number;
}
interface ProviderCard {
  key: string;
  name: string;
  category: string;
  capabilities: string[];
  authKind: string;
  connection: ConnectionSummary | null;
}
interface Job {
  id: string;
  providerKey: string;
  operation: string;
  capability: string;
  status: string;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string;
  createdAt: string;
  completedAt: string | null;
}

const CATEGORY: Record<string, [string, string]> = {
  Pos: ['Cobro en mostrador', 'In-store payments'],
  OnlinePayment: ['Cobro en línea', 'Online payments'],
  Delivery: ['Delivery', 'Delivery'],
  Shipping: ['Envíos', 'Shipping'],
  Accounting: ['Contabilidad', 'Accounting'],
  Fiscal: ['Comprobantes fiscales', 'Tax documents'],
  Social: ['Redes sociales', 'Social media'],
};
const CAPABILITY: Record<string, [string, string]> = {
  PosSales: ['Ventas del local', 'In-store sales'],
  CatalogSync: ['Catálogo', 'Catalog'],
  InventorySync: ['Inventario', 'Inventory'],
  OnlinePayment: ['Cobro en línea', 'Online payments'],
  InPersonPayment: ['Cobro presencial', 'In-person payments'],
  DeliveryDispatch: ['Despacho de entregas', 'Delivery dispatch'],
  ShippingLabel: ['Etiquetas de envío', 'Shipping labels'],
  AccountingSink: ['Asientos contables', 'Accounting entries'],
  FiscalDocuments: ['e-CF', 'e-invoices'],
  SocialPublish: ['Publicaciones', 'Posts'],
};
const LOGO: Record<string, LucideIcon> = { clover: Clover, unitedbridge: Package, facebook: Megaphone };

function ProviderLogo({ providerKey }: { providerKey: string }) {
  const Icon = LOGO[providerKey] ?? Plug;
  return <Icon className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />;
}

const card = 'rounded-2xl border border-border bg-surface p-4';
const h2 = 'text-xs font-bold uppercase tracking-widest text-text-muted';
const ghostBtn = buttonClasses('secondary', 'md');

export function IntegracionesCatalogo({ slug }: { slug: string }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const pair = (p: [string, string] | undefined, fallback: string) => (p ? getText(p[0], p[1]) : fallback);
  const toast = useToast();
  const locale = language === 'es' ? 'es-DO' : 'en-US';

  const [providers, setProviders] = useState<ProviderCard[] | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/space/${slug}/integrations`, { cache: 'no-store' });
      if (!r.ok) { setError(true); return; }
      const data = await r.json();
      const list: ProviderCard[] = data?.providers ?? [];
      setProviders(list);
      setError(false);
      const pending = list.some((p) => (p.connection?.failedJobs ?? 0) + (p.connection?.deadJobs ?? 0) > 0);
      if (!pending) { setJobs([]); return; }
      const [dead, failed] = await Promise.all(
        ['Dead', 'Failed'].map((s) => fetch(`/api/space/${slug}/integrations/jobs?status=${s}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : []))),
      );
      setJobs([...(dead as Job[]), ...(failed as Job[])]);
    } catch {
      setError(true);
    }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  const retry = async (jobId: string) => {
    setRetrying(jobId);
    try {
      const r = await fetch(`/api/space/${slug}/integrations/jobs/${jobId}/retry`, { method: 'POST' });
      if (r.ok) {
        toast.success(getText('Vuelve a intentarse en unos segundos.', 'It will be retried in a few seconds.'));
        await load();
      } else {
        const data = await r.json().catch(() => null);
        toast.error(data?.error?.message ?? getText('No se pudo reintentar.', "Couldn't retry."));
      }
    } finally {
      setRetrying(null);
    }
  };

  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : null);

  const statusBadge = (c: ConnectionSummary | null) => {
    if (!c) return <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">{getText('Sin conectar', 'Not connected')}</span>;
    if (!c.isActive) return <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">{getText('Pausada', 'Paused')}</span>;
    if (c.status === 'error' || c.deadJobs > 0)
      return <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">{getText('Con error', 'Error')}</span>;
    return <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-semibold text-white">{getText('Conectada', 'Connected')}</span>;
  };

  // Dónde se conecta cada proveedor hoy. Un proveedor nuevo agrega su línea aquí cuando tenga pantalla.
  const action = (p: ProviderCard) => {
    switch (p.key) {
      case 'clover':
        return <a href="#clover" className={ghostBtn}>{p.connection ? getText('Ver ventas', 'View sales') : getText('Conectar', 'Connect')}</a>;
      case 'unitedbridge':
        return <Link href={`/space/${slug}/shipping`} className={ghostBtn}>{getText('Configurar en Envíos', 'Set up in Shipping')}</Link>;
      case 'facebook':
        return <span className="text-xs text-text-muted">{getText('La conecta el equipo de MaalCa', 'Connected by the MaalCa team')}</span>;
      default:
        return null;
    }
  };

  if (error) {
    return (
      <section className={card}>
        <p className="text-sm text-text-secondary">{getText('No se pudo cargar el estado de las integraciones.', "Couldn't load integration status.")}</p>
        <button className={buttonClasses('secondary', 'md', 'mt-3')} onClick={load}>{getText('Reintentar', 'Retry')}</button>
      </section>
    );
  }
  if (!providers) return <p className="text-sm text-text-muted">{getText('Cargando integraciones…', 'Loading integrations…')}</p>;

  const categories = Array.from(new Set(providers.map((p) => p.category)));
  const nameOf = (key: string) => providers.find((p) => p.key === key)?.name ?? key;

  return (
    <div className="space-y-4">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <p className="text-sm text-text-secondary">
        {getText(
          'MaalCa se conecta con lo que tu negocio ya usa. Aquí ves cada conexión, si está funcionando y qué falló.',
          'MaalCa connects to what your business already uses. Here you see each connection, whether it works and what failed.',
        )}
      </p>

      {categories.map((cat) => (
        <section key={cat} className="space-y-2">
          <h2 className={h2}>{pair(CATEGORY[cat], cat)}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {providers.filter((p) => p.category === cat).map((p) => (
              <div key={p.key} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-base font-semibold text-text-primary"><ProviderLogo providerKey={p.key} />{p.name}</p>
                    <p className="mt-0.5 text-xs text-text-muted">{p.capabilities.map((c) => pair(CAPABILITY[c], c)).join(' · ')}</p>
                  </div>
                  {statusBadge(p.connection)}
                </div>
                {p.connection && (
                  <div className="mt-3 space-y-1 text-xs text-text-secondary">
                    {p.connection.externalName && <p>{p.connection.externalName}</p>}
                    {p.connection.credentialsLast4 && <p>{getText('Credencial terminada en', 'Credential ending in')} {p.connection.credentialsLast4}</p>}
                    {p.connection.lastSyncAt && <p>{getText('Último uso', 'Last used')}: {when(p.connection.lastSyncAt)}</p>}
                    {p.connection.lastError && <p className="text-red-600">{p.connection.lastError}</p>}
                  </div>
                )}
                <div className="mt-3">{action(p)}</div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {jobs.length > 0 && (
        <section className={card}>
          <h2 className={h2}>{getText('Lo que falló', 'What failed')}</h2>
          <ul className="mt-3 divide-y divide-border">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-text-primary">{nameOf(j.providerKey)} · {pair(CAPABILITY[j.capability], j.capability)}</p>
                  {j.lastError && <p className="mt-0.5 text-xs text-red-600">{j.lastError}</p>}
                  <p className="mt-0.5 text-xs text-text-muted">
                    {j.status === 'Dead'
                      ? getText(`Se detuvo tras ${j.attempts} intentos`, `Stopped after ${j.attempts} attempts`)
                      : getText(`Próximo intento: ${when(j.nextAttemptAt)}`, `Next attempt: ${when(j.nextAttemptAt)}`)}
                  </p>
                </div>
                <button className={ghostBtn} disabled={retrying === j.id} onClick={() => retry(j.id)}>
                  {retrying === j.id ? getText('Reintentando…', 'Retrying…') : getText('Reintentar', 'Retry')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
