'use client';

// Documentos de un producto (ficha técnica, registro sanitario, certificado, manual). Se guardan al momento, aparte
// del formulario del producto: el archivo sube a la media del negocio y aquí se registra tipo, nombre y vencimiento.
// Pieza de cualquier producto con inventario; hoy la muestran las plantillas de tienda.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PRODUCT_DOCUMENT_KINDS, documentKindLabel, type ProductDocument, type ProductDocumentKind } from '@/lib/commerce';
import { parseApiError } from '@/lib/api-errors';
import { X } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';

const inputCls =
  'w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none';
const labelCls = 'block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1';
const hintCls = 'mt-1 text-xs text-neutral-500 dark:text-neutral-400';

interface Draft {
  kind: ProductDocumentKind;
  name: string;
  nameEn: string;
  expiresAt: string;
  isPublic: boolean;
}

const EMPTY: Draft = { kind: 'datasheet', name: '', nameEn: '', expiresAt: '', isPublic: true };

export function ProductDocumentsEditor({ slug, itemId, getText }: { slug: string; itemId: string; getText: (es: string, en: string) => string }) {
  const base = `/api/space/${slug}/catalog/${itemId}/documents`;
  const [docs, setDocs] = useState<ProductDocument[] | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(base, { cache: 'no-store' });
    if (!res.ok) {
      setDocs([]);
      setError(getText('No se pudieron cargar los documentos.', "Couldn't load the documents."));
      return;
    }
    setDocs(((await res.json()) as ProductDocument[]) ?? []);
  }, [base, getText]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError(getText('Elige el archivo (PDF o imagen).', 'Choose the file (PDF or image).'));
      return;
    }
    const name = draft.name.trim() || file.name.replace(/\.[^.]+$/, '');
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const up = await fetch(`${base}/upload`, { method: 'POST', body: fd });
      const upData = (await up.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!up.ok || !upData?.url) {
        setError(upData?.error ?? getText('No se pudo subir el archivo.', "Couldn't upload the file."));
        return;
      }
      const res = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: draft.kind,
          name,
          nameEn: draft.nameEn.trim() || null,
          url: upData.url,
          expiresAt: draft.expiresAt || null,
          isPublic: draft.isPublic,
          sortOrder: docs?.length ?? 0,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(parseApiError(data, getText('No se pudo guardar el documento.', "Couldn't save the document.")).message);
        return;
      }
      setDocs((d) => [...(d ?? []), data as ProductDocument]);
      setDraft(EMPTY);
      if (fileRef.current) fileRef.current.value = '';
    } finally {
      setBusy(false);
    }
  }

  async function togglePublic(doc: ProductDocument) {
    setError(null);
    const res = await fetch(`${base}/${doc.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: doc.kind, name: doc.name, nameEn: doc.nameEn ?? null, url: doc.url, expiresAt: doc.expiresAt ?? null, isPublic: !doc.isPublic, sortOrder: doc.sortOrder }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(parseApiError(data, getText('No se pudo actualizar.', "Couldn't update.")).message);
      return;
    }
    setDocs((d) => (d ?? []).map((x) => (x.id === doc.id ? (data as ProductDocument) : x)));
  }

  async function remove(doc: ProductDocument) {
    if (!window.confirm(getText(`¿Quitar "${doc.name}"?`, `Remove "${doc.name}"?`))) return;
    setError(null);
    const res = await fetch(`${base}/${doc.id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) {
      setError(getText('No se pudo quitar el documento.', "Couldn't remove the document."));
      return;
    }
    setDocs((d) => (d ?? []).filter((x) => x.id !== doc.id));
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <details className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-4" open={(docs?.length ?? 0) > 0}>
      <summary className="cursor-pointer select-none text-sm font-semibold text-neutral-800 dark:text-neutral-200">
        {getText('Documentos del producto (opcional)', 'Product documents (optional)')}
        {docs && docs.length > 0 && <span className="ml-2 text-xs font-normal text-neutral-500 dark:text-neutral-400">({docs.length})</span>}
      </summary>
      <p className={hintCls}>
        {getText(
          'Ficha técnica, registro sanitario, certificados o manual. Los públicos se pueden descargar desde la ficha del producto.',
          'Datasheet, sanitary registration, certificates or manual. Public ones can be downloaded from the product page.',
        )}
      </p>

      {docs === null ? (
        <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">{getText('Cargando…', 'Loading…')}</p>
      ) : docs.length > 0 && (
        <ul className="mt-3 space-y-2">
          {docs.map((d) => {
            const expired = !!d.expiresAt && d.expiresAt < today;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 dark:border-neutral-700 p-3">
                <div className="min-w-0 flex-1">
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium text-gray-900 underline-offset-2 hover:underline dark:text-white">
                    {d.name}
                  </a>
                  <span className={`block text-xs ${expired ? 'text-red-600 dark:text-red-400' : 'text-neutral-500 dark:text-neutral-400'}`}>
                    {documentKindLabel(d.kind, getText)}
                    {d.expiresAt && ` · ${expired ? getText('venció', 'expired') : getText('vence', 'expires')} ${d.expiresAt}`}
                    {d.isDemo && ` · ${getText('ejemplo', 'sample')}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => togglePublic(d)}
                  className="min-h-11 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
                >
                  {d.isPublic ? getText('Público', 'Public') : getText('Solo interno', 'Internal only')}
                </button>
                <button
                  type="button"
                  onClick={() => remove(d)}
                  aria-label={getText(`Quitar ${d.name}`, `Remove ${d.name}`)}
                  className="inline-flex items-center justify-center h-11 w-11 rounded-lg border border-neutral-200 text-neutral-500 hover:text-red-600 dark:border-neutral-700"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="doc-kind">{getText('Tipo', 'Type')}</label>
          <select id="doc-kind" className={inputCls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ProductDocumentKind })}>
            {PRODUCT_DOCUMENT_KINDS.map((k) => (
              <option key={k.value} value={k.value}>{getText(k.es, k.en)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="doc-expires">{getText('Vence (opcional)', 'Expires (optional)')}</label>
          <input id="doc-expires" type="date" className={inputCls} value={draft.expiresAt} onChange={(e) => setDraft({ ...draft, expiresAt: e.target.value })} />
        </div>
        <div>
          <label className={labelCls} htmlFor="doc-name">{getText('Nombre', 'Name')}</label>
          <input id="doc-name" className={inputCls} maxLength={160} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={getText('Ej. Ficha técnica del fabricante', "E.g. Manufacturer's datasheet")} />
        </div>
        <div>
          <label className={labelCls} htmlFor="doc-name-en">{getText('Nombre en inglés (opcional)', 'Name in English (optional)')}</label>
          <input id="doc-name-en" className={inputCls} maxLength={160} value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="doc-file">{getText('Archivo (PDF o imagen, hasta 10 MB)', 'File (PDF or image, up to 10 MB)')}</label>
          <input id="doc-file" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full text-sm text-neutral-700 dark:text-neutral-300 file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-neutral-100 file:px-4 file:text-sm file:font-medium dark:file:bg-neutral-800 dark:file:text-neutral-200" />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300 sm:col-span-2">
          <input type="checkbox" checked={draft.isPublic} onChange={(e) => setDraft({ ...draft, isPublic: e.target.checked })} className="h-4 w-4 accent-gray-900 dark:accent-white" />
          {getText('Visible en la tienda y en el portal del cliente', 'Visible in the store and the customer portal')}
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button
        type="button"
        onClick={add}
        disabled={busy}
        className={buttonClasses('primary', 'md', 'mt-3')}
      >
        {busy ? getText('Subiendo…', 'Uploading…') : getText('Agregar documento', 'Add document')}
      </button>
    </details>
  );
}

// ── Alta de producto: el producto aún no existe, así que los documentos se eligen aquí y se suben al guardarlo ──

export interface PendingDocument extends Draft {
  key: string;
  file: File;
}

/** Sube los documentos elegidos en el alta, en orden, al producto recién creado. Devuelve los que fallaron. */
export async function uploadPendingDocuments(slug: string, itemId: string, pending: PendingDocument[]): Promise<string[]> {
  const base = `/api/space/${slug}/catalog/${itemId}/documents`;
  const failed: string[] = [];
  for (const [i, d] of pending.entries()) {
    try {
      const fd = new FormData();
      fd.append('file', d.file);
      const up = await fetch(`${base}/upload`, { method: 'POST', body: fd });
      const upData = (await up.json().catch(() => null)) as { url?: string } | null;
      if (!up.ok || !upData?.url) { failed.push(d.name); continue; }
      const res = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: d.kind, name: d.name, nameEn: d.nameEn.trim() || null, url: upData.url, expiresAt: d.expiresAt || null, isPublic: d.isPublic, sortOrder: i }),
      });
      if (!res.ok) failed.push(d.name);
    } catch {
      failed.push(d.name);
    }
  }
  return failed;
}

const MAX_DOC_BYTES = 10 * 1024 * 1024;

export function PendingDocumentsPicker({
  value,
  onChange,
  getText,
  namePlaceholder,
}: {
  value: PendingDocument[];
  onChange: (next: PendingDocument[]) => void;
  getText: (es: string, en: string) => string;
  namePlaceholder?: { es: string; en: string };
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function add() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setError(getText('Elige el archivo (PDF o imagen).', 'Choose the file (PDF or image).')); return; }
    if (file.size > MAX_DOC_BYTES) { setError(getText('El archivo pasa de 10 MB.', 'The file is over 10 MB.')); return; }
    const name = draft.name.trim() || file.name.replace(/\.[^.]+$/, '');
    onChange([...value, { ...draft, name, key: `${Date.now()}-${value.length}`, file }]);
    setDraft(EMPTY);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <details className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-4" open={value.length > 0}>
      <summary className="cursor-pointer select-none text-sm font-semibold text-neutral-800 dark:text-neutral-200">
        {getText('Documentos del producto (opcional)', 'Product documents (optional)')}
        {value.length > 0 && <span className="ml-2 text-xs font-normal text-neutral-500 dark:text-neutral-400">({value.length})</span>}
      </summary>
      <p className={hintCls}>
        {getText(
          'Ficha técnica oficial, registro sanitario, certificados o manual. Se suben al guardar el producto. Los públicos se descargan desde la ficha en tu tienda y en el portal de quien lo compró.',
          'Official datasheet, sanitary registration, certificates or manual. They upload when you save the product. Public ones can be downloaded from the product page in your store and from the buyer’s portal.',
        )}
      </p>
      {value.length > 0 && (
        <ul className="mt-3 space-y-2">
          {value.map((d) => (
            <li key={d.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 dark:border-neutral-700 p-3">
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{d.name}</span>
                <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                  {documentKindLabel(d.kind, getText)} · {d.isPublic ? getText('Público', 'Public') : getText('Solo interno', 'Internal only')}
                  {d.expiresAt && ` · ${getText('vence', 'expires')} ${d.expiresAt}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x.key !== d.key))}
                aria-label={getText(`Quitar ${d.name}`, `Remove ${d.name}`)}
                className="inline-flex items-center justify-center h-11 w-11 rounded-lg border border-neutral-200 text-neutral-500 hover:text-red-600 dark:border-neutral-700"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="pdoc-kind">{getText('Tipo', 'Type')}</label>
          <select id="pdoc-kind" className={inputCls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ProductDocumentKind })}>
            {PRODUCT_DOCUMENT_KINDS.map((k) => (
              <option key={k.value} value={k.value}>{getText(k.es, k.en)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="pdoc-expires">{getText('Vence (opcional)', 'Expires (optional)')}</label>
          <input id="pdoc-expires" type="date" className={inputCls} value={draft.expiresAt} onChange={(e) => setDraft({ ...draft, expiresAt: e.target.value })} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pdoc-name">{getText('Nombre', 'Name')}</label>
          <input id="pdoc-name" className={inputCls} maxLength={160} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder={namePlaceholder ? getText(namePlaceholder.es, namePlaceholder.en) : getText('Ej. Ficha técnica del fabricante', "E.g. Manufacturer's datasheet")} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pdoc-name-en">{getText('Nombre en inglés (opcional)', 'Name in English (optional)')}</label>
          <input id="pdoc-name-en" className={inputCls} maxLength={160} value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="pdoc-file">{getText('Archivo (PDF o imagen, hasta 10 MB)', 'File (PDF or image, up to 10 MB)')}</label>
          <input id="pdoc-file" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full text-sm text-neutral-700 dark:text-neutral-300 file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-neutral-100 file:px-4 file:text-sm file:font-medium dark:file:bg-neutral-800 dark:file:text-neutral-200" />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300 sm:col-span-2">
          <input type="checkbox" checked={draft.isPublic} onChange={(e) => setDraft({ ...draft, isPublic: e.target.checked })} className="h-4 w-4 accent-gray-900 dark:accent-white" />
          {getText('Visible en la tienda y en el portal del cliente', 'Visible in the store and the customer portal')}
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="button" onClick={add} className={buttonClasses('primary', 'md', 'mt-3')}>
        {getText('Agregar documento', 'Add document')}
      </button>
    </details>
  );
}
