// Un solo formateador de dinero para la página pública, el panel, la propuesta, el PDF y los correos.
// El monto nunca cambia; solo el símbolo depende de la moneda y del país del negocio:
//   DOP                                → "RD$ 25.00"
//   USD, negocio fuera de EE. UU. (RD) → "US$ 25.00"   (en RD "$" se lee como pesos)
//   USD, negocio en EE. UU. o sin país → "$25.00"       (lo de siempre)
//   otra moneda                        → símbolo de Intl ("€25.00")
// Los separadores siguen el idioma (es-DO y en-US usan los mismos: 1,234.56).

export type Lang = 'es' | 'en';

const NUMBER_FORMATTERS: Record<Lang, Intl.NumberFormat> = {
  es: new Intl.NumberFormat('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

/** Símbolo que se muestra delante del monto. `spaced` = va con un espacio ("RD$ 25.00"). */
export function currencySymbol(currency?: string | null, country?: string | null): { symbol: string; spaced: boolean } {
  const cur = (currency || 'USD').toUpperCase();
  const ctry = (country || '').toUpperCase();
  if (cur === 'DOP') return { symbol: 'RD$', spaced: true };
  if (cur === 'USD') return ctry && ctry !== 'US' ? { symbol: 'US$', spaced: true } : { symbol: '$', spaced: false };
  try {
    const parts = new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value ?? cur;
    return { symbol: sym, spaced: sym.length > 1 };
  } catch {
    return { symbol: cur, spaced: true };
  }
}

export function formatMoney(amount: number, currency?: string | null, lang: Lang = 'es', country?: string | null): string {
  const value = Number.isFinite(amount) ? amount : 0;
  const { symbol, spaced } = currencySymbol(currency, country);
  const num = NUMBER_FORMATTERS[lang === 'en' ? 'en' : 'es'].format(Math.abs(value));
  return `${value < 0 ? '-' : ''}${symbol}${spaced ? ' ' : ''}${num}`;
}

/**
 * Formato de precios de siempre para las plantillas y el panel. Con `country` aplica la regla de arriba (US$ fuera de
 * EE. UU.); sin país queda como antes ("$25.00", "RD$ 25.00").
 */
export function formatPrice(amount: number, currency?: string | null, country?: string | null): string {
  return formatMoney(amount, currency, 'en', country);
}
