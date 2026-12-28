import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PickupRequestForm } from '@/components/public/pickup/PickupRequestForm';
import { formatDay } from '@/lib/embarques';
import { getPickupForm } from '@/lib/pickup-public';

type Props = { params: Promise<{ slug: string; code: string }> };

// Enlace de una ruta: el mismo formulario con la ruta ya marcada. Es temporal, así que no se indexa.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, code } = await params;
  const data = await getPickupForm(slug, code);
  const robots = { index: false };
  if (!data) return { title: 'MaalCa', robots };
  const lang = data.business.language === 'en' ? 'en' : 'es';
  const title = lang === 'en' ? 'Request a pickup' : 'Solicitar recogida';
  const route = data.selectedRoute ? ` · ${data.selectedRoute.name}, ${formatDay(data.selectedRoute.date, lang)}` : '';
  return { title: `${title}${route} · ${data.business.name}`, robots };
}

export default async function RoutePickupPage({ params }: Props) {
  const { slug, code } = await params;
  const data = await getPickupForm(slug, code);
  if (!data) notFound();
  return <PickupRequestForm data={data} routeCode={code} />;
}
