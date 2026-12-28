import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import type { Plan } from '@/lib/plan-limits';
export type { Plan } from '@/lib/plan-limits';
import type { PlanCapabilities } from '@/lib/capabilities';
import type { ProductDocument, RetailAttributes, StoreSaleMode } from '@/lib/commerce';
import type { PublicCanal } from '@/lib/public-contact';
import type { MealPeriod, WeekDay, MenuItemFlags } from '@/lib/types';
import type { PickupFormData } from '@/lib/pickup-public';
import type { PublicLiterary, PublicReaderClub, PublicWorkSummary } from '@/lib/creator';

export type BusinessType = 'restaurant' | 'barber' | 'service' | 'retail' | 'community' | 'dealer' | 'creator' | 'publisher' | 'embarque';

export interface Category {
  id: string;
  name: string;
  sort_order: number;
}

export interface ProcessStep {
  title: string;
  description: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

/** `dia` uses lowercase weekday keys (monday..sunday), matching WeekDay. */
export interface HorarioDay {
  dia: string;
  abre: string;
  cierra: string;
  cerrado: boolean;
}

/** Dealer -- un vehículo de la vitrina pública (GET /api/public/affiliates/{slug}/dealer-vehicles).
 *  El precio viene en la moneda base del negocio; la web lo convierte según `DealerPublicSettings`. */
export interface PublicVehicle {
  id: string;
  make: string;
  model: string;
  trim?: string | null;
  year: number;
  condition: 'new' | 'used' | 'certified';
  price: number;
  compareAtPrice?: number | null;
  mileage?: number | null;
  mileageUnit: 'km' | 'mi';
  transmission?: 'automatic' | 'manual' | null;
  fuelType?: 'gasoline' | 'diesel' | 'hybrid' | 'electric' | 'other' | null;
  bodyType?: string | null;
  drivetrain?: 'fwd' | 'rwd' | 'awd' | '4x4' | null;
  exteriorColor?: string | null;
  interiorColor?: string | null;
  engine?: string | null;
  doors?: number | null;
  passengers?: number | null;
  stockNumber?: string | null;
  importOrigin?: string | null;
  status: 'available' | 'reserved' | 'sold';
  featured: boolean;
  imageUrl?: string | null;
  images?: string[] | null;
  description?: string | null;
  descriptionEn?: string | null;
  createdAt: string;
}

/** Config del dealer que decide el dueño (Diseño > Configuración): moneda, unidad de millaje y reservados. */
export interface DealerPublicSettings {
  priceDisplay: 'base' | 'usd' | 'dop' | 'both';
  usdToDop?: number | null;
  mileageUnit: 'km' | 'mi';
  showReserved: boolean;
  /** Fase 2 (conversión). Todo apagado por defecto: el dueño lo activa en el panel. */
  financingEnabled?: boolean;
  financingRate?: number | null;     // tasa anual en %
  financingTerms?: number[];         // plazos en meses
  minDownPercent?: number;           // inicial mínimo, % del precio
  tradeInEnabled?: boolean;
  testDriveEnabled?: boolean;
}

export interface PublicTemplateProps {
  business: {
    id: string;
    slug: string;
    name: string;
    plan: Plan;
    description?: string | null;
    /** English translation of `description`, shown to visitors with English selected. */
    descriptionEn?: string | null;
    logo_url?: string | null;
    cover_image_url?: string | null;
    /** Cómo se muestra la portada (Diseño > Configuración, Settings.coverDisplay): "band" = franja completa
     *  sin recortar el arte, separada del texto; "overlay" = foto de fondo con velo y el texto encima.
     *  null = el default de cada plantilla (ver resolveCoverMode en PublicHeroCover.tsx). */
    coverDisplay?: 'band' | 'overlay' | null;
    primary_color?: string | null;
    /** Superficies oscuras / hero / texto fuerte. null = se calcula desde el primario. */
    secondary_color?: string | null;
    /** Detalles: franja, resaltados. null = se calcula. */
    accent_color?: string | null;
    whatsapp?: string | null;
    address?: string | null;
    contactEmail?: string | null;
    canales?: PublicCanal[];
    business_type: BusinessType;
    processSteps?: ProcessStep[] | null;
    faq?: FaqEntry[] | null;
    /** IANA timezone (e.g. "America/New_York"). Null if not configured yet. */
    timezone?: string | null;
    horario?: HorarioDay[] | null;
    /** Cortes de los momentos de comida del negocio ("HH:mm", end < start cruza medianoche). Clave
     *  ausente = corte por defecto de la plantilla Restaurant. Solo aplica a restaurantes. */
    mealPeriodHours?: Partial<Record<'breakfast' | 'lunch' | 'dinner' | 'late_night', { start: string; end: string }>> | null;
    /** Traducción es/en de los nombres de categoría (clave = nombre guardado). Ver lib/category-label. */
    categoryTranslations?: Record<string, { es?: string | null; en?: string | null }> | null;
    /** "USD" | "DOP" — cómo el negocio muestra sus precios. Default "USD" para negocios que
     *  todavía no la configuraron en Settings (ver SettingsContent.tsx). */
    currency?: 'USD' | 'DOP';
    /** País del negocio (ISO-2). Con USD fuera de EE. UU. el precio sale "US$" (ver lib/currency). */
    country?: string | null;
    /** ISO-2 de la bandera que acompaña "ES" en el toggle de idioma (ej. "MX"). Null/ausente = RD. */
    spanishFlag?: string | null;
    /** false = el módulo "Pedidos" está apagado: no se ofrece pedir por la plataforma (solo canal directo). */
    ordersEnabled?: boolean;
    /** Solo Retail: plantilla de la tienda. "boutique" (foto primero, catálogo corto) | "marketplace"
     *  (distribuidor tipo Amazon: buscador, filtros, precio por volumen, comprar de nuevo). Ausente = boutique.
     *  Se elige en Diseño > Configuración (Affiliate.StoreLayout). */
    store_layout?: 'boutique' | 'marketplace' | null;
    /** Solo Retail: "buy" (carrito) | "quote" (solicitar cotización) | "both". Ausente = buy.
     *  Se elige en Diseño > Configuración (Affiliate.StoreSaleMode). */
    store_sale_mode?: StoreSaleMode | null;
    /** Modo cotización: false = el catálogo público no muestra precios (el API ya los manda en 0). */
    store_quote_show_prices?: boolean | null;
    /** Apagador explícito por sección opcional (Pasos, Galería) — clave ausente =
     *  visible. Independiente de si la sección tiene contenido.
     *
     *  Llaves reservadas para businessType Community (módulos — no todo trial comunitario
     *  acepta lo mismo, ver backlog Comunidad):
     *  - "monetaryDonations": calculadora de impacto + botón Donar (Fase 3, Stripe Connect).
     *    Un comedor sin cuenta de donaciones configurada no debe mostrar esto.
     *  - "causas": causas individuales con tipo dinero/tiempo/especie (entidad Causa,
     *    /api/affiliates/{id}/causas -- ver Causa.cs, movida de columna JSON 2026-09-25).
     *  - "puntoDeEntrega": bloque de entrega en persona (Fase 4, entidad PuntoDeEntrega).
     *  "eventos"/agenda de actividades (2026-09-25) ya tiene entidad propia y transversal
     *  (Activity.cs, tabla Activities) en vez de vivir acá — sigue sin llave en
     *  sectionVisibility a propósito: no es un módulo Community-only que se pueda apagar por
     *  afiliado, es una entidad con su propio CRUD (/space/[slug]/activities) que ya devuelve
     *  [] cuando no hay eventos, así que Community.tsx la oculta por lista vacía, no por
     *  toggle. Lanzamiento inicial solo businessType Community (ver SpaceSidebar).
     *  "causas" (tabla Causas) y "puntoDeEntrega" (Affiliate.CommunityImpact) ya tienen backend
     *  real y gatean las secciones correspondientes en Community.tsx. "monetaryDonations"
     *  sigue gateando la calculadora de impacto + botón Donar. */
    sectionVisibility?: Record<string, boolean> | null;
    /** Solo fotos, sin caption — máximo 12. */
    galleryImages?: string[] | null;
    /** Solo businessType Community (WEB-COM-002/003) — viene de un fetch aparte a
     *  /api/public/affiliates/{slug}/community-metrics, no del catálogo. null/undefined =
     *  todavía no se pudo cargar o el afiliado no es Community; el template debe ocultar los
     *  bloques que dependan de esto en vez de mostrar un 0 falso. */
    communityMetrics?: { mealsServedThisMonth: number; avgCostPerPlate: number | null } | null;
    /** Comunidad — causas individuales publicadas por el afiliado (dinero/tiempo/especie),
     *  editables en Dashboard > Contenido. Entidad propia con su propio CRUD (backlog
     *  2026-09-25, /api/affiliates/{id}/causas, ver Causa.cs) -- ya NO es un reemplazo total
     *  de un array JSON como processSteps/faq (asi era hasta la migracion MoveCausasToTable).
     *  Igual que activities, el endpoint publico ya devuelve solo las activas. */
    causas?: Array<{
      id: string;
      title: string;
      type: 'money' | 'time' | 'in_kind';
      description?: string | null;
      goalAmount?: number | null;
      currentAmount?: number | null;
      /** Cuándo cambió currentAmount por última vez (lo pone el API, no el negocio). null = nunca se reportó. */
      currentAmountUpdatedAt?: string | null;
    }> | null;
    /** Registro de servicios: totales del mes de los servicios que el negocio marcó como públicos (solo los que
     *  pasan del umbral; sin datos demo). /api/public/affiliates/{slug}/service-counters. Las comidas ya vienen
     *  en communityMetrics; acá se usan las demás unidades (visitas, asistencia...). */
    serviceCounters?: Array<{ serviceTypeId: string; name: string; nameEn?: string | null; unit: string; totalThisMonth: number }> | null;
    /** Comunidad (Fase 4) — punto de entrega en persona y meta/recaudado del mes. Recaudado es
     *  lo que el afiliado REPORTA a mano (no hay integración de donaciones vía Stripe Connect
     *  todavía) — el template debe mostrarlo como algo reportado por el negocio, nunca como un
     *  contador "en vivo" automático. */
    communityImpact?: {
      fundraisingGoalAmount?: number | null;
      fundraisingCurrentAmount?: number | null;
      deliverySchedule?: string | null;
      deliveryAcceptedItems?: string | null;
    } | null;
    /** Eventos/Actividades (backlog 2026-09-25) -- entidad propia y transversal (ver
     *  Activity.cs), no un campo de contenido reemplazado entero como causas/processSteps.
     *  Ya vienen filtrados a "proximos" (StartsAt >= ahora, IsActive) por el endpoint publico
     *  /public/affiliates/{slug}/activities -- el template no necesita filtrar de nuevo.
     *  Lanzamiento inicial solo businessType Community; null/[] = sin eventos o afiliado no
     *  es Community todavia. */
    activities?: Array<{
      id: string;
      title: string;
      titleEn?: string | null;
      description?: string | null;
      descriptionEn?: string | null;
      location?: string | null;
      startsAt: string;
      endsAt?: string | null;
      /** Foto opcional (backlog 2026-09-26) -- igual patron que CommunityProgram.imageUrl:
       *  null/undefined = sin foto, el card publico se ve bien en ambos casos. */
      imageUrl?: string | null;
      /** Cupo del evento (personas). null/undefined = sin límite. */
      capacity?: number | null;
      /** Lugares que quedan (cupo − inscritos). null/undefined = sin límite. Puede ir hasta 1 min atrasado. */
      spotsLeft?: number | null;
    }> | null;
    /** Solo Community con Stripe Connect activo (backlog 2026-09-26, DonationService) — total
     *  real recaudado (Status=Paid) este mes calendario, calculado en el backend a partir de
     *  la tabla Donations. null = el afiliado no tiene Connect activo todavia (nunca puede
     *  haber donaciones Paid en ese caso); el template debe caer al monto reportado a mano en
     *  communityImpact.fundraisingCurrentAmount, nunca mostrar $0 falso. */
    donationsRaisedThisMonth?: number | null;
    /** Solo Community -- cobro externo del botón de donar (Zeffy, etc.; ver ExternalCheckout.cs en
     *  maalca-api). null = la cadena de siempre (Stripe Connect → WhatsApp → próximamente). Las URLs las
     *  arma el API desde un link validado; nunca es HTML del dueño. */
    donationCheckout?: {
      provider: string;
      displayMode: 'modal' | 'embedded' | 'link';
      progressSource: 'hidden' | 'maalca';
      embedUrl: string;
      pageUrl: string;
    } | null;
    /** "Programas" -- rediseno backlog 2026-09-26 (ver CommunityProgram.cs). Entidad propia,
     *  ya NO es un item del catalogo generico (`items`, tabla Services) -- reemplaza por
     *  completo el uso anterior de `items` en Community.tsx. Ya vienen filtrados a activos
     *  (IsActive) y ordenados por SortOrder desde el endpoint publico
     *  /public/affiliates/{slug}/programs, el template no necesita filtrar de nuevo.
     *  Lanzamiento inicial solo businessType Community; null/[] = sin programas o afiliado
     *  no es Community todavia. */
    /** Solo Dealer -- inventario público + config (moneda/millaje/reservados). El servidor ya
     *  quitó vendidos, ocultos y (si el dueño lo decidió) reservados. null/undefined = sin datos. */
    dealer?: { baseCurrency: 'USD' | 'DOP'; settings: DealerPublicSettings; vehicles: PublicVehicle[] } | null;
    /** Solo Creator (autor) -- obras publicadas (tabla Works, ver WorkService.cs). El servidor ya quitó los
     *  borradores y calculó qué se puede leer ahora. null/[] = sin obras o el fetch falló. */
    works?: PublicWorkSummary[] | null;
    /** Solo Creator -- club de lectores (cartas y membresía). null = sin datos: la plantilla no muestra el bloque. */
    readerClub?: PublicReaderClub | null;
    /** Creator y Publisher -- página literaria (foto, texto, fragmento; en un sello, manifiesto, colecciones
     *  y autores). null = sin datos: la plantilla omite esas secciones. */
    literary?: PublicLiterary | null;
    /** Solo Embarque -- rutas abiertas, tarifario y zonas. null = módulo apagado: la plantilla omite la recogida. */
    pickup?: PickupFormData | null;
    programs?: Array<{
      id: string;
      title: string;
      titleEn?: string | null;
      description?: string | null;
      descriptionEn?: string | null;
      imageUrl?: string | null;
      goalAmount?: number | null;
      capacity?: number | null;
      schedule?: string | null;
      weekDays?: string | null;
      volunteersNeeded?: number | null;
    }> | null;
  };
  items: Array<{
    id: string;
    name: string;
    /** English translation of `name`, shown to visitors with English selected. */
    nameEn?: string | null;
    description?: string | null;
    price?: number | null;
    category?: string | null;
    category_id?: string | null;
    image_url?: string | null;
    imageUrl?: string | null;
    /** Menu Board only (Fase 9 Etapa A) — clip corto de video en vez de foto. Product-only en el backend. */
    video_url?: string | null;
    /** Galería completa (Images[0] == imageUrl). Product/Service/InventoryItem. */
    images?: string[] | null;
    /** Retail (InventoryItem) — precio "antes" tachado; solo es oferta si es mayor que `price`. */
    compareAtPrice?: number | null;
    /** Retail (InventoryItem) — unidades disponibles; solo es real si `trackStock` es true. */
    stock?: number | null;
    /** Retail — true = mostrar Agotado/Quedan N y limitar la cantidad al stock. */
    trackStock?: boolean | null;
    /** Retail (InventoryItem) — marca, peso/medidas, hazmat, asfixia, variantes y reglas de cantidad. */
    retail?: RetailAttributes | null;
    /** Documentos públicos del producto (ficha técnica, registro sanitario…). Solo Retail. */
    documents?: ProductDocument[] | null;
    durationMinutes?: number | null;
    status?: string | null;
    is_demo?: boolean;
    /** English translation of `description`, when the catalog was migrated with i18n. */
    descriptionEn?: string | null;
    /** Meal periods the item is served in. Empty/undefined = available all day. */
    periods?: MealPeriod[];
    /** Days of the week the item is available. Empty/undefined = every day. */
    weekDays?: WeekDay[];
    flags?: Array<keyof MenuItemFlags>;
    featured?: boolean;
    popular?: boolean;
  }>;
  categories: Category[];
  capabilities: PlanCapabilities;
}

// Imports perezosos: antes esto importaba los 4 templates completos (Restaurant/Barber/
// Service/Retail) de forma estática arriba, así que CUALQUIER archivo que importara este
// registry.ts (aunque solo fuera por un tipo o por BUSINESS_TYPE_LABELS — layout.tsx,
// SpaceSidebar, IdentidadContent, etc.) arrastraba los 4 árboles de componentes completos a
// su bundle. Con next/dynamic, cada template se separa en su propio chunk que solo se carga
// cuando TEMPLATES[tipo] realmente se renderiza (solo pasa en 3 lugares: la página pública,
// /preview/[slug] y el PreviewFrame del editor de Diseño).
export const TEMPLATES: Record<BusinessType, ComponentType<PublicTemplateProps>> = {
  restaurant: dynamic(() => import('@/components/public/templates/Restaurant').then((m) => m.RestaurantTemplate)),
  barber: dynamic(() => import('@/components/public/templates/Barber').then((m) => m.BarberTemplate)),
  service: dynamic(() => import('@/components/public/templates/Service').then((m) => m.ServiceTemplate)),
  // Retail tiene dos plantillas sobre el mismo motor de comercio; RetailLayouts elige por business.store_layout.
  retail: dynamic(() => import('@/components/public/templates/RetailLayouts').then((m) => m.RetailLayoutsTemplate)),
  community: dynamic(() => import('@/components/public/templates/Community').then((m) => m.CommunityTemplate)),
  dealer: dynamic(() => import('@/components/public/templates/Dealer').then((m) => m.DealerTemplate)),
  creator: dynamic(() => import('@/components/public/templates/Creator').then((m) => m.CreatorTemplate)),
  // Sello editorial: su propia plantilla (Caslon, colecciones, catálogo de sus autores; cada obra se lee en la
  // página de su autor).
  publisher: dynamic(() => import('@/components/public/templates/Imprint').then((m) => m.ImprintTemplate)),
  // Envíos (embarques): la de Servicios con "Solicitar recogida" al frente, próximas rutas y tarifas.
  embarque: dynamic(() => import('@/components/public/templates/Embarque').then((m) => m.EmbarqueTemplate)),
};

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  restaurant: 'Restaurante',
  barber: 'Barbería',
  service: 'Servicios',
  retail: 'Tienda',
  community: 'Comunidad',
  dealer: 'Autoventa',
  creator: 'Autor',
  publisher: 'Sello editorial',
  embarque: 'Envíos',
};

