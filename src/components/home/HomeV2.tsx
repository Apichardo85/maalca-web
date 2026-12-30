"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "@/hooks/useSimpleLanguage";
import { homeDisplay, homeText } from "@/lib/fonts-home";
import { HomeFooter, HomeHeader } from "@/components/home/HomeV2Chrome";
import {
  isSectionVisible,
  onboardingTypeOf,
  type PublicMedia,
  type PublicSite,
  type SiteSectionKey,
} from "@/lib/platform-site";

// Home nueva de maalca.com (rebrand 2026-12-29, maqueta aprobada el 30 dic). Se muestra solo con el
// interruptor "Home nueva publicada" de /ops/sitio; si no, src/app/page.tsx sigue con HomeClient.
// Todo lo que muestra sale de /api/public/site: ni precios ni clientes. De un afiliado solo llega el
// slug de su espacio demo. Cada sección aparece solo si está visible en /ops/sitio y tiene contenido.
//
// Los textos se resuelven primero con los overrides que trae el payload (render en servidor, así Google
// ve el texto editado) y si no, con el diccionario. Las bandas oscuras usan el azul noche de la marca
// (#0B1020) fijo, como el cierre de la home actual; las secciones claras usan los tokens semánticos.

const NIGHT = "bg-[#0B1020] text-[#F4F6FF]";
const NIGHT_MUTED = "text-[#B9C3E6]";
const H2 = "font-[family-name:var(--font-home-display)] font-semibold text-4xl md:text-[44px] leading-[1.1]";

interface Props {
  es: PublicSite;
  en: PublicSite;
}

export default function HomeV2({ es, en }: Props) {
  const { t, language } = useTranslation();
  const lang = language === "en" ? "en" : "es";
  const site = lang === "en" ? en : es;

  const overrides = new Map(site.content.map((c) => [c.key, c]));
  const tx = (key: string): string => {
    const o = overrides.get(key);
    return (lang === "en" ? o?.en : o?.es) || t(key);
  };
  const mediaOverride = (key: string): string | null => {
    const o = overrides.get(key);
    return (lang === "en" ? o?.en ?? o?.es : o?.es ?? o?.en) || null;
  };

  const pains = site.features.filter((f) => f.group === "Pain");
  const product = site.features.filter((f) => f.group === "Product");
  const fiscal = site.features.filter((f) => f.group === "Fiscal");
  const visible = (key: SiteSectionKey) => isSectionVisible(site, key);

  const blocks: Partial<Record<SiteSectionKey, ReactNode>> = {
    Hero: <Hero tx={tx} video={mediaOverride("media.v2.hero.video")} poster={mediaOverride("media.v2.hero.poster")} />,
    Pains: pains.length > 0 ? <Pains tx={tx} items={pains} /> : null,
    BusinessTypes: site.businessTypes.length > 0 ? <BusinessTypes tx={tx} site={site} /> : null,
    Product: product.length > 0 ? <Product tx={tx} items={product} lang={lang} /> : null,
    Fiscal: fiscal.length > 0 ? <Fiscal tx={tx} items={fiscal} lang={lang} /> : null,
    SelfSignup: <SelfSignup tx={tx} showIntegrations={visible("Integrations")} />,
    Faq: site.faqs.length > 0 ? <Faq tx={tx} items={site.faqs} /> : null,
    Closing: <Closing tx={tx} />,
  };

  const ordered = site.sections.filter((s) => s.visible && blocks[s.key]).sort((a, b) => a.order - b.order);
  const showFiscal = ordered.some((s) => s.key === "Fiscal");

  // data-home-v2: el header y el footer globales se ocultan con esta marca (ver components/layout).
  return (
    <div data-home-v2="" className={`${homeDisplay.variable} ${homeText.variable} font-[family-name:var(--font-home-text)]`}>
      <HomeHeader tx={tx} showFiscal={showFiscal} />
      <main className="w-full bg-surface">
        {ordered.map((s) => (
          <div key={s.key}>{blocks[s.key]}</div>
        ))}
      </main>
      <HomeFooter tx={tx} showFiscal={showFiscal} />
    </div>
  );
}

type Tx = (key: string) => string;

