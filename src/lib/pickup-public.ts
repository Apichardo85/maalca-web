// Embarques, lado del cliente final: contratos públicos de maalca-api (PickupDtos.cs) y lo que la página guarda en el
// navegador para poder reclamar la solicitud al crear la cuenta.
import type { CargoPaymentMethod, CargoUnit, PickupStatus } from '@/lib/embarques';

export type Lang = 'es' | 'en';

export interface PublicBusiness {
  name: string;
  slug: string;
  logoUrl: string | null;
  brandColor: string | null;
  language: string;
  currency: string;
}
export interface PublicZone { id: string; name: string; nameEn: string | null }
export interface PublicRate {
  id: string;
  name: string;
  nameEn: string | null;
  unit: CargoUnit;
  price: number;
  registeredPrice: number | null;
  destinationZoneId: string | null;
  promoNote: string | null;
  promoNoteEn: string | null;
}
export interface PublicRoute {
  code: string;
  name: string;
  date: string;
  pickupZoneId: string | null;
  windowStart: string | null;
  windowEnd: string | null;
}
export interface PickupFormData {
  business: PublicBusiness;
  pickupZones: PublicZone[];
  destinationZones: PublicZone[];
  rates: PublicRate[];
  routes: PublicRoute[];
  /** Null con un código en el enlace = esa ruta ya no recibe solicitudes. */
  selectedRoute: PublicRoute | null;
  recipientIdRequired: boolean;
}
export interface PickupEstimate {
  total: number;
  needsQuote: boolean;
  isValid: boolean;
  /** Solo viene si registrarse baja el precio. */
  registeredTotal: number | null;
}
export interface PickupResult {
  code: number;
  displayCode: string;
  trackingToken: string;
  claimToken: string;
  estimatedTotal: number;
  needsQuote: boolean;
}
export interface TrackingLine { description: string; descriptionEn: string | null; quantity: number }
export interface PickupTracking {
  business: PublicBusiness;
  displayCode: string;
  status: PickupStatus;
  steps: { key: string; at: string | null }[];
  currentStep: string;
  date: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  isNext: boolean;
  stopsBefore: number | null;
  destinationZone: string | null;
  destinationZoneEn: string | null;
  declared: TrackingLine[];
  estimatedTotal: number;
  needsQuote: boolean;
  receipt: {
    lines: TrackingLine[];
    pieces: string[];
    total: number;
    surcharge: number;
    paymentMethod: CargoPaymentMethod | null;
    paymentPending: boolean;
  } | null;
}

export const localName = (x: { name: string; nameEn: string | null }, lang: Lang) => (lang === 'en' && x.nameEn ? x.nameEn : x.name);

export const moneyFormat = (currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: currency === 'DOP' ? 'DOP' : 'USD' });

/** Datos del formulario. Null = el negocio no existe, no está publicado o no tiene Embarques. Solo desde el servidor. */
export async function getPickupForm(slug: string, route?: string, init: RequestInit = { cache: 'no-store' }): Promise<PickupFormData | null> {
  const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';
  const query = route ? `?route=${encodeURIComponent(route)}` : '';
  try {
    const res = await fetch(`${api}/api/public/affiliates/${encodeURIComponent(slug)}/pickup-form${query}`, init);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// ── Solicitudes por reclamar ─────────────────────────────────────────────────
// Entrar a la cuenta saca de la página (Google o enlace por correo) y la aprobación puede tardar días: el token de
// reclamo tiene que sobrevivir a eso. Se guarda solo en este navegador y nunca viaja en una URL.
export interface PendingClaim extends PickupResult {
  registeredTotal: number | null;
  savedAt: number;
}

const CLAIM_TTL_MS = 60 * 24 * 60 * 60 * 1000;
const claimKey = (slug: string) => `maalca_pickup_claims_${slug}`;

export function readClaims(slug: string): PendingClaim[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(claimKey(slug)) ?? '[]');
    return Array.isArray(list) ? (list as PendingClaim[]).filter((c) => c?.claimToken && Date.now() - c.savedAt < CLAIM_TTL_MS) : [];
  } catch {
    return [];
  }
}

function writeClaims(slug: string, list: PendingClaim[]) {
  try {
    if (list.length) localStorage.setItem(claimKey(slug), JSON.stringify(list.slice(-10)));
    else localStorage.removeItem(claimKey(slug));
  } catch {
    /* sin almacenamiento (modo privado): solo se pierde la opción de reclamar después */
  }
}

export function saveClaim(slug: string, claim: PendingClaim) {
  writeClaims(slug, [...readClaims(slug).filter((c) => c.claimToken !== claim.claimToken), claim]);
}

export function dropClaim(slug: string, claimToken: string) {
  writeClaims(slug, readClaims(slug).filter((c) => c.claimToken !== claimToken));
}
