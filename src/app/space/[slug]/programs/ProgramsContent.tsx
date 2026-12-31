'use client';

// src/app/space/[slug]/programs/ProgramsContent.tsx
// "Programas" -- rediseno backlog 2026-09-26 (ver CommunityProgram.cs). Reemplaza el catalogo
// generico reusado (tabla Services, Precio relabeled a "Meta") por una entidad propia con
// cupos, horario, dias de la semana y voluntarios requeridos -- mismo patron de pagina propia
// que ActivitiesContent.tsx (Eventos), no un tab mas de Contenido.
import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { WeekDayEditor } from '@/components/space/catalog/WeekDayEditor';
import type { WeekDay } from '@/lib/types';
import type { CommunityProgram } from './types';

interface Props {
  slug: string;
  initialPrograms: CommunityProgram[];
}

const inputClass =
  'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const cardClass =
  'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primaryBtn =
  'rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn =
  'rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-600 dark:text-neutral-300';

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (res.status === 204) return { ok: true, data: null };
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, data: null, error: data?.error?.message ?? data?.error ?? `HTTP ${res.status}` };
    return { ok: true, data };
  } catch {
    return { ok: false, data: null, error: 'network' };
  }
}

const emptyForm = {
  title: '',
  titleEn: '',
  description: '',
  descriptionEn: '',
  imageUrl: '',
  goalAmount: '',
  capacity: '',
  schedule: '',
  weekDays: [] as WeekDay[],
  volunteersNeeded: '',
  isActive: true,
};

type FormState = typeof emptyForm;

