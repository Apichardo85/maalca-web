// /editorial/invitacion/{token} — invitación de un sello a publicar con él (llega por correo).
// Sin sesión: entrar o crear cuenta y volver aquí. Con sesión: aceptar con un espacio de autor existente o crear
// uno nuevo (onboarding con ?invite) y volver aquí para reclamarla. El contrato nace "invited" y el autor lo acepta
// en Obras, como cualquier invitación del sello.
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getMaalcaApiToken } from '@/lib/api-auth';
import type { PublicImprintInvitation } from '@/lib/creator';
import { InvitationView } from './InvitationView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface MySpace { slug: string; name: string; businessType: string | null; role: string }

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const res = await fetch(`${API}/api/public/imprint-invitations/${encodeURIComponent(token)}`, { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) notFound();
  const invitation = (await res.json()) as PublicImprintInvitation;

  const apiToken = await getMaalcaApiToken();
  let spaces: MySpace[] | null = null;
  if (apiToken) {
    const me = await fetch(`${API}/api/me/affiliates`, { headers: { Authorization: `Bearer ${apiToken}` }, cache: 'no-store' }).catch(() => null);
    const list: Array<{ slug: string | null; name: string; businessType: string | null; role: string }> = me?.ok ? await me.json().catch(() => []) : [];
    spaces = list
      .filter((a) => a.slug && (a.businessType ?? '').toLowerCase() === 'creator' && a.role !== 'Staff')
      .map((a) => ({ slug: a.slug!, name: a.name, businessType: a.businessType, role: a.role }));
  }

  return <InvitationView token={token} invitation={invitation} spaces={spaces} />;
}