/** Igual que BUSINESS_TYPE_LABELS, en inglés: el panel de un negocio con idioma inglés mostraba
 *  "Tienda" suelto en medio de una pantalla en inglés. */
export const BUSINESS_TYPE_LABELS_EN: Record<BusinessType, string> = {
  restaurant: 'Restaurant',
  barber: 'Barbershop',
  service: 'Services',
  retail: 'Store',
  community: 'Community',
  dealer: 'Car dealer',
  creator: 'Author',
  publisher: 'Publisher',
  embarque: 'Shipping company',
};

/** Same emoji as the onboarding business-type selector (BUSINESS_TYPES in
 *  OnboardingForm.tsx) — kept here instead of imported from there so the read-only
 *  display in ConfigTab.tsx doesn't reach into an unrelated route's form file. */
export const BUSINESS_TYPE_ICONS: Record<BusinessType, string> = {
  restaurant: '🍽️',
  barber: '💈',
  service: '🛠️',
  retail: '🛍️',
  community: '🤝',
  dealer: '🚗',
  creator: '✒️',
  publisher: '📚',
  embarque: '🚢',
};

/** Label for the /space nav item that leads to the catalog editor — the generic
 *  "Catálogo" doesn't match what a restaurant or barbershop actually calls it. */
export const CATALOG_NAV_LABELS: Record<BusinessType, { es: string; en: string }> = {
  restaurant: { es: 'Menú', en: 'Menu' },
  barber: { es: 'Servicios', en: 'Services' },
  service: { es: 'Servicios', en: 'Services' },
  retail: { es: 'Catálogo', en: 'Catalog' },
  community: { es: 'Programas', en: 'Programs' },
  dealer: { es: 'Vehículos', en: 'Vehicles' },
  creator: { es: 'Libros y servicios', en: 'Books & services' },
  publisher: { es: 'Libros y servicios', en: 'Books & services' },
  embarque: { es: 'Servicios', en: 'Services' },
};

// RESUELTO (backlog 2026-09-26): "Programas" para Community ya no es el catalogo
// generico (tabla Services) con Precio relabeled -- tiene su propia entidad
// CommunityProgram (titulo, descripcion, foto opcional, meta opcional, cupos,
// horario, dias de la semana, voluntarios requeridos), su propio CRUD
// (/space/[slug]/programs, /api/affiliates/{id}/programs) y su propio campo en
// PublicTemplateProps.business (ver "programs" mas abajo) en vez de venir por
// `items`. CATALOG_NAV_LABELS.community queda solo por si algo mas lo lee, pero
// el nav de /space ya no lo usa para Community (ver SpaceSidebar.tsx).
