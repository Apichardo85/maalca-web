// Contenido de plataforma de la home nueva de maalca.com (plan del rebrand, 2026-12-29). Lo edita MaalCa en
// /ops/sitio y lo sirve maalca-api en GET /api/public/site. La home no lee clientes: de un afiliado solo
// llega el slug de su espacio demo, y solo si está marcado como espacio demo de MaalCa.

export type SiteLang = 'es' | 'en';

export const SITE_SECTION_KEYS = [
  'HomeV2', 'Hero', 'Pains', 'BusinessTypes', 'Product', 'Fiscal', 'Integrations', 'SelfSignup', 'Faq', 'Closing',
] as const;
export type SiteSectionKey = (typeof SITE_SECTION_KEYS)[number];

export interface PublicMedia {
  kind: 'Video' | 'Image' | 'YouTube';
  url: string | null;
  youTubeId: string | null;
  poster: string | null;
  durationSeconds: number | null;
  alt: string | null;
}

export interface PublicBusinessType {
  businessType: string;
  title: string | null;
  summary: string | null;
  video: PublicMedia | null;
  demo: { slug: string } | null;
  /** Los destacados de /ops/sitio (o los primeros 6 del catálogo). */
  modules: { token: string; name: string }[];
  /** Cuántos módulos trae el tipo en total ("y N más"). */
  moduleTotal: number;
  signupOpen: boolean;
}

/** Un tipo que se puede crear desde /onboarding ("Abierto al registro" de /ops/sitio). */
export interface SignupType {
  businessType: string;
  title: string | null;
  summary: string | null;
}

export interface PublicFeature {
  group: 'Product' | 'Pain' | 'Fiscal';
  title: string | null;
  text: string | null;
  media: PublicMedia | null;
}

export interface PublicSite {
  content: { key: string; es: string | null; en: string | null }[];
  sections: { key: SiteSectionKey; visible: boolean; order: number }[];
  businessTypes: PublicBusinessType[];
  features: PublicFeature[];
  faqs: { question: string | null; answer: string | null }[];
}

export const EMPTY_SITE: PublicSite = { content: [], sections: [], businessTypes: [], features: [], faqs: [] };

/** Etiqueta de caché de la home: las escrituras de /ops/sitio la invalidan (api/ops/site/*). */
export const SITE_CACHE_TAG = 'site';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

/** Lee el payload público en el servidor. null si el API no responde: la página cae a la home actual. */
export async function fetchPublicSite(lang: SiteLang, country: string | null): Promise<PublicSite | null> {
  try {
    const qs = new URLSearchParams({ lang });
    if (country && /^[A-Z]{2}$/.test(country)) qs.set('country', country);
    const res = await fetch(`${API}/api/public/site?${qs}`, {
      next: { tags: [SITE_CACHE_TAG], revalidate: 3600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicSite;
  } catch {
    return null;
  }
}

export function isSectionVisible(site: PublicSite, key: SiteSectionKey): boolean {
  return site.sections.some((s) => s.key === key && s.visible);
}

/** ¿La home nueva está publicada? (interruptor "Home nueva publicada" de /ops/sitio). */
export function isHomeV2Live(site: PublicSite | null): boolean {
  return !!site && isSectionVisible(site, 'HomeV2');
}

// Valores que acepta el onboarding como tipo inicial (OnboardingForm). Los tipos del API llegan en
// PascalCase (Restaurant); el onboarding usa los del registry de plantillas (restaurant).
export function onboardingTypeOf(businessType: string): string {
  return businessType.toLowerCase();
}

/** Tipos abiertos al registro, para /onboarding. null si el API no responde: el formulario usa su lista de respaldo. */
export async function fetchSignupTypes(lang: SiteLang): Promise<SignupType[] | null> {
  try {
    const res = await fetch(`${API}/api/public/signup-types?lang=${lang}`, {
      next: { tags: [SITE_CACHE_TAG], revalidate: 300 },
    });
    if (!res.ok) return null;
    return (await res.json()) as SignupType[];
  } catch {
    return null;
  }
}
