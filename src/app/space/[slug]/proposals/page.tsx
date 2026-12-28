import { redirect } from 'next/navigation';
import { ProposalsContent } from './ProposalsContent';
import { loadProposalsPageData } from './load';

// Propuestas con firma/aceptación pública — Servicios/Profesionales (task #194). El cliente
// recibe un link con token, escribe su nombre y acepta — no es una firma dibujada/certificada,
// coincide con la simplicidad ya establecida en booking/reservas/checkout público.
export default async function ProposalsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { space, props } = await loadProposalsPageData(slug);
  // Proposal es genérico (título + monto + firma), sin nada atado a service/professional. Antes:
  // businessType hardcoded dejaba el módulo inalcanzable aunque /ops lo activara para otro tipo
  // de negocio. Gate real ahora es el módulo activo, igual que Facturación.
  if (!space.business.modulosActivos.includes('proposals')) {
    redirect(`/space/${slug}`);
  }
  return <ProposalsContent {...props} />;
}
