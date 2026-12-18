export interface CanalDto {
  id: string;
  tipo: string;
  metodo: string;
  valorCrudo: string;
  enlaceGenerado: string;
  nombreVisible: string | null;
  verificado: boolean;
  orden: number;
  activo: boolean;
}

export interface ProfileFormState {
  name: string;
  description: string;
  descriptionEn: string;
  whatsapp: string;
  contactEmail: string;
  address: string;
  primaryColor: string;
  /** '' = automático (la plantilla lo calcula desde el primario). */
  secondaryColor: string;
  accentColor: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  /** Solo Retail: "boutique" | "marketplace" (plantilla de tienda, Affiliate.StoreLayout). */
  storeLayout: string;
  /** Solo Retail: "buy" | "quote" | "both" (Affiliate.StoreSaleMode). */
  storeSaleMode: string;
  /** Modo cotización: "true" = el catálogo público muestra precios, "false" = los oculta (Affiliate.StoreQuoteShowPrices). */
  storeQuoteShowPrices: string;
  /** Portada de la página pública: '' = la de la plantilla | 'band' (franja completa) | 'overlay' (foto de fondo). */
  coverDisplay: string;
}

/** Fields only reachable via the public-profile fallback fetch — gated on load/touch before submit. */
export const GATED_FIELDS = ['description', 'descriptionEn', 'logoUrl', 'coverImageUrl', 'contactEmail', 'address'] as const;
export type GatedField = typeof GATED_FIELDS[number];

export interface ProcessStepDto {
  title: string;
  description: string;
}

export interface FaqEntryDto {
  question: string;
  answer: string;
}

/** `dia` must match the backend's DiaSemanaTokens.Whitelist exactly: lunes,
 *  martes, miercoles, jueves, viernes, sabado, domingo (Spanish, no accents)
 *  — NOT the app's WeekDay type (monday..sunday), which is a separate,
 *  English-keyed convention used only by the menu-item scheduling system. */
export interface HorarioDayDto {
  dia: string;
  abre: string;
  cierra: string;
  cerrado: boolean;
}

/** Momentos de comida del negocio (solo restaurantes): "HH:mm" 24h, end < start cruza medianoche.
 *  Clave ausente = corte por defecto de la plantilla. */
export type MealPeriodKey = 'breakfast' | 'lunch' | 'dinner' | 'late_night';
export type MealPeriodHoursDto = Partial<Record<MealPeriodKey, { start: string; end: string }>>;

/** Traducción de nombres de categoría: clave = nombre guardado en los items. */
export type CategoryTranslationsDto = Record<string, { es?: string | null; en?: string | null }>;

/** Clave ausente = visible (default true) — apagador explícito por sección, independiente
 *  de si tiene contenido. Hoy: "processSteps", "gallery", y (solo Community) "causas",
 *  "puntoDeEntrega", "monetaryDonations". */
export type SectionVisibilityDto = Record<string, boolean>;

// ── Comunidad (Fase 4) — solo se usan/editan cuando businessType === 'community' ──

/** Entidad propia con su propio CRUD (backlog 2026-09-25, /api/space/[slug]/causas) -- antes
 *  era un array JSON de reemplazo total en Affiliate.Causas. `id` ahora lo genera el backend
 *  (UUID real, no solo una key de React) y se persiste por fila, no como parte del PATCH de
 *  contenido general. */
export interface CausaDto {
  id: string;
  title: string;
  type: 'money' | 'time' | 'in_kind';
  description: string | null;
  goalAmount: number | null;
  currentAmount: number | null;
  /** Cuándo cambió currentAmount por última vez (lo pone el API). Solo lectura. */
  currentAmountUpdatedAt?: string | null;
}

/** "Recaudado" es lo que el afiliado reporta a mano — no hay integración de donaciones vía
 *  Stripe Connect todavía (Fase 3 del backlog). */
export interface CommunityImpactDto {
  fundraisingGoalAmount: number | null;
  fundraisingCurrentAmount: number | null;
  deliverySchedule: string;
  deliveryAcceptedItems: string;
}

export const EMPTY_COMMUNITY_IMPACT: CommunityImpactDto = {
  fundraisingGoalAmount: null,
  fundraisingCurrentAmount: null,
  deliverySchedule: '',
  deliveryAcceptedItems: '',
};
