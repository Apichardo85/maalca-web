import 'server-only';
import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import type { ProposalRow, ProposalSettings } from './ProposalsContent';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface SpaceResponse {
  business: {
    id: string;
    name: string;
    businessType: string;
    currency?: 'USD' | 'DOP';
    modulosActivos: string[];
    logoUrl?: string | null;
    primaryColor?: string | null;
  };
}

export interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

/**
 * Lo que necesita la pantalla de propuestas, en un solo lugar: la usan Propuestas y la bandeja de Solicitudes
 * (pestaña Cotizaciones), así las dos editan, envían y descargan igual.
 */
export async function loadProposalsPageData(slug: string) {
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);
  const space: SpaceResponse = await spaceRes.json();

  let proposals: ProposalRow[] = [];
  let customers: CustomerRow[] = [];
  let catalog: { id: string; name: string; price: number }[] = [];
  let salesTaxRate = 0;
  let settings: ProposalSettings | null = null;
  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id };
  try {
    const [proposalsRes, customersRes, catalogRes, taxRes, settingsRes] = await Promise.all([
      fetch(`${API}/api/affiliates/${space.business.id}/proposals`, { headers, cache: 'no-store' }),
      fetch(`${API}/api/affiliates/${space.business.id}/customers?limit=100`, { headers, cache: 'no-store' }),
      // Catálogo para armar líneas de la cotización.
      fetch(`${API}/api/affiliates/${space.business.id}/catalog-items`, { headers, cache: 'no-store' }),
      fetch(`${API}/api/affiliates/${space.business.id}/tax-settings`, { headers, cache: 'no-store' }),
      // Vigencia, condiciones e impuesto de documentos (ITBIS de Facturación o el de venta de siempre).
      fetch(`${API}/api/affiliates/${space.business.id}/proposal-settings`, { headers, cache: 'no-store' }),
    ]);
    if (proposalsRes.ok) proposals = await proposalsRes.json();
    if (customersRes.ok) {
      const page = await customersRes.json();
      customers = page?.data ?? [];
    }
    if (catalogRes.ok) {
      const items: { id: string; name: string; price: number; status?: string | null }[] = await catalogRes.json();
      catalog = (Array.isArray(items) ? items : [])
        .filter((i) => (i.status ?? '').toLowerCase() !== 'archived')
        .map((i) => ({ id: i.id, name: i.name, price: Number(i.price) || 0 }));
    }
    if (taxRes.ok) {
      const tax: { rate?: number | null } | null = await taxRes.json().catch(() => null);
      salesTaxRate = Number(tax?.rate) || 0;
    }
    if (settingsRes.ok) settings = await settingsRes.json().catch(() => null);
  } catch {
    // Queda vacío — ProposalsContent renderiza el estado vacío en vez de tronar.
  }

  // Impuesto inicial de cada línea: el de documentos si el API lo manda (API nuevo), si no el de venta de siempre.
  const defaultTaxRate =
    settings?.tax ? (settings.tax.mode === 'added' || settings.tax.mode === 'sales_tax' ? Number(settings.tax.rate) || 0 : 0) : salesTaxRate;

  return {
    space,
    token,
    props: {
      slug,
      currency: (space.business.currency === 'DOP' ? 'DOP' : 'USD') as 'USD' | 'DOP',
      country: settings?.country ?? null,
      initialProposals: proposals,
      customers,
      business: { name: space.business.name, logoUrl: space.business.logoUrl, primaryColor: space.business.primaryColor },
      catalog,
      catalogLinksStock: space.business.businessType?.toLowerCase() === 'retail',
      defaultTaxRate,
      settings,
    },
  };
}
