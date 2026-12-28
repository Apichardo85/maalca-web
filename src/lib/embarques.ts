// Embarques (recogidas para compañías de envíos): tipos que reflejan EmbarquesDtos.cs / PickupDtos.cs de maalca-api.
// Los precios los calcula siempre el API (CargoQuoteCalculator); aquí solo se muestran.

export type ZonePurpose = 'pickup' | 'destination';
export type CargoUnit = 'piece' | 'cubic_foot' | 'photo';
export type PickupChannel = 'link' | 'phone' | 'counter' | 'operator';
export type PickupStatus = 'received' | 'scheduled' | 'picked_up' | 'skipped' | 'cancelled';
export type PickupPaymentMethod = 'cash' | 'transfer' | 'zelle' | 'cashapp' | 'pay_at_destination';

export interface ServiceZone {
  id: string;
  name: string;
  nameEn: string | null;
  purpose: ZonePurpose;
  isActive: boolean;
  sortOrder: number;
}

/** price va en 0 cuando unit es "photo": se cotiza viendo la foto. destinationZoneId null = aplica a todas. */
export interface CargoRate {
  id: string;
  name: string;
  nameEn: string | null;
  unit: CargoUnit;
  price: number;
  registeredPrice: number | null;
  destinationZoneId: string | null;
  promoNote: string | null;
  promoNoteEn: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface EmbarquesSettings {
  payAtDestinationSurcharge: number;
  recipientIdPolicy: 'before_container' | 'at_request';
  paymentMethods: PickupPaymentMethod[];
  zelleContact: string | null;
  cashAppTag: string | null;
  hidePhoneOnClose: boolean;
  autoNotifyNextStop: boolean;
  whatsAppEnabled: boolean;
}

export interface PickupLine {
  id: string;
  cargoRateId: string | null;
  description: string;
  descriptionEn: string | null;
  unit: CargoUnit | null;
  quantity: number;
  /** null = falta cotizarlo. */
  unitPrice: number | null;
}

export interface PickupRequest {
  id: string;
  code: number;
  displayCode: string;
  channel: PickupChannel;
  status: PickupStatus;
  createdAt: string;
  deliveryRouteId: string | null;
  routeName: string | null;
  routeDate: string | null;
  pickupZoneId: string | null;
  pickupZone: string | null;
  preferredDate: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  senderName: string;
  senderPhone: string;
  senderEmail: string | null;
  senderAddress: string;
  recipientName: string;
  recipientPhone: string | null;
  recipientIdNumber: string | null;
  destinationZoneId: string | null;
  destinationZone: string | null;
  estimatedTotal: number;
  needsQuote: boolean;
  photoPath: string | null;
  isRegistered: boolean;
  trackingToken: string | null;
  lines: PickupLine[];
}

export interface PickupRequestList {
  items: PickupRequest[];
  byChannel: Partial<Record<PickupChannel, number>>;
}

/** Los textos llegan en null mientras el enlace esté apagado. */
export interface RouteAnnouncement {
  acceptsPublicRequests: boolean;
  publicCode: string | null;
  pickupZoneId: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  url: string | null;
  textEs: string | null;
  textEn: string | null;
}

/** Cómo se registran los clientes de la página (StoreSettingsDto). fields null = no tocar lo guardado. */
export interface SignupSettings {
  signupMode: 'approval' | 'open';
  defaultPriceListId: string | null;
  signupNote: string | null;
}

export const PAYMENT_METHODS: readonly PickupPaymentMethod[] = ['cash', 'transfer', 'zelle', 'cashapp', 'pay_at_destination'];

export const PAYMENT_LABELS: Record<PickupPaymentMethod, { es: string; en: string }> = {
  cash: { es: 'Efectivo', en: 'Cash' },
  transfer: { es: 'Transferencia', en: 'Transfer' },
  zelle: { es: 'Zelle', en: 'Zelle' },
  cashapp: { es: 'Cash App', en: 'Cash App' },
  pay_at_destination: { es: 'Paga en RD', en: 'Pays in DR' },
};

export const CHANNEL_LABELS: Record<PickupChannel, { es: string; en: string }> = {
  link: { es: 'Enlace', en: 'Link' },
  phone: { es: 'Llamada', en: 'Phone call' },
  counter: { es: 'Mostrador', en: 'Counter' },
  operator: { es: 'Operador', en: 'Operator' },
};

export const UNIT_LABELS: Record<CargoUnit, { es: string; en: string }> = {
  piece: { es: 'por bulto', en: 'per piece' },
  cubic_foot: { es: 'por pie cúbico', en: 'per cubic foot' },
  photo: { es: 'se cotiza con foto', en: 'quoted from a photo' },
};

/** "09:00:00" → "9:00" / "9:00 AM". Sin ventana completa, solo la hora que haya. */
export function formatWindow(start: string | null, end: string | null, language: 'es' | 'en'): string | null {
  const one = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString(language === 'en' ? 'en-US' : 'es-US', { hour: 'numeric', minute: '2-digit' });
  };
  const parts = [start, end].filter((t): t is string => !!t).map(one);
  return parts.length > 0 ? parts.join(' – ') : null;
}

/** El API lee horas "HH:mm:ss" y el input del navegador da "HH:mm". */
export const toApiTime = (value: string): string | null => (value ? `${value.slice(0, 5)}:00` : null);
export const toInputTime = (value: string | null): string => value?.slice(0, 5) ?? '';

/** Foto privada de Embarques: el proxy valida que sea del negocio y redirige a un enlace firmado que vence. */
export const privatePhotoHref = (slug: string, path: string): string => `/api/space/${slug}/embarques/photo?path=${encodeURIComponent(path)}`;
