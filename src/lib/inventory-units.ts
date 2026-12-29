// Inventario por unidad (lotes, series, recepciones, proveedores): tipos y llamadas del panel.
// Todo pasa por /api/space/{slug}/stock/* (lista blanca en su route.ts) hacia /api/affiliates/{id}/* del API.

export type TrackingMode = 'none' | 'lot' | 'serial';
export type LotStatus = 'available' | 'quarantine' | 'recalled';

export interface Supplier {
  id: string;
  name: string;
  rnc?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  isActive: boolean;
  isDemo: boolean;
}

export interface ReceiptLine {
  id: string;
  inventoryItemId: string;
  itemName: string;
  quantity: number;
  unitCost: number;
  inventoryLotId?: string | null;
  lotNumber?: string | null;
  expiresAt?: string | null;
  serials: string[];
}

export interface Receipt {
  id: string;
  supplierId?: string | null;
  supplierName?: string | null;
  receivedAt: string;
  reference?: string | null;
  notes?: string | null;
  status: 'posted' | 'voided' | string;
  voidedAt?: string | null;
  isDemo: boolean;
  lines: ReceiptLine[];
}

export interface Lot {
  id: string;
  inventoryItemId: string;
  lotNumber: string;
  expiresAt?: string | null;
  manufacturedAt?: string | null;
  receivedAt: string;
  quantityOnHand: number;
  status: LotStatus;
  sellable: boolean;
  expired: boolean;
  daysToExpiry?: number | null;
  notes?: string | null;
  isDemo: boolean;
}

export interface ExpiringLot {
  lotId: string;
  inventoryItemId: string;
  itemName: string;
  lotNumber: string;
  expiresAt: string;
  daysToExpiry: number;
  quantityOnHand: number;
  status: LotStatus;
  expired: boolean;
}

export interface LotTraceRow {
  movementId: string;
  at: string;
  type: 'in' | 'out';
  quantity: number;
  reason?: string | null;
  notes?: string | null;
  orderId?: string | null;
  invoiceNumber?: string | null;
  customerName?: string | null;
}

export interface LotTrace {
  lot: Lot;
  itemName: string;
  movements: LotTraceRow[];
}

export interface Unit {
  id: string;
  inventoryItemId: string;
  serialNumber: string;
  status: 'in_stock' | 'allocated' | 'sold' | 'returned' | 'retired' | string;
  orderId?: string | null;
  createdAt: string;
  isDemo: boolean;
}

export interface Tracking {
  inventoryItemId: string;
  mode: TrackingMode;
  expiryAlertDays?: number | null;
  removalDays?: number | null;
  quantity: number;
}

export interface StockSettings {
  expiryAlertDays: number;
  removalDays: number;
}

export interface ReceiptCsvLine {
  row: number;
  inventoryItemId: string;
  itemName: string;
  mode: TrackingMode;
  quantity: number;
  unitCost: number;
  lotNumber?: string | null;
  expiresAt?: string | null;
  serial?: string | null;
}

export interface ReceiptCsvResult {
  preview: boolean;
  rows: number;
  lines: ReceiptCsvLine[];
  errors: string[];
  switchedToTracking: string[];
  receiptId?: string | null;
}

export class StockError extends Error {}

/** Llamada al API de inventario por unidad. Lanza StockError con el mensaje del API (ya en español). */
export async function stockApi<T>(slug: string, path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/space/${slug}/stock/${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message: string | undefined = data?.error?.message ?? data?.message;
    throw new StockError(message ?? `status ${res.status}`);
  }
  return data as T;
}

/** "2027-03-31" → "31/03/2027" (es) o "03/31/2027" (en), sin pasar por la zona horaria del navegador. */
export function formatDay(iso: string | null | undefined, language: 'es' | 'en'): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return language === 'es' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const LOT_STATUS_LABEL: Record<string, { es: string; en: string }> = {
  available: { es: 'Disponible', en: 'Available' },
  quarantine: { es: 'Cuarentena', en: 'Quarantine' },
  recalled: { es: 'Retirado', en: 'Recalled' },
};

export const UNIT_STATUS_LABEL: Record<string, { es: string; en: string }> = {
  in_stock: { es: 'En bodega', en: 'In stock' },
  allocated: { es: 'Apartada', en: 'Allocated' },
  sold: { es: 'Vendida', en: 'Sold' },
  returned: { es: 'Devuelta', en: 'Returned' },
  retired: { es: 'Fuera de uso', en: 'Retired' },
};
