import { Resend } from 'resend'
import { formatMoney } from '@/lib/currency';
import { headers } from 'next/headers'
import { renderCardEmail, renderPlainEmail, emailCtaButton, safeBrandColor, MAALCA_BRAND_COLOR, type EmailBrand } from '@/lib/email/layout'
import { buildAppointmentIcs, googleCalendarUrl } from '@/lib/calendar-invite'

const resendClient = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null

type SendOptions = Parameters<Resend['emails']['send']>[0]

/**
 * Modo prueba del negocio, en un solo punto: el API agrega X-Test-Recipient (el correo de avisos del dueño) a las
 * llamadas internas de un negocio con modo prueba activo. Solo cuenta si la misma petición trae el secreto interno,
 * así nadie puede desviar un correo desde una ruta pública. Fuera de una petición (cron, scripts) no aplica.
 */
async function testRecipient(): Promise<string | null> {
  try {
    const h = await headers()
    const to = h.get('x-test-recipient')?.trim()
    const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET
    if (!to || !secret || h.get('x-internal-secret') !== secret) return null
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ? to : null
  } catch {
    return null
  }
}

async function applyTestMode(options: SendOptions): Promise<SendOptions> {
  const to = await testRecipient()
  if (!to) return options
  return { ...options, to, cc: undefined, bcc: undefined, subject: `[Prueba] ${options.subject}` } as SendOptions
}

// Todo correo de este archivo sale por aquí: mismo cliente de Resend, con el modo prueba aplicado antes de enviar.
const resend = resendClient
  ? {
      emails: { send: async (options: SendOptions) => resendClient.emails.send(await applyTestMode(options)) },
      contacts: resendClient.contacts,
    }
  : null

const AUDIENCE_ID = process.env.RESEND_AUDIENCE_ID || ''
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'MaalCa <noreply@maalca.com>'

/** Remitente con el nombre del negocio ("Negocio vía MaalCa") sobre el mismo dominio verificado. */
function fromFor(brand?: EmailBrand): string {
  if (!brand?.name) return FROM_EMAIL
  const addr = FROM_EMAIL.match(/<([^>]+)>/)?.[1] ?? FROM_EMAIL
  const clean = brand.name.replace(/["<>\r\n]/g, '').trim().slice(0, 60)
  return clean ? `${clean} <${addr}>` : FROM_EMAIL
}

/**
 * Add a contact to the Resend audience and send a welcome email.
 * Gracefully skips if RESEND_API_KEY is not configured.
 */
export async function addSubscriber(email: string, source: string): Promise<{ added: boolean; welcomed: boolean }> {
  if (!resend) {
    console.log('[Resend] Skipped — RESEND_API_KEY not set')
    return { added: false, welcomed: false }
  }

  let added = false
  let welcomed = false

  // 1. Add contact to audience (if audience configured)
  if (AUDIENCE_ID) {
    try {
      await resend.contacts.create({
        email,
        audienceId: AUDIENCE_ID,
        firstName: source,
        unsubscribed: false,
      })
      added = true
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      // 409 = already exists — that's fine
      if (msg.includes('already exists') || msg.includes('409')) {
        added = true
      } else {
        console.error('[Resend] Contact create failed:', msg)
      }
    }
  }

  // 2. Send welcome email
  try {
    const welcomeHtml = buildWelcomeEmail(source)
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: welcomeSubject(source),
      html: welcomeHtml,
    })
    welcomed = true
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Resend] Welcome email failed:', msg)
  }

  return { added, welcomed }
}

function welcomeSubject(source: string): string {
  switch (source) {
    case 'ciriwhispers': return '¡Bienvenido a las Cartas de CiriWhispers!'
    case 'editorial': return '¡Bienvenido a Duende Ediciones!'
    case 'properties': return '¡Bienvenido a MaalCa Properties!'
    case 'dr-pichardo': return '¡Suscripción confirmada — Dr. Pichardo!'
    default: return '¡Bienvenido al ecosistema MaalCa!'
  }
}

function buildWelcomeEmail(source: string): string {
  const greeting = sourceGreeting(source)

  return renderCardEmail({
    bodyHtml: `
      <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">${greeting.title}</h2>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">${greeting.body}</p>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">
        Si tienes preguntas, responde a este email — estamos aquí.
      </p>
    `,
    footerText: `Recibes este email porque te suscribiste en <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.<br/>Puedes cancelar tu suscripción en cualquier momento.`,
  })
}

/**
 * Send welcome email to new business owner after onboarding.
 */
export async function sendOnboardingWelcome(
  email: string,
  businessName: string,
  slug: string,
): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped onboarding welcome — RESEND_API_KEY not set');
    return false;
  }

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: `¡${businessName} está en línea! 🚀`,
      html: buildOnboardingWelcomeEmail(businessName, slug),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Onboarding welcome failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Notify MaalCa team of a new space creation.
 */
export async function notifyNewSpace(
  userEmail: string,
  businessName: string,
  slug: string,
  businessType: string,
): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped new space notification — RESEND_API_KEY not set');
    return false;
  }

  const teamEmail = process.env.MAALCA_TEAM_EMAIL || 'alejandropichardo85@gmail.com';

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: teamEmail,
      subject: `🆕 Nuevo espacio: ${businessName} (${businessType})`,
      html: buildNewSpaceNotificationEmail(userEmail, businessName, slug, businessType),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] New space notification failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

function buildOnboardingWelcomeEmail(businessName: string, slug: string): string {
  const publicUrl = `https://maalca.com/${slug}`;
  const dashboardUrl = `https://maalca.com/space/${slug}`;

  return renderCardEmail({
    bodyHtml: `
      <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">¡${businessName} está en línea! 🚀</h2>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">
        Tu espacio ya está creado y visible para tus clientes. Aquí están tus links:
      </p>
      ${emailCtaButton('Ver mi página →', publicUrl)}
      <p style="color: #525252; line-height: 1.6; font-size: 14px;">
        <strong>Tu página pública:</strong> <a href="${publicUrl}" style="color: ${MAALCA_BRAND_COLOR};">${publicUrl}</a><br/>
        <strong>Tu dashboard:</strong> <a href="${dashboardUrl}" style="color: ${MAALCA_BRAND_COLOR};">${dashboardUrl}</a>
      </p>
      <p style="color: #525252; line-height: 1.6; font-size: 14px;">
        Próximos pasos: agrega tus productos, conecta WhatsApp y comparte tu link.
      </p>
    `,
    footerText: `Recibes este email porque creaste tu espacio en <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.`,
  });
}

function buildNewSpaceNotificationEmail(
  userEmail: string, businessName: string, slug: string, businessType: string
): string {
  return `
    <div style="font-family: -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
      <h2>🆕 Nuevo espacio creado</h2>
      <table style="border-collapse: collapse; width: 100%;">
        <tr><td style="padding: 8px; font-weight: bold;">Negocio:</td><td style="padding: 8px;">${businessName}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Tipo:</td><td style="padding: 8px;">${businessType}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Email:</td><td style="padding: 8px;">${userEmail}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Slug:</td><td style="padding: 8px;">${slug}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Página:</td><td style="padding: 8px;"><a href="https://maalca.com/${slug}">https://maalca.com/${slug}</a></td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Dashboard:</td><td style="padding: 8px;"><a href="https://maalca.com/space/${slug}">https://maalca.com/space/${slug}</a></td></tr>
      </table>
    </div>
  `;
}

/**
 * Aviso de invitación al equipo — disparado por POST /api/space/{slug}/team cuando el dueño
 * invita a alguien (ver route.ts). No es crítico para el flujo (el invite-claim funciona
 * igual sin esto, por email verificado en el próximo login) — es solo para que la persona
 * se entere sin que el dueño tenga que avisarle a mano.
 */
export async function sendTeamInviteEmail(params: {
  inviteeEmail: string;
  businessName: string;
  slug: string;
  role: string;
  /** Perfil de acceso (driver, cashier, warehouse, accounting); null si solo tiene rol. */
  profile?: string | null;
  inviterEmail: string | null;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped team invite — RESEND_API_KEY not set');
    return false;
  }

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: params.inviteeEmail,
      subject: `Te invitaron a ${params.businessName} en MaalCa`,
      html: buildTeamInviteEmail(params),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Team invite email failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

const ROLE_LABELS_ES: Record<string, string> = { Owner: 'Dueño', Manager: 'Gerente', Staff: 'Empleado' };

// Qué va a ver la persona al entrar, según su acceso. Texto general: sirve para cualquier tipo de negocio.
const PROFILE_INVITE_ES: Record<string, { label: string; sees: string }> = {
  driver: { label: 'Chofer', sees: 'tus rutas de reparto del día: paradas, direcciones, entregas y cobros' },
  cashier: { label: 'Cajero', sees: 'el punto de venta, los pedidos, los clientes, las facturas y los cobros' },
  warehouse: { label: 'Almacén', sees: 'el inventario' },
  accounting: { label: 'Contabilidad', sees: 'las facturas, los contratos y cobros y los gastos' },
};

function buildTeamInviteEmail(params: {
  businessName: string;
  slug: string;
  role: string;
  profile?: string | null;
  inviterEmail: string | null;
}): string {
  const profileInfo = params.profile ? PROFILE_INVITE_ES[params.profile] : undefined;
  const accessLabel = profileInfo?.label ?? ROLE_LABELS_ES[params.role] ?? params.role;
  const loginUrl = `https://maalca.com/login`;
  const inviterLine = params.inviterEmail
    ? `<strong>${params.inviterEmail}</strong> te dio acceso`
    : 'Te dieron acceso';
  const seesLine = profileInfo
    ? `Al entrar verás ${profileInfo.sees}.`
    : params.role === 'Owner'
      ? 'Tendrás acceso a todo el negocio.'
      : 'Al entrar verás las partes del negocio que te correspondan.';

  return renderCardEmail({
    bodyHtml: `
      <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">Te invitaron a ${params.businessName} 🤝</h2>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">
        ${inviterLine} a <strong>${params.businessName}</strong> en MaalCa como <strong>${accessLabel}</strong>. ${seesLine}
      </p>
      ${emailCtaButton('Entrar a MaalCa →', loginUrl)}
      <p style="color: #525252; line-height: 1.6; font-size: 14px;">
        Entra con este mismo correo (si aún no tienes cuenta, créala con él) y el negocio aparecerá solo. Si no esperabas esta invitación, puedes ignorar este mensaje.
      </p>
    `,
    footerText: `Recibes este correo porque alguien te dio acceso a un negocio en <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.`,
  });
}

const PLATFORM_ROLE_LABELS_ES: Record<string, string> = { Owner: 'Dueño', Support: 'Soporte' };

/**
 * Aviso de invitación al equipo INTERNO de plataforma (/ops/equipo) — distinto de
 * sendTeamInviteEmail, que es para el equipo por-afiliado (/space/{slug}/equipo). Este nunca
 * se había disparado: POST /api/ops/team solo guardaba el registro en el backend y no
 * mandaba ningún correo — por eso las invitaciones desde /ops/equipo no llegaban aunque las
 * de /space/{slug}/equipo sí (esas sí llaman a sendTeamInviteEmail desde hace tiempo).
 */
export async function sendPlatformTeamInviteEmail(params: {
  inviteeEmail: string;
  role: string;
  inviterEmail: string | null;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped platform team invite — RESEND_API_KEY not set');
    return false;
  }

  const roleLabel = PLATFORM_ROLE_LABELS_ES[params.role] ?? params.role;
  const loginUrl = 'https://maalca.com/login';
  const inviterLine = params.inviterEmail
    ? `<strong>${params.inviterEmail}</strong> te invitó`
    : 'Te invitaron';

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: params.inviteeEmail,
      subject: 'Te invitaron al equipo interno de MaalCa',
      html: renderCardEmail({
        bodyHtml: `
          <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">Te invitaron al equipo de MaalCa 🤝</h2>
          <p style="color: #525252; line-height: 1.6; font-size: 15px;">
            ${inviterLine} a formar parte del equipo interno de MaalCa, con acceso de <strong>${roleLabel}</strong> al panel de operaciones.
          </p>
          ${emailCtaButton('Iniciar sesión →', loginUrl)}
          <p style="color: #525252; line-height: 1.6; font-size: 14px;">
            Entra con este mismo correo (creando una cuenta si aún no tienes una) y tendrás acceso automáticamente a /ops.
          </p>
        `,
        footerText: `Recibes este correo porque alguien te invitó al equipo interno en <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.`,
      }),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Platform team invite email failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export interface OrderEmailItem {
  name: string;
  price: number;
  qty: number;
}

/**
 * Confirmación de pago al cliente — disparada por maalca-api cuando un Order pasa a Paid
 * (ver OrderService.ConfirmCheckoutAsync). El afiliado es el merchant of record (direct
 * charge de Stripe Connect); este correo solo confirma que el pedido quedó registrado.
 */
export async function sendOrderConfirmationEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  slug: string;
  orderId: string;
  items: OrderEmailItem[];
  total: number;
  currency: string;
  brand?: EmailBrand;
  /** Enlace de seguimiento /t/{token}: el único correo del pedido lo lleva. */
  trackUrl?: string | null;
  /** 'received' = pedido para pagar en el local (aún no confirmado por el negocio). */
  kind?: 'confirmed' | 'received';
  /** Idioma del negocio (Affiliate.Language); default 'es'. */
  language?: 'es' | 'en';
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped order confirmation — RESEND_API_KEY not set');
    return false;
  }

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: params.language === 'en'
        ? (params.kind === 'received' ? `We got your order — ${params.businessName}` : `Order confirmed — ${params.businessName}`)
        : (params.kind === 'received' ? `Recibimos tu pedido — ${params.businessName}` : `Pedido confirmado — ${params.businessName}`),
      html: buildOrderStatusEmail({ ...params, kind: params.kind ?? 'confirmed' }),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Order confirmation failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Aviso de "pedido listo" al cliente — disparado cuando el afiliado marca un Order como
 * Fulfilled desde el panel admin (ver OrderService.UpdateStatusAsync).
 */
export async function sendOrderFulfilledEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  slug: string;
  orderId: string;
  items: OrderEmailItem[];
  total: number;
  currency: string;
  brand?: EmailBrand;
  language?: 'es' | 'en';
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped order fulfilled notice — RESEND_API_KEY not set');
    return false;
  }

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: params.language === 'en' ? `Your order is ready — ${params.businessName}` : `Tu pedido está listo — ${params.businessName}`,
      html: buildOrderStatusEmail({ ...params, kind: 'fulfilled' }),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Order fulfilled notice failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

