'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import type { BusinessType } from '@/lib/templates/registry';
import { buildSpaceNav } from '@/lib/space-nav';
import { UserBadge } from './UserBadge';
import { SpaceNavList } from './SpaceNavList';
import { isPaidPlan } from '@/lib/plan-limits';

// Ancho real del sidebar cuando está abierto (coincide con w-60 = 15rem) — se expone como CSS
// var en :root para que el wrapper de contenido en layout.tsx (server component, no puede leer
// useState de acá) sepa cuánto padding-left dejar, sin tener que convertir todo layout.tsx en
// un client component solo por esto.
const OPEN_WIDTH = '15rem';
const STORAGE_KEY = 'space-sidebar-collapsed';

interface Props {
  slug: string;
  businessName: string;
  businessType: BusinessType;
  plan: 'free' | 'entrepreneur' | 'enterprise';
  primaryColor?: string | null;
  userFullName?: string | null;
  userAvatarUrl?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  /** Perfil de acceso (chofer, cajero…): limita las páginas que se muestran. Ver lib/access-profiles.ts. */
  userProfile?: string | null;
  /** Affiliate.modulosActivos ya filtrado por ModuleCatalog.FilterActive — controlado desde
   *  /ops (control de módulos por afiliado). Items sin `token` (Dashboard, Diseñar, Identidad,
   *  Módulos) siempre se muestran; el resto se filtra por esta lista. */
  activeModules?: string[];
}

export function SpaceSidebar({
  slug,
  businessName,
  businessType,
  plan,
  primaryColor,
  userFullName = null,
  userAvatarUrl = null,
  userEmail = null,
  userRole = null,
  userProfile = null,
  activeModules,
}: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => language === 'es' ? es : en;

  // Colapsable en desktop para ahorrar espacio (pedido explícito — antes era imposible
  // ocultarlo). Empieza abierto en el primer render (evita mismatch de hidratación con lo que
  // ya haya en localStorage) y se ajusta apenas monta.
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === '1') setCollapsed(true);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--space-sidebar-w', collapsed ? '0px' : OPEN_WIDTH);
  }, [collapsed]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      return next;
    });
  }

  const sections = buildSpaceNav({ slug, businessType, language, activeModules, userRole, userProfile });

  return (
    <>
      {/*
       * Desktop-only sidebar. The marketing Header (and its hamburger-menu
       * language/theme toggles) is deliberately hidden on /space routes, so
       * this starts at top-0 — each page's own top bar now carries its own
       * SpaceTopBarControls instead of relying on the global Header for that.
       */}
      <aside
        className={`hidden lg:flex fixed top-0 bottom-0 left-0 z-30 flex-col overflow-hidden bg-white dark:bg-neutral-900 border-r border-gray-200 dark:border-neutral-800 transition-[width] duration-200 ${
          collapsed ? 'w-0 border-r-0' : 'w-60'
        }`}
      >
        {/* Business header */}
        <div className="w-60 shrink-0 px-4 py-5 border-b border-gray-200 dark:border-neutral-800">
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-gray-900 dark:text-white">
            {primaryColor && (
              <span
                className="h-2 w-2 flex-shrink-0 rounded-full"
                style={{ background: primaryColor }}
                aria-hidden="true"
              />
            )}
            <span className="truncate">{businessName}</span>
          </p>
          <span
            className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
              isPaidPlan(plan)
                ? 'bg-brand-primary/10 text-brand-primary'
                : 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-neutral-400'
            }`}
          >
            {isPaidPlan(plan)
              ? (String(plan).toLowerCase() === 'enterprise' ? getText('Professional', 'Professional') : getText('Growth', 'Growth'))
              : getText('Plan Gratis', 'Free Plan')}
          </span>
          <UserBadge fullName={userFullName} avatarUrl={userAvatarUrl} email={userEmail} role={userRole} />
        </div>

        {/* Navegación: misma lista que el menú del celular (lib/space-nav.ts). */}
        <SpaceNavList sections={sections} slug={slug} className="w-60 shrink-0 flex-1 overflow-y-auto" />
      </aside>

      {/* Fuera del <aside> a propósito — así no depende de su ancho/overflow y siempre queda
          clickeable, pegado al borde del sidebar (o al borde de la pantalla cuando está
          colapsado). transition-[left] lo acompaña en el mismo movimiento que el ancho del aside. */}
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={collapsed ? getText('Mostrar menú', 'Show menu') : getText('Ocultar menú', 'Hide menu')}
        title={collapsed ? getText('Mostrar menú', 'Show menu') : getText('Ocultar menú', 'Hide menu')}
        className="hidden lg:flex fixed top-20 z-40 h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-500 shadow-sm transition-[left] duration-200 hover:text-gray-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:text-white"
        style={{ left: collapsed ? '0.75rem' : '15rem' }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          className={`h-3 w-3 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
        >
          <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  );
}
