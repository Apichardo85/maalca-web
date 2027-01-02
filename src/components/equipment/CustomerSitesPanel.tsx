'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { equipApi, ui, type CustomerSite } from '@/lib/equipment';
import { buttonClasses } from '@/components/ds/Button';

interface Draft {
  id: string | null;
  name: string;
  address: string;
  gpsLat: string;
  gpsLng: string;
  contactName: string;
  contactPhone: string;
  notes: string;
  isActive: boolean;
}

const empty: Draft = { id: null, name: '', address: '', gpsLat: '', gpsLng: '', contactName: '', contactPhone: '', notes: '', isActive: true };

// Sedes del cliente (sucursales, hospitales, plantas): dirección, GPS y contacto. Para todos los negocios: las usan los
// equipos, las órdenes de servicio y las rentas para saber a dónde ir.
export function CustomerSitesPanel({ slug, customerId }: { slug: string; customerId: string }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [sites, setSites] = useState<CustomerSite[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setSites(await equipApi<CustomerSite[]>(slug, `customers/${customerId}/sites`));
    } catch {
      setSites([]);
    }
  }, [slug, customerId]);

  useEffect(() => { void load(); }, [load]);

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));
  const useMyLocation = () => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setDraft((d) => d && { ...d, gpsLat: pos.coords.latitude.toFixed(6), gpsLng: pos.coords.longitude.toFixed(6) });
    });
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: draft.name, address: draft.address || undefined, gpsLat: num(draft.gpsLat), gpsLng: num(draft.gpsLng),
        contactName: draft.contactName || undefined, contactPhone: draft.contactPhone || undefined, notes: draft.notes || undefined, isActive: draft.isActive,
      };
      if (draft.id) await equipApi(slug, `customer-sites/${draft.id}`, 'PUT', body);
      else await equipApi(slug, `customers/${customerId}/sites`, 'POST', body);
      setDraft(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t('Sedes', 'Sites')}</h3>
        {!draft && <button type="button" className={buttonClasses('secondary', 'sm')} onClick={() => setDraft({ ...empty })}>+ {t('Sede', 'Site')}</button>}
      </div>
      {sites.length === 0 && !draft && <p className={ui.muted}>{t('Sin sedes. Agrega una si el cliente tiene sucursales o lugares a donde se va.', 'No sites. Add one if the customer has branches or places to visit.')}</p>}
      <ul className="space-y-1 text-sm">
        {sites.map((s) => (
          <li key={s.id} className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium">{s.name}{!s.isActive ? ` · ${t('inactiva', 'inactive')}` : ''}</p>
              <p className={ui.muted}>{[s.address, s.contactName, s.contactPhone].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" className="text-xs underline" onClick={() => setDraft({
              id: s.id, name: s.name, address: s.address ?? '', gpsLat: s.gpsLat != null ? String(s.gpsLat) : '', gpsLng: s.gpsLng != null ? String(s.gpsLng) : '',
              contactName: s.contactName ?? '', contactPhone: s.contactPhone ?? '', notes: s.notes ?? '', isActive: s.isActive,
            })}>{t('Editar', 'Edit')}</button>
          </li>
        ))}
      </ul>
      {draft && (
        <div className="mt-2 space-y-2 rounded-lg border border-gray-200 p-3 dark:border-neutral-800">
          <input className={ui.input} placeholder={t('Nombre de la sede', 'Site name')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className={ui.input} placeholder={t('Dirección', 'Address')} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
          <div className="flex gap-2">
            <input className={ui.input} placeholder="Lat" inputMode="decimal" value={draft.gpsLat} onChange={(e) => setDraft({ ...draft, gpsLat: e.target.value })} />
            <input className={ui.input} placeholder="Lng" inputMode="decimal" value={draft.gpsLng} onChange={(e) => setDraft({ ...draft, gpsLng: e.target.value })} />
            <button type="button" className={buttonClasses('secondary', 'sm')} onClick={useMyLocation}>{t('Aquí', 'Here')}</button>
          </div>
          <div className="flex gap-2">
            <input className={ui.input} placeholder={t('Contacto', 'Contact')} value={draft.contactName} onChange={(e) => setDraft({ ...draft, contactName: e.target.value })} />
            <input className={ui.input} placeholder={t('Teléfono', 'Phone')} value={draft.contactPhone} onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })} />
          </div>
          <textarea className={ui.input} rows={2} placeholder={t('Notas (acceso, horario)', 'Notes (access, hours)')} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          {draft.id && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />{t('Activa', 'Active')}</label>
          )}
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={ui.secondary} onClick={() => { setDraft(null); setError(null); }}>{t('Cancelar', 'Cancel')}</button>
            <button type="button" className={ui.primary} onClick={save} disabled={saving || !draft.name.trim()}>{saving ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