function buildOrderStatusEmail(params: {
  kind: 'confirmed' | 'fulfilled' | 'received';
  language?: 'es' | 'en';
  trackUrl?: string | null;
  customerName: string | null;
  businessName: string;
  orderId: string;
  items: OrderEmailItem[];
  total: number;
  currency: string;
  brand?: EmailBrand;
}): string {
  const en = params.language === 'en';
  const greeting = params.customerName
    ? (en ? `Hi, ${params.customerName}!` : `¡Hola, ${params.customerName}!`)
    : (en ? 'Hi!' : '¡Hola!');
  const title =
    params.kind === 'confirmed'
      ? (en ? `Your order at ${params.businessName} is confirmed ✅` : `Tu pedido en ${params.businessName} fue confirmado ✅`)
      : params.kind === 'received'
        ? (en ? `We got your order at ${params.businessName} 🛍️` : `Recibimos tu pedido en ${params.businessName} 🛍️`)
        : (en ? `Your order at ${params.businessName} is ready 🎉` : `Tu pedido en ${params.businessName} está listo 🎉`);
  const body =
    params.kind === 'confirmed'
      ? (en ? 'We received your payment and your order is being prepared.' : 'Recibimos tu pago y tu pedido ya está en proceso.')
      : params.kind === 'received'
        ? (en ? 'The business received your order. You pay when you pick it up.' : 'El negocio recibió tu pedido. Pagas al recogerlo.')
        : (en ? 'Your order is ready. If you have any questions, reply to this email or contact the business directly.' : 'Tu pedido ya está listo. Si tienes dudas, responde a este correo o contacta directamente al negocio.');
  const trackBlock = params.trackUrl
    ? `${emailCtaButton(en ? 'Track my order →' : 'Seguir mi pedido →', params.trackUrl)}
      <p style="color: #737373; font-size: 13px; line-height: 1.5;">${en ? 'Use that link to see your order status and estimated time — we will not send more emails about this order.' : 'Desde ese enlace ves en qué paso va y la hora estimada — no te enviaremos más correos por este pedido.'}</p>`
    : '';

  const itemRows = params.items
    .map(
      (i) => `
        <tr>
          <td style="padding: 8px 0; color: #525252; font-size: 14px;">${i.qty}× ${i.name}</td>
          <td style="padding: 8px 0; color: #525252; font-size: 14px; text-align: right;">${params.currency} ${(i.price * i.qty).toFixed(2)}</td>
        </tr>`,
    )
    .join('');

  return renderCardEmail({
    brand: params.brand,
    bodyHtml: `
      <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">${title}</h2>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">${greeting} ${body}</p>
      ${trackBlock}
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0; border-top: 1px solid #e5e5e5; border-bottom: 1px solid #e5e5e5;">
        ${itemRows}
        <tr>
          <td style="padding: 12px 0 0; font-weight: 600; color: #1a1a1a; font-size: 15px;">Total</td>
          <td style="padding: 12px 0 0; font-weight: 600; color: #1a1a1a; font-size: 15px; text-align: right;">${params.currency} ${params.total.toFixed(2)}</td>
        </tr>
      </table>
      <p style="color: #a3a3a3; font-size: 12px; margin: 0;">${en ? 'Order' : 'Pedido'} #${params.orderId.slice(0, 8).toUpperCase()}</p>
    `,
    footerText: params.brand
      ? (en ? `You are receiving this email because you placed an order at ${params.businessName}.` : `Recibes este correo porque hiciste un pedido en ${params.businessName}.`)
      : (en ? `You are receiving this email because you placed an order through <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.` : `Recibes este correo porque hiciste un pedido a través de <a href="https://maalca.com" style="color: ${MAALCA_BRAND_COLOR};">maalca.com</a>.`),
  });
}

/**
 * Confirmación simple de cita — disparada por POST /api/space/{slug}/agenda cuando el
 * cliente tiene email guardado. A propósito NO usa el template ilustrado de bienvenida/pedido
 * (el dueño pidió algo liviano, sin diseño pesado) — es solo texto con los datos clave.
 */
export async function sendAppointmentConfirmationEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  serviceName: string;
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
  staffName?: string | null;
  // Tarea #247 — link a /cita/{token} (self-service, sin login). Opcional para no romper al
  // llamador existente (POST /api/space/{slug}/agenda) hasta que también lo pase.
  manageUrl?: string | null;
  // Tarea #405/#408 — solo viene cuando la cita quedó marcada IsVirtual=true (ver
  // Service.Modality/Appointment.IsVirtual). El link fijo de Zoom del negocio.
  zoomLink?: string | null;
  // Invitación de calendario (.ics adjunto + botón de Google Calendar). Los tres son opcionales:
  // si el llamador no los pasa, el correo sale igual pero sin invitación — nunca se bloquea el
  // envío por esto. durationMinutes llega null cuando el dueño no fijó duración del servicio
  // (Service.DurationMinutes es nullable a propósito) y cae al default del helper.
  token?: string | null;
  durationMinutes?: number | null;
  timezone?: string | null;
  // SEQUENCE del .ics, calculado por el API (AppointmentSchedule.RevisionStamp). Con el mismo
  // UID, un número mayor actualiza el evento en el calendario del cliente; sin él, reagendar
  // dejaría la hora vieja agendada.
  sequence?: number | null;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped appointment confirmation — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';
  const dateFmt = new Date(`${params.date}T00:00:00`).toLocaleDateString('es-DO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const staffLine = params.staffName ? `<br/>Con: ${params.staffName}` : '';
  const footer = params.manageUrl
    ? `
        <div style="text-align: center; margin: 20px 0;">
          <a href="${params.manageUrl}" style="display: inline-block; background: ${safeBrandColor(params.brand?.color)}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Gestiona tu cita</a>
        </div>
        <p style="font-size: 13px; color: #737373;">Desde ese link puedes confirmar, reagendar o cancelar sin llamar al negocio.</p>
      `
    : `<p style="font-size: 13px; color: #737373;">Si necesitas cambiarla o cancelarla, contacta directamente al negocio.</p>`;

  // Invitación de calendario: el .ics va adjunto y el botón abre Google Calendar. Se mandan los
  // dos porque ningún cliente de correo cubre a todos — en Gmail móvil el adjunto se pierde, y
  // en Apple Mail el .ics se guarda con un toque. Si la fecha no se pudo resolver, los helpers
  // devuelven null y el correo sale sin invitación.
  const invite = {
    uid: params.token ?? null,
    title: `${params.serviceName} — ${params.businessName}`,
    date: params.date,
    time: params.time,
    durationMinutes: params.durationMinutes ?? null,
    timezone: params.timezone ?? null,
    description: params.manageUrl
      ? `Confirma, reagenda o cancela: ${params.manageUrl}`
      : null,
    location: params.zoomLink ?? null,
    url: params.manageUrl ?? null,
    sequence: params.sequence ?? 0,
  };
  const ics = buildAppointmentIcs(invite);
  const gcalUrl = googleCalendarUrl(invite);
  const calendarButton = gcalUrl
    ? `<div style="text-align: center; margin: 16px 0;"><a href="${gcalUrl}" style="display: inline-block; border: 1px solid #d4d4d4; color: #1a1a1a; text-decoration: none; font-size: 13px; font-weight: 600; padding: 9px 18px; border-radius: 8px;">📅 Añadir a mi calendario</a></div>`
    : '';

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `Cita confirmada — ${params.businessName}`,
      ...(ics
        ? {
            attachments: [
              {
                filename: 'cita.ics',
                content: Buffer.from(ics, 'utf-8').toString('base64'),
                contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
              },
            ],
          }
        : {}),
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;">Tu cita en <strong>${params.businessName}</strong> quedó confirmada:</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>${params.serviceName}</strong><br/>
          ${dateFmt} · ${params.time}${staffLine}
        </p>
        ${params.zoomLink ? `<div style="text-align: center; margin: 16px 0;"><a href="${params.zoomLink}" style="display: inline-block; background: #1a1a1a; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">💻 Unirme a la reunión</a></div>` : ''}
        ${calendarButton}
        ${footer}
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Appointment confirmation failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/** Task #193 — recordatorio automático, enviado por el cron /api/cron/appointment-reminders
 *  unas horas antes de la cita. Mismo diseño de correo que sendAppointmentConfirmationEmail
 *  a propósito, para que el cliente reconozca el formato. */
export async function sendAppointmentReminderEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  serviceName: string;
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
  staffName?: string | null;
  // Tarea #247 — mismo link que la confirmación, para que el recordatorio también deje
  // reagendar/cancelar sin tener que llamar al negocio.
  manageUrl?: string | null;
  // Cita virtual: el recordatorio es el correo que mas se abre antes de la hora, asi que lleva el
  // boton para entrar a la reunion (antes solo lo traia la confirmacion).
  meetingUrl?: string | null;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped appointment reminder — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';
  const dateFmt = new Date(`${params.date}T00:00:00`).toLocaleDateString('es-DO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const staffLine = params.staffName ? `<br/>Con: ${params.staffName}` : '';
  const meeting = params.meetingUrl
    ? `<div style="text-align: center; margin: 16px 0;"><a href="${params.meetingUrl}" style="display: inline-block; background: #1a1a1a; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">💻 Unirme a la reunión</a></div>`
    : '';
  const footer = params.manageUrl
    ? `
        <div style="text-align: center; margin: 20px 0;">
          <a href="${params.manageUrl}" style="display: inline-block; background: ${safeBrandColor(params.brand?.color)}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Gestiona tu cita</a>
        </div>
        <p style="font-size: 13px; color: #737373;">¿No puedes venir? Reagenda o cancela desde ese link.</p>
      `
    : `<p style="font-size: 13px; color: #737373;">Si necesitas cambiarla o cancelarla, contacta directamente al negocio.</p>`;

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `Recordatorio: tu cita hoy en ${params.businessName}`,
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;">Recordatorio de tu cita en <strong>${params.businessName}</strong>:</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>${params.serviceName}</strong><br/>
          ${dateFmt} · ${params.time}${staffLine}
        </p>
        ${meeting}
        ${footer}
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Appointment reminder failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Formulario de contacto general (home + /contacto) — hasta ahora `useContactForm.ts` solo
 * simulaba el envío con localStorage, no llegaba a ningún lado. Esto es lo que realmente
 * manda el mensaje: notifica a hello@maalca.com y confirma por correo a quien escribió.
 */
export async function sendContactFormEmail(params: {
  name: string;
  email: string;
  company?: string | null;
  project?: string | null;
  message: string;
}): Promise<{ notified: boolean; confirmed: boolean }> {
  const NOTIFY_EMAIL = process.env.CONTACT_NOTIFY_EMAIL || 'hello@maalca.com';

  if (!resend) {
    console.log('[Resend] Skipped contact form — RESEND_API_KEY not set');
    return { notified: false, confirmed: false };
  }

  let notified = false;
  let confirmed = false;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: NOTIFY_EMAIL,
      replyTo: params.email,
      subject: `Nuevo mensaje de contacto — ${params.name}`,
      html: renderPlainEmail(`
        <h2 style="font-size: 18px;">Nuevo mensaje desde maalca.com</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 6px 8px; font-weight: bold; width: 120px;">Nombre:</td><td style="padding: 6px 8px;">${params.name}</td></tr>
          <tr><td style="padding: 6px 8px; font-weight: bold;">Correo:</td><td style="padding: 6px 8px;">${params.email}</td></tr>
          ${params.company ? `<tr><td style="padding: 6px 8px; font-weight: bold;">Negocio:</td><td style="padding: 6px 8px;">${params.company}</td></tr>` : ''}
          ${params.project ? `<tr><td style="padding: 6px 8px; font-weight: bold;">Tipo:</td><td style="padding: 6px 8px;">${params.project}</td></tr>` : ''}
        </table>
        <p style="font-size: 14px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px; margin-top: 16px; white-space: pre-line;">${params.message}</p>
      `),
    });
    notified = true;
  } catch (err: unknown) {
    console.error('[Resend] Contact notify email failed:', err instanceof Error ? err.message : String(err));
  }

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: params.email,
      subject: 'Recibimos tu mensaje — MaalCa',
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">Hola ${params.name},</p>
        <p style="font-size: 15px; line-height: 1.6;">Recibimos tu mensaje y te respondemos pronto, normalmente en menos de 24 horas.</p>
        <p style="font-size: 13px; color: #737373;">Si necesitas algo urgente, responde directamente a este correo.</p>
      `),
    });
    confirmed = true;
  } catch (err: unknown) {
    console.error('[Resend] Contact confirmation email failed:', err instanceof Error ? err.message : String(err));
  }

  return { notified, confirmed };
}

function sourceGreeting(source: string): { title: string; body: string } {
  switch (source) {
    case 'ciriwhispers':
      return {
        title: '¡Bienvenido a CiriWhispers!',
        body: 'Gracias por suscribirte a las cartas. Recibirás nuevas reflexiones y contenido literario directamente en tu correo — como secretos susurrados entre amigos de alma.',
      }
    case 'editorial':
      return {
        title: '¡Bienvenido a Duende Ediciones!',
        body: 'Gracias por unirte. Recibirás nuestros artículos más profundos sobre filosofía, cultura y sociedad contemporánea directamente en tu correo.',
      }
    case 'properties':
      return {
        title: '¡Bienvenido a MaalCa Properties!',
        body: 'Gracias por suscribirte. Te enviaremos las mejores oportunidades inmobiliarias en República Dominicana según tus preferencias.',
      }
    case 'dr-pichardo':
      return {
        title: '¡Suscripción confirmada!',
        body: 'Gracias por suscribirte a las actualizaciones del Dr. Pichardo. Recibirás información sobre operativos de salud y consejos médicos.',
      }
    default:
      return {
        title: '¡Bienvenido al ecosistema MaalCa!',
        body: 'Gracias por suscribirte. Te mantendremos al día con lo último de nuestros proyectos creativos y empresariales.',
      }
  }
}

/**
 * Link de cobro real (Stripe Checkout) para una factura — disparado por maalca-api cuando el
 * negocio genera el link desde el dashboard (ver InvoiceService.CreateInvoiceCheckoutAsync).
 * "Marcar pagada" manual (cash/transferencia/Zelle) no pasa por acá, sigue siendo un flujo
 * aparte sin email automático.
 */
export async function sendInvoicePaymentLinkEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  invoiceNumber: string;
  total: number;
  currency: string;
  paymentLink: string;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped invoice payment link — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `Factura ${params.invoiceNumber} — ${params.businessName}`,
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;"><strong>${params.businessName}</strong> te envió una factura por cobrar:</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>Factura ${params.invoiceNumber}</strong><br/>
          Total: ${params.currency} ${params.total.toFixed(2)}
        </p>
        <div style="text-align: center; margin: 20px 0;">
          <a href="${params.paymentLink}" style="display: inline-block; background: ${safeBrandColor(params.brand?.color)}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Pagar ahora</a>
        </div>
        <p style="font-size: 13px; color: #737373;">Pago seguro procesado por Stripe.</p>
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Invoice payment link failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Propuesta de servicio enviada al cliente (task #194 + fix posterior) — antes "Enviar" solo
 * marcaba el estado y el dueño tenía que copiar/mandar el link a mano; ahora, si el cliente
 * dejó su correo, le llega este email directo con el link de aceptación.
 */
export async function sendProposalEmail(params: {
  customerEmail: string;
  customerName: string | null;
  /** Persona a saludar (contacto de la empresa); si falta, customerName. */
  greetingName?: string | null;
  businessName: string;
  /** País e idioma del negocio: moneda ("US$" fuera de EE. UU.) e idioma del correo. */
  businessCountry?: string | null;
  businessLanguage?: string | null;
  title: string;
  description: string | null;
  amount: number;
  currency: string;
  expiresAt: string | null;
  proposalLink: string;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped proposal email — RESEND_API_KEY not set');
    return false;
  }

  const en = params.businessLanguage === 'en';
  const who = params.greetingName?.trim() || params.customerName?.trim() || '';
  const greeting = who ? `${en ? 'Hi' : 'Hola'}, ${escapeHtml(who)}` : en ? 'Hi' : 'Hola';
  const business = escapeHtml(params.businessName);
  const money = formatMoney(params.amount, params.currency, en ? 'en' : 'es', params.businessCountry ?? null);
  const expiresLine = params.expiresAt
    ? `<p style="font-size: 13px; color: #737373;">${en ? 'Valid until' : 'Válida hasta el'} ${new Date(params.expiresAt).toLocaleDateString(en ? 'en-US' : 'es-DO', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>`
    : '';

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: en ? `Proposal: ${params.title} — ${params.businessName}` : `Propuesta: ${params.title} — ${params.businessName}`,
      html: renderPlainEmail(`
          <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
          <p style="font-size: 15px; line-height: 1.6;"><strong>${business}</strong> ${en ? 'sent you a proposal:' : 'te envió una propuesta:'}</p>
          <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
            <strong>${escapeHtml(params.title)}</strong><br/>
            ${params.description ? `${escapeHtml(params.description)}<br/>` : ''}
            ${en ? 'Amount' : 'Monto'}: ${money}
          </p>
          <div style="text-align: center; margin: 20px 0;">
            <a href="${params.proposalLink}" style="display: inline-block; background: ${safeBrandColor(params.brand?.color)}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">${en ? 'View and accept' : 'Ver y aceptar'}</a>
          </div>
          ${expiresLine}
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Proposal email failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Aviso al NEGOCIO (no al cliente) de que su propuesta fue aceptada/firmada (tarea #338) —
 * disparado desde ProposalService.AcceptPublicProposalAsync, solo si el afiliado tiene
 * ContactEmail configurado. Antes de esto el dueño solo se enteraba entrando al dashboard.
 */
export async function sendProposalAcceptedEmail(params: {
  businessEmail: string;
  businessName: string;
  title: string;
  amount: number;
  currency: string;
  acceptedByName: string | null;
  acceptedAt: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped proposal-accepted email — RESEND_API_KEY not set');
    return false;
  }

  const acceptedDate = params.acceptedAt
    ? new Date(params.acceptedAt).toLocaleString('es-DO', { dateStyle: 'long', timeStyle: 'short' })
    : '';
  const contactLine = [
    params.customerEmail ? `Correo: ${params.customerEmail}` : null,
    params.customerPhone ? `Teléfono: ${params.customerPhone}` : null,
  ].filter(Boolean).join(' · ');

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: params.businessEmail,
      subject: `✅ Propuesta aceptada: ${params.title}`,
      html: renderPlainEmail(`
          <p style="font-size: 15px; line-height: 1.6;">Hola,</p>
          <p style="font-size: 15px; line-height: 1.6;">Tu cliente aceptó la propuesta <strong>${params.title}</strong> por <strong>${params.currency} ${params.amount.toFixed(2)}</strong>.</p>
          <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
            Firmado por: <strong>${params.acceptedByName ?? 'N/A'}</strong>${acceptedDate ? `<br/>Fecha: ${acceptedDate}` : ''}${contactLine ? `<br/>${contactLine}` : ''}
          </p>
          <p style="font-size: 13px; color: #737373;">Entra a tu panel de Propuestas en MaalCa para ver el detalle y dar seguimiento.</p>
      `),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Proposal-accepted email failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Recibo de pago (tarea #4 del backlog de documentos/correos, ver
 * docs/audits/business-type-flows-audit.md, 2026-09-29) — dispara desde
 * InvoiceService.UpdateInvoiceAsync (maalca-api) cuando "Marcar pagada" pasa una factura a
 * Paid manualmente (cash/transferencia/Zelle). No se dispara en pagos por Stripe Checkout —
 * esos ya traen su propio recibo automático de Stripe si el negocio lo tiene activado; mandar
 * otro acá sería duplicar.
 */
export async function sendInvoiceReceiptEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  invoiceNumber: string;
  total: number;
  currency: string;
  paidDate: string | null;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped invoice receipt — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';
  const paidDateLine = params.paidDate
    ? new Date(params.paidDate).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })
    : new Date().toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' });

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `Recibo de pago — Factura ${params.invoiceNumber} (${params.businessName})`,
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;">Confirmamos tu pago a <strong>${params.businessName}</strong>:</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>Factura ${params.invoiceNumber}</strong><br/>
          Total pagado: ${params.currency} ${params.total.toFixed(2)}<br/>
          Fecha de pago: ${paidDateLine}
        </p>
        <p style="font-size: 13px; color: #737373;">Este correo es tu comprobante de pago. Consérvalo para tus registros.</p>
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Invoice receipt failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Recordatorio de propuesta sin firmar (tarea #4 del backlog) — corre vía Vercel Cron
 * (/api/cron/proposal-reminders), pide a maalca-api las propuestas "Sent" hace varios días que
 * siguen sin firmar (Proposal.ReminderSentAt == null), manda este correo una sola vez, y marca
 * cada una como recordada para no repetir. Antes de esto una propuesta enviada y olvidada se
 * quedaba así para siempre — nadie le daba seguimiento al cliente.
 */
export async function sendProposalReminderEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  title: string;
  amount: number;
  currency: string;
  expiresAt: string | null;
  proposalLink: string;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped proposal reminder — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';
  const expiresLine = params.expiresAt
    ? `<p style="font-size: 13px; color: #737373;">Válida hasta el ${new Date(params.expiresAt).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.</p>`
    : '';

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `Recordatorio: propuesta pendiente — ${params.businessName}`,
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;">Sigue pendiente la propuesta que te envió <strong>${params.businessName}</strong>:</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>${params.title}</strong><br/>
          Monto: ${params.currency} ${params.amount.toFixed(2)}
        </p>
        <div style="text-align: center; margin: 20px 0;">
          <a href="${params.proposalLink}" style="display: inline-block; background: ${safeBrandColor(params.brand?.color)}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Ver y aceptar propuesta</a>
        </div>
        ${expiresLine}
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Proposal reminder failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Recordatorio de factura por vencer/vencida (tarea #4 del backlog) — corre vía Vercel Cron
 * (/api/cron/invoice-due-reminders), pide a maalca-api las facturas Pending/Overdue con
 * vencimiento próximo o ya pasado (Invoice.ReminderSentAt == null), manda este correo una sola
 * vez. A propósito sin botón de pago: generar un link de cobro real requiere Stripe conectado
 * por el negocio (no todos lo tienen — muchos cobran cash/transferencia), así que el recordatorio
 * es informativo y remite al cliente a contactar al negocio directamente.
 */
export async function sendInvoiceDueReminderEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  invoiceNumber: string;
  total: number;
  currency: string;
  dueDate: string | null;
  isOverdue: boolean;
  brand?: EmailBrand;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped invoice due reminder — RESEND_API_KEY not set');
    return false;
  }

  const greeting = params.customerName ? `Hola, ${params.customerName}` : 'Hola';
  const dueDateLine = params.dueDate
    ? new Date(params.dueDate).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : null;
  const statusLine = params.isOverdue
    ? `<p style="font-size: 15px; line-height: 1.6; color: #B42828; font-weight: 600;">Esta factura está vencida.</p>`
    : `<p style="font-size: 15px; line-height: 1.6;">Esta factura vence pronto.</p>`;

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: `${params.isOverdue ? 'Factura vencida' : 'Recordatorio de pago'} — ${params.invoiceNumber} (${params.businessName})`,
      html: renderPlainEmail(`
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        ${statusLine}
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>Factura ${params.invoiceNumber}</strong> — <strong>${params.businessName}</strong><br/>
          Total: ${params.currency} ${params.total.toFixed(2)}${dueDateLine ? `<br/>Vencimiento: ${dueDateLine}` : ''}
        </p>
        <p style="font-size: 13px; color: #737373;">Contacta a ${params.businessName} para coordinar el pago.</p>
      `, params.brand),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Invoice due reminder failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Digest semanal a afiliados (tarea #4 del backlog, cierre) — corre vía Vercel Cron
 * (/api/cron/affiliate-digest, lunes), pide a maalca-api el resumen de la semana anterior por
 * afiliado y manda este correo. A propósito usa la tarjeta ilustrada (renderCardEmail), no el
 * wrapper liviano -- es un resumen para leer con calma, no una notificación transaccional.
 */
export async function sendAffiliateDigestEmail(params: {
  businessEmail: string;
  businessName: string;
  slug: string | null;
  currency: string;
  revenueThisWeek: number;
  invoicesPaidCount: number;
  proposalsSentCount: number;
  proposalsAcceptedCount: number;
  newCustomersCount: number;
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped affiliate digest — RESEND_API_KEY not set');
    return false;
  }

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '');
  const dashboardUrl = params.slug ? `${origin}/space/${params.slug}` : origin;

  const hasActivity =
    params.revenueThisWeek > 0 ||
    params.proposalsSentCount > 0 ||
    params.proposalsAcceptedCount > 0 ||
    params.newCustomersCount > 0;

  const summaryRow = (label: string, value: string) => `
    <tr>
      <td style="padding: 8px 0; font-size: 14px; color: #5a5a5a;">${label}</td>
      <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 600; text-align: right;">${value}</td>
    </tr>
  `;

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">Tu semana en ${params.businessName}</h2>
    <p style="font-size: 13px; color: #a3a3a3; margin: 0 0 20px 0;">Resumen de los últimos 7 días</p>
    ${
      hasActivity
        ? `<table style="width: 100%; border-collapse: collapse;">
            ${summaryRow('Ingresos cobrados', `${params.currency} ${params.revenueThisWeek.toFixed(2)}`)}
            ${summaryRow('Facturas pagadas', String(params.invoicesPaidCount))}
            ${summaryRow('Propuestas enviadas', String(params.proposalsSentCount))}
            ${summaryRow('Propuestas aceptadas', String(params.proposalsAcceptedCount))}
            ${summaryRow('Clientes nuevos', String(params.newCustomersCount))}
          </table>`
        : `<p style="font-size: 14px; line-height: 1.6; color: #5a5a5a;">No hubo actividad registrada esta semana (sin facturas pagadas, propuestas ni clientes nuevos).</p>`
    }
    ${emailCtaButton('Ver mi panel →', dashboardUrl)}
  `;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: params.businessEmail,
      subject: `Tu semana en ${params.businessName}`,
      html: renderCardEmail({
        bodyHtml,
        footerText: 'Recibes este resumen semanal porque tienes un negocio activo en MaalCa.',
      }),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Affiliate digest failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Reserva de mesa recién pedida desde la página pública (status "Requested"). Manda dos correos
 * independientes, cada uno best-effort: (1) aviso al restaurante (Affiliate.ContactEmail) con los
 * datos del comensal y botón al panel de reservas, (2) acuse de recibo al comensal si dejó correo
 * — dejando claro que está PENDIENTE de confirmación, no confirmada. Todo texto que viene del
 * comensal se escapa antes de entrar al HTML.
 */
export async function sendReservationRequestedEmail(params: {
  businessName: string
  businessEmail?: string | null
  /** A quién va el aviso al dueño (su correo de avisos). Ausente = businessEmail, como antes. */
  ownerEmail?: string | null
  slug?: string | null
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  date: string // YYYY-MM-DD
  time: string // HH:mm
  partySize: number
  notes?: string | null
  brand?: EmailBrand
  language?: 'es' | 'en'
}): Promise<{ businessSent: boolean; customerSent: boolean }> {
  const result = { businessSent: false, customerSent: false }
  if (!resend) {
    console.log('[Resend] Skipped reservation emails — RESEND_API_KEY not set')
    return result
  }

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '')
  const reservationsUrl = params.slug ? `${origin}/space/${params.slug}/reservations` : origin

  const en = params.language === 'en'
  const when = (() => {
    const d = new Date(`${params.date}T00:00:00Z`)
    if (Number.isNaN(d.getTime())) return params.date
    const label = d.toLocaleDateString(en ? 'en-US' : 'es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    return `${label} · ${params.time}`
  })()

  const row = (label: string, value: string) => `
    <tr>
      <td style="padding: 6px 8px 6px 0; font-size: 14px; color: #5a5a5a; vertical-align: top; white-space: nowrap;">${label}</td>
      <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 600; text-align: right; vertical-align: top; word-break: break-all;">${value}</td>
    </tr>
  `

  const name = escapeHtml(params.customerName)
  const business = escapeHtml(params.businessName)

  const ownerTo = params.ownerEmail || params.businessEmail
  if (ownerTo) {
    const bodyHtml = `
      <h2 style="font-size: 18px; margin: 0 0 4px 0;">${en ? 'New pending reservation' : 'Nueva reserva pendiente'}</h2>
      <p style="font-size: 13px; color: #a3a3a3; margin: 0 0 20px 0;">${en ? 'It came in from your public page. Confirm or cancel it from your dashboard.' : 'Entró desde tu página pública. Confírmala o cancélala desde tu panel.'}</p>
      <table style="width: 100%; border-collapse: collapse;">
        ${row(en ? 'When' : 'Cuándo', escapeHtml(when))}
        ${row(en ? 'Guests' : 'Personas', String(params.partySize))}
        ${row(en ? 'Name' : 'Nombre', name)}
        ${row(en ? 'Phone' : 'Teléfono', escapeHtml(params.customerPhone))}
        ${params.customerEmail ? row(en ? 'Email' : 'Correo', escapeHtml(params.customerEmail)) : ''}
      </table>
      ${params.notes ? `<p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 16px 0 0 0;"><strong>${en ? 'Note' : 'Nota'}:</strong> ${escapeHtml(params.notes)}</p>` : ''}
      ${emailCtaButton(en ? 'View reservations →' : 'Ver reservas →', reservationsUrl, safeBrandColor(params.brand?.color))}
    `
    try {
      await resend.emails.send({
        from: fromFor(params.brand),
        to: ownerTo,
        subject: en ? `New reservation: ${params.customerName} · party of ${params.partySize} · ${when}` : `Nueva reserva: ${params.customerName} · ${params.partySize} personas · ${when}`,
        html: renderCardEmail({
          bodyHtml,
          brand: params.brand,
          footerText: en ? 'You receive this notice because online reservations are active on your page.' : 'Recibes este aviso porque tienes reservas en línea activas en tu página.',
        }),
      })
      result.businessSent = true
    } catch (err: unknown) {
      console.error('[Resend] Reservation business email failed:', err instanceof Error ? err.message : String(err))
    }
  }

  if (params.customerEmail) {
    const bodyHtml = `
      <h2 style="font-size: 18px; margin: 0 0 4px 0;">${en ? 'We received your reservation request' : 'Recibimos tu solicitud de reserva'}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 20px 0;">
        ${en ? `Hi ${name}, ${business} received your request. <strong>It is not confirmed yet</strong>: the restaurant will contact you at the phone number you left to confirm it.` : `Hola ${name}, ${business} recibió tu solicitud. <strong>Todavía no está confirmada</strong>: el restaurante te contactará al teléfono que dejaste para confirmarla.`}
      </p>
      <table style="width: 100%; border-collapse: collapse;">
        ${row(en ? 'When' : 'Cuándo', escapeHtml(when))}
        ${row(en ? 'Guests' : 'Personas', String(params.partySize))}
        ${row(en ? 'Restaurant' : 'Restaurante', business)}
      </table>
    `
    try {
      await resend.emails.send({
        from: fromFor(params.brand),
        replyTo: params.businessEmail || undefined,
        to: params.customerEmail,
        subject: en ? `Reservation request at ${params.businessName}` : `Solicitud de reserva en ${params.businessName}`,
        html: renderCardEmail({
          bodyHtml,
          brand: params.brand,
          footerText: en ? `Sent because you requested a reservation at ${business}.` : `Enviado porque pediste una reserva en ${business}.`,
        }),
      })
      result.customerSent = true
    } catch (err: unknown) {
      console.error('[Resend] Reservation customer email failed:', err instanceof Error ? err.message : String(err))
    }
  }

  return result
}

/**
 * El negocio confirmó o canceló la reserva: aviso al comensal con la marca del negocio. Las
 * respuestas del comensal llegan directo al correo del negocio (replyTo).
 */
export async function sendReservationStatusEmail(params: {
  kind: 'confirmed' | 'cancelled'
  businessName: string
  businessEmail?: string | null
  slug?: string | null
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  date: string // YYYY-MM-DD
  time: string // HH:mm
  partySize: number
  notes?: string | null
  brand?: EmailBrand
  language?: 'es' | 'en'
}): Promise<{ customerSent: boolean }> {
  const result = { customerSent: false }
  if (!params.customerEmail) return result
  if (!resend) {
    console.log('[Resend] Skipped reservation status email — RESEND_API_KEY not set')
    return result
  }

  const en = params.language === 'en'
  const when = (() => {
    const d = new Date(`${params.date}T00:00:00Z`)
    if (Number.isNaN(d.getTime())) return params.date
    const label = d.toLocaleDateString(en ? 'en-US' : 'es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    return `${label} · ${params.time}`
  })()

  const row = (label: string, value: string) => `
    <tr>
      <td style="padding: 6px 8px 6px 0; font-size: 14px; color: #5a5a5a; vertical-align: top; white-space: nowrap;">${label}</td>
      <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 600; text-align: right; vertical-align: top; word-break: break-all;">${value}</td>
    </tr>
  `

  const name = escapeHtml(params.customerName)
  const business = escapeHtml(params.businessName)
  const confirmed = params.kind === 'confirmed'

  const title = confirmed
    ? (en ? 'Your reservation is confirmed! ✅' : '¡Tu reserva está confirmada! ✅')
    : (en ? 'Your reservation was canceled' : 'Tu reserva fue cancelada')
  const intro = confirmed
    ? (en ? `Hi ${name}, ${business} confirmed your reservation. We look forward to seeing you!` : `Hola ${name}, ${business} confirmó tu reserva. ¡Te esperamos!`)
    : (en
      ? `Hi ${name}, we're sorry to let you know that ${business} could not keep your reservation. If you'd like to reschedule, contact us${params.businessEmail ? ' by replying to this email' : ''}.`
      : `Hola ${name}, lamentamos avisarte que ${business} no pudo mantener tu reserva. Si quieres reprogramarla, contáctanos${params.businessEmail ? ` respondiendo a este correo` : ''}.`)

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">${title}</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 20px 0;">${intro}</p>
    <table style="width: 100%; border-collapse: collapse;">
      ${row(en ? 'When' : 'Cuándo', escapeHtml(when))}
      ${row(en ? 'Guests' : 'Personas', String(params.partySize))}
      ${row(en ? 'Restaurant' : 'Restaurante', business)}
    </table>
  `

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      replyTo: params.businessEmail || undefined,
      to: params.customerEmail,
      subject: confirmed
        ? (en ? `Reservation confirmed at ${params.businessName}` : `Reserva confirmada en ${params.businessName}`)
        : (en ? `Reservation canceled at ${params.businessName}` : `Reserva cancelada en ${params.businessName}`),
      html: renderCardEmail({
        bodyHtml,
        brand: params.brand,
        footerText: en ? `Sent because you requested a reservation at ${business}.` : `Enviado porque pediste una reserva en ${business}.`,
      }),
    })
    result.customerSent = true
  } catch (err: unknown) {
    console.error('[Resend] Reservation status email failed:', err instanceof Error ? err.message : String(err))
  }

  return result
}

