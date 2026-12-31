'use client';

import { useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import {
  IMPLEMENTED_LAYOUTS, type BoardLayoutName, type BoardOrientation, type BoardPanel, type DailyMenu,
} from '@/lib/board-layouts';
import { PanelsConfig } from './PanelsConfig';
import { DailyMenuEditor, type DailyMenuProduct } from './DailyMenuEditor';
import { WallsSection, type WallRow } from './WallsSection';
import { ScreenDevicesPanel } from '@/components/space/ScreenDevicesPanel';
import { readApiError, useBillingSummary } from '@/lib/billing';
import { ScreenLimitNotice, type ScreenLimitDetails } from '@/components/space/billing/ScreenLimitNotice';
import { ExtraScreensControl } from '@/components/space/billing/ExtraScreensControl';

export interface ScreenAdRow {
  id: string;
  mediaUrl: string;
  mediaType: 'Image' | 'Video';
  durationSeconds: number;
  sortOrder: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  /** "Contain" (default, nunca recorta) | "Cover" (llena el recuadro, puede recortar). */
  fit: 'Contain' | 'Cover';
}

// Fase 9 Etapa B — una pantalla adicional. Los overrides son null = "hereda del negocio"
// (los valores de arriba: adFrequency/boardLanguage/boardTheme/transitionEffect), consistente
// con cómo el backend resuelve /{slug}/board/{screenId} en PublicCatalogService.
// Fase 9 Etapa C — contentMode ('Menu' | 'AdsOnly' | 'FeaturedOnly') y adIds (null = todos los
// comerciales del negocio; lista = solo esos, puede ser vacía = ninguno) permiten armar una
// pantalla de un solo propósito (ej. solo comerciales) sin tocar la pantalla base.
export interface ScreenRow {
  id: string;
  name: string;
  sortOrder: number;
  language: string | null;
  boardTheme: string | null;
  adFrequency: number | null;
  categoryFilter: string | null;
  transitionEffect: string | null;
  /** Plantilla visual; null = hereda la del negocio. */
  layout: string | null;
  contentMode: string;
  adIds: string[] | null;
  /** Diseño "Flyers verticales": orientación y flyers propios (null = hereda del negocio). */
  orientation?: BoardOrientation | null;
  panels?: BoardPanel[] | null;
  /** Muro sincronizado al que pertenece (null = pantalla suelta). Se gestiona en WallsSection. */
  wallId?: string | null;
  wallCol?: number | null;
  wallRow?: number | null;
}

interface Props {
  slug: string;
  plan: 'free' | 'entrepreneur' | 'enterprise';
  initialAds: ScreenAdRow[];
  initialAdFrequency: number | null;
  initialLanguage: 'es' | 'en';
  initialBoardTheme: 'Dark' | 'Light';
  initialTransitionEffect: 'Fade' | 'Slide' | 'Zoom' | 'None';
  initialBoardLayout: BoardLayoutName;
  initialBoardOrientation: BoardOrientation;
  /** null = sin configurar (el board usa Menú del día + Comerciales). */
  initialBoardPanels: BoardPanel[] | null;
  initialDailyMenu: DailyMenu | null;
  /** Platos del catálogo para enlazar precios en el menú del día. */
  products: DailyMenuProduct[];
  initialScreens: ScreenRow[];
  initialWalls: WallRow[];
  /** Categorías reales del catálogo (derivadas de los items) — para elegir por checkbox en vez
   *  de escribirlas a mano. */
  categories: string[];
}

const LAYOUT_LABELS: Record<BoardLayoutName, { es: string; en: string }> = {
  Classic: { es: 'Clásica', en: 'Classic' },
  Hero: { es: 'Plato héroe', en: 'Hero dish' },
  Grid: { es: 'Fotos en grilla', en: 'Photo grid' },
  Editorial: { es: 'Editorial', en: 'Editorial' },
  Carousel: { es: 'Carrusel', en: 'Carousel' },
  Plates: { es: 'Platos flotantes', en: 'Floating plates' },
  Bold: { es: 'Título gigante', en: 'Bold title' },
  Panels: { es: 'Flyers verticales (menú del día)', en: 'Vertical flyers (daily menu)' },
};

/** Miniatura esquemática de cada plantilla (no es el render real, solo la silueta de la composición). */
function LayoutThumb({ layout }: { layout: BoardLayoutName | 'inherit' }) {
  const block = 'rounded-[3px] bg-current opacity-30';
  const strong = 'rounded-[3px] bg-current opacity-60';
  return (
    <div className="flex aspect-video w-full items-stretch gap-1 rounded-md border border-current/20 p-1.5 text-gray-500 dark:text-neutral-400">
      {layout === 'Hero' ? (
        <>
          <div className={`${block} flex-[1.1]`} />
          <div className="flex flex-1 flex-col justify-center gap-1"><div className={`${strong} h-2`} /><div className={`${block} h-1.5`} /><div className={`${block} h-1.5 w-2/3`} /></div>
        </>
      ) : layout === 'Grid' ? (
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex flex-[3] gap-1"><div className={`${block} flex-1`} /><div className={`${block} flex-1`} /><div className={`${block} flex-1`} /></div>
          <div className="flex flex-1 gap-1"><div className={`${strong} flex-1`} /><div className={`${strong} flex-1`} /></div>
        </div>
      ) : layout === 'Plates' ? (
        <div className="flex flex-1 items-center justify-around"><div className={`${block} aspect-square h-3/4 !rounded-full`} /><div className={`${block} aspect-square h-3/4 !rounded-full`} /><div className={`${block} aspect-square h-3/4 !rounded-full`} /></div>
      ) : layout === 'Editorial' ? (
        <>
          <div className="flex flex-[1.4] flex-col justify-center gap-1"><div className={`${strong} h-2 w-2/3`} /><div className={`${block} h-1.5`} /><div className={`${block} h-1.5`} /><div className={`${block} h-1.5`} /></div>
          <div className={`${block} flex-[0.6] !rounded-xl`} />
        </>
      ) : layout === 'Carousel' ? (
        <div className="flex flex-1 items-center justify-center gap-1">
          <div className={`${block} h-1/2 flex-1`} /><div className={`${block} h-3/4 flex-1`} /><div className={`${strong} h-full flex-[1.6]`} /><div className={`${block} h-3/4 flex-1`} /><div className={`${block} h-1/2 flex-1`} />
        </div>
      ) : layout === 'Bold' ? (
        <div className={`${strong} flex flex-1 flex-col justify-center gap-1 p-1`}><div className="h-1.5 rounded-sm bg-white/70" /><div className="h-1.5 rounded-sm bg-white/70" /><div className="h-1.5 rounded-sm bg-white/70" /></div>
      ) : layout === 'Panels' ? (
        <div className="flex flex-1 items-stretch justify-center gap-1">
          <div className={`${strong} aspect-[9/16]`} /><div className={`${block} aspect-[9/16]`} /><div className={`${block} aspect-[9/16]`} />
        </div>
      ) : layout === 'inherit' ? (
        <div className="flex flex-1 items-center justify-center text-xs font-semibold uppercase tracking-wide">=</div>
      ) : (
        <div className="grid flex-1 grid-cols-3 grid-rows-2 gap-1">{Array.from({ length: 6 }).map((_, i) => <div key={i} className={block} />)}</div>
      )}
    </div>
  );
}

/** Selector de plantilla. `allowInherit` agrega la opción "Heredar del negocio" (pantallas extra). */
/** Vista previa en vivo: la misma página que verá la TV, escalada a una miniatura 16:9.
 *  `version` cambia tras cada guardado para recargar el iframe con lo ya persistido. */
function ScreenPreview({ src, version, getText }: { src: string; version: number; getText: (es: string, en: string) => string }) {
  const SCALE = 0.25;
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Vista previa', 'Preview')}</p>
      <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-neutral-800 bg-black" style={{ width: 1920 * SCALE, height: 1080 * SCALE, maxWidth: '100%' }}>
        <iframe
          key={version}
          src={src}
          title={getText('Vista previa de la pantalla', 'Screen preview')}
          loading="lazy"
          tabIndex={-1}
          style={{ width: 1920, height: 1080, border: 0, transform: `scale(${SCALE})`, transformOrigin: 'top left', pointerEvents: 'none' }}
        />
      </div>
      <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">{getText('Se actualiza al guardar.', 'Updates when you save.')}</p>
    </div>
  );
}

