'use client';

// Plantilla de compañías de envíos: la de Servicios con "Solicitar recogida" al frente, las próximas rutas y el tarifario.
// Todo sale del módulo Embarques; con el módulo apagado (pickup null) queda la página del negocio sin esa parte.
import Link from 'next/link';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDay, formatWindow } from '@/lib/embarques';
import { localName, moneyFormat } from '@/lib/pickup-public';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { ServiceTemplate } from './Service';

export function EmbarqueTemplate(props: PublicTemplateProps) {
  const { business } = props;
  const { pickup } = business;
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const money = moneyFormat(business.currency ?? 'USD');
  const line = { borderColor: 'var(--sv-border)' };
  const muted = { color: 'var(--sv-muted)' };

  // undefined = vista previa del panel (sin datos del módulo): se muestra el botón, que es lo que define la página.
  const lead = pickup === null ? null : (
    <div className="mt-6">
      <Link href={`/${business.slug}/recogida`} className="flex min-h-14 w-full items-center justify-center rounded-full px-8 text-base font-semibold transition hover:opacity-90 sm:inline-flex sm:w-auto" style={{ backgroundColor: 'var(--sv-accent)', color: 'var(--sv-on-accent)' }}>
        {getText('Solicitar recogida', 'Request a pickup')}
      </Link>
      {pickup && pickup.routes.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">{getText('Próximas rutas', 'Upcoming routes')}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {pickup.routes.slice(0, 6).map((r) => (
              <li key={r.code}>
                <Link href={`/${business.slug}/r/${r.code}`} className="flex h-full items-center justify-between gap-3 rounded-2xl border p-4 hover:underline" style={{ ...line, backgroundColor: 'var(--sv-surface)' }}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{r.name}</span>
                    <span className="block text-sm" style={muted}>{[formatDay(r.date, language), formatWindow(r.windowStart, r.windowEnd)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pickup && pickup.rates.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">{getText('Tarifas', 'Rates')}</h2>
          <ul className="mt-3 border-t" style={line}>
            {pickup.rates.map((r) => {
              const zone = pickup.destinationZones.find((z) => z.id === r.destinationZoneId);
              const promo = language === 'en' && r.promoNoteEn ? r.promoNoteEn : r.promoNote;
              return (
                <li key={r.id} className="flex items-start justify-between gap-4 border-b py-3" style={line}>
                  <span className="min-w-0">
                    <span className="block font-medium">{localName(r, language)}{zone && ` · ${localName(zone, language)}`}</span>
                    {promo && <span className="block text-sm" style={{ color: 'var(--sv-accent-text)' }}>{promo}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold">{r.unit === 'photo' ? getText('Con foto', 'From a photo') : money.format(r.price)}</span>
                    {r.unit === 'cubic_foot' && <span className="block text-xs" style={muted}>{getText('por pie cúbico', 'per cubic foot')}</span>}
                    {r.registeredPrice !== null && <span className="block text-xs" style={muted}>{getText('Con cuenta', 'With account')}: {money.format(r.registeredPrice)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {pickup.destinationZones.length > 0 && (
            <p className="mt-3 text-sm" style={muted}>{getText('Entregamos en', 'We deliver to')}: {pickup.destinationZones.map((z) => localName(z, language)).join(', ')}.</p>
          )}
        </section>
      )}
    </div>
  );

  return <ServiceTemplate {...props} eyebrow={getText('Envíos a República Dominicana', 'Shipping to the Dominican Republic')} lead={lead} />;
}
