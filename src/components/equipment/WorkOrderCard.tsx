'use client';

import { formatDay, RESULT_LABEL, ui, WO_STATUS_LABEL, WO_TYPE_LABEL, type Lang, type WorkOrder } from '@/lib/equipment';

/** Resumen de una orden: tipo, equipo, cliente, sede con mapa, fecha y técnico. Sin precios: lo ve el técnico. */
export function WorkOrderSummary({ order, language, full = false }: { order: WorkOrder; language: Lang; full?: boolean }) {
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const map = order.gpsLat != null && order.gpsLng != null
    ? `https://www.google.com/maps/search/?api=1&query=${order.gpsLat},${order.gpsLng}`
    : order.siteAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.siteAddress)}` : null;
  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold dark:bg-neutral-800">{WO_TYPE_LABEL[order.type][language]}</span>
        <span className={ui.muted}>{WO_STATUS_LABEL[order.status][language]}</span>
        {order.assetDown && order.status !== 'done' && (
          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-900/40 dark:text-red-300">{t('No funciona', 'Not working')}</span>
        )}
      </div>
      <p className="font-semibold">{order.title}</p>
      {order.assetLabel && <p className={ui.muted}>{order.assetLabel}</p>}
      {order.customerName && <p>{order.customerName}{order.siteName ? ` · ${order.siteName}` : ''}</p>}
      {full && order.siteAddress && <p className={ui.muted}>{order.siteAddress}</p>}
      {full && (order.contactName || order.contactPhone) && (
        <p className={ui.muted}>
          {order.contactName}{order.contactPhone ? ' · ' : ''}
          {order.contactPhone && <a className="underline" href={`tel:${order.contactPhone}`}>{order.contactPhone}</a>}
        </p>
      )}
      {full && map && <a href={map} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline">{t('Abrir en el mapa', 'Open in maps')}</a>}
      <p className={ui.muted}>
        {order.scheduledFor ? `${t('Para el', 'For')} ${formatDay(order.scheduledFor, language)}` : t('Sin fecha', 'No date')}
        {order.assignedName ? ` · ${order.assignedName}` : ` · ${t('Sin técnico', 'No technician')}`}
      </p>
      {full && order.description && <p className="whitespace-pre-line">{order.description}</p>}
      {full && order.status === 'done' && (
        <div className="mt-2 space-y-1 border-t border-gray-200 pt-2 dark:border-neutral-800">
          <p className={ui.muted}>{t('Hecha', 'Done')} {order.doneAt ? formatDay(order.doneAt, language) : ''}{order.doneByName ? ` · ${order.doneByName}` : ''}</p>
          {order.inspectionResult && <p className={RESULT_LABEL[order.inspectionResult]?.cls}>{RESULT_LABEL[order.inspectionResult]?.[language]}</p>}
          {order.resolutionNotes && <p className="whitespace-pre-line">{order.resolutionNotes}</p>}
          {order.parts.length > 0 && (
            <ul className={ui.muted}>
              {order.parts.map((p) => <li key={p.id}>{p.quantity} × {p.itemName}{p.lotNumber ? ` (${p.lotNumber})` : ''}</li>)}
            </ul>
          )}
          {order.photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {order.photos.map((url) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-14 w-14 rounded-lg object-cover" />
                </a>
              ))}
            </div>
          )}
          {order.signatureUrl && (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={order.signatureUrl} alt={t('Firma', 'Signature')} className="h-16 rounded bg-white" />
              <p className={ui.muted}>{order.signedByName}</p>
            </div>
          )}
        </div>
      )}
      {full && order.status === 'canceled' && order.cancelReason && <p className={ui.muted}>{order.cancelReason}</p>}
    </div>
  );
}
