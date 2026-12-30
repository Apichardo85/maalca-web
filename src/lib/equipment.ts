// Equipos (sedes, equipos con serie, Calidad genérica, órdenes de servicio y rentas): tipos y llamadas del panel.
// Todo pasa por /api/space/{slug}/equipment/* (lista blanca en su route.ts) hacia /api/affiliates/{id}/* del API.

export type Lang = 'es' | 'en';

export class EquipmentError extends Error {}

/** Llamada al API de equipos. Lanza EquipmentError con el mensaje del API (ya en español). */
export async function equipApi<T>(slug: string, path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/space/${slug}/equipment/${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message: string | undefined = data?.error?.message ?? data?.message;
    throw new EquipmentError(message ?? `status ${res.status}`);
  }
  return data as T;
}

/** Sube una foto, la firma o un certificado y devuelve su URL https. */
export async function uploadEquipmentFile(slug: string, file: Blob, name = 'archivo'): Promise<string> {
  const form = new FormData();
  form.append('file', file, name);
  const res = await fetch(`/api/space/${slug}/equipment-upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.url) throw new EquipmentError(data?.error ?? `status ${res.status}`);
  return data.url as string;
}

// ── Tipos ──────────────────────────────────────────────────────────────────

export interface CustomerSite {
  id: string;
  customerId: string;
  name: string;
  address?: string | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  isActive: boolean;
  isDemo: boolean;
}

export type Health = 'ok' | 'attention' | 'down' | 'out_of_service';
export type Ownership = 'own' | 'customer' | 'rented';

export interface AssetRow {
  id: string;
  inventoryItemId: string;
  itemName: string;
  serialNumber: string;
  status: string;
  ownership: Ownership;
  customerId?: string | null;
  customerName?: string | null;
  customerSiteId?: string | null;
  siteName?: string | null;
  locationNote?: string | null;
  installedAt?: string | null;
  warrantyUntil?: string | null;
  underWarranty: boolean;
  healthOverride?: string | null;
  isDemo: boolean;
  health: Health;
  nextServiceDue?: string | null;
}

export interface AssetEvent {
  id: string;
  type: string;
  occurredAt: string;
  notes?: string | null;
  createdBy?: string | null;
  customerName?: string | null;
  siteName?: string | null;
}

export interface QualityReading {
  parameterId: string;
  parameterName: string;
  unit?: string | null;
  kind: 'number' | 'check';
  min?: number | null;
  max?: number | null;
  numericValue?: number | null;
  checkValue?: boolean | null;
  conforms: boolean;
}

export interface QualityInspection {
  id: string;
  qualityPlanId?: string | null;
  planName?: string | null;
  inspectedAt: string;
  result: 'pass' | 'fail' | 'observations';
  certificateUrl?: string | null;
  notes?: string | null;
  subject: string;
  assetLabel?: string | null;
  doneByName?: string | null;
  readings: QualityReading[];
}

export interface AssetDetail {
  asset: AssetRow;
  responsibleTeamMemberId?: string | null;
  responsibleName?: string | null;
  notes?: string | null;
  events: AssetEvent[];
  qualityPlanId?: string | null;
  qualityPlanName?: string | null;
  qualityPlanIsOwn: boolean;
  qualityPlanIntervalDays?: number | null;
  serviceOverdue: boolean;
  healthReasons?: string[] | null;
  inspections?: QualityInspection[] | null;
}

export interface AssetPage {
  items: AssetRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface QualityParameter {
  id: string;
  name: string;
  nameEn?: string | null;
  unit?: string | null;
  kind: 'number' | 'check';
  min?: number | null;
  max?: number | null;
  isRequired: boolean;
  sortOrder: number;
}

export interface QualityPlan {
  id: string;
  name: string;
  nameEn?: string | null;
  description?: string | null;
  intervalDays?: number | null;
  inventoryItemId?: string | null;
  inventoryItemName?: string | null;
  isPublic: boolean;
  isActive: boolean;
  isDemo: boolean;
  parameters: QualityParameter[];
}

export type WorkOrderType = 'installation' | 'preventive' | 'corrective' | 'inspection' | 'removal' | 'delivery';
export type WorkOrderStatus = 'unassigned' | 'assigned' | 'in_progress' | 'done' | 'canceled';

export interface WorkOrderPart {
  id: string;
  inventoryItemId: string;
  itemName: string;
  lotNumber?: string | null;
  quantity: number;
  notes?: string | null;
}

export interface WorkOrder {
  id: string;
  type: WorkOrderType;
  status: WorkOrderStatus;
  title?: string | null;
  description?: string | null;
  assetId?: string | null;
  assetLabel?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerSiteId?: string | null;
  siteName?: string | null;
  siteAddress?: string | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  assignedTeamMemberId?: string | null;
  assignedName?: string | null;
  doneByName?: string | null;
  scheduledFor?: string | null;
  startedAt?: string | null;
  doneAt?: string | null;
  cancelReason?: string | null;
  assetDown: boolean;
  qualityPlanId?: string | null;
  qualityPlanName?: string | null;
  parameters: QualityParameter[];
  signedByName?: string | null;
  signatureUrl?: string | null;
  photos: string[];
  resolutionNotes?: string | null;
  parts: WorkOrderPart[];
  inspectionId?: string | null;
  inspectionResult?: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface PartCatalogItem {
  id: string;
  name: string;
  category?: string | null;
  trackingMode: string;
  quantity: number;
}

export interface RentalCharge {
  id: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  prorated: boolean;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
}

export interface Rental {
  id: string;
  assetId: string;
  assetLabel: string;
  customerId: string;
  customerName: string;
  customerSiteId?: string | null;
  siteName?: string | null;
  startsOn: string;
  plannedEndOn?: string | null;
  endedOn?: string | null;
  rate: number;
  cycle: 'weekly' | 'monthly';
  deposit: number;
  depositReturned?: number | null;
  status: 'active' | 'ended' | 'canceled';
  notes?: string | null;
  isDemo: boolean;
  charges: RentalCharge[];
  unbilledPeriods: number;
}

export interface RentalPeriod {
  assetRentalId: string;
  assetLabel: string;
  customerId: string;
  customerName: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  prorated: boolean;
  isDemo?: boolean;
}

export interface ItemEquipmentSettings {
  inventoryItemId: string;
  warrantyMonths?: number | null;
  requiresInstallation: boolean;
  defaultQualityPlanId?: string | null;
  defaultQualityPlanName?: string | null;
}

export interface TeamMemberLite {
  id: string;
  name: string;
  isActive?: boolean;
}

export interface CustomerLite {
  id: string;
  name: string;
}

// ── Textos ─────────────────────────────────────────────────────────────────

export const HEALTH_LABEL: Record<Health, { es: string; en: string; cls: string }> = {
  ok: { es: 'Bien', en: 'Good', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  attention: { es: 'Atención', en: 'Attention', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  down: { es: 'Caído', en: 'Down', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  out_of_service: { es: 'Fuera de uso', en: 'Out of service', cls: 'bg-gray-200 text-gray-700 dark:bg-neutral-800 dark:text-neutral-300' },
};

export const HEALTH_REASON: Record<string, { es: string; en: string }> = {
  marked_out_of_service: { es: 'Marcado fuera de uso', en: 'Marked out of service' },
  open_corrective_down: { es: 'Correctivo abierto: no funciona', en: 'Open corrective: not working' },
  last_inspection_failed: { es: 'La última inspección no cumple', en: 'Last inspection failed' },
  last_inspection_observations: { es: 'La última inspección dejó observaciones', en: 'Last inspection had observations' },
  service_overdue: { es: 'Preventivo vencido', en: 'Preventive service overdue' },
  warranty_expiring: { es: 'La garantía vence pronto', en: 'Warranty ends soon' },
  pending_installation: { es: 'Falta la instalación', en: 'Installation pending' },
};

export const OWNERSHIP_LABEL: Record<Ownership, { es: string; en: string }> = {
  own: { es: 'Nuestro', en: 'Ours' },
  customer: { es: 'Vendido', en: 'Sold' },
  rented: { es: 'Rentado', en: 'Rented' },
};

export const EVENT_LABEL: Record<string, { es: string; en: string }> = {
  received: { es: 'Recibido', en: 'Received' },
  sold: { es: 'Vendido', en: 'Sold' },
  returned: { es: 'Devuelto', en: 'Returned' },
  assigned: { es: 'Cliente asignado', en: 'Customer assigned' },
  moved: { es: 'Cambio de sede', en: 'Site changed' },
  installed: { es: 'Instalado', en: 'Installed' },
  retired: { es: 'Retirado', en: 'Retired' },
  note: { es: 'Nota', en: 'Note' },
  serviced: { es: 'Servicio', en: 'Service' },
  rented: { es: 'Rentado', en: 'Rented' },
};

export const WO_TYPE_LABEL: Record<WorkOrderType, { es: string; en: string }> = {
  installation: { es: 'Instalación', en: 'Installation' },
  preventive: { es: 'Preventivo', en: 'Preventive' },
  corrective: { es: 'Correctivo', en: 'Corrective' },
  inspection: { es: 'Inspección', en: 'Inspection' },
  removal: { es: 'Retiro', en: 'Removal' },
  delivery: { es: 'Entrega', en: 'Delivery' },
};

export const WO_STATUS_LABEL: Record<WorkOrderStatus, { es: string; en: string }> = {
  unassigned: { es: 'Sin asignar', en: 'Unassigned' },
  assigned: { es: 'Asignada', en: 'Assigned' },
  in_progress: { es: 'En curso', en: 'In progress' },
  done: { es: 'Hecha', en: 'Done' },
  canceled: { es: 'Cancelada', en: 'Canceled' },
};

export const RESULT_LABEL: Record<string, { es: string; en: string; cls: string }> = {
  pass: { es: 'Cumple', en: 'Pass', cls: 'text-emerald-700 dark:text-emerald-400' },
  fail: { es: 'No cumple', en: 'Fail', cls: 'text-red-700 dark:text-red-400' },
  observations: { es: 'Con observaciones', en: 'With observations', cls: 'text-amber-700 dark:text-amber-400' },
};

export function formatDay(iso: string | null | undefined, language: Lang): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return language === 'es' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function money(n: number, language: Lang): string {
  return n.toLocaleString(language === 'es' ? 'es-DO' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function rangeLabel(p: QualityParameter, language: Lang): string {
  if (p.kind === 'check') return language === 'es' ? 'Sí / No' : 'Yes / No';
  const u = p.unit ? ` ${p.unit}` : '';
  if (p.min != null && p.max != null) return `${p.min}–${p.max}${u}`;
  if (p.min != null) return `≥ ${p.min}${u}`;
  if (p.max != null) return `≤ ${p.max}${u}`;
  return p.unit ?? '';
}

export const ui = {
  input: 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm',
  chip: 'flex min-h-9 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40',
  chipOn: 'flex min-h-9 items-center justify-center rounded-full border border-gray-900 bg-gray-900 px-3 text-xs font-semibold text-white dark:border-white dark:bg-white dark:text-neutral-900',
  card: 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4',
  primary: 'min-h-10 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900',
  secondary: 'min-h-10 rounded-full border border-gray-300 px-4 text-sm font-semibold text-gray-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200',
  label: 'mb-1 block text-xs font-semibold text-gray-600 dark:text-neutral-400',
  muted: 'text-xs text-gray-500 dark:text-neutral-400',
};

/** Miembros del equipo para asignar técnico o responsable (activos). */
export async function loadTeam(slug: string): Promise<TeamMemberLite[]> {
  const res = await fetch(`/api/space/${slug}/personal`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  const rows: { id: string; name: string; isActive?: boolean; status?: string }[] = Array.isArray(data) ? data : data?.data ?? [];
  return rows.filter((m) => m.isActive !== false && m.status !== 'Inactive').map((m) => ({ id: m.id, name: m.name }));
}

/** Clientes para elegir (busca por nombre). */
export async function searchCustomers(slug: string, q = ''): Promise<CustomerLite[]> {
  const res = await fetch(`/api/space/${slug}/customers?limit=50${q ? `&search=${encodeURIComponent(q)}` : ''}`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const rows: { id: string; name: string }[] = Array.isArray(data) ? data : data?.data ?? data?.items ?? [];
  return rows.map((c) => ({ id: c.id, name: c.name }));
}
