'use client';

// Contador de servicios para la tablet (Registro de servicios, ver ServiceLog.cs en maalca-api).
//
// Un toque = +1 en la categoría. Cada conteo se guarda en la tablet al instante (localStorage) y se manda al API
// en valor absoluto con la hora del toque; si se cae el wifi se sigue contando y se sincroniza al volver. El API
// se queda con el más reciente por categoría, así que reenviar nunca duplica. Sin nombres ni datos personales.

import { buttonClasses } from '@/components/ds/Button';
import { Repeat, ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { readApiError } from '@/lib/receivables';
import {
  countKey,
  loadLocal,
  localTotals,
  mergeServer,
  pickName,
  saveLocal,
  type LocalSessionState,
  type ServiceCategory,
  type ServiceCategoryGroup,
  type ServiceSession,
  type ServiceType,
} from '@/lib/service-log';

interface Props {
  slug: string;
  groups: ServiceCategoryGroup[];
  types: ServiceType[];
  canConfigure: boolean;
}

// offline = sin red en la tablet; retry = el servidor no aceptó el envío (se reintenta). Distinguirlos importa:
// "Offline" con wifi encendido manda a revisar la red cuando el problema es otro.
type SyncState = 'saved' | 'pending' | 'offline' | 'retry';

const SYNC_DEBOUNCE_MS = 700;
const RETRY_MS = 10_000;

export function ContadorContent({ slug, groups, types, canConfigure }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);

  // Todas las sesiones abiertas en esta tablet (por id). Fuente de verdad local; se guarda en cada cambio.
  const [local, setLocal] = useState<Record<string, LocalSessionState>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [repeatMode, setRepeatMode] = useState(false);
  const [sync, setSync] = useState<SyncState>('saved');
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [notes, setNotes] = useState('');
  const [closeBusy, setCloseBusy] = useState(false);

  const localRef = useRef(local);
  localRef.current = local;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);

  // Carga lo guardado en la tablet (sobrevive a recargar la página sin red).
  useEffect(() => {
    const stored = loadLocal(slug);
    setLocal(stored);
    const open = Object.values(stored).filter((s) => !s.session.closedAt);
    if (open.length === 1) setActiveId(open[0].session.id);
  }, [slug]);

  const commit = useCallback(
    (next: Record<string, LocalSessionState>) => {
      localRef.current = next;
      setLocal(next);
      saveLocal(slug, next);
    },
    [slug],
  );

  const flush = useCallback(async () => {
    if (inFlight.current) return;
    const pending = Object.values(localRef.current).filter((s) => Object.values(s.counts).some((c) => c.dirty));
    if (pending.length === 0) {
      setSync('saved');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSync('offline');
      return;
    }
    inFlight.current = true;
    let failed = false;
    let networkDown = false;
    for (const state of pending) {
      const dirty = Object.values(state.counts).filter((c) => c.dirty);
      try {
        const res = await fetch(`/api/space/${slug}/service-log/sessions/${state.session.id}/counts`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            counts: dirty.map((c) => ({ categoryId: c.categoryId, count: c.count, repeats: c.repeats, clientUpdatedAt: c.clientUpdatedAt })),
          }),
        });
        if (res.status === 404) {
          // La sesión se borró desde el historial: se descarta en esta tablet.
          const next = { ...localRef.current };
          delete next[state.session.id];
          commit(next);
          continue;
        }
        if (!res.ok) {
          failed = true;
          if (res.status === 400) setError(await readApiError(res, getText('No se pudo guardar el conteo.', "Couldn't save the count.")));
          continue;
        }
        setError(null);
        const server = (await res.json()) as ServiceSession;
        // Lo que se tocó mientras viajaba la petición es más nuevo que lo del servidor y sigue pendiente.
        commit({ ...localRef.current, [server.id]: mergeServer(server, localRef.current[server.id]) });
      } catch {
        failed = true;
        networkDown = true;
      }
    }
    inFlight.current = false;
    const stillPending = Object.values(localRef.current).some((s) => Object.values(s.counts).some((c) => c.dirty));
    setSync(failed ? (networkDown ? 'offline' : 'retry') : stillPending ? 'pending' : 'saved');
    if (stillPending && !failed) schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, commit]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SYNC_DEBOUNCE_MS);
  }, [flush]);

  // Reintentos: al volver la red y cada pocos segundos mientras haya algo pendiente.
  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    const id = setInterval(() => {
      const pending = Object.values(localRef.current).some((s) => Object.values(s.counts).some((c) => c.dirty));
      if (pending) void flush();
    }, RETRY_MS);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(id);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [flush]);

  // Al cargar, si quedó algo pendiente de otra visita, se intenta mandar.
  useEffect(() => {
    if (Object.values(local).some((s) => Object.values(s.counts).some((c) => c.dirty))) {
      setSync('pending');
      schedule();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.keys(local).length]);

  async function openService(type: ServiceType) {
    setOpening(type.id);
    setError(null);
    try {
      const res = await fetch(`/api/space/${slug}/service-log/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceTypeId: type.id }),
      });
      if (!res.ok) {
        setError(await readApiError(res, getText('No se pudo abrir el servicio.', "Couldn't open the service.")));
        return;
      }
      const session = (await res.json()) as ServiceSession;
      commit({ ...localRef.current, [session.id]: mergeServer(session, localRef.current[session.id]) });
      setActiveId(session.id);
    } catch {
      setError(getText('Sin conexión: para abrir un servicio hace falta internet. Ya abierto, se puede contar sin red.', 'No connection: opening a service needs internet. Once open, you can count offline.'));
    } finally {
      setOpening(null);
    }
  }

  const active = activeId ? local[activeId] : null;
  const activeType = active ? types.find((t) => t.id === active.session.serviceTypeId) ?? null : null;
  const categories: Array<ServiceCategory | null> = useMemo(() => {
    if (!activeType?.categoryGroupId) return [null];
    const group = groups.find((g) => g.id === activeType.categoryGroupId);
    const list = (group?.categories ?? []).filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
    return list.length > 0 ? list : [null];
  }, [activeType, groups]);

  function tap(categoryId: string | null, delta: 1 | -1) {
    if (!active) return;
    const key = countKey(categoryId);
    const current = active.counts[key] ?? { categoryId, count: 0, repeats: 0, clientUpdatedAt: new Date(0).toISOString(), dirty: false };
    const useRepeats = repeatMode && !!activeType?.tracksRepeats;
    const next = {
      ...current,
      count: useRepeats ? current.count : Math.max(0, current.count + delta),
      repeats: useRepeats ? Math.max(0, current.repeats + delta) : current.repeats,
      clientUpdatedAt: new Date().toISOString(),
      dirty: true,
    };
    if (next.count === current.count && next.repeats === current.repeats) return;
    commit({ ...localRef.current, [active.session.id]: { ...active, counts: { ...active.counts, [key]: next } } });
    setSync('pending');
    schedule();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate?.(15); } catch { /* sin vibración */ }
    }
  }

  async function closeService() {
    if (!active) return;
    setCloseBusy(true);
    setError(null);
    await flush();
    const stillDirty = Object.values(localRef.current[active.session.id]?.counts ?? {}).some((c) => c.dirty);
    if (stillDirty) {
      setCloseBusy(false);
      setError(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? getText('Hay toques sin enviar. Conéctate a internet para cerrar el servicio; los conteos no se pierden.', 'Some taps are not sent yet. Connect to the internet to close the service; counts are not lost.')
          : getText('El servidor no aceptó los conteos todavía. Siguen guardados en esta tablet y se reintentan solos; si sigue, avisa a soporte.', "The server hasn't accepted the counts yet. They're kept on this tablet and retried automatically; if it continues, contact support."),
      );
      return;
    }
    try {
      const res = await fetch(`/api/space/${slug}/service-log/sessions/${active.session.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notes.trim() || null }),
      });
      if (!res.ok) {
        setError(await readApiError(res, getText('No se pudo cerrar el servicio.', "Couldn't close the service.")));
        return;
      }
      const next = { ...localRef.current };
      delete next[active.session.id];
      commit(next);
      setActiveId(null);
      setClosing(false);
      setNotes('');
      setRepeatMode(false);
    } catch {
      setError(getText('Sin conexión. Intenta de nuevo en un momento.', 'No connection. Try again in a moment.'));
    } finally {
      setCloseBusy(false);
    }
  }

  const syncLabel =
    sync === 'saved'
      ? { text: getText('✓ Guardado', '✓ Saved'), cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' }
      : sync === 'pending'
        ? { text: getText('Guardando…', 'Saving…'), cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' }
        : sync === 'retry'
          ? { text: getText('No se guardó aún — reintentando', 'Not saved yet — retrying'), cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' }
          : { text: getText('Sin conexión — contando en la tablet', 'Offline — counting on this tablet'), cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' };

  // ── Elegir servicio ─────────────────────────────────────────────────────────────────────────
  if (!active) {
    const openHere = Object.values(local).filter((s) => !s.session.closedAt);
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{getText('Contador', 'Counter')}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
          {getText('Elige el servicio de hoy y toca un botón por cada persona que atiendes. Sin nombres.', "Pick today's service and tap a button for each person you serve. No names.")}
        </p>

        <ModuleIntro
          id="contador"
          className="mt-4"
          summary={getText(
            'Cuenta en la tablet a cuántas personas atiendes en cada servicio, sin nombres. Si se va el internet, sigue contando y se guarda al volver.',
            'Count on the tablet how many people you serve in each service, with no names. If the internet drops, keep counting and it saves when it returns.',
          )}
          steps={[
            getText('En Abrir servicio de hoy, toca el servicio que vas a contar.', "In Open today's service, tap the service you are going to count."),
            getText('Toca el botón de la categoría por cada persona; si te equivocas, usa −1 corregir.', 'Tap the category button for each person; if you make a mistake, use −1 correct.'),
            getText('Si el servicio lleva repeticiones, toca ¿Repetición? antes de contarla.', 'If the service tracks repeats, tap A repeat? before counting it.'),
            getText('Al final toca Terminar servicio, revisa el Resumen y toca Cerrar servicio.', 'At the end tap Finish service, check the Summary and tap Close service.'),
          ]}
        />

        {openHere.length > 0 && (
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">{getText('Abiertos en esta tablet', 'Open on this tablet')}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {openHere.map((s) => (
                <button
                  key={s.session.id}
                  type="button"
                  onClick={() => setActiveId(s.session.id)}
                  className="rounded-2xl border-2 border-brand-primary bg-brand-primary/5 p-5 text-left transition hover:bg-brand-primary/10"
                >
                  <span className="block text-lg font-bold text-gray-900 dark:text-white">{pickName(language, s.session.serviceName, s.session.serviceNameEn)}</span>
                  <span className="mt-1 block text-sm text-gray-600 dark:text-neutral-300">
                    {s.session.serviceDate} · {localTotals(s).total} {getText('contados', 'counted')} — <span className="inline-flex items-center gap-1.5">{getText('seguir contando', 'keep counting')} <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">{getText('Abrir servicio de hoy', "Open today's service")}</p>
          {types.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-neutral-700 dark:text-neutral-400">
              {getText('Todavía no hay servicios para contar.', 'There are no services to count yet.')}
              {canConfigure && (
                <Link href={`/space/${slug}/servicios?tab=config`} className="mt-2 flex items-center justify-center gap-1.5 font-semibold text-brand-primary">
                  {getText('Configúralos en Registro de servicios', 'Set them up in Service log')} <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={opening !== null}
                  onClick={() => openService(t)}
                  className="min-h-24 rounded-2xl border border-gray-200 bg-white p-5 text-left text-lg font-bold text-gray-900 shadow-sm transition hover:border-brand-primary disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                >
                  {opening === t.id ? getText('Abriendo…', 'Opening…') : pickName(language, t.name, t.nameEn)}
                </button>
              ))}
            </div>
          )}
        </div>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>}
      </div>
    );
  }

  // ── Contando ────────────────────────────────────────────────────────────────────────────────
  const totals = localTotals(active);
  const tracksRepeats = !!activeType?.tracksRepeats;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-4xl flex-col px-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={() => setActiveId(null)} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-neutral-400 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {getText('Servicios', 'Services')}
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{pickName(language, active.session.serviceName, active.session.serviceNameEn)}</h1>
          <p className="text-sm text-gray-500 dark:text-neutral-400">{active.session.serviceDate}</p>
        </div>
        <div className="text-right">
          <p className="text-4xl font-black tabular-nums text-gray-900 dark:text-white">{totals.total}</p>
          {tracksRepeats && (
            <p className="text-sm text-gray-500 dark:text-neutral-400">+ {totals.repeats} {getText('repeticiones', 'repeats')}</p>
          )}
          <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${syncLabel.cls}`}>{syncLabel.text}</span>
        </div>
      </div>

      {tracksRepeats && (
        <button
          type="button"
          onClick={() => setRepeatMode((v) => !v)}
          aria-pressed={repeatMode}
          className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-base font-semibold transition ${
            repeatMode
              ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
              : 'border-gray-200 bg-white text-gray-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
          }`}
        >
          <Repeat className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {repeatMode
            ? getText('Contando REPETICIONES (segundo plato) — toca para volver', 'Counting REPEATS (second helpings) — tap to go back')
            : getText('¿Repetición? Toca aquí antes de contarla', 'A repeat? Tap here before counting it')}
        </button>
      )}

      <div className={`mt-4 grid flex-1 gap-3 ${categories.length > 2 ? 'sm:grid-cols-3' : categories.length === 2 ? 'sm:grid-cols-2' : ''}`}>
        {categories.map((cat) => {
          const key = countKey(cat?.id ?? null);
          const c = active.counts[key];
          const value = repeatMode && tracksRepeats ? c?.repeats ?? 0 : c?.count ?? 0;
          return (
            <div key={key} className="flex flex-col overflow-hidden rounded-3xl border-2 border-gray-200 bg-white dark:border-neutral-700 dark:bg-neutral-900">
              <button
                type="button"
                onClick={() => tap(cat?.id ?? null, 1)}
                className={`flex min-h-48 flex-1 flex-col items-center justify-center gap-2 p-6 transition active:scale-[0.98] ${
                  repeatMode && tracksRepeats ? 'active:bg-amber-100 dark:active:bg-amber-900/40' : 'active:bg-brand-primary/10'
                }`}
              >
                <span className="text-lg font-semibold text-gray-700 dark:text-neutral-200">
                  {cat ? pickName(language, cat.name, cat.nameEn) : getText('Total', 'Total')}
                </span>
                <span className="text-6xl font-black tabular-nums text-gray-900 dark:text-white">{value}</span>
                <span className="text-sm font-medium text-brand-primary">+1</span>
              </button>
              <button
                type="button"
                onClick={() => tap(cat?.id ?? null, -1)}
                className="border-t border-gray-200 py-3 text-sm font-semibold text-gray-500 hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800"
                aria-label={getText('Restar uno', 'Subtract one')}
              >
                −1 {getText('corregir', 'correct')}
              </button>
            </div>
          );
        })}
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>}

      {!closing ? (
        <button
          type="button"
          onClick={() => setClosing(true)}
          className={buttonClasses('primary', 'md', 'mt-5 w-full min-h-12 sm:min-h-12 text-base')}
        >
          {getText('Terminar servicio', 'Finish service')}
        </button>
      ) : (
        <div className="mt-5 rounded-2xl border border-gray-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{getText('Resumen', 'Summary')}</p>
          <ul className="mt-2 space-y-1 text-sm text-gray-700 dark:text-neutral-300">
            {categories.map((cat) => {
              const c = active.counts[countKey(cat?.id ?? null)];
              return (
                <li key={countKey(cat?.id ?? null)} className="flex justify-between">
                  <span>{cat ? pickName(language, cat.name, cat.nameEn) : getText('Total', 'Total')}</span>
                  <span className="tabular-nums font-semibold">
                    {c?.count ?? 0}
                    {tracksRepeats && (c?.repeats ?? 0) > 0 ? ` (+${c!.repeats} ${getText('rep.', 'rep.')})` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder={getText('Nota (opcional): algo que pasó hoy', 'Note (optional): anything that happened today')}
            className="mt-3 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
          />
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={closeBusy}
              onClick={closeService}
              className={buttonClasses('primary', 'md', 'flex-1 min-h-12 sm:min-h-12')}
            >
              {closeBusy ? getText('Cerrando…', 'Closing…') : getText('Cerrar servicio', 'Close service')}
            </button>
            <button type="button" onClick={() => setClosing(false)} className="rounded-xl px-4 py-3 text-sm font-medium text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-800">
              {getText('Seguir contando', 'Keep counting')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
