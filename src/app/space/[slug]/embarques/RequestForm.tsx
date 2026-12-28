'use client';

// Alta de una solicitud a nombre de un cliente (llamada, mostrador u operador) y corrección de una que ya existe.
// El precio lo calcula el API; aquí solo se le pone a lo que no está en el tarifario ("otra cosa").
import { useEffect, useMemo, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { CHANNEL_LABELS, UNIT_LABELS, toApiTime, toInputTime, type CargoRate, type PickupChannel, type PickupRequest, type ServiceZone } from '@/lib/embarques';
import { input, label, outlineBtn, panel, primaryBtn, smallBtn, type Notify } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  zones: ServiceZone[];
  rates: CargoRate[];
  idRequired: boolean;
  /** Con valor = se corrige esa solicitud. */
  request: PickupRequest | null;
  notify: Notify;
  onSaved: () => Promise<void>;
  onClose: () => void;
}

interface Line {
  key: string;
  rateId: string; // '' = otra cosa
  quantity: string;
  description: string;
  unitPrice: string;
}

interface Fields {
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  senderAddress: string;
  recipientName: string;
  recipientPhone: string;
  recipientIdNumber: string;
  pickupZoneId: string;
  destinationZoneId: string;
  preferredDate: string;
  windowStart: string;
  windowEnd: string;
}

interface Estimate {
  total: number;
  needsQuote: boolean;
  isValid: boolean;
}

const today = () => new Date().toLocaleDateString('en-CA');
const newKey = () => crypto.randomUUID();

