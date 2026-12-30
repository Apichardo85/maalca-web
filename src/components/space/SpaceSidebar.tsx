'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { canOpenPage, pageOfPath } from '@/lib/access-profiles';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { CATALOG_NAV_LABELS, type BusinessType } from '@/lib/templates/registry';
import { UserBadge } from './UserBadge';
import { useNotifications } from './NotificationsProvider';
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
  const pathname = usePathname();
  const { badgeForHref } = useNotifications();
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

  const catalogLabel = CATALOG_NAV_LABELS[businessType][language];

  const allNavItems: { label: string; icon: string; href: string; token?: string }[] = [
    { label: getText('Dashboard', 'Dashboard'),               icon: '🏠', href: `/space/${slug}` },
    { label: getText('Diseñar mi Espacio', 'Design my Space'), icon: '🎨', href: `/space/${slug}/design` },
    { label: getText('Identidad', 'Identity'),                icon: '🪪', href: `/space/${slug}/identidad` },
    // Community ya no usa el catalogo generico (backlog 2026-09-26, ver CommunityProgram.cs) --
    // "Programas" tiene su propia entidad/pagina mas abajo, así que el item de Catalogo se
    // oculta acá en vez de apuntar a /catalog (que seguiría existiendo pero vacío para ellos).
    ...(businessType !== 'community'
      ? [{ label: catalogLabel, icon: '📦', href: `/space/${slug}/catalog`, token: 'catalog' }]
      : []),
    // Dealer (autoventa): su inventario de vehículos reemplaza al catálogo (módulo 'vehicles', ver VehicleListing en el API).
    { label: getText('Vehículos', 'Vehicles'), icon: '🚗', href: `/space/${slug}/vehicles`, token: 'vehicles' },
    // Creator (autor): obras, capítulos y lectura gratis (módulo 'works', ver Work.cs en el API).
    { label: getText('Obras', 'Works'), icon: '📖', href: `/space/${slug}/works`, token: 'works' },
    { label: getText('Lectores', 'Readers'), icon: '✉️', href: `/space/${slug}/readers`, token: 'readers' },
    // Sello editorial (publisher): autores con contrato y obras del sello. Sin token: es parte fija del tipo Publisher.
    ...(businessType === 'publisher'
      ? [{ label: getText('Sello', 'Imprint'), icon: '📚', href: `/space/${slug}/imprint` }]
      : []),
    // Página literaria (foto, texto, fragmento; en un sello, su texto y cómo publicar). Solo autores y sellos.
    ...(businessType === 'creator' || businessType === 'publisher'
      ? [{ label: businessType === 'publisher' ? getText('Página del sello', 'Imprint page') : getText('Página de autor', 'Author page'), icon: '🪶', href: `/space/${slug}/pagina` }]
      : []),
    // Calculadora de impacto (insumos -> recetas -> combos -> servir) — solo Community, ver
    // CommunityService.cs / ImpactContent.tsx. Sin token: no hay modulo activable/desactivable
    // para esto todavia, es parte fija del businessType Community.
    ...(businessType === 'community'
      ? [{ label: getText('Calculadora de impacto', 'Impact calculator'), icon: '🍲', href: `/space/${slug}/impact` }]
      : []),
    // Programas -- rediseno backlog 2026-09-26 (ver CommunityProgram.cs), reemplaza el item de
    // Catalogo de arriba para Community. Igual patron que Eventos: entidad propia, sin token
    // (no es un modulo activable/desactivable, es parte fija del businessType Community).
    ...(businessType === 'community'
      ? [{ label: getText('Programas', 'Programs'), icon: '📦', href: `/space/${slug}/programs` }]
      : []),
    // Eventos/Actividades (backlog 2026-09-25, ver Activity.cs) — igual que Impacto, entidad
    // transversal en el backend pero lanzamiento inicial solo Community en el nav.
    ...(businessType === 'community'
      ? [{ label: getText('Eventos', 'Events'), icon: '📅', href: `/space/${slug}/activities` }]
      : []),
    // Inscripciones (voluntarios + registros a eventos) -- entidad CommunitySignup, solo Community.
    // Sin token: parte fija del businessType, igual que Programas y Eventos. El badge sale del
    // aviso "signup" (ver NOTIFICATION_MODULE_ROUTES).
    ...(businessType === 'community'
      ? [{ label: getText('Inscripciones', 'Sign-ups'), icon: '🙋', href: `/space/${slug}/inscripciones` }]
      : []),
    { label: getText('Pedidos', 'Orders'),                    icon: '🧾', href: `/space/${slug}/orders`, token: 'orders' },
    // Cocina/Fila/Facturas/Propuestas: antes filtrados acá por businessType, duplicando (y
    // desincronizados con) el gate real de la página, que ya es por módulo activo (ver
    // kitchen|queue|invoices|proposals/page.tsx). Con el hardcode acá, activar el módulo desde
    // /ops para un tipo de negocio atípico dejaba la página alcanzable pero sin link en el nav.
    // El filtro de abajo (activeModules.includes(token)) ya hace el trabajo real.
    { label: getText('Cocina', 'Kitchen'), icon: '🍳', href: `/space/${slug}/kitchen`, token: 'kitchen' },
    { label: getText('Estación', 'Station'), icon: '🔔', href: `/space/${slug}/station`, token: 'station' },
    // POS — restaurante y retail cobran en el local con items de precio fijo. Servicios/Barbería
    // cobran al final de una cita (no aplica un mostrador de venta libre) y se suman después si
    // hace falta.
    ...(['restaurant', 'retail'].includes(businessType)
      ? [{ label: getText('Punto de venta', 'Point of sale'), icon: '🧮', href: `/space/${slug}/pos`, token: 'pos' }]
      : []),
    // Inventario de insumos/consumibles — solo Restaurante/Retail (mismo criterio que POS), ver
    // InventoryItem en el backend y ModuleCatalog.DefaultBusinessTypes.
    ...(['restaurant', 'retail'].includes(businessType)
      ? [{ label: getText('Inventario', 'Inventory'), icon: '📋', href: `/space/${slug}/inventory`, token: 'inventory' }]
      : []),
    // Tienda (Retail): envíos a domicilio y listas de precio (miembro/mayorista). El gate real es el token.
    ...(businessType === 'retail'
      ? [
          { label: getText('Envíos', 'Shipping'), icon: '📦', href: `/space/${slug}/shipping`, token: 'shipping' },
          { label: getText('Integraciones', 'Integrations'), icon: '🔌', href: `/space/${slug}/integraciones`, token: 'orders' },
          { label: getText('Listas de precio', 'Price lists'), icon: '🏷️', href: `/space/${slug}/price-lists`, token: 'pricelists' },
        ]
      : []),
    // Guarniciones/modificadores reusables (ej. "Guarnición" con precios reales de
    // Acompañantes) — solo Restaurante, ver ModifierGroup en el backend.
    ...(businessType === 'restaurant'
      ? [{ label: getText('Guarniciones', 'Modifiers'), icon: '🧂', href: `/space/${slug}/modifiers`, token: 'modifiers' }]
      : []),
    { label: getText('Fila de espera', 'Waiting queue'), icon: '🪑', href: `/space/${slug}/queue`, token: 'queue' },
    // Facturas por trabajo realizado. No confundir con "Facturación" (sin token: siempre visible) más
    // abajo, que es el plan/pago con MaalCa.
    { label: getText('Facturas', 'Invoices'), icon: '🧾', href: `/space/${slug}/invoices`, token: 'invoices' },
    { label: getText('Contratos y cobros', 'Contracts & collections'), icon: '📑', href: `/space/${slug}/contratos`, token: 'contracts' },
    { label: getText('Operación hoy', "Today's operation"), icon: '📈', href: `/space/${slug}/tablero`, token: 'routes' },
    // Negocios con pedidos pero sin rutas: la misma página muestra el tablero de pedidos del día.
    ...(activeModules && !activeModules.includes('routes')
      ? [{ label: getText('Operación hoy', "Today's operation"), icon: '📈', href: `/space/${slug}/tablero`, token: 'orders' }]
      : []),
    { label: getText('Embarques', 'Cargo pickups'), icon: '🚢', href: `/space/${slug}/embarques`, token: 'embarques' },
    // La hoja del chofer es la misma con reparto o con embarques; un solo enlace aunque tenga los dos módulos.
    { label: getText('Mis rutas', 'My routes'), icon: '🚚', href: `/space/${slug}/ruta`, token: activeModules?.includes('routes') === false ? 'embarques' : 'routes' },
    { label: getText('Reparto (admin)', 'Delivery (admin)'), icon: '📦', href: `/space/${slug}/reparto`, token: 'routes' },
    { label: getText('Gastos y utilidad', 'Expenses & profit'), icon: '💸', href: `/space/${slug}/gastos`, token: 'expenses' },
    { label: getText('Factura electrónica', 'E-invoicing'), icon: '🧾', href: `/space/${slug}/fiscal`, token: 'fiscal' },
    { label: getText('Calidad del agua', 'Water quality'), icon: '💧', href: `/space/${slug}/calidad`, token: 'quality' },
    // Equipos (sedes, equipos con serie, rentas, planes de Calidad), sus órdenes de servicio y la hoja del técnico.
    { label: getText('Equipos', 'Equipment'), icon: '🛠️', href: `/space/${slug}/equipos`, token: 'equipment' },
    { label: getText('Órdenes de servicio', 'Work orders'), icon: '🧰', href: `/space/${slug}/ordenes`, token: 'equipment' },
    { label: getText('Mis órdenes', 'My work orders'), icon: '🔧', href: `/space/${slug}/mis-ordenes`, token: 'equipment' },
    // Registro de servicios (ServiceLog.cs): el contador de la tablet y, para dueño/gerente, la configuración e historial.
    { label: getText('Contador', 'Counter'), icon: '🧮', href: `/space/${slug}/contador`, token: 'servicelog' },
    { label: getText('Registro de servicios', 'Service log'), icon: '📒', href: `/space/${slug}/servicios`, token: 'servicelog' },
    { label: getText('Propuestas', 'Proposals'), icon: '✍️', href: `/space/${slug}/proposals`, token: 'proposals' },
    // Bandeja de Solicitudes (cotizaciones de la tienda + miembros por aprobar): sin token propio, sale con Propuestas o
    // con Listas de precio. El número es lo que espera respuesta (ver NotificationsProvider).
    ...(activeModules?.some((m) => m === 'proposals' || m === 'pricelists')
      ? [{ label: getText('Solicitudes', 'Requests'), icon: '📥', href: `/space/${slug}/solicitudes` }]
      : []),
    { label: getText('Pantalla', 'Screen'),                   icon: '📺', href: `/space/${slug}/board`, token: 'board' },
    // Equipo (Personal + Equipo unificados): staff que atiende clientes y/o tiene acceso al
    // dashboard, todo en una sola pantalla. Lo ve cualquier rol, aunque solo Owner/Manager
    // pueden editar y solo Owner administra accesos de dashboard (ver gating en la página).
    { label: getText('Equipo', 'Team'),                       icon: '👥', href: `/space/${slug}/equipo`, token: 'staff' },
    // Restaurante usa Reservas (mesas), no Agenda — son objetos distintos a propósito, ver
    // docs/audits/business-type-flows-audit.md y TableReservation.cs.
    ...(businessType === 'restaurant'
      ? [{ label: getText('Reservas', 'Reservations'), icon: '🍽️', href: `/space/${slug}/reservations`, token: 'reservations' }]
      : []),
    // Agenda no aplica a Retail/Creator/Publisher/Restaurant — Restaurant tiene su propio flujo
    // de Reservas justo arriba; los demás no reservan citas en absoluto.
    ...(!['retail', 'creator', 'publisher', 'restaurant'].includes(businessType)
      ? [{ label: getText('Agenda', 'Agenda'), icon: '🗓️', href: `/space/${slug}/agenda`, token: 'appointments' }]
      : []),
    // Clientes (tarea #249) — sin token: es transversal a todo tipo de negocio (a diferencia de
    // Agenda/Reservas/Fila, que son por tipo), y el backend ya no tenía ningún gating de plan
    // para /customers, así que no tenía sentido inventarle uno acá.
    { label: getText('Clientes', 'Customers'),                icon: '🗂️', href: `/space/${slug}/clientes` },
    { label: getText('Módulos', 'Modules'),                   icon: '🧩', href: `/space/${slug}/modules` },
    { label: getText('Estadísticas', 'Stats'),                icon: '📊', href: `/space/${slug}/stats`, token: 'metrics' },
    { label: getText('Facturación', 'Billing'),               icon: '💳', href: `/space/${slug}/settings` },
  ];

  // Sin activeModules (undefined) no filtra nada — evita romper cualquier consumidor viejo que
  // todavía no pase la prop. Con la lista presente, un item sin token siempre pasa; uno con
  // token solo se muestra si MaalCa lo dejó activo para este afiliado (ver /ops).
  const navItems = (activeModules
    ? allNavItems.filter((item) => !item.token || activeModules.includes(item.token))
    : allNavItems
  ).filter((item) => canOpenPage(userRole, userProfile, pageOfPath(item.href)));

  const isActive = (href: string) => {
    if (href === `/space/${slug}`) return pathname === href;
    return pathname.startsWith(href);
  };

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

        {/* Navigation */}
        <nav className="w-60 shrink-0 flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
          {navItems.map((mod) => {
            const active = isActive(mod.href);
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-brand-primary text-white'
                    : 'text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <span className="text-base">{mod.icon}</span>
                <span className="flex-1">{mod.label}</span>
                {badgeForHref(mod.href) > 0 && (
                  <span className="ml-auto min-w-[1.25rem] rounded-full bg-red-500 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                    {badgeForHref(mod.href)}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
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
