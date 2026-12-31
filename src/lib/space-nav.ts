// Navegación del panel del dueño (/space/[slug]): UNA sola lista, que dibujan la barra lateral de escritorio
// (SpaceSidebar) y el menú del celular (SpaceMobileNav). Antes cada uno tenía su propia copia y se
// desincronizaron (el celular no mostraba Programas, Eventos, Inscripciones ni Calculadora de impacto).
// Agregar una página al panel = agregarla aquí. Ver docs/design/biblia.md §3.
//
// Reglas de visibilidad (las mismas de siempre):
//  - `token`: la página es de un módulo; solo se muestra si MaalCa lo dejó activo para el negocio (activeModules,
//    controlado desde /ops). Sin token = siempre visible para ese tipo de negocio.
//  - Además se filtra por perfil de acceso (chofer, cajero…) con canOpenPage.
import type { LucideIcon } from 'lucide-react';
import {
  Armchair,
  BellRing,
  BookOpen,
  Calculator,
  CalendarDays,
  Car,
  ChartColumn,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  Contact,
  CreditCard,
  Droplets,
  Feather,
  FilePen,
  FileText,
  Gauge,
  HandHeart,
  House,
  IdCard,
  Inbox,
  Library,
  ListPlus,
  Mail,
  Monitor,
  NotebookText,
  Package,
  Palette,
  PenLine,
  Plug,
  ReceiptText,
  Route,
  Ship,
  Soup,
  Tags,
  Truck,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wallet,
  Wrench,
  Blocks,
  CalendarHeart,
} from 'lucide-react';
import { canOpenPage, pageOfPath } from '@/lib/access-profiles';
import { CATALOG_NAV_LABELS, type BusinessType } from '@/lib/templates/registry';

export interface SpaceNavItem {
  label: string;
  icon: LucideIcon;
  href: string;
  token?: string;
}

export interface SpaceNavSection {
  key: 'home' | 'page' | 'sell' | 'operate' | 'admin';
  /** Vacío para la sección de inicio (Dashboard), que no lleva título. */
  label: string;
  items: SpaceNavItem[];
}

interface BuildArgs {
  slug: string;
  businessType: BusinessType;
  language: 'es' | 'en';
  activeModules?: string[];
  userRole?: string | null;
  userProfile?: string | null;
}

