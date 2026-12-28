'use client';
// src/components/public/templates/Community.tsx
//
// Vitrina pública para MaalCa Comunidad (comedores, bancos de alimentos, causas
// comunitarias) — Fase 2-4 del backlog (WEB-COM-001/002/003/004). Sigue el mismo patrón de
// composición de los otros 3 templates (hero → descripción → bloques propios →
// PublicFooter), pero deliberadamente más simple/institucional: esto no vende un
// producto, muestra impacto real y cómo ayudar.
//
// Identidad visual: usa el azul de marca de MaalCa (--brand-primary en globals.css,
// #045AFE) como acento por defecto — no se definió paleta nueva para este template. Si
// el afiliado configuró su propio primary_color, ese gana (mismo patrón que los otros
// templates: business.primary_color ?? fallback).
//
// Causas / Punto de Entrega / meta de recaudación: esto es contenido real, editable por el
// afiliado desde Dashboard > Contenido (ver ContenidoTab.tsx) — nunca datos de muestra
// fabricados, porque esta plantilla renderiza páginas públicas reales (ej.
// maalca.com/neighborhood-transformation-center). Causas es tabla propia desde 2026-09-25
// (Causa.cs, antes columna JSON) -- se lee via /api/public/affiliates/{slug}/causas.
// "Recaudado este mes" es lo que el afiliado REPORTA a mano (no existe integración de
// donaciones vía Stripe Connect todavía — Fase 3 del backlog), por eso el copy dice
// "Recaudado este mes" y no "en vivo": sería engañoso implicar
// un contador automático que no existe. Eventos/Actividades (2026-09-25) sí se renderiza acá
// ahora ("Próximos eventos") — entidad propia y transversal (Activity.cs, ver registry.ts),
// pero el nav del dashboard que lo alimenta solo está habilitado para Community por ahora.
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { AboutSection } from '@/components/public/AboutSection';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PublicGalleryLightbox } from '@/components/public/PublicGalleryLightbox';
import { CoverBackdrop, CoverBand, resolveCoverMode } from '@/components/public/PublicHeroCover';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import SimpleLanguageToggle from '@/components/ui/SimpleLanguageToggle';
import { formatPrice } from '@/lib/currency';
import { googleMapsUrl } from '@/lib/maps';
import PublicThemeToggle from '@/components/public/PublicThemeToggle';
import { CommunitySignupForm } from '@/components/public/community/CommunitySignupForm';
import { ExternalCheckoutFrame, ExternalCheckoutModal } from '@/components/public/community/ExternalCheckout';
import { deriveBrandPalette, deriveDarkBrandPalette, themeVarsCss } from '@/lib/brand-palette';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';
const MAALCA_BLUE = '#045AFE';
// Neutros y tintes semánticos como variables CSS (definidas en <style> con themeVarsCss, claro +
// html[data-theme="dark"]); el hex de cada fallback es el valor claro original.
const PAPER = 'var(--cm-bg, #F7F8FA)';
const SURFACE = 'var(--cm-surface, #FFFFFF)';
const BORDER = 'var(--cm-border, #E3E6EC)';
const TRACK = 'var(--cm-track, #F7F8FA)';
const INK = 'var(--cm-ink, #161A22)';
const MUTED = 'var(--cm-muted, #5B6472)';
const GREEN = 'var(--cm-green, #1A8A5C)';
const GREEN_BG = 'var(--cm-green-bg, #E8F6EF)';
const AMBER = 'var(--cm-amber, #B4740E)';
const AMBER_BG = 'var(--cm-amber-bg, #FBF1DF)';
const BLUE = 'var(--cm-blue, #2E5BFF)';
const BLUE_BG = 'var(--cm-blue-bg, #E8F0FE)';

const LIGHT_VARS: Record<string, string> = {
  'cm-bg': '#F7F8FA',
  'cm-surface': SURFACE,
  'cm-border': BORDER,
  'cm-track': '#F7F8FA',
  'cm-ink': '#161A22',
  'cm-muted': '#5B6472',
  'cm-green': '#1A8A5C',
  'cm-green-bg': '#E8F6EF',
  'cm-amber': '#B4740E',
  'cm-amber-bg': '#FBF1DF',
  'cm-blue': '#2E5BFF',
  'cm-blue-bg': '#E8F0FE',
};
const DARK_VARS: Record<string, string> = {
  'cm-bg': '#0E1118',
  'cm-surface': '#161A23',
  'cm-border': '#262C38',
  'cm-track': '#262C38',
  'cm-ink': '#E8EBF2',
  'cm-muted': '#9AA3B2',
  'cm-green': '#4CD697',
  'cm-green-bg': 'rgba(76,214,151,0.16)',
  'cm-amber': '#F2B556',
  'cm-amber-bg': 'rgba(242,181,86,0.16)',
  'cm-blue': '#8CA9FF',
  'cm-blue-bg': 'rgba(140,169,255,0.16)',
};

type Causa = NonNullable<PublicTemplateProps['business']['causas']>[number];
type CommunityImpact = NonNullable<PublicTemplateProps['business']['communityImpact']>;

function HandsIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 11V6a2 2 0 1 1 4 0v4" />
      <path d="M11 10V4a2 2 0 1 1 4 0v7" />
      <path d="M15 10V6a2 2 0 1 1 4 0v7c0 3.9-2.7 7-7 7-2.4 0-4-1-5.5-2.8L3 13.5a1.6 1.6 0 0 1 2.6-1.8L7 13" />
    </svg>
  );
}

function BoxIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8 12 3 3 8l9 5 9-5Z" />
      <path d="M3 8v9l9 5 9-5V8" />
      <path d="M12 13v9" />
    </svg>
  );
}

function HeartIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 14c1.5-1.5 3-3.2 3-5.5A4.5 4.5 0 0 0 13.5 5 4.5 4.5 0 0 0 5 8.5C5 13 12 19 12 19s3.7-3.1 7-5" />
      <path d="M12 19s-7-6-7-10.5" />
    </svg>
  );
}

function TruckIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h11v10H3z" />
      <path d="M14 10h4l3 3v3h-7z" />
      <circle cx="7.5" cy="18" r="1.5" />
      <circle cx="17.5" cy="18" r="1.5" />
    </svg>
  );
}

function CalendarIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

const CAUSA_META: Record<Causa['type'], { icon: typeof HeartIcon; color: string; bg: string; es: string; en: string }> = {
  money: { icon: HeartIcon, color: GREEN, bg: GREEN_BG, es: 'Dinero', en: 'Money' },
  time: { icon: HandsIcon, color: BLUE, bg: BLUE_BG, es: 'Tiempo', en: 'Time' },
  in_kind: { icon: BoxIcon, color: AMBER, bg: AMBER_BG, es: 'Especie', en: 'In-kind' },
};

function whatsappDonateLink(
  whatsapp: string | null | undefined,
  businessName: string,
  getText: (es: string, en: string) => string,
  causaTitle?: string,
): string | null {
  if (!whatsapp) return null;
  const digits = whatsapp.replace(/[^\d]/g, '');
  if (!digits) return null;
  // Misma cuenta de WhatsApp del negocio para todas las causas de dinero — no hay Stripe
  // Connect por causa todavia (Fase 3), asi que la causa solo cambia el TEXTO del mensaje
  // para que el afiliado sepa a que quiere destinar la donacion.
  const message = causaTitle
    ? getText(
        `Hola, quiero donar a ${businessName} para: ${causaTitle}`,
        `Hi, I'd like to donate to ${businessName} for: ${causaTitle}`,
      )
    : getText(
        `Hola, quiero donar a ${businessName}`,
        `Hi, I'd like to donate to ${businessName}`,
      );
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function CommunityTemplate({ business, capabilities }: PublicTemplateProps) {
  // `items` (catalogo generico) ya no aplica a Community -- "Programas" tiene su propia
  // entidad (business.programs, ver CommunityProgram.cs / registry.ts), por eso no se
  // destructura acá aunque PublicTemplateProps siga exponiendolo para los otros 4 templates.
  const accent = business.primary_color ?? MAALCA_BLUE;
  // Acento en oscuro: el color de marca se aclara lo necesario para leerse sobre el fondo oscuro
  // (texto ≥4.5:1, botones/barras ≥3:1) y el texto sobre el botón se recalcula. En claro todo
  // sigue siendo el acento original, tal cual. El hero conserva el acento crudo con texto blanco.
  const darkPalette = deriveDarkBrandPalette(business.primary_color, business.secondary_color, business.accent_color, MAALCA_BLUE);
  // Neutros (fondo, superficie, bordes, tinta, texto secundario) con el matiz de la marca, igual que las demás
  // plantillas; los tintes semánticos (verde/ámbar/azul de estados y métricas) siguen fijos a propósito.
  const lightPalette = deriveBrandPalette(business.primary_color, business.secondary_color, business.accent_color, MAALCA_BLUE);
  const lightAccentHex = /^#[0-9a-fA-F]{3,8}$/.test(accent.trim()) ? accent.trim() : MAALCA_BLUE;
  const themeCss = themeVarsCss(
    'cm-scope',
    {
      ...LIGHT_VARS,
      'cm-bg': lightPalette.bg, 'cm-surface': lightPalette.surface, 'cm-border': lightPalette.border,
      'cm-track': lightPalette.bg, 'cm-ink': lightPalette.ink, 'cm-muted': lightPalette.muted,
      'cm-accent': lightAccentHex, 'cm-accent-text': lightPalette.accentText, 'cm-on-accent': lightPalette.onAccent,
    },
    {
      ...DARK_VARS,
      'cm-bg': darkPalette.bg, 'cm-surface': darkPalette.surface, 'cm-border': darkPalette.border,
      'cm-track': darkPalette.border, 'cm-ink': darkPalette.ink, 'cm-muted': darkPalette.muted,
      'cm-accent': darkPalette.accent, 'cm-accent-text': darkPalette.accentText, 'cm-on-accent': darkPalette.onAccent,
    },
  );
  const accentText = `var(--cm-accent-text, ${lightPalette.accentText})`;
  // El hero va sobre el acento crudo (en claro y en oscuro): su texto es blanco o casi negro según el contraste
  // con ese color (una marca amarilla con texto blanco no se lee).
  // Portada: por defecto en franja completa (la de una organización suele ser un flyer con letras). Con
  // "overlay" la foto va de fondo con velo, y entonces el texto del hero es siempre blanco.
  const coverMode = resolveCoverMode(business.coverDisplay, 'band');
  const coverBackdrop = !!business.cover_image_url && coverMode === 'overlay';
  const heroInk = coverBackdrop ? '#ffffff' : lightPalette.onAccent;
  const heroOnDark = heroInk.toLowerCase() === '#ffffff';
  const accentFill = `var(--cm-accent, ${lightAccentHex})`;
  const onAccent = `var(--cm-on-accent, ${lightPalette.onAccent})`;
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const currency = business.currency ?? 'USD';
  const country = business.country;
  const locale = language === 'es' ? 'es-DO' : 'en-US';

  const metrics = business.communityMetrics;
  const mealsServed = metrics?.mealsServedThisMonth;
  const avgCostPerPlate = metrics?.avgCostPerPlate ?? null;

  // "Programas" -- rediseno backlog 2026-09-26 (ver CommunityProgram.cs). Ya NO es el
  // catalogo generico (`items`, tabla Services) -- viene de su propio campo
  // `business.programs`, ya filtrado a activos y ordenado por el backend.
  const programs = (business.programs ?? []).filter((p) => p.title?.trim());

  const causas = (business.causas ?? []).filter((c) => c.title?.trim());
  const processSteps =
    business.sectionVisibility?.processSteps === false
      ? []
      : (business.processSteps ?? []).filter((s) => s.title?.trim());
  const impact: CommunityImpact | null = business.communityImpact ?? null;
  // Ya vienen filtrados a "proximos" y ordenados por fecha desde el endpoint publico (ver
  // getActivities en app/[slug]/page.tsx) -- solo se descarta un titulo vacio, igual que causas.
  const activities = (business.activities ?? []).filter((a) => a.title?.trim());

  // Causas de tipo 'time' (voluntariado) todavia no tienen canal de inscripcion propio --
  // al hacer clic solo se expande la tarjeta para mostrar el contacto del negocio (mismo
  // WhatsApp que Dinero, pero SIN generar un link de donacion: aqui es solo informativo
  // hasta que se decida un canal real de voluntariado).
  const [expandedCausaId, setExpandedCausaId] = useState<string | null>(null);
  // Inscripción a eventos: cuál evento tiene el formulario abierto y cuántos lugares se tomaron en
  // esta visita (el cupo del servidor puede tener hasta un minuto de caché, esto lo mantiene al día).
  const [openActivityId, setOpenActivityId] = useState<string | null>(null);
  const [spotsTaken, setSpotsTaken] = useState<Record<string, number>>({});

  // Módulos — no todo trial comunitario acepta donaciones en dinero ni publicó causas/punto de
  // entrega todavía. Clave ausente = visible, mismo default que el resto de sectionVisibility.
  const monetaryDonationsEnabled = business.sectionVisibility?.monetaryDonations ?? true;
  const causasVisible = business.sectionVisibility?.causas ?? true;
  const puntoDeEntregaVisible = business.sectionVisibility?.puntoDeEntrega ?? true;

  // Cobro externo (Zeffy, etc. -- ver ExternalCheckout.tsx). Si existe, el botón de donar y las causas de
  // dinero van al formulario del proveedor y no a Stripe/WhatsApp. Con progressSource 'hidden' MaalCa no
  // muestra su barra ni el monto manual: el formulario del proveedor ya trae su propio progreso real, y
  // mostrar los dos es enseñar dos números distintos.
  const externalCheckout = business.donationCheckout ?? null;
  const showManualRaised = !externalCheckout || externalCheckout.progressSource === 'maalca';
  const [externalModalOpen, setExternalModalOpen] = useState(false);

  const hasFundraisingGoal =
    showManualRaised &&
    monetaryDonationsEnabled &&
    impact != null &&
    (impact.fundraisingGoalAmount != null || impact.fundraisingCurrentAmount != null);

  const showCausas = causasVisible && causas.length > 0;
  const showPuntoDeEntrega =
    puntoDeEntregaVisible && !!(impact?.deliverySchedule?.trim() || impact?.deliveryAcceptedItems?.trim() || business.address);

  const donateLink = whatsappDonateLink(business.whatsapp, business.name, getText);

  // Cobro real via Stripe Connect (backlog 2026-09-26, DonationService) -- mismo patron que
  // CartDrawer.handleCardCheckout: siempre intenta el cobro con tarjeta primero; si el
  // afiliado no tiene Connect activo (checkoutUrl null) o el fetch falla, cae al link de
  // WhatsApp existente (donateLink), y solo si tampoco hay WhatsApp configurado queda
  // deshabilitado con "proximamente".
  const [donationAmount, setDonationAmount] = useState(25);
  const [donationCheckoutState, setDonationCheckoutState] = useState<'idle' | 'loading' | 'unavailable'>('idle');

  function openExternalCheckout() {
    if (!externalCheckout) return;
    if (externalCheckout.displayMode === 'link') {
      window.open(externalCheckout.pageUrl, '_blank', 'noopener,noreferrer');
    } else if (externalCheckout.displayMode === 'embedded') {
      document.getElementById('donar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setExternalModalOpen(true);
    }
  }

  async function handleDonateCheckout() {
    if (externalCheckout) {
      openExternalCheckout();
      return;
    }
    setDonationCheckoutState('loading');
    try {
      const origin = window.location.origin;
      const res = await fetch(`${API_BASE}/api/public/affiliates/${business.slug}/donations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: donationAmount,
          currency,
          successUrl: `${origin}${window.location.pathname}?donated=true`,
          cancelUrl: `${origin}${window.location.pathname}?donated=false`,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
    } catch {
      // sigue al fallback de abajo
    }
    if (donateLink) {
      window.location.href = donateLink;
      return;
    }
    setDonationCheckoutState('unavailable');
  }

  // Segundo stat del grid: solo si hay algo real que mostrar además de comidas servidas — nunca
  // un número inventado para llenar la cuadrícula. Prioridad: recaudado este mes > causas activas.
  // Preferir el total real calculado por Stripe Connect (DonationService, backlog 2026-09-26)
  // sobre el monto que el afiliado reporta a mano -- null significa "todavia sin Connect
  // activo", ahi cae al reportado a mano como antes.
  const raisedThisMonth = showManualRaised
    ? business.donationsRaisedThisMonth ?? impact?.fundraisingCurrentAmount ?? null
    : null;

  const secondStat =
    monetaryDonationsEnabled && raisedThisMonth != null
      ? { value: formatPrice(raisedThisMonth, currency, country), label: getText('recaudado este mes', 'raised this month') }
      : causas.length > 0
        ? { value: String(causas.length), label: getText(causas.length === 1 ? 'causa activa' : 'causas activas', causas.length === 1 ? 'active cause' : 'active causes') }
        : null;

  const otherCounters = (business.serviceCounters ?? []).filter((c) => c.unit !== 'meal' && c.totalThisMonth > 0);
  const hasMeals = typeof mealsServed === 'number' && mealsServed > 0;
  const impactStats: Array<{ key: string; value: string; label: string }> =
    hasMeals || otherCounters.length > 0
      ? [
          ...(hasMeals
            ? [{ key: 'meals', value: mealsServed!.toLocaleString(locale), label: getText('Comidas servidas este mes', 'Meals served this month') }]
            : []),
          ...otherCounters.map((c) => ({
            key: c.serviceTypeId,
            value: c.totalThisMonth.toLocaleString(locale),
            label: `${getText(c.name, c.nameEn?.trim() || c.name)} · ${getText('este mes', 'this month')}`,
          })),
          ...(secondStat ? [{ key: 'second', ...secondStat }] : []),
        ]
      : [];

  return (
    <div style={{ backgroundColor: PAPER, color: INK, minHeight: '100vh' }} className="font-sans cm-scope">
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      {business.cover_image_url && coverMode === 'band' && (
        <CoverBand src={business.cover_image_url} background={PAPER} />
      )}
      <header style={{ backgroundColor: accent }} className="relative overflow-hidden">
        {coverBackdrop && <CoverBackdrop src={business.cover_image_url!} />}
        <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
          <SimpleLanguageToggle variant={heroOnDark ? 'dark' : 'light'} spanishFlag={business.spanishFlag} />
          <PublicThemeToggle variant={heroOnDark ? 'dark' : 'light'} />
        </div>
        <div className="relative z-10 mx-auto max-w-[860px] px-4 pb-12 pt-14 text-center sm:pt-16" style={{ color: heroInk }}>
          {business.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={business.logo_url}
              alt={business.name}
              className="mx-auto mb-5 h-20 w-20 rounded-2xl border-2 border-white/40 bg-white object-contain p-2 shadow-lg"
            />
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-current/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
            🤝 {getText('Espacio comunitario', 'Community space')}
          </span>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{business.name}</h1>
          {business.address && (
            <p className="mt-2 text-sm opacity-80">
              <a
                href={googleMapsUrl(business.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-current/40 underline-offset-2 hover:decoration-current"
              >
                📍 {business.address}
              </a>
            </p>
          )}
          {/* Acción principal arriba, sin bajar media página: donar (si acepta dinero) y cómo ayudar. */}
          {(monetaryDonationsEnabled || showCausas) && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {monetaryDonationsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (externalCheckout) openExternalCheckout();
                    else document.getElementById('donar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="rounded-full px-6 py-3 text-sm font-semibold shadow-md transition hover:opacity-90"
                  style={coverBackdrop
                    ? { backgroundColor: accent, color: lightPalette.onAccent }
                    : { backgroundColor: heroInk, color: accent }}
                >
                  💛 {getText('Donar', 'Donate')}
                </button>
              )}
              {showCausas && (
                <a
                  href="#ayudar"
                  className="rounded-full border-2 px-6 py-[10px] text-sm font-semibold transition hover:opacity-90"
                  style={{ borderColor: heroInk, color: heroInk }}
                >
                  {getText('Otras formas de ayudar', 'Other ways to help')}
                </a>
              )}
            </div>
          )}
        </div>
      </header>

      <AboutSection
        description={business.description}
        descriptionEn={business.descriptionEn}
        maxWidthClassName="max-w-[860px]"
        language={language}
      />

      {/* ── Métricas de impacto (WEB-COM-002) — solo cifras reales, nunca relleno inventado ── */}
      {/* Sin datos no se muestra: 0 comidas este mes no es un logro que enseñar, es que aún no hay registro. Las
          comidas salen del registro de servicios (o de los combos servidos); las demás cifras públicas del registro
          (visitas, asistencia) se suman como tarjetas propias. El segundo stat (recaudado/causas) solo acompaña. */}
      {impactStats.length > 0 && (
        <section className="mx-auto mt-10 max-w-[860px] px-4">
          {/* grid-cols-1 en mobile — un número grande (ej. "$1,240,000.00") no cabe en la mitad de una pantalla
              angosta a la vez que el label. break-all + text-2xl/3xl son el respaldo para montos igual de largos. */}
          <div className={`grid grid-cols-1 gap-3 ${impactStats.length > 1 ? 'sm:grid-cols-2' : ''} ${impactStats.length > 2 ? 'lg:grid-cols-3' : ''}`}>
            {impactStats.map((stat) => (
              <div
                key={stat.key}
                className="rounded-2xl border p-6 text-center"
                style={{ borderColor: BORDER, backgroundColor: SURFACE }}
              >
                <p className="break-all text-2xl font-bold sm:text-3xl" style={{ color: accentText }}>
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide" style={{ color: MUTED }}>
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Cómo trabajamos — los pasos que el negocio escribe en Diseño → Contenido (processSteps), igual que
           Restaurant/Barber/Service/Retail. Sin pasos o con la sección apagada no se muestra: antes salían tres
           frases genéricas que ninguna organización había dicho. ── */}
      {processSteps.length > 0 && (
        <section className="mx-auto mt-10 max-w-[860px] px-4">
          <h2 className="text-lg font-semibold" style={{ color: INK }}>
            {getText('Cómo trabajamos', 'How we work')}
          </h2>
          <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {processSteps.map((step, i) => (
              <li key={`${i}-${step.title}`} className="rounded-xl border p-4" style={{ borderColor: BORDER, backgroundColor: SURFACE }}>
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold"
                  style={{ backgroundColor: accentFill, color: onAccent }}
                >
                  {i + 1}
                </span>
                <p className="mt-2 text-sm font-medium" style={{ color: INK }}>{step.title}</p>
                {step.description?.trim() && (
                  <p className="mt-1 text-sm" style={{ color: MUTED }}>{step.description}</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ── Programas — entidad propia CommunityProgram (rediseno backlog 2026-09-26, ver
           comentario en registry.ts). Foto opcional: el card se ve bien con o sin ella, igual
           tratamiento visual que Eventos/Actividades mas abajo para mantener coherencia. ── */}
      {programs.length > 0 && (
        <section className="mx-auto mt-10 max-w-[860px] px-4">
          <h2 className="text-lg font-semibold" style={{ color: INK }}>
            {getText('Programas', 'Programs')}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {programs.map((program) => {
              const title = language === 'en' && program.titleEn?.trim() ? program.titleEn : program.title;
              const description = language === 'en' && program.descriptionEn?.trim() ? program.descriptionEn : program.description;
              const days = (program.weekDays ?? '').split(',').map((d) => d.trim()).filter(Boolean);
              const dayShort: Record<string, string> = {
                monday: getText('Lun', 'Mon'), tuesday: getText('Mar', 'Tue'), wednesday: getText('Mié', 'Wed'),
                thursday: getText('Jue', 'Thu'), friday: getText('Vie', 'Fri'), saturday: getText('Sáb', 'Sat'), sunday: getText('Dom', 'Sun'),
              };
              const meta = [
                program.schedule,
                days.length > 0 ? days.map((d) => dayShort[d] ?? d).join(', ') : null,
                program.capacity != null ? getText(`${program.capacity} cupos`, `${program.capacity} spots`) : null,
                program.volunteersNeeded != null ? getText(`${program.volunteersNeeded} voluntarios`, `${program.volunteersNeeded} volunteers`) : null,
              ].filter(Boolean).join(' · ');
              return (
                <div key={program.id} className="overflow-hidden rounded-xl border" style={{ borderColor: BORDER, backgroundColor: SURFACE }}>
                  {program.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={program.imageUrl} alt={title} className="h-36 w-full object-cover" />
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium" style={{ color: INK }}>{title}</span>
                      {program.goalAmount != null && (
                        <span className="shrink-0 text-xs font-medium" style={{ color: MUTED }}>
                          {getText('Meta: ', 'Goal: ')}{formatPrice(program.goalAmount, currency, country)}
                        </span>
                      )}
                    </div>
                    {meta && (
                      <p className="mt-1 text-xs font-medium" style={{ color: MUTED }}>{meta}</p>
                    )}
                    {description && (
                      <p className="mt-1 text-xs" style={{ color: MUTED }}>{description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Calculadora de impacto + meta de recaudación + Donar (WEB-COM-003/004) — todo el
           bloque depende de "monetaryDonations": un comedor sin cuenta de donaciones configurada
           no debe mostrar nada de esto, ni siquiera la meta del mes. */}
      {monetaryDonationsEnabled && (
        <section id="donar" className="mx-auto mt-10 max-w-[860px] scroll-mt-4 px-4">
          <div className="rounded-2xl border p-5 sm:p-6" style={{ borderColor: BORDER, backgroundColor: SURFACE }}>
            {/* Sin costo por plato no hay calculadora: el bloque queda como "Donar" y no promete datos. */}
            <h2 className="text-lg font-semibold" style={{ color: INK }}>
              {avgCostPerPlate && avgCostPerPlate > 0
                ? getText('Calculadora de impacto', 'Impact calculator')
                : getText(`Apoya a ${business.name}`, `Support ${business.name}`)}
            </h2>
            {avgCostPerPlate && avgCostPerPlate > 0 && (
              <ImpactCalculator
                accent={accentText}
                costPerPlate={avgCostPerPlate}
                currency={currency} country={country}
                language={language}
                getText={getText}
                amount={donationAmount}
                onAmountChange={setDonationAmount}
              />
            )}

            {externalCheckout?.displayMode === 'embedded' ? (
              <div className="mt-5">
                <ExternalCheckoutFrame
                  checkout={externalCheckout}
                  title={getText(`Donar a ${business.name}`, `Donate to ${business.name}`)}
                  height={760}
                  palette={{ ink: INK, muted: MUTED, border: BORDER, surface: SURFACE, accentText }}
                  getText={getText}
                />
              </div>
            ) : donationCheckoutState === 'unavailable' ? (
              <button
                type="button"
                disabled
                title={getText('Próximamente', 'Coming soon')}
                className="mt-5 w-full cursor-not-allowed rounded-full px-4 py-3 text-sm font-semibold opacity-60"
                style={{ backgroundColor: accentFill, color: onAccent }}
              >
                {getText('Donar — próximamente', 'Donate — coming soon')}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDonateCheckout}
                disabled={donationCheckoutState === 'loading'}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
                style={{ backgroundColor: accentFill, color: onAccent }}
              >
                {donationCheckoutState === 'loading'
                  ? getText('Redirigiendo…', 'Redirecting…')
                  : getText('Donar ahora', 'Donate now')}
              </button>
            )}
          </div>

          {/* Meta de recaudación — reportada a mano por el afiliado (ver comentario arriba del
               componente). "este mes", nunca "en vivo": sería implicar un contador automático
               que todavía no existe. */}
          {hasFundraisingGoal && (
            <div className="mt-4 rounded-2xl border p-5" style={{ borderColor: BORDER, backgroundColor: SURFACE }}>
              <div className="mb-2 flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: GREEN }} />
                <span className="text-xs font-semibold" style={{ color: GREEN }}>
                  {getText('Recaudado este mes', 'Raised this month')}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="break-all text-2xl font-bold" style={{ color: INK }}>
                  {formatPrice(impact?.fundraisingCurrentAmount ?? 0, currency, country)}
                </span>
                {impact?.fundraisingGoalAmount != null && (
                  <span className="text-sm" style={{ color: MUTED }}>
                    {getText('de', 'of')} {formatPrice(impact.fundraisingGoalAmount, currency, country)} {getText('meta', 'goal')}
                  </span>
                )}
              </div>
              {impact?.fundraisingGoalAmount != null && impact.fundraisingGoalAmount > 0 && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: TRACK }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round(((impact.fundraisingCurrentAmount ?? 0) / impact.fundraisingGoalAmount) * 100))}%`,
                      backgroundColor: GREEN,
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Causas individuales — dinero/tiempo/especie, tabla propia (Causa.cs, backlog 2026-09-25) ── */}
      {showCausas && (
        <section id="ayudar" className="mx-auto mt-10 max-w-[860px] scroll-mt-4 px-4">
          <h2 className="text-lg font-semibold" style={{ color: INK }}>
            {getText('Formas de ayudar', 'Ways to help')}
          </h2>
          <div className="mt-4 flex flex-col gap-2">
            {causas.map((causa) => {
              const meta = CAUSA_META[causa.type] ?? CAUSA_META.in_kind;
              const Icon = meta.icon;
              // Barra solo con un monto reportado de verdad: una meta sin monto se enseña como meta, no como 0%.
              // El monto lleva la fecha en que se actualizó, para que nadie lea un número viejo como de hoy.
              const hasGoal = causa.type === 'money' && causa.goalAmount != null && causa.goalAmount > 0;
              const showProgress = hasGoal && causa.currentAmount != null;
              const pct = showProgress
                ? Math.min(100, Math.round((causa.currentAmount! / causa.goalAmount!) * 100))
                : null;
              const amountDate = showProgress && causa.currentAmountUpdatedAt
                ? new Date(causa.currentAmountUpdatedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
                : null;
              const isExpanded = expandedCausaId === causa.id;

              // Cada causa se puede "accionar" segun su tipo (ver comentario junto a
              // whatsappDonateLink y expandedCausaId mas arriba en este archivo):
              //   - money: WhatsApp del negocio, mismo numero que el boton general de
              //     donar, pero con el texto del mensaje mencionando esta causa.
              //   - in_kind: salta a la seccion "Entrega en persona" (misma pagina).
              //   - time: se expande la tarjeta con el formulario de voluntariado (inscripcion
              //     real, llega al panel en Inscripciones y avisa al negocio).
              const causaDonateLink =
                causa.type === 'money' ? whatsappDonateLink(business.whatsapp, business.name, getText, causa.title) : null;

              const cardBody = (
                <>
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 flex-shrink-0" style={{ color: meta.color }} />
                    <span className="flex-1 text-sm font-medium" style={{ color: INK }}>{causa.title}</span>
                    <span
                      className="flex-shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ color: meta.color, backgroundColor: meta.bg }}
                    >
                      {getText(meta.es, meta.en)}
                    </span>
                  </div>
                  {causa.description && (
                    <p className="mt-1.5 text-xs" style={{ color: MUTED }}>{causa.description}</p>
                  )}
                  {pct !== null && (
                    <>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: TRACK }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: accentFill }} />
                      </div>
                      <p className="mt-1 text-[11px]" style={{ color: MUTED }}>
                        {formatPrice(causa.currentAmount ?? 0, currency, country)} {getText('de', 'of')} {formatPrice(causa.goalAmount!, currency, country)}
                        {amountDate && <> · {getText(`actualizado el ${amountDate}`, `updated ${amountDate}`)}</>}
                      </p>
                    </>
                  )}
                  {hasGoal && pct === null && (
                    <p className="mt-1.5 text-[11px] font-medium" style={{ color: MUTED }}>
                      {getText('Meta', 'Goal')}: {formatPrice(causa.goalAmount!, currency, country)}
                    </p>
                  )}
                  {causa.type === 'time' && !isExpanded && (
                    <p className="mt-2 text-xs font-semibold" style={{ color: accentText }}>
                      🙋 {getText('Quiero ayudar →', 'I want to help →')}
                    </p>
                  )}
                </>
              );

              // Formulario de voluntariado (solo causas 'time' expandidas). Va FUERA del botón que abre/cierra la
              // tarjeta: un control interactivo dentro de un botón no es accesible (teclado ni lector de pantalla).
              const formBody = causa.type === 'time' && isExpanded ? (
                <div className="mt-2.5 border-t pt-3" style={{ borderColor: BORDER }}>
                  <CommunitySignupForm
                    slug={business.slug}
                    kind="volunteer"
                    targetId={causa.id}
                    language={language}
                    accentFill={accentFill}
                    onAccent={onAccent}
                    fallbackContact={
                      business.whatsapp || business.contactEmail
                        ? getText('¿Prefieres escribir directo? ', 'Prefer to reach out directly? ') +
                          [business.whatsapp, business.contactEmail].filter(Boolean).join(' · ')
                        : null
                    }
                  />
                </div>
              ) : null;

              const cardClassName = 'rounded-xl border p-4 text-left w-full';
              const cardStyle = { borderColor: BORDER, backgroundColor: SURFACE } as const;

              if (causa.type === 'money' && externalCheckout) {
                return (
                  <button key={causa.id} type="button" onClick={openExternalCheckout} className={cardClassName} style={cardStyle}>
                    {cardBody}
                  </button>
                );
              }

              if (causa.type === 'money' && causaDonateLink) {
                return (
                  <a key={causa.id} href={causaDonateLink} target="_blank" rel="noopener noreferrer" className={cardClassName} style={cardStyle}>
                    {cardBody}
                  </a>
                );
              }

              if (causa.type === 'in_kind' && showPuntoDeEntrega) {
                return (
                  <a key={causa.id} href="#punto-de-entrega" className={cardClassName} style={cardStyle}>
                    {cardBody}
                  </a>
                );
              }

              if (causa.type === 'time') {
                return (
                  <div key={causa.id} className={cardClassName} style={cardStyle}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedCausaId((id) => (id === causa.id ? null : causa.id))}
                      className="block w-full text-left"
                      style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }}
                    >
                      {cardBody}
                    </button>
                    {formBody}
                  </div>
                );
              }

              return (
                <div key={causa.id} className="rounded-xl border p-4" style={cardStyle}>
                  {cardBody}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Eventos/Actividades (backlog 2026-09-25) — modulo transversal, ver Activity.cs ── */}
      {activities.length > 0 && (
        <section className="mx-auto mt-10 max-w-[860px] px-4">
          <h2 className="text-lg font-semibold" style={{ color: INK }}>
            {getText('Próximos eventos', 'Upcoming events')}
          </h2>
          <div className="mt-4 flex flex-col gap-2">
            {activities.map((activity) => {
              const start = new Date(activity.startsAt);
              const dateLabel = start.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
              const timeLabel = start.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
              // Si "Ends" existe, se agrega al lado de la hora de inicio -- solo la hora si cae
              // el mismo dia que "Starts" (evita repetir la fecha dos veces), fecha completa si no.
              let endLabel = '';
              if (activity.endsAt) {
                const end = new Date(activity.endsAt);
                if (!Number.isNaN(end.getTime())) {
                  const sameDay =
                    start.getFullYear() === end.getFullYear() &&
                    start.getMonth() === end.getMonth() &&
                    start.getDate() === end.getDate();
                  endLabel = sameDay
                    ? end.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
                    : end.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }) +
                      ' · ' +
                      end.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
                }
              }
              const title = getText(activity.title, activity.titleEn?.trim() || activity.title);
              const description = getText(activity.description ?? '', activity.descriptionEn?.trim() || activity.description || '');
              return (
                <div key={activity.id} className="overflow-hidden rounded-xl border" style={{ borderColor: BORDER, backgroundColor: SURFACE }}>
                  {activity.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={activity.imageUrl} alt={title} className="h-36 w-full object-cover" />
                  )}
                  <div className="flex items-start gap-2.5 p-4">
                    <CalendarIcon className="mt-0.5 h-4 w-4 flex-shrink-0" style={{ color: accentText }} />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-medium" style={{ color: INK }}>{title}</span>
                        <span className="text-xs font-medium" style={{ color: MUTED }}>
                          {dateLabel} · {timeLabel}
                          {endLabel ? ` – ${endLabel}` : ''}
                        </span>
                      </div>
                      {description && (
                        <p className="mt-1 text-xs" style={{ color: MUTED }}>{description}</p>
                      )}
                      {activity.location && (
                        <p className="mt-1 text-xs" style={{ color: MUTED }}>📍 {activity.location}</p>
                      )}
                      {(() => {
                        const left =
                          activity.spotsLeft == null ? null : Math.max(0, activity.spotsLeft - (spotsTaken[activity.id] ?? 0));
                        const full = left !== null && left <= 0;
                        const open = openActivityId === activity.id;
                        return (
                          <div className="mt-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {left !== null && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={full ? { color: AMBER, backgroundColor: AMBER_BG } : { color: GREEN, backgroundColor: GREEN_BG }}
                                >
                                  {full
                                    ? getText('Cupo lleno', 'Full')
                                    : getText(`Quedan ${left} lugares`, `${left} spots left`)}
                                </span>
                              )}
                              {!full && !open && (
                                <button
                                  type="button"
                                  onClick={() => setOpenActivityId(activity.id)}
                                  className="rounded-full px-3 py-1 text-xs font-bold"
                                  style={{ backgroundColor: accentFill, color: onAccent }}
                                >
                                  {getText('Anotarme', 'Sign me up')}
                                </button>
                              )}
                              {open && (
                                <button
                                  type="button"
                                  onClick={() => setOpenActivityId(null)}
                                  className="text-xs font-semibold underline"
                                  style={{ color: MUTED }}
                                >
                                  {getText('Cerrar', 'Close')}
                                </button>
                              )}
                            </div>
                            {open && !full && (
                              <div className="mt-3 border-t pt-3" style={{ borderColor: BORDER }}>
                                <CommunitySignupForm
                                  slug={business.slug}
                                  kind="event"
                                  targetId={activity.id}
                                  language={language}
                                  accentFill={accentFill}
                                  onAccent={onAccent}
                                  spotsLeft={left}
                                  onDone={(n) => setSpotsTaken((m) => ({ ...m, [activity.id]: (m[activity.id] ?? 0) + n }))}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Punto de entrega (Fase 4) — texto libre del afiliado + dirección ya existente ── */}
      {showPuntoDeEntrega && (
        <section id="punto-de-entrega" className="mx-auto mt-10 max-w-[860px] scroll-mt-20 px-4">
          <div className="rounded-2xl p-5" style={{ backgroundColor: SURFACE, border: `1px solid ${BORDER}` }}>
            <div className="flex items-center gap-2">
              <TruckIcon className="h-4 w-4" style={{ color: MUTED }} />
              <span className="text-sm font-semibold" style={{ color: INK }}>
                {getText('Entrega en persona', 'In-person drop-off')}
              </span>
            </div>
            {impact?.deliverySchedule?.trim() && (
              <p className="mt-2 text-sm" style={{ color: MUTED }}>
                {impact.deliverySchedule}
                {business.address ? (
                  <>
                    {' · '}
                    <a
                      href={googleMapsUrl(business.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                      style={{ color: MUTED }}
                    >
                      {business.address}
                    </a>
                  </>
                ) : ''}
              </p>
            )}
            {!impact?.deliverySchedule?.trim() && business.address && (
              <p className="mt-2 text-sm" style={{ color: MUTED }}>
                <a
                  href={googleMapsUrl(business.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  style={{ color: MUTED }}
                >
                  {business.address}
                </a>
              </p>
            )}
            {impact?.deliveryAcceptedItems?.trim() && (
              <p className="mt-1 text-xs" style={{ color: MUTED }}>{impact.deliveryAcceptedItems}</p>
            )}
          </div>
        </section>
      )}

      {/* Galeria -- mismo componente compartido que los otros 4 templates
          (PublicGalleryLightbox); a este template se le habia quedado afuera. */}
      {(business.sectionVisibility?.gallery ?? true) && business.galleryImages && business.galleryImages.length > 0 && (
        <section className="mx-auto mt-10 max-w-[860px] px-4">
          <h2 className="text-lg font-semibold" style={{ color: INK }}>
            {getText('Galería', 'Gallery')}
          </h2>
          <div className="mt-4">
            <PublicGalleryLightbox images={business.galleryImages} accent={accent} getText={getText} />
          </div>
        </section>
      )}

      <div className="h-10" />
      {externalCheckout && externalCheckout.displayMode === 'modal' && (
        <ExternalCheckoutModal
          checkout={externalCheckout}
          open={externalModalOpen}
          onClose={() => setExternalModalOpen(false)}
          businessName={business.name}
          palette={{ ink: INK, muted: MUTED, border: BORDER, surface: SURFACE, accentText }}
          getText={getText}
        />
      )}

      <PublicFooter business={business} capabilities={capabilities} language={language} showContact />
    </div>
  );
}

// Umbrales del tono del mensaje — arbitrarios (no vienen de ningún dato real), solo cambian el
// texto según el monto, nunca la cifra de platos calculada.
const JOKE_TIERS: { min: number; es: string; en: string }[] = [
  { min: 0, es: 'Suficiente para que nadie le pelee a su hermanito la última cucharada.', en: "Enough that nobody has to fight their sibling for the last spoonful." },
  { min: 10, es: 'Eso silencia una barriga rugiente por un buen rato.', en: 'That quiets a growling stomach for a good while.' },
  { min: 20, es: 'Nivel héroe de barrio: nadie se va con hambre.', en: "Neighborhood-hero level: nobody leaves hungry." },
  { min: 40, es: 'Ojo, con esto casi que abres tu propio restaurante pop-up.', en: "Careful, with this you're almost opening your own pop-up restaurant." },
  { min: 80, es: 'El chef ya te está poniendo delantal honorario.', en: 'The chef is already handing you an honorary apron.' },
  { min: 150, es: 'A este ritmo te van a pedir que cuentes chistes en la cena.', en: "At this rate they'll be asking you to tell jokes at dinner." },
];

function ImpactCalculator({
  accent,
  costPerPlate,
  currency,
  country,
  language,
  getText,
  amount,
  onAmountChange,
}: {
  accent: string;
  costPerPlate: number;
  currency: 'USD' | 'DOP';
  country?: string | null;
  language: 'es' | 'en';
  getText: (es: string, en: string) => string;
  // Controlado por el padre (CommunityTemplate) — el botón "Donar ahora" necesita leer el
  // mismo monto que el slider para mandarlo al checkout real (ver handleDonateCheckout).
  amount: number;
  onAmountChange: (amount: number) => void;
}) {
  const min = 5;
  const max = 500;
  const step = 5;

  const plates = Math.max(0, Math.floor(amount / costPerPlate));

  let tone = JOKE_TIERS[0];
  for (const tier of JOKE_TIERS) {
    if (amount >= tier.min) tone = tier;
  }

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between">
        <span className="text-2xl font-bold" style={{ color: accent }}>
          {formatPrice(amount, currency, country)}
        </span>
        <span className="text-sm" style={{ color: MUTED }}>
          {getText('monto de donación', 'donation amount')}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={amount}
        onChange={(e) => onAmountChange(Number(e.target.value))}
        className="mt-3 w-full accent-current"
        style={{ color: accent }}
        aria-label={getText('Monto de donación', 'Donation amount')}
      />
      <p className="mt-4 text-sm" style={{ color: MUTED }}>
        {getText('Eso son aproximadamente', 'That is approximately')}{' '}
        <span className="font-semibold" style={{ color: INK }}>
          {plates} {getText(plates === 1 ? 'plato servido' : 'platos servidos', plates === 1 ? 'meal served' : 'meals served')}
        </span>
        . {getText(tone.es, tone.en)}
      </p>
    </div>
  );
}
