// Reparto (PWA del conductor): tipos que reflejan RouteDtos.cs / ContainerDtos.cs de maalca-api.
import type { CargoPaymentMethod, CargoRate, PickupLine } from '@/lib/embarques';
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
  /** Null en una recogida de embarques: ahí customerName, teléfono y dirección son los de quien envía. */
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
  kind?: 'delivery' | 'pickup' | 'service';
  pickupRequestId?: string | null;
  pickupCode?: number | null;
  /** Entrega de un pedido con flota propia (las líneas salen del pedido). */
  orderId?: string | null;
  orderCode?: string | null;
  /** Parada de servicio: se atiende terminando su orden de servicio en Equipos. */
  workOrderId?: string | null;
  workOrderType?: string | null;
  workOrderStatus?: string | null;
  workOrderTitle?: string | null;
  siteName?: string | null;
  /** Pedido contra entrega aún sin cobrar: lo que se cobra en la puerta. */
  orderAmountDue?: number | null;
  /** Constancia de la parada atendida: quién recibió, la firma y las fotos. */
  proof?: StopProof | null;
}

export interface StopProof {
  deliveryId: string;
  deliveredAt: string;
  receivedBy: string | null;
  signedByName: string | null;
  signatureUrl: string | null;
  photos: string[];
}

/** Parada de cliente suelto (la que maneja la lista de clientes de la ruta); las de pedido o servicio van aparte. */
export const isPlainStop = (s: RouteStop) => (s.kind ?? 'delivery') === 'delivery' && !s.orderId;

export interface CrewMember {
  teamMemberId: string;
  name: string;
  role: 'driver' | 'technician' | 'helper';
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

/** Lo registrado en una recogida. amountDue = total + recargo por pagar en destino. */
export interface PickupResult {
  displayCode: string;
  total: number;
  surcharge: number;
  amountDue: number;
  estimatedTotal: number;
  difference: number;
  paymentMethod: string | null;
  paymentAmount: number;
  /** Zelle o Cash App que el negocio todavía no confirma. */
  paymentPending: boolean;
  paymentReference: string | null;
  pieces: { code: string; description: string }[];
}

export interface DriverPickup {
  pickupRequestId: string;
  displayCode: string;
  lines: PickupLine[];
  estimatedTotal: number;
  needsQuote: boolean;
  recipientName: string;
  destinationZoneId: string | null;
  destinationZone: string | null;
  isRegistered: boolean;
  photoPath: string | null;
  enRouteNotified: boolean;
  result: PickupResult | null;
}

/** Tarifario y formas de cobro: vienen en la hoja para que la recogida funcione sin señal. */
export interface DriverCargo {
  rates: CargoRate[];
  paymentMethods: CargoPaymentMethod[];
  payAtDestinationSurcharge: number;
  zelleContact: string | null;
  cashAppTag: string | null;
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
  /** Solo en paradas de recogida (Embarques). */
  pickup?: DriverPickup | null;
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
  cargo?: DriverCargo | null;
  fleet?: DriverFleet | null;
}

export interface InspectionParameter {
  id: string;
  name: string;
  nameEn: string | null;
  unit: string | null;
  kind: 'number' | 'check' | string;
  min: number | null;
  max: number | null;
  isRequired: boolean;
}

/** El vehículo de la ruta en el teléfono del chofer: odómetro y la inspección antes de salir. */
export interface DriverFleet {
  vehicleId: string | null;
  odometerUnit: 'km' | 'mi';
  vehicleOdometer: number | null;
  odometerStart: number | null;
  odometerEnd: number | null;
  inspectionPlanId: string | null;
  inspectionPlanName: string | null;
  inspectionPlanNameEn: string | null;
  inspectionParameters: InspectionParameter[];
  preDepartureInspectionId: string | null;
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
  // Embarques: en una ruta de reparto llegan en 0 y con la lista vacía.
  collectedAtDestination?: number;
  /** Zelle y Cash App cuentan como cobrados solo cuando el negocio los confirma. */
  collectedZelle?: number;
  collectedCashApp?: number;
  paymentsToConfirm?: number;
  amountToConfirm?: number;
  packagesDeclared?: number;
  packagesCollected?: number;
  pickupPayments?: PickupPayment[] | null;
}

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
  odometerUnit?: 'km' | 'mi';
  odometer?: number | null;
  costPerDistance?: number | null;
  inspectionPlanId?: string | null;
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
  crew?: CrewMember[] | null;
  odometerStart?: number | null;
  odometerEnd?: number | null;
  odometerUnit?: 'km' | 'mi' | null;
  inspectionPlanId?: string | null;
  preDepartureInspectionId?: string | null;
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