/**
 * Embarques: la recogida tiene fecha, el chofer va en camino o ya recogió. El asunto y el texto los arma el API (son los
 * mismos del push). Devuelve sent=false también cuando Resend rechaza el envío: su SDK no lanza, lo dice en `error`.
 */
export async function sendPickupStatusEmail(params: {
  businessName: string
  brand?: EmailBrand
  customerEmail: string
  subject: string
  body: string
  trackUrl: string
  language?: 'es' | 'en'
}): Promise<{ sent: boolean }> {
  if (!resend) {
    console.log('[Resend] Skipped pickup status email — RESEND_API_KEY not set')
    return { sent: false }
  }

  const en = params.language === 'en'
  const business = escapeHtml(params.businessName)
  try {
    const { error } = await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: params.subject,
      html: renderCardEmail({
        bodyHtml: `
          <h2 style="font-size: 18px; margin: 0 0 4px 0;">${escapeHtml(params.subject)}</h2>
          <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0;">${escapeHtml(params.body)}</p>
          ${emailCtaButton(en ? 'Track my pickup' : 'Ver mi seguimiento', escapeHtml(params.trackUrl), safeBrandColor(params.brand?.color))}
        `,
        brand: params.brand,
        footerText: en
          ? `Sent because you asked for updates on your pickup with ${business}.`
          : `Enviado porque pediste avisos de tu recogida con ${business}.`,
      }),
    })
    if (error) {
      console.error('[Resend] Pickup status email rejected:', error.message)
      return { sent: false }
    }
    return { sent: true }
  } catch (err: unknown) {
    console.error('[Resend] Pickup status email failed:', err instanceof Error ? err.message : String(err))
    return { sent: false }
  }
}

