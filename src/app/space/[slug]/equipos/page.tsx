import { loadEquipmentSpace } from '@/lib/equipment-server';
import { EquiposContent } from './EquiposContent';

// Equipos: lista y ficha de cada equipo con serie, rentas con lo que está por facturar y planes de Calidad.
export default async function EquiposPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const space = await loadEquipmentSpace(slug);
  return <EquiposContent slug={slug} canManage={space.canManage} />;
}
