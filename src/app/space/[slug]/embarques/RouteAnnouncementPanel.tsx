'use client';

// Anuncio de una ruta: abre las solicitudes por enlace y da el texto (ES/EN), el enlace y el QR para el grupo o el mostrador.
// El texto y la dirección los arma el API: no llevan nombres, direcciones ni teléfonos.
import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import { generateBrandedQrDataUrl } from '@/lib/qr';
import { toApiTime, toInputTime, type RouteAnnouncement, type ServiceZone } from '@/lib/embarques';
import type { BrandInfo } from '@/lib/pdf/document';
import { input, label, primaryBtn, smallBtn, type Notify } from './styles';

interface Props {
  slug: string;
  routeId: string;
  zones: ServiceZone[];
  brand: BrandInfo;
  notify: Notify;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function RouteAnnouncementPanel({ slug, routeId, zones, brand, notify }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [saved, setSaved] = useState<RouteAnnouncement | 'loading' | 'error'>('loading');
  const [form, setForm] = useState({ on: false, zoneId: '', start: '', end: '', code: '' });
  const [saving, setSaving] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const endpoint = `/api/space/${slug}/routes/${routeId}/announcement`;

  function apply(a: RouteAnnouncement) {
    setSaved(a);
    setForm({ on: a.acceptsPublicRequests, zoneId: a.pickupZoneId ?? '', start: toInputTime(a.windowStart), end: toInputTime(a.windowEnd), code: a.publicCode ?? '' });
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) throw new Error();
        const data: RouteAnnouncement = await res.json();
        if (alive) apply(data);
      } catch {
        if (alive) setSaved('error');
      }
    })();
    return () => { alive = false; };
  }, [endpoint]);

  const current = typeof saved === 'string' ? null : saved;
  const live = current?.acceptsPublicRequests && current.url ? current : null;
  const liveUrl = live?.url ?? null;

  useEffect(() => {
    setQr(null);
    if (!liveUrl) return;
    let alive = true;
    generateBrandedQrDataUrl(liveUrl, { width: 640, margin: 2, logoUrl: brand.logoUrl, caption: brand.name })
      .then((img) => { if (alive) setQr(img); })
      .catch(() => { /* sin QR quedan el enlace y el texto */ });
    return () => { alive = false; };
  }, [liveUrl, brand.logoUrl, brand.name]);

  async function save(on: boolean) {
    if (on && !form.zoneId) {
      notify.error(getText('Elige la zona donde recoge esta ruta.', 'Choose the zone this route picks up in.'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acceptsPublicRequests: on, pickupZoneId: form.zoneId || null,
          windowStart: toApiTime(form.start), windowEnd: toApiTime(form.end), publicCode: form.code.trim() || null,
        }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar el anuncio.', "Couldn't save the announcement.")));
        return;
      }
      apply(await res.json());
      notify.success(on ? getText('La ruta recibe solicitudes por enlace.', 'The route is taking requests by link.') : getText('Solicitudes por enlace cerradas.', 'Requests by link closed.'));
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function copy(text: string | null, done: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      notify.success(done);
    } catch {
      notify.error(getText('El navegador no dejó copiar. Mantén presionado el enlace y cópialo.', "The browser didn't allow copying. Press and hold the link to copy it."));
    }
  }

  function printQr() {
    if (!qr || !liveUrl) return;
    const w = window.open('', '_blank');
    if (!w) {
      notify.error(getText('El navegador bloqueó la ventana de impresión.', 'The browser blocked the print window.'));
      return;
    }
    const url = esc(liveUrl);
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${esc(brand.name)}</title><style>body{font-family:sans-serif;margin:0;padding:15mm;text-align:center;color:#111}h1{font-size:30px;margin:0 0 4px}p{font-size:16px;margin:0 0 14px}img{width:120mm;max-width:100%}small{font:13px monospace;word-break:break-all}</style></head><body><h1>Solicita tu recogida</h1><p>Request your pickup</p><img src="${qr}"><br><small>${url}</small><script>window.onload=function(){window.print()}</script></body></html>`,
    );
    w.document.close();
  }

  if (saved === 'loading') return <p className="text-xs text-text-muted">{getText('Cargando anuncio…', 'Loading announcement…')}</p>;
  if (saved === 'error') return <p className="text-xs text-red-600 dark:text-red-400">{getText('No se pudo cargar el anuncio de esta ruta.', "Couldn't load this route's announcement.")}</p>;

  const pickupZones = zones.filter((z) => z.purpose === 'pickup' && (z.isActive || z.id === form.zoneId));
  const dirty = current !== null && (form.zoneId !== (current.pickupZoneId ?? '') || form.start !== toInputTime(current.windowStart)
    || form.end !== toInputTime(current.windowEnd) || form.code !== (current.publicCode ?? ''));

  return (
    <section className="space-y-4 rounded-xl border border-border p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          role="switch"
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand-primary)]"
          checked={form.on}
          disabled={saving}
          onChange={(e) => {
            const on = e.target.checked;
            // Apagar se guarda al momento; encender espera a que elija la zona si todavía no la tiene.
            if (!on || form.zoneId) void save(on);
            else setForm({ ...form, on });
          }}
        />
        <span>
          <span className="text-sm font-semibold">{getText('Recibir solicitudes por enlace', 'Take requests by link')}</span>
          <span className="block text-xs text-text-muted">{getText('Quien abra el enlace pide su recogida en esta ruta. Se cierra solo cuando la ruta sale.', 'Anyone who opens the link requests a pickup on this route. It closes when the route leaves.')}</span>
        </span>
      </label>

      {form.on && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={label}>{getText('Zona de recogida', 'Pickup zone')}</span>
              <select className={input} value={form.zoneId} onChange={(e) => setForm({ ...form, zoneId: e.target.value })}>
                <option value="">{getText('Elige una zona', 'Choose a zone')}</option>
                {pickupZones.map((z) => <option key={z.id} value={z.id}>{language === 'en' ? z.nameEn || z.name : z.name}</option>)}
              </select>
            </label>
            <label>
              <span className={label}>{getText('Código del enlace', 'Link code')}</span>
              <input className={input} value={form.code} maxLength={40} placeholder={getText('Se crea solo', 'Created for you')} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </label>
            <label><span className={label}>{getText('Desde', 'From')}</span><input type="time" className={input} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
            <label><span className={label}>{getText('Hasta', 'Until')}</span><input type="time" className={input} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
          </div>
          {live && form.code !== (live.publicCode ?? '') && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{getText('Si cambias el código, el enlace y los QR que ya compartiste dejan de abrir esta ruta.', 'If you change the code, links and QR codes you already shared will stop opening this route.')}</p>
          )}
          {(dirty || !live) && (
            <button type="button" onClick={() => save(true)} disabled={saving} className={primaryBtn}>
              {saving ? getText('Guardando…', 'Saving…') : live ? getText('Guardar cambios', 'Save changes') : getText('Abrir solicitudes', 'Open requests')}
            </button>
          )}
        </>
      )}

      {live && !dirty && (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="min-w-0 flex-1 space-y-3">
            <p className="whitespace-pre-line break-words rounded-xl bg-surface-elevated p-3 text-sm">{language === 'en' ? live.textEn : live.textEs}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => copy(live.textEs, getText('Texto en español copiado.', 'Spanish text copied.'))} className={smallBtn}>{getText('Copiar texto ES', 'Copy text ES')}</button>
              <button type="button" onClick={() => copy(live.textEn, getText('Texto en inglés copiado.', 'English text copied.'))} className={smallBtn}>{getText('Copiar texto EN', 'Copy text EN')}</button>
              <button type="button" onClick={() => copy(live.url, getText('Enlace copiado.', 'Link copied.'))} className={smallBtn}>{getText('Copiar enlace', 'Copy link')}</button>
            </div>
          </div>
          {qr && (
            <div className="shrink-0 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL generada en el navegador */}
              <img src={qr} alt={getText('Código QR del enlace', 'QR code for the link')} className="mx-auto w-40 rounded-lg border border-border bg-white" />
              <div className="mt-2 flex justify-center gap-2">
                <button type="button" onClick={printQr} className={smallBtn}>{getText('Imprimir QR', 'Print QR')}</button>
                <a href={qr} download={`qr-${live.publicCode}.png`} className={`${smallBtn} inline-flex items-center`}>{getText('Descargar', 'Download')}</a>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
