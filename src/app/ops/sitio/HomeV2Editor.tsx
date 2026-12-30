'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BUSINESS_TYPE_LABELS } from '@/lib/templates/registry';
import { supabaseBrowser } from '@/lib/supabase/client';

// Contenido de la home nueva de maalca.com (rebrand 2026-12-29): secciones, tipos de negocio, bloques,
// preguntas y medios. Todo pasa por /api/ops/site/* (proxy a maalca-api), que invalida la caché de la home
// al guardar: lo publicado se ve en la página enseguida, sin desplegar. Nada de esto toca la home actual
// hasta encender "Home nueva publicada".

type Media = {
  id: string; kind: 'Video' | 'Image' | 'YouTube'; lang: string | null; url: string | null; youTubeId: string | null;
  posterUrl: string | null; durationSeconds: number | null; altEs: string | null; altEn: string | null;
};
type Showcase = {
  id: string; businessType: string; isPublished: boolean; sortOrder: number; titleEs: string | null; titleEn: string | null;
  summaryEs: string | null; summaryEn: string | null; videoEsId: string | null; videoEnId: string | null;
  demoAffiliateId: string | null; demoSlug: string | null; modules: { token: string; name: string }[];
  /** ¿Se puede crear un espacio de este tipo desde /onboarding? Lo validan la home, el registro y el API. */
  signupOpen: boolean;
  /** Tokens que la home destaca en "Lo que trae" (vacío = los primeros 6 del catálogo). */
  featuredModules: string[];
};
type Feature = {
  id: string; group: 'Product' | 'Pain' | 'Fiscal'; isPublished: boolean; sortOrder: number; titleEs: string | null;
  titleEn: string | null; textEs: string | null; textEn: string | null; visibleCountries: string | null; mediaId: string | null;
};
type Faq = {
  id: string; questionEs: string | null; questionEn: string | null; answerEs: string | null; answerEn: string | null;
  sortOrder: number; isPublished: boolean;
};
type Section = { key: string; isVisible: boolean; sortOrder: number };
type Demo = { id: string; name: string; slug: string | null; businessType: string };

const TABS = [
  { id: 'sections', label: 'Secciones' },
  { id: 'types', label: 'Tipos de negocio' },
  { id: 'features', label: 'Bloques' },
  { id: 'faqs', label: 'Preguntas' },
  { id: 'media', label: 'Medios' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const SECTION_LABELS: Record<string, string> = {
  Hero: 'Portada',
  Pains: 'Problema → solución',
  BusinessTypes: 'Tipos de negocio',
  Product: 'El producto por dentro',
  Fiscal: 'Facturación fiscal (e-CF)',
  Integrations: 'Integraciones (línea en "Empieza solo")',
  SelfSignup: 'Empieza solo',
  Faq: 'Preguntas frecuentes',
  Closing: 'Cierre',
};

const GROUP_LABELS: Record<Feature['group'], string> = {
  Pain: 'Problema → solución',
  Product: 'El producto por dentro',
  Fiscal: 'Facturación fiscal',
};

const input =
  'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800 disabled:opacity-60';
const card = 'rounded-2xl border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900';
const primaryBtn = 'rounded-full bg-brand-primary px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50';
const ghostBtn =
  'rounded-full border border-gray-300 px-3.5 py-1.5 text-xs font-medium text-gray-600 hover:border-gray-400 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/ops/site/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo guardar. Intenta de nuevo.');
  return data as T;
}

const apiName = (registryKey: string) => registryKey.charAt(0).toUpperCase() + registryKey.slice(1);
const typeLabel = (apiType: string) =>
  BUSINESS_TYPE_LABELS[apiType.toLowerCase() as keyof typeof BUSINESS_TYPE_LABELS] ?? apiType;
const mediaLabel = (m: Media) =>
  `${m.kind === 'YouTube' ? `YouTube ${m.youTubeId}` : (m.url ?? '').split('/').pop()}${m.lang ? ` · ${m.lang.toUpperCase()}` : ''}${m.altEs ? ` · ${m.altEs}` : ''}`;

