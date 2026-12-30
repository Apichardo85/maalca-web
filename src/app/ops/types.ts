export interface OpsOverview {
  totalAffiliates: number;
  entrepreneurCount: number;
  freeCount: number;
  mrrUsd: number;
  newThisMonth: number;
  publishedCount: number;
  // MRR = planes (lo que cobra cada suscripción de Stripe) + extras contratados aparte.
  mrrPlansUsd: number;
  mrrAddOnsUsd: number;
  // 'stripe' = cobrado real; 'estimate' = Stripe no respondió y se estimó con la lista vigente.
  mrrSource: 'stripe' | 'estimate';
  payingSubscriptions: number;
  /** Lo que MaalCa regala: plan de cada exonerado a precio de lista. No entra en el MRR. */
  giftedMrrUsd?: number;
  giftedCount?: number;
}

export interface OpsAffiliate {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  plan: string;
  planStatus: string;
  published: boolean;
  isActive: boolean;
  createdAt: string;
  ordersLast30Days: number;
  stripeConnectChargesEnabled: boolean;
  alerts: string[];
  logoUrl?: string | null;
  /** Lo que el negocio VE (prendido ∩ plan ∪ cortesías) — ModuleAccess en maalca-api. */
  modulosActivos?: string[];
  /** Lo que ops tiene prendido para este negocio, sin el filtro del plan. */
  modulosSeleccionados?: string[];
  /** Módulos regalados por encima del plan. ["*"] = conserva todo lo prendido. */
  modulosCortesia?: string[];
  /** Starter · Growth · Professional (un trial vigente cuenta como Professional). */
  effectiveTier?: string;
  /** Modo "Solo pantallas": sin setup al pagar (el Kit de pantalla ya cubre ese trabajo). */
  screensOnly?: boolean;
  /** Destacado en maalca.com/casos (lo cura MaalCa desde ops, no el afiliado). */
  isFeatured?: boolean;
  /** Espacio demo de MaalCa (lo enlaza la home nueva). Ver Affiliate.IsPlatformDemo en maalca-api. */
  isPlatformDemo?: boolean;
  /** Exoneración de cobro: 'Community' (MaalCa Comunidad) | 'Courtesy' | null. Ver BillingExemptControl. */
  billingExemptReason?: 'Community' | 'Courtesy' | null;
  billingExemptNote?: string | null;
  billingExemptAt?: string | null;
}

export interface OpsTeamMember {
  id: string;
  email: string;
  role: 'Owner' | 'Support';
  pending: boolean;
  createdAt: string;
}

export interface OpsNote {
  id: string;
  authorEmail: string;
  text: string;
  createdAt: string;
}
