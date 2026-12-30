import { loadEquipmentSpace } from '@/lib/equipment-server';
import { OrdenesContent } from './OrdenesContent';

// Órdenes de servicio (Equipos): tablero del dueño y gerente; el personal sin perfil solo mira.
export default async function OrdenesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const space = await loadEquipmentSpace(slug);
  return <OrdenesContent slug={slug} canManage={space.canManage} />;
}
