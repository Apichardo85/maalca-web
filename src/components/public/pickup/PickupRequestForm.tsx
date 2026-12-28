'use client';

// Solicitar recogida, sin registro (/[slug]/recogida y /[slug]/r/[code]). El precio lo calcula siempre el API; aquí solo se
// muestra rotulado como estimado. Una idempotencyKey por formulario: el doble toque o el reintento no crean otra solicitud.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDay, formatWindow } from '@/lib/embarques';
import { formatPhoneInput, isValidPhone, normalizePhone, PHONE_INPUT_PROPS } from '@/lib/phone';
import { localName, moneyFormat, readClaims, saveClaim, type PendingClaim, type PickupEstimate, type PickupFormData, type PickupResult, type PublicRate } from '@/lib/pickup-public';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { PickupConfirmation } from './PickupConfirmation';
import { accentBtn, field, ghostBtn, panel, PickupShell } from './PickupShell';

const OTHER_DATE = 'other';
const WINDOWS: Record<string, [string, string]> = { morning: ['08:00:00', '12:00:00'], afternoon: ['12:00:00', '17:00:00'] };
const EMPTY = {
  zone: '', date: '', window: '', destination: '',
  senderName: '', senderPhone: '', senderAddress: '', senderEmail: '',
  recipientName: '', recipientPhone: '', recipientId: '', website: '',
};
type Values = typeof EMPTY;
type Errors = Partial<Record<keyof Values | 'items' | 'other', string>>;

const newKey = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

