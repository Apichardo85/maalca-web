'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Calculator, ChevronDown, ChevronUp, Clock, ExternalLink, Hourglass, Share2, MessageCircle, Monitor, PackageX, Plus, TriangleExclamationPoint, type LucideIcon } from 'lucide-react';
import { ModuleIcon } from '@/lib/module-icons';
import { buttonClasses } from '@/components/ds/Button';
import { track } from '@/lib/analytics';
import {
  getPlanLimits,
  isNearItemLimit,
  remainingItems,
  type Plan,
} from '@/lib/plan-limits';
import { PRICE_ENTREPRENEUR } from '@/config/pricing';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { CreatingSpaceAnimation } from './CreatingSpaceAnimation';
import { UpgradeModal } from './UpgradeModal';
import { KpiTile, type SpaceKpis } from './KpiTile';
import { MODULE_CATALOG, moduleDescription } from '@/lib/module-catalog';
import { isPaidPlan } from '@/lib/plan-limits';

interface Business {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  plan: Plan;
  whatsapp: string | null;
  primary_color: string | null;
  modulos_activos: string[];
  /** Free plan only — null for paid plans (no trial concept for them). */
  trial_days_remaining: number | null;
}

// Ruta de cada módulo dentro de /space/{slug}. Un token que no esté aquí no genera tarjeta en el Dashboard.
const MODULE_PATH: Record<string, string> = {
  catalog: 'catalog', page: 'design', metrics: 'stats', orders: 'orders', kitchen: 'kitchen', station: 'station',
  pos: 'pos', board: 'board', queue: 'queue', invoices: 'invoices', reservations: 'reservations',
  shipping: 'shipping', contracts: 'contratos', routes: 'reparto', expenses: 'gastos', quality: 'calidad', pricelists: 'price-lists',
  inventory: 'inventory', proposals: 'proposals', staff: 'equipo', workforce: 'equipo', modifiers: 'modifiers',
  appointments: 'agenda', embarques: 'embarques',
};

interface CatalogItem {
  id: string;
  name: string;
  category: string | null;
  is_demo: boolean;
  active: boolean;
}

interface Progress {
  first_product_added: boolean;
  whatsapp_configured: boolean;
  link_shared: boolean;
  /** Not yet deployed to production as of this writing — falls back to whatsapp_configured below. */
  canales_configured?: boolean;
}

interface Props {
  business: Business;
  items: CatalogItem[];
  productCount: number;
  progress: Progress;
  isNew: boolean;
  justUpgraded: boolean;
  publicUrl: string;
  kpis: SpaceKpis;
}

