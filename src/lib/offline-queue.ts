// Cola de acciones del conductor sin conexión (entregas, recogidas, paradas omitidas y avisos "voy en camino").
//
// Cómo funciona: si el envío falla por red (sin señal, tiempo agotado), la acción se guarda en el teléfono
// (localStorage, por ruta) y se reenvía sola al volver la señal. Cada entrega lleva su idempotencyKey, así que
// si la primera petición sí llegó y solo se perdió la respuesta, el API contesta "duplicada" y no repite nada.
// Una acción que el servidor rechaza (parada ya atendida, ruta cerrada…) queda marcada con su error para que
// la persona la revise; nunca se descarta sola.
//
// La foto de un comprobante no cabe en localStorage: se guarda en IndexedDB y la acción lleva su id. Al enviar, primero sube
// la foto y después el registro, ya con la ruta privada que devolvió la subida.

import type { DriverSheet, PickupResult } from '@/lib/delivery';

export interface QueuedAction {
  id: string;
  kind: 'delivery' | 'skip' | 'pickup' | 'notify';
  stopId: string;
  url: string;
  body: unknown;
  /** Texto corto para mostrar ("PRUEBA Colmado"). */
  label: string;
  createdAt: number;
  /** Solo para kind=skip: el estado final de la parada. */
  skipStatus?: 'skipped' | 'failed';
  /** Solo para kind=pickup: lo que se muestra (códigos, total) mientras el servidor no responde. */
  pickupResult?: PickupResult;
  /** Foto pendiente de subir: su id en IndexedDB y a dónde se sube. */
  photoId?: string;
  photoUrl?: string;
  /** Motivo por el que el servidor la rechazó; sin error = pendiente de envío. */
  error?: string;
}

export interface FlushResult {
  sent: number;
  failed: number;
  remaining: number;
}

export type PostOrQueueResult = { queued: true; action: QueuedAction } | { queued: false; res: Response };

const EVENT = 'maalca-route-queue';
const keyOf = (routeId: string) => `maalca:route-queue:${routeId}`;
const flushing = new Set<string>();

export function readQueue(routeId: string): QueuedAction[] {
  try {
    const raw = localStorage.getItem(keyOf(routeId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QueuedAction[]) : [];
  } catch {
    return [];
  }
}

/** Devuelve false si el teléfono no pudo guardarla: entonces no se le puede decir al conductor que quedó guardada. */
function writeQueue(routeId: string, list: QueuedAction[]): boolean {
  let saved = true;
  try {
    if (list.length === 0) localStorage.removeItem(keyOf(routeId));
    else localStorage.setItem(keyOf(routeId), JSON.stringify(list));
  } catch {
    saved = false; // sin almacenamiento (modo privado, lleno)
  }
  try {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { routeId } }));
  } catch {
    // Sin window (pruebas): nada que avisar.
  }
  return saved;
}

