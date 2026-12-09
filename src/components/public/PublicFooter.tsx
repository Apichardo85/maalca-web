// src/components/public/PublicFooter.tsx
// Shared footer for all 4 public templates — social links, business identity,
// address, and "Powered by MaalCa". Only ever imported by the 4 templates,
// which already declare 'use client', so it doesn't need its own directive
// (same pattern as AboutSection.tsx).
import Link from 'next/link';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { resolveContactItems, resolveSocialLinks } from '@/lib/public-contact';
import { CONTACT_ICON_BY_TIPO } from '@/components/public/ContactIcons';
import { trackCanalClick } from '@/lib/public-events';
import { SOCIAL_ICON_BY_TIPO } from '@/components/public/SocialIcons';
import { WEEK_DAY_ORDER, WEEK_DAY_LABELS_ES, WEEK_DAY_LABELS_EN, formatHour } from '@/lib/business-hours';
import { googleMapsUrl } from '@/lib/maps';

interface Props {
  business: PublicTemplateProps['business'];
  capabilities: PublicTemplateProps['capabilities'];
  language?: 'es' | 'en';
  /** Teléfono y correo en el pie. Solo para plantillas sin sección de contacto propia (Community, Dealer):
   *  las demás ya los muestran arriba y repetirlos sería ruido. */
  showContact?: boolean;
}

const EN_TO_ES_DAY: Record<string, string> = {
  monday: 'lunes', tuesday: 'martes', wednesday: 'miercoles', thursday: 'jueves',
  friday: 'viernes', saturday: 'sabado', sunday: 'domingo',
};

/** Weekday AS SEEN IN the given IANA timezone, via Intl.DateTimeFormat — not the
 *  visitor's local day, which would be wrong for a business hours display. Intl
 *  only gives us the day in English reliably; mapped to the Spanish key used by
 *  HorarioDayDto.dia so callers can match it directly. Returns null for a
 *  missing/invalid timezone so the caller can skip the "today" line. */
function todayInTimezone(timezone: string | null | undefined): string | null {
  if (!timezone) return null;
  try {
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long' }).format(new Date());
    return EN_TO_ES_DAY[weekday.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

export function PublicFooter({ business, capabilities, language = 'es', showContact = false }: Props) {
  const social = resolveSocialLinks(business);
  const contacts = showContact
    ? resolveContactItems(business, language).filter((c) => c.tipo === 'Telefono' || c.tipo === 'Email')
    : [];
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const horario = business.horario ?? [];
  const today = todayInTimezone(business.timezone);
  const todayEntry = today ? horario.find((h) => h.dia === today) : null;

  return (
    <footer className="pf-root" style={{ borderTop: '1px solid var(--pf-border, #e5e3de)', backgroundColor: 'var(--pf-bg, #f8f6f1)' }}>
      {/* Tokens neutros del footer: la luz es el valor por defecto (fallback de cada var()); en
          modo oscuro se redefinen aquí porque este componente es compartido y no conoce el prefijo
          de variables (--rt-, --bb-, …) de cada plantilla. */}
      <style>{`[data-theme="dark"] .pf-root{--pf-border:#35322c;--pf-bg:transparent;--pf-chip-bg:#2a2723;--pf-chip-border:#3a362f;--pf-chip-ink:#d6d1c6;--pf-ink:#ece8e0;--pf-muted:#a29b8d;--pf-faint:#8a8477}`}</style>
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '40px 24px 32px', textAlign: 'center' }}>
        {social.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', marginBottom: '28px' }}>
            {social.map((s) => {
              const Icon = SOCIAL_ICON_BY_TIPO[s.tipo];
              return (
                <a
                  key={s.tipo}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.tipo}
                  onClick={() => trackCanalClick(business.slug, s.tipo, s.canalId)}
                  style={{
                    color: 'var(--pf-chip-ink, #4a4a4a)',
                    backgroundColor: 'var(--pf-chip-bg, #ffffff)',
                    border: '0.5px solid var(--pf-chip-border, #ece9e2)',
                    borderRadius: '9999px',
                    width: '48px',
                    height: '48px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textDecoration: 'none',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                  }}
                >
                  {Icon && <Icon size={20} />}
                </a>
              );
            })}
          </div>
        )}

        <p style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--pf-ink, #1a1a1a)' }}>
          {business.name}
        </p>

        {business.address && (
          <p style={{ margin: '6px 0 0', fontSize: '13px' }}>
            <a
              href={googleMapsUrl(business.address)}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--pf-muted, #888)', textDecoration: 'none' }}
            >
              📍 {business.address}
            </a>
          </p>
        )}

        {contacts.length > 0 && (
          <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 18px', fontSize: '13px' }}>
            {contacts.map((c) => {
              const Icon = CONTACT_ICON_BY_TIPO[c.tipo];
              return (
                <a
                  key={`${c.tipo}-${c.canalId ?? c.value}`}
                  href={c.href}
                  onClick={() => trackCanalClick(business.slug, c.tipo, c.canalId)}
                  style={{ color: 'var(--pf-muted, #888)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  {Icon && <Icon size={14} />}
                  {c.value}
                </a>
              );
            })}
          </div>
        )}

        {horario.length > 0 && (
          <div style={{ marginTop: '14px', fontSize: '13px', color: 'var(--pf-muted, #888)' }}>
            {todayEntry && (
              <p style={{ margin: 0 }}>
                🕒{' '}
                {todayEntry.cerrado
                  ? getText('Cerrado hoy', 'Closed today')
                  : `${getText('Hoy', 'Today')}: ${formatHour(todayEntry.abre)} – ${formatHour(todayEntry.cierra)}`}
              </p>
            )}
            <details style={{ marginTop: todayEntry ? '6px' : 0, display: 'inline-block', textAlign: 'left' }}>
              <summary style={{ cursor: 'pointer', color: 'var(--pf-faint, #aaa)', fontSize: '12px' }}>
                {getText('Ver horario completo', 'View full hours')}
              </summary>
              <div style={{ marginTop: '8px' }}>
                {WEEK_DAY_ORDER.map((day) => {
                  const entry = horario.find((h) => h.dia === day);
                  if (!entry) return null;
                  const label = language === 'en' ? WEEK_DAY_LABELS_EN[day] : WEEK_DAY_LABELS_ES[day];
                  return (
                    <p key={day} style={{ margin: '2px 0', fontSize: '12px', fontWeight: day === today ? 700 : 400 }}>
                      {label}: {entry.cerrado ? getText('Cerrado', 'Closed') : `${formatHour(entry.abre)} – ${formatHour(entry.cierra)}`}
                    </p>
                  );
                })}
              </div>
            </details>
          </div>
        )}

        {/* Visibilidad de plataforma: el crédito se muestra en TODOS los planes (decisión de producto). */}
        {(
          <Link
            href="/servicios"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '20px',
              fontSize: '12px',
              color: 'var(--pf-faint, #aaa)',
              textDecoration: 'none',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.svg" alt="" width={14} height={14} style={{ display: 'block' }} />
            Powered by <span style={{ fontWeight: 600, color: 'var(--pf-muted, #888)' }}>MaalCa</span>
          </Link>
        )}
      </div>
    </footer>
  );
}