function LayoutPicker({
  value, onChange, allowInherit, disabled, getText,
}: {
  value: string | null;
  onChange: (layout: BoardLayoutName | null) => void;
  allowInherit?: boolean;
  disabled?: boolean;
  getText: (es: string, en: string) => string;
}) {
  const options: Array<BoardLayoutName | 'inherit'> = [...(allowInherit ? (['inherit'] as const) : []), ...IMPLEMENTED_LAYOUTS];
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Diseño de pantalla', 'Screen layout')}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {options.map((opt) => {
          const selected = opt === 'inherit' ? value == null : value === opt;
          return (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              onClick={() => onChange(opt === 'inherit' ? null : opt)}
              className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left text-xs font-medium transition-colors disabled:opacity-50 ${
                selected
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-neutral-300 hover:border-gray-400'
              }`}
            >
              <LayoutThumb layout={opt} />
              {opt === 'inherit' ? getText('Heredar del negocio', 'Inherit from business') : LAYOUT_LABELS[opt][getText('es', 'en') as 'es' | 'en']}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Fase 9 Etapa A — panel para subir/gestionar comerciales del Menu Board (/{slug}/board) y
 * configurar cada cuántos slides de menú se intercala uno. Mismo patrón visual que
 * OrdersContent.tsx (tarjetas + acciones inline), mismo bucket de Supabase que el upload de
 * imágenes de catálogo (ver screen-ads/upload-media/route.ts).
 */
export function BoardContent({
  slug, initialAds, initialAdFrequency, initialLanguage, initialBoardTheme,
  initialTransitionEffect, initialBoardLayout, initialBoardOrientation, initialBoardPanels, initialDailyMenu, products,
  initialScreens, initialWalls, categories,
}: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();

  const [ads, setAds] = useState(initialAds);
  const [adFrequency, setAdFrequency] = useState(initialAdFrequency ?? 0);
  const [boardLanguage, setBoardLanguage] = useState(initialLanguage);
  const [boardTheme, setBoardTheme] = useState(initialBoardTheme);
  const [transitionEffect, setTransitionEffect] = useState(initialTransitionEffect);
  const [boardLayout, setBoardLayout] = useState<BoardLayoutName>(initialBoardLayout);
  const [boardOrientation, setBoardOrientation] = useState<BoardOrientation>(initialBoardOrientation);
  const [boardPanels, setBoardPanels] = useState<BoardPanel[] | null>(initialBoardPanels);
  // Imágenes subidas en Comerciales que se pueden fijar como flyer (ej. el menú impreso del negocio).
  const imageOptions = ads
    .filter((a) => a.mediaType === 'Image')
    .map((a, i) => ({ url: a.mediaUrl, label: `${getText('Comercial', 'Commercial')} ${i + 1}${a.active ? '' : getText(' (pausado)', ' (paused)')}` }));
  const [newScreenLayout, setNewScreenLayout] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingFrequency, setSavingFrequency] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fase 9 Etapa B — pantallas adicionales
  const [screens, setScreens] = useState(initialScreens);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [addingScreen, setAddingScreen] = useState(false);
  const [newScreenName, setNewScreenName] = useState('');
  const [creatingScreen, setCreatingScreen] = useState(false);
  const [screenBusyId, setScreenBusyId] = useState<string | null>(null);
  const [editingScreenId, setEditingScreenId] = useState<string | null>(null);

  // Pantallas incluidas en el plan + extra pagadas: crear por encima del límite abre la oferta.
  const { summary: billing, setSummary: setBilling, reload: reloadBilling } = useBillingSummary(slug);
  const [screenLimit, setScreenLimit] = useState<ScreenLimitDetails | null>(null);
  const showScreenLimit = (d: ScreenLimitDetails) => {
    setScreenLimit(d);
    void reloadBilling();
  };

  // Crear/redimensionar/eliminar un muro crea o suelta pantallas en el backend: se recarga la lista.
  async function reloadScreens() {
    try {
      const res = await fetch(`/api/space/${slug}/screens`, { cache: 'no-store' });
      if (res.ok) setScreens(await res.json());
      void reloadBilling();
    } catch {
      // se queda la lista anterior; un refresh de la página la pone al día
    }
  }

  async function createScreen() {
    if (!newScreenName.trim()) return;
    setCreatingScreen(true);
    try {
      const res = await fetch(`/api/space/${slug}/screens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newScreenName.trim(), layout: newScreenLayout }),
      });
      if (res.status === 402) {
        const err = await readApiError(res, getText('Llegaste al límite de pantallas.', 'Screen limit reached.'));
        if (err.code === 'SCREEN_LIMIT_REACHED' && err.data) {
          showScreenLimit({
            allowance: Number(err.data.allowance), used: Number(err.data.used),
            requested: Number(err.data.requested), message: err.message,
          });
          return;
        }
        throw err;
      }
      const created = await res.json().catch(() => null);
      if (res.ok && created?.id) {
        setScreens((prev) => [...prev, created]);
        void reloadBilling();
        setNewScreenName('');
        setNewScreenLayout(null);
        setAddingScreen(false);
        toast.success(getText('Pantalla creada.', 'Screen created.'));
      } else {
        toast.error(getText('No se pudo crear la pantalla.', "Couldn't create the screen."));
      }
    } catch {
      toast.error(getText('No se pudo crear la pantalla.', "Couldn't create the screen."));
    } finally {
      setCreatingScreen(false);
    }
  }

  async function updateScreen(screen: ScreenRow, patch: Partial<ScreenRow>) {
    setScreenBusyId(screen.id);
    try {
      const next = { ...screen, ...patch };
      const res = await fetch(`/api/space/${slug}/screens/${screen.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: next.name,
          sortOrder: next.sortOrder,
          language: next.language,
          boardTheme: next.boardTheme,
          adFrequency: next.adFrequency,
          categoryFilter: next.categoryFilter,
          transitionEffect: next.transitionEffect,
          layout: next.layout,
          contentMode: next.contentMode,
          adIds: next.adIds,
          orientation: next.orientation ?? null,
          panels: next.panels ?? null,
        }),
      });
      const updated = await res.json().catch(() => null);
      if (res.ok && updated?.id) {
        setScreens((prev) => prev.map((s) => (s.id === screen.id ? updated : s)));
        setPreviewVersion((v) => v + 1);
        toast.success(getText('Guardado.', 'Saved.'));
      } else {
        toast.error(getText('No se pudo guardar el cambio.', "Couldn't save the change."));
      }
    } catch {
      toast.error(getText('No se pudo guardar el cambio.', "Couldn't save the change."));
    } finally {
      setScreenBusyId(null);
    }
  }

  // Reordena una pantalla: intercambia posiciones con la vecina y persiste sortOrder = índice de
  // ambas (así también se normalizan listas viejas con sortOrder repetidos).
  async function moveScreen(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= screens.length) return;
    const next = [...screens];
    [next[index], next[target]] = [next[target], next[index]];
    const reindexed = next.map((sc, i) => ({ ...sc, sortOrder: i }));
    const previous = screens;
    setScreens(reindexed);
    const changed = [reindexed[index], reindexed[target]];
    try {
      const results = await Promise.all(
        changed.map((sc) =>
          fetch(`/api/space/${slug}/screens/${sc.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: sc.name,
              sortOrder: sc.sortOrder,
              language: sc.language,
              boardTheme: sc.boardTheme,
              adFrequency: sc.adFrequency,
              categoryFilter: sc.categoryFilter,
              transitionEffect: sc.transitionEffect,
              layout: sc.layout,
              contentMode: sc.contentMode,
              adIds: sc.adIds,
              orientation: sc.orientation ?? null,
              panels: sc.panels ?? null,
            }),
          }),
        ),
      );
      if (results.some((r) => !r.ok)) throw new Error('save');
    } catch {
      setScreens(previous);
      toast.error(getText('No se pudo reordenar.', "Couldn't reorder."));
    }
  }

  // adIds null = hereda todos los comerciales del negocio (todos "marcados" visualmente).
  // Al desmarcar/marcar, si el resultado termina siendo el set completo se vuelve a guardar
  // como null (misma semántica, más limpio que guardar una lista igual a "todos").
  function toggleScreenAd(screen: ScreenRow, adId: string) {
    const current = screen.adIds ?? ads.map((a) => a.id);
    const next = current.includes(adId) ? current.filter((id) => id !== adId) : [...current, adId];
    updateScreen(screen, { adIds: next.length === ads.length ? null : next });
  }

  // categoryFilter sigue siendo el string comma-separated que ya entiende el backend — el
  // checkbox solo arma/desarma esa lista a partir de las categorías reales del catálogo.
  function toggleScreenCategory(screen: ScreenRow, category: string) {
    const current = screen.categoryFilter
      ? screen.categoryFilter.split(',').map((c) => c.trim()).filter(Boolean)
      : [];
    const next = current.includes(category) ? current.filter((c) => c !== category) : [...current, category];
    updateScreen(screen, { categoryFilter: next.length === 0 ? null : next.join(',') });
  }

  async function deleteScreen(screenId: string, screenName: string) {
    const confirmed = window.confirm(
      getText(`¿Eliminar la pantalla "${screenName}"? El link dejará de funcionar.`, `Delete the "${screenName}" screen? Its link will stop working.`),
    );
    if (!confirmed) return;
    setScreenBusyId(screenId);
    try {
      const res = await fetch(`/api/space/${slug}/screens/${screenId}`, { method: 'DELETE' });
      if (res.ok) {
        setScreens((prev) => prev.filter((s) => s.id !== screenId));
        toast.success(getText('Pantalla eliminada.', 'Screen deleted.'));
      } else {
        toast.error(getText('No pudimos eliminar la pantalla.', "We couldn't delete the screen."));
      }
    } finally {
      setScreenBusyId(null);
    }
  }

  async function handleUpload(file: File) {
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch(`/api/space/${slug}/screen-ads/upload-media`, {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploadData?.url) {
        setError(uploadData?.error ?? getText('No se pudo subir el archivo.', 'Could not upload the file.'));
        return;
      }

      const createRes = await fetch(`/api/space/${slug}/screen-ads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUrl: uploadData.url,
          mediaType: uploadData.mediaType,
          durationSeconds: 8,
          sortOrder: ads.length,
        }),
      });
      const created = await createRes.json().catch(() => null);
      if (!createRes.ok || !created?.id) {
        setError(getText('No se pudo guardar el comercial.', 'Could not save the ad.'));
        return;
      }
      setAds((prev) => [...prev, created]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function toggleActive(ad: ScreenAdRow) {
    setBusyId(ad.id);
    try {
      const res = await fetch(`/api/space/${slug}/screen-ads/${ad.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !ad.active }),
      });
      if (res.ok) {
        const updated = await res.json();
        setAds((prev) => prev.map((a) => (a.id === ad.id ? updated : a)));
      } else {
        toast.error(getText('No se pudo actualizar el comercial.', "Couldn't update the ad."));
      }
    } catch {
      toast.error(getText('No se pudo actualizar el comercial.', "Couldn't update the ad."));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAd(adId: string) {
    const confirmed = window.confirm(getText('¿Eliminar este comercial?', 'Delete this ad?'));
    if (!confirmed) return;
    setBusyId(adId);
    try {
      const res = await fetch(`/api/space/${slug}/screen-ads/${adId}`, { method: 'DELETE' });
      if (res.ok) {
        setAds((prev) => prev.filter((a) => a.id !== adId));
        toast.success(getText('Comercial eliminado.', 'Ad deleted.'));
      } else {
        toast.error(getText('No pudimos eliminar el comercial.', "We couldn't delete the ad."));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function saveFrequency() {
    setSavingFrequency(true);
    try {
      const value = Math.min(20, Math.max(0, Math.round(adFrequency) || 0));
      setAdFrequency(value);
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adFrequency: value }),
      });
      if (!res.ok) throw new Error('save failed');
      toast.success(getText('Frecuencia guardada.', 'Frequency saved.'));
    } catch {
      toast.error(getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save. Try again."));
    } finally {
      setSavingFrequency(false);
    }
  }

  // Idioma, tema y efecto del board — preferencia del NEGOCIO (nadie interactúa con una TV
  // para cambiarlos), separado de `language` de arriba que es la del visitante viendo este panel.
  async function savePrefs(next: {
    language?: 'es' | 'en';
    boardTheme?: 'Dark' | 'Light';
    transitionEffect?: 'Fade' | 'Slide' | 'Zoom' | 'None';
    boardLayout?: BoardLayoutName;
    boardOrientation?: BoardOrientation;
    /** [] = volver al default (Menú del día + Comerciales). */
    boardPanels?: BoardPanel[];
  }) {
    setSavingPrefs(true);
    try {
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error('save failed');
      toast.success(getText('Guardado.', 'Saved.'));
    } catch {
      toast.error(getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save. Try again."));
    } finally {
      setSavingPrefs(false);
    }
  }

  async function updateAdFit(ad: ScreenAdRow, fit: 'Contain' | 'Cover') {
    setBusyId(ad.id);
    try {
      const res = await fetch(`/api/space/${slug}/screen-ads/${ad.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fit }),
      });
      if (res.ok) {
        const updated = await res.json();
        setAds((prev) => prev.map((a) => (a.id === ad.id ? updated : a)));
        toast.success(getText('Guardado.', 'Saved.'));
      } else {
        toast.error(getText('No se pudo guardar el ajuste.', "Couldn't save the fit."));
      }
    } catch {
      toast.error(getText('No se pudo guardar el ajuste.', "Couldn't save the fit."));
    } finally {
      setBusyId(null);
    }
  }

  async function copyLink(path: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      toast.success(getText('Link copiado.', 'Link copied.'));
    } catch {
      toast.error(getText('No se pudo copiar. Cópialo a mano.', "Couldn't copy. Copy it manually."));
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
          {getText('Tu espacio', 'Your space')}
        </p>
        <h1 className="mt-1 text-2xl font-bold">{getText('Pantalla (Menu Board)', 'Screen (Menu Board)')}</h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'Comerciales o promos que se intercalan con tu menú en la pantalla pública. Ábrela en tu Smart TV: ',
            'Commercials or promos that rotate with your menu on the public screen. Open it on your Smart TV: ',
          )}
          <a href={`/${slug}/board`} target="_blank" rel="noopener" className="text-brand-primary underline">
            maalca.com/{slug}/board
          </a>{' '}
          <button
            type="button"
            onClick={() => copyLink(`/${slug}/board`)}
            className="ml-1 rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 py-0.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary"
          >
            {getText('Copiar link', 'Copy link')}
          </button>
        </p>

        <ModuleIntro
          id="board"
          className="mt-4"
          summary={getText(
            'Tu menú en una TV, con comerciales que se intercalan. Lo configuras aquí y la TV se actualiza sola.',
            'Your menu on a TV, with ads mixed in. You set it up here and the TV updates on its own.',
          )}
          steps={[
            getText('Abre el link de tu pantalla en la Smart TV; usa Copiar link para enviarlo.', 'Open your screen link on the Smart TV; use Copy link to send it.'),
            getText('Elige idioma, tema, efecto y diseño de la pantalla, y cada cuántos slides sale un comercial.', 'Choose the screen language, theme, effect and layout, and how many slides between ads.'),
            getText('Toca + Subir comercial (imagen o video) y pausa o activa cada uno cuando quieras.', 'Tap + Upload ad (image or video) and pause or activate each one whenever you want.'),
            getText('Para más TVs, usa + Agregar en Pantallas adicionales o + Nuevo muro para un muro sincronizado.', 'For more TVs, use + Add in Additional screens or + New wall for a synced wall.'),
          ]}
        />

        {/* Ningún plan incluye pantallas: cada TV se paga aparte. Sin pantalla pagada, el board
            público sale "en pausa"; aquí se contrata la 1.ª (con o sin plan). */}
        {billing && billing.screenAllowance < 1 && (
          <div className="mt-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-300">
              {getText(
                'Tu pantalla está en pausa. Las pantallas se pagan aparte de cualquier plan: contrata la primera para que tu TV muestre tu catálogo.',
                'Your screen is paused. Screens are paid separately from any plan: get the first one so your TV shows your catalog.',
              )}
            </p>
            <div className="mt-3 rounded-xl bg-white dark:bg-neutral-900 p-3">
              <ExtraScreensControl slug={slug} summary={billing} onUpdated={setBilling} compact />
            </div>
          </div>
        )}

        {/* Monitoreo: qué TVs están mostrando cada pantalla y desde cuándo (señal de vida del board). */}
        <div className="mt-6">
          <ScreenDevicesPanel mode="owner" slug={slug} lang={language === 'es' ? 'es' : 'en'} getText={getText} />
        </div>

        {/* Frecuencia de rotación + idioma/tema/efecto — lado a lado en desktop (ambas son
            tarjetas cortas; apiladas dejaban un hueco enorme a la derecha en laptop). */}
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
          <h2 className="text-sm font-semibold">{getText('Frecuencia de comerciales', 'Ad frequency')}</h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
            {getText(
              'Cada cuántos slides de menú aparece un comercial. 0 = nunca (solo menú).',
              'How many menu slides between each ad. 0 = never (menu only).',
            )}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={20}
              value={adFrequency}
              onChange={(e) => setAdFrequency(Number(e.target.value))}
              className="w-20 rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm"
            />
            <button
              onClick={saveFrequency}
              disabled={savingFrequency}
              className="rounded-full bg-brand-primary px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {savingFrequency ? getText('Guardando…', 'Saving…') : getText('Guardar', 'Save')}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
          <h2 className="text-sm font-semibold">{getText('Idioma, tema y efecto de la pantalla', 'Screen language, theme and effect')}</h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
            {getText(
              'Como nadie interactúa con la TV, esto se configura aquí — no cambia con el idioma de este panel.',
              "Since nobody interacts with the TV, this is set here — it doesn't change with this panel's language.",
            )}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Idioma', 'Language')}
              <select
                value={boardLanguage}
                onChange={(e) => {
                  const value = e.target.value as 'es' | 'en';
                  setBoardLanguage(value);
                  savePrefs({ language: value });
                }}
                disabled={savingPrefs}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Tema', 'Theme')}
              <select
                value={boardTheme}
                onChange={(e) => {
                  const value = e.target.value as 'Dark' | 'Light';
                  setBoardTheme(value);
                  savePrefs({ boardTheme: value });
                }}
                disabled={savingPrefs}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
              >
                <option value="Dark">{getText('Oscuro', 'Dark')}</option>
                <option value="Light">{getText('Claro', 'Light')}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
              {getText('Efecto de transición', 'Transition effect')}
              <select
                value={transitionEffect}
                onChange={(e) => {
                  const value = e.target.value as 'Fade' | 'Slide' | 'Zoom' | 'None';
                  setTransitionEffect(value);
                  savePrefs({ transitionEffect: value });
                }}
                disabled={savingPrefs}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
              >
                <option value="Fade">{getText('Desvanecer', 'Fade')}</option>
                <option value="Slide">{getText('Deslizar', 'Slide')}</option>
                <option value="Zoom">{getText('Acercar', 'Zoom')}</option>
                <option value="None">{getText('Ninguno', 'None')}</option>
              </select>
            </label>
          </div>
          <div className="mt-4">
            <LayoutPicker
              value={boardLayout}
              disabled={savingPrefs}
              getText={getText}
              onChange={(layout) => {
                if (!layout) return;
                setBoardLayout(layout);
                savePrefs({ boardLayout: layout });
              }}
            />
            <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
              {getText(
                'Los colores salen de la paleta de tu negocio y el diseño funciona en modo oscuro y claro.',
                "Colors come from your business palette and every layout works in dark and light mode.",
              )}
            </p>
            {boardLayout === 'Panels' && (
              <div className="mt-3">
                <PanelsConfig
                  images={imageOptions}
                  orientation={boardOrientation}
                  panels={boardPanels}
                  categories={categories}
                  disabled={savingPrefs}
                  getText={getText}
                  onChange={({ orientation, panels }) => {
                    const o = orientation ?? 'Landscape';
                    setBoardOrientation(o);
                    setBoardPanels(panels);
                    savePrefs({ boardOrientation: o, boardPanels: panels ?? [] });
                  }}
                />
              </div>
            )}
          </div>
        </div>
        </div>

        {/* Menú del día — lo usa el flyer "Menú del día" del diseño Flyers verticales. Solo negocios con
            platos (restaurantes); los precios se enlazan a esos platos. */}
        {(products.length > 0 || initialDailyMenu) && (
          <div className="mt-4">
            <DailyMenuEditor slug={slug} initialMenu={initialDailyMenu} products={products} getText={getText} />
          </div>
        )}

        {/* Pantallas adicionales — Fase 9 Etapa B */}
        <div className="mt-4 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">
                {getText('Pantallas adicionales', 'Additional screens')}
                {billing && (
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${billing.screensUsed >= billing.screenAllowance
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                    : 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
                    {billing.screensUsed}/{billing.screenAllowance}
                  </span>
                )}
              </h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                {getText(
                  'Más TVs con su propia configuración (ej. solo comerciales, o en inglés). Lo que no cambies aquí hereda lo del negocio, arriba.',
                  'More TVs with their own settings (e.g. ads-only, or in English). Anything you leave unset here inherits the business default above.',
                )}
              </p>
            </div>
            <button
              onClick={() => setAddingScreen((v) => !v)}
              className="shrink-0 rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary"
            >
              {addingScreen ? getText('Cancelar', 'Cancel') : getText('+ Agregar', '+ Add')}
            </button>
          </div>

          {screenLimit && (
            <ScreenLimitNotice
              slug={slug}
              details={screenLimit}
              summary={billing}
              onSummary={(s) => {
                setBilling(s);
                toast.success(getText('Listo: tu plan ya tiene más pantallas.', 'Done: your plan now has more screens.'));
              }}
              onClose={() => setScreenLimit(null)}
            />
          )}

          {addingScreen && (
            <div className="mt-3 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newScreenName}
                onChange={(e) => setNewScreenName(e.target.value)}
                placeholder={getText('Nombre (ej. Pantalla cocina)', 'Name (e.g. Kitchen screen)')}
                className="flex-1 rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm"
              />
              <button
                onClick={createScreen}
                disabled={creatingScreen || !newScreenName.trim()}
                className="rounded-full bg-brand-primary px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                {creatingScreen ? getText('Creando…', 'Creating…') : getText('Crear', 'Create')}
              </button>
            </div>
            <LayoutPicker value={newScreenLayout} allowInherit getText={getText} onChange={setNewScreenLayout} />
            </div>
          )}

          {screens.length === 0 ? (
            <p className="mt-4 text-xs text-gray-400 dark:text-neutral-500">
              {getText('Todavía no tienes pantallas adicionales.', "You don't have additional screens yet.")}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {screens.map((screen, screenIndex) => (
                <div key={screen.id} className="rounded-xl border border-gray-200/70 dark:border-neutral-800 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {screen.name}
                        {screen.wallId && (
                          <span className="ml-2 rounded-full bg-brand-primary/10 px-2 py-0.5 align-middle text-xs font-semibold text-brand-primary">
                            {getText('En muro', 'In wall')}
                          </span>
                        )}
                      </p>
                      <a
                        href={`/${slug}/board/${screen.id}`}
                        target="_blank"
                        rel="noopener"
                        className="text-xs text-brand-primary underline truncate block"
                      >
                        maalca.com/{slug}/board/{screen.id}
                      </a>
                    </div>
                    <div className="flex max-w-full flex-wrap gap-2">
                      <button
                        onClick={() => moveScreen(screenIndex, -1)}
                        disabled={screenIndex === 0}
                        aria-label={getText('Subir', 'Move up')}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => moveScreen(screenIndex, 1)}
                        disabled={screenIndex === screens.length - 1}
                        aria-label={getText('Bajar', 'Move down')}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        onClick={() => copyLink(`/${slug}/board/${screen.id}`)}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary"
                      >
                        {getText('Copiar link', 'Copy link')}
                      </button>
                      <button
                        onClick={() => setEditingScreenId((id) => (id === screen.id ? null : screen.id))}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary"
                      >
                        {editingScreenId === screen.id ? getText('Cerrar', 'Close') : getText('Editar', 'Edit')}
                      </button>
                      <button
                        onClick={() => deleteScreen(screen.id, screen.name)}
                        disabled={screenBusyId === screen.id || !!screen.wallId}
                        title={screen.wallId ? getText('Es parte de un muro: achica o elimina el muro abajo.', 'Part of a wall: shrink or delete the wall below.') : undefined}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-500 hover:border-red-400 hover:text-red-500 disabled:opacity-50"
                      >
                        {getText('Eliminar', 'Delete')}
                      </button>
                    </div>
                  </div>

                  {editingScreenId === screen.id && (
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-gray-100 dark:border-neutral-800 pt-3">
                      <label className="col-span-full flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Nombre de la pantalla', 'Screen name')}
                        <input
                          key={`${screen.id}-${screen.name}`}
                          defaultValue={screen.name}
                          maxLength={60}
                          disabled={screenBusyId === screen.id}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v && v !== screen.name) updateScreen(screen, { name: v });
                            else e.target.value = screen.name;
                          }}
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
                        />
                      </label>
                      <div className="col-span-full">
                        <ScreenPreview src={`/${slug}/board/${screen.id}`} version={previewVersion} getText={getText} />
                      </div>
                      <div className="col-span-full">
                        <LayoutPicker
                          value={screen.layout}
                          allowInherit
                          disabled={screenBusyId === screen.id}
                          getText={getText}
                          onChange={(layout) => updateScreen(screen, { layout })}
                        />
                        {(screen.layout ?? boardLayout) === 'Panels' && (
                          <div className="mt-3">
                            <PanelsConfig
                              images={imageOptions}
                              allowInherit
                              orientation={screen.orientation ?? null}
                              panels={screen.panels ?? null}
                              categories={categories}
                              disabled={screenBusyId === screen.id}
                              getText={getText}
                              onChange={({ orientation, panels }) => updateScreen(screen, { orientation, panels })}
                            />
                          </div>
                        )}
                      </div>
                      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Idioma', 'Language')}
                        <select
                          value={screen.language ?? ''}
                          disabled={screenBusyId === screen.id}
                          onChange={(e) => updateScreen(screen, { language: e.target.value || null })}
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
                        >
                          <option value="">{getText('Heredar del negocio', 'Inherit from business')}</option>
                          <option value="es">Español</option>
                          <option value="en">English</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Tema', 'Theme')}
                        <select
                          value={screen.boardTheme ?? ''}
                          disabled={screenBusyId === screen.id}
                          onChange={(e) => updateScreen(screen, { boardTheme: e.target.value || null })}
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
                        >
                          <option value="">{getText('Heredar del negocio', 'Inherit from business')}</option>
                          <option value="Dark">{getText('Oscuro', 'Dark')}</option>
                          <option value="Light">{getText('Claro', 'Light')}</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Frecuencia de comerciales', 'Ad frequency')}
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={screen.adFrequency ?? ''}
                          disabled={screenBusyId === screen.id}
                          placeholder={getText('Heredar', 'Inherit')}
                          onChange={(e) =>
                            updateScreen(screen, { adFrequency: e.target.value === '' ? null : Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Efecto de transición', 'Transition effect')}
                        <select
                          value={screen.transitionEffect ?? ''}
                          disabled={screenBusyId === screen.id}
                          onChange={(e) => updateScreen(screen, { transitionEffect: e.target.value || null })}
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
                        >
                          <option value="">{getText('Heredar del negocio', 'Inherit from business')}</option>
                          <option value="Fade">{getText('Desvanecer', 'Fade')}</option>
                          <option value="Slide">{getText('Deslizar', 'Slide')}</option>
                          <option value="Zoom">{getText('Acercar', 'Zoom')}</option>
                          <option value="None">{getText('Ninguno', 'None')}</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText('Modo de contenido', 'Content mode')}
                        <select
                          value={screen.contentMode}
                          disabled={screenBusyId === screen.id}
                          onChange={(e) => updateScreen(screen, { contentMode: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-1.5 text-sm text-gray-900 dark:text-white"
                        >
                          <option value="Menu">{getText('Menú normal', 'Normal menu')}</option>
                          <option value="AdsOnly">{getText('Solo comerciales', 'Ads only')}</option>
                          <option value="FeaturedOnly">{getText('Solo destacados', 'Featured only')}</option>
                        </select>
                      </label>

                      {screen.contentMode !== 'AdsOnly' && categories.length > 0 && (
                        <div className="col-span-2 sm:col-span-3 flex flex-col gap-1.5 text-xs font-medium text-gray-500 dark:text-neutral-400">
                          {getText('Categorías (vacío = todas)', 'Categories (empty = all)')}
                          <div className="flex flex-wrap gap-2">
                            {categories.map((category) => {
                              const selected = (screen.categoryFilter ?? '')
                                .split(',').map((c) => c.trim()).filter(Boolean)
                                .includes(category);
                              return (
                                <button
                                  key={category}
                                  type="button"
                                  disabled={screenBusyId === screen.id}
                                  onClick={() => toggleScreenCategory(screen, category)}
                                  className={`rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-50 ${
                                    selected
                                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                      : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-brand-primary'
                                  }`}
                                >
                                  {category}
                                </button>
                              );
                            })}
                            {/* Categorías guardadas que ya no existen en el catálogo (renombradas o borradas):
                                siguen filtrando pero eran invisibles. Se muestran en rojo para poder quitarlas. */}
                            {(screen.categoryFilter ?? '')
                              .split(',').map((c) => c.trim()).filter(Boolean)
                              .filter((c) => !categories.some((k) => k.toLowerCase() === c.toLowerCase()))
                              .map((stale) => (
                                <button
                                  key={`stale-${stale}`}
                                  type="button"
                                  disabled={screenBusyId === screen.id}
                                  onClick={() => toggleScreenCategory(screen, stale)}
                                  title={getText('Esta categoría ya no existe en tu menú. Toca para quitarla.', 'This category no longer exists in your menu. Tap to remove it.')}
                                  className="rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-medium text-red-600 disabled:opacity-50 dark:border-red-800 dark:bg-red-950 dark:text-red-300"
                                >
                                  ⚠ {stale} ✕
                                </button>
                              ))}
                          </div>
                        </div>
                      )}

                      {ads.length > 0 && (
                        <div className="col-span-2 sm:col-span-3 flex flex-col gap-1.5 text-xs font-medium text-gray-500 dark:text-neutral-400">
                          {getText('Comerciales en esta pantalla (vacío = ninguno)', 'Ads on this screen (empty = none)')}
                          <div className="flex flex-wrap gap-2">
                            {ads.map((ad, adIdx) => {
                              const selected = (screen.adIds ?? ads.map((a) => a.id)).includes(ad.id);
                              // Número + miniatura: con varios comerciales "Video · 8s" no distinguía cuál era cuál.
                              const label = `#${adIdx + 1} · ${ad.mediaType === 'Video' ? getText('Video', 'Video') : getText('Imagen', 'Image')}`;
                              return (
                                <button
                                  key={ad.id}
                                  type="button"
                                  disabled={screenBusyId === screen.id}
                                  onClick={() => toggleScreenAd(screen, ad.id)}
                                  className={`flex items-center gap-2 rounded-xl border py-1 pl-1 pr-3 text-xs font-medium transition disabled:opacity-50 ${
                                    selected
                                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                      : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-brand-primary'
                                  }`}
                                >
                                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-gray-100 dark:bg-neutral-800">
                                    {ad.mediaType === 'Video' ? (
                                      <video src={ad.mediaUrl} preload="metadata" muted className="h-full w-full object-cover" />
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img src={ad.mediaUrl} alt="" className="h-full w-full object-cover" />
                                    )}
                                  </span>
                                  {selected ? '✓ ' : ''}{label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Muros de pantallas sincronizadas */}
        <WallsSection
          slug={slug}
          initialWalls={initialWalls}
          screens={screens}
          getText={getText}
          onScreensChanged={reloadScreens}
          onScreenLimit={showScreenLimit}
          toast={toast}
        />

        {/* Subir comercial */}
        <div className="mt-4 rounded-2xl border border-dashed border-gray-300 dark:border-neutral-700 p-5 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            className="hidden"
            id="ad-upload"
            onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
          />
          <label
            htmlFor="ad-upload"
            className="cursor-pointer text-sm font-medium text-brand-primary hover:underline"
          >
            {uploading
              ? getText('Subiendo…', 'Uploading…')
              : getText('+ Subir comercial (imagen o video)', '+ Upload ad (image or video)')}
          </label>
          {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
        </div>

        {/* Lista de comerciales */}
        {ads.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-gray-300 dark:border-neutral-700 p-10 text-center">
            <p className="text-sm text-gray-500 dark:text-neutral-400">
              {getText('Todavía no hay comerciales.', 'No ads yet.')}
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {ads.map((ad, adIdx) => (
              <div
                key={ad.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-neutral-800">
                  {ad.mediaType === 'Video' ? (
                    <video src={ad.mediaUrl} className="h-full w-full object-contain" muted />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ad.mediaUrl} alt="" className="h-full w-full object-contain" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    #{adIdx + 1} · {ad.mediaType === 'Video' ? getText('Video', 'Video') : getText('Imagen', 'Image')} ·{' '}
                    {ad.mediaType === 'Video'
                      ? getText('se reproduce completo (máx. 60 s)', 'plays in full (max 60 s)')
                      : `${ad.durationSeconds}s`}
                  </p>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      ad.active
                        ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                        : 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400'
                    }`}
                  >
                    {ad.active ? getText('Activo', 'Active') : getText('Inactivo', 'Inactive')}
                  </span>
                </div>
                {/* Antes esto era flex-col (label arriba, select abajo) mientras el resto de la
                    fila era items-center de una línea — la fila quedaba dispareja. Un solo
                    renglón acá + quitar el self-end de los botones abajo alinea todo a la
                    misma línea media. */}
                <label className="flex shrink-0 items-center gap-2 text-xs font-medium text-gray-500 dark:text-neutral-400">
                  {getText('Ajuste', 'Fit')}
                  <select
                    value={ad.fit}
                    disabled={busyId === ad.id}
                    onChange={(e) => updateAdFit(ad, e.target.value as 'Contain' | 'Cover')}
                    className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs text-gray-900 dark:text-white"
                  >
                    <option value="Contain">{getText('Ajustar (sin recortar)', 'Fit (no crop)')}</option>
                    <option value="Cover">{getText('Llenar (recorta)', 'Fill (crops)')}</option>
                  </select>
                </label>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => toggleActive(ad)}
                    disabled={busyId === ad.id}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:border-brand-primary hover:text-brand-primary disabled:opacity-50"
                  >
                    {ad.active ? getText('Pausar', 'Pause') : getText('Activar', 'Activate')}
                  </button>
                  <button
                    onClick={() => deleteAd(ad.id)}
                    disabled={busyId === ad.id}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-500 hover:border-red-400 hover:text-red-500 disabled:opacity-50"
                  >
                    {getText('Eliminar', 'Delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
    </div>
  );
}
