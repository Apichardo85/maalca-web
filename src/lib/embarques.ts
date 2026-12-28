// Módulo Embarques: tipos de los contratos de maalca-api (EmbarquesDtos.cs, PickupDtos.cs) y textos compartidos.

export type ZonePurpose = 'pickup' | 'destination';
export type CargoUnit = 'piece' | 'cubic_foot' | 'photo';
export type PickupChannel = 'link' | 'phone' | 'counter' | 'operator';
export type PickupStatus = 'received' | 'scheduled' | 'picked_up' | 'skipped' | 'cancelled';
export type CargoPaymentMethod = 'cash' | 'transfer' | 'zelle' | 'cashapp' | 'pay_at_destination';

export interface ServiceZone {
  id: string;
  name: string;
  nameEn: string | null;
  purpose: ZonePurpose;
  isActive: boolean;
  sortOrder: number;
}

export interface CargoRate {
  id: string;
  name: string;
  nameEn: string | null;
  unit: CargoUnit;
  price: number;
  registeredPrice: number | null;
  /** Null = vale para todos los destinos. */
  destinationZoneId: string | null;
  promoNote: string | null;
  promoNoteEn: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface EmbarquesSettings {
  payAtDestinationSurcharge: number;
  recipientIdPolicy: 'before_container' | 'at_request';
  paymentMethods: CargoPaymentMethod[];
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
  /** Null = falta que el negocio la cotice. */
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

export interface RouteAnnouncement {
  acceptsPublicRequests: boolean;
  publicCode: string | null;
  pickupZoneId: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  /** Null mientras el enlace esté apagado (igual que los textos). También es lo que lleva el QR. */
  url: string | null;
  textEs: string | null;
  textEn: string | null;
}

type Label = { es: string; en: string };

export const CHANNEL_LABELS: Record<PickupChannel, Label> = {
  link: { es: 'Enlace', en: 'Link' },
  phone: { es: 'Llamada', en: 'Phone call' },
  counter: { es: 'Mostrador', en: 'Counter' },
  operator: { es: 'Oficina', en: 'Office' },
};

export const PICKUP_STATUS_LABELS: Record<PickupStatus, Label> = {
  received: { es: 'Sin ruta', en: 'No route' },
  scheduled: { es: 'En ruta asignada', en: 'Scheduled' },
  picked_up: { es: 'Recogida', en: 'Picked up' },
  skipped: { es: 'No se recogió', en: 'Missed' },
  cancelled: { es: 'Cancelada', en: 'Cancelled' },
};

export const UNIT_LABELS: Record<CargoUnit, Label> = {
  piece: { es: 'Por bulto', en: 'Per piece' },
  cubic_foot: { es: 'Por pie cúbico', en: 'Per cubic foot' },
  photo: { es: 'Se cotiza con foto', en: 'Quoted from a photo' },
};

export const PAYMENT_LABELS: Record<CargoPaymentMethod, Label> = {
  cash: { es: 'Efectivo', en: 'Cash' },
  transfer: { es: 'Transferencia', en: 'Bank transfer' },
  zelle: { es: 'Zelle', en: 'Zelle' },
  cashapp: { es: 'Cash App', en: 'Cash App' },
  pay_at_destination: { es: 'Paga en RD', en: 'Pays in DR' },
};

/** Una solicitud que el operador puede poner en una ruta: nunca tuvo parada o la suya se saltó. */
export const isAssignable = (r: Pick<PickupRequest, 'status'>) => r.status === 'received' || r.status === 'skipped';

/** "08:00:00" → "08:00" para un <input type="time">, y de vuelta. */
export const toTimeInput = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
export const fromTimeInput = (t: string) => (t ? `${t}:00` : null);

/** Fecha sin hora ("2026-12-19") en el idioma de la pantalla. Con idioma explícito el servidor y el navegador pintan lo mismo. */
export function formatDay(iso: string, language: 'es' | 'en'): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(language === 'en' ? 'en-US' : 'es', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "09:00:00" + "14:00:00" → "9:00 AM – 2:00 PM". Null si no hay ventana. */
export function formatWindow(start: string | null, end: string | null): string | null {
  const clock = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  return start && end ? `${clock(start)} – ${clock(end)}` : start ? clock(start) : null;
}

/** Ajustes del registro de clientes de la tienda (store-settings). El PUT reemplaza los tres: se mandan siempre juntos. */
export interface SignupSettings {
  signupMode: 'approval' | 'open';
  defaultPriceListId: string | null;
  signupNote: string | null;
}
