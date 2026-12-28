// Layout de todas las rutas públicas de un negocio (/{slug}, /board, /kiosk, /obras, /cuenta…).
// Le da a toda la vitrina el idioma principal del negocio (Affiliate.Language) en un solo lugar:
//  - el servidor ya pinta en ese idioma (DefaultLanguageProvider), así Google, la vista previa al
//    compartir y el primer pintado no salen siempre en español;
//  - window.__MAALCA_DEFAULT_LANG__ es el respaldo del navegador cuando el visitante no pide es/en;
//    con LanguagePolicy "business" (Diseño > Configuración) es el idioma de la primera visita, y la
//    elección del visitante se guarda por negocio (__MAALCA_LANG_SCOPE__).
// En el navegador manda lo de siempre: lo que eligió el visitante > su navegador > el negocio.
import type { ReactNode } from 'react';
import { DefaultLanguageProvider } from '@/hooks/useSimpleLanguage';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Misma URL y mismas opciones que las páginas: Next deduplica el fetch (no hay segunda llamada al API).
async function getBusinessLanguage(slug: string): Promise<{ language: 'es' | 'en' | null; policy: 'business' | 'visitor' }> {
  try {
    const res = await fetch(`${API_BASE}/api/public/affiliates/${slug}/catalog`, {
      next: { revalidate: 60, tags: [`affiliate:${slug}`] },
    });
    if (!res.ok) return { language: null, policy: 'visitor' };
    const data = (await res.json()) as { affiliate?: { language?: string | null; languagePolicy?: string | null } };
    const lang = data?.affiliate?.language;
    return {
      language: lang === 'en' || lang === 'es' ? lang : null,
      policy: data?.affiliate?.languagePolicy === 'business' ? 'business' : 'visitor',
    };
  } catch {
    return { language: null, policy: 'visitor' };
  }
}

export default async function BusinessLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { language, policy } = await getBusinessLanguage(slug);
  // El slug va como JSON (nunca interpolado crudo) para que no pueda cortar el script.
  const langScript =
    `window.__MAALCA_LANG_SCOPE__=${JSON.stringify(slug).replace(/</g, '\\u003c')};` +
    `window.__MAALCA_LANG_POLICY__='${policy}';` +
    (language ? `window.__MAALCA_DEFAULT_LANG__='${language}';` : 'window.__MAALCA_DEFAULT_LANG__=undefined;');

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: langScript }} />
      <DefaultLanguageProvider language={language}>{children}</DefaultLanguageProvider>
    </>
  );
}
