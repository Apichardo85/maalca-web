'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SignaturePad } from './SignaturePad';
import {
  equipApi,
  EquipmentError,
  rangeLabel,
  ui,
  uploadEquipmentFile,
  type Lang,
  type PartCatalogItem,
  type WorkOrder,
} from '@/lib/equipment';
import { X } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';

interface Props {
  slug: string;
  order: WorkOrder;
  language: Lang;
  onDone: (order: WorkOrder) => void;
  onCancel: () => void;
}

interface PartDraft {
  key: number;
  itemId: string;
  quantity: string;
}

let nextKey = 1;

// Terminar una orden de servicio: lecturas del plan, piezas usadas (salen del inventario), fotos, firma y notas.
// Lo usan el técnico (Mis órdenes) y el dueño (Órdenes de servicio).
export function WorkOrderCompleteForm({ slug, order, language, onDone, onCancel }: Props) {
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [values, setValues] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, boolean | undefined>>({});
  const [observations, setObservations] = useState(false);
  const [catalog, setCatalog] = useState<PartCatalogItem[]>([]);
  const [parts, setParts] = useState<PartDraft[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [signedBy, setSignedBy] = useState(order.contactName ?? '');
  const [hasInk, setHasInk] = useState(false);
  const [notes, setNotes] = useState('');
  const [working, setWorking] = useState<'' | 'yes' | 'no'>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pad = useRef<{ toBlob: () => Promise<Blob | null>; clear: () => void } | null>(null);
  const onInk = useCallback((v: boolean) => setHasInk(v), []);

  useEffect(() => {
    equipApi<PartCatalogItem[]>(slug, 'work-orders/parts').then(setCatalog).catch(() => setCatalog([]));
  }, [slug]);

  const addPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadEquipmentFile(slug, file, file.name);
      setPhotos((p) => [...p, url].slice(0, 10));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const readings = order.parameters
        .filter((p) => (p.kind === 'check' ? checks[p.id] !== undefined : values[p.id]?.trim()))
        .map((p) => (p.kind === 'check'
          ? { parameterId: p.id, checkValue: checks[p.id] }
          : { parameterId: p.id, numericValue: Number(values[p.id].replace(',', '.')) }));
      const signatureUrl = hasInk && pad.current
        ? await pad.current.toBlob().then((b) => (b ? uploadEquipmentFile(slug, b, 'firma.png') : null))
        : null;
      const done = await equipApi<WorkOrder>(slug, `work-orders/${order.id}/complete`, 'POST', {
        readings: order.qualityPlanId ? readings : undefined,
        hasObservations: observations,
        parts: parts.filter((p) => p.itemId && Number(p.quantity) > 0).map((p) => ({ inventoryItemId: p.itemId, quantity: Number(p.quantity) })),
        signedByName: signatureUrl ? signedBy.trim() : undefined,
        signatureUrl: signatureUrl ?? undefined,
        photos,
        resolutionNotes: notes.trim() || undefined,
        assetWorking: order.type === 'corrective' && working ? working === 'yes' : undefined,
      });
      onDone(done);
    } catch (e) {
      setError(e instanceof EquipmentError || e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {order.qualityPlanId && (
        <section>
          <h4 className="mb-2 text-sm font-semibold">{t('Lecturas', 'Readings')} · {order.qualityPlanName}</h4>
          <div className="space-y-2">
            {order.parameters.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm">{language === 'en' && p.nameEn ? p.nameEn : p.name}{p.isRequired ? ' *' : ''}</p>
                  <p className={ui.muted}>{rangeLabel(p, language)}</p>
                </div>
                {p.kind === 'check' ? (
                  <div className="flex gap-2">
                    <button type="button" className={checks[p.id] === true ? ui.chipOn : ui.chip} onClick={() => setChecks((c) => ({ ...c, [p.id]: true }))}>{t('Sí', 'Yes')}</button>
                    <button type="button" className={checks[p.id] === false ? ui.chipOn : ui.chip} onClick={() => setChecks((c) => ({ ...c, [p.id]: false }))}>No</button>
                  </div>
                ) : (
                  <input inputMode="decimal" className={`${ui.input} w-28 text-right`} value={values[p.id] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value }))} />
                )}
              </div>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={observations} onChange={(e) => setObservations(e.target.checked)} />
            {t('Deja observaciones (aunque todo cumpla)', 'Leaves observations (even if everything passes)')}
          </label>
        </section>
      )}

      {order.type === 'corrective' && (
        <section>
          <h4 className="mb-2 text-sm font-semibold">{t('¿El equipo quedó funcionando?', 'Is the equipment working now?')}</h4>
          <div className="flex gap-2">
            <button type="button" className={working === 'yes' ? ui.chipOn : ui.chip} onClick={() => setWorking('yes')}>{t('Sí, funciona', 'Yes, working')}</button>
            <button type="button" className={working === 'no' ? ui.chipOn : ui.chip} onClick={() => setWorking('no')}>{t('No, queda fuera de uso', 'No, out of service')}</button>
          </div>
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold">{t('Piezas usadas', 'Parts used')}</h4>
          <button type="button" className={buttonClasses('secondary', 'sm')} onClick={() => setParts((p) => [...p, { key: nextKey++, itemId: '', quantity: '1' }])}>+ {t('Pieza', 'Part')}</button>
        </div>
        {parts.length === 0 && <p className={ui.muted}>{t('Sin piezas. Las que agregues salen del inventario al terminar.', 'No parts. Any you add leave inventory when you finish.')}</p>}
        <div className="space-y-2">
          {parts.map((p) => (
            <div key={p.key} className="flex gap-2">
              <select className={ui.input} value={p.itemId} onChange={(e) => setParts((all) => all.map((x) => (x.key === p.key ? { ...x, itemId: e.target.value } : x)))}>
                <option value="">{t('Elige la pieza', 'Choose the part')}</option>
                {catalog.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.quantity})</option>)}
              </select>
              <input inputMode="decimal" className={`${ui.input} w-20 text-right`} value={p.quantity}
                onChange={(e) => setParts((all) => all.map((x) => (x.key === p.key ? { ...x, quantity: e.target.value } : x)))} />
              <button type="button" className="px-2 text-gray-400" aria-label={t('Quitar', 'Remove')} onClick={() => setParts((all) => all.filter((x) => x.key !== p.key))}><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h4 className="mb-2 text-sm font-semibold">{t('Fotos', 'Photos')} ({photos.length}/10)</h4>
        <div className="flex flex-wrap gap-2">
          {photos.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={url} src={url} alt="" className="h-16 w-16 rounded-lg object-cover" />
          ))}
          {photos.length < 10 && (
            <label className={buttonClasses('secondary', 'sm', 'cursor-pointer')}>
              {uploading ? t('Subiendo…', 'Uploading…') : `+ ${t('Foto', 'Photo')}`}
              <input type="file" accept="image/*" capture="environment" className="hidden" disabled={uploading}
                onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          )}
        </div>
      </section>

      <section>
        <h4 className="mb-2 text-sm font-semibold">{t('Firma del cliente', 'Customer signature')}</h4>
        <input className={`${ui.input} mb-2`} placeholder={t('Nombre de quien firma', 'Name of signer')} value={signedBy} onChange={(e) => setSignedBy(e.target.value)} />
        <SignaturePad onChange={onInk} padRef={pad} clearLabel={t('Borrar firma', 'Clear signature')} />
      </section>

      <section>
        <label className={ui.label}>{t('Qué se hizo', 'What was done')}</label>
        <textarea className={ui.input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </section>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={ui.secondary} onClick={onCancel} disabled={saving}>{t('Volver', 'Back')}</button>
        <button type="button" className={ui.primary} onClick={submit} disabled={saving || uploading || (hasInk && !signedBy.trim())}>
          {saving ? t('Guardando…', 'Saving…') : t('Terminar orden', 'Finish work order')}
        </button>
      </div>
    </div>
  );
}
