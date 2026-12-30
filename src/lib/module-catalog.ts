// Catálogo de módulos (iconos y textos). El backend (ModuleCatalog.cs) es la fuente de verdad del
// plan mínimo vigente: GET /api/modules/catalog. Mantener tokens y tipos sincronizados.
// Facturación NO es módulo: siempre visible.
//
// Catálogo único de módulos — token = ModuleCatalog.Whitelist en el backend
// (Maalca.Application.Common) y coincide 1:1 con los tokens que SpaceSidebar.tsx/
// SpaceMobileNav.tsx usan para gatear la nav real del afiliado.
//
// Fuente única de verdad: antes esta lista vivía duplicada en ModulesContent.tsx (la vitrina
// que ve el dueño en /space/{slug}/modules) y en NegocioDetail.tsx (el toggle admin en
// /ops/negocios/{id}) — un módulo nuevo agregado en un lado se quedaba sin descripción o
// directamente invisible en el otro. Ahora ambas pantallas importan de acá: un módulo se
// define una sola vez y aparece consistente en todos lados donde se listan módulos.
export interface ModuleDef {
  token: string;
  icon: string;
  es: string;
  en: string;
  descEs: string;
  descEn: string;
  /** Si se define, el módulo solo es relevante para estos tipos de negocio (vitrina del dueño). */
  businessTypes?: readonly string[];
  /** Si se define, el módulo se oculta para estos tipos de negocio (vitrina del dueño). */
  excludeBusinessTypes?: readonly string[];
  /** Plan mínimo por defecto (el vigente lo da GET /api/modules/catalog; ops lo edita). */
  minTier: PlanTier;
}

export type PlanTier = 'Starter' | 'Growth' | 'Professional';
export const PLAN_TIERS: readonly PlanTier[] = ['Starter', 'Growth', 'Professional'];

