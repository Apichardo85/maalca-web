// Rutas y flota (R1–R4): tipos que reflejan RouteDtos.cs, FleetService.cs, CrewSkillService.cs y ShipmentService.cs.

export interface UnroutedOrder {
  id: string;
  code: string;
  customerId: string;
  customerName: string;
  address: string | null;
  total: number;
  currency: string;
  status: string;
  createdAt: string;
  scheduledFor: string | null;
  fulfillmentType: string | null;
}

export interface UnroutedWorkOrder {
  id: string;
  type: string;
  status: string;
  title: string | null;
  customerId: string;
  customerName: string;
  customerSiteId: string | null;
  siteName: string | null;
  address: string | null;
  scheduledFor: string | null;
  assignedTeamMemberId: string | null;
}

export interface Unrouted {
  orders: UnroutedOrder[];
  workOrders: UnroutedWorkOrder[];
}

export interface FuelEntry {
  id: string;
  vehicleId: string;
  vehiclePlate: string;
  routeId: string | null;
  routeName: string | null;
  teamMemberId: string | null;
  teamMemberName: string | null;
  filledAt: string;
  quantity: number;
  unit: 'l' | 'gal';
  totalCost: number;
  odometer: number | null;
  receiptUrl: string | null;
  notes: string | null;
  expenseId: string | null;
}

export interface ProfitRow {
  key: string | null;
  label: string;
  routes: number;
  distance: number | null;
  routesWithoutOdometer: number;
  fuel: number;
  expenses: number;
  labor: number;
  fixedCost: number;
  totalCost: number;
  revenue: number;
  margin: number;
  costPerDistance: number | null;
  costPerStop: number | null;
  stops: number;
  stopsDone: number;
  stopsSkipped: number;
  routeDate?: string | null;
  vehicle?: string | null;
  driver?: string | null;
}

export interface Profitability {
  by: 'route' | 'driver' | 'vehicle';
  unit: 'km' | 'mi';
  currency: string;
  from: string;
  to: string;
  rows: ProfitRow[];
  totals: ProfitRow;
}

export interface Skill {
  id: string;
  name: string;
  nameEn: string | null;
  isActive: boolean;
}

export interface CustomerRequirement {
  skillId: string;
  skillName: string;
  customerSiteId: string | null;
  siteName: string | null;
}

export interface RouteCrewCheck {
  routeId: string;
  covered: boolean;
  stops: { stopId: string; customerId: string; customerName: string; siteName: string | null; required: Skill[]; missing: Skill[] }[];
  suggestions: { teamMemberId: string; name: string; covers: Skill[]; onRoute: boolean }[];
}

export interface Carrier {
  id: string;
  name: string;
  trackingUrlTemplate: string | null;
  phone: string | null;
  isActive: boolean;
}

export interface Shipment {
  id: string;
  orderId: string;
  orderCode: string;
  carrierId: string;
  carrierName: string;
  trackingNumber: string;
  trackingUrl: string | null;
  cost: number | null;
  status: 'shipped' | 'delivered' | 'returned';
  shippedAt: string;
  deliveredAt: string | null;
  notes: string | null;
  customerName: string | null;
}

/** Un enlace que guardó el dueño (https, validado por el API): se abre en otra pestaña sin pasar el origen. */
export const safeHttps = (url: string | null | undefined) => (url && /^https:\/\//i.test(url) ? url : null);

/** CSV hecho en el navegador con lo que ya devolvió el API. Las celdas que empiezan con = + - @ se abren como texto. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    let t = String(v);
    if (/^[=+\-@]/.test(t) && typeof v === 'string') t = `'${t}`;
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\n');
}

export function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