/**
 * El negocio confirmó o canceló la cita desde su panel: aviso al cliente con la marca del negocio.
 * Mismo diseño liviano que la confirmación de reserva de cita.
 */
export async function sendAppointmentStatusEmail(params: {
  kind: 'confirmed' | 'cancelled'
  customerEmail: string
  customerName: string | null
  businessName: string
  serviceName: string
  date: string // yyyy-MM-dd
  time: string // HH:mm
  staffName?: string | null
  manageUrl?: string | null
  zoomLink?: string | null
  // Invitación de calendario — mismos campos que sendAppointmentConfirmationEmail. Solo se
  // adjunta cuando kind === 'confirmed': una cancelación no puede retirar un evento que se
  // mandó con METHOD:PUBLISH (haría falta una invitación real con ORGANIZER/ATTENDEE), así que
  // no se finge; el cliente ve la cancelación en el correo y en /cita/{token}.
  token?: string | null
  durationMinutes?: number | null
  timezone?: string | null
  sequence?: number | null
  brand?: EmailBrand
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped appointment status email — RESEND_API_KEY not set')
    return false
  }

  const confirmed = params.kind === 'confirmed'
  const name = params.customerName ? escapeHtml(params.customerName) : null
  const business = escapeHtml(params.businessName)
  const greeting = name ? `Hola, ${name}` : 'Hola'
  const dateFmt = new Date(`${params.date}T00:00:00`).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })
  const staffLine = params.staffName ? `<br/>Con: ${escapeHtml(params.staffName)}` : ''
  const color = safeBrandColor(params.brand?.color)

  const intro = confirmed
    ? `<strong>${business}</strong> confirmó tu cita. ¡Te esperamos!`
    : `<strong>${business}</strong> canceló tu cita. Si quieres reprogramarla, contáctanos o agenda una nueva.`
  const action = params.manageUrl
    ? `<div style="text-align: center; margin: 20px 0;"><a href="${params.manageUrl}" style="display: inline-block; background: ${color}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">${confirmed ? 'Gestiona tu cita' : 'Ver detalle'}</a></div>`
    : ''
  const zoom = confirmed && params.zoomLink
    ? `<div style="text-align: center; margin: 16px 0;"><a href="${params.zoomLink}" style="display: inline-block; background: #1a1a1a; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">💻 Unirme a la reunión</a></div>`
    : ''

  // Mismo UID que mandó la reserva y un SEQUENCE mayor: el calendario del cliente lo trata como
  // actualización del evento que ya tiene, no como una cita nueva. El número lo calcula el API;
  // el 1 de respaldo cubre un API viejo que todavía no lo manda.
  const invite = confirmed
    ? {
        uid: params.token ?? null,
        title: `${params.serviceName} — ${params.businessName}`,
        date: params.date,
        time: params.time,
        durationMinutes: params.durationMinutes ?? null,
        timezone: params.timezone ?? null,
        description: params.manageUrl ? `Confirma, reagenda o cancela: ${params.manageUrl}` : null,
        location: params.zoomLink ?? null,
        url: params.manageUrl ?? null,
        sequence: params.sequence ?? 1,
      }
    : null
  const ics = invite ? buildAppointmentIcs(invite) : null
  const gcalUrl = invite ? googleCalendarUrl(invite) : null
  const calendarButton = gcalUrl
    ? `<div style="text-align: center; margin: 16px 0;"><a href="${gcalUrl}" style="display: inline-block; border: 1px solid #d4d4d4; color: #1a1a1a; text-decoration: none; font-size: 13px; font-weight: 600; padding: 9px 18px; border-radius: 8px;">📅 Añadir a mi calendario</a></div>`
    : ''

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: confirmed ? `Cita confirmada — ${params.businessName}` : `Cita cancelada — ${params.businessName}`,
      ...(ics
        ? {
            attachments: [
              {
                filename: 'cita.ics',
                content: Buffer.from(ics, 'utf-8').toString('base64'),
                contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
              },
            ],
          }
        : {}),
      html: renderPlainEmail(
        `
        <p style="font-size: 15px; line-height: 1.6;">${greeting},</p>
        <p style="font-size: 15px; line-height: 1.6;">${intro}</p>
        <p style="font-size: 15px; line-height: 1.6; background: #fafafa; border-radius: 8px; padding: 12px 16px;">
          <strong>${escapeHtml(params.serviceName)}</strong><br/>
          ${dateFmt} · ${params.time}${staffLine}
        </p>
        ${zoom}
        ${calendarButton}
        ${action}
      `,
        params.brand,
      ),
    })
    return true
  } catch (err: unknown) {
    console.error('[Resend] Appointment status email failed:', err instanceof Error ? err.message : String(err))
    return false
  }
}

/**
 * Inscripciones de Comunidad (voluntarios y eventos con cupo, ver CommunitySignup.cs en maalca-api).
 * Dos correos independientes y best-effort: (1) aviso al negocio con los datos y botón al panel de
 * Inscripciones, (2) a la persona, en el idioma en que se inscribió: acuse de solicitud (voluntario)
 * o confirmación del lugar (evento). Todo texto que viene de la persona se escapa.
 */
interface CommunitySignupEmailParams {
  signupKind: 'volunteer' | 'event'
  language: 'es' | 'en'
  businessName: string
  businessEmail?: string | null
  /** A quién va el aviso al dueño (su correo de avisos). Ausente = businessEmail, como antes. */
  ownerEmail?: string | null
  businessPhone?: string | null
  slug?: string | null
  brand?: EmailBrand
  name: string
  phone?: string | null
  email?: string | null
  partySize: number
  notes?: string | null
  targetTitle: string
  eventStartsAt?: string | null
  eventEndsAt?: string | null
  eventLocation?: string | null
  timezone?: string | null
}

