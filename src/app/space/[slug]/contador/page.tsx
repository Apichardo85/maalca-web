import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { ContadorContent } from './ContadorContent';
import type { ServiceCategoryGroup, ServiceType } from '@/lib/service-log';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Contador de la tablet: cualquier persona del negocio (Empleado incluido). Gate por módulo activo.
export default async function ContadorPage({ params }: { params: Promise<{ slug: string }> }) {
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

  let groups: ServiceCategoryGroup[] = [];
  let types: ServiceType[] = [];
  try {
    const [g, t] = await Promise.all([
      fetch(`${base}/service-category-groups`, { headers, cache: 'no-store' }),
      fetch(`${base}/service-types?activeOnly=true`, { headers, cache: 'no-store' }),
    ]);
    if (g.ok) groups = await g.json();
    if (t.ok) types = await t.json();
  } catch {
    // Sin red al cargar: ContadorContent usa lo que la tablet tenga guardado.
  }

  return <ContadorContent slug={slug} groups={groups} types={types} canConfigure={space.role !== 'Staff'} />;
}