export function RequestForm({ slug, currency, zones, rates, idRequired, request, notify, onSaved, onClose }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const closed = request?.status === 'picked_up';
  // Lo apagado sigue saliendo si la solicitud ya lo tenía: si no, el selector mostraría otra cosa.
  const pickupZones = zones.filter((z) => z.purpose === 'pickup' && (z.isActive || z.id === request?.pickupZoneId));
  const destinationZones = zones.filter((z) => z.purpose === 'destination' && (z.isActive || z.id === request?.destinationZoneId));
  const usedRates = new Set(request?.lines.map((l) => l.cargoRateId));
  const activeRates = rates.filter((r) => r.isActive || usedRates.has(r.id));

  // Una llave por formulario: tocar Guardar dos veces, o reintentar tras un corte, no crea dos solicitudes.
  const [idempotencyKey] = useState(newKey);
  const [channel, setChannel] = useState<Exclude<PickupChannel, 'link'>>('phone');
  const [initialFields] = useState<Fields>(() => ({
    senderName: request?.senderName ?? '',
    senderPhone: request?.senderPhone ?? '',
    senderEmail: request?.senderEmail ?? '',
    senderAddress: request?.senderAddress ?? '',
    recipientName: request?.recipientName ?? '',
    recipientPhone: request?.recipientPhone ?? '',
    recipientIdNumber: request?.recipientIdNumber ?? '',
    pickupZoneId: request?.pickupZoneId ?? (pickupZones.length === 1 ? pickupZones[0].id : ''),
    destinationZoneId: request?.destinationZoneId ?? (destinationZones.length === 1 ? destinationZones[0].id : ''),
    preferredDate: request?.preferredDate?.slice(0, 10) ?? '',
    windowStart: toInputTime(request?.windowStart ?? null),
    windowEnd: toInputTime(request?.windowEnd ?? null),
  }));
  const [f, setF] = useState(initialFields);
  const [lines, setLines] = useState<Line[]>(() =>
    request
      ? request.lines.map((l) => ({ key: l.id, rateId: l.cargoRateId ?? '', quantity: String(l.quantity), description: l.description, unitPrice: l.unitPrice?.toString() ?? '' }))
      : [{ key: newKey(), rateId: activeRates[0]?.id ?? '', quantity: '1', description: '', unitPrice: '' }],
  );
  const [linesTouched, setLinesTouched] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [saving, setSaving] = useState(false);

  const rateById = useMemo(() => new Map(rates.map((r) => [r.id, r])), [rates]);
  const isQuoted = (l: Line) => !l.rateId || rateById.get(l.rateId)?.unit === 'photo';
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setF((prev) => ({ ...prev, [key]: value }));
  const setLine = (key: string, patch: Partial<Line>) => {
    setLinesTouched(true);
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  const nameOf = (x: { name: string; nameEn: string | null }) => (language === 'en' ? x.nameEn || x.name : x.name);

  const apiLines = lines.map((l) => ({
    cargoRateId: l.rateId || null,
    quantity: Number(l.quantity) || 0,
    description: isQuoted(l) ? l.description.trim() || null : null,
    unitPrice: isQuoted(l) && l.unitPrice.trim() !== '' ? Number(l.unitPrice) : null,
  }));

  // El estimado lo da el API. Si no responde (página sin publicar, sin señal) no se muestra: guardar funciona igual.
  const estimateBody = JSON.stringify({ lines: apiLines.map(({ cargoRateId, quantity }) => ({ cargoRateId, quantity })), destinationZoneId: f.destinationZoneId || null });
  const canEstimate = !closed && lines.length > 0 && apiLines.every((l) => l.quantity > 0);
  useEffect(() => {
    if (!canEstimate) {
      setEstimate(null);
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/space/${slug}/embarques/estimate`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: estimateBody, signal: abort.signal,
        });
        setEstimate(res.ok ? await res.json() : null);
      } catch {
        if (!abort.signal.aborted) setEstimate(null);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [slug, estimateBody, canEstimate]);

  const quotedByHand = apiLines.reduce((sum, l) => sum + (l.unitPrice ?? 0) * l.quantity, 0);
  const missingQuote = lines.some((l) => isQuoted(l) && l.unitPrice.trim() === '');

  function validate(): string | null {
    if (closed) return null;
    if (!f.senderName.trim() || !f.senderPhone.trim() || !f.senderAddress.trim()) return getText('Faltan el nombre, el teléfono o la dirección de quien envía.', "The sender's name, phone or address is missing.");
    if (!f.pickupZoneId) return getText('Elige la zona de recogida.', 'Choose the pickup zone.');
    if (!f.recipientName.trim()) return getText('Falta el nombre de quien recibe.', "The recipient's name is missing.");
    if (!request && idRequired && !f.recipientIdNumber.trim()) return getText('Tus ajustes piden la cédula de quien recibe al hacer la solicitud.', "Your settings require the recipient's ID with the request.");
    if (!f.destinationZoneId) return getText('Elige la zona de destino.', 'Choose the destination zone.');
    if (lines.length === 0) return getText('Agrega al menos un bulto.', 'Add at least one package.');
    if (apiLines.some((l) => l.quantity <= 0)) return getText('Revisa las cantidades.', 'Check the quantities.');
    if (lines.some((l) => !l.rateId && !l.description.trim())) return getText('Describe lo que no está en el tarifario.', "Describe what isn't in your rates.");
    return null;
  }

  function body() {
    if (!request) {
      return {
        idempotencyKey, channel,
        senderName: f.senderName.trim(), senderPhone: f.senderPhone.trim(), senderEmail: f.senderEmail.trim() || null, senderAddress: f.senderAddress.trim(),
        recipientName: f.recipientName.trim(), recipientPhone: f.recipientPhone.trim() || null, recipientIdNumber: f.recipientIdNumber.trim() || null,
        pickupZoneId: f.pickupZoneId, destinationZoneId: f.destinationZoneId,
        preferredDate: f.preferredDate || null, windowStart: toApiTime(f.windowStart), windowEnd: toApiTime(f.windowEnd),
        lines: apiLines,
      };
    }
    // Solo lo que cambió: el API valida lo que recibe, y una zona o tarifa apagada después bloquearía corregir un teléfono.
    const changed: Record<string, unknown> = {};
    for (const key of Object.keys(f) as (keyof Fields)[]) {
      if (f[key] === initialFields[key]) continue;
      if (key === 'windowStart' || key === 'windowEnd') changed[key] = toApiTime(f[key]);
      else if (key === 'preferredDate') changed[key] = f[key] || null;
      else changed[key] = f[key].trim();
    }
    if (linesTouched) changed.lines = apiLines;
    return changed;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      notify.error(problem);
      return;
    }
    const payload = body();
    if (request && Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests${request ? `/${request.id}` : ''}`, {
        method: request ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar la solicitud.', "Couldn't save the request.")));
        return;
      }
      const saved: PickupRequest = await res.json();
      notify.success(request ? getText('Solicitud actualizada.', 'Request updated.') : getText(`Solicitud ${saved.displayCode} guardada.`, `Request ${saved.displayCode} saved.`));
      await onSaved();
      onClose();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  const text = (key: keyof Fields, title: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className={label}>{title}</span>
      <input className={input} value={f[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );
  const zoneSelect = (key: 'pickupZoneId' | 'destinationZoneId', title: string, options: ServiceZone[]) => (
    <label className="block">
      <span className={label}>{title}</span>
      <select className={input} value={f[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="">{getText('Elige una zona', 'Choose a zone')}</option>
        {options.map((z) => <option key={z.id} value={z.id}>{nameOf(z)}</option>)}
      </select>
    </label>
  );

  return (
    <form onSubmit={save} className={`${panel} space-y-5`} noValidate>
      <h2 className="text-base font-semibold">
        {request ? getText(`Editar ${request.displayCode}`, `Edit ${request.displayCode}`) : getText('Cargar a nombre de un cliente', 'Add on behalf of a customer')}
      </h2>

      {closed && (
        <p className="text-sm text-text-secondary">
          {getText('Ya se recogió: solo se pueden completar los datos de quien recibe.', "It was already picked up: only the recipient's details can be completed.")}
        </p>
      )}

      {!request && (
        <fieldset>
          <legend className={label}>{getText('¿Cómo llegó?', 'How did it come in?')}</legend>
          <div className="flex flex-wrap gap-2">
            {(['phone', 'counter', 'operator'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={channel === c}
                onClick={() => setChannel(c)}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${channel === c ? 'border-brand-primary bg-brand-primary text-white' : 'border-border text-text-primary'}`}
              >
                {getText(CHANNEL_LABELS[c].es, CHANNEL_LABELS[c].en)}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {!closed && (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">{getText('Quien envía', 'Sender')}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {text('senderName', getText('Nombre', 'Name'), { maxLength: 120 })}
            {text('senderPhone', getText('Teléfono', 'Phone'), { type: 'tel', inputMode: 'tel' })}
            {text('senderAddress', getText('Dirección de recogida', 'Pickup address'), { maxLength: 300 })}
            {text('senderEmail', getText('Correo (opcional)', 'Email (optional)'), { type: 'email', inputMode: 'email' })}
            {zoneSelect('pickupZoneId', getText('Zona de recogida', 'Pickup zone'), pickupZones)}
            {text('preferredDate', getText('Fecha preferida (opcional)', 'Preferred date (optional)'), { type: 'date', min: request ? undefined : today() })}
            {text('windowStart', getText('Desde (opcional)', 'From (optional)'), { type: 'time' })}
            {text('windowEnd', getText('Hasta (opcional)', 'Until (optional)'), { type: 'time' })}
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">{getText('Quien recibe', 'Recipient')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('recipientName', getText('Nombre', 'Name'), { maxLength: 120 })}
          {text('recipientPhone', getText('Teléfono (opcional)', 'Phone (optional)'), { type: 'tel', inputMode: 'tel' })}
          {text('recipientIdNumber', idRequired ? getText('Cédula', 'ID number') : getText('Cédula (se puede completar después)', 'ID number (can be added later)'), { maxLength: 30 })}
          {!closed && zoneSelect('destinationZoneId', getText('Zona de destino', 'Destination zone'), destinationZones)}
        </div>
      </fieldset>

      {!closed && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{getText('Bultos', 'Packages')}</legend>
          <ul className="space-y-3">
            {lines.map((l, i) => {
              const rate = rateById.get(l.rateId);
              return (
                <li key={l.key} className="rounded-xl bg-surface-elevated p-3">
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1">
                      <span className={label}>{getText(`Bulto ${i + 1}`, `Package ${i + 1}`)}</span>
                      <select className={input} value={l.rateId} onChange={(e) => setLine(l.key, { rateId: e.target.value, unitPrice: '', description: '' })}>
                        {activeRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {nameOf(r)} · {r.unit === 'photo' ? getText(UNIT_LABELS.photo.es, UNIT_LABELS.photo.en) : fmt.format(r.price)}
                          </option>
                        ))}
                        <option value="">{getText('Otra cosa', 'Something else')}</option>
                      </select>
                    </label>
                    <label className="w-20 shrink-0">
                      <span className={label}>{rate?.unit === 'cubic_foot' ? getText('Pies³', 'Cu ft') : getText('Cantidad', 'Quantity')}</span>
                      <input className={`${input} text-center`} type="number" min="0" step={rate?.unit === 'cubic_foot' ? '0.1' : '1'} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                    </label>
                    <button
                      type="button"
                      disabled={lines.length === 1}
                      onClick={() => { setLinesTouched(true); setLines((prev) => prev.filter((x) => x.key !== l.key)); }}
                      aria-label={getText(`Quitar bulto ${i + 1}`, `Remove package ${i + 1}`)}
                      className="h-11 w-11 shrink-0 rounded-lg border border-border text-text-secondary disabled:opacity-30"
                    >
                      ✕
                    </button>
                  </div>
                  {isQuoted(l) && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_9rem]">
                      <label>
                        <span className={label}>{getText('Qué es', 'What it is')}</span>
                        <input className={input} maxLength={200} value={l.description} placeholder={getText('Ej. estufa de 4 hornillas', 'E.g. 4-burner stove')} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                      </label>
                      <label>
                        <span className={label}>{getText('Precio c/u (opcional)', 'Price each (optional)')}</span>
                        <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} />
                      </label>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => { setLinesTouched(true); setLines((prev) => [...prev, { key: newKey(), rateId: activeRates[0]?.id ?? '', quantity: '1', description: '', unitPrice: '' }]); }} className={`${smallBtn} mt-3`}>
            + {getText('Agregar bulto', 'Add package')}
          </button>
          {estimate && (
            <p className="mt-3 text-sm" aria-live="polite">
              {estimate.isValid ? (
                <>
                  <span className="text-text-secondary">{getText('Estimado:', 'Estimate:')}</span>{' '}
                  <strong>{fmt.format(estimate.total + quotedByHand)}</strong>
                  {missingQuote && <span className="text-amber-700 dark:text-amber-400"> {getText('+ lo que falta por cotizar', '+ items still to be quoted')}</span>}
                </>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">{getText('Una de las tarifas no aplica a la zona de destino elegida.', "One of the rates doesn't apply to the chosen destination.")}</span>
              )}
            </p>
          )}
        </fieldset>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onClose} disabled={saving} className={outlineBtn}>{getText('Cancelar', 'Cancel')}</button>
        <button type="submit" disabled={saving} className={primaryBtn}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar solicitud', 'Save request')}</button>
      </div>
    </form>
  );
}