export function buildSpaceNav({ slug, businessType, language, activeModules, userRole = null, userProfile = null }: BuildArgs): SpaceNavSection[] {
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/space/${slug}`;
  const is = (...types: BusinessType[]) => types.includes(businessType);

  const sections: SpaceNavSection[] = [
    {
      key: 'home',
      label: '',
      items: [{ label: t('Inicio', 'Home'), icon: House, href: base }],
    },
    {
      key: 'page',
      label: t('Mi página', 'My page'),
      items: [
        { label: t('Diseñar mi espacio', 'Design my space'), icon: Palette, href: `${base}/design` },
        { label: t('Identidad', 'Identity'), icon: IdCard, href: `${base}/identidad` },
        // Página literaria: solo autores y sellos.
        ...(is('creator', 'publisher')
          ? [{ label: is('publisher') ? t('Página del sello', 'Imprint page') : t('Página de autor', 'Author page'), icon: Feather, href: `${base}/pagina` }]
          : []),
        { label: t('Pantalla', 'Screen'), icon: Monitor, href: `${base}/board`, token: 'board' },
      ],
    },
    {
      key: 'sell',
      label: t('Vender', 'Sell'),
      items: [
        // Community no usa el catálogo genérico: tiene Programas (sección Operar).
        ...(!is('community') ? [{ label: CATALOG_NAV_LABELS[businessType][language], icon: Package, href: `${base}/catalog`, token: 'catalog' }] : []),
        { label: t('Vehículos', 'Vehicles'), icon: Car, href: `${base}/vehicles`, token: 'vehicles' },
        { label: t('Obras', 'Works'), icon: BookOpen, href: `${base}/works`, token: 'works' },
        { label: t('Lectores', 'Readers'), icon: Mail, href: `${base}/readers`, token: 'readers' },
        ...(is('publisher') ? [{ label: t('Sello', 'Imprint'), icon: Library, href: `${base}/imprint` }] : []),
        { label: t('Pedidos', 'Orders'), icon: ReceiptText, href: `${base}/orders`, token: 'orders' },
        ...(is('restaurant', 'retail') ? [{ label: t('Punto de venta', 'Point of sale'), icon: Calculator, href: `${base}/pos`, token: 'pos' }] : []),
        { label: t('Cocina', 'Kitchen'), icon: ChefHat, href: `${base}/kitchen`, token: 'kitchen' },
        { label: t('Estación', 'Station'), icon: BellRing, href: `${base}/station`, token: 'station' },
        ...(is('restaurant') ? [{ label: t('Guarniciones', 'Modifiers'), icon: ListPlus, href: `${base}/modifiers`, token: 'modifiers' }] : []),
        ...(is('restaurant') ? [{ label: t('Reservas', 'Reservations'), icon: UtensilsCrossed, href: `${base}/reservations`, token: 'reservations' }] : []),
        // Agenda no aplica a Retail/Creator/Publisher/Restaurant (Restaurant usa Reservas).
        ...(!is('retail', 'creator', 'publisher', 'restaurant') ? [{ label: t('Agenda', 'Agenda'), icon: CalendarDays, href: `${base}/agenda`, token: 'appointments' }] : []),
        { label: t('Fila de espera', 'Waiting queue'), icon: Armchair, href: `${base}/queue`, token: 'queue' },
        { label: t('Propuestas', 'Proposals'), icon: PenLine, href: `${base}/proposals`, token: 'proposals' },
        // Bandeja de Solicitudes: sin token propio, sale con Propuestas o con Listas de precio.
        ...(activeModules?.some((m) => m === 'proposals' || m === 'pricelists') ? [{ label: t('Solicitudes', 'Requests'), icon: Inbox, href: `${base}/solicitudes` }] : []),
        ...(is('retail')
          ? [
              { label: t('Listas de precio', 'Price lists'), icon: Tags, href: `${base}/price-lists`, token: 'pricelists' },
              { label: t('Integraciones', 'Integrations'), icon: Plug, href: `${base}/integraciones`, token: 'orders' },
            ]
          : []),
        // Clientes: transversal a todo tipo de negocio, sin token.
        { label: t('Clientes', 'Customers'), icon: Contact, href: `${base}/clientes` },
      ],
    },
    {
      key: 'operate',
      label: t('Operar', 'Operate'),
      items: [
        { label: t('Operación hoy', "Today's operation"), icon: Gauge, href: `${base}/tablero`, token: 'routes' },
        // Negocios con pedidos pero sin rutas: la misma página muestra el tablero de pedidos del día.
        ...(activeModules && !activeModules.includes('routes') ? [{ label: t('Operación hoy', "Today's operation"), icon: Gauge, href: `${base}/tablero`, token: 'orders' }] : []),
        ...(is('restaurant', 'retail') ? [{ label: t('Inventario', 'Inventory'), icon: ClipboardList, href: `${base}/inventory`, token: 'inventory' }] : []),
        ...(is('retail') ? [{ label: t('Envíos', 'Shipping'), icon: Package, href: `${base}/shipping`, token: 'shipping' }] : []),
        { label: t('Reparto', 'Delivery'), icon: Truck, href: `${base}/reparto`, token: 'routes' },
        // La hoja del chofer es la misma con reparto o con embarques; un solo enlace.
        { label: t('Mis rutas', 'My routes'), icon: Route, href: `${base}/ruta`, token: activeModules?.includes('routes') === false ? 'embarques' : 'routes' },
        { label: t('Embarques', 'Cargo pickups'), icon: Ship, href: `${base}/embarques`, token: 'embarques' },
        { label: t('Equipos', 'Equipment'), icon: Wrench, href: `${base}/equipos`, token: 'equipment' },
        { label: t('Órdenes de servicio', 'Work orders'), icon: ClipboardCheck, href: `${base}/ordenes`, token: 'equipment' },
        { label: t('Mis órdenes', 'My work orders'), icon: ClipboardList, href: `${base}/mis-ordenes`, token: 'equipment' },
        { label: t('Calidad del agua', 'Water quality'), icon: Droplets, href: `${base}/calidad`, token: 'quality' },
        { label: t('Contador', 'Counter'), icon: Calculator, href: `${base}/contador`, token: 'servicelog' },
        { label: t('Registro de servicios', 'Service log'), icon: NotebookText, href: `${base}/servicios`, token: 'servicelog' },
        // Community: entidades propias, sin token (parte fija del tipo).
        ...(is('community')
          ? [
              { label: t('Programas', 'Programs'), icon: HandHeart, href: `${base}/programs` },
              { label: t('Eventos', 'Events'), icon: CalendarHeart, href: `${base}/activities` },
              { label: t('Inscripciones', 'Sign-ups'), icon: UserPlus, href: `${base}/inscripciones` },
              { label: t('Calculadora de impacto', 'Impact calculator'), icon: Soup, href: `${base}/impact` },
            ]
          : []),
        { label: t('Equipo de trabajo', 'Team'), icon: Users, href: `${base}/equipo`, token: 'staff' },
      ],
    },
    {
      key: 'admin',
      label: t('Administrar', 'Manage'),
      items: [
        // Facturas por trabajo hecho. No confundir con "Plan y cobro" (el plan con MaalCa).
        { label: t('Facturas', 'Invoices'), icon: FileText, href: `${base}/invoices`, token: 'invoices' },
        { label: t('Contratos y cobros', 'Contracts & collections'), icon: FilePen, href: `${base}/contratos`, token: 'contracts' },
        { label: t('Factura electrónica', 'E-invoicing'), icon: ReceiptText, href: `${base}/fiscal`, token: 'fiscal' },
        { label: t('Gastos y utilidad', 'Expenses & profit'), icon: Wallet, href: `${base}/gastos`, token: 'expenses' },
        { label: t('Estadísticas', 'Stats'), icon: ChartColumn, href: `${base}/stats`, token: 'metrics' },
        { label: t('Módulos', 'Modules'), icon: Blocks, href: `${base}/modules` },
        { label: t('Plan y cobro', 'Plan & billing'), icon: CreditCard, href: `${base}/settings` },
      ],
    },
  ];

  // Sin activeModules (undefined) no filtra por módulo. Un mismo href puede aparecer dos veces con tokens
  // distintos (Operación hoy): se deja el primero que pase el filtro.
  return sections
    .map((section) => {
      const seen = new Set<string>();
      const items = section.items
        .filter((item) => !activeModules || !item.token || activeModules.includes(item.token))
        .filter((item) => canOpenPage(userRole, userProfile, pageOfPath(item.href)))
        .filter((item) => (seen.has(item.href) ? false : (seen.add(item.href), true)));
      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

export function isSpaceNavActive(pathname: string | null | undefined, href: string, slug: string): boolean {
  if (!pathname) return false;
  if (href === `/space/${slug}`) return pathname === href;
  // href + '/' para que "Equipo" (/equipo) no quede marcado en Equipos (/equipos).
  return pathname === href || pathname.startsWith(`${href}/`);
}
