import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { OrdersContent, type OrderRow } from './OrdersContent';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface SpaceResponse {
  business: {
    id: string; plan: 'free' | 'entrepreneur' | 'enterprise'; name?: string; timezone?: string | null;
    country?: string | null; storeSaleMode?: string | null; businessType?: string | null; modulosActivos?: string[];
  };
  isImpersonation?: boolean;
}

export default async function OrdersPage({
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

  const space: SpaceResponse = await spaceRes.json();

  // Mismo patrón que stats/page.tsx: X-Affiliate-Id junto al bearer token, tenant-scoped.
  let orders: OrderRow[] = [];
  try {
    const ordersRes = await fetch(`${API}/api/affiliates/${space.business.id}/orders`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id },
      cache: 'no-store',
    });
    if (ordersRes.ok) orders = await ordersRes.json();
  } catch {
    // orders stays [] — OrdersContent renders the empty state rather than crashing the page.
  }

  // Reglas de confianza para pagar al recoger (tarjeta "Reglas" arriba de la lista).
  let pickupRules: { newCustomerLimit: number | null; noShowRequiresCard: boolean } | null = null;
  try {
    const rulesRes = await fetch(`${API}/api/affiliates/${space.business.id}/pickup-rules`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id },
      cache: 'no-store',
    });
    if (rulesRes.ok) pickupRules = await rulesRes.json();
  } catch {
    // null — la tarjeta muestra los defaults (tarjeta tras No vino, sin límite)
  }

  // Impuesto de venta (tarjeta "Impuesto" junto a las reglas).
  let taxSettings: { rate: number | null; taxShipping: boolean; state?: string | null } | null = null;
  try {
    const taxRes = await fetch(`${API}/api/affiliates/${space.business.id}/tax-settings`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id },
      cache: 'no-store',
    });
    if (taxRes.ok) taxSettings = await taxRes.json();
  } catch {
    // null — la tarjeta muestra "sin configurar"
  }

  return <OrdersContent country={space.business.country ?? null} storeSaleMode={space.business.storeSaleMode ?? null} taxSettings={taxSettings} slug={slug} businessName={space.business.name} timezone={space.business.timezone ?? undefined} plan={space.business.plan} initialOrders={orders} canHardDelete={space.isImpersonation === true} pickupRules={pickupRules} hasInventory={(space.business.modulosActivos ?? []).includes('inventory')} />;
}
