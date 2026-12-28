import { redirect } from 'next/navigation';
import { loadProposalsPageData } from '../proposals/load';
import type { PriceListRow } from '../price-lists/PriceListsContent';
import type { StoreCustomerRow, StoreSettings } from '../price-lists/MembersPanel';
import { SolicitudesContent } from './SolicitudesContent';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Bandeja de solicitudes: una sola vista sobre lo que ya existe (no hay tabla nueva). Cotizaciones = propuestas con
// Source = store_request; Miembros = cuentas de la tienda pendientes. Aparece con Propuestas o con Listas de precio.
export default async function SolicitudesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { space, token, props } = await loadProposalsPageData(slug);
  const modules = space.business.modulosActivos;
  const hasQuotes = modules.includes('proposals');
  const hasMembers = modules.includes('pricelists');
  if (!hasQuotes && !hasMembers) redirect(`/space/${slug}`);

  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id };
  let lists: PriceListRow[] = [];
  let members: StoreCustomerRow[] = [];
  let storeSettings: StoreSettings | null = null;
  if (hasMembers) {
    try {
      const [lRes, mRes, sRes] = await Promise.all([
        fetch(`${API}/api/affiliates/${space.business.id}/price-lists`, { headers, cache: 'no-store' }),
        fetch(`${API}/api/affiliates/${space.business.id}/store-customers`, { headers, cache: 'no-store' }),
        fetch(`${API}/api/affiliates/${space.business.id}/store-settings`, { headers, cache: 'no-store' }),
      ]);
      if (lRes.ok) lists = await lRes.json();
      if (mRes.ok) members = await mRes.json();
      if (sRes.ok) storeSettings = await sRes.json();
    } catch {
      // Vacío — la pestaña muestra su estado vacío.
    }
  }

  return (
    <SolicitudesContent
      slug={slug}
      hasQuotes={hasQuotes}
      hasMembers={hasMembers}
      proposals={props}
      lists={lists}
      members={members}
      storeSettings={storeSettings}
    />
  );
}