export function ProgramsContent({ slug, initialPrograms }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const base = `/api/space/${slug}/programs`;

  const [programs, setPrograms] = useState<CommunityProgram[]>(initialPrograms);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [visFilter, setVisFilter] = useState<'all' | 'visible' | 'hidden'>('all');

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function startEdit(p: CommunityProgram) {
    setEditingId(p.id);
    setForm({
      title: p.title,
      titleEn: p.titleEn ?? '',
      description: p.description ?? '',
      descriptionEn: p.descriptionEn ?? '',
      imageUrl: p.imageUrl ?? '',
      goalAmount: p.goalAmount != null ? String(p.goalAmount) : '',
      capacity: p.capacity != null ? String(p.capacity) : '',
      schedule: p.schedule ?? '',
      weekDays: (p.weekDays ?? '').split(',').map((d) => d.trim()).filter(Boolean) as WeekDay[],
      volunteersNeeded: p.volunteersNeeded != null ? String(p.volunteersNeeded) : '',
      isActive: p.isActive,
    });
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('itemId', editingId ?? 'new');
      const res = await fetch(`/api/space/${slug}/catalog/upload-image`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) throw new Error(data?.error ?? getText('No pudimos subir la foto.', "We couldn't upload the photo."));
      setForm((f) => ({ ...f, imageUrl: data.url }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : getText('No pudimos subir la foto.', "We couldn't upload the photo."));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error(getText('El título es obligatorio.', 'Title is required.'));
      return;
    }

    setSaving(true);
    const payload = {
      title: form.title.trim(),
      titleEn: form.titleEn.trim() || null,
      description: form.description.trim() || null,
      descriptionEn: form.descriptionEn.trim() || null,
      imageUrl: form.imageUrl.trim() || null,
      goalAmount: form.goalAmount.trim() ? Number(form.goalAmount) : null,
      capacity: form.capacity.trim() ? Number(form.capacity) : null,
      schedule: form.schedule.trim() || null,
      weekDays: form.weekDays.length > 0 ? form.weekDays.join(',') : null,
      volunteersNeeded: form.volunteersNeeded.trim() ? Number(form.volunteersNeeded) : null,
      isActive: form.isActive,
      sortOrder: 0,
    };

    const res = editingId
      ? await api<CommunityProgram>(`${base}/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) })
      : await api<CommunityProgram>(base, { method: 'POST', body: JSON.stringify(payload) });

    setSaving(false);
    if (!res.ok || !res.data) {
      toast.error(getText('No se pudo guardar el programa.', 'Could not save the program.'));
      return;
    }

    if (editingId) {
      setPrograms((prev) => prev.map((p) => (p.id === editingId ? res.data! : p)));
      toast.success(getText('Programa actualizado.', 'Program updated.'));
    } else {
      setPrograms((prev) => [...prev, res.data!]);
      toast.success(getText('Programa creado.', 'Program created.'));
    }
    cancelForm();
  }

  async function handleDelete(id: string) {
    const res = await api(`${base}/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(getText('No se pudo eliminar el programa.', 'Could not delete the program.'));
      return;
    }
    setPrograms((prev) => prev.filter((p) => p.id !== id));
    setConfirmingDeleteId(null);
    toast.success(getText('Programa eliminado.', 'Program deleted.'));
  }

  const dayShort: Record<string, { es: string; en: string }> = {
    monday: { es: 'Lun', en: 'Mon' }, tuesday: { es: 'Mar', en: 'Tue' }, wednesday: { es: 'Mié', en: 'Wed' },
    thursday: { es: 'Jue', en: 'Thu' }, friday: { es: 'Vie', en: 'Fri' }, saturday: { es: 'Sáb', en: 'Sat' },
    sunday: { es: 'Dom', en: 'Sun' },
  };

  const q = query.trim().toLowerCase();
  const searched = programs.filter(
    (p) =>
      !q ||
      [p.title, p.titleEn, p.description, p.descriptionEn, p.schedule].some((v) => (v ?? '').toLowerCase().includes(q)),
  );
  const visiblePrograms = searched.filter(
    (p) => visFilter === 'all' || (visFilter === 'visible' ? p.isActive : !p.isActive),
  );
  const filtering = q.length > 0 || visFilter !== 'all';

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold">{getText('Programas', 'Programs')}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
            {getText(
              'Lo que ofreces de forma regular -- tutorías, comedor, entregas -- se muestra en tu página pública.',
              'What you offer regularly -- tutoring, meals, deliveries -- shown on your public page.',
            )}
          </p>
        </div>
        {!showForm && (
          <button type="button" onClick={startCreate} className={`${primaryBtn} min-h-11`}>
            {getText('+ Nuevo programa', '+ New program')}
          </button>
        )}
      </div>

      <ModuleIntro
        id="programs"
        className="mb-6"
        summary={getText(
          'Aquí cargas los programas que ofreces de forma regular para que salgan en tu página pública.',
          'Here you add the programs you offer regularly so they show on your public page.',
        )}
        steps={[
          getText('Pulsa + Nuevo programa y escribe el título y la descripción.', 'Press + New program and write the title and description.'),
          getText('Si aplica, pon meta, cupos, voluntarios requeridos, horario y días de la semana.', 'If it applies, set the goal, capacity, volunteers needed, schedule and days of the week.'),
          getText('Deja marcado Visible en la página pública para que salga, y pulsa Guardar.', 'Keep Visible on the public page checked so it shows, and press Save.'),
          getText('En la lista usa Editar o Eliminar; filtra con Visibles y Ocultos.', 'In the list use Edit or Delete; filter with Visible and Hidden.'),
        ]}
      />

      {showForm && (
        <form onSubmit={handleSubmit} className={`${cardClass} mb-6 space-y-3`}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Título (español)', 'Title (Spanish)')}
              </label>
              <input
                className={inputClass}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={getText('Ej. Tutoría escolar', 'e.g. School tutoring')}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Título (inglés, opcional)', 'Title (English, optional)')}
              </label>
              <input
                className={inputClass}
                value={form.titleEn}
                onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Descripción (español)', 'Description (Spanish)')}
              </label>
              <textarea
                className={inputClass}
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Descripción (inglés, opcional)', 'Description (English, optional)')}
              </label>
              <textarea
                className={inputClass}
                rows={2}
                value={form.descriptionEn}
                onChange={(e) => setForm((f) => ({ ...f, descriptionEn: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Foto (opcional)', 'Photo (optional)')}
            </label>
            <div className="flex items-center gap-3">
              {form.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.imageUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} disabled={uploadingPhoto} className="text-xs" />
              {form.imageUrl && (
                <button type="button" onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))} className={secondaryBtn}>
                  {getText('Quitar', 'Remove')}
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
              {getText('Se ve bien con o sin foto -- súbela solo si tienes una.', 'Looks good with or without a photo -- only add one if you have it.')}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Meta (opcional)', 'Goal (optional)')}
              </label>
              <input
                type="number" min="0" step="0.01"
                className={inputClass}
                value={form.goalAmount}
                onChange={(e) => setForm((f) => ({ ...f, goalAmount: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Cupos (opcional)', 'Capacity (optional)')}
              </label>
              <input
                type="number" min="0" step="1"
                className={inputClass}
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
                {getText('Voluntarios requeridos (opcional)', 'Volunteers needed (optional)')}
              </label>
              <input
                type="number" min="0" step="1"
                className={inputClass}
                value={form.volunteersNeeded}
                onChange={(e) => setForm((f) => ({ ...f, volunteersNeeded: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Horario (opcional)', 'Schedule (optional)')}
            </label>
            <input
              className={inputClass}
              value={form.schedule}
              onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))}
              placeholder={getText('Ej. 9:00am - 11:00am', 'e.g. 9:00am - 11:00am')}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Días de la semana (opcional)', 'Days of the week (optional)')}
            </label>
            <WeekDayEditor value={form.weekDays} onChange={(days) => setForm((f) => ({ ...f, weekDays: days }))} compact />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            {getText('Visible en la página pública', 'Visible on the public page')}
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={cancelForm} className={secondaryBtn}>
              {getText('Cancelar', 'Cancel')}
            </button>
            <button type="submit" disabled={saving || uploadingPhoto} className={primaryBtn}>
              {saving ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}
            </button>
          </div>
        </form>
      )}

      {programs.length === 0 && !showForm && (
        <div className={`${cardClass} text-center text-sm text-gray-500 dark:text-neutral-400`}>
          {getText('Todavía no has agregado programas.', "You haven't added any programs yet.")}
        </div>
      )}

      {programs.length > 0 && (
        <div className="mb-3 space-y-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={getText('Buscar programa…', 'Search programs…')}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', getText('Todos', 'All'), searched.length],
                ['visible', getText('Visibles', 'Visible'), searched.filter((p) => p.isActive).length],
                ['hidden', getText('Ocultos', 'Hidden'), searched.filter((p) => !p.isActive).length],
              ] as ['all' | 'visible' | 'hidden', string, number][]
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setVisFilter(key)}
                aria-pressed={visFilter === key}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  visFilter === key
                    ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900'
                    : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                }`}
              >
                {label} ({count})
              </button>
            ))}
          </div>
        </div>
      )}

      {programs.length > 0 && visiblePrograms.length === 0 && (
        <div className={`${cardClass} text-center text-sm text-gray-500 dark:text-neutral-400`}>
          {getText('Ningún programa coincide con los filtros.', 'No programs match the filters.')}
          {filtering && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setVisFilter('all');
              }}
              className="ml-2 underline"
            >
              {getText('Quitar filtros', 'Clear filters')}
            </button>
          )}
        </div>
      )}

      <div className="space-y-2">
        {visiblePrograms.map((p) => {
          const days = (p.weekDays ?? '').split(',').map((d) => d.trim()).filter(Boolean);
          return (
            <div key={p.id} className={`${cardClass} flex flex-wrap items-start justify-between gap-3`}>
              <div className="flex min-w-0 items-start gap-3">
                {p.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" className="h-12 w-12 flex-shrink-0 rounded-lg object-cover" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{p.title}</span>
                    {!p.isActive && (
                      <span className="rounded px-1.5 py-0.5 text-xs font-semibold text-gray-500 bg-gray-100 dark:bg-neutral-800 dark:text-neutral-400">
                        {getText('Oculto', 'Hidden')}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                    {[
                      p.schedule,
                      days.length > 0 ? days.map((d) => dayShort[d]?.[language] ?? d).join(', ') : null,
                      p.capacity != null ? getText(`${p.capacity} cupos`, `${p.capacity} spots`) : null,
                      p.volunteersNeeded != null ? getText(`${p.volunteersNeeded} voluntarios`, `${p.volunteersNeeded} volunteers`) : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {p.description && (
                    <p className="mt-1 text-xs text-gray-600 dark:text-neutral-300">{p.description}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => startEdit(p)} className={`${secondaryBtn} min-h-11`}>
                  {getText('Editar', 'Edit')}
                </button>
                {confirmingDeleteId === p.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="min-h-11 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                    >
                      {getText('Confirmar', 'Confirm')}
                    </button>
                    <button type="button" onClick={() => setConfirmingDeleteId(null)} className={`${secondaryBtn} min-h-11`}>
                      {getText('Cancelar', 'Cancel')}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmingDeleteId(p.id)} className={`${secondaryBtn} min-h-11`}>
                    {getText('Eliminar', 'Delete')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