export const MODULE_CATALOG: readonly ModuleDef[] = [
  { token: 'catalog', icon: '📦', es: 'Catálogo', en: 'Catalog', descEs: 'Tus items y precios, siempre al día.', descEn: 'Your items and prices, always up to date.', excludeBusinessTypes: ['dealer', 'embarque'], minTier: 'Starter' },
  { token: 'vehicles', icon: '🚗', es: 'Vehículos', en: 'Vehicles', descEs: 'Tu inventario de vehículos y los interesados en cada uno.', descEn: 'Your vehicle inventory and the leads on each one.', businessTypes: ['dealer'], minTier: 'Starter' },
  { token: 'works', icon: '📖', es: 'Obras', en: 'Works', descEs: 'Tus libros, capítulos y lo que se puede leer gratis en tu página.', descEn: 'Your books, chapters and what can be read free on your page.', businessTypes: ['creator', 'publisher'], minTier: 'Starter' },
  { token: 'readers', icon: '✉️', es: 'Lectores', en: 'Readers', descEs: 'Quién te lee: cartas por correo, membresía mensual y tu lista de lectores.', descEn: 'Who reads you: letters by email, monthly membership and your reader list.', businessTypes: ['creator', 'publisher'], minTier: 'Starter' },
  { token: 'page', icon: '🌐', es: 'Página', en: 'Page', descEs: 'Tu página pública en maalca.com.', descEn: 'Your public page on maalca.com.', minTier: 'Starter' },
  { token: 'orders', icon: '🧾', es: 'Pedidos', en: 'Orders', descEs: 'Los pedidos de tu página y de tu punto de venta, con su estado.', descEn: 'Orders from your page and your point of sale, with their status.', excludeBusinessTypes: ['dealer', 'embarque'], minTier: 'Growth' },
  { token: 'kitchen', icon: '🍳', es: 'Cocina', en: 'Kitchen', descEs: 'Kanban en tiempo real para preparar pedidos.', descEn: 'Real-time kanban to prepare orders.', businessTypes: ['restaurant'], minTier: 'Growth' },
  { token: 'station', icon: '🔔', es: 'Estación', en: 'Station', descEs: 'Pantalla de pedidos que suena hasta que alguien acepta.', descEn: 'Order screen that rings until someone accepts.', businessTypes: ['restaurant'], minTier: 'Growth' },
  { token: 'pos', icon: '🧮', es: 'Punto de venta', en: 'Point of sale', descEs: 'Cobra en el local — efectivo, tarjeta o QR.', descEn: 'Charge in-store — cash, card, or QR.', businessTypes: ['restaurant', 'retail'], minTier: 'Growth' },
  { token: 'board', icon: '📺', es: 'Pantalla', en: 'Screen', descEs: 'Menú, anuncios o contenido en las TVs de tu local. Cada pantalla se paga aparte.', descEn: 'Menu, ads or content on the TVs in your place. Each screen is paid separately.', excludeBusinessTypes: ['dealer', 'embarque'], minTier: 'Starter' },
  { token: 'queue', icon: '🪑', es: 'Fila de espera', en: 'Waiting queue', descEs: 'Walk-ins que esperan turno sin cita previa.', descEn: 'Walk-ins waiting their turn without an appointment.', businessTypes: ['barber'], minTier: 'Growth' },
  { token: 'invoices', icon: '🧾', es: 'Facturas', en: 'Invoices', descEs: 'Factura a tus clientes por el trabajo realizado.', descEn: 'Invoice your customers for completed work.', excludeBusinessTypes: ['community'], minTier: 'Professional' },
  { token: 'reservations', icon: '🍽️', es: 'Reservas', en: 'Reservations', descEs: 'Reserva de mesa — cuántas personas y a qué hora.', descEn: 'Table reservations — party size and time.', businessTypes: ['restaurant'], minTier: 'Growth' },
  { token: 'shipping', icon: '📦', es: 'Envíos', en: 'Shipping', descEs: 'Envío a domicilio con tus tarifas: costo fijo, gratis desde un monto y número de rastreo.', descEn: 'Home delivery with your own rates: flat cost, free over an amount, and tracking number.', businessTypes: ['retail'], minTier: 'Growth' },
  { token: 'contracts', icon: '📑', es: 'Contratos y cobros', en: 'Contracts & collections', descEs: 'Contratos por cliente, abonos, estado de cuenta y antigüedad de saldos.', descEn: 'Customer contracts, payments, statements and aging.', businessTypes: ['retail'], minTier: 'Professional' },
  { token: 'routes', icon: '🚚', es: 'Rutas y reparto', en: 'Routes & delivery', descEs: 'Rutas del día, entregas con envases, cobro en ruta y cuadre de cierre.', descEn: 'Daily routes, deliveries with containers, on-route collection and closing reconciliation.', businessTypes: ['retail'], minTier: 'Professional' },
  { token: 'expenses', icon: '💸', es: 'Gastos y utilidad', en: 'Expenses & profit', descEs: 'Gastos fijos y sueltos por categoría y utilidad mensual (ventas menos gastos).', descEn: 'Fixed and one-off expenses by category and monthly profit (sales minus expenses).', businessTypes: ['retail', 'dealer'], minTier: 'Professional' },
  { token: 'fiscal', icon: '🧾', es: 'Factura electrónica', en: 'E-invoicing', descEs: 'Comprobantes fiscales electrónicos (e-CF) de la DGII desde tus ventas.', descEn: 'Electronic tax receipts (e-CF) for the Dominican DGII from your sales.', businessTypes: ['restaurant', 'retail', 'dealer'], minTier: 'Professional' },
  { token: 'quality', icon: '💧', es: 'Calidad del agua', en: 'Water quality', descEs: 'Resultados de laboratorio, historial y bitácora de mantenimiento, con una página pública que da confianza a los clientes.', descEn: 'Lab results, history and maintenance log, with a public page that builds customer trust.', businessTypes: ['retail'], minTier: 'Professional' },
  { token: 'equipment', icon: '🛠️', es: 'Equipos', en: 'Equipment', descEs: 'Equipos con serie vendidos o rentados: sede del cliente, garantía, salud, órdenes de servicio, preventivos y cobro de rentas.', descEn: 'Serialized equipment sold or rented: customer site, warranty, health, work orders, preventive service and rental billing.', excludeBusinessTypes: ['creator', 'publisher'], minTier: 'Growth' },
  { token: 'pricelists', icon: '🏷️', es: 'Listas de precio', en: 'Price lists', descEs: 'Precios para miembros y mayoristas: descuento general o precio fijo por producto.', descEn: 'Member and wholesale pricing: overall discount or fixed price per product.', businessTypes: ['retail'], minTier: 'Professional' },
  { token: 'inventory', icon: '📋', es: 'Inventario', en: 'Inventory', descEs: 'Stock de insumos con alerta de mínimo y registro de entradas/salidas.', descEn: 'Supply stock with low-stock alerts and in/out tracking.', businessTypes: ['restaurant', 'retail', 'community'], minTier: 'Growth' },
  { token: 'proposals', icon: '✍️', es: 'Propuestas', en: 'Proposals', descEs: 'Envía propuestas y deja que el cliente firme y acepte en línea.', descEn: 'Send proposals and let clients sign and accept online.', excludeBusinessTypes: ['community'], minTier: 'Professional' },
  { token: 'staff', icon: '👥', es: 'Equipo', en: 'Team', descEs: 'Quién trabaja contigo y qué puede ver en el panel.', descEn: 'Who works with you and what they can see in the dashboard.', minTier: 'Growth' },
  { token: 'workforce', icon: '⏱️', es: 'Ponche y nómina', en: 'Time clock & payroll', descEs: 'Reloj de entrada/salida por PIN, reporte de nómina y tareas asignadas.', descEn: 'PIN clock-in/out, payroll report, and assigned tasks.', minTier: 'Professional' },
  { token: 'modifiers', icon: '🧂', es: 'Guarniciones', en: 'Modifiers', descEs: 'Grupos reusables de acompañantes/extras con su precio real, para agregar a tus platos.', descEn: 'Reusable groups of sides/extras with their real price, to attach to your dishes.', businessTypes: ['restaurant'], minTier: 'Growth' },
  { token: 'appointments', icon: '📅', es: 'Agenda', en: 'Agenda', descEs: 'Citas agendadas, asignadas a tu personal.', descEn: 'Booked appointments, assigned to your staff.', excludeBusinessTypes: ['retail', 'creator', 'publisher', 'restaurant', 'community', 'dealer', 'embarque'], minTier: 'Growth' },
  { token: 'servicelog', icon: '🧮', es: 'Registro de servicios', en: 'Service log', descEs: 'Cuenta lo que sirves (comidas, visitas, asistencia) con un toque en la tablet, sin datos personales.', descEn: 'Count what you serve (meals, visits, attendance) with one tap on a tablet, no personal data.', minTier: 'Growth' },
  { token: 'embarques', icon: '🚢', es: 'Embarques', en: 'Cargo pickups', descEs: 'Solicitudes de recogida, rutas, tarifario y seguimiento de cada envío.', descEn: 'Pickup requests, routes, rates and tracking for every shipment.', businessTypes: ['embarque'], minTier: 'Starter' },
  { token: 'metrics', icon: '📊', es: 'Estadísticas', en: 'Stats', descEs: 'Visitas y actividad de tu página.', descEn: 'Visits and activity on your page.', minTier: 'Starter' },
] as const;

