import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { prepareTemplateItems } from '@/lib/display-name';
import { DesignEditor } from './DesignEditor';
import type { ProcessStepDto, FaqEntryDto, HorarioDayDto, SectionVisibilityDto, CausaDto, CommunityImpactDto, MealPeriodHoursDto, CategoryTranslationsDto } from './types';
import { EMPTY_COMMUNITY_IMPACT } from './types';
import type { BusinessType, Plan, PublicTemplateProps } from '@/lib/templates/registry';

// The public template's default timezone fallback when a business hasn't configured one yet —
// matches the default used across affiliates-config.ts for Dominican-based businesses.
const DEFAULT_TIMEZONE = 'America/Santo_Domingo';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface CanalDto {
  id: string;
  tipo: string;
  metodo: string;
  valorCrudo: string;
  enlaceGenerado: string;
  nombreVisible: string | null;
  verificado: boolean;
  orden: number;
  activo: boolean;
}

type PreviewItem = {
  category?: string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  popular?: boolean;
  featured?: boolean;
  status?: string | null;
  is_demo?: boolean;
};

/** Muestra del catálogo para la vista previa: unos pocos por categoría, primero los que tienen
 *  foto y los destacados. Mandar los 646 al cliente solo para dibujar una previa escalada
 *  pesaría más que la página entera. */
const PREVIEW_PER_CATEGORY = 6;
const PREVIEW_MAX = 36;
function sampleForPreview<T extends PreviewItem>(items: T[]): T[] {
  const usable = items.filter((i) => i.status !== 'Inactive' && !i.is_demo);
  const rank = (i: T) => (i.image_url || i.imageUrl ? 0 : 2) + (i.popular || i.featured ? 0 : 1);
  const byCategory = new Map<string, T[]>();
  for (const i of usable) {
    const key = i.category ?? '';
    const list = byCategory.get(key);
    if (list) list.push(i);
    else byCategory.set(key, [i]);
  }
  const out: T[] = [];
  for (const list of byCategory.values()) {
    out.push(...[...list].sort((a, b) => rank(a) - rank(b)).slice(0, PREVIEW_PER_CATEGORY));
  }
  return out.slice(0, PREVIEW_MAX);
}

