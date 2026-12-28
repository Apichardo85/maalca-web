import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { EmbarquesContent } from './EmbarquesContent';
import type { AdminRoute, DriverOption, Vehicle } from '@/lib/delivery';
import type { CargoRate, EmbarquesSettings, PickupRequestList, ServiceZone, SignupSettings } from '@/lib/embarques';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface TeamRow {
  id: string;
  name: string;
  isActive?: boolean;
}

// Embarques: solicitudes de recogida, rutas, tarifario y ajustes. El gate por módulo se repite acá para que la URL no sea
// alcanzable a mano; el API lo exige de verdad (403 MODULE_INACTIVE). La hoja del chofer es la de siempre, en /ruta.
export default async function EmbarquesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);

  const space = await spaceRes.json();
  if (!space.business.modulosActivos.includes('embarques')) redirect(`/space/${slug}`);

  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': space.business.id };
  const base = `${API}/api/affiliates/${space.business.id}`;
  // null = no cargó: cada pestaña lo dice en vez de mostrarse vacía como si no hubiera nada.
  const load = async <T,>(path: string): Promise<T | null> => {
    try {
      const res = await fetch(`${base}/${path}`, { headers, cache: 'no-store' });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };

  const [requests, zones, rates, settings, signup, routes, vehicles, team] = await Promise.all([
    load<PickupRequestList>('embarques/pickup-requests?hasRoute=false'),
    load<ServiceZone[]>('embarques/zones'),
    load<CargoRate[]>('embarques/cargo-rates'),
    load<EmbarquesSettings>('embarques/settings'),
    load<SignupSettings>('store-settings'),
    load<AdminRoute[]>('routes'),
    load<Vehicle[]>('vehicles?includeInactive=true'),
    load<TeamRow[] | { data?: TeamRow[] }>('team'),
  ]);
  const teamRows = Array.isArray(team) ? team : (team?.data ?? []);
  const drivers: DriverOption[] = teamRows.filter((t) => t.isActive !== false).map((t) => ({ id: t.id, name: t.name }));

  return (
    <EmbarquesContent
      slug={slug}
      currency={space.business.currency === 'DOP' ? 'DOP' : 'USD'}
      initialRequests={requests}
      initialZones={zones}
      initialRates={rates}
      initialSettings={settings}
      initialSignup={signup}
      initialRoutes={routes ?? []}
      initialVehicles={vehicles ?? []}
      drivers={drivers}
      brand={{ name: space.business.name, logoUrl: space.business.logoUrl ?? null, primaryColor: space.business.primaryColor ?? null }}
    />
  );
}
