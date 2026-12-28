'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import { generateBrandedQrDataUrl } from '@/lib/qr';
import type { AdminRoute } from '@/lib/delivery';
import { formatDay, fromTimeInput, toTimeInput, type RouteAnnouncement, type ServiceZone } from '@/lib/embarques';
import { input, jsonInit, label, outlineBtn, primaryBtn, type Notify } from './ui';

interface Props {
  slug: string;
  route: AdminRoute;
  zones: ServiceZone[];
  businessName: string;
  logoUrl: string | null;
  notify: Notify;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Solicitudes por enlace de una ruta: interruptor, zona y ventana, y lo que se comparte (texto ES/EN, enlace y QR).
export function AnnouncementPanel({ slug, route, zones, businessName, logoUrl, notify }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [data, setData] = useState<RouteAnnouncement | 'loading' | 'error'>('loading');
  const [form, setForm] = useState({ on: false, zoneId: '', start: '', end: '', code: '' });
  const [saving, setSaving] = useState(false);
  const url = `/api/space/${slug}/routes/${route.id}/announcement`;

  function apply(a: RouteAnnouncement) {
    setData(a);
    setForm({
      on: a.acceptsPublicRequests,
      zoneId: a.pickupZoneId ?? (zones.length === 1 ? zones[0].id : ''),
      start: toTimeInput(a.windowStart),
      end: toTimeInput(a.windowEnd),
      code: a.publicCode ?? '',
    });
  }

  useEffect(() => {
    let alive = true;
    fetch(url, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('announcement');
        const a: RouteAnnouncement = await res.json();
        if (alive) apply(a);
      })
      .catch(() => alive && setData('error'));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  async function save() {
    if (form.on && !form.zoneId) {
      notify.error(getText('Elige la zona donde recoge esta ruta.', 'Choose the zone this route picks up in.'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        url,
        jsonInit('PUT', {
          acceptsPublicRequests: form.on,
          pickupZoneId: form.zoneId || null,
          windowStart: fromTimeInput(form.start),
          windowEnd: fromTimeInput(form.end),
          publicCode: form.code.trim() || null,
        }),
      );
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar.', "Couldn't save.")));
        return;
      }
      apply(await res.json());
      notify.success(form.on ? getText('La ruta recibe solicitudes por enlace.', 'The route takes requests by link.') : getText('Guardado.', 'Saved.'));
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify.success(getText('Copiado.', 'Copied.'));
    } catch {
      notify.error(getText('El navegador no dejó copiar.', 'The browser blocked copying.'));
    }
  }

  async function printQr(link: string) {
    // La ventana se abre antes de cualquier espera: después, el navegador la toma por emergente y la bloquea.
    const w = window.open('', '_blank');
    if (!w) {
      notify.error(getText('El navegador bloqueó la ventana de impresión.', 'The browser blocked the print window.'));
      return;
    }
    const src = await generateBrandedQrDataUrl(link, { logoUrl, caption: businessName, width: 900 });
    const zone = zones.find((z) => z.id === form.zoneId)?.name;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${esc(businessName)}</title><style>body{font-family:sans-serif;text-align:center;margin:24px;color:#111}h1{font-size:28px;margin:0 0 6px}p{font-size:18px;margin:4px 0}img{width:100%;max-width:460px;margin:16px auto;display:block}.k{font:14px monospace;color:#444;word-break:break-all}</style></head><body><h1>${esc(getText('Pide tu recogida', 'Request your pickup'))}</h1><p>${esc([zone, formatDay(route.routeDate, language)].filter(Boolean).join(' · '))}</p><img src="${src}" alt="QR"><p class="k">${esc(link)}</p><script>window.onload=function(){window.print()}</script></body></html>`,
    );
    w.document.close();
  }

  if (data === 'loading') return <p className="text-xs text-text-muted">{getText('Cargando…', 'Loading…')}</p>;
  if (data === 'error') return <p className="text-xs text-red-600">{getText('No se pudieron cargar las solicitudes por enlace.', "Couldn't load link requests.")}</p>;

  return (
    <section className="rounded-xl border border-border bg-surface-elevated p-3">
      <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
        <span className="text-sm font-semibold text-text-primary">{getText('Recibir solicitudes por enlace', 'Take requests by link')}</span>
        <input type="checkbox" role="switch" checked={form.on} onChange={(e) => setForm({ ...form, on: e.target.checked })} className="h-5 w-5 shrink-0 accent-brand-primary" />
      </label>

      {zones.length === 0 && form.on && (
        <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
          {getText('Primero crea una zona de recogida en Tarifario.', 'First create a pickup zone in Rates.')}
        </p>
      )}

      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className={`${label} col-span-2 sm:col-span-1`}>
          {getText('Zona de recogida', 'Pickup zone')}
          <select value={form.zoneId} onChange={(e) => setForm({ ...form, zoneId: e.target.value })} className={`${input} mt-1`}>
            <option value="">{getText('Elige una zona', 'Choose a zone')}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{language === 'en' && z.nameEn ? z.nameEn : z.name}</option>
            ))}
          </select>
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          {getText('Código del enlace', 'Link code')}
          <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder={getText('Se crea solo', 'Created for you')} maxLength={40} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          {getText('Desde', 'From')}
          <input type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          {getText('Hasta', 'To')}
          <input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className={`${input} mt-1`} />
        </label>
      </div>
      <button type="button" onClick={save} disabled={saving} className={`${primaryBtn} mt-3`}>
        {saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}
      </button>

      {data.acceptsPublicRequests && data.url && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-sm font-semibold text-text-primary">{getText('Compartir', 'Share')}</p>
          <p className="mt-1 break-all text-xs text-text-secondary">{data.url}</p>
          <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-3 text-xs text-text-secondary">
            {language === 'en' ? data.textEn : data.textEs}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(data.textEs ?? '')} className={outlineBtn}>{getText('Copiar texto en español', 'Copy Spanish text')}</button>
            <button type="button" onClick={() => copy(data.textEn ?? '')} className={outlineBtn}>{getText('Copiar texto en inglés', 'Copy English text')}</button>
            <button type="button" onClick={() => copy(data.url ?? '')} className={outlineBtn}>{getText('Copiar enlace', 'Copy link')}</button>
            <button type="button" onClick={() => printQr(data.url ?? '')} className={outlineBtn}>{getText('Imprimir QR', 'Print QR')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