export default async function DesignPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);

  const spaceData = await spaceRes.json();
  const biz = spaceData.business;

  // Perfil y Contenido salen del GET autenticado del dueño (/api/affiliates/{id}/profile), no de
  // /api/public/affiliates/{slug}: ese da 404 si el espacio está despublicado, el editor arrancaba
  // en blanco y guardar Contenido borraba FAQ, pasos, horario y galería. Si este fetch falla,
  // publicProfile queda null y Contenido no deja guardar (ver contentLoaded).
  let publicProfile: {
    description: string | null;
    descriptionEn: string | null;
    coverImageUrl: string | null;
    contactEmail: string | null;
    address: string | null;
    logoUrl: string | null;
  } | null = null;
  let processSteps: ProcessStepDto[] = [];
  let faq: FaqEntryDto[] = [];
  let horario: HorarioDayDto[] = [];
  let mealPeriodHours: MealPeriodHoursDto = {};
  let categoryTranslations: CategoryTranslationsDto = {};
  let categoryNames: string[] = [];
  let sectionVisibility: SectionVisibilityDto = {};
  let galleryImages: string[] = [];
  let causas: CausaDto[] = [];
  let communityImpact: CommunityImpactDto = EMPTY_COMMUNITY_IMPACT;
  // La vista previa renderiza la plantilla real, pero antes iba siempre con el catálogo vacío:
  // el dueño veía "Productos disponibles pronto" sobre 646 productos y no podía juzgar nada.
  // Se le pasa una muestra del catálogo real y las capacidades reales (las mismas que ve la
  // tienda), no las del plan: así la previa no promete tarjeta si Stripe no está conectado.
  let previewItems: PublicTemplateProps['items'] = [];
  let previewCapabilities: Record<string, unknown> | null = null;

  try {
    const profileRes = await fetch(`${API}/api/affiliates/${biz.id}/profile`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': biz.id },
      cache: 'no-store',
    });
    if (profileRes.ok) {
      const p = await profileRes.json();
      publicProfile = {
        description: p.description ?? null,
        descriptionEn: p.descriptionEn ?? null,
        coverImageUrl: p.coverImageUrl ?? null,
        contactEmail: p.contactEmail ?? null,
        address: p.address ?? null,
        logoUrl: p.logoUrl ?? null,
      };
      processSteps = p.processSteps ?? [];
      faq = p.faq ?? [];
      horario = p.horario ?? [];
      mealPeriodHours = p.mealPeriodHours ?? {};
      categoryTranslations = p.categoryTranslations ?? {};
      sectionVisibility = p.sectionVisibility ?? {};
      galleryImages = p.galleryImages ?? [];
      communityImpact = p.communityImpact ?? EMPTY_COMMUNITY_IMPACT;
    }
  } catch {
    // publicProfile stays null — DesignEditor omits the profile fields from any PATCH unless the
    // user edits them, and Contenido refuses to save (it would send empty arrays over real data).
  }

  // Categorías del catálogo (para traducirlas en Contenido). Solo tipos con menú/catálogo con
  // categorías; si el fetch falla la sección simplemente no aparece (no tumba el editor).
  try {
    const catRes = await fetch(`${API}/api/public/affiliates/${slug}/catalog`, { cache: 'no-store' });
    if (catRes.ok) {
      const c = await catRes.json();
      if (['restaurant', 'retail', 'barber'].includes((biz.businessType as string)?.toLowerCase())) {
        const names = new Set<string>();
        for (const i of (c.items ?? []) as Array<{ category?: string | null }>) if (i.category) names.add(i.category);
        for (const cat of (c.categories ?? []) as Array<{ name?: string | null }>) if (cat.name) names.add(cat.name);
        for (const k of Object.keys(categoryTranslations)) names.add(k);
        categoryNames = Array.from(names).sort((a, b) => a.localeCompare(b));
      }
      // Misma preparación que la página en vivo (nombres parejos, idioma): la previa muestra lo que se publica.
      previewItems = prepareTemplateItems(
        sampleForPreview((c.items ?? []) as PublicTemplateProps['items']),
        biz.businessType as string,
        c.affiliate?.language,
      );
      previewCapabilities = (c.capabilities ?? null) as Record<string, unknown> | null;
    }
  } catch {
    // sin catálogo: la previa queda como antes (vacía) y la sección de traducciones oculta
  }

  // Causas -- ya no viene del payload público de arriba (backlog 2026-09-25, ver Causa.cs);
  // tiene su propio CRUD autenticado, mismo patrón que Activities. Solo Community tiene UI
  // para esto, así que no vale la pena el fetch para otros tipos de negocio.
  if ((biz.businessType as string)?.toLowerCase() === 'community') {
    try {
      const causasRes = await fetch(`${API}/api/affiliates/${biz.id}/causas`, {
        headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': biz.id },
        cache: 'no-store',
      });
      if (causasRes.ok) causas = await causasRes.json();
    } catch {
      // causas arranca vacío -- el tab de Contenido simplemente no muestra nada que editar
      // hasta que el usuario reintente (recargando), en vez de tumbar la página del editor.
    }
  }

  const publicUrl = `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://maalca.com'}/${slug}`;

  return (
    <DesignEditor
      slug={slug}
      id={biz.id}
      businessType={(biz.businessType as string).toLowerCase() as BusinessType}
      plan={((biz.plan as string) ?? 'free').toLowerCase() as Plan}
      timezone={biz.timezone ?? DEFAULT_TIMEZONE}
      name={biz.name ?? ''}
      whatsapp={biz.whatsapp ?? ''}
      primaryColor={biz.primaryColor ?? '#045AFE'}
      secondaryColor={biz.secondaryColor ?? ''}
      accentColor={biz.accentColor ?? ''}
      storeLayout={biz.storeLayout === 'marketplace' ? 'marketplace' : 'boutique'}
      storeSaleMode={biz.storeSaleMode === 'quote' || biz.storeSaleMode === 'both' ? biz.storeSaleMode : 'buy'}
      storeQuoteShowPrices={biz.storeQuoteShowPrices !== false}
      coverDisplay={biz.coverDisplay === 'band' || biz.coverDisplay === 'overlay' ? biz.coverDisplay : ''}
      profileLoaded={publicProfile !== null}
      description={publicProfile?.description ?? ''}
      descriptionEn={publicProfile?.descriptionEn ?? ''}
      coverImageUrl={publicProfile?.coverImageUrl ?? null}
      contactEmail={publicProfile?.contactEmail ?? ''}
      address={publicProfile?.address ?? ''}
      logoUrl={publicProfile?.logoUrl ?? null}
      canales={(biz.canales ?? []) as CanalDto[]}
      processSteps={processSteps}
      faq={faq}
      horario={horario}
      mealPeriodHours={mealPeriodHours}
      categoryTranslations={categoryTranslations}
      categoryNames={categoryNames}
      sectionVisibility={sectionVisibility}
      galleryImages={galleryImages}
      causas={causas}
      communityImpact={communityImpact}
      publicUrl={publicUrl}
      previewItems={previewItems}
      previewCapabilities={previewCapabilities}
    />
  );
}
