import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { LiteraryContent } from './LiteraryContent';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface SpaceResponse {
  business: { id: string; businessType: string; name?: string };
}

// Página literaria: lo que la página pública de un autor o de un sello muestra además de Identidad y Obras.
export default async function LiteraryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect('/login');

  const spaceRes = await fetch(`${API}/api/space/${slug}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (spaceRes.status === 404) redirect('/onboarding');
  if (spaceRes.status === 403) redirect('/');
  if (!spaceRes.ok) throw new Error(`Failed to load space: ${spaceRes.status}`);

  const space: SpaceResponse = await spaceRes.json();
  const type = space.business.businessType.toLowerCase();
  if (type !== 'creator' && type !== 'publisher') redirect(`/space/${slug}`);

  return <LiteraryContent slug={slug} isImprint={type === 'publisher'} />;
}
