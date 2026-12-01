'use client';

// src/app/space/[slug]/imprint/RoyaltiesPanel.tsx
// Ventas por canal y regalías del sello. Arriba el rango de meses; dos vistas:
// - Estados de cuenta: por autor, lo devengado según su contrato, lo pagado y el saldo; registrar un pago.
// - Ventas: el libro de ventas (las directas de MaalCa entran solas), cargar una línea a mano o importar el CSV
//   del reporte de la tienda (KDP, IngramSpark, Lulu) eligiendo qué columna es qué.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseAmount, parseCsv } from '@/lib/csv';
import {
  SALE_CHANNELS, SALE_FORMATS, formatAmount,
  type RoyaltyStatement, type RoyaltyWorkOption, type SaleChannel, type SaleFormat, type WorkSaleRow,
} from '@/lib/creator';

interface Props {
  base: string; // /api/space/{slug}/imprint
  getText: (es: string, en: string) => string;
  lang: 'es' | 'en';
}

const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';

const IMPORT_FIELDS = ['isbn', 'title', 'period', 'format', 'quantity', 'gross', 'net', 'currency'] as const;
type ImportField = typeof IMPORT_FIELDS[number];

// Adivina la columna por el encabezado (inglés de las tiendas o español).
const HINTS: Record<ImportField, RegExp> = {
  isbn: /isbn|asin|ean/i,
  title: /^t[ií]tulo|^title|book title/i,
  period: /fecha|date|month|mes|period|per[ií]odo|royalty date|sale date/i,
  format: /formato|format|binding|transaction type|type/i,
  quantity: /units|unidades|cantidad|quantity|qty|net units/i,
  gross: /list price|precio|gross|bruto|sales amount/i,
  net: /royalty|regal[ií]a|net|neto|earnings|compensation|payout|ganancia/i,
  currency: /currency|moneda/i,
};

async function call<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    if (res.status === 204) return { ok: true, data: null };
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, data: null, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, data };
  } catch {
    return { ok: false, data: null, error: 'network' };
  }
}

function thisYear() {
  const y = new Date().getFullYear();
  return { from: `${y}-01`, to: `${y}-12` };
}

