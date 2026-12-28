'use client';

// Hoja "Mi cuenta" de la tienda pública: iniciar sesión (Google o enlace por correo), pedir membresía (miembro /
// mayorista), ver el estado de la solicitud y "Mis pedidos". Los colores llegan de la plantilla (marca del negocio).
import { useEffect, useState } from 'react';
import { isValidPhone, isValidTaxId, legacySignupFields, taxIdLabel, type StoreOrderSummary, type StoreQuoteSummary, type UseStoreAccount } from '@/lib/store-account';
import { formatMoney } from '@/lib/currency';
import { StoreQuotesList } from './StoreQuotesList';

interface Props {
  open: boolean;
  onClose: () => void;
  account: UseStoreAccount;
  businessName: string;
  getText: (es: string, en: string) => string;
  language: 'es' | 'en';
  accent: string;
  onAccent: string;
  ink: string;
  muted: string;
  surface: string;
  border: string;
  currency?: string;
  /** País del negocio: con USD fuera de EE. UU. los montos salen "US$". */
  country?: string | null;
  /** Negocio con reparto. Solo cuenta si el API no manda me.signupFields (API anterior): entonces aplica la regla de siempre. */
  deliveryRoutes?: boolean;
  /** "Repetir pedido": la plantilla vuelve a cargar sus líneas en el carrito. Ausente = sin el botón. */
  onReorder?: (order: StoreOrderSummary) => void;
}

const STATUS_LABEL: Record<string, { es: string; en: string }> = {
  Pending: { es: 'Pendiente', en: 'Pending' },
  Paid: { es: 'Confirmado', en: 'Confirmed' },
  Preparing: { es: 'Preparando', en: 'Preparing' },
  Ready: { es: 'Listo', en: 'Ready' },
  Fulfilled: { es: 'Entregado', en: 'Delivered' },
  Canceled: { es: 'Cancelado', en: 'Canceled' },
};