export default function HomeV2Editor({ canManage }: { canManage: boolean }) {
  const [tab, setTab] = useState<TabId>('sections');
  const [msg, setMsg] = useState<string | null>(null);
  const [media, setMedia] = useState<Media[]>([]);

  const loadMedia = useCallback(() => {
    api<Media[]>('media').then(setMedia).catch(() => setMedia([]));
  }, []);
  useEffect(loadMedia, [loadMedia]);

  const notify = (text: string) => setMsg(text);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-gray-500 dark:text-neutral-400">
          Lo que guardas aquí solo se ve en maalca.com cuando enciendes <strong>Home nueva publicada</strong> en
          Secciones. Mientras tanto, revísalo en la vista previa.
        </p>
        <Link href="/ops/sitio/vista-previa" target="_blank" className={primaryBtn}>
          Vista previa de la home nueva
        </Link>
      </div>
      <div role="tablist" aria-label="Contenido de la home nueva" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setMsg(null);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              tab === t.id
                ? 'border-brand-primary bg-brand-primary text-white'
                : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {msg && <p className="mb-3 text-xs font-medium text-brand-primary">{msg}</p>}

      {tab === 'sections' && <SectionsTab canManage={canManage} notify={notify} />}
      {tab === 'types' && <TypesTab canManage={canManage} notify={notify} media={media} />}
      {tab === 'features' && <FeaturesTab canManage={canManage} notify={notify} media={media} />}
      {tab === 'faqs' && <FaqsTab canManage={canManage} notify={notify} />}
      {tab === 'media' && <MediaTab canManage={canManage} notify={notify} media={media} reload={loadMedia} />}
    </div>
  );
}

type TabProps = { canManage: boolean; notify: (m: string) => void };

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400 dark:text-neutral-500">{label}</span>
      {children}
    </label>
  );
}

function Bilingual({
  label, es, en, onEs, onEn, disabled, multiline = false,
}: {
  label: string; es: string; en: string; onEs: (v: string) => void; onEn: (v: string) => void; disabled: boolean; multiline?: boolean;
}) {
  const el = (value: string, set: (v: string) => void) =>
    multiline ? (
      <textarea rows={2} value={value} disabled={disabled} onChange={(e) => set(e.target.value)} className={input} />
    ) : (
      <input value={value} disabled={disabled} onChange={(e) => set(e.target.value)} className={input} />
    );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Field label={`${label} · Español`}>{el(es, onEs)}</Field>
      <Field label={`${label} · English`}>{el(en, onEn)}</Field>
    </div>
  );
}

// ── Secciones ──────────────────────────────────────────────────────────────────────────────────

function SectionsTab({ canManage, notify }: TabProps) {
  const [rows, setRows] = useState<Section[]>([]);
  const [confirmLive, setConfirmLive] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Section[]>('sections').then(setRows).catch(() => setRows([]));
  }, []);

  async function save(row: Section) {
    setBusy(true);
    try {
      const saved = await api<Section>(`sections/${row.key}`, {
        method: 'PUT',
        body: JSON.stringify({ isVisible: row.isVisible, sortOrder: row.sortOrder }),
      });
      setRows((r) => r.map((x) => (x.key === saved.key ? saved : x)));
      notify(row.key === 'HomeV2' ? (saved.isVisible ? 'Home nueva publicada.' : 'Volvió la home actual.') : 'Guardado.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
      setConfirmLive(false);
    }
  }

  const live = rows.find((r) => r.key === 'HomeV2');
  const set = (key: string, patch: Partial<Section>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-4">
      {live && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <p className="text-sm font-semibold">Home nueva publicada</p>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {live.isVisible
                ? 'maalca.com muestra la home nueva. Apagarlo devuelve la home actual al instante.'
                : 'maalca.com muestra la home actual. Enciéndelo cuando la vista previa esté lista.'}
            </p>
          </div>
          {canManage &&
            (confirmLive ? (
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => save({ ...live, isVisible: !live.isVisible })} className={primaryBtn}>
                  {live.isVisible ? 'Sí, volver a la home actual' : 'Sí, publicar la home nueva'}
                </button>
                <button onClick={() => setConfirmLive(false)} className={ghostBtn}>
                  Cancelar
                </button>
              </div>
            ) : (
              <button onClick={() => setConfirmLive(true)} className={live.isVisible ? ghostBtn : primaryBtn}>
                {live.isVisible ? 'Despublicar' : 'Publicar home nueva'}
              </button>
            ))}
        </div>
      )}
      <div className={card}>
        <p className="mb-3 text-sm font-semibold">Secciones de la home nueva</p>
        <div className="space-y-2">
          {rows
            .filter((r) => r.key !== 'HomeV2')
            .map((r) => (
              <div key={r.key} className="flex flex-wrap items-center gap-3 border-b border-gray-100 pb-2 last:border-0 dark:border-neutral-800">
                <label className="flex min-w-[260px] flex-1 items-center gap-2 text-sm">
                  <input type="checkbox" checked={r.isVisible} disabled={!canManage} onChange={(e) => set(r.key, { isVisible: e.target.checked })} />
                  {SECTION_LABELS[r.key] ?? r.key}
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-500">
                  Orden
                  <input
                    type="number"
                    min={0}
                    value={r.sortOrder}
                    disabled={!canManage}
                    onChange={(e) => set(r.key, { sortOrder: Number(e.target.value) || 0 })}
                    className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800"
                  />
                </label>
                {canManage && (
                  <button disabled={busy} onClick={() => save(r)} className={ghostBtn}>
                    Guardar
                  </button>
                )}
              </div>
            ))}
        </div>
        <p className="mt-3 text-xs text-gray-500 dark:text-neutral-400">
          Una sección encendida sin contenido no se muestra (por ejemplo, Preguntas sin ninguna pregunta publicada).
        </p>
      </div>
    </div>
  );
}

