// src/app/[slug]/page.tsx
// Public business page — SSR via maalca-api public endpoint. No auth required.
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { TEMPLATES, type BusinessType, type PublicTemplateProps, type Plan } from '@/lib/templates/registry';
import { ApiError } from '@/lib/api-client';
import type { PublicCanal } from '@/lib/public-contact';
import { PageViewTracker } from '@/components/public/PageViewTracker';
import { stripRichTextToPlain } from '@/lib/sanitize-html';
import { RestaurantJsonLd } from '@/components/seo/JsonLd';
import { alignCatalogToTemplates, normalizeBaseLanguage } from '@/lib/catalog-language';
import { tidyItemNames } from '@/lib/display-name';
import { getLiterary, getPublicWorks, getReaderClub } from '@/lib/creator';
import { normalizeSaleMode } from '@/lib/commerce';
import { getPickupForm } from '@/lib/pickup-public';

interface PublicActivity {
  id: string;
  title: string;
  titleEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  location?: string | null;
  startsAt: string;
  endsAt?: string | null;
  imageUrl?: string | null;
}

// "Programas" -- rediseno backlog 2026-09-26, ver CommunityProgram.cs / comentario en
// registry.ts sobre por que ya no viene por `items`.
interface PublicCommunityProgram {
  id: string;
  title: string;
  titleEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  imageUrl?: string | null;
  goalAmount?: number | null;
  capacity?: number | null;
  schedule?: string | null;
  weekDays?: string | null;
  volunteersNeeded?: number | null;
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

const RESERVED = new Set([
  'servicios', 'login', 'signup', 'register', 'onboarding', 'space',
  'dashboard', 'admin', 'api', 'auth', 'app', 'www',
  'about', 'contact', 'contacto', 'pricing', 'terms', 'privacy', 'legal',
  'help', 'blog', 'docs', '_next', 'static', 'public', 'assets', 'images',
  'favicon.ico', 'robots.txt', 'sitemap.xml',
  'catering', 'editorial', 'properties', 'pegote',
  'settings', 'catalog', 'categories', 'upgrade',
  'masa-tina',
  'dr-pichardo', 'hablando-mierda', 'casos-estudio', 'ecosistema',
  'affiliates', 'tarjeta', 'sync-test',
  'agendar',
]);

async function getCatalog(slug: string): Promise<PublicCatalogResponse | null> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/catalog`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new ApiError(res.status, res.statusText);
    return res.json();
  } catch (e) {
    console.error('[slug] getCatalog error', e);
    return null;
  }
}

// Solo para businessType Community (WEB-COM-002/003) — endpoint aparte del catálogo (Fase 2 del
// backlog Comunidad). null = el afiliado no es Community o el fetch falló; el template ya sabe
// ocultar los bloques que dependan de esto en vez de mostrar un 0 falso, así que no bloqueamos
// el render del resto de la página por esto.
async function getCommunityMetrics(slug: string): Promise<{ mealsServedThisMonth: number; avgCostPerPlate: number | null } | null> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/community-metrics`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return null;
    return res.json();
  } catch (e) {
    console.error('[slug] getCommunityMetrics error', e);
    return null;
  }
}

// Solo Community con Stripe Connect activo — null significa "no aplica todavia" (afiliado no
// es Community, o no tiene Connect activo): el template debe caer al monto reportado a mano en
// CommunityImpact.fundraisingCurrentAmount en ese caso, nunca mostrar $0.
async function getDonationsSummary(slug: string): Promise<{ raisedThisMonth: number | null } | null> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/donations/summary`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return null;
    return res.json();
  } catch (e) {
    console.error('[slug] getDonationsSummary error', e);
    return null;
  }
}

// Cobro externo del botón de donar (Zeffy, etc.) -- 204 = sin configurar, la plantilla sigue la cadena de
// siempre. Un fallo nunca bloquea la página: cae a null igual que getDonationsSummary.
async function getDonationCheckout(slug: string): Promise<PublicTemplateProps['business']['donationCheckout']> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/donation-checkout`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (res.status !== 200) return null;
    return res.json();
  } catch (e) {
    console.error('[slug] getDonationCheckout error', e);
    return null;
  }
}

