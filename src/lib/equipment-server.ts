import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export interface EquipmentSpace {
  affiliateId: string;
  businessName: string;
  currency: string;
  role: string | null;
  profile: string | null;
  /** Dueño o gerente sin perfil: crea, edita, asigna, renta y factura. El resto solo lee (la API lo exige igual). */
  canManage: boolean;
}

/** Gate de las pantallas de Equipos: sesión, espacio y módulo "equipment" activo, repetido aquí para que la URL no se abra a mano. */
export async function loadEquipmentSpace(slug: string): Promise<EquipmentSpace> {
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');
  const res = await fetch(`${API}/api/space/${slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (res.status === 404) redirect('/onboarding');
  if (res.status === 403) redirect('/');
  if (!res.ok) throw new Error(`Failed to load space: ${res.status}`);
  const { business, role, profile } = await res.json();
  if (!(business.modulosActivos as string[]).includes('equipment')) redirect(`/space/${slug}`);
  return {
    affiliateId: business.id,
    businessName: business.name ?? '',
    currency: business.currency ?? 'USD',
    role: role ?? null,
    profile: profile ?? null,
    canManage: role === 'Owner' || (role === 'Manager' && !profile),
  };
}
