import { loadEquipmentSpace } from '@/lib/equipment-server';
import { MisOrdenesContent } from './MisOrdenesContent';

// Mis órdenes: la hoja del técnico en el teléfono (Equipos). La API solo le da las suyas.
export default async function MisOrdenesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await loadEquipmentSpace(slug);
  return <MisOrdenesContent slug={slug} />;
}
