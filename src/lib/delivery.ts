// Reparto (PWA del conductor): tipos que reflejan RouteDtos.cs / ContainerDtos.cs de maalca-api.
import type { AgreedPrice, OpenInvoice } from '@/lib/receivables';

export type RouteStatus = 'planned' | 'loading' | 'in_progress' | 'completed' | 'cancelled';
export type StopStatus = 'pending' | 'visited' | 'skipped' | 'failed';

export interface RouteSummary {
  id: string;
  name: string;
  routeDate: string;
  vehiclePlate: string | null;
  driverName: string | null;
  status: RouteStatus;
  loadedFull: number | null;
  stopsTotal: number;
  stopsDone: number;
}

export interface RouteStop {
  id: string;
  /** null en una recogida (kind "pickup"): una solicitud de Embarques no crea cliente. */
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
  sortOrder: number;
  status: StopStatus;
  visitedAt: string | null;
  notes: string | null;
  /** Modo camión: cuándo marcó "llegué" / "salí" y la ubicación GPS del cliente (para navegar). */
  arrivedAt?: string | null;
  departedAt?: string | null;
  customerLat?: number | null;
  customerLng?: number | null;
  /** "pickup" = recogida de Embarques. Ausente en un API anterior a ese módulo. */
  kind?: 'delivery' | 'pickup';
  pickupRequestId?: string | null;
  /** Número de la solicitud (4821); al cliente se le muestra como EMB-4821. */
  pickupCode?: number | null;
}

export interface ContainerBalanceItem {
  containerTypeId: string;
  containerTypeName: string;
  delivered: number;
  returned: number;
  damaged: number;
  adjustments: number;
  outstanding: number;
}

export interface DriverAnaquel {
  id: string;
  qrCode: string;
  label: string | null;
  location: string | null;
}

/** Lo ya registrado en una parada (entrega, envases, cobro): la hoja impresa sale llena con esto. */
export interface StopResult {
  items: { itemId: string | null; description: string; quantity: number; unitPrice: number; lineTotal: number }[];
  total: number;
  containersDelivered: number;
  containersReturned: number;
  containersDamaged: number;
  paymentAmount: number;
  paymentMethod: string | null;
}

export interface DriverStop {
  stop: RouteStop;
  containers: ContainerBalanceItem[];
  anaqueles: DriverAnaquel[];
  amountOwed: number;
  creditOnAccount: number;
  hasOverdue: boolean;
  openInvoices: OpenInvoice[];
  contractNumber: string | null;
  racksLoaned: number;
  bottlesLoaned: number;
  creditDays: number | null;
  agreedPrices: AgreedPrice[] | null;
  result?: StopResult | null;
}

export interface ContainerTypeLite {
  id: string;
  name: string;
  isActive: boolean;
}

export interface DriverSheet {
  routeId: string;
  name: string;
  routeDate: string;
  status: RouteStatus;
  vehiclePlate: string | null;
  loadedFull: number | null;
  stops: DriverStop[];
  containerTypes: ContainerTypeLite[];
  generatedAt: string;
}

export interface Reconciliation {
  routeId: string;
  status: RouteStatus;
  loadedFull: number | null;
  deliveredFull: number;
  returnedEmpty: number;
  damaged: number;
  fullRemaining: number | null;
  stopsTotal: number;
  stopsVisited: number;
  stopsSkipped: number;
  stopsFailed: number;
  stopsPending: number;
  salesTotal: number;
  collectedCash: number;
  collectedTransfer: number;
  /** Solo rutas con recogidas (Embarques). Ausentes en un API anterior a ese módulo. */
  collectedAtDestination?: number;
  collectedZelle?: number;
  collectedCashApp?: number;
  paymentsToConfirm?: number;
  amountToConfirm?: number;
  packagesDeclared?: number;
  packagesCollected?: number;
  pickupPayments?: PickupPayment[];
}

/** Cobro por Zelle o Cash App en una recogida: queda por confirmar hasta que el dueño lo ve en su cuenta. */
export interface PickupPayment {
  stopId: string;
  displayCode: string;
  senderName: string;
  method: string;
  amount: number;
  reference: string | null;
  proofPath: string | null;
  confirmedAt: string | null;
}

