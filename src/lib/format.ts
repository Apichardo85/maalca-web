// Formato de fecha, dinero y números con el idioma del panel o de la página del negocio (biblia §3).
// Antes muchas pantallas llamaban toLocaleDateString() sin idioma: tomaba el del navegador y una pantalla en
// español mostraba 12/30/2026. El idioma sale de <html lang>, que useSimpleLanguage mantiene al día (y que en
// el panel arranca en el idioma del negocio).

export type UiLanguage = 'es' | 'en';

export function currentLanguage(): UiLanguage {
  if (typeof document !== 'undefined' && document.documentElement.lang?.toLowerCase().startsWith('en')) return 'en';
  return 'es';
}

export function localeOf(language: UiLanguage = currentLanguage()): string {
  return language === 'en' ? 'en-US' : 'es-DO';
}

/** "2026-12-30" o "2026-12-30T00:00:00Z" es un día sin hora: se arma en hora local para que no salga el día anterior. */
function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  if (/^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?Z?)?$/.test(value)) {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

/** 30 dic 2026 · Dec 30, 2026 */
export function formatDate(value: string | Date | null | undefined, language?: UiLanguage): string {
  if (!value) return '—';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(localeOf(language), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** 30 dic 2026, 3:15 p. m. · Dec 30, 2026, 3:15 PM */
export function formatDateTime(value: string | Date | null | undefined, language?: UiLanguage): string {
  if (!value) return '—';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(localeOf(language), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatNumber(value: number | null | undefined, language?: UiLanguage): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString(localeOf(language));
}

export function formatMoney(value: number | null | undefined, currency = 'USD', language?: UiLanguage): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(localeOf(language), { style: 'currency', currency }).format(value);
}
