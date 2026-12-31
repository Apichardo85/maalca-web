'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { SpaceTopBarControls } from '@/components/space/SpaceTopBarControls';
import { BusinessSwitcher } from '@/components/space/BusinessSwitcher';
import { UserBadge } from '@/components/space/UserBadge';
import { NotificationBell } from '@/components/space/NotificationBell';
import { SpaceNavList } from '@/components/space/SpaceNavList';
import { buildSpaceNav } from '@/lib/space-nav';
import { cn } from '@/lib/utils';
import type { Plan } from '@/lib/plan-limits';
import type { BusinessType } from '@/lib/templates/registry';
import { isPaidPlan } from '@/lib/plan-limits';

interface Business {
  id: string;
  slug: string;
  name: string;
  plan: Plan;
}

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
  businesses: Business[];
  canCreateMore: boolean;
  /** ISO-2 de la bandera junto a "ES" (Settings.spanishFlag del negocio). */
  spanishFlag?: string | null;
  /** Ver mismo comentario en SpaceSidebar.tsx — control de módulos por afiliado desde /ops. */
  activeModules?: string[];
}

/**
 * Centralized top bar + mobile nav for every /space/[slug]/* page — mounted
 * once from that route's layout.tsx, not per-page. Also carries
 * SpaceTopBarControls (language/theme/logout), which used to be mounted
 * separately in 5 different page components; that duplication was the root
 * cause of the "switcher covers the plan badge" bug. Same hamburger/drawer
 * interaction pattern as the corporate Header.tsx (3-line -> X, blurred
 * overlay, click-outside close, body scroll lock) — reused, not reinvented.
 */
export function SpaceMobileNav({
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
  businesses,
  canCreateMore,
  spanishFlag,
  activeModules,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);

  const current = businesses.find((b) => b.slug === slug);
  const others = businesses.filter((b) => b.slug !== slug);
  const showSwitcher = !!current && (others.length > 0 || canCreateMore);

  // Misma lista que la barra lateral de escritorio (lib/space-nav.ts): ya no se desincronizan.
  const sections = buildSpaceNav({ slug, businessType, language, activeModules, userRole, userProfile });

  // Close the drawer on route change, same as Header.tsx's mobile menu.
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  return (
    <>
      {/* Top bar — mobile hamburger + business name, and SpaceTopBarControls
          which stays visible at every breakpoint. This is now its one mount
          point for the whole /space section. */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 md:justify-end md:border-none md:bg-transparent md:px-6 md:py-4">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="-ml-2 flex-shrink-0 rounded-lg p-2 text-gray-700 transition-colors hover:bg-gray-100 active:scale-95 dark:text-neutral-300 dark:hover:bg-neutral-800"
            aria-label={isOpen ? getText('Cerrar menú', 'Close menu') : getText('Abrir menú', 'Open menu')}
            aria-expanded={isOpen}
          >
            <div className="flex h-5 w-5 flex-col items-center justify-center gap-1.5">
              <span className={cn('block h-0.5 w-5 rounded-full bg-current transition-all duration-300', isOpen && 'translate-y-2 rotate-45')} />
              <span className={cn('block h-0.5 w-5 rounded-full bg-current transition-all duration-300', isOpen && 'opacity-0')} />
              <span className={cn('block h-0.5 w-5 rounded-full bg-current transition-all duration-300', isOpen && '-translate-y-2 -rotate-45')} />
            </div>
          </button>
          <span className="flex min-w-0 items-center gap-1.5 truncate text-sm font-semibold text-gray-900 dark:text-white">
            {primaryColor && (
              <span
                className="h-2 w-2 flex-shrink-0 rounded-full"
                style={{ background: primaryColor }}
                aria-hidden="true"
              />
            )}
            <span className="truncate">{businessName}</span>
          </span>
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          <NotificationBell slug={slug} />
          <div className="hidden md:flex">
            <SpaceTopBarControls spanishFlag={spanishFlag} />
          </div>
        </div>
      </div>

      {/* Drawer — mobile only, mirrors SpaceSidebar's desktop <aside> content
          (business name + plan badge, then the same 5 nav links in the same
          order, active link highlighted the same way). */}
      {isOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div className="animate-fade-in-left absolute bottom-0 left-0 top-0 flex w-72 max-w-[80vw] flex-col bg-white shadow-2xl dark:bg-neutral-900">
            <div className="border-b border-gray-200 px-4 py-5 dark:border-neutral-800">
              {showSwitcher && current ? (
                <BusinessSwitcher current={current} others={others} canCreateMore={canCreateMore} />
              ) : (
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
              )}
              <span
                className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                  isPaidPlan(plan)
                    ? 'bg-brand-primary/10 text-brand-primary'
                    : 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-neutral-400'
                }`}
              >
                {isPaidPlan(plan)
                  ? (String(plan).toLowerCase() === 'enterprise' ? getText('Professional', 'Professional') : getText('Growth', 'Growth'))
                  : getText('Plan Gratis', 'Free Plan')}
              </span>
              <UserBadge fullName={userFullName} avatarUrl={userAvatarUrl} email={userEmail} role={userRole} />
            </div>
            <SpaceNavList sections={sections} slug={slug} className="flex-1 overflow-y-auto" />
            {/* En el celular, idioma, tema y salir viven aquí y no en la barra superior (biblia §4). */}
            <div className="border-t border-neutral-200 px-4 py-3 dark:border-neutral-800 md:hidden">
              <SpaceTopBarControls spanishFlag={spanishFlag} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
