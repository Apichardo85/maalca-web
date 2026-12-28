import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DefaultLanguageProvider } from '@/hooks/useSimpleLanguage';
import type { PickupTracking } from '@/lib/pickup-public';
import { PickupTrackingContent } from './PickupTrackingContent';
import { TrackingContent, type OrderTracking } from './TrackingContent';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}/api/public/${path}`, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const load = (token: string) => get<OrderTracking>(`track/${encodeURIComponent(token)}`);
// Embarques usa la misma dirección /t/{token}: si el token no es de un pedido, se busca como recogida.
const loadPickup = (token: string) => get<PickupTracking>(`tracking/${encodeURIComponent(token)}`);

// Enlace privado por token (128 bits): no se indexa. La vista previa muestra el negocio al compartirlo.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const t = await load(token);
  const robots = { index: false, follow: false };
  if (!t) {
    const p = await loadPickup(token);
    if (!p) return { title: 'Tu pedido', robots };
    return { title: `${p.business.language === 'en' ? 'Your shipment with' : 'Tu envío con'} ${p.business.name}`, robots };
  }
  return { title: `Tu pedido en ${t.businessName}`, robots };
}

// Seguimiento de pedido sin login (mismo patrón que /cita/[token]): un solo enlace reemplaza los correos
// por cada cambio de estado. Se refresca solo mientras está abierto (ver TrackingContent).
export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const initial = await load(token);
  if (!initial) {
    const pickup = await loadPickup(token);
    if (!pickup) notFound();
    const language = pickup.business.language === 'en' ? 'en' : 'es';
    return (
      <>
        <script dangerouslySetInnerHTML={{ __html: `window.__MAALCA_DEFAULT_LANG__='${language}';` }} />
        <DefaultLanguageProvider language={language}>
          <PickupTrackingContent token={token} initial={pickup} />
        </DefaultLanguageProvider>
      </>
    );
  }
  return <TrackingContent token={token} initial={initial} apiBase={API_BASE} />;
}
