'use client';

// "Mis cotizaciones" del miembro: las que pidió con su cuenta, con su estado. Una recibida que el negocio todavía no
// respondió no trae monto ni enlace (el API no los manda); una enviada se abre en la página de la propuesta, donde la
// acepta. La usan la hoja de cuenta de la tienda y /[slug]/cuenta, con los colores de cada una.
import { formatMoney } from '@/lib/currency';
import { QUOTE_STATUS_LABEL, type StoreQuoteSummary } from '@/lib/store-account';

interface Props {
  quotes: StoreQuoteSummary[];
  language: 'es' | 'en';
  getText: (es: string, en: string) => string;
  country?: string | null;
  ink: string;
  muted: string;
  border: string;
  accent?: string;
}

export function StoreQuotesList({ quotes, language, getText, country, ink, muted, border, accent }: Props) {
  if (quotes.length === 0) return null;
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(language === 'en' ? 'en-US' : 'es-DO', { day: 'numeric', month: 'short' });
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {quotes.map((q) => {
        const label = QUOTE_STATUS_LABEL[q.status]?.[language] ?? q.status;
        const actionable = q.status === 'Sent';
        return (
          <li key={q.id} style={{ borderTop: `1px solid ${border}`, padding: '10px 0', display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600, color: ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.title}</span>
              <span style={{ color: muted }}>
                {date(q.createdAt)}
                {' · '}{q.lineCount} {getText(q.lineCount === 1 ? 'producto' : 'productos', q.lineCount === 1 ? 'product' : 'products')}
                {' · '}
                <span style={actionable && accent ? { color: accent, fontWeight: 700 } : undefined}>{label}</span>
                {q.status === 'Sent' && q.expiresAt && (
                  <>{' · '}{getText('vence', 'expires')} {date(q.expiresAt)}</>
                )}
              </span>
            </span>
            <span style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
              {q.amount != null && <strong style={{ color: ink }}>{formatMoney(q.amount, q.currency, language, country)}</strong>}
              {q.token && (
                <a href={`/propuesta/${q.token}`} style={{ display: 'block', marginTop: 2, color: ink, textDecoration: 'underline' }}>
                  {actionable ? getText('Revisar y aceptar', 'Review and accept') : getText('Ver', 'View')}
                </a>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
