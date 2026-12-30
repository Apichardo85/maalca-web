import { redirect } from 'next/navigation';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { OnboardingForm } from './OnboardingForm';
import { fetchSignupTypes } from '@/lib/platform-site';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ invite?: string; type?: string }> }) {
  const token = await getMaalcaApiToken();
  // Invitación de un sello (/editorial/invitacion/{token}): se crea un espacio de autor aunque ya tenga otros.
  const { invite = null, type = null } = await searchParams;
  // Tipos abiertos al registro ("Abierto al registro" de /ops/sitio). null = API caído: el formulario usa su respaldo.
  const [typesEs, typesEn] = await Promise.all([fetchSignupTypes('es'), fetchSignupTypes('en')]);
  const signupTypes = typesEs && typesEn ? { es: typesEs, en: typesEn } : null;
  if (invite) return <OnboardingForm invite={invite} signupTypes={signupTypes} />;

  // No token: middleware already redirects unauthenticated users to /login.
  // Redirecting here too creates a loop — fall through to the form.
  if (!token) {
    return <OnboardingForm initialType={type} signupTypes={signupTypes} />;
  }

  try {
    const res = await fetch(`${API}/api/me/affiliates`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (res.ok) {
      const affiliates: Array<{ id: string; slug: string }> = await res.json().catch(() => []);
      if (affiliates.length > 0) redirect(`/space/${affiliates[0].slug}`);
    }
  } catch {
    // API unreachable — show form anyway
  }

  return <OnboardingForm initialType={type} signupTypes={signupTypes} />;
}
