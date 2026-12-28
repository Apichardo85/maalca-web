'use client';
// src/components/public/templates/Barber.tsx
//
// "Grid & Blade" — a high-contrast, condensed-type template for barbershops
// and similarly precision/rhythm-driven trades. Deliberately cold (Escarcha
// background, not the warm-cream family used by Service/Restaurant/Retail),
// with a single bold accent rule ("the blade") as the recurring graphic
// motif and a perforated "ticket stub" service card as the signature
// element — distinct from Service's mono rate-card index.
import { useEffect, useMemo, useRef, useState } from 'react';
import localFont from 'next/font/local';
import type { ProcessStep, PublicTemplateProps } from '@/lib/templates/registry';
import { resolveContactItems } from '@/lib/public-contact';
import { trackCanalClick } from '@/lib/public-events';
import { AboutSection } from '@/components/public/AboutSection';
import { sanitizeRichText } from '@/lib/sanitize-html';
import { ClampedDescription } from '@/components/public/ClampedDescription';
import { CONTACT_ICON_BY_TIPO } from '@/components/public/ContactIcons';
import { PublicFooter } from '@/components/public/PublicFooter';
import { CoverBand, resolveCoverMode } from '@/components/public/PublicHeroCover';
import { PublicBookingSection, type PublicBookingSectionHandle } from '@/components/public/booking/PublicBookingSection';
import { PublicGalleryLightbox } from '@/components/public/PublicGalleryLightbox';
import { PublicHoursSection } from '@/components/public/PublicHoursSection';
import { ItemDetailSheet } from '@/components/public/ItemDetailSheet';
import { CardOpenButton } from '@/components/public/CardOpenButton';
import { useDeepLinkedItemId } from '@/lib/use-deep-linked-item';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatPrice } from '@/lib/currency';
import SimpleLanguageToggle from '@/components/ui/SimpleLanguageToggle';
import PublicThemeToggle from '@/components/public/PublicThemeToggle';
import { deriveBrandPalette, deriveDarkBrandPalette, brandPaletteCss } from '@/lib/brand-palette';
import { getOpenStatus, formatHour, todayKeyInTimezone, type OpenStatus } from '@/lib/business-hours';
import { categoryLabel } from '@/lib/category-label';

// Scoped to this template only — condensed uppercase display for headers,
// duration and price (no separate mono role; the condensed weight already
// carries the "precision" voice this template needs).
const oswald = localFont({ src: '../../../fonts/oswald-latin-wght-normal.woff2', weight: '200 700', variable: '--font-barber-display' });

const ALL_TAB = '__all__';

// Colores derivados del color primario del negocio (ver src/lib/brand-palette.ts): las variables
// --bb-* las define una hoja de estilos (brandPaletteCss) bajo la clase .bb-scope, en claro y en oscuro
// (html[data-theme="dark"]); el segundo valor de var() es el respaldo anterior (modo claro).
const ACCENT = 'var(--bb-accent, #045AFE)';
const ON_ACCENT = 'var(--bb-on-accent, #ffffff)';
const TINTA = 'var(--bb-ink, #151312)';
const ESCARCHA = 'var(--bb-bg, #EFF1F4)';
const ACERO = 'var(--bb-muted, #5B5B5B)';
const ACERO_LIGHT = 'var(--bb-placeholder, #E4E6EA)';
const LINE = 'var(--bb-border, #dcdfe3)';
// Superficies claras (tarjetas, botón secundario) y superficies "tinta" (barras/hero con texto blanco encima):
// en oscuro la tinta es casi blanca, así que los fondos usan --bb-ink-surface.
const SURFACE = 'var(--bb-surface, #ffffff)';
const INK_SURFACE = 'var(--bb-ink-surface, #151312)';
// Semánticos (abierto / pronto / cerrado) con variante oscura definida en SEMANTIC_CSS.
const OK = 'var(--bb-ok, #34c759)';
const WARN = 'var(--bb-warn, #f5a524)';
const BAD = 'var(--bb-bad, #ff453a)';
const SEMANTIC_CSS =
  '.bb-scope{--bb-ok:#34c759;--bb-warn:#f5a524;--bb-bad:#ff453a}' +
  '[data-theme="dark"] .bb-scope{--bb-ok:#30d158;--bb-warn:#ffb340;--bb-bad:#ff6961}';