export function RoyaltiesPanel({ base, getText, lang }: Props) {
  const [range, setRange] = useState(thisYear);
  const [view, setView] = useState<'statements' | 'sales'>('statements');
  const [statements, setStatements] = useState<RoyaltyStatement[]>([]);
  const [sales, setSales] = useState<WorkSaleRow[]>([]);
  const [works, setWorks] = useState<RoyaltyWorkOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const money = (n: number, c: string) => formatAmount(n, c, lang);
  const label = <T extends string>(list: { value: T; es: string; en: string }[], v: T) => {
    const x = list.find((i) => i.value === v);
    return x ? getText(x.es, x.en) : v;
  };

  const q = `from=${range.from}&to=${range.to}`;
  const load = useCallback(async () => {
    const [st, sa, wo] = await Promise.all([
      call<RoyaltyStatement[]>(`${base}/royalties/statements?${q}`),
      call<WorkSaleRow[]>(`${base}/royalties/sales?${q}`),
      call<RoyaltyWorkOption[]>(`${base}/royalties/works`),
    ]);
    if (st.ok && st.data) setStatements(st.data);
    if (sa.ok && sa.data) setSales(sa.data);
    if (wo.ok && wo.data) setWorks(wo.data);
  }, [base, q]);
  useEffect(() => { void load(); }, [load]);

  // ── Pago de regalías ──
  const [payFor, setPayFor] = useState<RoyaltyStatement | null>(null);
  const [pay, setPay] = useState({ amount: '', paidAt: new Date().toISOString().slice(0, 10), method: '', reference: '' });
  async function savePayment() {
    if (!payFor) return;
    setBusy(true);
    const r = await call(`${base}/royalties/payments`, {
      method: 'POST',
      body: JSON.stringify({
        authorAffiliateId: payFor.authorAffiliateId, amount: Number(pay.amount), currency: payFor.currency,
        paidAt: `${pay.paidAt}T12:00:00Z`, method: pay.method || null, reference: pay.reference || null,
      }),
    });
    setBusy(false);
    if (!r.ok) { setMsg({ kind: 'error', text: r.error ?? getText('No se pudo guardar el pago.', 'Could not save the payment.') }); return; }
    setPayFor(null);
    setMsg({ kind: 'ok', text: getText('Pago registrado.', 'Payment recorded.') });
    void load();
  }
  async function deletePayment(id: string) {
    if (!window.confirm(getText('¿Borrar este pago?', 'Delete this payment?'))) return;
    const r = await call(`${base}/royalties/payments/${id}`, { method: 'DELETE' });
    if (r.ok) void load();
  }

  // ── Línea a mano ──
  const emptySale = { workId: '', channel: 'kdp' as SaleChannel, format: 'ebook' as SaleFormat, period: new Date().toISOString().slice(0, 7), quantity: '', net: '', gross: '', currency: 'USD', note: '' };
  const [sale, setSale] = useState<typeof emptySale | null>(null);
  async function saveSale() {
    if (!sale) return;
    setBusy(true);
    const r = await call(`${base}/royalties/sales`, {
      method: 'POST',
      body: JSON.stringify({
        workId: sale.workId, channel: sale.channel, format: sale.format, period: sale.period,
        quantity: Number(sale.quantity || 0), netAmount: Number(sale.net), grossAmount: sale.gross ? Number(sale.gross) : null,
        currency: sale.currency, note: sale.note || null,
      }),
    });
    setBusy(false);
    if (!r.ok) { setMsg({ kind: 'error', text: r.error ?? getText('No se pudo guardar.', 'Could not save.') }); return; }
    setSale(null);
    void load();
  }
  async function deleteSale(id: string) {
    if (!window.confirm(getText('¿Borrar esta línea?', 'Delete this line?'))) return;
    const r = await call(`${base}/royalties/sales/${id}`, { method: 'DELETE' });
    if (r.ok) void load();
  }

  // ── Importar CSV ──
  const [csv, setCsv] = useState<{ header: string[]; rows: string[][]; channel: Exclude<SaleChannel, 'direct'>; map: Record<ImportField, number>; fileName: string } | null>(null);
  const [lastBatch, setLastBatch] = useState<{ id: string; imported: number; unmatched: { row: number; isbn: string | null; title: string | null; reason: string }[] } | null>(null);
  async function readFile(file: File) {
    const text = await file.text();
    const all = parseCsv(text);
    if (all.length < 2) { setMsg({ kind: 'error', text: getText('El archivo no trae filas.', 'The file has no rows.') }); return; }
    // Algunos reportes traen líneas de título antes del encabezado: se toma la primera fila con 3+ columnas llenas.
    const headerIndex = all.findIndex((r) => r.filter((x) => x.trim()).length >= 3);
    const header = all[Math.max(0, headerIndex)].map((h) => h.trim());
    const map = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, header.findIndex((h) => HINTS[f].test(h))])) as Record<ImportField, number>;
    const name = file.name.toLowerCase();
    const channel: Exclude<SaleChannel, 'direct'> = name.includes('kdp') || name.includes('amazon') ? 'kdp' : name.includes('ingram') ? 'ingram' : name.includes('lulu') ? 'lulu' : 'other';
    setCsv({ header, rows: all.slice(headerIndex + 1), channel, map, fileName: file.name });
    setLastBatch(null);
  }
  const preview = useMemo(() => {
    if (!csv) return [];
    const get = (r: string[], f: ImportField) => (csv.map[f] >= 0 ? (r[csv.map[f]] ?? '').trim() : '');
    return csv.rows.map((r) => ({
      isbn: get(r, 'isbn') || null,
      title: get(r, 'title') || null,
      period: get(r, 'period'),
      format: get(r, 'format') || null,
      quantity: Math.round(parseAmount(get(r, 'quantity')) ?? 0),
      grossAmount: parseAmount(get(r, 'gross')),
      netAmount: parseAmount(get(r, 'net')) ?? 0,
      currency: get(r, 'currency') || null,
    })).filter((r) => (r.isbn || r.title) && r.period);
  }, [csv]);
  async function runImport() {
    if (!csv) return;
    setBusy(true);
    const r = await call<{ batchId: string; imported: number; unmatched: { row: number; isbn: string | null; title: string | null; reason: string }[] }>(
      `${base}/royalties/import`, { method: 'POST', body: JSON.stringify({ channel: csv.channel, rows: preview }) });
    setBusy(false);
    if (!r.ok || !r.data) { setMsg({ kind: 'error', text: r.error ?? getText('No se pudo importar.', 'Could not import.') }); return; }
    setLastBatch({ id: r.data.batchId, imported: r.data.imported, unmatched: r.data.unmatched });
    setCsv(null);
    void load();
  }
  async function undoImport() {
    if (!lastBatch) return;
    const r = await call<{ deleted: number }>(`${base}/royalties/import/${lastBatch.id}`, { method: 'DELETE' });
    if (r.ok) { setLastBatch(null); void load(); }
  }

  const fieldLabel: Record<ImportField, string> = {
    isbn: 'ISBN / ASIN', title: getText('Título', 'Title'), period: getText('Fecha o mes', 'Date or month'),
    format: getText('Formato', 'Format'), quantity: getText('Unidades', 'Units'), gross: getText('Precio / bruto', 'Price / gross'),
    net: getText('Neto para el sello (regalía de la tienda)', 'Net to the imprint (store royalty)'), currency: getText('Moneda', 'Currency'),
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{getText('Ventas y regalías', 'Sales and royalties')}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'La regalía del autor se calcula sobre lo que le llegó al sello (lo que la tienda reporta como regalía o ganancia), con el porcentaje de su contrato. Las ventas directas de MaalCa entran solas.',
            "The author's royalty is calculated on what reached the imprint (what the store reports as royalty or earnings), at their contract rate. MaalCa direct sales come in automatically.",
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm"><span className={labelClass}>{getText('Desde', 'From')}</span>
          <input type="month" className={inputClass} value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
        <label className="text-sm"><span className={labelClass}>{getText('Hasta', 'To')}</span>
          <input type="month" className={inputClass} value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
        <div className="ml-auto flex gap-2" role="tablist">
          {(['statements', 'sales'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${view === v ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : 'border-gray-300 text-gray-500 dark:border-neutral-700 dark:text-neutral-400'}`}>
              {v === 'statements' ? getText('Estados de cuenta', 'Statements') : getText('Ventas', 'Sales')}
            </button>
          ))}
        </div>
      </div>

      {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${msg.kind === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{msg.text}</p>}

      {view === 'statements' && (
        statements.length === 0 ? (
          <p className={`${cardClass} text-sm text-gray-500 dark:text-neutral-400`}>{getText('Todavía no hay ventas de autores del sello en ese rango.', 'No sales of imprint authors in that range yet.')}</p>
        ) : (
          <ul className="space-y-3">
            {statements.map((s) => (
              <li key={`${s.authorAffiliateId}-${s.currency}`} className={cardClass}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{s.authorName}</p>
                  <p className="text-sm">
                    {getText('Devengado', 'Accrued')} <b>{money(s.accrued, s.currency)}</b> · {getText('pagado', 'paid')} {money(s.paid, s.currency)} ·{' '}
                    <span className={s.balance > 0 ? 'font-semibold text-amber-700 dark:text-amber-400' : ''}>{getText('saldo', 'balance')} {money(s.balance, s.currency)}</span>
                  </p>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                  {s.hasContract
                    ? getText(`Contrato: ebook ${s.rateEbookPercent}% · impreso ${s.ratePrintPercent}%`, `Contract: ebook ${s.rateEbookPercent}% · print ${s.ratePrintPercent}%`)
                    : getText('Sin contrato con el sello: la regalía sale en 0%.', 'No contract with the imprint: royalty shows as 0%.')}
                </p>
                {s.lines.length > 0 && (
                  <table className="mt-3 w-full text-sm">
                    <thead><tr className="text-left text-xs text-gray-500 dark:text-neutral-400">
                      <th className="py-1 font-medium">{getText('Obra', 'Work')}</th><th className="font-medium">{getText('Canal', 'Channel')}</th>
                      <th className="text-right font-medium">{getText('Unid.', 'Units')}</th><th className="text-right font-medium">{getText('Neto', 'Net')}</th>
                      <th className="text-right font-medium">%</th><th className="text-right font-medium">{getText('Regalía', 'Royalty')}</th>
                    </tr></thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
                      {s.lines.map((l) => (
                        <tr key={`${l.workId}-${l.channel}-${l.format}`}>
                          <td className="py-1.5">{l.workTitle} <span className="text-xs text-gray-500">· {label(SALE_FORMATS, l.format)}</span></td>
                          <td>{label(SALE_CHANNELS, l.channel)}</td>
                          <td className="text-right">{l.quantity}</td>
                          <td className="text-right">{money(l.netAmount, s.currency)}</td>
                          <td className="text-right">{l.ratePercent}</td>
                          <td className="text-right font-medium">{money(l.royalty, s.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {s.payments.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-gray-600 dark:text-neutral-300">
                    {s.payments.map((p) => (
                      <li key={p.id} className="flex flex-wrap gap-2">
                        <span>{getText('Pago', 'Payment')} {new Date(p.paidAt).toLocaleDateString(lang === 'es' ? 'es-DO' : 'en-US', { timeZone: 'UTC' })}: <b>{money(p.amount, p.currency)}</b></span>
                        {p.method && <span>· {p.method}</span>}{p.reference && <span>· {p.reference}</span>}
                        <button type="button" onClick={() => void deletePayment(p.id)} className="text-red-600 hover:underline dark:text-red-400">{getText('borrar', 'delete')}</button>
                      </li>
                    ))}
                  </ul>
                )}
                {payFor?.authorAffiliateId === s.authorAffiliateId && payFor.currency === s.currency ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-4">
                    <input className={inputClass} type="number" min={0.01} step="0.01" placeholder={getText('Monto', 'Amount')} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                    <input className={inputClass} type="date" value={pay.paidAt} onChange={(e) => setPay({ ...pay, paidAt: e.target.value })} />
                    <input className={inputClass} placeholder={getText('Método (Zelle, transferencia…)', 'Method (Zelle, transfer…)')} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} />
                    <input className={inputClass} placeholder={getText('Referencia', 'Reference')} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
                    <div className="flex gap-2 sm:col-span-4">
                      <button type="button" className={primaryBtn} disabled={busy || !(Number(pay.amount) > 0)} onClick={() => void savePayment()}>{getText('Guardar pago', 'Save payment')}</button>
                      <button type="button" className={secondaryBtn} onClick={() => setPayFor(null)}>{getText('Cancelar', 'Cancel')}</button>
                    </div>
                  </div>
                ) : (
                  s.hasContract && (
                    <button type="button" className="mt-3 text-sm font-medium text-brand-primary hover:underline"
                      onClick={() => { setPayFor(s); setPay({ amount: s.balance > 0 ? String(s.balance) : '', paidAt: new Date().toISOString().slice(0, 10), method: '', reference: '' }); }}>
                      {getText('Registrar pago', 'Record payment')}
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
        )
      )}

      {view === 'sales' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} disabled={works.length === 0} onClick={() => setSale({ ...emptySale, workId: works[0]?.workId ?? '' })}>
              {getText('+ Línea a mano', '+ Manual line')}
            </button>
            <label className={`${secondaryBtn} cursor-pointer`}>
              {getText('Importar reporte (CSV)', 'Import report (CSV)')}
              <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ''; }} />
            </label>
          </div>
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            {getText('Si la tienda te da Excel (.xlsx), ábrelo y guárdalo como CSV. Las obras se reconocen por el ISBN de su ficha (ebook o impreso) o por el título exacto.',
              'If the store gives you Excel (.xlsx), open it and save it as CSV. Works are matched by the ISBN in their record (ebook or print) or by exact title.')}
          </p>

          {sale && (
            <div className={`${cardClass} grid gap-3 sm:grid-cols-3`}>
              <label className="sm:col-span-3"><span className={labelClass}>{getText('Obra', 'Work')}</span>
                <select className={inputClass} value={sale.workId} onChange={(e) => setSale({ ...sale, workId: e.target.value })}>
                  {works.map((w) => <option key={w.workId} value={w.workId}>{w.title} — {w.authorName}</option>)}
                </select></label>
              <label><span className={labelClass}>{getText('Canal', 'Channel')}</span>
                <select className={inputClass} value={sale.channel} onChange={(e) => setSale({ ...sale, channel: e.target.value as SaleChannel })}>
                  {SALE_CHANNELS.filter((c) => c.value !== 'direct').map((c) => <option key={c.value} value={c.value}>{getText(c.es, c.en)}</option>)}
                </select></label>
              <label><span className={labelClass}>{getText('Formato', 'Format')}</span>
                <select className={inputClass} value={sale.format} onChange={(e) => setSale({ ...sale, format: e.target.value as SaleFormat })}>
                  {SALE_FORMATS.map((c) => <option key={c.value} value={c.value}>{getText(c.es, c.en)}</option>)}
                </select></label>
              <label><span className={labelClass}>{getText('Mes', 'Month')}</span>
                <input type="month" className={inputClass} value={sale.period} onChange={(e) => setSale({ ...sale, period: e.target.value })} /></label>
              <label><span className={labelClass}>{getText('Unidades', 'Units')}</span>
                <input type="number" className={inputClass} value={sale.quantity} onChange={(e) => setSale({ ...sale, quantity: e.target.value })} /></label>
              <label><span className={labelClass}>{getText('Neto para el sello', 'Net to the imprint')}</span>
                <input type="number" step="0.01" className={inputClass} value={sale.net} onChange={(e) => setSale({ ...sale, net: e.target.value })} /></label>
              <label><span className={labelClass}>{getText('Moneda', 'Currency')}</span>
                <input className={inputClass} maxLength={3} value={sale.currency} onChange={(e) => setSale({ ...sale, currency: e.target.value.toUpperCase() })} /></label>
              <label className="sm:col-span-3"><span className={labelClass}>{getText('Nota (opcional)', 'Note (optional)')}</span>
                <input className={inputClass} maxLength={500} value={sale.note} onChange={(e) => setSale({ ...sale, note: e.target.value })} /></label>
              <div className="flex gap-2 sm:col-span-3">
                <button type="button" className={primaryBtn} disabled={busy || !sale.workId || sale.net === ''} onClick={() => void saveSale()}>{getText('Guardar', 'Save')}</button>
                <button type="button" className={secondaryBtn} onClick={() => setSale(null)}>{getText('Cancelar', 'Cancel')}</button>
              </div>
            </div>
          )}

          {csv && (
            <div className={`${cardClass} space-y-3`}>
              <p className="text-sm font-medium">{csv.fileName} · {preview.length} {getText('filas', 'rows')}</p>
              <label className="block max-w-xs"><span className={labelClass}>{getText('Canal del reporte', 'Report channel')}</span>
                <select className={inputClass} value={csv.channel} onChange={(e) => setCsv({ ...csv, channel: e.target.value as Exclude<SaleChannel, 'direct'> })}>
                  {SALE_CHANNELS.filter((c) => c.value !== 'direct').map((c) => <option key={c.value} value={c.value}>{getText(c.es, c.en)}</option>)}
                </select></label>
              <div className="grid gap-2 sm:grid-cols-2">
                {IMPORT_FIELDS.map((f) => (
                  <label key={f}><span className={labelClass}>{fieldLabel[f]}</span>
                    <select className={inputClass} value={csv.map[f]} onChange={(e) => setCsv({ ...csv, map: { ...csv.map, [f]: Number(e.target.value) } })}>
                      <option value={-1}>{getText('— no viene —', '— not present —')}</option>
                      {csv.header.map((h, i) => <option key={i} value={i}>{h || `#${i + 1}`}</option>)}
                    </select></label>
                ))}
              </div>
              {preview.length > 0 && (
                <p className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Primera fila', 'First row')}: {preview[0].isbn ?? preview[0].title} · {preview[0].period} · {preview[0].quantity} · {preview[0].netAmount}
                </p>
              )}
              <div className="flex gap-2">
                <button type="button" className={primaryBtn} disabled={busy || preview.length === 0 || csv.map.net < 0 || (csv.map.isbn < 0 && csv.map.title < 0) || csv.map.period < 0} onClick={() => void runImport()}>
                  {getText(`Importar ${preview.length} filas`, `Import ${preview.length} rows`)}
                </button>
                <button type="button" className={secondaryBtn} onClick={() => setCsv(null)}>{getText('Cancelar', 'Cancel')}</button>
              </div>
            </div>
          )}

          {lastBatch && (
            <div className={`${cardClass} text-sm`}>
              <p>{getText(`Importadas ${lastBatch.imported} filas.`, `Imported ${lastBatch.imported} rows.`)}{' '}
                <button type="button" className="font-medium text-red-600 hover:underline dark:text-red-400" onClick={() => void undoImport()}>{getText('Deshacer importación', 'Undo import')}</button></p>
              {lastBatch.unmatched.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                  {lastBatch.unmatched.slice(0, 50).map((u) => <li key={u.row}>{getText('Fila', 'Row')} {u.row}: {u.isbn ?? u.title} — {u.reason}</li>)}
                </ul>
              )}
            </div>
          )}

          {sales.length === 0 ? (
            <p className={`${cardClass} text-sm text-gray-500 dark:text-neutral-400`}>{getText('Sin ventas en ese rango.', 'No sales in that range.')}</p>
          ) : (
            <div className={`${cardClass} overflow-x-auto`}>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-500 dark:text-neutral-400">
                  <th className="py-1 font-medium">{getText('Mes', 'Month')}</th><th className="font-medium">{getText('Obra', 'Work')}</th>
                  <th className="font-medium">{getText('Canal', 'Channel')}</th><th className="text-right font-medium">{getText('Unid.', 'Units')}</th>
                  <th className="text-right font-medium">{getText('Neto', 'Net')}</th><th />
                </tr></thead>
                <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
                  {sales.map((r, i) => (
                    <tr key={r.id !== '00000000-0000-0000-0000-000000000000' ? r.id : `d-${i}`}>
                      <td className="py-1.5">{r.period}</td>
                      <td>{r.workTitle} <span className="text-xs text-gray-500">· {label(SALE_FORMATS, r.format)}</span></td>
                      <td>{label(SALE_CHANNELS, r.channel)}</td>
                      <td className="text-right">{r.quantity}</td>
                      <td className="text-right">{money(r.netAmount, r.currency)}</td>
                      <td className="text-right">
                        {r.source !== 'direct' && (
                          <button type="button" onClick={() => void deleteSale(r.id)} className="text-xs text-red-600 hover:underline dark:text-red-400">{getText('borrar', 'delete')}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
