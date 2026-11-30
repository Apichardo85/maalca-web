'use client';
// src/hooks/useEditorialCatalog.ts — catálogo de maalca.com/editorial: el sello que el Owner eligió en /ops y sus
// obras publicadas (/api/public/editorial-works). Mientras carga o si falla: sin sello y sin obras.
import { useEffect, useState } from 'react';
import type { PublicWorkSummary } from '@/lib/creator';

export interface EditorialImprint {
  imprintSlug: string;
  imprintName: string;
  submissionsEmail: string | null;
}

export function useEditorialCatalog(): { imprint: EditorialImprint | null; works: PublicWorkSummary[]; loaded: boolean } {
  const [state, setState] = useState<{ imprint: EditorialImprint | null; works: PublicWorkSummary[]; loaded: boolean }>({ imprint: null, works: [], loaded: false });
  useEffect(() => {
    let alive = true;
    fetch('/api/public/editorial-works')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setState({ imprint: d?.imprint ?? null, works: Array.isArray(d?.works) ? d.works : [], loaded: true }); })
      .catch(() => { if (alive) setState((s) => ({ ...s, loaded: true })); });
    return () => { alive = false; };
  }, []);
  return state;
}

/** Enlace de una obra del catálogo: vive en la página de su autor (o del sello si es obra propia del sello). */
export function editorialWorkHref(w: PublicWorkSummary, imprintSlug: string): string {
  return `/${w.authorSlug ?? imprintSlug}/obras/${w.slug}`;
}