/**
 * Descripción de un módulo con las palabras del tipo de negocio (C7 del plan de Brechen): una distribuidora no debe leer
 * "meseros, barberos". Sin texto propio para ese tipo, la descripción neutra del catálogo.
 */
const DESC_BY_TYPE: Partial<Record<string, Partial<Record<string, { es: string; en: string }>>>> = {
  staff: {
    restaurant: { es: 'Tu equipo: meseros, cocina y caja, y qué puede ver cada uno.', en: 'Your team: servers, kitchen and cashier, and what each one can see.' },
    barber: { es: 'Tus barberos y quién atiende la fila y la agenda.', en: 'Your barbers and who handles the queue and the agenda.' },
    retail: { es: 'Tu equipo: ventas, almacén y choferes, y qué puede ver cada uno.', en: 'Your team: sales, warehouse and drivers, and what each one can see.' },
    service: { es: 'Tu equipo y a quién se le asignan las citas.', en: 'Your team and who gets each appointment.' },
    professional: { es: 'Tu equipo y a quién se le asignan las citas.', en: 'Your team and who gets each appointment.' },
  },
  orders: {
    restaurant: { es: 'Pedidos para recoger, a domicilio y de las mesas, con su estado.', en: 'Pickup, delivery and table orders, with their status.' },
    retail: { es: 'Pedidos de tu tienda, del punto de venta y de las cotizaciones aceptadas.', en: 'Orders from your store, your point of sale and accepted quotes.' },
  },
  pricelists: {
    retail: { es: 'Precios para tus clientes mayoristas y miembros: descuento general o precio por producto.', en: 'Prices for your wholesale customers and members: overall discount or price per product.' },
  },
};

export function moduleDescription(mod: Pick<ModuleDef, 'token' | 'descEs' | 'descEn'>, businessType: string | null | undefined, language: 'es' | 'en'): string {
  const own = businessType ? DESC_BY_TYPE[mod.token]?.[businessType.toLowerCase()] : undefined;
  return language === 'en' ? own?.en ?? mod.descEn : own?.es ?? mod.descEs;
}

export function isModuleRelevant(mod: ModuleDef, businessType: string): boolean {
  if (mod.businessTypes && !mod.businessTypes.includes(businessType)) return false;
  if (mod.excludeBusinessTypes && mod.excludeBusinessTypes.includes(businessType)) return false;
  return true;
}
