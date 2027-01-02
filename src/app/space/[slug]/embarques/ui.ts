// Clases compartidas por las pestañas de Embarques (tokens semánticos: sirven en claro y oscuro).
import { buttonClasses } from '@/components/ds/Button';

export const input =
  'w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted disabled:opacity-60 dark:[color-scheme:dark]';
export const label = 'block text-xs font-medium text-text-secondary';
export const card = 'rounded-2xl border border-border bg-surface-elevated';
export const primaryBtn = buttonClasses('primary', 'md');
export const outlineBtn = buttonClasses('secondary', 'sm');
export const hint = 'text-xs text-text-muted';

export interface Notify {
  success: (m: string) => void;
  error: (m: string) => void;
}

/** "12,50" o "12.50" → 12.5; vacío o inválido → null. */
export function parseAmount(v: string): number | null {
  const t = v.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const jsonInit = (method: 'POST' | 'PUT' | 'PATCH', body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