function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1200px] px-5 md:px-8 ${className}`}>{children}</div>;
}

function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[48px] items-center rounded-xl bg-brand-primary px-6 text-base font-bold text-white transition-colors hover:bg-brand-primary-hover"
    >
      {children}
    </Link>
  );
}

// ── Portada ────────────────────────────────────────────────────────────────────────────────────

function Hero({ tx, video, poster }: { tx: Tx; video: string | null; poster: string | null }) {
  return (
    <section className={`${NIGHT} overflow-hidden py-20 md:py-24`}>
      <Container className="grid items-center gap-12 md:grid-cols-2 md:gap-14">
        <div className="flex flex-col gap-7">
          <span className={`self-start rounded-full border border-[#27325A] px-3.5 py-1.5 text-[13px] tracking-wide ${NIGHT_MUTED}`}>
            {tx("home.v2.hero.pill")}
          </span>
          <h1 className="font-[family-name:var(--font-home-display)] text-5xl font-semibold leading-[1.02] md:text-[68px]">
            {tx("home.v2.hero.title1")}
            <br />
            <span className="text-[#5B8CFF]">{tx("home.v2.hero.title2")}</span>
          </h1>
          <p className={`max-w-[520px] text-lg leading-relaxed md:text-[19px] ${NIGHT_MUTED}`}>{tx("home.v2.hero.subtitle")}</p>
          <div className="flex flex-wrap gap-3.5">
            <PrimaryLink href="/onboarding">{tx("home.v2.hero.ctaPrimary")}</PrimaryLink>
            <a
              href="#problemas"
              className="inline-flex min-h-[48px] items-center rounded-xl border border-[#4A5578] px-6 text-base font-medium text-[#F4F6FF] transition-colors hover:border-[#B9C3E6]"
            >
              {tx("home.v2.hero.ctaSecondary")}
            </a>
          </div>
          <p className={`text-sm ${NIGHT_MUTED}`}>{tx("home.v2.hero.note")}</p>
        </div>
        {video ? <HeroLoop src={video} poster={poster} /> : <PanelIllustration tx={tx} />}
      </Container>
    </section>
  );
}

function HeroLoop({ src, poster }: { src: string; poster: string | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    // Con "reducir movimiento" el loop no arranca solo: queda el poster y los controles.
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      const v = ref.current;
      if (!v) return;
      if (mq.matches) v.pause();
      else v.play().catch(() => {});
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return (
    <div className="overflow-hidden rounded-2xl border border-[#27325A] shadow-[0_30px_80px_rgba(4,90,254,0.25)]">
      <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload="metadata" className="block aspect-video w-full object-cover" />
    </div>
  );
}

/**
 * Panel de ejemplo (como la maqueta): menú lateral, contadores, cola de pedidos y la página del negocio en
 * el teléfono. Datos de ejemplo y rotulados como tales; se ve mientras no se sube el loop de portada en
 * /ops/sitio → Textos y medios.
 */
function PanelIllustration({ tx }: { tx: Tx }) {
  const nav = ["orders", "station", "screens", "invoices", "inventory", "team"] as const;
  const stats = [
    { key: "today", value: "24" },
    { key: "preparing", value: "3" },
    { key: "screens", value: "2/2" },
  ] as const;
  const queue = [
    { id: "#1042", kind: "pickup", status: "new", tone: "bg-brand-primary text-white" },
    { id: "#1041", kind: "table", status: "preparing", tone: "bg-[#F59E0B] text-[#0B1020]" },
    { id: "#1040", kind: "paid", status: "ready", tone: "bg-[#10B981] text-[#0B1020]" },
  ] as const;
  return (
    <figure className="relative">
      <div aria-hidden="true" className="relative min-h-[380px] md:min-h-[440px]">
        <div className="absolute right-0 top-4 w-full overflow-hidden rounded-2xl border border-[#27325A] bg-[#141B33] shadow-[0_30px_80px_rgba(4,90,254,0.25)] md:w-[90%]">
          <div className="flex gap-1.5 border-b border-[#27325A] px-3.5 py-2.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-2.5 w-2.5 rounded-full bg-[#27325A]" />
            ))}
          </div>
          <div className="flex min-h-[300px]">
            <ul className="hidden w-[30%] flex-col gap-1 border-r border-[#27325A] p-3 text-[13px] sm:flex">
              {nav.map((n, i) => (
                <li key={n} className={`rounded-md px-2.5 py-1.5 ${i === 0 ? "bg-brand-primary font-bold text-white" : "text-[#B9C3E6]"}`}>
                  {tx(`home.v2.panel.nav.${n}`)}
                </li>
              ))}
            </ul>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <div className="grid grid-cols-3 gap-2.5">
                {stats.map((st) => (
                  <div key={st.key} className="rounded-lg bg-[#0B1020] px-3 py-2.5">
                    <p className="text-[11px] text-[#B9C3E6]">{tx(`home.v2.panel.stat.${st.key}`)}</p>
                    <p className="font-[family-name:var(--font-home-display)] text-2xl text-white">{st.value}</p>
                  </div>
                ))}
              </div>
              <ul className="flex flex-col gap-2 rounded-lg bg-[#0B1020] p-3">
                {queue.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 rounded-md bg-[#141B33] px-3 py-2.5 text-[13px]">
                    <span className="text-[#F4F6FF]">
                      <strong className="font-bold">{q.id}</strong> · {tx(`home.v2.panel.kind.${q.kind}`)}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${q.tone}`}>{tx(`home.v2.panel.status.${q.status}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-2 left-0 hidden h-[260px] w-[132px] flex-col overflow-hidden rounded-[24px] border-[6px] border-[#27325A] bg-[#F4F6FF] shadow-[0_20px_50px_rgba(0,0,0,0.5)] sm:flex">
          <span className="flex h-14 items-end bg-brand-primary px-2.5 pb-2 text-[11px] font-bold text-white">{tx("home.v2.panel.phone.business")}</span>
          <div className="flex flex-1 flex-col gap-2 p-2.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-8 rounded-md bg-[#DCE3F7]" />
            ))}
            <span className="mt-auto flex h-8 items-center justify-center rounded-lg bg-[#0B1020] text-[11px] font-bold text-white">
              {tx("home.v2.panel.phone.order")}
            </span>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-right text-xs text-[#8A96BF]">{tx("home.v2.panel.caption")}</figcaption>
    </figure>
  );
}