// Franja de poste de barbero: acento / blanco / tinta, en diagonal. Es el motivo gráfico que
// identifica la plantilla como barbería (hero y barra de acciones), con los colores de CADA negocio.
const POLE_STRIPE =
  'repeating-linear-gradient(-45deg, var(--bb-accent, #045AFE) 0 10px, #ffffff 10px 20px, var(--bb-stripe, var(--bb-ink, #151312)) 20px 30px, #ffffff 30px 40px)';

function formatDuration(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export function BarberTemplate({
  business,
  items,
  categories: categoriesProp,
  capabilities,
}: PublicTemplateProps) {
  const accent = business.primary_color ?? '#045AFE';
  const paletteCss = useMemo(
    () =>
      brandPaletteCss(
        'bb-scope',
        'bb',
        deriveBrandPalette(business.primary_color, business.secondary_color, business.accent_color),
        deriveDarkBrandPalette(business.primary_color, business.secondary_color, business.accent_color),
      ) + SEMANTIC_CSS,
    [business.primary_color, business.secondary_color, business.accent_color],
  );
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  // WhatsApp ya no va destacado en el hero: vive en la fila de canales (ContactSection, abajo)
  // como un canal más, igual que teléfono, Instagram, etc. — así no se singulariza.

  const categoryNames: string[] =
    categoriesProp.length > 0
      ? [...categoriesProp].sort((a, b) => a.sort_order - b.sort_order).map((c) => c.name)
      : Array.from(new Set(items.map((i) => i.category).filter((c): c is string => !!c)));

  const [activeTab, setActiveTab] = useState<string>(ALL_TAB);
  // Enlace compartido (/{slug}/p/{id}): abre el detalle de ese servicio al cargar.
  const deepLinkedId = useDeepLinkedItemId();
  const bookingRef = useRef<PublicBookingSectionHandle>(null);
  // "Abierto ahora" depende del reloj: solo en el cliente (ISR cacheada no se congela ni desajusta la
  // hidratación) y se refresca cada minuto. Sin horario/zona horaria queda en null y no se muestra.
  const [openStatus, setOpenStatus] = useState<OpenStatus | null>(null);
  const [todayKey, setTodayKey] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      setOpenStatus(getOpenStatus(business.horario, business.timezone));
      setTodayKey(todayKeyInTimezone(business.timezone));
    };
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [business.horario, business.timezone]);
  const handleReserve = (serviceId: string) => bookingRef.current?.openWithService(serviceId);

  function itemsFor(tab: string): typeof items {
    if (tab === ALL_TAB) return items;
    const catId = categoriesProp.find((c) => c.name === tab)?.id;
    return items.filter(
      (i) => (catId !== undefined && i.category_id === catId) || i.category === tab,
    );
  }

  const groupedForAll: Array<{ categoryName: string; groupItems: typeof items }> =
    categoryNames.length > 0
      ? categoryNames
          .map((name) => ({ categoryName: name, groupItems: itemsFor(name) }))
          .filter((g) => g.groupItems.length > 0)
      : [{ categoryName: '', groupItems: items }];

  const visibleItems = itemsFor(activeTab);

  return (
    <div
      className={`${oswald.variable} bb-scope`}
      style={{ minHeight: '100vh', backgroundColor: ESCARCHA, paddingBottom: '76px' }}
    >
      <style dangerouslySetInnerHTML={{ __html: paletteCss }} />
      {/* ── HERO — Tinta + duotone-leaning cover treatment ── */}
      {business.cover_image_url && resolveCoverMode(business.coverDisplay, 'overlay') === 'band' && (
        <CoverBand src={business.cover_image_url} background={INK_SURFACE} />
      )}
      <section
        style={{
          position: 'relative',
          height: '460px',
          backgroundColor: INK_SURFACE,
          overflow: 'hidden',
        }}
      >
        {business.cover_image_url && resolveCoverMode(business.coverDisplay, 'overlay') === 'overlay' && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={business.cover_image_url}
              alt=""
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'grayscale(55%) contrast(1.15)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'var(--bb-hero-overlay, linear-gradient(180deg, rgba(21,19,18,0.35), rgba(21,19,18,0.85)))',
              }}
            />
          </>
        )}

        {/* franja de poste — el sello visual de la barbería */}
        <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '10px', zIndex: 2, background: POLE_STRIPE }} />

        {/* language toggle — top-right corner, clear of the bottom-anchored
            content below and never covered by it at any viewport */}
        <div style={{ position: 'absolute', top: '22px', right: '16px', zIndex: 2, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <PublicThemeToggle variant="dark" />
          <SimpleLanguageToggle variant="dark" spanishFlag={business.spanishFlag} />
        </div>

        {/* content: anchored bottom-left */}
        <div
          className="mx-auto max-w-public-content"
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 1,
            padding: '0 32px 40px',
            color: '#fff',
          }}
        >
          {business.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={business.logo_url}
              alt={business.name}
              // Entero, no recortado (ver Store.tsx).
              style={{
                display: 'block',
                height: '78px',
                width: 'auto',
                minWidth: '78px',
                maxWidth: '230px',
                borderRadius: '11px',
                objectFit: 'contain',
                padding: '6px',
                backgroundColor: '#ffffff',
                border: '2px solid rgba(255,255,255,0.25)',
                marginBottom: '14px',
              }}
            />
          ) : (
            <div
              style={{
                width: '78px',
                height: '78px',
                borderRadius: '11px',
                backgroundColor: 'rgba(255,255,255,0.1)',
                border: '2px solid rgba(255,255,255,0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '30px',
                marginBottom: '14px',
              }}
            >
              ✂️
            </div>
          )}

          <h1
            className={oswald.className}
            style={{
              margin: 0,
              fontSize: '38px',
              fontWeight: 700,
              color: '#ffffff',
              lineHeight: 1.05,
              letterSpacing: '0.01em',
              textTransform: 'uppercase',
            }}
          >
            {business.name}
          </h1>

          {business.address && (
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>
              📍 {business.address}
            </p>
          )}

          {/* "the blade" — single bold accent rule, the recurring graphic motif */}
          <div style={{ height: '4px', width: '64px', backgroundColor: 'var(--bb-detail, #045AFE)', marginTop: '14px', marginBottom: '16px' }} />

          {openStatus && <BarberOpenPill status={openStatus} getText={getText} />}

          {/* acciones principales: lo primero que hace quien llega es entrar a la fila o pedir cita */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => bookingRef.current?.openWalkIn()}
              className={oswald.className}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                flex: '1 1 150px',
                minHeight: '52px',
                backgroundColor: ACCENT,
                color: ON_ACCENT,
                padding: '12px 20px',
                fontSize: '17px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {getText('Entrar a la fila', 'Join the line')}
            </button>
            <button
              type="button"
              onClick={() => bookingRef.current?.openBooking()}
              className={oswald.className}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                flex: '1 1 150px',
                minHeight: '52px',
                background: SURFACE,
                color: TINTA,
                padding: '12px 20px',
                fontSize: '17px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {getText('Reservar cita', 'Book a cut')}
            </button>
          </div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '16px' }}>
            {business.address && (
              <a
                href={`https://maps.google.com?q=${encodeURIComponent(business.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={oswald.className}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  textDecoration: 'underline',
                  textUnderlineOffset: '4px',
                }}
              >
                {getText('Cómo llegar', 'Get directions')}
              </a>
            )}
          </div>
        </div>
      </section>

      <AboutSection description={business.description} descriptionEn={business.descriptionEn} maxWidthClassName="max-w-public-content" language={language} />

      {/* ── PASOS ── */}
      <ProcessSection steps={business.processSteps} visible={business.sectionVisibility?.processSteps !== false} accent={accent} getText={getText} />

      {/* ── GALERÍA ── */}
      <GallerySection images={business.galleryImages} visible={business.sectionVisibility?.gallery !== false} accent={accent} getText={getText} />

      {/* ── NAV TABS — bold, condensed, underlined ── */}
      {categoryNames.length > 0 && (
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            backgroundColor: ESCARCHA,
            borderBottom: `1px solid ${LINE}`,
          }}
        >
          <div className="mx-auto max-w-public-content" style={{ padding: '0 24px' }}>
            <div
              className={`${oswald.className} [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden overflow-x-auto md:overflow-x-visible md:flex-wrap`}
              style={{ display: 'flex' }}
            >
              {[
                { key: ALL_TAB, label: getText('Todos', 'All') },
                ...categoryNames.map((n) => ({ key: n, label: categoryLabel(n, language, business.categoryTranslations) })),
              ].map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  style={{
                    flexShrink: 0,
                    padding: '14px 18px',
                    fontSize: '13px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                    color: activeTab === key ? TINTA : ACERO,
                    background: 'none',
                    borderTop: 'none',
                    borderLeft: 'none',
                    borderRight: 'none',
                    borderBottom: activeTab === key ? `3px solid ${ACCENT}` : '3px solid transparent',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── CONTENT ── */}
      <main className="mx-auto max-w-public-content" style={{ padding: '32px 24px' }}>
        {items.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '80px 0',
              textAlign: 'center',
            }}
          >
            <span style={{ fontSize: '48px' }}>✂️</span>
            <p style={{ marginTop: '16px', fontSize: '14px', color: ACERO }}>
              {getText('Servicios disponibles pronto.', 'Services available soon.')}
            </p>
          </div>
        ) : activeTab === ALL_TAB ? (
          groupedForAll.map(({ categoryName, groupItems }) => (
            <div key={categoryName || '__ungrouped__'} style={{ marginBottom: '32px' }}>
              {categoryName && <SectLabel label={categoryLabel(categoryName, language, business.categoryTranslations)} />}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {groupItems.map((item) => (
                  <ServiceCard key={item.id} item={item} onReserve={handleReserve} accent={accent} displayClassName={oswald.className} language={language} currency={business.currency} country={business.country} getText={getText} categoryTranslations={business.categoryTranslations} shareUrl={`https://maalca.com/${business.slug}/p/${item.id}`} autoOpen={deepLinkedId === item.id} />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {visibleItems.map((item) => (
              <ServiceCard key={item.id} item={item} onReserve={handleReserve} accent={accent} displayClassName={oswald.className} language={language} currency={business.currency} country={business.country} getText={getText} categoryTranslations={business.categoryTranslations} shareUrl={`https://maalca.com/${business.slug}/p/${item.id}`} autoOpen={deepLinkedId === item.id} />
            ))}
          </div>
        )}
      </main>

      {/* ── FAQ ── */}
      <FaqSection faq={business.faq} getText={getText} />

      {/* ── RESERVA (Agenda pública) ── */}
      <PublicBookingSection ref={bookingRef} slug={business.slug} language={language} accent={business.primary_color} horario={business.horario} timezone={business.timezone} enableWalkIn />

      {/* ── HORARIO — la tabla completa (antes solo había el aviso "Abierto ahora") ── */}
      <div id="info" style={{ paddingTop: '8px' }}>
        <PublicHoursSection
          horario={business.horario}
          todayKey={todayKey}
          language={language}
          getText={getText}
          headingClassName={oswald.className}
          headingColor="var(--bb-accent-text, #045AFE)"
          ink={TINTA}
          muted={ACERO}
          surface={SURFACE}
          border={LINE}
          rowBorder={LINE}
        />
      </div>

      {/* ── CONTACTO ── */}
      <ContactSection business={business} language={language} />

      {/* ── FOOTER ── */}
      <PublicFooter business={business} capabilities={capabilities} language={language} />

      {/* ── BARRA DE ACCIONES (móvil) — siempre a mano: fila o cita en un toque ── */}
      <nav
        aria-label={getText('Acciones rápidas', 'Quick actions')}
        className="sm:hidden fixed bottom-0 left-0 right-0"
        style={{ zIndex: 40, backgroundColor: INK_SURFACE, paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div aria-hidden style={{ height: '6px', background: POLE_STRIPE }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '8px 12px 10px' }}>
          <button
            type="button"
            onClick={() => bookingRef.current?.openWalkIn()}
            className={oswald.className}
            style={{ minHeight: '48px', backgroundColor: ACCENT, color: ON_ACCENT, border: 'none', fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}
          >
            {getText('Entrar a la fila', 'Join the line')}
          </button>
          <button
            type="button"
            onClick={() => bookingRef.current?.openBooking()}
            className={oswald.className}
            style={{ minHeight: '48px', backgroundColor: SURFACE, color: TINTA, border: 'none', fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}
          >
            {getText('Reservar cita', 'Book a cut')}
          </button>
        </div>
      </nav>
    </div>
  );
}

function BarberOpenPill({ status, getText }: { status: OpenStatus; getText: (es: string, en: string) => string }) {
  let dot = OK;
  let strong = getText('Abierto ahora', 'Open now');
  let rest = '';
  if (status.state === 'open') {
    rest = getText(`cierra a las ${formatHour(status.closesAt)}`, `closes at ${formatHour(status.closesAt)}`);
  } else if (status.state === 'opening_soon') {
    dot = WARN;
    strong = getText('Abre pronto', 'Opening soon');
    rest = getText(`a las ${formatHour(status.opensAt)}`, `at ${formatHour(status.opensAt)}`);
  } else {
    dot = BAD;
    strong = getText('Cerrado ahora', 'Closed now');
  }
  return (
    <div
      role="status"
      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', margin: '0 0 14px', padding: '6px 12px', backgroundColor: 'rgba(0,0,0,0.55)', color: '#ffffff', fontSize: '12px', fontWeight: 600 }}
    >
      <span aria-hidden style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: dot }} />
      <span style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>{strong}</span>
      {rest && <span style={{ fontWeight: 400, opacity: 0.85 }}>· {rest}</span>}
    </div>
  );
}