// Eventos/Actividades (backlog 2026-09-25) -- entidad transversal propia (Activity.cs), no
// parte del payload de /catalog. El endpoint publico ya filtra a "proximos" (StartsAt >= ahora,
// IsActive) y ordena por fecha -- el template no necesita volver a filtrar. [] = sin eventos o
// el fetch falló; nunca bloqueamos el render del resto de la página por esto (mismo criterio
// que getCommunityMetrics).
// Causas (Community) -- movido de columna JSON en Affiliate a tabla propia (backlog
// 2026-09-25, ver Causa.cs en maalca-api) -- antes venia embebido en el payload de /catalog,
// ahora es su propio endpoint publico, mismo criterio que getActivities.
async function getServiceCounters(slug: string): Promise<PublicTemplateProps['business']['serviceCounters']> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/service-counters`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch (e) {
    console.error('[slug] getServiceCounters error', e);
    return [];
  }
}

async function getCausas(slug: string): Promise<PublicTemplateProps['business']['causas']> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/causas`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch (e) {
    console.error('[slug] getCausas error', e);
    return [];
  }
}

async function getActivities(slug: string): Promise<PublicActivity[]> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/activities`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch (e) {
    console.error('[slug] getActivities error', e);
    return [];
  }
}

// Dealer: inventario público + config (moneda/millaje/reservados). null = falló o no es Dealer;
// el template muestra "inventario en actualización" en vez de romper la página.
async function getDealerVehicles(slug: string): Promise<PublicTemplateProps['business']['dealer']> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/dealer-vehicles`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return null;
    return res.json();
  } catch (e) {
    console.error('[slug] getDealerVehicles error', e);
    return null;
  }
}

