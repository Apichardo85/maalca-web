import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import type { AdminRoute, DriverOption, Vehicle } from '@/lib/delivery';
import type { CargoRate, EmbarquesSettings, PickupRequestList, ServiceZone, SignupSettings } from '@/lib/embarques';
import { EmbarquesContent, type CustomerRow } from './EmbarquesContent';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface TeamRow {
  id: string;
  name: string;
  isActive?: boolean;
}

// Embarques: solicitudes de recogida, rutas, tarifario y ajustes. Gate por módulo activo, repetido acá para que la URL no
// sea alcanzable a mano. La hoja del chofer vive en /ruta.
export default async function EmbarquesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);

  const { business } = await spaceRes.json();
  if (!business.modulosActivos.includes('embarques')) redirect(`/space/${slug}`);

  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': business.id };
  // Lo que falle queda null: cada pestaña muestra su estado vacío en vez de tronar la página entera.
  const get = async <T,>(path: string): Promise<T | null> => {
    try {
      const res = await fetch(`${API}/api/affiliates/${business.id}/${path}`, { headers, cache: 'no-store' });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };

  const [requests, zones, rates, settings, signup, routes, vehicles, team, customers] = await Promise.all([
    get<PickupRequestList>('embarques/pickup-requests'),
    get<ServiceZone[]>('embarques/zones'),
    get<CargoRate[]>('embarques/cargo-rates'),
    get<EmbarquesSettings>('embarques/settings'),
    get<SignupSettings>('store-settings'),
    get<AdminRoute[]>('routes'),
    get<Vehicle[]>('vehicles?includeInactive=true'),
    get<TeamRow[] | { data?: TeamRow[] }>('team'),
    get<{ data?: CustomerRow[] }>('customers?limit=1000'),
  ]);
  const drivers: DriverOption[] = (Array.isArray(team) ? team : (team?.data ?? []))
    .filter((t) => t.isActive !== false)
    .map((t) => ({ id: t.id, name: t.name }));

  return (
    <EmbarquesContent
      slug={slug}
      currency={business.currency === 'DOP' ? 'DOP' : 'USD'}
      businessName={business.name}
      logoUrl={business.logoUrl ?? null}
      initialRequests={requests}
      initialZones={zones ?? []}
      initialRates={rates ?? []}
      initialSettings={settings}
      initialSignup={signup}
      initialRoutes={routes ?? []}
      vehicles={vehicles ?? []}
      drivers={drivers}
      customers={customers?.data ?? []}
    />
  );
}