// ── SUB-COMPONENTS ──────────────────────────────────────────────────────────

function ProcessSection({
  steps,
  visible,
  accent,
  getText,
}: {
  steps?: ProcessStep[] | null;
  visible: boolean;
  accent: string;
  getText: (es: string, en: string) => string;
}) {
  if (!visible || !steps || steps.length === 0) return null;

  return (
    <section className="mx-auto max-w-public-content" style={{ padding: '32px 24px 0' }}>
      <h2 className={oswald.className} style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: 700, textTransform: 'uppercase', color: TINTA }}>
        {getText('Cómo trabajamos', 'How we work')}
      </h2>
      <ol className="grid gap-4 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li
            key={`${i}-${step.title}`}
            style={{
              backgroundColor: SURFACE,
              border: `1px solid ${LINE}`,
              borderRadius: '10px',
              padding: '16px',
            }}
          >
            <span
              className={oswald.className}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                backgroundColor: ACCENT,
                color: ON_ACCENT,
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              {String(i + 1).padStart(2, '0')}
            </span>
            <p className={oswald.className} style={{ margin: '10px 0 0', fontSize: '14px', fontWeight: 600, textTransform: 'uppercase', color: TINTA }}>
              {step.title}
            </p>
            {step.description && (
              <div
                className="prose-sm whitespace-pre-line [&_h2]:text-[13px] [&_h2]:font-semibold [&_h3]:text-[12px] [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_a]:underline"
                style={{ margin: '6px 0 0', fontSize: '12px', lineHeight: 1.5, color: ACERO }}
                dangerouslySetInnerHTML={{ __html: sanitizeRichText(step.description) }}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function GallerySection({
  images,
  visible,
  accent,
  getText,
}: {
  images?: string[] | null;
  visible: boolean;
  accent: string;
  getText: (es: string, en: string) => string;
}) {
  if (!visible || !images || images.length === 0) return null;

  return (
    <section className="mx-auto max-w-public-content" style={{ padding: '32px 24px 0' }}>
      <h2 className={oswald.className} style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: 700, textTransform: 'uppercase', color: TINTA }}>
        {getText('Galería', 'Gallery')}
      </h2>
      <PublicGalleryLightbox images={images} accent={accent} getText={getText} />
    </section>
  );
}