function communityEventWhen(p: CommunitySignupEmailParams): string {
  if (!p.eventStartsAt) return ''
  const start = new Date(p.eventStartsAt)
  if (Number.isNaN(start.getTime())) return ''
  const locale = p.language === 'es' ? 'es-DO' : 'en-US'
  const tz = p.timezone || 'UTC'
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => {
    try {
      return d.toLocaleString(locale, { ...opts, timeZone: tz })
    } catch {
      return d.toLocaleString(locale, { ...opts, timeZone: 'UTC' })
    }
  }
  const day = fmt(start, { weekday: 'long', day: 'numeric', month: 'long' })
  const startTime = fmt(start, { hour: 'numeric', minute: '2-digit' })
  const end = p.eventEndsAt ? new Date(p.eventEndsAt) : null
  const endTime = end && !Number.isNaN(end.getTime()) ? fmt(end, { hour: 'numeric', minute: '2-digit' }) : ''
  return `${day} · ${startTime}${endTime ? ` – ${endTime}` : ''}`
}

const communityRow = (label: string, value: string) => `
    <tr>
      <td style="padding: 6px 8px 6px 0; font-size: 14px; color: #5a5a5a; vertical-align: top; white-space: nowrap;">${label}</td>
      <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 600; text-align: right; vertical-align: top; word-break: break-word;">${value}</td>
    </tr>
  `

export async function sendCommunitySignupEmail(
  params: CommunitySignupEmailParams,
): Promise<{ businessSent: boolean; personSent: boolean }> {
  const result = { businessSent: false, personSent: false }
  if (!resend) {
    console.log('[Resend] Skipped community signup emails — RESEND_API_KEY not set')
    return result
  }

  const t = (es: string, en: string) => (params.language === 'es' ? es : en)
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '')
  const panelUrl = params.slug ? `${origin}/space/${params.slug}/inscripciones` : origin
  const isEvent = params.signupKind === 'event'
  const when = isEvent ? communityEventWhen(params) : ''
  const name = escapeHtml(params.name)
  const business = escapeHtml(params.businessName)
  const target = escapeHtml(params.targetTitle)

  const ownerTo = params.ownerEmail || params.businessEmail
  if (ownerTo) {
    // El aviso al negocio va en español (el panel y el dueño lo usan así); el idioma de la persona
    // solo cambia el correo que recibe ella.
    const bodyHtml = `
      <h2 style="font-size: 18px; margin: 0 0 4px 0;">${isEvent ? 'Nueva inscripción a un evento' : 'Nuevo voluntario'}</h2>
      <p style="font-size: 13px; color: #a3a3a3; margin: 0 0 20px 0;">Entró desde tu página pública. La ves y la gestionas en Inscripciones.</p>
      <table style="width: 100%; border-collapse: collapse;">
        ${communityRow(isEvent ? 'Evento' : 'Quiere ayudar en', target)}
        ${isEvent && when ? communityRow('Cuándo', escapeHtml(communityEventWhen({ ...params, language: 'es' }))) : ''}
        ${isEvent ? communityRow('Personas', String(params.partySize)) : ''}
        ${communityRow('Nombre', name)}
        ${params.phone ? communityRow('Teléfono', escapeHtml(params.phone)) : ''}
        ${params.email ? communityRow('Correo', escapeHtml(params.email)) : ''}
      </table>
      ${params.notes ? `<p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 16px 0 0 0;"><strong>Mensaje:</strong> ${escapeHtml(params.notes)}</p>` : ''}
      ${emailCtaButton('Ver inscripciones →', panelUrl, safeBrandColor(params.brand?.color))}
    `
    try {
      await resend.emails.send({
        from: fromFor(params.brand),
        replyTo: params.email || undefined,
        to: ownerTo,
        subject: isEvent
          ? `Nueva inscripción: ${params.name} · ${params.targetTitle}`
          : `Nuevo voluntario: ${params.name} · ${params.targetTitle}`,
        html: renderCardEmail({
          bodyHtml,
          brand: params.brand,
          footerText: 'Recibes este aviso porque tu página acepta inscripciones.',
        }),
      })
      result.businessSent = true
    } catch (err: unknown) {
      console.error('[Resend] Community signup business email failed:', err instanceof Error ? err.message : String(err))
    }
  }

  if (params.email) {
    const contactLine = params.businessPhone ? ` · ${escapeHtml(params.businessPhone)}` : ''
    const bodyHtml = isEvent
      ? `
      <h2 style="font-size: 18px; margin: 0 0 4px 0;">${t('¡Tu lugar está confirmado! ✅', "You're confirmed! ✅")}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 20px 0;">
        ${t(`Hola ${name}, te anotamos en el evento de ${business}. ¡Te esperamos!`, `Hi ${name}, you're signed up for the ${business} event. See you there!`)}
      </p>
      <table style="width: 100%; border-collapse: collapse;">
        ${communityRow(t('Evento', 'Event'), target)}
        ${when ? communityRow(t('Cuándo', 'When'), escapeHtml(when)) : ''}
        ${params.eventLocation ? communityRow(t('Dónde', 'Where'), escapeHtml(params.eventLocation)) : ''}
        ${communityRow(t('Personas', 'People'), String(params.partySize))}
      </table>
      <p style="font-size: 13px; color: #737373; margin: 16px 0 0 0;">
        ${t('Si no puedes asistir, avísanos respondiendo a este correo' + contactLine + ' para liberar tu lugar.', "If you can't make it, reply to this email" + contactLine + ' so we can free your spot.')}
      </p>
    `
      : `
      <h2 style="font-size: 18px; margin: 0 0 4px 0;">${t('¡Gracias por querer ayudar! 💙', 'Thank you for wanting to help! 💙')}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 20px 0;">
        ${t(`Hola ${name}, ${business} recibió tu solicitud de voluntariado. El equipo te contactará pronto para coordinar.`, `Hi ${name}, ${business} received your volunteer request. The team will reach out soon to coordinate.`)}
      </p>
      <table style="width: 100%; border-collapse: collapse;">
        ${communityRow(t('Quieres ayudar en', "You'd like to help with"), target)}
      </table>
    `
    try {
      await resend.emails.send({
        from: fromFor(params.brand),
        replyTo: params.businessEmail || undefined,
        to: params.email,
        subject: isEvent
          ? t(`Lugar confirmado: ${params.targetTitle}`, `Spot confirmed: ${params.targetTitle}`)
          : t(`Recibimos tu solicitud de voluntariado en ${params.businessName}`, `We got your volunteer request at ${params.businessName}`),
        html: renderCardEmail({
          bodyHtml,
          brand: params.brand,
          footerText: t(`Enviado porque te inscribiste en ${business}.`, `Sent because you signed up with ${business}.`),
        }),
      })
      result.personSent = true
    } catch (err: unknown) {
      console.error('[Resend] Community signup person email failed:', err instanceof Error ? err.message : String(err))
    }
  }

  return result
}

/** El negocio confirmó (voluntario) o canceló una inscripción: aviso a la persona, en su idioma. */
export async function sendCommunitySignupStatusEmail(
  params: CommunitySignupEmailParams & { kind: 'confirmed' | 'cancelled' },
): Promise<{ personSent: boolean }> {
  const result = { personSent: false }
  if (!params.email) return result
  if (!resend) {
    console.log('[Resend] Skipped community signup status email — RESEND_API_KEY not set')
    return result
  }

  const t = (es: string, en: string) => (params.language === 'es' ? es : en)
  const isEvent = params.signupKind === 'event'
  const confirmed = params.kind === 'confirmed'
  const name = escapeHtml(params.name)
  const business = escapeHtml(params.businessName)
  const target = escapeHtml(params.targetTitle)
  const when = isEvent ? communityEventWhen(params) : ''

  const title = confirmed
    ? t('¡Tu participación está coordinada! ✅', "You're all set! ✅")
    : isEvent
      ? t('Tu lugar fue cancelado', 'Your spot was cancelled')
      : t('Actualización de tu solicitud', 'Update on your request')
  const intro = confirmed
    ? t(`Hola ${name}, ${business} confirmó tu participación como voluntario/a. ¡Gracias por ayudar!`, `Hi ${name}, ${business} confirmed your volunteer participation. Thank you for helping!`)
    : isEvent
      ? t(`Hola ${name}, ${business} canceló tu inscripción al evento. Si fue un error, respóndenos a este correo.`, `Hi ${name}, ${business} cancelled your event registration. If this was a mistake, reply to this email.`)
      : t(`Hola ${name}, ${business} no pudo continuar con tu solicitud de voluntariado por ahora. Gracias por tu interés.`, `Hi ${name}, ${business} couldn't move forward with your volunteer request for now. Thank you for your interest.`)

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">${title}</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 20px 0;">${intro}</p>
    <table style="width: 100%; border-collapse: collapse;">
      ${communityRow(isEvent ? t('Evento', 'Event') : t('Causa', 'Cause'), target)}
      ${when ? communityRow(t('Cuándo', 'When'), escapeHtml(when)) : ''}
    </table>
  `

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      replyTo: params.businessEmail || undefined,
      to: params.email,
      subject: confirmed
        ? t(`Voluntariado confirmado en ${params.businessName}`, `Volunteering confirmed at ${params.businessName}`)
        : isEvent
          ? t(`Lugar cancelado: ${params.targetTitle}`, `Spot cancelled: ${params.targetTitle}`)
          : t(`Tu solicitud en ${params.businessName}`, `Your request at ${params.businessName}`),
      html: renderCardEmail({
        bodyHtml,
        brand: params.brand,
        footerText: t(`Enviado porque te inscribiste en ${business}.`, `Sent because you signed up with ${business}.`),
      }),
    })
    result.personSent = true
  } catch (err: unknown) {
    console.error('[Resend] Community signup status email failed:', err instanceof Error ? err.message : String(err))
  }

  return result
}

// ── Monitoreo de pantallas ────────────────────────────────────────────────────
export interface ScreenAlertEvent {
  kind: 'down' | 'up';
  businessName: string;
  slug: string;
  screenName: string;
  deviceId: string;
  lastSeenAt: string;
  showing?: string | null;
  timezone?: string | null;
}

const escScreen = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Aviso interno a MaalCa: TVs que se cayeron en horario de atención o que volvieron. Ver ScreenMonitorWorker (maalca-api). */
export async function sendScreenAlertEmail(params: { to: string[]; events: ScreenAlertEvent[] }): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped screen alert — RESEND_API_KEY not set');
    return false;
  }
  const down = params.events.filter((e) => e.kind === 'down');
  const up = params.events.filter((e) => e.kind === 'up');
  const when = (e: ScreenAlertEvent) => {
    try {
      return new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short', timeZone: e.timezone || 'America/New_York' }).format(new Date(e.lastSeenAt));
    } catch {
      return e.lastSeenAt;
    }
  };
  const row = (e: ScreenAlertEvent) => `
    <tr>
      <td style="padding: 8px 0; border-bottom: 1px solid #eee;">
        <strong>${escScreen(e.businessName)}</strong> · ${escScreen(e.screenName)}<br/>
        <span style="color: #737373; font-size: 13px;">TV ${escScreen(e.deviceId.slice(0, 6).toUpperCase())} · última señal ${escScreen(when(e))}${e.showing ? ` · mostraba: ${escScreen(e.showing)}` : ''}</span>
      </td>
    </tr>`;
  const section = (title: string, list: ScreenAlertEvent[], color: string) =>
    list.length === 0 ? '' : `
      <h3 style="color: ${color}; font-size: 16px; margin: 20px 0 6px;">${title}</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #1a1a1a;">${list.map(row).join('')}</table>`;
  const subject = down.length > 0
    ? `🔴 ${down.length === 1 ? `Pantalla sin señal: ${down[0].businessName} · ${down[0].screenName}` : `${down.length} pantallas sin señal`}`
    : `🟢 ${up.length === 1 ? `Pantalla de vuelta: ${up[0].businessName} · ${up[0].screenName}` : `${up.length} pantallas de vuelta`}`;
  const html = renderPlainEmail(`
    <p style="color: #525252; font-size: 14px; line-height: 1.6; margin-top: 0;">
      Monitoreo de pantallas de MaalCa. Solo se avisa en horario de atención del negocio.
    </p>
    ${section('Sin señal (más de 5 min)', down, '#dc2626')}
    ${section('De vuelta en línea', up, '#059669')}
    ${emailCtaButton('Ver pantallas en /ops', 'https://maalca.com/ops/pantallas')}
  `);
  try {
    await resend.emails.send({ from: FROM_EMAIL, to: params.to, subject, html });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Screen alert failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * El negocio aprobó la cuenta de un cliente/mayorista. La tienda le promete "te avisamos cuando
 * te aprueben" y hasta ahora no salía nada: el cliente se quedaba esperando. Va con la marca del
 * negocio (logo, color, nombre) y las respuestas le llegan al negocio (replyTo).
 */
export async function sendStoreAccountApprovedEmail(params: {
  businessName: string
  businessEmail?: string | null
  slug?: string | null
  customerName: string
  customerEmail: string
  priceListName?: string | null
  brand?: EmailBrand
  language?: 'es' | 'en'
}): Promise<{ sent: boolean }> {
  if (!resend) {
    console.log('[Resend] Skipped store-account approval email — RESEND_API_KEY not set')
    return { sent: false }
  }

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '')
  const storeUrl = params.slug ? `${origin}/${params.slug}` : origin
  const en = params.language === 'en'
  const name = escapeHtml(params.customerName)
  const business = escapeHtml(params.businessName)
  const color = safeBrandColor(params.brand?.color)

  // La lista solo se nombra si el negocio le asignó una; si no, se habla de "tus precios".
  const listLine = params.priceListName
    ? (en
        ? `Your price list: <strong>${escapeHtml(params.priceListName)}</strong>. You'll see those prices across the catalog.`
        : `Tu lista de precios: <strong>${escapeHtml(params.priceListName)}</strong>. Verás esos precios en todo el catálogo.`)
    : (en
        ? 'Your prices now show across the catalog.'
        : 'Tus precios ya aparecen en todo el catálogo.')

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">${en ? 'Your account is approved' : 'Tu cuenta quedó aprobada'}</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 16px 0;">
      ${en
        ? `Hi ${name}, ${business} approved your account. ${listLine}`
        : `Hola ${name}, ${business} aprobó tu cuenta. ${listLine}`}
    </p>
    ${emailCtaButton(en ? 'Shop the catalog' : 'Ver el catálogo', storeUrl, color)}
    <p style="font-size: 13px; line-height: 1.6; color: #a3a3a3; margin: 16px 0 0 0;">
      ${en
        ? 'Sign in with the same email you used to request the account and your prices will be there.'
        : 'Entra con el mismo correo con el que pediste la cuenta y verás tus precios.'}
    </p>
  `

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      replyTo: params.businessEmail || undefined,
      to: params.customerEmail,
      subject: en ? `You're approved at ${params.businessName}` : `Tu cuenta en ${params.businessName} fue aprobada`,
      html: renderCardEmail({
        bodyHtml,
        brand: params.brand,
        footerText: en
          ? `Sent because you requested an account at ${business}.`
          : `Enviado porque pediste una cuenta en ${business}.`,
      }),
    })
    return { sent: true }
  } catch (err: unknown) {
    console.error('[Resend] Store account approval email failed:', err instanceof Error ? err.message : String(err))
    return { sent: false }
  }
}