export function SpaceDashboard({
  business,
  items,
  productCount,
  progress,
  isNew,
  justUpgraded,
  publicUrl,
  kpis,
}: Props) {
  const [showAnimation, setShowAnimation] = useState(isNew);
  const [copied, setCopied] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  // Precio de Growth con el nivel del país del negocio; mientras carga (o si falla) se usa el de lista.
  const [growthPrice, setGrowthPrice] = useState<number>(PRICE_ENTREPRENEUR);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/space/${business.slug}/billing/upgrade-price`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d && typeof d.growthMonthlyUsd === 'number' && d.growthMonthlyUsd > 0) setGrowthPrice(d.growthMonthlyUsd); })
      .catch(() => { /* respaldo: precio de lista */ });
    return () => { cancelled = true; };
  }, [business.slug]);
  const [lowStock, setLowStock] = useState<{ count: number; items: { id: string; name: string }[] } | null>(null);

  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => language === 'es' ? es : en;

  const limits = getPlanLimits(business.plan);
  const remaining = remainingItems(business.plan, productCount);
  const showWarning = isNearItemLimit(business.plan, productCount);
  const atLimit = !isPaidPlan(business.plan) && productCount >= limits.itemsPerBusiness;

  // trial_days_remaining is null for paid plans — never shown there. 0 means the trial already
  // expired (editing is blocked API-side); this banner is only the ~7-day-out countdown warning.
  const trialDaysRemaining = business.trial_days_remaining;
  const showTrialWarning = trialDaysRemaining !== null && trialDaysRemaining > 0 && trialDaysRemaining <= 7;
  const trialExpired = trialDaysRemaining !== null && trialDaysRemaining <= 0;

  const demoItems = items.filter((i) => i.is_demo);
  const hasDemoItems = demoItems.length > 0;

  const canalesDone = progress.canales_configured ?? progress.whatsapp_configured;
  const checklistDone = progress.first_product_added && canalesDone && progress.link_shared;
  const [checklistOpen, setChecklistOpen] = useState(!checklistDone);

  const now = new Date();
  const hours = now.getHours();
  const greeting = getText(
    hours < 12 ? 'Buen día' : hours < 19 ? 'Buenas tardes' : 'Buenas noches',
    hours < 12 ? 'Good morning' : hours < 19 ? 'Good afternoon' : 'Good evening',
  );
  const dateLabel = now.toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  useEffect(() => {
    if (showAnimation) {
      const t = setTimeout(() => setShowAnimation(false), 2400);
      return () => clearTimeout(t);
    }
  }, [showAnimation]);

  // Alerta de stock bajo — antes solo se veía entrando a Inventario, ahora se asoma en el Home.
  useEffect(() => {
    if (!business.modulos_activos.includes('inventory')) return;
    fetch(`/api/space/${business.slug}/inventory/summary`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.lowStockCount > 0) {
          setLowStock({ count: data.lowStockCount, items: data.lowStockItems ?? [] });
        }
      })
      .catch(() => {});
  }, [business.slug, business.modulos_activos]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    track('link_copied', { business_id: business.id });

    fetch(`/api/space/${business.slug}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'link_shared' }),
    }).catch(() => {});

    setTimeout(() => setCopied(false), 2000);
  };

  if (showAnimation) {
    return <CreatingSpaceAnimation businessName={business.name} />;
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <main className="px-6 py-8">
        {justUpgraded && (
          <div className="mb-6 rounded-2xl border border-brand-primary bg-brand-primary/5 p-6 text-center">
            <h2 className="text-xl font-semibold text-brand-primary">
              {getText('¡Bienvenido a Growth!', 'Welcome to Growth!')}
            </h2>
            <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">
              {getText(
                'Items ilimitados, pedidos en línea, y todo lo demás están desbloqueados.',
                'Unlimited items, online orders, and everything else is unlocked.',
              )}
            </p>
          </div>
        )}

        {/* Hero header */}
        <div className="relative overflow-hidden rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm">
          <div
            className="absolute inset-0 opacity-[0.07] pointer-events-none"
            style={{ background: 'radial-gradient(ellipse at top right, var(--brand-primary), transparent 60%)' }}
          />
          <div className="relative px-6 sm:px-8 py-6 sm:py-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
                {greeting} · {dateLabel}
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                {business.name}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-neutral-400">
                {getText('Tu negocio está en línea', 'Your business is online')}
              </p>
            </div>
            <a
              href={`/${business.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary', 'md', 'flex-shrink-0')}
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {getText('Ver mi página', 'View my page')}
            </a>
          </div>

          <div className="relative px-6 sm:px-8 pb-6 sm:pb-7">
            <div className="flex items-center gap-2 rounded-lg bg-neutral-50 dark:bg-neutral-800 p-3">
              <code className="flex-1 truncate text-sm text-neutral-700 dark:text-neutral-300">
                {publicUrl}
              </code>
              <button
                onClick={copyLink}
                className="flex-shrink-0 rounded-md bg-white dark:bg-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 shadow-sm ring-1 ring-neutral-200 dark:ring-neutral-600 transition hover:bg-neutral-100 dark:hover:bg-neutral-600"
              >
                {copied ? getText('✓ Copiado', '✓ Copied') : getText('Copiar', 'Copy')}
              </button>
            </div>
          </div>
        </div>

        {/* Enlaces públicos — Ponche, Kiosko y Pantalla son páginas públicas que el equipo o
            los clientes abren directo por URL, pero antes no aparecían en ningún lado del
            panel; había que conocer la ruta exacta de memoria. */}
        {(business.modulos_activos.includes('workforce') ||
          business.modulos_activos.includes('pos') ||
          business.modulos_activos.includes('board')) && (
          <div className="mt-6 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {getText('Enlaces públicos', 'Public links')}
            </h3>
            <p className="mt-0.5 text-xs text-gray-400 dark:text-neutral-500">
              {getText(
                'Pantallas que tu equipo o tus clientes abren directamente, sin pasar por este panel.',
                'Screens your team or customers open directly, without going through this dashboard.',
              )}
            </p>
            <div className="mt-3 space-y-2">
              {business.modulos_activos.includes('workforce') && (
                <PublicLinkRow
                  icon={Clock}
                  label={getText('Ponche (entrada/salida)', 'Clock in/out')}
                  path={`/${business.slug}/ponche`}
                  getText={getText}
                />
              )}
              {business.modulos_activos.includes('pos') && (
                <PublicLinkRow
                  icon={Calculator}
                  label={getText('Kiosko de autopedidos', 'Self-order kiosk')}
                  path={`/${business.slug}/kiosk`}
                  getText={getText}
                />
              )}
              {business.modulos_activos.includes('board') && (
                <PublicLinkRow
                  icon={Monitor}
                  label={getText('Pantalla (menú/catálogo)', 'Screen (menu/catalog)')}
                  path={`/${business.slug}/board`}
                  getText={getText}
                />
              )}
            </div>
          </div>
        )}

        {/* Demo items banner */}
        {isNew && hasDemoItems && (
          <div className="mt-6 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  {getText('Tu página ya se ve poblada', 'Your page already looks populated')}
                </p>
                <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
                  {getText(
                    `Cargamos ${demoItems.length} items de ejemplo — edítalos o elimínalos cuando quieras.`,
                    `We loaded ${demoItems.length} demo items — edit or delete them whenever you want.`,
                  )}
                </p>
              </div>
              <a
                href={`/${business.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses('secondary', 'sm', 'border-warning/50 text-warning hover:bg-warning-soft flex-shrink-0')}
              >
                {getText('Ver', 'View')}
                <ExternalLink className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>

            <div className="mt-4 space-y-2">
              {demoItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl bg-white dark:bg-neutral-800 px-4 py-3 ring-1 ring-amber-200 dark:ring-amber-800/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex-shrink-0 rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                      Demo
                    </span>
                    <span className="truncate text-sm font-medium text-neutral-800 dark:text-neutral-100">
                      {item.name}
                    </span>
                    {item.category && (
                      <span className="hidden truncate text-xs text-neutral-400 dark:text-neutral-500 sm:block">
                        {item.category}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/space/${business.slug}/catalog/${item.id}/edit`}
                    className="inline-flex flex-shrink-0 items-center gap-1.5 text-xs font-medium text-brand-primary hover:underline"
                  >
                    {getText('Editar', 'Edit')}
                    <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>

            <Link
              href={`/space/${business.slug}/catalog/new`}
              className={buttonClasses('primary', 'md', 'mt-4 w-full')}
            >
              {getText('+ Agregar mi primer item real', '+ Add my first real item')}
            </Link>
          </div>
        )}

        {/* Near-limit warning */}
        {showWarning && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-4">
            <TriangleExclamationPoint className="h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={1.75} aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                {getText(
                  `Te quedan ${remaining} ${remaining === 1 ? 'item' : 'items'} en el plan gratis.`,
                  `You have ${remaining} ${remaining === 1 ? 'item' : 'items'} left on the free plan.`,
                )}
              </p>
              <button
                onClick={() => {
                  track('upgrade_clicked', { source: 'warning_banner', business_id: business.id });
                  setShowUpgrade(true);
                }}
                className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary hover:underline"
              >
                {getText('Mejorar a Growth', 'Upgrade to Growth')}
                <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* At-limit card */}
        {atLimit && (
          <div className="mt-6 rounded-2xl border border-brand-primary bg-brand-primary/5 p-6">
            <p className="font-medium text-brand-primary">
              {getText('Estás creciendo', "You're growing")}
            </p>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
              {getText(
                'Llegaste al límite de 10 items. Mejora a Growth para items ilimitados.',
                "You've reached the limit of 10 items. Upgrade to Growth for unlimited items.",
              )}
            </p>
            <button
              onClick={() => {
                track('upgrade_clicked', { source: 'limit_reached', business_id: business.id });
                setShowUpgrade(true);
              }}
              className={buttonClasses('primary', 'md', 'mt-4')}
            >
              {getText(`Mejorar — $${growthPrice}/mes`, `Upgrade — $${growthPrice}/mo`)}
            </button>
          </div>
        )}

        {/* Trial countdown warning (~7 days out) */}
        {showTrialWarning && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-4">
            <Hourglass className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-700 dark:text-amber-300" strokeWidth={1.75} aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                {getText(
                  `Te quedan ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'día' : 'días'} de tu período gratuito.`,
                  `You have ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'day' : 'days'} left of your free trial.`,
                )}
              </p>
              <button
                onClick={() => {
                  track('upgrade_clicked', { source: 'trial_warning_banner', business_id: business.id });
                  setShowUpgrade(true);
                }}
                className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary hover:underline"
              >
                {getText('Mejorar a Growth', 'Upgrade to Growth')}
                <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Trial expired card */}
        {trialExpired && (
          <div className="mt-6 rounded-2xl border border-brand-primary bg-brand-primary/5 p-6">
            <p className="font-medium text-brand-primary">
              {getText('Tu período gratuito terminó', 'Your free trial has ended')}
            </p>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
              {getText(
                'Mejora a Growth para seguir editando tu espacio. Tu página pública sigue funcionando igual mientras tanto.',
                'Upgrade to Growth to keep editing your space. Your public page keeps working the same either way.',
              )}
            </p>
            <button
              onClick={() => {
                track('upgrade_clicked', { source: 'trial_expired', business_id: business.id });
                setShowUpgrade(true);
              }}
              className={buttonClasses('primary', 'md', 'mt-4')}
            >
              {getText(`Mejorar — $${growthPrice}/mes`, `Upgrade — $${growthPrice}/mo`)}
            </button>
          </div>
        )}

        {/* Alerta de stock bajo (Inventario) */}
        {lowStock && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-4">
            <PackageX className="h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={1.75} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                {getText(
                  `${lowStock.count} item(s) de inventario con stock bajo`,
                  `${lowStock.count} inventory item(s) low on stock`,
                )}
              </p>
              <p className="mt-0.5 truncate text-xs text-amber-700 dark:text-amber-300">
                {lowStock.items.slice(0, 3).map((i) => i.name).join(', ')}
                {lowStock.items.length > 3 ? '…' : ''}
              </p>
              <Link
                href={`/space/${business.slug}/inventory`}
                className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary hover:underline"
              >
                {getText('Ver inventario', 'View inventory')}
                <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        {/* KPIs */}
        <section className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiTile
            label={getText('Visitas a mi página', 'Visits to my page')}
            value={kpis.visitas.disponible ? String(kpis.visitas.valor) : null}
          />
          <KpiTile
            label={getText('Items publicados', 'Published items')}
            value={kpis.itemsPublicados.disponible ? String(kpis.itemsPublicados.valor) : null}
            suffix={!isPaidPlan(business.plan) ? ' / 10' : undefined}
          />
          <KpiTile
            label={getText('Escaneos de QR', 'QR scans')}
            value={kpis.escaneosQr.disponible ? String(kpis.escaneosQr.valor) : null}
          />
          <KpiTile
            label={getText('Clics a canales', 'Channel clicks')}
            value={kpis.clicsCanales.disponible ? String(kpis.clicsCanales.valor) : null}
          />
        </section>

        {/* Quick actions + Tu página */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
              {getText('Acciones rápidas', 'Quick actions')}
            </h2>
            <div className="mt-3 space-y-1.5">
              <Link
                href={`/space/${business.slug}/catalog/new`}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {getText('Agregar item', 'Add item')}
              </Link>
              <a
                href={`/${business.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {getText('Ver mi página', 'View my page')}
              </a>
              <Link
                href={`/space/${business.slug}/design?tab=canales`}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {getText('Configurar canales', 'Configure channels')}
              </Link>
              <button
                onClick={copyLink}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {copied ? getText('✓ Link copiado', '✓ Link copied') : getText('Compartir link', 'Share link')}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
              {getText('Tu página', 'Your page')}
            </h2>
            <div className="mt-3 flex items-center gap-3">
              <div
                className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white"
                style={{ backgroundColor: business.primary_color ?? '#045AFE' }}
              >
                {business.name.charAt(0).toUpperCase()}
              </div>
              <code className="min-w-0 flex-1 truncate text-xs text-gray-500 dark:text-neutral-400">
                {publicUrl}
              </code>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <a
                href={`/${business.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center justify-center rounded-lg border border-gray-200 dark:border-neutral-700 px-2 text-center text-xs font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800"
              >
                {getText('Ver', 'View')}
              </a>
              <Link
                href={`/space/${business.slug}/design`}
                className="flex min-h-11 items-center justify-center rounded-lg border border-gray-200 dark:border-neutral-700 px-2 text-center text-xs font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800"
              >
                {getText('Editar', 'Edit')}
              </Link>
              <button
                onClick={copyLink}
                className="flex min-h-11 items-center justify-center rounded-lg border border-gray-200 dark:border-neutral-700 px-2 text-center text-xs font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800"
              >
                {copied ? getText('✓', '✓') : getText('Compartir', 'Share')}
              </button>
            </div>
          </div>
        </section>

        {/* Checklist */}
        <section className="mt-6">
          <button
            onClick={() => setChecklistOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {getText('Próximos pasos', 'Next steps')}
              {checklistDone && ` · ${getText('Completado', 'Done')} ✓`}
            </h2>
            {checklistDone && (
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-400 dark:text-neutral-500">
                {checklistOpen ? getText('Ocultar', 'Hide') : getText('Ver', 'Show')}
                {checklistOpen ? <ChevronUp className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> : <ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />}
              </span>
            )}
          </button>
          {checklistOpen && (
            <div className="mt-3 space-y-2">
              <ChecklistItem
                done={true}
                label={getText('Crea tu espacio', 'Create your space')}
                description={getText('Listo', 'Done')}
              />
              <ChecklistItem
                done={progress.first_product_added}
                label={getText('Edita o agrega tu primer item real', 'Edit or add your first real item')}
                description={getText(
                  'Los items demo no cuentan — agrega el tuyo',
                  "Demo items don't count — add yours",
                )}
                href={`/space/${business.slug}/catalog/new`}
                cta={getText('Agregar', 'Add')}
              />
              <ChecklistItem
                done={canalesDone}
                label={getText('Conecta tus canales', 'Connect your channels')}
                description={getText(
                  'Para que tus clientes te escriban directo',
                  'So your customers can message you directly',
                )}
                href={`/space/${business.slug}/design?tab=canales`}
                cta={getText('Configurar', 'Configure')}
              />
              <ChecklistItem
                done={progress.link_shared}
                label={getText('Comparte tu link', 'Share your link')}
                description={getText(
                  'Pégalo en Instagram, Facebook, WhatsApp',
                  'Paste it on Instagram, Facebook, WhatsApp',
                )}
                onClick={copyLink}
                cta={copied ? getText('✓ Copiado', '✓ Copied') : getText('Copiar link', 'Copy link')}
              />
            </div>
          )}
        </section>

        {/* Módulos activos */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {getText('Tus módulos', 'Your modules')}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Uno por cada módulo activo del negocio (no una lista fija): cada tipo de negocio ve los suyos. */}
            {MODULE_CATALOG.filter((m) => business.modulos_activos.includes(m.token) && MODULE_PATH[m.token] !== undefined).map((m) => {
              const body =
                m.token === 'catalog'
                  ? getText(`${productCount} items publicados`, `${productCount} items published`)
                  : m.token === 'page'
                    ? publicUrl.replace(/^https?:\/\//, '')
                    : m.token === 'metrics' && kpis.visitas.disponible
                      ? getText(`${kpis.visitas.valor} visitas`, `${kpis.visitas.valor} visits`)
                      : moduleDescription(m, business.business_type, language === 'en' ? 'en' : 'es');
              return (
                <ModuleCard
                  key={m.token}
                  token={m.token}
                  title={getText(m.es, m.en)}
                  body={body}
                  href={`/space/${business.slug}/${MODULE_PATH[m.token]}`}
                />
              );
            })}
            <ModuleCard
              token="modules"
              title={getText('Explora más módulos', 'Explore more modules')}
              body={getText('Ve qué más puedes activar →', 'See what else you can activate →')}
              href={`/space/${business.slug}/modules`}
              compact
            />
          </div>
        </section>
      </main>

      {showUpgrade && (
        <UpgradeModal
          businessId={business.id}
          businessSlug={business.slug}
          onClose={() => setShowUpgrade(false)}
        />
      )}
    </div>
  );
}

interface ChecklistItemProps {
  done: boolean;
  label: string;
  description: string;
  href?: string;
  onClick?: () => void;
  cta?: string;
}

function ChecklistItem({ done, label, description, href, onClick, cta }: ChecklistItemProps) {
  const Inner = (
    <div
      className={`flex items-center gap-4 rounded-xl border p-4 transition ${
        done
          ? 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
          : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-600'
      }`}
    >
      <div
        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 ${
          done ? 'border-brand-primary bg-brand-primary' : 'border-neutral-300 dark:border-neutral-600'
        }`}
      >
        {done && (
          <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${
          done ? 'text-neutral-500 dark:text-neutral-500 line-through' : 'text-neutral-900 dark:text-white'
        }`}>
          {label}
        </p>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">{description}</p>
      </div>
      {!done && cta && (
        <span className="inline-flex flex-shrink-0 items-center gap-1.5 text-xs font-medium text-brand-primary">{cta}<ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></span>
      )}
    </div>
  );

  if (href) return <Link href={href}>{Inner}</Link>;
  if (onClick) return <button onClick={onClick} className="block w-full text-left">{Inner}</button>;
  return Inner;
}

interface ModuleCardProps {
  /** Token del módulo (lib/module-icons.tsx); sin token se usa el icono genérico. */
  token: string;
  title: string;
  body: string;
  href: string;
  compact?: boolean;
}

function ModuleCard({ token, title, body, href, compact }: ModuleCardProps) {
  return (
    <Link
      href={href}
      className={`rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm hover:shadow-md transition-shadow ${
        compact ? 'flex items-center gap-3 p-4' : 'p-5'
      }`}
    >
      <ModuleIcon token={token} size={compact ? 'sm' : 'md'} />
      <div className={compact ? 'min-w-0' : 'mt-3'}>
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-gray-500 dark:text-neutral-400">{body}</p>
      </div>
    </Link>
  );
}

interface PublicLinkRowProps {
  icon: LucideIcon;
  label: string;
  /** Relative path, e.g. "/mi-negocio/ponche" — resolved against window.location.origin to copy. */
  path: string;
  getText: (es: string, en: string) => string;
}

function PublicLinkRow({ icon: Icon, label, path, getText }: PublicLinkRowProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex items-center gap-3 rounded-xl bg-gray-50 dark:bg-neutral-800/60 px-3 py-2.5">
      <Icon className="h-5 w-5 flex-shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex-1 truncate text-sm font-medium text-gray-800 dark:text-neutral-200">{label}</span>
      <button
        onClick={copy}
        className={buttonClasses('secondary', 'sm', 'flex-shrink-0')}
      >
        {copied ? getText('✓ Copiado', '✓ Copied') : getText('Copiar', 'Copy')}
      </button>
      <a
        href={path}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses('ghost', 'sm', 'flex-shrink-0')}
      >
        <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {getText('Abrir', 'Open')}
      </a>
    </div>
  );
}