function SectLabel({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
      <span
        style={{
          fontSize: '11px',
          textTransform: 'uppercase',
          color: ACERO,
          letterSpacing: '0.08em',
          fontWeight: 600,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <div style={{ flex: 1, height: '1px', backgroundColor: LINE }} />
    </div>
  );
}

function ServiceCard({
  item,
  onReserve,
  accent,
  displayClassName,
  language,
  currency,
  country,
  getText,
  categoryTranslations,
  shareUrl,
  autoOpen,
}: {
  item: PublicTemplateProps['items'][number];
  onReserve: (serviceId: string) => void;
  accent: string;
  displayClassName: string;
  language: 'es' | 'en';
  currency?: 'USD' | 'DOP';
  country?: string | null;
  getText: (es: string, en: string) => string;
  categoryTranslations?: PublicTemplateProps['business']['categoryTranslations'];
  shareUrl: string;
  autoOpen: boolean;
}) {
  const imageUrl = item.imageUrl ?? item.image_url;
  const description = language === 'en' && item.descriptionEn ? item.descriptionEn : item.description;
  const displayName = language === 'en' && item.nameEn ? item.nameEn : item.name;
  const [detailOpen, setDetailOpen] = useState(false);
  useEffect(() => {
    if (autoOpen) setDetailOpen(true);
  }, [autoOpen]);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  // Con foto o descripción la tarjeta abre el detalle (foto grande, texto completo, duración y "Reservar").
  const hasDetail = Boolean(imageUrl || description);

  return (
    <>
    <div
      onClick={hasDetail ? () => setDetailOpen(true) : undefined}
      style={{
        backgroundColor: SURFACE,
        border: `1px solid ${LINE}`,
        borderRadius: '10px',
        overflow: 'hidden',
        cursor: hasDetail ? 'pointer' : 'default',
      }}
    >
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={displayName}
          style={{ display: 'block', width: '100%', height: '110px', objectFit: 'cover' }}
        />
      )}

      {/* ticket-stub perforation — the signature detail separating photo from price */}
      {imageUrl && <div style={{ borderTop: `2px dashed ${LINE}`, margin: '0 10px' }} />}

      <div style={{ padding: '10px' }}>
        <p
          className={displayClassName}
          style={{
            margin: 0,
            fontWeight: 600,
            fontSize: '13px',
            color: TINTA,
            lineHeight: 1.3,
            textTransform: 'uppercase',
          }}
        >
          {hasDetail ? <CardOpenButton onOpen={() => setDetailOpen(true)}>{displayName}</CardOpenButton> : displayName}
        </p>

        {description && (
          <div onClick={stop}>
            <ClampedDescription
              text={description}
              language={language}
              textStyle={{ margin: '4px 0 0', fontSize: '11px', color: ACERO, lineHeight: 1.4 }}
              buttonColor={ACCENT}
              buttonStyle={{ fontSize: '11px' }}
            />
          </div>
        )}

        {item.durationMinutes != null && (
          <div
            style={{
              marginTop: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              fontSize: '11px',
              color: ACERO,
            }}
          >
            <ClockIcon className="w-[11px] h-[11px] shrink-0" />
            {formatDuration(item.durationMinutes)}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '8px',
          }}
        >
          {item.price != null ? (
            <p className={displayClassName} style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--bb-accent-text, #045AFE)' }}>
              {formatPrice(item.price, currency, country)}
            </p>
          ) : (
            <span />
          )}

          {/* Área táctil de 44 px (antes 28): el cuadro visual sigue siendo pequeño dentro del botón. */}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onReserve(item.id); }}
            aria-label={`${getText('Reservar', 'Book')} — ${displayName}`}
            title={getText('Reservar', 'Book')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '44px',
              height: '44px',
              margin: '-8px -8px -8px 0',
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '30px',
                height: '30px',
                borderRadius: '6px',
                backgroundColor: ACCENT,
                color: ON_ACCENT,
              }}
            >
              <CalendarIcon className="w-[15px] h-[15px]" />
            </span>
          </button>
        </div>
      </div>
    </div>
    <ItemDetailSheet
      open={detailOpen}
      onClose={() => setDetailOpen(false)}
      name={displayName}
      description={description}
      priceLabel={item.price != null ? formatPrice(item.price, currency, country) : null}
      imageUrl={imageUrl}
      images={item.images}
      shareUrl={shareUrl}
      category={categoryLabel(item.category, language, categoryTranslations)}
      availabilityLabel={item.durationMinutes != null ? formatDuration(item.durationMinutes) : null}
      ctaLabel={getText('Reservar', 'Book')}
      onCta={() => { setDetailOpen(false); onReserve(item.id); }}
      accent={ACCENT}
      onAccent={ON_ACCENT}
      textColor={TINTA}
      mutedColor={ACERO}
      surfaceColor={SURFACE}
      language={language}
    />
    </>
  );
}

