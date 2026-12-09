import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { ServiciosContent } from './ServiciosContent';
import type { ServiceCategoryGroup, ServiceSession, ServiceType } from '@/lib/service-log';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Registro de servicios: configuración (servicios y categorías) e historial. Gate por módulo activo, repetido
// acá para que la URL no sea alcanzable a mano; el Empleado básico solo usa el contador (access-profiles.ts).
export default async function ServiciosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);

  const space = await spaceRes.json();
  if (!space.business.modulosActivos.includes('servicelog')) redirect(`/space/${slug}`);

  const affiliateId: string = space.business.id;
  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': affiliateId };
  const base = `${API}/api/affiliates/${affiliateId}`;
  const isCommunity = String(space.business.businessType).toLowerCase() === 'community';

  // Historial: el mes en curso (la página cambia de mes desde el cliente).
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA');

  let groups: ServiceCategoryGroup[] = [];
  let types: ServiceType[] = [];
  let sessions: ServiceSession[] = [];
  let programs: Array<{ id: string; title: string }> = [];
  try {
    const [g, t, s, p] = await Promise.all([
      fetch(`${base}/service-category-groups`, { headers, cache: 'no-store' }),
      fetch(`${base}/service-types`, { headers, cache: 'no-store' }),
      fetch(`${base}/service-sessions?from=${from}`, { headers, cache: 'no-store' }),
      isCommunity ? fetch(`${base}/programs`, { headers, cache: 'no-store' }) : Promise.resolve(null),
    ]);
    if (g.ok) groups = await g.json();
    if (t.ok) types = await t.json();
    if (s.ok) sessions = await s.json();
    if (p?.ok) programs = ((await p.json()) as Array<{ id: string; title: string }>).map((x) => ({ id: x.id, title: x.title }));
  } catch {
    // Arranca vacío: ServiciosContent muestra el estado vacío en vez de tronar.
  }

  return (
    <ServiciosContent
      slug={slug}
      canEdit={space.role !== 'Staff'}
      initialGroups={groups}
      initialTypes={types}
      initialSessions={sessions}
      programs={programs}
      initialMonth={from.slice(0, 7)}
    />
  );
}