export function StoreAccountSheet({
  open, onClose, account, businessName, getText, language, accent, onAccent, ink, muted, surface, border, currency = 'USD', country = null, deliveryRoutes = false, onReorder,
}: Props) {
  const { me, token, email } = account;
  // Qué pide el registro: lo que configuró el dueño (o la regla de siempre si no lo configuró).
  const fields = me?.signupFields ?? legacySignupFields(deliveryRoutes);
  const asksDelivery = fields.address !== 'off' || fields.deliveryFrequency !== 'off' || fields.credit !== 'off';
  const opt = (state: string, es: string, en: string) =>
    state === 'optional' ? getText(`${es} (opcional)`, `${en} (optional)`) : getText(es, en);
  const [mail, setMail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', businessName: '', taxId: '', message: '' });
  // Solo negocios con reparto: dónde se entrega, ubicación del teléfono, cada cuánto y si pide crédito.
  const [delivery, setDelivery] = useState<{ address: string; gps: { lat: number; lng: number } | null; frequency: '' | 'daily' | 'weekly' | 'on_demand'; credit: boolean }>({
    address: '', gps: null, frequency: '', credit: false,
  });
  const [locating, setLocating] = useState(false);

  function locateMe() {
    if (!('geolocation' in navigator)) {
      setError(getText('Este navegador no permite usar tu ubicación. Escribe la dirección.', 'This browser cannot share your location. Type the address.'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setDelivery((d) => ({ ...d, gps: { lat: p.coords.latitude, lng: p.coords.longitude } }));
        setError(null);
        setLocating(false);
      },
      () => {
        setError(getText('No pudimos obtener tu ubicación. Escribe la dirección.', "We couldn't get your location. Type the address."));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  const [orders, setOrders] = useState<StoreOrderSummary[] | null>(null);
  const [quotes, setQuotes] = useState<StoreQuoteSummary[]>([]);
  // Con Google el nombre ya viene en la sesión: se prellena (sigue editable) para no pedirlo dos veces.
  useEffect(() => {
    if (account.fullName && (me?.status === 'none' || me?.status === 'rejected')) {
      setForm((f) => (f.name ? f : { ...f, name: account.fullName! }));
    }
  }, [account.fullName, me?.status]);
  const fmt = { format: (n: number) => formatMoney(n, currency, language, country) };

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Mis pedidos: se cargan al abrir la hoja con sesión.
  useEffect(() => {
    if (!open || !token || !me || me.status === 'unavailable') return;
    account.loadOrders().then(setOrders).catch(() => setOrders([]));
    account.loadQuotes().then(setQuotes).catch(() => setQuotes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token, me?.status]);

  if (!open) return null;

  const input: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 10, border: `1px solid ${border}`,
    fontSize: 14, color: ink, background: 'transparent', marginBottom: 8,
  };
  const primary: React.CSSProperties = {
    width: '100%', minHeight: 46, borderRadius: 9999, border: 'none', background: accent, color: onAccent,
    fontWeight: 700, fontSize: 14, cursor: 'pointer',
  };
  const secondary: React.CSSProperties = { ...primary, background: 'transparent', color: ink, border: `1px solid ${border}` };

  async function sendLink() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.trim())) {
      setError(getText('Escribe un correo válido.', 'Enter a valid email.'));
      return;
    }
    setBusy(true);
    setError(null);
    const err = await account.signInWithEmail(mail);
    setBusy(false);
    if (err) setError(err);
    else setSent(true);
  }

  async function submitJoin() {
    if (form.name.trim().length < 2) {
      setError(getText('Escribe tu nombre.', 'Enter your name.'));
      return;
    }
    if (fields.businessName === 'required' && !form.businessName.trim()) {
      setError(getText('Escribe el nombre de tu negocio.', 'Enter your business name.'));
      return;
    }
    if (fields.phone === 'required' && !form.phone.trim()) {
      setError(getText('Escribe tu teléfono.', 'Enter your phone.'));
      return;
    }
    if (form.phone.trim() && !isValidPhone(form.phone)) {
      setError(getText('Escribe un teléfono válido, con su código de área.', 'Enter a valid phone number, with area code.'));
      return;
    }
    if (fields.taxId === 'required' && !form.taxId.trim()) {
      setError(getText(`Escribe tu ${taxIdLabel(me?.country, getText)}.`, `Enter your ${taxIdLabel(me?.country, getText)}.`));
      return;
    }
    if (form.taxId.trim() && !isValidTaxId(form.taxId, me?.country)) {
      setError(getText('El RNC tiene 9 dígitos y la cédula 11.', 'RNC has 9 digits and cédula 11.'));
      return;
    }
    if (fields.address === 'required' && !delivery.address.trim() && !delivery.gps) {
      setError(getText('Escribe tu dirección de entrega o usa tu ubicación.', 'Enter your delivery address or use your location.'));
      return;
    }
    if (fields.deliveryFrequency === 'required' && !delivery.frequency) {
      setError(getText('Elige cada cuánto necesitas entregas.', 'Choose how often you need deliveries.'));
      return;
    }
    if (fields.message === 'required' && !form.message.trim()) {
      setError(getText('Escribe un mensaje para el negocio.', 'Write a message to the business.'));
      return;
    }
    setBusy(true);
    setError(null);
    const err = await account.join({
      name: form.name.trim(),
      phone: fields.phone !== 'off' ? form.phone.trim() || undefined : undefined,
      businessName: fields.businessName !== 'off' ? form.businessName.trim() || undefined : undefined,
      taxId: fields.taxId !== 'off' ? form.taxId.trim() || undefined : undefined,
      message: fields.message !== 'off' ? form.message.trim() || undefined : undefined,
      ...(asksDelivery
        ? {
            address: fields.address !== 'off' ? delivery.address.trim() || undefined : undefined,
            gpsLat: fields.address !== 'off' ? delivery.gps?.lat : undefined,
            gpsLng: fields.address !== 'off' ? delivery.gps?.lng : undefined,
            deliveryFrequency: fields.deliveryFrequency !== 'off' ? delivery.frequency || undefined : undefined,
            wantsCredit: fields.credit !== 'off' ? delivery.credit : false,
          }
        : {}),
    });
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={getText('Mi cuenta', 'My account')} style={{ position: 'fixed', inset: 0, zIndex: 400, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)' }} />
      <div
        style={{
          position: 'relative', width: '100%', maxWidth: 460, maxHeight: '88vh', overflowY: 'auto', background: surface,
          borderRadius: '20px 20px 0 0', padding: '22px 20px calc(22px + env(safe-area-inset-bottom, 0px))', color: ink,
        }}
      >
        <button type="button" onClick={onClose} aria-label={getText('Cerrar', 'Close')} style={{ position: 'absolute', top: 14, right: 14, width: 36, height: 36, borderRadius: 9999, border: 'none', background: 'transparent', color: muted, fontSize: 20, cursor: 'pointer' }}>×</button>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: muted }}>{businessName}</p>
        <h2 style={{ margin: '4px 0 14px', fontSize: 20, fontWeight: 800 }}>{getText('Mi cuenta', 'My account')}</h2>

        {account.loading ? (
          <p style={{ color: muted, fontSize: 14 }}>{getText('Cargando…', 'Loading…')}</p>
        ) : !token ? (
          <>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: muted, lineHeight: 1.5 }}>
              {getText(
                'Inicia sesión para ver tus precios de miembro o mayorista y seguir tus pedidos.',
                'Sign in to see your member or wholesale prices and track your orders.',
              )}
            </p>
            <button type="button" onClick={() => account.signInWithGoogle()} style={{ ...secondary, marginBottom: 14 }}>
              {getText('Continuar con Google', 'Continue with Google')}
            </button>
            {sent ? (
              <p role="status" style={{ fontSize: 13, color: ink, background: 'rgba(16,185,129,0.12)', padding: '10px 12px', borderRadius: 10 }}>
                {getText(`Te enviamos un enlace a ${mail.trim()}. Ábrelo en este mismo navegador.`, `We sent a link to ${mail.trim()}. Open it in this same browser.`)}
              </p>
            ) : (
              <>
                <input type="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder={getText('Tu correo', 'Your email')} style={input} />
                <button type="button" disabled={busy} onClick={sendLink} style={{ ...primary, opacity: busy ? 0.6 : 1 }}>
                  {getText('Enviarme un enlace para entrar', 'Email me a sign-in link')}
                </button>
              </>
            )}
          </>
        ) : !me || me.status === 'unavailable' ? (
          <p style={{ fontSize: 14, color: muted }}>{getText('Esta tienda no tiene cuentas de cliente por ahora.', "This store doesn't have customer accounts right now.")}</p>
        ) : (
          <>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: muted }}>{email}</p>
            {me.isStaff && (
              <p role="note" style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, background: 'rgba(245,158,11,0.12)', padding: '10px 12px', borderRadius: 10 }}>
                {getText(
                  'Entraste con la cuenta del dueño o del personal de este espacio. Para probar sin escribirle a nadie, enciende el modo prueba en Facturación > Avisos del panel.',
                  "You signed in with this space's owner or staff account. To test without emailing anyone, turn on test mode in Billing > Notifications in your dashboard.",
                )}
              </p>
            )}

            {me.status === 'none' || me.status === 'rejected' ? (
              <>
                <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.5 }}>
                  {me.status === 'rejected'
                    ? getText('Tu solicitud anterior no fue aprobada. Puedes enviar una nueva.', 'Your previous request was not approved. You can send a new one.')
                    : me.signupMode === 'open'
                      ? getText('Hazte miembro para ver tus precios especiales.', 'Become a member to see your special prices.')
                      : getText('Pide tu membresía: el negocio la revisa y te da acceso a sus precios.', 'Request membership: the business reviews it and gives you access to its prices.')}
                </p>
                {me.signupNote && <p style={{ margin: '0 0 10px', fontSize: 12, color: muted, whiteSpace: 'pre-line' }}>{me.signupNote}</p>}
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} autoComplete="name" placeholder={getText('Tu nombre', 'Your name')} style={input} />
                {fields.businessName !== 'off' && (
                  <input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} maxLength={160} autoComplete="organization" placeholder={fields.businessName === 'required' ? getText('Empresa o institución', 'Company or institution') : getText('Negocio (si compras para revender)', 'Business (if you buy to resell)')} style={input} />
                )}
                {fields.phone !== 'off' && (
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={30} type="tel" autoComplete="tel" placeholder={opt(fields.phone, 'Teléfono', 'Phone')} style={input} />
                )}
                {fields.taxId !== 'off' && (
                  <input value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} maxLength={40} placeholder={fields.taxId === 'optional' ? getText(`${taxIdLabel(me.country, getText)} (opcional)`, `${taxIdLabel(me.country, getText)} (optional)`) : taxIdLabel(me.country, getText)} style={input} />
                )}
                {fields.address !== 'off' && (
                  <>
                    <input value={delivery.address} onChange={(e) => setDelivery({ ...delivery, address: e.target.value })} maxLength={250} autoComplete="street-address" placeholder={opt(fields.address, 'Dirección de entrega', 'Delivery address')} style={input} />
                    <button type="button" onClick={locateMe} disabled={locating} style={{ ...input, textAlign: 'left', cursor: 'pointer', color: delivery.gps ? accent : ink }}>
                      {delivery.gps
                        ? getText('✓ Ubicación guardada (toca para actualizarla)', '✓ Location saved (tap to update)')
                        : locating
                          ? getText('Buscando tu ubicación…', 'Finding your location…')
                          : getText('📍 Usar mi ubicación actual', '📍 Use my current location')}
                    </button>
                  </>
                )}
                {fields.deliveryFrequency !== 'off' && (
                  <select value={delivery.frequency} onChange={(e) => setDelivery({ ...delivery, frequency: e.target.value as typeof delivery.frequency })} style={input}>
                    <option value="">{getText('¿Cada cuánto necesitas entregas?', 'How often do you need deliveries?')}</option>
                    <option value="daily">{getText('Todos los días', 'Every day')}</option>
                    <option value="weekly">{getText('Cada semana', 'Every week')}</option>
                    <option value="on_demand">{getText('Cuando lo pida', 'On demand')}</option>
                  </select>
                )}
                {fields.credit !== 'off' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 8 }}>
                    <input type="checkbox" checked={delivery.credit} onChange={(e) => setDelivery({ ...delivery, credit: e.target.checked })} />
                    {getText('Quiero solicitar crédito (el negocio lo revisa)', 'I want to request credit (the business reviews it)')}
                  </label>
                )}
                {fields.message !== 'off' && (
                  <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} maxLength={500} rows={2} placeholder={opt(fields.message, 'Mensaje para el negocio', 'Message to the business')} style={{ ...input, resize: 'vertical' }} />
                )}
                <button type="button" disabled={busy} onClick={submitJoin} style={{ ...primary, opacity: busy ? 0.6 : 1 }}>
                  {me.signupMode === 'open' ? getText('Hacerme miembro', 'Become a member') : getText('Enviar solicitud', 'Send request')}
                </button>
              </>
            ) : me.status === 'pending' ? (
              <p role="status" style={{ fontSize: 14, lineHeight: 1.5, background: 'rgba(245,158,11,0.12)', padding: '12px 14px', borderRadius: 12 }}>
                ⏳ {getText('Tu solicitud está en revisión. Mientras tanto ves el precio público.', 'Your request is under review. Meanwhile you see the public price.')}
              </p>
            ) : (
              <p role="status" style={{ fontSize: 14, lineHeight: 1.5, background: 'rgba(16,185,129,0.12)', padding: '12px 14px', borderRadius: 12 }}>
                ✅ {me.priceListName
                  ? getText('Ya tienes tu precio de cliente.', 'You have your customer price.')
                  : getText('Eres miembro. El negocio todavía no te asignó una lista de precios.', "You're a member. The business hasn't assigned you a price list yet.")}
                {me.minOrderAmount ? <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: muted }}>{getText(`Pedido mínimo: ${fmt.format(me.minOrderAmount)}`, `Minimum order: ${fmt.format(me.minOrderAmount)}`)}</span> : null}
              </p>
            )}

            {error && <p style={{ margin: '10px 0 0', fontSize: 12, color: '#b91c1c' }}>{error}</p>}

            {quotes.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700 }}>{getText('Mis cotizaciones', 'My quotes')}</p>
                <StoreQuotesList quotes={quotes} language={language} getText={getText} country={country} ink={ink} muted={muted} border={border} accent={accent} />
              </div>
            )}

            {orders && orders.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700 }}>{getText('Mis pedidos', 'My orders')}</p>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {orders.map((o) => (
                    <li key={o.id} style={{ borderTop: `1px solid ${border}`, padding: '10px 0', display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                      <span>
                        {new Date(o.createdAt).toLocaleDateString(language === 'en' ? 'en-US' : 'es', { day: 'numeric', month: 'short' })}
                        {' · '}{o.itemCount} {getText(o.itemCount === 1 ? 'artículo' : 'artículos', o.itemCount === 1 ? 'item' : 'items')}
                        {' · '}<span style={{ color: muted }}>{STATUS_LABEL[o.status]?.[language] ?? o.status}</span>
                      </span>
                      <span style={{ whiteSpace: 'nowrap' }}>
                        <strong>{fmt.format(o.total)}</strong>
                        {o.trackingToken && (
                          <a href={`/t/${o.trackingToken}`} style={{ marginLeft: 8, color: ink, textDecoration: 'underline' }}>{getText('Ver', 'View')}</a>
                        )}
                        {onReorder && o.status !== 'Canceled' && (o.items?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => onReorder(o)}
                            style={{ marginLeft: 8, background: 'none', border: 0, padding: 0, color: ink, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontSize: 13 }}
                          >
                            {getText('Repetir', 'Reorder')}
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {me && me.status === 'approved' && !(orders && orders.length > 0) && (
              <div style={{ marginTop: 20 }}>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700 }}>{getText('Mis pedidos', 'My orders')}</p>
                {orders === null ? (
                  <p style={{ margin: 0, fontSize: 13, color: muted }}>{getText('Cargando…', 'Loading…')}</p>
                ) : orders.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: muted }}>
                    {getText('Aún no tienes pedidos con esta cuenta. Cuando hagas uno aparecerá aquí.', "You don't have orders on this account yet. Your next order will show up here.")}
                  </p>
                ) : null}
              </div>
            )}

            <button type="button" onClick={() => account.signOut()} style={{ ...secondary, marginTop: 18, minHeight: 40, fontSize: 13 }}>
              {getText('Cerrar sesión', 'Sign out')}
            </button>
          </>
        )}
        {!token && error && <p style={{ margin: '10px 0 0', fontSize: 12, color: '#b91c1c' }}>{error}</p>}
      </div>
    </div>
  );
}
