'use client';

// src/app/space/[slug]/imprint/CollectionsPanel.tsx
// Colecciones del sello (ver LiteraryService en maalca-api): nombre, género, color de lomo, descripción y orden.
// Cada obra del sello se pone en una colección desde "Obras del sello". Borrar una colección no toca las obras:
// solo dejan de estar en ella.
import { useState } from 'react';
import type { ImprintCollection } from '@/lib/creator';

const inputClass = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400';
const cardClass = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primaryBtn = 'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300 disabled:opacity-40';
const dangerBtn = 'rounded-full border border-red-300 px-4 py-2 text-sm font-medium text-red-600 dark:border-red-800 dark:text-red-400 disabled:opacity-40';

/** Colores de lomo sugeridos (todos con texto claro encima). */
const SWATCHES = ['#6B2630', '#2F4A5C', '#4B562C', '#3A3740', '#8A5A1C', '#5B3A5E'];

interface Form {
  name: string; nameEn: string; genre: string; genreEn: string; description: string; descriptionEn: string; color: string; sortOrder: string;
}
const empty: Form = { name: '', nameEn: '', genre: '', genreEn: '', description: '', descriptionEn: '', color: SWATCHES[0], sortOrder: '' };

function toForm(c: ImprintCollection): Form {
  return {
    name: c.name, nameEn: c.nameEn ?? '', genre: c.genre ?? '', genreEn: c.genreEn ?? '',
    description: c.description ?? '', descriptionEn: c.descriptionEn ?? '', color: c.color, sortOrder: String(c.sortOrder),
  };
}

interface Props {
  slug: string;
  getText: (es: string, en: string) => string;
  collections: ImprintCollection[];
  onChange: (next: ImprintCollection[]) => void;
  toastError: (m: string) => void;
  toastSuccess: (m: string) => void;
}