export function onQueueChange(routeId: string, handler: () => void): () => void {
  const listener = (e: Event) => {
    if ((e as CustomEvent).detail?.routeId === routeId) handler();
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function enqueueAction(routeId: string, a: Omit<QueuedAction, 'id' | 'createdAt'>): QueuedAction {
  const action: QueuedAction = { ...a, id: crypto.randomUUID(), createdAt: Date.now() };
  if (!writeQueue(routeId, [...readQueue(routeId), action])) throw new Error('queue_not_saved');
  return action;
}

export function removeAction(routeId: string, id: string) {
  const photoId = readQueue(routeId).find((a) => a.id === id)?.photoId;
  if (photoId) void photoStore('readwrite', (s) => s.delete(photoId)).catch(() => {});
  writeQueue(routeId, readQueue(routeId).filter((a) => a.id !== id));
}

function patchAction(routeId: string, id: string, patch: Partial<QueuedAction>) {
  writeQueue(routeId, readQueue(routeId).map((a) => (a.id === id ? { ...a, ...patch } : a)));
}

// ── Fotos pendientes ─────────────────────────────────────────────────────────

function photoStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('maalca-route-photos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('photos');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('photos', mode);
      const req = run(tx.objectStore('photos'));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

function uploadPhoto(url: string, photo: Blob, timeoutMs: number): Promise<Response> {
  const form = new FormData();
  form.append('file', new File([photo], 'comprobante', { type: photo.type }));
  return fetchWithTimeout(url, { method: 'POST', body: form }, timeoutMs);
}

const withProof = (body: unknown, path: string) => ({ ...(body as object), paymentProofPath: path });

export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 10000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

const postInit = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/**
 * Envía ahora; si no hay red, guarda la acción en la cola y lo avisa. Una respuesta del servidor (aunque sea error) nunca se
 * encola. Lanza un error si tampoco se pudo guardar en el teléfono.
 */
export async function postOrQueue(
  routeId: string,
  a: Omit<QueuedAction, 'id' | 'createdAt'>,
  timeoutMs = 10000,
  photo: Blob | null = null,
): Promise<PostOrQueueResult> {
  let action = a;
  let pendingPhoto = photo;
  try {
    if (pendingPhoto && a.photoUrl) {
      const up = await uploadPhoto(a.photoUrl, pendingPhoto, 20000);
      if (!up.ok) return { queued: false, res: up };
      action = { ...a, body: withProof(a.body, (await up.json()).path) };
      pendingPhoto = null;
    }
    const res = await fetchWithTimeout(action.url, postInit(action.body), timeoutMs);
    return { queued: false, res };
  } catch {
    if (pendingPhoto) {
      const photoId = crypto.randomUUID();
      const blob = pendingPhoto;
      await photoStore('readwrite', (s) => s.put(blob, photoId));
      action = { ...action, photoId };
    }
    return { queued: true, action: enqueueAction(routeId, action) };
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    // El API responde { error: { code, message } }; se aceptan también las formas planas.
    const msg = data?.error?.message ?? (typeof data?.error === 'string' ? data.error : undefined) ?? data?.message ?? data?.detail ?? data?.title;
    if (typeof msg === 'string' && msg) return msg;
  } catch {
    // cuerpo no JSON
  }
  return `Error ${res.status}`;
}

/** Reenvía en orden lo pendiente. Se detiene si falla la red, la sesión o el servidor (5xx); los rechazos 4xx quedan con su error. */
export async function flushQueue(routeId: string): Promise<FlushResult> {
  if (flushing.has(routeId)) return { sent: 0, failed: 0, remaining: readQueue(routeId).length };
  flushing.add(routeId);
  let sent = 0;
  let failed = 0;
  try {
    const list = readQueue(routeId);
    for (const [i, action] of list.entries()) {
      if (action.error) continue;
      // "Voy en camino" de una parada que ya se atendió: avisar ahora solo confunde al cliente.
      if (action.kind === 'notify' && list.slice(i + 1).some((a) => a.stopId === action.stopId && a.kind !== 'notify')) {
        removeAction(routeId, action.id);
        continue;
      }
      let res: Response;
      try {
        let body = action.body;
        if (action.photoId && action.photoUrl) {
          const photoId = action.photoId;
          const photo = await photoStore<Blob | undefined>('readonly', (s) => s.get(photoId)).catch(() => undefined);
          // Si el teléfono la borró, el registro sale igual: con referencia escrita vale, y sin ella el API pide revisarlo.
          if (photo) {
            const up = await uploadPhoto(action.photoUrl, photo, 30000);
            if (!up.ok) {
              if (up.status === 401 || up.status === 403 || up.status >= 500) break;
              patchAction(routeId, action.id, { error: await readError(up) });
              failed++;
              continue;
            }
            body = withProof(body, (await up.json()).path);
            patchAction(routeId, action.id, { body, photoId: undefined });
            void photoStore('readwrite', (s) => s.delete(photoId)).catch(() => {});
          }
        }
        // La recogida conserva la hora en que se hizo, no la de cuando volvió la señal: el cliente la ve en su seguimiento.
        const timed = action.kind === 'pickup' ? { ...(body as object), deliveredAt: new Date(action.createdAt).toISOString() } : body;
        res = await fetchWithTimeout(action.url, postInit(timed), 15000);
        // Reloj del teléfono adelantado: el API no acepta horas futuras. Vale más el registro que su hora exacta.
        if (res.status === 400 && timed !== body) res = await fetchWithTimeout(action.url, postInit(body), 15000);
      } catch {
        break; // sigue sin red
      }
      if (res.ok) {
        removeAction(routeId, action.id);
        sent++;
        continue;
      }
      if (res.status === 401 || res.status === 403 || res.status >= 500) break; // sesión vencida o servidor caído: se reintenta luego
      if ((action.kind === 'skip' && res.status === 409) || (action.kind === 'notify' && (res.status === 409 || res.status === 404))) {
        removeAction(routeId, action.id); // esa parada ya estaba atendida (o la ruta cerrada): nada más que hacer
        sent++;
        continue;
      }
      patchAction(routeId, action.id, { error: await readError(res) });
      failed++;
    }
  } finally {
    flushing.delete(routeId);
  }
  return { sent, failed, remaining: readQueue(routeId).length };
}

/** Marca en la hoja las paradas con acciones en cola (visitada / omitida), para que el conductor vea su avance real. */
export function applyQueueToSheet(sheet: DriverSheet, queue: QueuedAction[]): DriverSheet {
  // Solo lo pendiente de envío cuenta como avance; lo que el servidor rechazó no se pinta como hecho.
  const pending = queue.filter((a) => !a.error);
  if (pending.length === 0) return sheet;
  const byStop = new Map(pending.filter((a) => a.kind !== 'notify').map((a) => [a.stopId, a]));
  const notified = new Set(pending.filter((a) => a.kind === 'notify').map((a) => a.stopId));
  return {
    ...sheet,
    stops: sheet.stops.map((stop) => {
      const s = stop.pickup && notified.has(stop.stop.id) ? { ...stop, pickup: { ...stop.pickup, enRouteNotified: true } } : stop;
      const a = byStop.get(s.stop.id);
      if (!a || s.stop.status !== 'pending') return s;
      const status = a.kind === 'skip' ? (a.skipStatus ?? 'skipped') : 'visited';
      const pickup = s.pickup && a.pickupResult ? { ...s.pickup, result: a.pickupResult } : s.pickup;
      return { ...s, pickup, stop: { ...s.stop, status } };
    }),
  };
}

const sheetKey = (routeId: string) => `maalca:route-sheet:${routeId}`;

export function saveSheetSnapshot(routeId: string, sheet: DriverSheet) {
  try {
    localStorage.setItem(sheetKey(routeId), JSON.stringify({ savedAt: Date.now(), sheet }));
  } catch {
    // sin almacenamiento: se sigue sin copia local
  }
}

export function readSheetSnapshot(routeId: string): { savedAt: number; sheet: DriverSheet } | null {
  try {
    const raw = localStorage.getItem(sheetKey(routeId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
