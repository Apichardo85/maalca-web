import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PickupRequestForm } from '@/components/public/pickup/PickupRequestForm';
import { getPickupForm } from '@/lib/pickup-public';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getPickupForm((await params).slug);
  if (!data) return { title: 'MaalCa' };
  const en = data.business.language === 'en';
  return { title: `${en ? 'Request a pickup' : 'Solicitar recogida'} · ${data.business.name}` };
}

export default async function PickupPage({ params }: Props) {
  const data = await getPickupForm((await params).slug);
  if (!data) notFound();
  return <PickupRequestForm data={data} />;
}