export function PickupRequestForm({ data, routeCode }: { data: PickupFormData; routeCode?: string }) {
  const { business, routes, pickupZones, destinationZones, rates, selectedRoute } = data;
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const money = moneyFormat(business.currency);

  const [route, setRoute] = useState(selectedRoute?.code ?? (routes.length ? '' : OTHER_DATE));
  const [v, setV] = useState<Values>(EMPTY);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [others, setOthers] = useState<{ description: string; quantity: string }[]>([]);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [estimate, setEstimate] = useState<PickupEstimate | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ result: PendingClaim; openAccount: boolean } | null>(null);
  const [today, setToday] = useState<string>();
  const key = useRef('');
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    key.current = newKey();
    const d = new Date();
    setToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    // Vuelve de iniciar sesión (useStoreAccount regresa con ?cuenta=1): se retoma la confirmación donde estaba.
    if (new URLSearchParams(window.location.search).get('cuenta') === '1') {
      const last = readClaims(business.slug).at(-1);
      if (last) setDone({ result: last, openAccount: true });
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [business.slug]);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const set = (patch: Partial<Values>) => {
    setV((x) => ({ ...x, ...patch }));
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };

  // Una tarifa atada a un destino solo se ofrece para ese destino.
  const visible = useMemo(() => rates.filter((r) => !r.destinationZoneId || r.destinationZoneId === v.destination), [rates, v.destination]);
  const num = (t: string | undefined) => {
    const n = Number((t ?? '').replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const lines = useMemo(
    () => [
      ...visible.filter((r) => num(qty[r.id])).map((r) => ({ cargoRateId: r.id as string | null, quantity: num(qty[r.id]) })),
      ...others.filter((o) => o.description.trim()).map((o) => ({ cargoRateId: null as string | null, quantity: num(o.quantity) || 1, description: o.description.trim() })),
    ],
    [visible, qty, others],
  );
  const wantsPhoto = others.length > 0 || visible.some((r) => r.unit === 'photo' && num(qty[r.id]));

  const estimateBody = JSON.stringify({ lines, destinationZoneId: v.destination || null });
  const hasLines = lines.length > 0;
  useEffect(() => {
    if (!hasLines) {
      setEstimate(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/public/affiliates/${encodeURIComponent(business.slug)}/pickup/estimate`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: estimateBody, signal: ctrl.signal,
        });
        setEstimate(res.ok ? await res.json() : null);
      } catch {
        if (!ctrl.signal.aborted) setEstimate(null);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [estimateBody, hasLines, business.slug]);

  function validate(): Errors {
    const need = getText('Falta este dato.', 'This is required.');
    const badPhone = getText('Escribe el teléfono con su código de área.', 'Enter the phone with its area code.');
    const e: Errors = {};
    if (!route) e.zone = getText('Elige una ruta o “Otra fecha”.', 'Choose a route or “Another date”.');
    if (route === OTHER_DATE && !v.zone) e.zone = need;
    if (!v.destination) e.destination = need;
    if (others.some((o) => !o.description.trim())) e.other = getText('Describe qué es, o quítalo.', 'Describe it, or remove it.');
    if (!hasLines && !e.other) e.items = getText('Agrega al menos un bulto.', 'Add at least one package.');
    if (!v.senderName.trim()) e.senderName = need;
    if (!isValidPhone(v.senderPhone)) e.senderPhone = v.senderPhone ? badPhone : need;
    if (!v.senderAddress.trim()) e.senderAddress = need;
    if (v.senderEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.senderEmail.trim())) e.senderEmail = getText('Escribe un correo válido.', 'Enter a valid email.');
    if (!v.recipientName.trim()) e.recipientName = need;
    if (v.recipientPhone && !isValidPhone(v.recipientPhone)) e.recipientPhone = badPhone;
    if (data.recipientIdRequired && !v.recipientId.trim()) e.recipientId = need;
    return e;
  }

  async function uploadPhoto(): Promise<string | null> {
    if (!photo || !wantsPhoto) return null;
    if (uploaded.current?.file === photo.file) return uploaded.current.path;
    const blob = await shrinkPhoto(photo.file);
    const form = new FormData();
    form.append('file', new File([blob], 'foto', { type: blob.type || photo.file.type }));
    const res = await fetch(`/api/public/affiliates/${encodeURIComponent(business.slug)}/pickup/photo`, { method: 'POST', body: form });
    if (!res.ok) throw new Error('photo');
    const { path } = (await res.json()) as { path: string };
    uploaded.current = { file: photo.file, path };
    return path;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (sending) return;
    const found = validate();
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => {
        const bad = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]');
        bad?.scrollIntoView({ block: 'center' });
        bad?.focus({ preventScroll: true });
      });
      return;
    }
    setSending(true);
    try {
      const photoPath = await uploadPhoto();
      const window_ = WINDOWS[v.window];
      const res = await fetch(`/api/public/affiliates/${encodeURIComponent(business.slug)}/pickup/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: key.current,
          senderName: v.senderName.trim(), senderPhone: normalizePhone(v.senderPhone), senderAddress: v.senderAddress.trim(), senderEmail: v.senderEmail.trim() || null,
          recipientName: v.recipientName.trim(), recipientPhone: v.recipientPhone ? normalizePhone(v.recipientPhone) : null, recipientIdNumber: v.recipientId.trim() || null,
          destinationZoneId: v.destination,
          lines, photoPath, website: v.website || null,
          ...(route === OTHER_DATE
            ? { pickupZoneId: v.zone, preferredDate: v.date || null, windowStart: window_?.[0] ?? null, windowEnd: window_?.[1] ?? null }
            : { routeCode: route }),
        }),
      });
      if (!res.ok) {
        const message = (await res.json().catch(() => null))?.error?.message;
        setFailure(
          res.status === 429
            ? getText('Hay muchas solicitudes en este momento. Inténtalo en unos minutos.', 'There are too many requests right now. Try again in a few minutes.')
            : (language === 'es' && typeof message === 'string' && message) || getText('No pudimos enviar la solicitud. Revisa los datos e inténtalo de nuevo.', "We couldn't send your request. Check the details and try again."),
        );
        return;
      }
      const result: PickupResult = await res.json();
      const claim: PendingClaim = { ...result, registeredTotal: estimate?.registeredTotal ?? null, savedAt: Date.now() };
      if (result.claimToken) saveClaim(business.slug, claim);
      setDone({ result: claim, openAccount: false });
      window.scrollTo(0, 0);
    } catch (err) {
      setFailure(
        err instanceof Error && err.message === 'photo'
          ? getText('No pudimos subir la foto. Prueba con otra o quítala.', "We couldn't upload the photo. Try another one or remove it.")
          : getText('Sin conexión. Tus datos siguen aquí: inténtalo de nuevo.', 'No connection. Your details are still here: try again.'),
      );
    } finally {
      setSending(false);
    }
  }

  function another() {
    key.current = newKey();
    uploaded.current = null;
    // Quien envía suele ser el mismo; lo demás empieza limpio.
    setV((x) => ({ ...EMPTY, senderName: x.senderName, senderPhone: x.senderPhone, senderAddress: x.senderAddress, senderEmail: x.senderEmail }));
    setQty({});
    setOthers([]);
    setPhoto(null);
    setDone(null);
    window.scrollTo(0, 0);
  }

  if (done) {
    return (
      <PickupShell business={business}>
        <PickupConfirmation key={done.result.claimToken} business={business} result={done.result} openAccount={done.openAccount} email={v.senderEmail.trim()} onAnother={another} />
      </PickupShell>
    );
  }

  const err = (k: keyof Errors) => errors[k] && <span role="alert" className="mt-1 block text-sm font-normal text-red-600 dark:text-red-400">{errors[k]}</span>;
  const labelCls = 'block text-sm font-medium text-text-secondary';
  const optional = <span className="font-normal text-text-muted"> ({getText('opcional', 'optional')})</span>;
  const text = (k: keyof Values, es: string, en: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, opt = false) => (
    <label className={labelCls}>
      {getText(es, en)}{opt && optional}
      <input {...props} value={v[k]} aria-invalid={!!errors[k]} onChange={(e) => set({ [k]: props.type === 'tel' ? formatPhoneInput(e.target.value) : e.target.value })} className={field} />
      {err(k)}
    </label>
  );
  const zoneOptions = (list: PickupFormData['pickupZones']) => (
    <>
      <option value="">{getText('Elige una', 'Choose one')}</option>
      {list.map((z) => <option key={z.id} value={z.id}>{localName(z, language)}</option>)}
    </>
  );
  const unitPrice = (r: PublicRate) =>
    r.unit === 'photo' ? getText('Se cotiza con foto', 'Quoted from a photo') : `${money.format(r.price)} ${r.unit === 'cubic_foot' ? getText('por pie cúbico', 'per cubic foot') : getText('c/u', 'each')}`;
  const step = (id: string, by: number) => {
    setQty((q) => ({ ...q, [id]: String(Math.max(0, num(q[id]) + by) || '') }));
    setErrors((e) => ({ ...e, items: undefined }));
  };
  const closed = routeCode && !selectedRoute;
  const canRequest = destinationZones.length > 0 && (routes.length > 0 || pickupZones.length > 0);

  return (
    <PickupShell business={business}>
      <form ref={formRef} onSubmit={submit} noValidate className="mx-auto max-w-xl space-y-4 px-4 pb-36 pt-6">
        <div>
          <h1 className="text-2xl font-bold">{getText('Solicitar recogida', 'Request a pickup')}</h1>
          <p className="mt-1 text-sm text-text-secondary">{getText('Sin registro. Te damos un número y un enlace para seguir tu envío.', 'No sign-up. You get a number and a link to track your shipment.')}</p>
        </div>

        {closed && (
          <p role="status" className="rounded-2xl bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            {getText('Esa ruta ya no recibe solicitudes. Elige otra o dinos cuándo te conviene.', 'That route is no longer taking requests. Choose another one or tell us when works for you.')}
          </p>
        )}
        {!canRequest && <p className={`${panel} text-sm`}>{getText('Este negocio todavía no recibe solicitudes por aquí. Escríbele directamente.', "This business isn't taking requests here yet. Contact them directly.")}</p>}

        {canRequest && (
          <>
            <section className={panel}>
              <h2 className="font-semibold">{getText('Cuándo pasamos', 'When we come')}</h2>
              {routes.length > 0 && (
                <div className="mt-3 space-y-2" role="radiogroup" aria-label={getText('Ruta', 'Route')}>
                  {[...routes.map((r) => ({ value: r.code, title: r.name, detail: [formatDay(r.date, language), formatWindow(r.windowStart, r.windowEnd)].filter(Boolean).join(' · ') })),
                    ...(pickupZones.length ? [{ value: OTHER_DATE, title: getText('Otra fecha', 'Another date'), detail: getText('Dinos tu zona y cuándo te conviene', 'Tell us your area and when works for you') }] : [])].map((o) => (
                    <label key={o.value} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${route === o.value ? 'border-[var(--eb-accent)] bg-[var(--eb-accent-soft)]' : 'border-border'}`}>
                      <input type="radio" name="route" value={o.value} checked={route === o.value} data-invalid={!route && !!errors.zone} onChange={() => { setRoute(o.value); setErrors((e) => ({ ...e, zone: undefined })); }} className="h-5 w-5 shrink-0 accent-[var(--eb-accent)]" />
                      <span className="min-w-0">
                        <span className="block font-medium">{o.title}</span>
                        <span className="block text-sm text-text-secondary">{o.detail}</span>
                      </span>
                    </label>
                  ))}
                  {!route && err('zone')}
                </div>
              )}
              {route === OTHER_DATE && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={`${labelCls} sm:col-span-2`}>
                    {getText('Tu zona', 'Your area')}
                    <select value={v.zone} aria-invalid={!!errors.zone} onChange={(e) => set({ zone: e.target.value })} className={field}>{zoneOptions(pickupZones)}</select>
                    {err('zone')}
                  </label>
                  {text('date', 'Fecha', 'Date', { type: 'date', min: today }, true)}
                  <label className={labelCls}>
                    {getText('Horario', 'Time')}{optional}
                    <select value={v.window} onChange={(e) => set({ window: e.target.value })} className={field}>
                      <option value="">{getText('A cualquier hora', 'Any time')}</option>
                      <option value="morning">{getText('Mañana (8:00 AM – 12:00 PM)', 'Morning (8:00 AM – 12:00 PM)')}</option>
                      <option value="afternoon">{getText('Tarde (12:00 PM – 5:00 PM)', 'Afternoon (12:00 PM – 5:00 PM)')}</option>
                    </select>
                  </label>
                </div>
              )}
            </section>

            <section className={panel}>
              <h2 className="font-semibold">{getText('Qué envías', 'What you are sending')}</h2>
              <label className={`${labelCls} mt-3`}>
                {getText('Destino en República Dominicana', 'Destination in the Dominican Republic')}
                <select value={v.destination} aria-invalid={!!errors.destination} onChange={(e) => set({ destination: e.target.value })} className={field}>{zoneOptions(destinationZones)}</select>
                {err('destination')}
              </label>
              <ul className="mt-3 divide-y divide-border">
                {visible.map((r) => {
                  const name = localName(r, language);
                  const promo = language === 'en' && r.promoNoteEn ? r.promoNoteEn : r.promoNote;
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-medium">{name}</p>
                        <p className="text-sm text-text-secondary">{unitPrice(r)}</p>
                        {promo && <p className="text-sm font-medium text-[var(--eb-accent-text)]">{promo}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => step(r.id, -1)} disabled={!num(qty[r.id])} aria-label={getText(`Quitar ${name}`, `Remove ${name}`)} className="h-11 w-11 rounded-full border border-border text-xl disabled:opacity-40">−</button>
                        <input
                          inputMode={r.unit === 'cubic_foot' ? 'decimal' : 'numeric'}
                          value={qty[r.id] ?? ''}
                          placeholder="0"
                          aria-label={getText(`Cantidad de ${name}`, `Quantity of ${name}`)}
                          onChange={(e) => {
                            const t = e.target.value.replace(r.unit === 'cubic_foot' ? /[^\d.,]/g : /\D/g, '').slice(0, 6);
                            setQty((q) => ({ ...q, [r.id]: t }));
                            setErrors((x) => ({ ...x, items: undefined }));
                          }}
                          className="h-11 w-14 rounded-lg border border-border bg-surface text-center text-base text-text-primary placeholder:text-text-muted"
                        />
                        <button type="button" onClick={() => step(r.id, 1)} aria-label={getText(`Agregar ${name}`, `Add ${name}`)} className="h-11 w-11 rounded-full border border-border text-xl">+</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {others.map((o, i) => (
                <div key={i} className="mt-3 rounded-xl border border-border p-3">
                  <div className="flex gap-2">
                    <label className={`${labelCls} min-w-0 flex-1`}>
                      {getText('Qué es', 'What is it')}
                      <input value={o.description} maxLength={160} aria-invalid={!!errors.other && !o.description.trim()} placeholder={getText('Bicicleta, nevera, mueble…', 'Bicycle, fridge, furniture…')} onChange={(e) => { setOthers((l) => l.map((x, j) => (j === i ? { ...x, description: e.target.value } : x))); setErrors((x) => ({ ...x, other: undefined, items: undefined })); }} className={field} />
                    </label>
                    <label className={`${labelCls} w-20`}>
                      {getText('Cantidad', 'Quantity')}
                      <input inputMode="numeric" value={o.quantity} onChange={(e) => setOthers((l) => l.map((x, j) => (j === i ? { ...x, quantity: e.target.value.replace(/\D/g, '').slice(0, 4) } : x)))} className={field} />
                    </label>
                  </div>
                  <button type="button" onClick={() => setOthers((l) => l.filter((_, j) => j !== i))} className="mt-2 min-h-11 text-sm font-semibold underline">{getText('Quitar', 'Remove')}</button>
                </div>
              ))}
              {err('other')}
              {others.length < 5 && (
                <button type="button" onClick={() => setOthers((l) => [...l, { description: '', quantity: '1' }])} className={`${ghostBtn} mt-3 w-full`}>
                  + {getText('Otra cosa (se cotiza)', 'Something else (we quote it)')}
                </button>
              )}
              {wantsPhoto && (
                <div className="mt-3">
                  {photo ? (
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.url} alt={getText('Tu foto', 'Your photo')} className="h-20 w-20 rounded-xl border border-border object-cover" />
                      <button type="button" onClick={() => setPhoto(null)} className="min-h-11 text-sm font-semibold underline">{getText('Quitar foto', 'Remove photo')}</button>
                    </div>
                  ) : (
                    <label className={`${ghostBtn} w-full cursor-pointer focus-within:ring-2 focus-within:ring-[var(--eb-accent)]`}>
                      📷 {getText('Agregar foto para cotizar', 'Add a photo for the quote')}
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto({ file: f, url: URL.createObjectURL(f) }); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
              )}
              {errors.items && <p tabIndex={-1} aria-invalid="true" className="outline-none">{err('items')}</p>}
            </section>

            <section className={`${panel} space-y-3`}>
              <h2 className="font-semibold">{getText('Quien envía', 'Sender')}</h2>
              {text('senderName', 'Nombre', 'Name', { autoComplete: 'name', maxLength: 120 })}
              {text('senderPhone', 'Teléfono', 'Phone', PHONE_INPUT_PROPS)}
              {text('senderAddress', 'Dirección de recogida', 'Pickup address', { autoComplete: 'street-address', maxLength: 300 })}
              {text('senderEmail', 'Correo', 'Email', { type: 'email', autoComplete: 'email', maxLength: 160 }, true)}
            </section>

            <section className={`${panel} space-y-3`}>
              <h2 className="font-semibold">{getText('Quien recibe en RD', 'Recipient in the DR')}</h2>
              {text('recipientName', 'Nombre', 'Name', { autoComplete: 'off', maxLength: 120 })}
              {text('recipientPhone', 'Teléfono', 'Phone', { ...PHONE_INPUT_PROPS, autoComplete: 'off' }, true)}
              {text('recipientId', 'Cédula', 'ID number (cédula)', { autoComplete: 'off', maxLength: 30 }, !data.recipientIdRequired)}
            </section>

            {/* Campo trampa: una persona no lo ve ni llega con el teclado; un bot lo llena. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label>Website<input tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => setV((x) => ({ ...x, website: e.target.value }))} /></label>
            </div>

            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
              {failure && <p role="alert" className="mx-auto mb-2 max-w-xl text-sm text-red-600 dark:text-red-400">{failure}</p>}
              <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
                <div className="min-w-0" aria-live="polite">
                  <p className="text-xs text-text-muted">{getText('Estimado', 'Estimate')}</p>
                  <p className="text-lg font-bold leading-tight">
                    {estimate ? money.format(estimate.total) : '—'}
                    {estimate?.needsQuote && <span className="block text-xs font-normal text-text-secondary">{getText('+ por cotizar', '+ to be quoted')}</span>}
                  </p>
                  {estimate && estimate.registeredTotal !== null && <p className="text-xs text-text-secondary">{getText('Con cuenta', 'With account')}: {money.format(estimate.registeredTotal)}</p>}
                </div>
                <button type="submit" disabled={sending} className={`${accentBtn} shrink-0`}>
                  {sending ? getText('Enviando…', 'Sending…') : getText('Solicitar recogida', 'Request pickup')}
                </button>
              </div>
            </div>
          </>
        )}
      </form>
    </PickupShell>
  );
}
