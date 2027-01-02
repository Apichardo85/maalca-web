'use client';

import { useEffect, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { CHANNEL_LABELS, fromTimeInput, toTimeInput, type CargoRate, type PickupChannel, type PickupRequest, type ServiceZone } from '@/lib/embarques';
import { card, hint, input, jsonInit, label, outlineBtn, parseAmount, primaryBtn, type Notify } from './ui';
import { X } from 'lucide-react';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  zones: ServiceZone[];
  rates: CargoRate[];
  /** Null = solicitud nueva a nombre de un cliente. */
  request: PickupRequest | null;
  idRequired: boolean;
  notify: Notify;
  onCancel: () => void;
  onSaved: () => void;
}

const OTHER = 'other';

interface Line {
  key: number;
  /** Id de tarifa, OTHER ("otra cosa") o '' sin elegir. */
  rate: string;
  quantity: string;
  description: string;
  unitPrice: string;
}

const OPERATOR_CHANNELS: PickupChannel[] = ['phone', 'counter', 'operator'];

export function RequestForm({ slug, currency, zones, rates, request, idRequired, notify, onCancel, onSaved }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const pickedUp = request?.status === 'picked_up';
  // La misma clave en cada intento: si la red falla después de guardar, reintentar no crea otra solicitud.
  const idempotencyKey = useRef(crypto.randomUUID());
  const nextKey = useRef(1);
  const [saving, setSaving] = useState(false);

  const options = (purpose: 'pickup' | 'destination', current: string | null | undefined) =>
    zones.filter((z) => z.purpose === purpose && (z.isActive || z.id === current));
  const pickupZones = options('pickup', request?.pickupZoneId);
  const destinations = options('destination', request?.destinationZoneId);

  const [initial] = useState(() => ({
    fields: {
      senderName: request?.senderName ?? '',
      senderPhone: request?.senderPhone ?? '',
      senderAddress: request?.senderAddress ?? '',
      senderEmail: request?.senderEmail ?? '',
      recipientName: request?.recipientName ?? '',
      recipientPhone: request?.recipientPhone ?? '',
      recipientIdNumber: request?.recipientIdNumber ?? '',
      pickupZoneId: request?.pickupZoneId ?? (!request && pickupZones.length === 1 ? pickupZones[0].id : ''),
      destinationZoneId: request?.destinationZoneId ?? (!request && destinations.length === 1 ? destinations[0].id : ''),
      preferredDate: request?.preferredDate ?? '',
      windowStart: toTimeInput(request?.windowStart),
      windowEnd: toTimeInput(request?.windowEnd),
    },
    lines: request
      ? request.lines.map<Line>((l, i) => ({ key: -1 - i, rate: l.cargoRateId ?? OTHER, quantity: String(l.quantity), description: l.description, unitPrice: l.unitPrice != null ? String(l.unitPrice) : '' }))
      : [{ key: 0, rate: '', quantity: '1', description: '', unitPrice: '' }],
  }));
  const [f, setF] = useState(initial.fields);
  const [lines, setLines] = useState<Line[]>(initial.lines);
  const [channel, setChannel] = useState<PickupChannel>('phone');

  const rateById = new Map(rates.map((r) => [r.id, r]));
  const usedRates = new Set(initial.lines.map((l) => l.rate));
  const fits = (r: CargoRate, zoneId: string) => !r.destinationZoneId || r.destinationZoneId === zoneId;
  const rateOptions = rates.filter((r) => (r.isActive || usedRates.has(r.id)) && fits(r, f.destinationZoneId));
  /** Lo que se cotiza a mano: "otra cosa" y las tarifas con foto. */
  const isQuoted = (l: Line) => l.rate === OTHER || rateById.get(l.rate)?.unit === 'photo';

  // Las tarifas las suma el API (el mismo cálculo del formulario público). Aquí solo se añade lo que el operador cotiza a
  // mano, que el API no conoce hasta guardar. Si no responde, el estimado no se muestra y guardar funciona igual.
  const [quote, setQuote] = useState<{ total: number; registeredTotal: number | null; isValid: boolean } | null>(null);
  const priced = lines
    .filter((l) => l.rate && !isQuoted(l) && (parseAmount(l.quantity) ?? 0) > 0)
    .map((l) => ({ cargoRateId: l.rate, quantity: parseAmount(l.quantity) }));
  const estimateBody = !pickedUp && priced.length > 0 ? JSON.stringify({ lines: priced, destinationZoneId: f.destinationZoneId || null }) : null;
  useEffect(() => {
    setQuote(null);
    if (!estimateBody) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/space/${slug}/embarques/estimate`, { ...jsonInit('POST', JSON.parse(estimateBody)), signal: abort.signal });
        if (res.ok) setQuote(await res.json());
      } catch {
        /* sin estimado */
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [slug, estimateBody]);

  const byHand = lines.filter(isQuoted).reduce((sum, l) => sum + (parseAmount(l.unitPrice) ?? 0) * (parseAmount(l.quantity) ?? 0), 0);
  const ratesTotal = quote?.isValid ? ((request?.isRegistered ? quote.registeredTotal : null) ?? quote.total) : null;
  const estimate = estimateBody === null ? byHand : ratesTotal === null ? null : ratesTotal + byHand;
  const toQuote = lines.some((l) => isQuoted(l) && parseAmount(l.unitPrice) === null);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const setLine = (key: number, patch: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function changeDestination(zoneId: string) {
    setF({ ...f, destinationZoneId: zoneId });
    // Una tarifa de otro destino ya no vale: se suelta para que la elijan de nuevo en vez de fallar al guardar.
    setLines(lines.map((l) => { const r = rateById.get(l.rate); return r && !fits(r, zoneId) ? { ...l, rate: '' } : l; }));
  }

  async function save() {
    const missing = !f.senderName.trim() || !f.senderPhone.trim() || !f.senderAddress.trim() || !f.recipientName.trim();
    if (missing) {
      notify.error(getText('Faltan datos de quien envía o el nombre de quien recibe.', 'Sender details or the recipient’s name are missing.'));
      return;
    }
    if (!pickedUp && !request && (!f.pickupZoneId || !f.destinationZoneId)) {
      notify.error(getText('Elige la zona de recogida y el destino.', 'Choose the pickup zone and the destination.'));
      return;
    }
    if (!pickedUp && lines.some((l) => !l.rate || !((parseAmount(l.quantity) ?? 0) > 0) || (l.rate === OTHER && !l.description.trim()))) {
      notify.error(getText('Completa cada línea: qué envía y cuánto.', 'Complete every line: what’s being sent and how many.'));
      return;
    }
    const body: Record<string, unknown> = {};
    const linesBody = lines.map((l) => ({
      cargoRateId: l.rate === OTHER ? null : l.rate,
      quantity: parseAmount(l.quantity),
      description: isQuoted(l) ? l.description.trim() || null : null,
      unitPrice: isQuoted(l) ? parseAmount(l.unitPrice) : null,
    }));
    // Al editar solo viaja lo que cambió: el API rechaza tocar lo ya recogido y no debe recotizar sin motivo.
    for (const k of Object.keys(f) as (keyof typeof f)[]) {
      if (request && f[k] === initial.fields[k]) continue;
      if (k === 'windowStart' || k === 'windowEnd') body[k] = fromTimeInput(f[k]);
      else if (k === 'preferredDate' || k === 'pickupZoneId' || k === 'destinationZoneId') body[k] = f[k] || null;
      else body[k] = f[k].trim();
    }
    if (!request || JSON.stringify(lines) !== JSON.stringify(initial.lines)) body.lines = linesBody;
    if (!request) Object.assign(body, { channel, idempotencyKey: idempotencyKey.current });
    if (request && Object.keys(body).length === 0) {
      onCancel();
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests${request ? `/${request.id}` : ''}`, jsonInit(request ? 'PATCH' : 'POST', body));
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar la solicitud.', "Couldn't save the request.")));
        return;
      }
      const saved: PickupRequest = await res.json();
      notify.success(getText(`Solicitud ${saved.displayCode} guardada.`, `Request ${saved.displayCode} saved.`));
      onSaved();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  const text = (k: keyof typeof f, es: string, en: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, locked = pickedUp, wide = false) => (
    <label className={`${label} ${wide ? 'col-span-2' : 'col-span-2 sm:col-span-1'}`}>
      {getText(es, en)}
      <input value={f[k]} onChange={set(k)} disabled={locked} className={`${input} mt-1`} {...props} />
    </label>
  );
  const zoneSelect = (value: string, onChange: (v: string) => void, list: ServiceZone[], text_: string) => (
    <label className={`${label} col-span-2 sm:col-span-1`}>
      {text_}
      <select value={value} disabled={pickedUp} onChange={(e) => onChange(e.target.value)} className={`${input} mt-1`}>
        <option value="">{getText('Elige una zona', 'Choose a zone')}</option>
        {list.map((z) => (<option key={z.id} value={z.id}>{language === 'en' && z.nameEn ? z.nameEn : z.name}</option>))}
      </select>
    </label>
  );

  return (
    <div className={`${card} space-y-5 p-4`}>
      <h2 className="text-base font-semibold">
        {request ? `${getText('Solicitud', 'Request')} ${request.displayCode}` : getText('Cargar a nombre de un cliente', 'Add for a customer')}
      </h2>
      {pickedUp && <p className={hint}>{getText('Ya se recogió: solo se completan los datos de quien recibe.', 'Already picked up: only the recipient’s details can be completed.')}</p>}

      {!request && (
        <fieldset>
          <legend className={label}>{getText('¿Cómo llegó?', 'How did it come in?')}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {OPERATOR_CHANNELS.map((c) => (
              <button key={c} type="button" aria-pressed={channel === c} onClick={() => setChannel(c)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${channel === c ? 'border-brand-primary text-brand-primary' : 'border-border text-text-secondary'}`}>
                {CHANNEL_LABELS[c][language]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <h3 className="text-sm font-semibold">{getText('Quien envía', 'Sender')}</h3>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {text('senderName', 'Nombre', 'Name')}
          {text('senderPhone', 'Teléfono', 'Phone', { type: 'tel' })}
          {text('senderAddress', 'Dirección de recogida', 'Pickup address', {}, pickedUp, true)}
          {text('senderEmail', 'Correo (opcional)', 'Email (optional)', { type: 'email' })}
          {zoneSelect(f.pickupZoneId, (v) => setF({ ...f, pickupZoneId: v }), pickupZones, getText('Zona de recogida', 'Pickup zone'))}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold">{getText('Quien recibe', 'Recipient')}</h3>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {text('recipientName', 'Nombre', 'Name', {}, false)}
          {text('recipientPhone', 'Teléfono (opcional)', 'Phone (optional)', { type: 'tel' }, false)}
          {text('recipientIdNumber', idRequired ? 'Cédula' : 'Cédula (opcional por ahora)', idRequired ? 'ID number' : 'ID number (optional for now)', {}, false)}
          {zoneSelect(f.destinationZoneId, changeDestination, destinations, getText('Destino', 'Destination'))}
        </div>
      </div>

      {!pickedUp && (
        <>
          <div>
            <h3 className="text-sm font-semibold">{getText('Qué envía', 'What’s being sent')}</h3>
            <ul className="mt-2 space-y-3">
              {lines.map((l) => (
                <li key={l.key} className="grid grid-cols-[1fr_5.5rem_auto] items-end gap-2">
                  <label className={label}>
                    {getText('Tarifa', 'Rate')}
                    <select value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value, description: '', unitPrice: '' })} className={`${input} mt-1`}>
                      <option value="">{getText('Elige', 'Choose')}</option>
                      {rateOptions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {language === 'en' && r.nameEn ? r.nameEn : r.name}
                          {r.unit !== 'photo' ? ` · ${fmt.format(r.price)}` : ''}
                        </option>
                      ))}
                      <option value={OTHER}>{getText('Otra cosa', 'Something else')}</option>
                    </select>
                  </label>
                  <label className={label}>
                    {rateById.get(l.rate)?.unit === 'cubic_foot' ? getText('Pies cúbicos', 'Cubic feet') : getText('Cantidad', 'Quantity')}
                    <input inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} className={`${input} mt-1`} />
                  </label>
                  <button type="button" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} disabled={lines.length === 1} aria-label={getText('Quitar línea', 'Remove line')} className={`${outlineBtn} h-11`}>
                    <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  {isQuoted(l) && (
                    <div className="col-span-3 grid grid-cols-[1fr_8rem] gap-2">
                      <label className={label}>
                        {getText('Descripción', 'Description')}
                        <input value={l.description} maxLength={200} onChange={(e) => setLine(l.key, { description: e.target.value })} className={`${input} mt-1`} />
                      </label>
                      <label className={label}>
                        {getText('Precio c/u', 'Price each')}
                        <input inputMode="decimal" value={l.unitPrice} placeholder={getText('Por cotizar', 'To quote')} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} className={`${input} mt-1`} />
                      </label>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => setLines([...lines, { key: nextKey.current++, rate: '', quantity: '1', description: '', unitPrice: '' }])} className={outlineBtn}>
                + {getText('Agregar línea', 'Add line')}
              </button>
              {estimate !== null && (
                <p className="text-sm">
                  {getText('Estimado', 'Estimate')}: <strong>{fmt.format(estimate)}</strong>
                  {toQuote && <span className="text-text-muted"> + {getText('por cotizar', 'to be quoted')}</span>}
                </p>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold">{getText('Cuándo puede (opcional)', 'When it suits them (optional)')}</h3>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className={`${label} col-span-2 sm:col-span-1`}>{getText('Fecha', 'Date')}<input type="date" value={f.preferredDate} onChange={set('preferredDate')} className={`${input} mt-1`} /></label>
              <label className={label}>{getText('Desde', 'From')}<input type="time" value={f.windowStart} onChange={set('windowStart')} className={`${input} mt-1`} /></label>
              <label className={label}>{getText('Hasta', 'To')}<input type="time" value={f.windowEnd} onChange={set('windowEnd')} className={`${input} mt-1`} /></label>
            </div>
          </div>
        </>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={saving} className={primaryBtn}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar solicitud', 'Save request')}</button>
        <button type="button" onClick={onCancel} disabled={saving} className={outlineBtn}>{getText('Cancelar', 'Cancel')}</button>
      </div>
    </div>
  );
}