/**
 * Aviso al negocio de que MaalCa lo exoneró del cobro (lo dispara maalca-api vía
 * /api/internal/notifications/billing-exempt). Va con la marca de MaalCa, no la del negocio: es MaalCa
 * hablándole a su cliente. Community = MaalCa Comunidad (voluntariado de MaalCa); Courtesy = cortesía.
 */
export async function sendBillingExemptEmail(params: {
  businessName: string
  slug?: string | null
  emails: string[]
  reason: 'Community' | 'Courtesy'
  planName: string
  language?: 'es' | 'en'
}): Promise<{ sent: boolean }> {
  if (!resend) {
    console.log('[Resend] Skipped billing-exempt email — RESEND_API_KEY not set')
    return { sent: false }
  }
  if (params.emails.length === 0) return { sent: false }

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '')
  const spaceUrl = params.slug ? `${origin}/space/${params.slug}` : origin
  const en = params.language === 'en'
  const business = escapeHtml(params.businessName)
  const plan = escapeHtml(params.planName)
  const community = params.reason === 'Community'

  const title = community
    ? (en ? 'Welcome to MaalCa Community' : 'Bienvenidos a MaalCa Comunidad')
    : (en ? 'Your plan is on us' : 'Tu plan va por cuenta nuestra')
  const intro = community
    ? (en
        ? `${business} is now part of MaalCa Community: the space we keep for organizations that serve their neighbors. It's how MaalCa gives back.`
        : `${business} ahora es parte de MaalCa Comunidad: el espacio que guardamos para las organizaciones que sirven a su comunidad. Es la forma en que MaalCa devuelve.`)
    : (en
        ? `MaalCa is covering the ${plan} plan for ${business}.`
        : `MaalCa cubre el plan ${plan} de ${business}.`)
  const terms = en
    ? `Your space runs on the <strong>${plan}</strong> plan at no cost: no monthly fee, no setup fee, and one TV screen included. If you ever want more screens, those are billed as usual.`
    : `Su espacio funciona con el plan <strong>${plan}</strong> sin costo: sin mensualidad, sin setup y con una pantalla de TV incluida. Si algún día quieren más pantallas, esas se cobran normal.`

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">${title}</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 12px 0;">${intro}</p>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 16px 0;">${terms}</p>
    ${emailCtaButton(en ? 'Open your space' : 'Abrir su espacio', spaceUrl)}
    <p style="font-size: 13px; line-height: 1.6; color: #a3a3a3; margin: 16px 0 0 0;">
      ${en ? 'Questions? Just reply to this email.' : '¿Preguntas? Respondan a este correo.'}
    </p>
  `

  try {
    await resend.emails.send({
      from: fromFor(),
      to: params.emails,
      subject: title,
      html: renderCardEmail({
        bodyHtml,
        footerText: en
          ? `Sent because ${business} has a space on MaalCa.`
          : `Enviado porque ${business} tiene un espacio en MaalCa.`,
      }),
    })
    return { sent: true }
  } catch (err: unknown) {
    console.error('[Resend] Billing-exempt email failed:', err instanceof Error ? err.message : String(err))
    return { sent: false }
  }
}

/**
 * Correo de acceso de Supabase Auth (enlace mágico, confirmación de registro, recuperación).
 * Lo dispara /api/auth/email-hook: con el hook activo Supabase ya no manda su plantilla por
 * defecto, así que este correo es el único que recibe el usuario. Va con la marca del negocio
 * al que está entrando cuando se puede deducir; si no, con la de MaalCa.
 */
export async function sendAuthEmail(params: {
  to: string
  confirmUrl: string
  actionType: string
  brand?: EmailBrand
  language?: 'es' | 'en'
}): Promise<{ sent: boolean }> {
  if (!resend) {
    console.log('[Resend] Skipped auth email — RESEND_API_KEY not set')
    return { sent: false }
  }

  const en = params.language === 'en'
  const who = params.brand?.name ? escapeHtml(params.brand.name) : 'MaalCa'
  const color = safeBrandColor(params.brand?.color)

  // Cada tipo de correo de Supabase dice algo distinto; el botón y el aviso de seguridad son
  // los mismos en todos.
  const copy = (() => {
    switch (params.actionType) {
      case 'signup':
        return {
          subject: en ? `Confirm your email for ${who}` : `Confirma tu correo para ${who}`,
          title: en ? 'Confirm your email' : 'Confirma tu correo',
          lead: en
            ? `Tap the button to confirm this address and finish signing up at ${who}.`
            : `Pulsa el botón para confirmar este correo y terminar tu registro en ${who}.`,
          cta: en ? 'Confirm email' : 'Confirmar correo',
        }
      case 'recovery':
        return {
          subject: en ? `Reset your password at ${who}` : `Restablece tu contraseña en ${who}`,
          title: en ? 'Reset your password' : 'Restablece tu contraseña',
          lead: en
            ? 'Tap the button to choose a new password.'
            : 'Pulsa el botón para elegir una contraseña nueva.',
          cta: en ? 'Choose a new password' : 'Elegir contraseña nueva',
        }
      case 'email_change':
        return {
          subject: en ? `Confirm your new email at ${who}` : `Confirma tu correo nuevo en ${who}`,
          title: en ? 'Confirm your new email' : 'Confirma tu correo nuevo',
          lead: en
            ? 'Tap the button to confirm this address.'
            : 'Pulsa el botón para confirmar esta dirección.',
          cta: en ? 'Confirm email' : 'Confirmar correo',
        }
      case 'invite':
        return {
          subject: en ? `You've been invited to ${who}` : `Te invitaron a ${who}`,
          title: en ? "You've been invited" : 'Te invitaron',
          lead: en
            ? `Tap the button to accept the invitation and set up your account at ${who}.`
            : `Pulsa el botón para aceptar la invitación y crear tu cuenta en ${who}.`,
          cta: en ? 'Accept invitation' : 'Aceptar invitación',
        }
      default:
        return {
          subject: en ? `Sign in to ${who}` : `Entra a ${who}`,
          title: en ? 'Your sign-in link' : 'Tu enlace de acceso',
          lead: en
            ? `Tap the button to sign in to ${who}.`
            : `Pulsa el botón para entrar a ${who}.`,
          cta: en ? 'Sign in' : 'Entrar',
        }
    }
  })()

  const bodyHtml = `
    <h2 style="font-size: 18px; margin: 0 0 4px 0;">${copy.title}</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #5a5a5a; margin: 0 0 4px 0;">${copy.lead}</p>
    <p style="font-size: 13px; line-height: 1.6; color: #a3a3a3; margin: 0;">
      ${en ? 'The link works once and expires in an hour.' : 'El enlace sirve una sola vez y vence en una hora.'}
    </p>
    ${emailCtaButton(copy.cta, params.confirmUrl, color)}
    <p style="font-size: 12px; line-height: 1.6; color: #a3a3a3; margin: 0; word-break: break-all;">
      ${en ? "If the button doesn't work, copy this link:" : 'Si el botón no funciona, copia este enlace:'}<br />
      ${escapeHtml(params.confirmUrl)}
    </p>
  `

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.to,
      subject: copy.subject,
      html: renderCardEmail({
        bodyHtml,
        brand: params.brand,
        footerText: en
          ? "If you didn't ask for this, ignore this email — nobody can get in without the link."
          : 'Si no lo pediste, ignora este correo: nadie puede entrar sin el enlace.',
      }),
    })
    return { sent: true }
  } catch (err: unknown) {
    console.error('[Resend] Auth email failed:', err instanceof Error ? err.message : String(err))
    return { sent: false }
  }
}

// ── Pedido despachado (envío con paquetería) ────────────────────────────────────────────────
const CARRIER_LABELS: Record<string, string> = { usps: 'USPS', ups: 'UPS', fedex: 'FedEx', dhl: 'DHL', other: '' };