async function getPrograms(slug: string): Promise<PublicCommunityProgram[]> {
  try {
    const res = await fetch(
      `${API_BASE}/api/public/affiliates/${slug}/programs`,
      { next: { revalidate: 60, tags: [`affiliate:${slug}`] } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch (e) {
    console.error('[slug] getPrograms error', e);
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (RESERVED.has(slug)) return { title: 'MaalCa' };

  const data = await getCatalog(slug);
  if (!data) return { title: 'MaalCa' };

  const name = data.affiliate.name;
  // La vista previa al compartir va en el idioma principal del negocio, igual que la página (ver
  // [slug]/layout.tsx): un negocio en inglés no comparte su link con la descripción en español.
  const english = data.affiliate.language === 'en';
  const rawDescription = english && data.affiliate.descriptionEn?.trim()
    ? data.affiliate.descriptionEn
    : data.affiliate.description;
  const description = rawDescription
    ? stripRichTextToPlain(rawDescription)
    : [name, data.affiliate.address].filter(Boolean).join(' · ');
  const logo = data.affiliate.logoUrl || undefined;
  const url = `https://maalca.com/${slug}`;

  // Identidad del NEGOCIO al compartir el link (título, descripción, nombre del sitio, íconos,
  // autor). La imagen la genera [slug]/opengraph-image.tsx. Nada de esto menciona a MaalCa.
  return {
    title: name,
    description,
    applicationName: name,
    authors: [{ name }],
    creator: name,
    publisher: name,
    keywords: [name],
    alternates: { canonical: url },
    ...(logo ? { icons: { icon: logo, shortcut: logo, apple: logo } } : {}),
    openGraph: {
      type: 'website',
      url,
      siteName: name,
      title: name,
      description,
      locale: english ? 'en_US' : 'es_ES',
    },
    twitter: {
      card: 'summary_large_image',
      title: name,
      description,
    },
  };
}

export default async function PublicAffiliatePage({ params }: PageProps) {
  const { slug } = await params;
  if (RESERVED.has(slug)) notFound();

  const data = await getCatalog(slug);
  if (!data || data.pagePublished === false) notFound();


  const { affiliate, categories = [], items, capabilities } = data;

  const alignedItems = alignCatalogToTemplates(
    items.map((item) => ({
      ...item,
      image_url: item.image_url ?? (item as typeof item & { imageUrl?: string | null }).imageUrl ?? null,
      // El API manda isDemo (camelCase); las plantillas que esconden los de ejemplo (Creator) leen is_demo.
      is_demo: item.is_demo ?? (item as typeof item & { isDemo?: boolean }).isDemo ?? false,
    })),
    normalizeBaseLanguage(affiliate.language),
  );
  // Tiendas: los nombres importados vienen a mano (MAYÚSCULAS, minúsculas, mezclados). Solo se muestran parejos;
  // lo guardado y lo que ve el dueño en su panel no cambia.
  const mappedItems = affiliate.businessType.toLowerCase() === 'retail' ? tidyItemNames(alignedItems) : alignedItems;

  const Template = TEMPLATES[affiliate.businessType.toLowerCase() as BusinessType];
  if (!Template) notFound();

  const communityMetrics = affiliate.businessType.toLowerCase() === 'community'
    ? await getCommunityMetrics(slug)
    : null;

  const activities = affiliate.businessType.toLowerCase() === 'community'
    ? await getActivities(slug)
    : [];

  const programs = affiliate.businessType.toLowerCase() === 'community'
    ? await getPrograms(slug)
    : [];

  const dealer = affiliate.businessType.toLowerCase() === 'dealer'
    ? await getDealerVehicles(slug)
    : null;

  const causas = affiliate.businessType.toLowerCase() === 'community'
    ? await getCausas(slug)
    : [];

  const serviceCounters = affiliate.businessType.toLowerCase() === 'community'
    ? await getServiceCounters(slug)
    : [];

  // Creator (autor): obras desde su propia tabla (Works). [] = sin obras o falló; la página no se cae.
  // Publisher (sello): la misma plantilla; el API le devuelve su catálogo (sus obras + las de sus autores).
  const isCreator = ['creator', 'publisher'].includes(affiliate.businessType.toLowerCase());
  // literary: foto, texto y fragmento del autor; en un sello, manifiesto, colecciones y autores.
  const [works, readerClub, literary] = isCreator
    ? await Promise.all([getPublicWorks(slug).then((w) => w ?? []), getReaderClub(slug), getLiterary(slug)])
    : [null, null, null];

  const pickup = affiliate.businessType.toLowerCase() === 'embarque'
    ? await getPickupForm(slug, undefined, { next: { revalidate: 60, tags: [`affiliate:${slug}`] } })
    : null;

  const donationsSummary = affiliate.businessType.toLowerCase() === 'community'
    ? await getDonationsSummary(slug)
    : null;

  const donationCheckout = affiliate.businessType.toLowerCase() === 'community'
    ? await getDonationCheckout(slug)
    : null;

  const rawAffiliate = affiliate as typeof affiliate & { whatsApp?: string | null };
  const whatsappValue = affiliate.whatsapp ?? rawAffiliate.whatsApp ?? null;
  console.log('[slug] whatsapp keys — whatsapp:', affiliate.whatsapp, 'whatsApp:', rawAffiliate.whatsApp, 'resolved:', whatsappValue);

  return (
    <>
      {affiliate.businessType.toLowerCase() === 'restaurant' && (
        <RestaurantJsonLd
          name={affiliate.name}
          url={`https://maalca.com/${affiliate.slug}`}
          description={affiliate.description ? stripRichTextToPlain(affiliate.description) : undefined}
          image={affiliate.coverImageUrl || affiliate.logoUrl || undefined}
          phone={affiliate.canales?.find((c) => c.activo && c.tipo === 'Telefono')?.valorCrudo}
          address={affiliate.address ?? undefined}
          horario={affiliate.horario}
        />
      )}
      {affiliate.defaultTheme && (
        // Tema inicial del negocio: solo aplica si el visitante aun no eligio uno con el sol/luna
        // (localStorage 'theme' vacio). Bloqueante, corre antes de pintar el contenido que sigue.
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('theme'))return;var e=document.documentElement;if('${affiliate.defaultTheme}'==='dark'){e.setAttribute('data-theme','dark');}else{e.removeAttribute('data-theme');}}catch(x){}})();`,
          }}
        />
      )}
      <PageViewTracker slug={affiliate.slug} />
      <Template
        business={{
          id: affiliate.id,
          slug: affiliate.slug,
          name: affiliate.name,
          plan: (affiliate.plan?.toLowerCase() ?? 'free') as Plan,
          description: affiliate.description,
          descriptionEn: affiliate.descriptionEn ?? null,
          logo_url: affiliate.logoUrl,
          cover_image_url: affiliate.coverImageUrl ?? null,
          coverDisplay: affiliate.coverDisplay === 'band' || affiliate.coverDisplay === 'overlay' ? affiliate.coverDisplay : null,
          primary_color: affiliate.primaryColor,
          secondary_color: affiliate.secondaryColor ?? null,
          accent_color: affiliate.accentColor ?? null,
          whatsapp: whatsappValue,
          address: affiliate.address ?? null,
          contactEmail: affiliate.contactEmail ?? null,
          canales: affiliate.canales ?? [],
          business_type: affiliate.businessType as BusinessType,
          processSteps: affiliate.processSteps ?? null,
          faq: affiliate.faq ?? null,
          sectionVisibility: affiliate.sectionVisibility ?? null,
          timezone: affiliate.timezone ?? null,
          horario: affiliate.horario ?? null,
          mealPeriodHours: affiliate.mealPeriodHours ?? null,
          categoryTranslations: affiliate.categoryTranslations ?? null,
          currency: (affiliate.currency as 'USD' | 'DOP' | undefined) ?? 'USD',
          country: (affiliate as typeof affiliate & { country?: string | null }).country ?? null,
          galleryImages: affiliate.galleryImages ?? null,
          communityMetrics,
          causas,
          serviceCounters,
          communityImpact: affiliate.communityImpact ?? null,
          activities,
          programs,
          dealer,
          works,
          readerClub,
          literary,
          pickup,
          spanishFlag: affiliate.spanishFlag ?? null,
          ordersEnabled: affiliate.ordersEnabled !== false,
          store_layout: affiliate.storeLayout === 'marketplace' ? 'marketplace' : 'boutique',
          store_sale_mode: normalizeSaleMode(affiliate.storeSaleMode),
          store_quote_show_prices: affiliate.storeQuoteShowPrices !== false,
          donationsRaisedThisMonth: donationsSummary?.raisedThisMonth ?? null,
          donationCheckout,
        }}
        items={mappedItems}
        categories={categories}
        capabilities={capabilities}
      />
    </>
  );
}

// DTO shapes from maalca-api (§2.4 of MODEL_PLAN_v2)
interface PublicCatalogResponse {
  /** false = negocio "Solo pantallas" con la página apagada: solo sus TVs usan este catálogo. */
  pagePublished?: boolean;
  affiliate: {
    id: string;
    slug: string;
    name: string;
    description?: string | null;
    descriptionEn?: string | null;
    businessType: string;
    plan: string;
    logoUrl?: string | null;
    coverImageUrl?: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
    accentColor?: string | null;
    whatsapp?: string | null;
    address?: string | null;
    contactEmail?: string | null;
    canales?: PublicCanal[];
    processSteps?: PublicTemplateProps['business']['processSteps'];
    faq?: PublicTemplateProps['business']['faq'];
    timezone?: string | null;
    horario?: PublicTemplateProps['business']['horario'];
    mealPeriodHours?: PublicTemplateProps['business']['mealPeriodHours'];
    categoryTranslations?: PublicTemplateProps['business']['categoryTranslations'];
    currency?: string | null;
    sectionVisibility?: PublicTemplateProps['business']['sectionVisibility'];
    galleryImages?: PublicTemplateProps['business']['galleryImages'];
    communityImpact?: PublicTemplateProps['business']['communityImpact'];
    // 'dark' | 'light' | null — tema inicial del negocio (Affiliate.Settings.defaultTheme).
    defaultTheme?: 'dark' | 'light' | null;
    // ISO-2 de la bandera junto a "ES" en el toggle de idioma (Settings.spanishFlag). null = RD.
    spanishFlag?: string | null;
    // false = módulo "Pedidos" apagado (API: AffiliatePublicDto.OrdersEnabled). Ausente = activo.
    ordersEnabled?: boolean;
    /** Retail: "boutique" | "marketplace" (Affiliate.StoreLayout). */
    storeLayout?: string | null;
    /** Retail: "buy" | "quote" | "both" (Affiliate.StoreSaleMode). */
    storeSaleMode?: string | null;
    /** Modo cotización: false = sin precios públicos. */
    storeQuoteShowPrices?: boolean | null;
    /** Portada: "band" | "overlay" | null (Settings.coverDisplay). */
    coverDisplay?: string | null;
    // Idioma principal del negocio ('es' | 'en') — Affiliate.Language.
    language?: string | null;
  };
  categories?: PublicTemplateProps['categories'];
  items: PublicTemplateProps['items'];
  capabilities: PublicTemplateProps['capabilities'];
}
