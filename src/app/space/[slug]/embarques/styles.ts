// Clases que comparten las pestañas de Embarques. Alto mínimo de 44 px: el mostrador trabaja con tablet y teléfono.
export const panel = 'rounded-2xl border border-border bg-surface p-4';
export const input = 'dark:[color-scheme:dark] min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted';
export const label = 'mb-1 block text-xs font-medium text-text-secondary';
export const primaryBtn = 'min-h-11 rounded-full bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50';
export const outlineBtn = 'min-h-11 rounded-full border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-elevated disabled:opacity-50';
export const smallBtn = 'min-h-9 rounded-full border border-border px-3 text-xs font-semibold text-text-primary hover:bg-surface-elevated disabled:opacity-50';
export const chip = 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold';
export const amberChip = `${chip} bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300`;
export const greenChip = `${chip} bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300`;
export const mutedChip = `${chip} bg-surface-elevated text-text-secondary`;

export type Notify = { success: (m: string) => void; error: (m: string) => void };
