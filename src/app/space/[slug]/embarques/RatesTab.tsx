'use client';

// Tarifario y zonas. Borrar algo que ya se usó solo lo apaga (lo decide el API): las solicitudes viejas lo necesitan.
import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { UNIT_LABELS, type CargoRate, type CargoUnit, type ServiceZone, type ZonePurpose } from '@/lib/embarques';
import { amberChip, greenChip, input, label, mutedChip, outlineBtn, panel, primaryBtn, smallBtn, type Notify } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  zones: ServiceZone[];
  rates: CargoRate[];
  notify: Notify;
  onZonesChange: () => Promise<void>;
  onRatesChange: () => Promise<void>;
}

interface RateForm {
  id: string | null;
  name: string;
  nameEn: string;
  unit: CargoUnit;
  price: string;
  registeredPrice: string;
  destinationZoneId: string;
  promoNote: string;
  promoNoteEn: string;
  isActive: boolean;
  sortOrder: number;
}

interface ZoneForm {
  id: string | null;
  name: string;
  nameEn: string;
  purpose: ZonePurpose;
  isActive: boolean;
  sortOrder: number;
}

export function RatesTab({ slug, currency, zones, rates, notify, onZonesChange, onRatesChange }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const [rateForm, setRateForm] = useState<RateForm | null>(null);
  const [zoneForm, setZoneForm] = useState<ZoneForm | null>(null);
  const [saving, setSaving] = useState(false);

  const nameOf = (x: { name: string; nameEn: string | null }) => (language === 'en' ? x.nameEn || x.name : x.name);
  const bySort = <T extends { sortOrder: number; name: string }>(a: T, b: T) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  const destinations = zones.filter((z) => z.purpose === 'destination').sort(bySort);
  const nextSort = (list: { sortOrder: number }[]) => list.reduce((max, x) => Math.max(max, x.sortOrder + 1), 0);

  async function send(path: string, method: 'POST' | 'PUT' | 'DELETE', body: unknown, fallback: string): Promise<unknown | null> {
    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/${path}`, {
        method,
        ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, fallback));
        return null;
      }
      return await res.json();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function saveRate(e: React.FormEvent) {
    e.preventDefault();
    if (!rateForm) return;
    const quoted = rateForm.unit === 'photo';
    if (!rateForm.name.trim()) return notify.error(getText('Ponle nombre a la tarifa.', 'Give the rate a name.'));
    if (!quoted && !(Number(rateForm.price) > 0)) return notify.error(getText('Escribe el precio.', 'Enter the price.'));
    const ok = await send(`cargo-rates${rateForm.id ? `/${rateForm.id}` : ''}`, rateForm.id ? 'PUT' : 'POST', {
      name: rateForm.name.trim(),
      nameEn: rateForm.nameEn.trim() || null,
      unit: rateForm.unit,
      price: quoted ? 0 : Number(rateForm.price),
      registeredPrice: quoted || rateForm.registeredPrice.trim() === '' ? null : Number(rateForm.registeredPrice),
      destinationZoneId: rateForm.destinationZoneId || null,
      promoNote: rateForm.promoNote.trim() || null,
      promoNoteEn: rateForm.promoNoteEn.trim() || null,
      isActive: rateForm.isActive,
      sortOrder: rateForm.sortOrder,
    }, getText('No se pudo guardar la tarifa.', "Couldn't save the rate."));
    if (!ok) return;
    notify.success(getText('Tarifa guardada.', 'Rate saved.'));
    setRateForm(null);
    await onRatesChange();
  }

  async function saveZone(e: React.FormEvent) {
    e.preventDefault();
    if (!zoneForm) return;
    if (!zoneForm.name.trim()) return notify.error(getText('Ponle nombre a la zona.', 'Give the zone a name.'));
    const { id, ...zone } = zoneForm;
    const ok = await send(`zones${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', { ...zone, name: zone.name.trim(), nameEn: zone.nameEn.trim() || null }, getText('No se pudo guardar la zona.', "Couldn't save the zone."));
    if (!ok) return;
    notify.success(getText('Zona guardada.', 'Zone saved.'));
    setZoneForm(null);
    await onZonesChange();
  }

  async function remove(kind: 'cargo-rates' | 'zones', item: { id: string; name: string }) {
    if (!window.confirm(getText(`¿Borrar "${item.name}"?`, `Delete "${item.name}"?`))) return;
    const result = (await send(`${kind}/${item.id}`, 'DELETE', undefined, getText('No se pudo borrar.', "Couldn't delete it."))) as { result?: string } | null;
    if (!result) return;
    notify.success(result.result === 'deactivated'
      ? getText('Ya se usó en solicitudes, así que quedó apagada en vez de borrada.', 'It was already used in requests, so it was turned off instead of deleted.')
      : getText('Borrada.', 'Deleted.'));
    await (kind === 'zones' ? onZonesChange() : onRatesChange());
  }

  const editRate = (r: CargoRate | null) =>
    setRateForm({
      id: r?.id ?? null, name: r?.name ?? '', nameEn: r?.nameEn ?? '', unit: r?.unit ?? 'piece',
      price: r && r.unit !== 'photo' ? String(r.price) : '', registeredPrice: r?.registeredPrice?.toString() ?? '',
      destinationZoneId: r?.destinationZoneId ?? '', promoNote: r?.promoNote ?? '', promoNoteEn: r?.promoNoteEn ?? '',
      isActive: r?.isActive ?? true, sortOrder: r?.sortOrder ?? nextSort(rates),
    });

  const field = (title: string, control: React.ReactNode, hint?: string) => (
    <label className="block">
      <span className={label}>{title}</span>
      {control}
      {hint && <span className="mt-1 block text-xs text-text-muted">{hint}</span>}
    </label>
  );
  const activeToggle = (checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="h-5 w-5 accent-[var(--brand-primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {getText('Activa', 'Active')}
    </label>
  );
  const buttons = (onCancel: () => void) => (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onCancel} disabled={saving} className={outlineBtn}>{getText('Cancelar', 'Cancel')}</button>
      <button type="submit" disabled={saving} className={primaryBtn}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}</button>
    </div>
  );

  function zoneList(purpose: ZonePurpose, title: string, help: string) {
    const list = zones.filter((z) => z.purpose === purpose).sort(bySort);
    return (
      <div className={panel}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{title}</h3>
          <button type="button" className={smallBtn} onClick={() => setZoneForm({ id: null, name: '', nameEn: '', purpose, isActive: true, sortOrder: nextSort(list) })}>+ {getText('Zona', 'Zone')}</button>
        </div>
        <p className="mt-1 text-xs text-text-muted">{help}</p>
        {list.length === 0 && <p className="mt-3 text-sm text-text-secondary">{getText('Aún no hay zonas.', 'No zones yet.')}</p>}
        <ul className="mt-2 divide-y divide-border">
          {list.map((z) => (
            <li key={z.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 break-words text-sm">{nameOf(z)} {!z.isActive && <span className={mutedChip}>{getText('Apagada', 'Off')}</span>}</span>
              <button type="button" className={smallBtn} onClick={() => setZoneForm({ id: z.id, name: z.name, nameEn: z.nameEn ?? '', purpose, isActive: z.isActive, sortOrder: z.sortOrder })}>{getText('Editar', 'Edit')}</button>
              <button type="button" disabled={saving} className={smallBtn} onClick={() => remove('zones', z)} aria-label={getText(`Borrar ${z.name}`, `Delete ${z.name}`)}>✕</button>
            </li>
          ))}
        </ul>
        {zoneForm?.purpose === purpose && (
          <form onSubmit={saveZone} className="mt-3 space-y-3 border-t border-border pt-3">
            {field(getText('Nombre', 'Name'), <input autoFocus className={input} value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} />)}
            {field(getText('Nombre en inglés (opcional)', 'Name in English (optional)'), <input className={input} value={zoneForm.nameEn} onChange={(e) => setZoneForm({ ...zoneForm, nameEn: e.target.value })} />)}
            {activeToggle(zoneForm.isActive, (isActive) => setZoneForm({ ...zoneForm, isActive }))}
            {buttons(() => setZoneForm(null))}
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{getText('Tarifas', 'Rates')}</h2>
            <p className="text-xs text-text-muted">{getText('Con ellas se calcula el estimado del cliente y el total en la puerta.', "They set the customer's estimate and the total at the door.")}</p>
          </div>
          {!rateForm && <button type="button" onClick={() => editRate(null)} className={`${primaryBtn} shrink-0`}>+ {getText('Tarifa', 'Rate')}</button>}
        </div>

        {rateForm && (
          <form onSubmit={saveRate} className={`${panel} mt-3 space-y-4`} noValidate>
            <h3 className="text-sm font-semibold">{rateForm.id ? getText('Editar tarifa', 'Edit rate') : getText('Tarifa nueva', 'New rate')}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {field(getText('Nombre', 'Name'), <input className={input} value={rateForm.name} placeholder={getText('Caja 18x18x28', 'Box 18x18x28')} onChange={(e) => setRateForm({ ...rateForm, name: e.target.value })} />)}
              {field(getText('Nombre en inglés (opcional)', 'Name in English (optional)'), <input className={input} value={rateForm.nameEn} onChange={(e) => setRateForm({ ...rateForm, nameEn: e.target.value })} />)}
              {field(getText('Cómo se cobra', 'How it is charged'), (
                <select className={input} value={rateForm.unit} onChange={(e) => setRateForm({ ...rateForm, unit: e.target.value as CargoUnit })}>
                  {(Object.keys(UNIT_LABELS) as CargoUnit[]).map((u) => <option key={u} value={u}>{getText(UNIT_LABELS[u].es, UNIT_LABELS[u].en)}</option>)}
                </select>
              ), rateForm.unit === 'photo' ? getText('El cliente manda la foto y tú le pones precio en Solicitudes.', 'The customer sends a photo and you price it in Requests.') : undefined)}
              {field(getText('Zona de destino', 'Destination zone'), (
                <select className={input} value={rateForm.destinationZoneId} onChange={(e) => setRateForm({ ...rateForm, destinationZoneId: e.target.value })}>
                  <option value="">{getText('Todas', 'All')}</option>
                  {destinations.map((z) => <option key={z.id} value={z.id}>{nameOf(z)}</option>)}
                </select>
              ))}
              {rateForm.unit !== 'photo' && (
                <>
                  {field(`${getText('Precio', 'Price')} (${currency})`, <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={rateForm.price} onChange={(e) => setRateForm({ ...rateForm, price: e.target.value })} />)}
                  {field(getText('Precio de cliente registrado (opcional)', 'Registered customer price (optional)'), <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={rateForm.registeredPrice} onChange={(e) => setRateForm({ ...rateForm, registeredPrice: e.target.value })} />, getText('La ventaja de crear una cuenta contigo.', 'The benefit of creating an account with you.'))}
                </>
              )}
              {field(getText('Nota de promoción (opcional)', 'Promotion note (optional)'), <input className={input} value={rateForm.promoNote} placeholder={getText('Ej. 5 cajas o más, pregunta', 'E.g. 5 boxes or more, ask us')} onChange={(e) => setRateForm({ ...rateForm, promoNote: e.target.value })} />)}
              {field(getText('Nota en inglés (opcional)', 'Note in English (optional)'), <input className={input} value={rateForm.promoNoteEn} onChange={(e) => setRateForm({ ...rateForm, promoNoteEn: e.target.value })} />)}
            </div>
            {activeToggle(rateForm.isActive, (isActive) => setRateForm({ ...rateForm, isActive }))}
            {buttons(() => setRateForm(null))}
          </form>
        )}

        {rates.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-text-secondary">
            {getText('Aún no hay tarifas. Sin ellas, todo lo que pidan queda por cotizar.', 'No rates yet. Without them, everything requested has to be quoted.')}
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {[...rates].sort(bySort).map((r) => {
              const zone = zones.find((z) => z.id === r.destinationZoneId);
              const note = language === 'en' ? r.promoNoteEn || r.promoNote : r.promoNote;
              return (
                <li key={r.id} className={`${panel} flex flex-wrap items-center gap-3`}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      <span className="break-words">{nameOf(r)}</span>
                      {!r.isActive && <span className={mutedChip}>{getText('Apagada', 'Off')}</span>}
                      {zone && <span className={mutedChip}>{getText('Solo', 'Only')} {nameOf(zone)}</span>}
                      {r.unit === 'photo' && <span className={amberChip}>📷 {getText(UNIT_LABELS.photo.es, UNIT_LABELS.photo.en)}</span>}
                    </p>
                    {r.unit !== 'photo' && (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-secondary">
                        <span><strong className="text-text-primary">{fmt.format(r.price)}</strong> {getText(UNIT_LABELS[r.unit].es, UNIT_LABELS[r.unit].en)}</span>
                        {r.registeredPrice !== null && <span className={greenChip}>{fmt.format(r.registeredPrice)} {getText('registrado', 'registered')}</span>}
                      </p>
                    )}
                    {note && <p className="mt-1 break-words text-xs text-text-muted">{note}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={smallBtn} onClick={() => { editRate(r); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{getText('Editar', 'Edit')}</button>
                    <button type="button" disabled={saving} className={smallBtn} onClick={() => remove('cargo-rates', r)} aria-label={getText(`Borrar ${r.name}`, `Delete ${r.name}`)}>✕</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-base font-semibold">{getText('Zonas', 'Zones')}</h2>
        <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
          {zoneList('pickup', getText('De recogida', 'Pickup'), getText('Donde pasa el camión. Agrupan las solicitudes.', 'Where the truck goes. Requests are grouped by them.'))}
          {zoneList('destination', getText('De destino', 'Destination'), getText('A dónde llega el envío. Una tarifa puede valer solo para una.', 'Where the shipment arrives. A rate can apply to just one.'))}
        </div>
      </section>
    </div>
  );
}