// ── Tipos de negocio ───────────────────────────────────────────────────────────────────────────

function TypesTab({ canManage, notify, media }: TabProps & { media: Media[] }) {
  const [rows, setRows] = useState<Showcase[]>([]);
  const [demos, setDemos] = useState<Demo[]>([]);
  const [newType, setNewType] = useState('');

  const load = useCallback(() => {
    api<Showcase[]>('business-types').then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(() => {
    load();
    api<Demo[]>('demo-affiliates').then(setDemos).catch(() => setDemos([]));
  }, [load]);

  const used = new Set(rows.map((r) => r.businessType.toLowerCase()));
  const available = Object.keys(BUSINESS_TYPE_LABELS).filter((k) => !used.has(k));
  const videos = media.filter((m) => m.kind !== 'Image');

  async function add() {
    if (!newType) return;
    try {
      await api('business-types', {
        method: 'POST',
        body: JSON.stringify({ businessType: apiName(newType), isPublished: false, sortOrder: (rows.length + 1) * 10 }),
      });
      setNewType('');
      load();
      notify('Tipo agregado. Complétalo y publícalo cuando esté listo.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo agregar.');
    }
  }

  const [creatingDemos, setCreatingDemos] = useState(false);
  async function createDemos() {
    setCreatingDemos(true);
    try {
      const res = await api<{ businessType: string; slug: string; created: boolean; linked: boolean }[]>('demo-spaces', { method: 'POST', body: '{}' });
      const nuevos = res.filter((r) => r.created).length;
      const enlazados = res.filter((r) => r.linked).length;
      notify(nuevos === 0 && enlazados === 0
        ? 'Ya estaban los espacios demo; no se creó nada.'
        : `Listo: ${nuevos} espacio(s) demo nuevo(s), ${enlazados} enlazado(s) a su tipo.`);
      load();
      api<Demo[]>('demo-affiliates').then(setDemos).catch(() => setDemos([]));
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudieron crear los espacios demo.');
    } finally {
      setCreatingDemos(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
          <p className="max-w-xl text-sm text-gray-600 dark:text-neutral-300">
            Espacios demo: un negocio ficticio por tipo (restaurante, barbería, servicios, tienda y autoventa) con catálogo,
            clientes y movimiento de ejemplo, para «Ver demo en vivo» y para grabar los videos. Si ya existen, no se duplican;
            se enlazan solo a los tipos que no tienen demo.
          </p>
          <button onClick={createDemos} disabled={creatingDemos} className={primaryBtn}>
            {creatingDemos ? 'Creando…' : 'Crear espacios demo'}
          </button>
        </div>
      )}
      {canManage && available.length > 0 && (
        <div className={`${card} flex flex-wrap items-end gap-3`}>
          <Field label="Agregar un tipo de negocio">
            <select value={newType} onChange={(e) => setNewType(e.target.value)} className={input}>
              <option value="">Elegir…</option>
              {available.map((k) => (
                <option key={k} value={k}>
                  {BUSINESS_TYPE_LABELS[k as keyof typeof BUSINESS_TYPE_LABELS]}
                </option>
              ))}
            </select>
          </Field>
          <button onClick={add} disabled={!newType} className={primaryBtn}>
            Agregar
          </button>
        </div>
      )}
      {rows.length === 0 && <p className="text-sm text-gray-500">Todavía no hay tipos de negocio en la home nueva.</p>}
      {rows.map((r) => (
        <ShowcaseCard key={r.id} row={r} canManage={canManage} notify={notify} videos={videos} demos={demos} onChanged={load} />
      ))}
    </div>
  );
}

function ShowcaseCard({
  row, canManage, notify, videos, demos, onChanged,
}: TabProps & { row: Showcase; videos: Media[]; demos: Demo[]; onChanged: () => void }) {
  const [d, setD] = useState<Showcase>({ ...row, featuredModules: row.featuredModules ?? [], signupOpen: row.signupOpen ?? false });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Showcase>) => setD((x) => ({ ...x, ...patch }));
  const sameType = demos.filter((x) => x.businessType.toLowerCase() === row.businessType.toLowerCase());
  const demoOptions = sameType.length > 0 ? sameType : demos;

  async function save() {
    setBusy(true);
    try {
      await api(`business-types/${row.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          businessType: row.businessType, isPublished: d.isPublished, sortOrder: d.sortOrder,
          titleEs: d.titleEs, titleEn: d.titleEn, summaryEs: d.summaryEs, summaryEn: d.summaryEn,
          videoEsId: d.videoEsId || null, videoEnId: d.videoEnId || null, demoAffiliateId: d.demoAffiliateId || null,
          signupOpen: d.signupOpen, featuredModules: d.featuredModules,
        }),
      });
      notify(`${typeLabel(row.businessType)}: guardado.`);
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`business-types/${row.id}`, { method: 'DELETE' });
      notify(`${typeLabel(row.businessType)}: quitado de la home nueva.`);
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo quitar.');
      setBusy(false);
    }
  }

  const off = !canManage;
  return (
    <div className={card}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold">{typeLabel(row.businessType)}</span>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={d.isPublished} disabled={off} onChange={(e) => set({ isPublished: e.target.checked })} />
          Publicado en la home
        </label>
        <label className="flex items-center gap-1.5 text-xs" title="Si está apagado, nadie puede crear un espacio de este tipo desde /onboarding.">
          <input type="checkbox" checked={d.signupOpen} disabled={off} onChange={(e) => set({ signupOpen: e.target.checked })} />
          Abierto al registro
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          Orden
          <input type="number" min={0} value={d.sortOrder} disabled={off} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800" />
        </label>
      </div>
      <div className="space-y-3">
        <Bilingual label="Titular (dentro de la pestaña; la pestaña muestra el tipo)" es={d.titleEs ?? ''} en={d.titleEn ?? ''} onEs={(v) => set({ titleEs: v })} onEn={(v) => set({ titleEn: v })} disabled={off} />
        <Bilingual label="Resumen" es={d.summaryEs ?? ''} en={d.summaryEn ?? ''} onEs={(v) => set({ summaryEs: v })} onEn={(v) => set({ summaryEn: v })} disabled={off} multiline />
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label="Video · Español">
            <select value={d.videoEsId ?? ''} disabled={off} onChange={(e) => set({ videoEsId: e.target.value || null })} className={input}>
              <option value="">Sin video</option>
              {videos.map((m) => <option key={m.id} value={m.id}>{mediaLabel(m)}</option>)}
            </select>
          </Field>
          <Field label="Video · English">
            <select value={d.videoEnId ?? ''} disabled={off} onChange={(e) => set({ videoEnId: e.target.value || null })} className={input}>
              <option value="">Sin video (usa el de español)</option>
              {videos.map((m) => <option key={m.id} value={m.id}>{mediaLabel(m)}</option>)}
            </select>
          </Field>
          <Field label="Espacio demo">
            <select value={d.demoAffiliateId ?? ''} disabled={off} onChange={(e) => set({ demoAffiliateId: e.target.value || null })} className={input}>
              <option value="">Sin demo</option>
              {demoOptions.map((x) => <option key={x.id} value={x.id}>{x.name} · /{x.slug}</option>)}
            </select>
          </Field>
        </div>
        {demos.length === 0 && (
          <p className="text-xs text-gray-500">No hay espacios demo marcados. Créalos arriba con «Crear espacios demo» o márcalos en /ops/negocios.</p>
        )}
        {row.modules.length > 0 && (
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 dark:text-neutral-500">
              Destacados en «Lo que trae» · elige hasta 8 en el orden en que deben salir (sin elegir, salen los primeros 6)
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {row.modules.map((m) => {
                const pos = d.featuredModules.indexOf(m.token);
                const on = pos >= 0;
                return (
                  <button
                    key={m.token}
                    type="button"
                    disabled={off || (!on && d.featuredModules.length >= 8)}
                    aria-pressed={on}
                    onClick={() =>
                      set({ featuredModules: on ? d.featuredModules.filter((t) => t !== m.token) : [...d.featuredModules, m.token] })
                    }
                    className={`rounded-md px-2 py-1 text-[11px] transition-colors disabled:opacity-40 ${
                      on
                        ? 'bg-brand-primary font-semibold text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {on ? `${pos + 1}. ` : ''}
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {canManage && (
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={save} className={primaryBtn}>{busy ? 'Guardando…' : 'Guardar'}</button>
          <button disabled={busy} onClick={remove} className={ghostBtn}>Quitar de la home</button>
        </div>
      )}
    </div>
  );
}

// ── Bloques ────────────────────────────────────────────────────────────────────────────────────

function FeaturesTab({ canManage, notify, media }: TabProps & { media: Media[] }) {
  const [rows, setRows] = useState<Feature[]>([]);
  const [group, setGroup] = useState<Feature['group']>('Pain');
  const load = useCallback(() => {
    api<Feature[]>('features').then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);

  const inGroup = rows.filter((r) => r.group === group);

  async function add() {
    try {
      await api('features', {
        method: 'POST',
        body: JSON.stringify({
          group, isPublished: false, sortOrder: (inGroup.length + 1) * 10, titleEs: null, titleEn: null, textEs: null, textEn: null,
          visibleCountries: group === 'Fiscal' ? 'DO' : null, mediaId: null,
        }),
      });
      load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo agregar.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(GROUP_LABELS) as Feature['group'][]).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={group === g ? primaryBtn : ghostBtn}>{GROUP_LABELS[g]}</button>
        ))}
        {canManage && <button onClick={add} className={`${ghostBtn} ml-auto`}>Agregar bloque</button>}
      </div>
      <p className="text-xs text-gray-500 dark:text-neutral-400">
        {group === 'Pain'
          ? 'Cada fila: título = el dolor del dueño, texto = lo que lo resuelve.'
          : group === 'Fiscal'
            ? 'Cada bloque es un paso del flujo de facturación. Ponles país DO para que solo se vean en República Dominicana.'
            : 'Cada bloque es un módulo transversal, con su imagen o video si lo tiene.'}
      </p>
      {inGroup.length === 0 && <p className="text-sm text-gray-500">No hay bloques en este grupo.</p>}
      {inGroup.map((r) => (
        <FeatureCard key={r.id} row={r} canManage={canManage} notify={notify} media={media} onChanged={load} />
      ))}
    </div>
  );
}

function FeatureCard({ row, canManage, notify, media, onChanged }: TabProps & { row: Feature; media: Media[]; onChanged: () => void }) {
  const [d, setD] = useState(row);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Feature>) => setD((x) => ({ ...x, ...patch }));
  const off = !canManage;

  async function save() {
    setBusy(true);
    try {
      await api(`features/${row.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          group: row.group, isPublished: d.isPublished, sortOrder: d.sortOrder, titleEs: d.titleEs, titleEn: d.titleEn,
          textEs: d.textEs, textEn: d.textEn, visibleCountries: d.visibleCountries, mediaId: d.mediaId || null,
        }),
      });
      notify('Bloque guardado.');
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`features/${row.id}`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo borrar.');
      setBusy(false);
    }
  }

  return (
    <div className={card}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={d.isPublished} disabled={off} onChange={(e) => set({ isPublished: e.target.checked })} />
          Publicado
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          Orden
          <input type="number" min={0} value={d.sortOrder} disabled={off} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          Países
          <input value={d.visibleCountries ?? ''} placeholder="Todos" disabled={off} onChange={(e) => set({ visibleCountries: e.target.value })} className="w-28 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800" />
        </label>
      </div>
      <div className="space-y-3">
        <Bilingual label="Título" es={d.titleEs ?? ''} en={d.titleEn ?? ''} onEs={(v) => set({ titleEs: v })} onEn={(v) => set({ titleEn: v })} disabled={off} />
        <Bilingual label="Texto" es={d.textEs ?? ''} en={d.textEn ?? ''} onEs={(v) => set({ textEs: v })} onEn={(v) => set({ textEn: v })} disabled={off} multiline />
        {row.group !== 'Pain' && (
          <Field label="Imagen o video">
            <select value={d.mediaId ?? ''} disabled={off} onChange={(e) => set({ mediaId: e.target.value || null })} className={input}>
              <option value="">Sin medio</option>
              {media.map((m) => <option key={m.id} value={m.id}>{mediaLabel(m)}</option>)}
            </select>
          </Field>
        )}
      </div>
      {canManage && (
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={save} className={primaryBtn}>{busy ? 'Guardando…' : 'Guardar'}</button>
          <button disabled={busy} onClick={remove} className={ghostBtn}>Borrar</button>
        </div>
      )}
    </div>
  );
}

// ── Preguntas ──────────────────────────────────────────────────────────────────────────────────

function FaqsTab({ canManage, notify }: TabProps) {
  const [rows, setRows] = useState<Faq[]>([]);
  const load = useCallback(() => {
    api<Faq[]>('faqs').then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);

  async function add() {
    try {
      await api('faqs', {
        method: 'POST',
        body: JSON.stringify({ questionEs: 'Pregunta nueva', questionEn: null, answerEs: null, answerEn: null, sortOrder: (rows.length + 1) * 10, isPublished: false }),
      });
      load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo agregar.');
    }
  }

  return (
    <div className="space-y-4">
      {canManage && <button onClick={add} className={ghostBtn}>Agregar pregunta</button>}
      {rows.length === 0 && <p className="text-sm text-gray-500">Todavía no hay preguntas.</p>}
      {rows.map((r) => (
        <FaqCard key={r.id} row={r} canManage={canManage} notify={notify} onChanged={load} />
      ))}
    </div>
  );
}

function FaqCard({ row, canManage, notify, onChanged }: TabProps & { row: Faq; onChanged: () => void }) {
  const [d, setD] = useState(row);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Faq>) => setD((x) => ({ ...x, ...patch }));
  const off = !canManage;

  async function save() {
    setBusy(true);
    try {
      await api(`faqs/${row.id}`, {
        method: 'PUT',
        body: JSON.stringify({ questionEs: d.questionEs, questionEn: d.questionEn, answerEs: d.answerEs, answerEn: d.answerEn, sortOrder: d.sortOrder, isPublished: d.isPublished }),
      });
      notify('Pregunta guardada.');
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`faqs/${row.id}`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo borrar.');
      setBusy(false);
    }
  }

  return (
    <div className={card}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={d.isPublished} disabled={off} onChange={(e) => set({ isPublished: e.target.checked })} />
          Publicada
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          Orden
          <input type="number" min={0} value={d.sortOrder} disabled={off} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800" />
        </label>
      </div>
      <div className="space-y-3">
        <Bilingual label="Pregunta" es={d.questionEs ?? ''} en={d.questionEn ?? ''} onEs={(v) => set({ questionEs: v })} onEn={(v) => set({ questionEn: v })} disabled={off} />
        <Bilingual label="Respuesta" es={d.answerEs ?? ''} en={d.answerEn ?? ''} onEs={(v) => set({ answerEs: v })} onEn={(v) => set({ answerEn: v })} disabled={off} multiline />
      </div>
      {canManage && (
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={save} className={primaryBtn}>{busy ? 'Guardando…' : 'Guardar'}</button>
          <button disabled={busy} onClick={remove} className={ghostBtn}>Borrar</button>
        </div>
      )}
    </div>
  );
}

// ── Medios ─────────────────────────────────────────────────────────────────────────────────────

function MediaTab({ canManage, notify, media, reload }: TabProps & { media: Media[]; reload: () => void }) {
  const [lang, setLang] = useState<'' | 'es' | 'en'>('es');
  const [altEs, setAltEs] = useState('');
  const [altEn, setAltEn] = useState('');
  const [youTubeId, setYouTubeId] = useState('');
  const [busy, setBusy] = useState(false);

  async function register(body: Record<string, unknown>) {
    await api('media', { method: 'POST', body: JSON.stringify({ lang: lang || null, altEs: altEs || null, altEn: altEn || null, ...body }) });
    setAltEs('');
    setAltEn('');
    setYouTubeId('');
    reload();
  }

  async function upload(file: File) {
    setBusy(true);
    notify('Subiendo…');
    try {
      const res = await fetch('/api/ops/site/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: file.type, size: file.size }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token) throw new Error(data?.error ?? 'No se pudo preparar la subida.');
      const { error } = await supabaseBrowser().storage.from('platform-media').uploadToSignedUrl(data.path, data.token, file, { contentType: file.type });
      if (error) throw new Error('No se pudo subir el archivo.');
      await register({ kind: file.type.startsWith('video/') ? 'Video' : 'Image', url: data.publicUrl });
      notify('Medio agregado.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo subir.');
    } finally {
      setBusy(false);
    }
  }

  async function addYouTube() {
    setBusy(true);
    try {
      await register({ kind: 'YouTube', youTubeId: youTubeId.trim() });
      notify('Video de YouTube agregado.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo agregar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`media/${id}`, { method: 'DELETE' });
      reload();
      notify('Medio borrado. Donde se usaba queda sin medio.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo borrar.');
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className={`${card} space-y-3`}>
          <p className="text-sm font-semibold">Agregar un medio</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Idioma">
              <select value={lang} onChange={(e) => setLang(e.target.value as '' | 'es' | 'en')} className={input}>
                <option value="es">Español</option>
                <option value="en">English</option>
                <option value="">Los dos (imágenes)</option>
              </select>
            </Field>
            <Field label="Texto alternativo · Español">
              <input value={altEs} onChange={(e) => setAltEs(e.target.value)} className={input} />
            </Field>
            <Field label="Texto alternativo · English">
              <input value={altEn} onChange={(e) => setAltEn(e.target.value)} className={input} />
            </Field>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className={`${primaryBtn} cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
              Subir video o imagen
              <input
                type="file"
                accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) upload(f);
                }}
              />
            </label>
            <span className="text-xs text-gray-400">o</span>
            <Field label="ID de YouTube (11 caracteres)">
              <input value={youTubeId} onChange={(e) => setYouTubeId(e.target.value)} placeholder="dQw4w9WgXcQ" className={input} />
            </Field>
            <button onClick={addYouTube} disabled={busy || youTubeId.trim().length !== 11} className={ghostBtn}>
              Agregar de YouTube
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            Los videos largos van mejor en YouTube: no gastan la transferencia de Supabase. Los archivos suben directo al bucket platform-media (hasta 200 MB).
          </p>
        </div>
      )}
      {media.length === 0 && <p className="text-sm text-gray-500">Todavía no hay medios.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {media.map((m) => (
          <div key={m.id} className={card}>
            <div className="overflow-hidden rounded-lg bg-black">
              {m.kind === 'YouTube' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://i.ytimg.com/vi/${m.youTubeId}/hqdefault.jpg`} alt="" className="aspect-video w-full object-cover" />
              ) : m.kind === 'Video' ? (
                <video src={m.url ?? undefined} controls muted preload="metadata" className="aspect-video w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.url ?? undefined} alt={m.altEs ?? ''} className="aspect-video w-full object-cover" />
              )}
            </div>
            <p className="mt-2 truncate text-xs text-gray-600 dark:text-neutral-300">{mediaLabel(m)}</p>
            {canManage && (
              <button onClick={() => remove(m.id)} className={`${ghostBtn} mt-2`}>
                Borrar
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