function carrierTrackingUrl(carrier: string, number: string): string | null {
  const n = encodeURIComponent(number);
  switch (carrier) {
    case 'usps': return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`;
    case 'ups': return `https://www.ups.com/track?tracknum=${n}`;
    case 'fedex': return `https://www.fedex.com/fedextrack/?trknbr=${n}`;
    case 'dhl': return `https://www.dhl.com/en/express/tracking.html?AWB=${n}&brand=DHL`;
    default: return null;
  }
}

/** Aviso "tu pedido va en camino" con paquetería y número de rastreo — al despachar un envío desde el panel. */
export async function sendOrderShippedEmail(params: {
  customerEmail: string;
  customerName: string | null;
  businessName: string;
  orderId: string;
  items: OrderEmailItem[];
  total: number;
  currency: string;
  carrier: string | null;
  trackingNumber: string;
  brand?: EmailBrand;
  trackUrl?: string | null;
  language?: 'es' | 'en';
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped order shipped notice — RESEND_API_KEY not set');
    return false;
  }
  const en = params.language === 'en';
  const carrier = (params.carrier ?? '').toLowerCase();
  const carrierName = CARRIER_LABELS[carrier] ?? '';
  const carrierUrl = carrierTrackingUrl(carrier, params.trackingNumber);
  const ctaUrl = carrierUrl ?? params.trackUrl ?? null;
  const greeting = params.customerName ? (en ? `Hi, ${escapeHtml(params.customerName)}!` : `¡Hola, ${escapeHtml(params.customerName)}!`) : (en ? 'Hi!' : '¡Hola!');
  const itemRows = params.items
    .map((i) => `<tr><td style="padding: 6px 0; color: #525252; font-size: 14px;">${i.qty}× ${escapeHtml(i.name)}</td><td style="padding: 6px 0; color: #525252; font-size: 14px; text-align: right;">${params.currency} ${(i.price * i.qty).toFixed(2)}</td></tr>`)
    .join('');

  try {
    await resend.emails.send({
      from: fromFor(params.brand),
      to: params.customerEmail,
      subject: en ? `Your order is on its way — ${params.businessName}` : `Tu pedido va en camino — ${params.businessName}`,
      html: renderCardEmail({
        brand: params.brand,
        bodyHtml: `
      <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">${en ? 'Your order is on its way 📦' : 'Tu pedido va en camino 📦'}</h2>
      <p style="color: #525252; line-height: 1.6; font-size: 15px;">${greeting} ${en ? `${escapeHtml(params.businessName)} shipped your order.` : `${escapeHtml(params.businessName)} despachó tu pedido.`}</p>
      <p style="color: #1a1a1a; font-size: 15px; margin: 16px 0 4px;">${carrierName ? `<strong>${carrierName}</strong> · ` : ''}${en ? 'Tracking number' : 'Número de rastreo'}: <strong>${escapeHtml(params.trackingNumber)}</strong></p>
      ${ctaUrl ? emailCtaButton(en ? 'Track my package →' : 'Rastrear mi paquete →', ctaUrl) : ''}
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0; border-top: 1px solid #e5e5e5; border-bottom: 1px solid #e5e5e5;">
        ${itemRows}
        <tr><td style="padding: 12px 0 0; font-weight: 600; color: #1a1a1a; font-size: 15px;">Total</td><td style="padding: 12px 0 0; font-weight: 600; color: #1a1a1a; font-size: 15px; text-align: right;">${params.currency} ${params.total.toFixed(2)}</td></tr>
      </table>
      <p style="color: #a3a3a3; font-size: 12px; margin: 0;">${en ? 'Order' : 'Pedido'} #${params.orderId.slice(0, 8).toUpperCase()}</p>`,
        footerText: en ? `You are receiving this email because you placed an order at ${escapeHtml(params.businessName)}.` : `Recibes este correo porque hiciste un pedido en ${escapeHtml(params.businessName)}.`,
      }),
    });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Order shipped notice failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

// ---------------------------------------------------------------- levantamientos (/ops/levantamientos)

function escIntake(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

/**
 * Aviso interno a MaalCa: un prospecto envió su levantamiento. Lo dispara la ruta pública
 * /api/levantamiento/[token] cuando maalca-api confirma el envío (destinatario = quien lo creó en /ops).
 */
export async function sendIntakeSubmittedEmail(params: {
  to: string
  businessName: string
  contactName?: string | null
  intakeId: string
  answeredCount: number
  questionCount: number
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped intake submitted — RESEND_API_KEY not set')
    return false
  }
  const who = params.contactName ? `${escIntake(params.contactName)} (${escIntake(params.businessName)})` : escIntake(params.businessName)
  const html = renderPlainEmail(`
    <h2 style="color: #1a1a1a; font-size: 20px; margin-top: 0;">Levantamiento recibido</h2>
    <p style="color: #525252; font-size: 14px; line-height: 1.6;">
      ${who} envió sus respuestas: ${params.answeredCount} de ${params.questionCount} preguntas contestadas.
    </p>
    ${emailCtaButton('Ver respuestas en /ops', `https://maalca.com/ops/levantamientos/${encodeURIComponent(params.intakeId)}`)}
  `)
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: [params.to],
      subject: `📋 Levantamiento recibido: ${params.businessName}`,
      html,
    })
    return true
  } catch (err: unknown) {
    console.error('[Resend] Intake submitted failed:', err instanceof Error ? err.message : String(err))
    return false
  }
}

export interface InventoryExpiryLine {
  kind: 'lot' | 'document' | string;
  itemName: string;
  name: string;
  expiresAt: string; // aaaa-mm-dd
  daysToExpiry: number;
  expired: boolean;
  quantity?: number | null;
}

/**
 * Resumen diario de vencimientos al dueño (maalca-api InventoryExpiryNotifier): lotes con existencia y documentos de
 * producto que entraron en la ventana de aviso o vencieron. Uno por negocio y por etapa (el API no repite).
 * Devuelve false si no salió, para que el API lo deje en el log.
 */
export async function sendInventoryExpiryEmail(params: {
  to: string;
  businessName: string;
  slug?: string | null;
  language?: 'es' | 'en';
  lines: InventoryExpiryLine[];
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped inventory expiry — RESEND_API_KEY not set');
    return false;
  }
  const en = params.language === 'en';
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return en ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
  };
  const expired = params.lines.filter((l) => l.expired);
  const soon = params.lines.filter((l) => !l.expired);
  const row = (l: InventoryExpiryLine) => `
    <tr>
      <td style="padding: 8px 0; border-bottom: 1px solid #eee;">
        <strong>${escScreen(l.itemName)}</strong> · ${l.kind === 'lot' ? (en ? 'lot' : 'lote') : ''} ${escScreen(l.name)}<br/>
        <span style="color: #737373; font-size: 13px;">
          ${l.expired ? (en ? 'Expired on' : 'Venció el') : (en ? 'Expires on' : 'Vence el')} ${escScreen(day(l.expiresAt))}
          ${!l.expired ? ` · ${en ? `${l.daysToExpiry} days left` : `faltan ${l.daysToExpiry} días`}` : ''}
          ${typeof l.quantity === 'number' ? ` · ${en ? `${l.quantity} on hand` : `${l.quantity} en existencia`}` : ''}
        </span>
      </td>
    </tr>`;
  const section = (title: string, list: InventoryExpiryLine[], color: string) =>
    list.length === 0 ? '' : `
      <h3 style="color: ${color}; font-size: 16px; margin: 20px 0 6px;">${title}</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #1a1a1a;">${list.map(row).join('')}</table>`;
  const subject = en
    ? `${params.businessName}: ${[soon.length && `${soon.length} expiring soon`, expired.length && `${expired.length} expired`].filter(Boolean).join(' and ')}`
    : `${params.businessName}: ${[soon.length && `${soon.length} por vencer`, expired.length && `${expired.length} vencido${expired.length === 1 ? '' : 's'}`].filter(Boolean).join(' y ')}`;
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '');
  const url = params.slug ? `${origin}/space/${encodeURIComponent(params.slug)}/inventory` : `${origin}/login`;
  const html = renderPlainEmail(`
    <p style="color: #525252; font-size: 14px; line-height: 1.6; margin-top: 0;">
      ${en
        ? 'Daily inventory summary. Expired stock is no longer sold; review it and decide whether to recall or count it.'
        : 'Resumen diario de inventario. Lo vencido ya no se vende; revísalo y decide si se retira o se cuenta.'}
    </p>
    ${section(en ? 'Expired' : 'Vencido', expired, '#dc2626')}
    ${section(en ? 'Expiring soon' : 'Por vencer', soon, '#d97706')}
    ${emailCtaButton(en ? 'Open inventory' : 'Ver inventario', url)}
  `);
  try {
    await resend.emails.send({ from: FROM_EMAIL, to: params.to, subject, html });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Inventory expiry failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export interface EquipmentPreventiveLine {
  itemName: string;
  serialNumber: string;
  customerName?: string | null;
  siteName?: string | null;
  dueOn?: string | null; // aaaa-mm-dd
  overdue: boolean;
}

/**
 * Preventivos nuevos al dueño (maalca-api EquipmentMaintenanceNotifier): una orden por equipo cuyo próximo servicio
 * entró en los días de anticipación. Las órdenes ya existen sin técnico; el correo lleva al tablero para asignarlas.
 * Devuelve false si no salió, para que el API lo deje en el log.
 */
export async function sendEquipmentPreventiveEmail(params: {
  to: string;
  businessName: string;
  slug?: string | null;
  language?: 'es' | 'en';
  lines: EquipmentPreventiveLine[];
}): Promise<boolean> {
  if (!resend) {
    console.log('[Resend] Skipped equipment preventive — RESEND_API_KEY not set');
    return false;
  }
  const en = params.language === 'en';
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return en ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
  };
  const n = params.lines.length;
  const row = (l: EquipmentPreventiveLine) => `
    <tr>
      <td style="padding: 8px 0; border-bottom: 1px solid #eee;">
        <strong>${escScreen(l.itemName)}</strong> · ${escScreen(l.serialNumber)}<br/>
        <span style="color: #737373; font-size: 13px;">
          ${[l.customerName, l.siteName].filter(Boolean).map((x) => escScreen(String(x))).join(' · ')}
          ${l.dueOn ? ` · ${l.overdue ? (en ? 'was due' : 'tocaba el') : (en ? 'due' : 'toca el')} ${escScreen(day(l.dueOn))}` : ''}
        </span>
      </td>
    </tr>`;
  const subject = en
    ? `${params.businessName}: ${n} preventive service${n === 1 ? '' : 's'} to schedule`
    : `${params.businessName}: ${n} preventivo${n === 1 ? '' : 's'} por programar`;
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maalca.com').replace(/\/$/, '');
  const url = params.slug ? `${origin}/space/${encodeURIComponent(params.slug)}/ordenes` : `${origin}/login`;
  const html = renderPlainEmail(`
    <p style="color: #525252; font-size: 14px; line-height: 1.6; margin-top: 0;">
      ${en
        ? 'These units are coming up for preventive service. The work orders are created without a technician; assign one and a date.'
        : 'A estos equipos les toca el preventivo. Las órdenes ya están creadas sin técnico; asígnales técnico y fecha.'}
    </p>
    <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #1a1a1a;">${params.lines.map(row).join('')}</table>
    ${emailCtaButton(en ? 'Open work orders' : 'Ver órdenes de servicio', url)}
  `);
  try {
    await resend.emails.send({ from: FROM_EMAIL, to: params.to, subject, html });
    return true;
  } catch (err: unknown) {
    console.error('[Resend] Equipment preventive failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}
