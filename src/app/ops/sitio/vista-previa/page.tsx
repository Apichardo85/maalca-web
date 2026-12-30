'use client';

import { useEffect, useState } from 'react';
import HomeV2 from '@/components/home/HomeV2';
import type { PublicSite } from '@/lib/platform-site';

// Vista previa de la home nueva para MaalCa: lo mismo que verá maalca.com, sin filtrar por publicado ni
// visible (GET /api/ops/site/preview, solo admins de plataforma). El país se fija en RD para ver también
// los bloques que son de un país, como la facturación fiscal.
export default function VistaPreviaHomeNueva() {
  const [site, setSite] = useState<{ es: PublicSite; en: PublicSite } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = (lang: 'es' | 'en') =>
      fetch(`/api/ops/site/preview?lang=${lang}&country=DO`).then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<PublicSite>;
      });
    Promise.all([load('es'), load('en')])
      .then(([es, en]) => setSite({ es, en }))
      .catch(() => setError(true));
  }, []);

  if (error) return <p className="p-6 text-sm text-red-600">No se pudo cargar la vista previa. Entra a /ops con una cuenta de plataforma.</p>;
  if (!site) return <p className="p-6 text-sm text-gray-500">Cargando vista previa…</p>;

  return (
    <div>
      <div className="sticky top-0 z-40 bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-black">
        Vista previa de la home nueva: incluye lo no publicado. maalca.com no cambia hasta encender «Home nueva publicada».
      </div>
      <HomeV2 es={site.es} en={site.en} />
    </div>
  );
}