export interface ProductLite {
  id: string;
  name: string;
  price: number;
}

export interface AnaquelScan {
  anaquel: { id: string; qrCode: string; label: string | null; location: string | null; customerId: string | null; customerName: string | null };
}

/** El QR puede traer el código solo o una URL que lo contiene: se queda con los 12 hex del código si los encuentra. */
export function extractQrCode(raw: string): string {
  const m = raw.match(/[0-9A-Fa-f]{12}/);
  return (m ? m[0] : raw).trim().toUpperCase();
}

/** Con coordenadas del cliente abre la navegación punto a punto; si no, busca por dirección. */
export function mapsUrl(address: string, lat?: number | null, lng?: number | null): string {
  if (lat != null && lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Ruta en curso con su última posición (GET routes/live, tablero del dueño). */
export interface LiveRoute {
  routeId: string;
  name: string;
  vehiclePlate: string | null;
  driverName: string | null;
  stopsTotal: number;
  stopsDone: number;
  currentStopId: string | null;
  currentStopCustomer: string | null;
  currentStopArrivedAt: string | null;
  lat: number | null;
  lng: number | null;
  positionAt: string | null;
  secondsSincePosition: number | null;
}

// ── Admin de reparto (vehículos, planificador de rutas, facturar ciclo) ─────────────────────────

export interface Vehicle {
  id: string;
  plate: string;
  name: string | null;
  capacityContainers: number;
  driverId: string | null;
  driverName: string | null;
  status: string;
  isActive: boolean;
  notes: string | null;
}

export interface AdminRoute {
  id: string;
  name: string;
  routeDate: string;
  vehicleId: string | null;
  vehiclePlate: string | null;
  driverId: string | null;
  driverName: string | null;
  status: RouteStatus;
  loadedFull: number | null;
  notes: string | null;
  stopsTotal: number;
  stopsDone: number;
  stops: RouteStop[];
}

/** Ruta fija: crea sola la ruta del día en los días marcados. days: 0 = domingo … 6 = sábado. */
export interface RouteTemplate {
  id: string;
  name: string;
  vehicleId: string | null;
  vehiclePlate: string | null;
  driverId: string | null;
  driverName: string | null;
  days: number[];
  isActive: boolean;
  notes: string | null;
  stopsTotal: number;
  stops: { customerId: string; customerName: string; customerAddress: string | null; sortOrder: number }[];
}

export interface DriverOption {
  id: string;
  name: string;
}

export interface UnbilledCustomer {
  customerId: string;
  customerName: string;
  billingCycle: string | null;
  creditDays: number | null;
  deliveries: number;
  total: number;
  oldestDelivery: string;
  cycleEnd: string;
  ready: boolean;
  readyDeliveries: number;
  readyTotal: number;
}

export interface UnbilledReport {
  asOf: string;
  customers: UnbilledCustomer[];
  totalUnbilled: number;
  totalReady: number;
}

export interface BillRow {
  customerId: string;
  customerName: string;
  status: 'invoiced' | 'preview' | 'empty' | 'zero_total';
  deliveries: number;
  total: number;
  throughDate: string;
  dueDate: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
}

export interface BillResult {
  dryRun: boolean;
  rows: BillRow[];
  invoicesCreated: number;
  totalInvoiced: number;
}

// ── Envases (admin): tipos y anaqueles ──────────────────────────────────────────────────────────

export interface ContainerType {
  id: string;
  name: string;
  capacityLiters: number | null;
  deposit: number;
  isActive: boolean;
}

export interface Anaquel {
  id: string;
  qrCode: string;
  label: string | null;
  location: string | null;
  capacity: number;
  status: string;
  customerId: string | null;
  customerName: string | null;
  notes: string | null;
}

export const ANAQUEL_STATUSES = ['disponible', 'activo', 'pendiente_reposicion', 'completo', 'danado', 'fuera_servicio'] as const;

/** Cobros y entregas de hoy (GET board/today, tablero del dueño). */
export interface OwnerBoardToday {
  date: string;
  collected: { total: number; cash: number; transfer: number; count: number };
  deliveries: { count: number; fullDelivered: number; emptiesReturned: number; damaged: number; stopsNotHome: number };
}
