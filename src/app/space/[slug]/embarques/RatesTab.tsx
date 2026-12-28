'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { UNIT_LABELS, type CargoRate, type CargoUnit, type ServiceZone, type ZonePurpose } from '@/lib/embarques';
import { card, hint, input, jsonInit, label, outlineBtn, parseAmount, primaryBtn, type Notify } from './ui';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  zones: ServiceZone[];
  rates: CargoRate[];
  notify: Notify;
  onZonesChange: () => Promise<void>;
  onRatesChange: () => Promise<void>;
}

interface ZoneForm {
  id: string | null;
  purpose: ZonePurpose;
  name: string;
  nameEn: string;
  isActive: boolean;
  sortOrder: number;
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

// Tarifario: lo que el cliente ve al pedir y lo que el chofer cobra. Las zonas van aquí porque una tarifa puede valer solo
// para un destino y una ruta recoge en una zona.
export function RatesTab({ slug, currency, zones, rates, notify, onZonesChange, onRatesChange }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const [zoneForm, setZoneForm] = useState<ZoneForm | null>(null);
  const [rateForm, setRateForm] = useState<RateForm | null>(null);
  const [saving, setSaving] = useState(false);

  const zoneName = (z: ServiceZone) => (language === 'en' && z.nameEn ? z.nameEn : z.name);
  const destinations = zones.filter((z) => z.purpose === 'destination');

  // Una sola función para guardar y borrar zonas y tarifas: solo cambia la ruta y qué se recarga.
  async function send(path: string, init: RequestInit, reload: () => Promise<void>, done: string): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/${path}`, init);
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar.', "Couldn't save.")));
        return false;
      }
      const data = await res.json().catch(() => null);
      notify.success(
        data?.result === 'deactivated'
          ? getText('Ya se usó en solicitudes o rutas: quedó inactiva en vez de borrarse.', 'It’s already used in requests or routes: it was turned off instead of deleted.')
          : done,
      );
      await reload();
      return true;
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveZone() {
    if (!zoneForm) return;
    if (!zoneForm.name.trim()) {
      notify.error(getText('Ponle un nombre a la zona.', 'Give the zone a name.'));
      return;
    }
    const { id, ...rest } = zoneForm;
    const body = { ...rest, name: rest.name.trim(), nameEn: rest.nameEn.trim() || null };
    if (await send(id ? `zones/${id}` : 'zones', jsonInit(id ? 'PUT' : 'POST', body), onZonesChange, getText('Zona guardada.', 'Zone saved.'))) setZoneForm(null);
  }

  async function saveRate() {
    if (!rateForm) return;
    const f = rateForm;
    const price = parseAmount(f.price);
    const registered = parseAmount(f.registeredPrice);
    if (!f.name.trim()) {
      notify.error(getText('Ponle un nombre a la tarifa.', 'Give the rate a name.'));
      return;
    }
    if (f.unit !== 'photo' && (price === null || price <= 0)) {
      notify.error(getText('Escribe un precio mayor que cero.', 'Enter a price above zero.'));
      return;
    }
    if (f.unit !== 'photo' && f.registeredPrice.trim() && registered === null) {
      notify.error(getText('El precio de cliente registrado debe ser un número.', 'The registered customer price must be a number.'));
      return;
    }
    const body = {
      name: f.name.trim(),
      nameEn: f.nameEn.trim() || null,
      unit: f.unit,
      price: f.unit === 'photo' ? 0 : price,
      registeredPrice: f.unit === 'photo' ? null : registered,
      destinationZoneId: f.destinationZoneId || null,
      promoNote: f.promoNote.trim() || null,
      promoNoteEn: f.promoNoteEn.trim() || null,
      isActive: f.isActive,
      sortOrder: f.sortOrder,
    };
    if (await send(f.id ? `cargo-rates/${f.id}` : 'cargo-rates', jsonInit(f.id ? 'PUT' : 'POST', body), onRatesChange, getText('Tarifa guardada.', 'Rate saved.'))) setRateForm(null);
  }

  async function remove(kind: 'zones' | 'cargo-rates', id: string, name: string) {
    if (!window.confirm(getText(`¿Borrar "${name}"?`, `Delete "${name}"?`))) return;
    // Borrar una zona puede cambiar tarifas (y al revés no): se recargan las dos listas.
    const reload = async () => {
      await Promise.all([onZonesChange(), onRatesChange()]);
    };
    await send(`${kind}/${id}`, { method: 'DELETE' }, reload, getText('Borrada.', 'Deleted.'));
  }

  const newRate = (): RateForm => ({
    id: null, name: '', nameEn: '', unit: 'piece', price: '', registeredPrice: '', destinationZoneId: '', promoNote: '', promoNoteEn: '', isActive: true, sortOrder: rates.length,
  });
  const editRate = (r: CargoRate): RateForm => ({
    id: r.id, name: r.name, nameEn: r.nameEn ?? '', unit: r.unit, price: r.unit === 'photo' ? '' : String(r.price), registeredPrice: r.registeredPrice != null ? String(r.registeredPrice) : '',
    destinationZoneId: r.destinationZoneId ?? '', promoNote: r.promoNote ?? '', promoNoteEn: r.promoNoteEn ?? '', isActive: r.isActive, sortOrder: r.sortOrder,
  });

  const inactive = <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-text-muted">{getText('Inactiva', 'Off')}</span>;
  const activeBox = (checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-brand-primary" />
      {getText('Activa', 'Active')}
    </label>
  );
  const buttons = (onSave: () => void, onCancel: () => void) => (
    <div className="flex gap-2">
      <button type="button" onClick={onSave} disabled={saving} className={primaryBtn}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}</button>
      <button type="button" onClick={onCancel} disabled={saving} className={outlineBtn}>{getText('Cancelar', 'Cancel')}</button>
    </div>
  );

  const zoneEditor = zoneForm && (
    <div className={`${card} mt-2 space-y-3 p-4`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>{getText('Nombre', 'Name')}<input autoFocus value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} className={`${input} mt-1`} /></label>
        <label className={label}>{getText('Nombre en inglés (opcional)', 'Name in English (optional)')}<input value={zoneForm.nameEn} onChange={(e) => setZoneForm({ ...zoneForm, nameEn: e.target.value })} className={`${input} mt-1`} /></label>
      </div>
      {activeBox(zoneForm.isActive, (v) => setZoneForm({ ...zoneForm, isActive: v }))}
      {buttons(saveZone, () => setZoneForm(null))}
    </div>
  );

  const rateEditor = rateForm && (
    <div className={`${card} mt-2 space-y-3 p-4`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>{getText('Nombre', 'Name')}<input autoFocus value={rateForm.name} onChange={(e) => setRateForm({ ...rateForm, name: e.target.value })} placeholder={getText('Caja 18x18x28', '18x18x28 box')} className={`${input} mt-1`} /></label>
        <label className={label}>{getText('Nombre en inglés (opcional)', 'Name in English (optional)')}<input value={rateForm.nameEn} onChange={(e) => setRateForm({ ...rateForm, nameEn: e.target.value })} className={`${input} mt-1`} /></label>
        <label className={label}>
          {getText('Cómo se cobra', 'How it’s charged')}
          <select value={rateForm.unit} onChange={(e) => setRateForm({ ...rateForm, unit: e.target.value as CargoUnit })} className={`${input} mt-1`}>
            {(Object.keys(UNIT_LABELS) as CargoUnit[]).map((u) => (<option key={u} value={u}>{UNIT_LABELS[u][language]}</option>))}
          </select>
        </label>
        <label className={label}>
          {getText('Destino', 'Destination')}
          <select value={rateForm.destinationZoneId} onChange={(e) => setRateForm({ ...rateForm, destinationZoneId: e.target.value })} className={`${input} mt-1`}>
            <option value="">{getText('Todos los destinos', 'All destinations')}</option>
            {destinations.map((z) => (<option key={z.id} value={z.id}>{zoneName(z)}</option>))}
          </select>
        </label>
        {rateForm.unit !== 'photo' && (
          <>
            <label className={label}>{getText(`Precio (${currency})`, `Price (${currency})`)}<input inputMode="decimal" value={rateForm.price} onChange={(e) => setRateForm({ ...rateForm, price: e.target.value })} className={`${input} mt-1`} /></label>
            <label className={label}>{getText('Precio de cliente registrado (opcional)', 'Registered customer price (optional)')}<input inputMode="decimal" value={rateForm.registeredPrice} onChange={(e) => setRateForm({ ...rateForm, registeredPrice: e.target.value })} className={`${input} mt-1`} /></label>
          </>
        )}
        <label className={label}>{getText('Nota de promoción (opcional)', 'Promo note (optional)')}<input value={rateForm.promoNote} maxLength={300} onChange={(e) => setRateForm({ ...rateForm, promoNote: e.target.value })} className={`${input} mt-1`} /></label>
        <label className={label}>{getText('Promoción en inglés (opcional)', 'Promo note in English (optional)')}<input value={rateForm.promoNoteEn} maxLength={300} onChange={(e) => setRateForm({ ...rateForm, promoNoteEn: e.target.value })} className={`${input} mt-1`} /></label>
      </div>
      {activeBox(rateForm.isActive, (v) => setRateForm({ ...rateForm, isActive: v }))}
      {buttons(saveRate, () => setRateForm(null))}
    </div>
  );

  function zoneSection(purpose: ZonePurpose, title: string, empty: string) {
    const list = zones.filter((z) => z.purpose === purpose);
    return (
      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={() => setZoneForm({ id: null, purpose, name: '', nameEn: '', isActive: true, sortOrder: list.length })} className={outlineBtn}>
            + {getText('Zona', 'Zone')}
          </button>
        </div>
        {zoneForm && !zoneForm.id && zoneForm.purpose === purpose && zoneEditor}
        {list.length === 0 && !zoneForm && <p className={`${hint} mt-2`}>{empty}</p>}
        <ul className="mt-2 space-y-2">
          {list.map((z) =>
            zoneForm?.id === z.id ? (
              <li key={z.id}>{zoneEditor}</li>
            ) : (
              <li key={z.id} className={`${card} flex flex-wrap items-center gap-2 p-3`}>
                <span className="min-w-0 flex-1 break-words text-sm font-medium">{zoneName(z)}</span>
                {!z.isActive && inactive}
                <button type="button" onClick={() => setZoneForm({ id: z.id, purpose, name: z.name, nameEn: z.nameEn ?? '', isActive: z.isActive, sortOrder: z.sortOrder })} className={outlineBtn}>{getText('Editar', 'Edit')}</button>
                <button type="button" onClick={() => remove('zones', z.id, zoneName(z))} disabled={saving} className={outlineBtn}>{getText('Borrar', 'Delete')}</button>
              </li>
            ),
          )}
        </ul>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{getText('Tarifas', 'Rates')}</h2>
          <button type="button" onClick={() => setRateForm(newRate())} className={primaryBtn}>+ {getText('Nueva tarifa', 'New rate')}</button>
        </div>
        {rateForm && !rateForm.id && rateEditor}
        {rates.length === 0 && !rateForm && (
          <p className={`${hint} mt-3 rounded-2xl border border-dashed border-border p-8 text-center`}>
            {getText('Aún no hay tarifas. Crea la primera, por ejemplo tu caja más común.', 'No rates yet. Create the first one, for example your most common box.')}
          </p>
        )}
        <ul className="mt-2 space-y-2">
          {rates.map((r) => {
            if (rateForm?.id === r.id) return <li key={r.id}>{rateEditor}</li>;
            const zone = destinations.find((z) => z.id === r.destinationZoneId);
            const promo = language === 'en' && r.promoNoteEn ? r.promoNoteEn : r.promoNote;
            const name = language === 'en' && r.nameEn ? r.nameEn : r.name;
            return (
              <li key={r.id} className={`${card} flex flex-wrap items-center gap-2 p-3`}>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="break-words">{name}</span>
                    {!r.isActive && inactive}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {r.unit === 'photo' ? UNIT_LABELS.photo[language] : `${fmt.format(r.price)} · ${UNIT_LABELS[r.unit][language]}`}
                    {r.registeredPrice != null && ` · ${getText('registrado', 'registered')} ${fmt.format(r.registeredPrice)}`}
                    {` · ${zone ? zoneName(zone) : getText('todos los destinos', 'all destinations')}`}
                  </p>
                  {promo && <p className="mt-0.5 break-words text-xs text-text-muted">{promo}</p>}
                </div>
                <button type="button" onClick={() => setRateForm(editRate(r))} className={outlineBtn}>{getText('Editar', 'Edit')}</button>
                <button type="button" onClick={() => remove('cargo-rates', r.id, name)} disabled={saving} className={outlineBtn}>{getText('Borrar', 'Delete')}</button>
              </li>
            );
          })}
        </ul>
      </section>

      {zoneSection('pickup', getText('Zonas de recogida', 'Pickup zones'), getText('Agrega las ciudades donde recoges.', 'Add the cities where you pick up.'))}
      {zoneSection('destination', getText('Zonas de destino', 'Destination zones'), getText('Agrega a dónde envías, por ejemplo Santo Domingo.', 'Add where you ship to, for example Santo Domingo.'))}
    </div>
  );
}