export function CollectionsPanel({ slug, getText, collections, onChange, toastError, toastSuccess }: Props) {
  const base = `/api/space/${slug}/imprint/collections`;
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const payload = {
      name: form.name, nameEn: form.nameEn || null, genre: form.genre || null, genreEn: form.genreEn || null,
      description: form.description || null, descriptionEn: form.descriptionEn || null, color: form.color,
      sortOrder: form.sortOrder.trim() === '' ? null : Number(form.sortOrder),
    };
    const res = await fetch(editing.id ? `${base}/${editing.id}` : base, {
      method: editing.id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) {
      toastError(data?.error?.message ?? getText('No se pudo guardar la colección.', 'Could not save the collection.'));
      return;
    }
    const saved = data as ImprintCollection;
    const next = collections.some((c) => c.id === saved.id) ? collections.map((c) => (c.id === saved.id ? saved : c)) : [...collections, saved];
    onChange([...next].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)));
    setEditing(null);
    toastSuccess(getText('Colección guardada.', 'Collection saved.'));
  }

  async function remove(c: ImprintCollection) {
    setSaving(true);
    const res = await fetch(`${base}/${c.id}`, { method: 'DELETE' });
    setSaving(false);
    setConfirmDelete(null);
    if (!res.ok && res.status !== 204) {
      toastError(getText('No se pudo borrar la colección.', 'Could not delete the collection.'));
      return;
    }
    onChange(collections.filter((x) => x.id !== c.id));
    toastSuccess(getText('Colección borrada. Sus obras siguen en el sello.', 'Collection deleted. Its works stay with the imprint.'));
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{getText('Colecciones', 'Collections')}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
            {getText('Cada colección tiene su nombre, su género y el color de su lomo. Salen en la página del sello y filtran el catálogo.', 'Each collection has its name, genre and spine color. They show on the imprint page and filter the catalog.')}
          </p>
        </div>
        {!editing && (
          <button type="button" className={`${primaryBtn} min-h-11`} onClick={() => { setEditing({ id: null }); setForm(empty); }}>
            {getText('+ Nueva colección', '+ New collection')}
          </button>
        )}
      </div>

      {editing && (
        <form onSubmit={save} className={`${cardClass} mb-4 space-y-4`}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="col-name" className={labelClass}>{getText('Nombre', 'Name')}</label>
              <input id="col-name" className={inputClass} maxLength={80} required value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label htmlFor="col-name-en" className={labelClass}>{getText('Nombre en inglés (opcional)', 'English name (optional)')}</label>
              <input id="col-name-en" className={inputClass} maxLength={80} value={form.nameEn} onChange={(e) => set('nameEn', e.target.value)} />
            </div>
            <div>
              <label htmlFor="col-genre" className={labelClass}>{getText('Género (ej. Poesía)', 'Genre (e.g. Poetry)')}</label>
              <input id="col-genre" className={inputClass} maxLength={60} value={form.genre} onChange={(e) => set('genre', e.target.value)} />
            </div>
            <div>
              <label htmlFor="col-genre-en" className={labelClass}>{getText('Género en inglés', 'Genre in English')}</label>
              <input id="col-genre-en" className={inputClass} maxLength={60} value={form.genreEn} onChange={(e) => set('genreEn', e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="col-desc" className={labelClass}>{getText('Descripción (opcional)', 'Description (optional)')}</label>
              <textarea id="col-desc" className={inputClass} rows={3} maxLength={600} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </div>
            <div>
              <label htmlFor="col-desc-en" className={labelClass}>{getText('Descripción en inglés', 'Description in English')}</label>
              <textarea id="col-desc-en" className={inputClass} rows={3} maxLength={600} value={form.descriptionEn} onChange={(e) => set('descriptionEn', e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <fieldset>
              <legend className={labelClass}>{getText('Color del lomo', 'Spine color')}</legend>
              <div className="flex flex-wrap items-center gap-2">
                {SWATCHES.map((c) => (
                  <button key={c} type="button" aria-label={c} aria-pressed={form.color.toUpperCase() === c}
                    onClick={() => set('color', c)}
                    className={`h-9 w-9 rounded-full border-2 ${form.color.toUpperCase() === c ? 'border-brand-primary' : 'border-transparent'}`}
                    style={{ background: c }} />
                ))}
                <label className="flex items-center gap-2 text-xs text-gray-500">
                  <input type="color" value={form.color} onChange={(e) => set('color', e.target.value.toUpperCase())} className="h-9 w-9 cursor-pointer rounded border-0 bg-transparent p-0" />
                  {getText('otro', 'other')}
                </label>
              </div>
            </fieldset>
            <div>
              <label htmlFor="col-order" className={labelClass}>{getText('Orden', 'Order')}</label>
              <input id="col-order" className={`${inputClass} w-24`} inputMode="numeric" value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value.replace(/[^\d]/g, ''))} />
            </div>
          </div>
          <div className="rounded-xl p-4 text-white" style={{ background: form.color }}>
            <span className="text-xs font-semibold uppercase tracking-widest">{form.genre || getText('Género', 'Genre')}</span>
            <span className="mt-2 block font-serif text-2xl">{form.name || getText('Nombre de la colección', 'Collection name')}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryBtn} disabled={saving || !form.name.trim()}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}</button>
            <button type="button" className={secondaryBtn} onClick={() => setEditing(null)}>{getText('Cancelar', 'Cancel')}</button>
          </div>
        </form>
      )}

      {collections.length === 0 && !editing ? (
        <div className={`${cardClass} text-center text-sm text-gray-500 dark:text-neutral-400`}>
          {getText('Todavía no hay colecciones.', 'No collections yet.')}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {collections.map((c) => (
            <li key={c.id} className={`${cardClass} space-y-3`}>
              <div className="flex items-start gap-3">
                <span aria-hidden className="mt-1 h-12 w-3 flex-none rounded-sm" style={{ background: c.color }} />
                <div className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.name}</span>
                  <span className="block text-xs text-gray-500 dark:text-neutral-400">
                    {[c.genre, c.workCount === 1 ? getText('1 obra', '1 work') : getText(`${c.workCount} obras`, `${c.workCount} works`)].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </div>
              {confirmDelete === c.id ? (
                <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  <p>{getText(`¿Borrar "${c.name}"? Sus ${c.workCount} obra(s) siguen en el sello, solo salen de la colección.`, `Delete "${c.name}"? Its ${c.workCount} work(s) stay with the imprint; they just leave the collection.`)}</p>
                  <div className="flex gap-2">
                    <button type="button" className={dangerBtn} disabled={saving} onClick={() => remove(c)}>{getText('Sí, borrar', 'Yes, delete')}</button>
                    <button type="button" className={secondaryBtn} onClick={() => setConfirmDelete(null)}>{getText('No', 'No')}</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryBtn} onClick={() => { setEditing({ id: c.id }); setForm(toForm(c)); }}>{getText('Editar', 'Edit')}</button>
                  <button type="button" className={dangerBtn} onClick={() => setConfirmDelete(c.id)}>{getText('Borrar', 'Delete')}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