function FaqSection({
  faq,
  getText,
}: {
  faq?: PublicTemplateProps['business']['faq'];
  getText: (es: string, en: string) => string;
}) {
  if (!faq || faq.length === 0) return null;

  return (
    <section className="mx-auto max-w-public-content" style={{ padding: '0 24px 32px' }}>
      <h2 className={oswald.className} style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: 700, textTransform: 'uppercase', color: TINTA }}>
        {getText('Preguntas frecuentes', 'FAQ')}
      </h2>
      <div style={{ borderTop: `1px solid ${LINE}` }}>
        {faq.map((entry, i) => (
          <details key={`${i}-${entry.question}`} style={{ borderBottom: `1px solid ${LINE}`, padding: '14px 0' }}>
            <summary style={{ cursor: 'pointer', listStyle: 'none', fontWeight: 600, color: TINTA, fontSize: '14px' }}>
              {entry.question}
            </summary>
            <div
              className="prose-sm whitespace-pre-line [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:text-[13px] [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_a]:underline"
              style={{ margin: '8px 0 0', fontSize: '13px', lineHeight: 1.6, color: ACERO }}
              dangerouslySetInnerHTML={{ __html: sanitizeRichText(entry.answer) }}
            />
          </details>
        ))}
      </div>
    </section>
  );
}

function ContactSection({
  business,
  language,
}: {
  business: PublicTemplateProps['business'];
  language: 'es' | 'en';
}) {
  const contacts = resolveContactItems(business, language);

  if (contacts.length === 0) return null;

  return (
    <section style={{ borderTop: `1px solid ${LINE}` }}>
      <div className="mx-auto max-w-public-content" style={{ padding: '32px 24px' }}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {contacts.map((c) => {
            const Icon = CONTACT_ICON_BY_TIPO[c.tipo];
            return (
            <a
              key={c.label}
              href={c.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackCanalClick(business.slug, c.tipo, c.canalId)}
              style={{
                backgroundColor: SURFACE,
                border: `1px solid ${LINE}`,
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                textDecoration: 'none',
              }}
            >
              {Icon && <span style={{ color: TINTA }}><Icon size={22} /></span>}
              <span
                style={{
                  fontSize: '11px',
                  color: ACERO,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                {c.label}
              </span>
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: TINTA,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.value}
              </span>
            </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

