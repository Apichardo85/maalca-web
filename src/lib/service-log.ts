// Registro de servicios — tipos del API (ServiceLogDtos.cs) y la cola offline del contador.
//
// El contador guarda cada conteo en valor ABSOLUTO con la hora del toque (clientUpdatedAt). Si se cae el wifi,
// los toques siguen en la tablet (localStorage) y se reenvían al volver; el API se queda, por categoría, con el
// más reciente, así que reenviar nunca duplica.

export type ServiceUnit = 'meal' | 'visit' | 'attendance' | 'other';

export interface ServiceCategory {
  id: string;
  name: string;
  nameEn: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ServiceCategoryGroup {
  id: string;
  name: string;
  nameEn: string | null;
  sortOrder: number;
  isDemo: boolean;
  categories: ServiceCategory[];
}

export interface ServiceType {
  id: string;
  name: string;
  nameEn: string | null;
  unit: ServiceUnit;
  categoryGroupId: string | null;
  communityProgramId: string | null;
  tracksRepeats: boolean;
  isPublicCounter: boolean;
  sortOrder: number;
  isActive: boolean;
  isDemo: boolean;
}

export interface ServiceCount {
  categoryId: string | null;
  count: number;
  repeats: number;
  clientUpdatedAt: string;
}

export interface ServiceSession {
  id: string;
  serviceTypeId: string;
  serviceName: string;
  serviceNameEn: string | null;
  serviceDate: string; // yyyy-MM-dd
  openedAt: string;
  closedAt: string | null;
  notes: string | null;
  openedByEmail: string | null;
  isDemo: boolean;
  total: number;
  totalRepeats: number;
  counts: ServiceCount[];
}

export const UNIT_LABELS: Record<ServiceUnit, { es: string; en: string }> = {
  meal: { es: 'Comidas', en: 'Meals' },
  visit: { es: 'Visitas', en: 'Visits' },
  attendance: { es: 'Asistencia', en: 'Attendance' },
  other: { es: 'Otro', en: 'Other' },
};

/** Umbral de la cifra pública (mismo que ServiceLogService.PublicThreshold). */
export const PUBLIC_THRESHOLD = 10;

/** Clave de una categoría en mapas locales: el total sin categorías usa '_total'. */
export const countKey = (categoryId: string | null) => categoryId ?? '_total';

export function pickName(language: string, name: string, nameEn: string | null | undefined): string {
  return language === 'en' && nameEn?.trim() ? nameEn : name;
}

// ── Cola offline ─────────────────────────────────────────────────────────────────────────────

export interface LocalCount extends ServiceCount {
  /** true = tocado en la tablet y todavía no confirmado por el API. */
  dirty: boolean;
}

export interface LocalSessionState {
  session: ServiceSession;
  counts: Record<string, LocalCount>;
}

const storageKey = (slug: string) => `maalca:servicelog:${slug}`;

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Sesiones abiertas en esta tablet (por id), con sus conteos locales. */
export function loadLocal(slug: string): Record<string, LocalSessionState> {
  const s = safeStorage();
  if (!s) return {};
  try {
    const raw = s.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as Record<string, LocalSessionState>) : {};
  } catch {
    return {};
  }
}

export function saveLocal(slug: string, state: Record<string, LocalSessionState>) {
  const s = safeStorage();
  if (!s) return;
  try {
    s.setItem(storageKey(slug), JSON.stringify(state));
  } catch {
    // Sin espacio o modo privado: el contador sigue en memoria; solo se pierde si se recarga sin red.
  }
}

/**
 * Une lo que dice el servidor con lo de la tablet: una categoría con toques sin confirmar conserva el valor
 * local (es más nuevo); el resto toma el del servidor.
 */
export function mergeServer(session: ServiceSession, local?: LocalSessionState): LocalSessionState {
  const counts: Record<string, LocalCount> = {};
  for (const c of session.counts) counts[countKey(c.categoryId)] = { ...c, dirty: false };
  if (local) {
    for (const [k, c] of Object.entries(local.counts)) {
      if (!c.dirty) continue;
      const server = counts[k];
      if (!server || new Date(c.clientUpdatedAt) > new Date(server.clientUpdatedAt)) counts[k] = c;
    }
  }
  return { session, counts };
}

export function localTotals(state: LocalSessionState) {
  const values = Object.values(state.counts);
  return {
    total: values.reduce((a, c) => a + c.count, 0),
    repeats: values.reduce((a, c) => a + c.repeats, 0),
  };
}