// ── Problema → solución ────────────────────────────────────────────────────────────────────────

function Pains({ tx, items }: { tx: Tx; items: PublicSite["features"] }) {
  return (
    <section id="problemas" className="scroll-mt-20 bg-surface-elevated py-20 md:py-24">
      <Container>
        <h2 className={`${H2} text-text-primary`}>{tx("home.v2.pains.title")}</h2>
        <p className="mt-3 max-w-[640px] text-lg text-text-secondary">{tx("home.v2.pains.subtitle")}</p>
        <ul className="mt-12 border-t border-border">
          {items.map((p, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)] items-center gap-4 border-b border-border-muted py-5 md:grid-cols-[minmax(0,1fr)_48px_minmax(0,1fr)]">
              <span className="text-base text-text-secondary md:text-[17px]">{p.title}</span>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand-primary" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span className="text-base font-bold text-text-primary md:text-[17px]">{p.text}</span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

// ── Tipos de negocio ───────────────────────────────────────────────────────────────────────────

function BusinessTypes({ tx, site }: { tx: Tx; site: PublicSite }) {
  const types = site.businessTypes;
  // La pestaña es el tipo ("Restaurante"); el titular va dentro del panel.
  const typeLabel = (businessType: string) => {
    const key = `onboarding.type.${onboardingTypeOf(businessType)}.label`;
    const label = tx(key);
    return label === key ? businessType : label;
  };
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const cur = types[Math.min(active, types.length - 1)];

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const last = types.length - 1;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowRight" ? (active >= last ? 0 : active + 1) : active <= 0 ? last : active - 1;
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <section id="tipos" className="scroll-mt-20 bg-surface py-20 md:py-24">
      <Container>
        <h2 className={`${H2} text-text-primary`}>{tx("home.v2.types.title")}</h2>
        <p className="mt-3 text-lg text-text-secondary">{tx("home.v2.types.subtitle")}</p>
        <div role="tablist" aria-label={tx("home.v2.types.title")} onKeyDown={onKey} className="mt-8 flex flex-wrap gap-2.5">
          {types.map((bt, i) => (
            <button
              key={bt.businessType}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              role="tab"
              id={`tipo-tab-${bt.businessType}`}
              aria-selected={i === active}
              aria-controls={`tipo-panel-${bt.businessType}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={`min-h-[44px] rounded-full border px-5 text-[15px] transition-colors ${
                i === active
                  ? "border-text-primary bg-text-primary font-bold text-surface"
                  : "border-border bg-surface font-medium text-text-primary hover:border-text-secondary"
              }`}
            >
              {typeLabel(bt.businessType)}
            </button>
          ))}
        </div>

        {cur && (
          <div
            role="tabpanel"
            id={`tipo-panel-${cur.businessType}`}
            aria-labelledby={`tipo-tab-${cur.businessType}`}
            className={`mt-10 grid items-start gap-10 md:gap-14 ${cur.video ? "md:grid-cols-2" : "max-w-[760px]"}`}
          >
            {/* Sin video no se muestra ningún aviso: el panel queda en una columna. */}
            {cur.video && <MediaView media={cur.video} />}
            <div className="flex flex-col gap-5">
              {cur.title && <h3 className="text-2xl font-bold text-text-primary md:text-[28px]">{cur.title}</h3>}
              {cur.summary && <p className="text-[17px] leading-relaxed text-text-secondary">{cur.summary}</p>}
              {cur.modules.length > 0 && (
                <div>
                  <p className="mb-2.5 text-sm font-bold uppercase tracking-wide text-text-muted">{tx("home.v2.types.modules")}</p>
                  <ul className="flex flex-wrap gap-2">
                    {cur.modules.map((m) => (
                      <li key={m.token} className="rounded-lg border border-border-muted bg-surface-elevated px-3 py-2 text-sm font-medium text-text-primary">
                        {m.name}
                      </li>
                    ))}
                    {cur.moduleTotal > cur.modules.length && (
                      <li className="px-1 py-2 text-sm text-text-secondary">
                        {tx("home.v2.types.more").replace("{n}", String(cur.moduleTotal - cur.modules.length))}
                      </li>
                    )}
                  </ul>
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-3">
                {cur.demo && (
                  <a
                    href={`/${cur.demo.slug}`}
                    className="inline-flex min-h-[48px] items-center rounded-xl border border-text-primary px-5 font-bold text-text-primary transition-colors hover:bg-surface-elevated"
                  >
                    {tx("home.v2.types.demo")}
                  </a>
                )}
                <PrimaryLink href={`/onboarding?type=${encodeURIComponent(onboardingTypeOf(cur.businessType))}`}>
                  {tx("home.v2.types.create")}
                </PrimaryLink>
              </div>
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}

// ── Producto por dentro ────────────────────────────────────────────────────────────────────────

function Product({ tx, items, lang }: { tx: Tx; items: PublicSite["features"]; lang: "es" | "en" }) {
  return (
    <section id="producto" className={`${NIGHT} scroll-mt-20 py-20 md:py-24`}>
      <Container>
        <h2 className={H2}>{tx("home.v2.product.title")}</h2>
        <p className={`mt-3 max-w-[640px] text-lg ${NIGHT_MUTED}`}>{tx("home.v2.product.subtitle")}</p>
        <ul className="mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
          {items.map((f, i) => (
            <li key={i} className="flex flex-col gap-2.5 border-t-2 border-[#27325A] pt-5">
              <span className="font-[family-name:var(--font-home-display)] text-sm tracking-[0.08em] text-[#5B8CFF]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="text-xl font-bold">{f.title}</h3>
              {f.text && <p className={`text-[15px] leading-relaxed ${NIGHT_MUTED}`}>{f.text}</p>}
              {f.media && <MediaView media={f.media} small lang={lang} />}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

// ── Facturación fiscal (e-CF) ──────────────────────────────────────────────────────────────────

function Fiscal({ tx, items, lang }: { tx: Tx; items: PublicSite["features"]; lang: "es" | "en" }) {
  const media = items.find((f) => f.media)?.media ?? null;
  return (
    <section id="fiscal" className="scroll-mt-20 bg-surface-muted py-20 md:py-24">
      <Container className="grid items-center gap-12 md:grid-cols-2 md:gap-14">
        <div className="flex flex-col gap-5">
          <span className="self-start rounded-full bg-[#0B1020] px-3.5 py-1.5 text-[13px] text-[#F4F6FF]">{tx("home.v2.fiscal.pill")}</span>
          <h2 className={`${H2} text-text-primary`}>{tx("home.v2.fiscal.title")}</h2>
          <p className="text-[17px] leading-relaxed text-text-secondary">{tx("home.v2.fiscal.subtitle")}</p>
          <ol className="flex flex-col gap-3.5">
            {items.map((f, i) => (
              <li key={i} className="flex items-start gap-3.5">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-brand-primary font-bold text-white">{i + 1}</span>
                <span className="pt-1 text-base text-text-primary">
                  <strong className="font-bold">{f.title}</strong>
                  {f.text ? <span className="text-text-secondary"> · {f.text}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
        {media && <MediaView media={media} lang={lang} />}
      </Container>
    </section>
  );
}

// ── Empieza solo ───────────────────────────────────────────────────────────────────────────────

function SelfSignup({ tx, showIntegrations }: { tx: Tx; showIntegrations: boolean }) {
  const steps = [1, 2, 3] as const;
  return (
    <section id="crear" className="bg-surface-elevated py-20 md:py-24">
      <Container>
        <h2 className={`${H2} text-text-primary`}>{tx("home.v2.signup.title")}</h2>
        <p className="mt-3 max-w-[720px] text-lg text-text-secondary">{tx("home.v2.signup.subtitle")}</p>
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map((n) => (
            <li key={n} className="flex flex-col gap-3 rounded-2xl border border-border-muted bg-surface p-7">
              <span className="font-[family-name:var(--font-home-display)] text-5xl leading-none text-brand-primary">{n}</span>
              <h3 className="text-xl font-bold text-text-primary">{tx(`home.v2.signup.step${n}.title`)}</h3>
              <p className="text-[15px] leading-relaxed text-text-secondary">{tx(`home.v2.signup.step${n}.desc`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
          <PrimaryLink href="/onboarding">{tx("home.v2.signup.cta")}</PrimaryLink>
          {showIntegrations && <span className="text-[15px] text-text-secondary">{tx("home.v2.integrations.text")}</span>}
        </div>
      </Container>
    </section>
  );
}

// ── Preguntas ──────────────────────────────────────────────────────────────────────────────────

function Faq({ tx, items }: { tx: Tx; items: PublicSite["faqs"] }) {
  return (
    <section className="bg-surface py-20 md:py-24">
      <Container className="max-w-[860px]">
        <h2 className={`${H2} mb-8 text-text-primary`}>{tx("home.v2.faq.title")}</h2>
        {items.map((q, i) => (
          <details key={i} className="group border-b border-border-muted py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold text-text-primary [&::-webkit-details-marker]:hidden">
              {q.question}
              <span aria-hidden="true" className="text-brand-primary transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            {q.answer && <p className="mt-3.5 text-base leading-relaxed text-text-secondary">{q.answer}</p>}
          </details>
        ))}
      </Container>
    </section>
  );
}

// ── Cierre ─────────────────────────────────────────────────────────────────────────────────────

function Closing({ tx }: { tx: Tx }) {
  return (
    <section className={`${NIGHT} py-20 text-center md:py-24`}>
      <Container className="flex flex-col items-center gap-5">
        <h2 className="font-[family-name:var(--font-home-display)] text-4xl font-semibold leading-[1.1] md:text-5xl">{tx("home.v2.closing.title")}</h2>
        <p className={`text-lg ${NIGHT_MUTED}`}>{tx("home.v2.closing.subtitle")}</p>
        <div className="flex flex-wrap justify-center gap-3.5">
          <PrimaryLink href="/onboarding">{tx("home.v2.closing.cta")}</PrimaryLink>
          <Link
            href="/agendar"
            className="inline-flex min-h-[48px] items-center rounded-xl border border-[#4A5578] px-6 text-base font-medium text-[#F4F6FF] transition-colors hover:border-[#B9C3E6]"
          >
            {tx("home.v2.closing.call")}
          </Link>
        </div>
      </Container>
    </section>
  );
}

// ── Medios ─────────────────────────────────────────────────────────────────────────────────────

/** YouTube con reproductor ligero (carga el iframe al hacer clic), video propio sin autoplay, o imagen. */
function MediaView({ media, small = false, lang = "es" }: { media: PublicMedia; small?: boolean; lang?: "es" | "en" }) {
  const [playing, setPlaying] = useState(false);
  const frame = `overflow-hidden rounded-2xl bg-[#0B1020] ${small ? "mt-2" : ""}`;

  if (media.kind === "YouTube" && media.youTubeId) {
    const id = media.youTubeId;
    return (
      <div className={`${frame} relative aspect-video w-full`}>
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={media.alt ?? "Video"}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={media.alt ?? (lang === "en" ? "Play video" : "Reproducir video")}
            className="group absolute inset-0 flex items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={media.poster ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
            <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full bg-brand-primary shadow-lg transition-transform group-hover:scale-105">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </button>
        )}
      </div>
    );
  }

  if (media.kind === "Video" && media.url) {
    return (
      <div className={frame}>
        <video src={media.url} poster={media.poster ?? undefined} controls preload="none" playsInline className="block aspect-video w-full object-cover" aria-label={media.alt ?? undefined} />
      </div>
    );
  }

  if (media.kind === "Image" && media.url) {
    return (
      <div className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={media.url} alt={media.alt ?? ""} loading="lazy" className="block w-full object-cover" />
      </div>
    );
  }
  return null;
}
