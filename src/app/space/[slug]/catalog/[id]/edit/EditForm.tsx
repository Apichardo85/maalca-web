'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Flame, Sprout, Star, WheatOff } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';
import { PlanLimitNotice } from '@/components/space/PlanLimitNotice';
import { TrialExpiredNotice } from '@/components/space/TrialExpiredNotice';
import { ImageGalleryEditor } from '@/components/space/catalog/ImageGalleryEditor';
import { MealPeriodEditor } from '@/components/space/catalog/MealPeriodEditor';
import { WeekDayEditor } from '@/components/space/catalog/WeekDayEditor';
import { RecipeEditor, type RecipeLine, type RecipeInventoryOption } from '@/components/space/catalog/RecipeEditor';
import { RetailAttributesEditor, retailFormFrom, retailPayload } from '@/components/space/catalog/RetailAttributesEditor';
import { ProductDocumentsEditor } from '@/components/space/catalog/ProductDocumentsEditor';
import type { MealPeriod, WeekDay } from '@/lib/types';
import type { RetailAttributes } from '@/lib/commerce';
import { parseApiError } from '@/lib/api-errors';
import { hasAppointments } from '@/lib/appointment-capable';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { normalizeBaseLanguage, translationTag } from '@/lib/catalog-language';

interface Item {
  id: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  category: string | null;
  price: number | null;
  compareAtPrice?: number | null;
  trackStock?: boolean;
  stock?: number | null;
  retail?: RetailAttributes | null;
  is_demo: boolean;
  active: boolean;
  /** IsPubliclyVisible: sale o no en la página pública y las pantallas. null = el API no lo informa. */
  visible?: boolean | null;
  imageUrl?: string | null;
  images: string[];
  periods: MealPeriod[];
  weekDays: WeekDay[];
  flags: string[];
  featured: boolean;
  popular: boolean;
  durationMinutes: number | null;
  modality?: 'InPerson' | 'Virtual' | 'Both';
}

interface Props {
  slug: string;
  item: Item;
  /** Gates the Restaurant-only fields (periods/weekDays/flags/featured/popular). */
  businessType: string | null;
  /** Idioma principal del negocio (Affiliate.Language): define en qué idioma está la traducción. */
  businessLanguage?: string | null;
  /** Where "Volver" should go back to — set via ?from= by the link that got us here. */
  from?: string;
  /** Inventory items available to link as ingredients — only populated for Restaurant. */
  inventoryItems?: RecipeInventoryOption[];
  /** Receta ya guardada para este plato — solo Restaurante. */
  initialRecipe?: RecipeLine[];
  /** Grupos de modificadores del afiliado (ej. "Guarnición") disponibles para asignar a este
   *  plato — creados desde /space/{slug}/modifiers. Solo Restaurante. */
  availableModifierGroups?: { id: string; name: string }[];
  /** IDs de los grupos ya asignados a este plato. */
  initialModifierGroupIds?: string[];
  /** El negocio tiene el módulo Envíos activo: solo entonces se piden peso y medidas. */
  shippingEnabled?: boolean;
}

const FLAG_OPTIONS = [
  ['vegetarian', { es: 'Vegetariano', en: 'Vegetarian', icon: Sprout }],
  ['spicy', { es: 'Picante', en: 'Spicy', icon: Flame }],
  ['glutenFree', { es: 'Sin gluten', en: 'Gluten-free', icon: WheatOff }],
] as const;

/** businessType comes straight from the backend's PascalCase enum (e.g. "Restaurant") —
 *  matches the isRestaurant check below. Falls back to a neutral placeholder for
 *  business types without a specific example yet (Creator/Publisher/Professional). */
const NAME_PLACEHOLDERS: Record<string, { es: string; en: string }> = {
  Restaurant: { es: 'Ej. Mofongo con camarones', en: 'E.g. Shrimp mofongo' },
  Barber: { es: 'Ej. Corte de cabello', en: 'E.g. Haircut' },
  Service: { es: 'Ej. Consulta inicial', en: 'E.g. Initial consultation' },
  Retail: { es: 'Ej. Aretes de plata 925', en: 'E.g. 925 silver earrings' },
};
const DEFAULT_NAME_PLACEHOLDER = { es: 'Ej. Nombre del item', en: 'E.g. Item name' };

export default function EditForm({
  slug,
  item,
  businessType,
  businessLanguage,
  from,
  inventoryItems = [],
  initialRecipe = [],
  availableModifierGroups = [],
  initialModifierGroupIds = [],
  shippingEnabled = false,
}: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const baseLanguage = normalizeBaseLanguage(businessLanguage);
  const router = useRouter();
  const isRestaurant = businessType === 'Restaurant';
  const isBarberOrService = businessType === 'Barber' || businessType === 'Service';
  const isCommunity = businessType === 'Community';
  const isRetail = businessType === 'Retail';
  // Modalidad para todo tipo con agenda de citas, no solo 'Service' — mismo criterio que
  // NewItemForm y Configuración. Ver lib/appointment-capable.ts.
  const showModality = hasAppointments(businessType);
  const namePlaceholderPair = (businessType && NAME_PLACEHOLDERS[businessType]) || DEFAULT_NAME_PLACEHOLDER;
  const namePlaceholder = getText(namePlaceholderPair.es, namePlaceholderPair.en);
  const backHref = from === 'catalog' ? `/space/${slug}/catalog` : `/space/${slug}`;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const [planLimitReached, setPlanLimitReached] = useState(false);
  const [trialExpired, setTrialExpired] = useState(false);
  // Legacy items may only have imageUrl (no gallery yet) — seed the gallery from it so
  // the existing photo isn't lost when the item is next saved.
  const [images, setImages] = useState<string[]>(
    item.images.length > 0 ? item.images : (item.imageUrl ? [item.imageUrl] : []),
  );

  const [form, setForm] = useState({
    name:          item.name,
    nameEn:        item.nameEn ?? '',
    description:   item.description ?? '',
    descriptionEn: item.descriptionEn ?? '',
    category:      item.category ?? '',
    price:         item.price != null ? String(item.price) : '',
  });

  const [compareAtPrice, setCompareAtPrice] = useState(item.compareAtPrice != null ? String(item.compareAtPrice) : '');
  const [trackStock, setTrackStock] = useState(item.trackStock ?? false);
  const [retail, setRetail] = useState(() => retailFormFrom(item.retail));
  const [stock, setStock] = useState(item.stock != null ? String(item.stock) : '');
  const [periods, setPeriods] = useState<MealPeriod[]>(item.periods);
  const [weekDays, setWeekDays] = useState<WeekDay[]>(item.weekDays);
  const [flags, setFlags] = useState({
    vegetarian: item.flags.includes('vegetarian'),
    spicy:      item.flags.includes('spicy'),
    glutenFree: item.flags.includes('glutenFree'),
  });
  const [featured, setFeatured] = useState(item.featured);
  const [popular, setPopular] = useState(item.popular);
  const [visible, setVisible] = useState<boolean | null>(item.visible ?? null);
  const [durationMinutes, setDurationMinutes] = useState(
    item.durationMinutes != null ? String(item.durationMinutes) : '',
  );
  const [modality, setModality] = useState<'InPerson' | 'Virtual' | 'Both'>(item.modality ?? 'InPerson');
  const [recipe, setRecipe] = useState<RecipeLine[]>(initialRecipe);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const [modifierGroupIds, setModifierGroupIds] = useState<string[]>(initialModifierGroupIds);
  const [modifierGroupsError, setModifierGroupsError] = useState<string | null>(null);

  function toggleModifierGroup(id: string) {
    setModifierGroupIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const set = (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPlanLimitReached(false);
    setTrialExpired(false);
    startTransition(async () => {
      const body: Record<string, unknown> = {
        ...form,
        price: form.price === '' ? null : Number(form.price),
        images,
      };
      if (visible !== null) body.isPubliclyVisible = visible;
      // 0 = quitar la oferta (el API trata null como "no tocar").
      if (isRetail || isRestaurant) body.compareAtPrice = compareAtPrice === '' ? 0 : Number(compareAtPrice);
      if (isRetail) {
        body.trackStock = trackStock;
        body.retail = retailPayload(retail);
        body.featured = featured;
        body.popular = popular;
        if (trackStock) body.stock = stock === '' ? 0 : Math.max(0, Math.floor(Number(stock)));
      }
      if (isRestaurant) {
        body.periods = periods;
        body.weekDays = weekDays;
        body.flags = Object.entries(flags).filter(([, v]) => v).map(([k]) => k);
        body.featured = featured;
        body.popular = popular;
      }
      if (isBarberOrService) {
        // 0 = sentinel de "vaciar" para el backend (ver CatalogCrudService.PatchServiceAsync) —
        // un int? null aquí sería indistinguible de "el campo no vino en el request" y el
        // backend lo ignoraría, dejando el valor anterior sin cambios.
        body.durationMinutes = durationMinutes ? Number(durationMinutes) : 0;
      }
      if (showModality) {
        body.modality = modality;
      }

      const res = await fetch(`/api/space/${slug}/catalog/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        if (isRestaurant) {
          const recipeRes = await fetch(`/api/space/${slug}/catalog/${item.id}/ingredients`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: recipe.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: l.quantity })) }),
          });
          if (!recipeRes.ok) {
            const data = await recipeRes.json().catch(() => ({}));
            const parsed = parseApiError(data, getText('No pudimos guardar la receta.', "We couldn't save the recipe."));
            setRecipeError(parsed.message);
            toast.error(parsed.message);
            return;
          }

          const modifierGroupsRes = await fetch(`/api/space/${slug}/catalog/${item.id}/modifier-groups`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ modifierGroupIds }),
          });
          if (!modifierGroupsRes.ok) {
            const data = await modifierGroupsRes.json().catch(() => ({}));
            const parsed = parseApiError(data, getText('No pudimos guardar los modificadores.', "We couldn't save the modifiers."));
            setModifierGroupsError(parsed.message);
            toast.error(parsed.message);
            return;
          }
        }
        toast.success(getText('Cambios guardados.', 'Changes saved.'));
        // TODO (backlog, 2026-09-25): tras guardar OK (POST/PUT 201/200), este router.push
        // de vuelta al catalogo a veces dispara un fetch RSC que devuelve 503 transitorio
        // (visto en produccion: cold-start del contenedor en Vercel/Railway justo despues del
        // deploy/scale-up). El guardado en si NO se pierde -- el POST ya completo con 201/200
        // antes de este push -- pero la lista puede no reflejar el item nuevo hasta un reload
        // manual. Pendiente: reintento automatico del RSC fetch, o un toast que diga "guardado,
        // actualiza la lista" cuando el push falla, en vez de fallar silenciosamente.
        router.push(`/space/${slug}/catalog`);
      } else {
        const data = await res.json().catch(() => ({}));
        const parsed = parseApiError(data, getText('Algo salió mal', 'Something went wrong'));
        setPlanLimitReached(parsed.isPlanLimit);
        setTrialExpired(parsed.isTrialExpired);
        setError(parsed.message);
        toast.error(parsed.message);
      }
    });
  };

  const deleteItem = () => {
    const confirmed = window.confirm(
      getText(`¿Eliminar "${item.name}"? Esta acción no se puede deshacer.`, `Delete "${item.name}"? This can't be undone.`),
    );
    if (!confirmed) return;
    startTransition(async () => {
      const res = await fetch(`/api/space/${slug}/catalog/${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        router.push(`/space/${slug}/catalog`);
      } else {
        const data = await res.json().catch(() => ({}));
        const parsed = parseApiError(data, getText('No pudimos eliminar el item.', "We couldn't delete the item."));
        setError(parsed.message);
        toast.error(parsed.message);
      }
    });
  };

  const busy = pending;

  return (
    <main className="min-h-screen bg-neutral-50 dark:bg-neutral-950 py-12 px-4">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {getText('Volver', 'Back')}
          </Link>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
            {getText('Editar item', 'Edit item')}
            {item.is_demo && (
              <span className="ml-2 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                Demo
              </span>
            )}
          </h1>
        </div>

        {item.is_demo && (
          <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            {getText(
              'Este es un item de ejemplo. Al guardarlo se marcará como tuyo y saldrá del banner de demos.',
              'This is a sample item. Saving it will mark it as yours and remove it from the demo banner.',
            )}
          </div>
        )}

        <form onSubmit={save} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 shadow-sm space-y-5">

          <ImageGalleryEditor slug={slug} itemId={item.id} images={images} onChange={setImages} onError={setError} />

          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">{getText('Nombre *', 'Name *')}</label>
            <input
              type="text"
              value={form.name}
              onChange={set('name')}
              required
              maxLength={80}
              placeholder={namePlaceholder}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              {getText('Nombre', 'Name')} <span className="text-neutral-400">({translationTag(baseLanguage)})</span>
            </label>
            <input
              type="text"
              value={form.nameEn}
              onChange={set('nameEn')}
              maxLength={80}
              placeholder={baseLanguage === 'en' ? getText('Opcional — lo ven los visitantes con español seleccionado', 'Optional — shown to visitors with Spanish selected') : getText('Opcional — lo ven los visitantes con inglés seleccionado', 'Optional — shown to visitors with English selected')}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">{getText('Descripción', 'Description')}</label>
            <textarea
              value={form.description}
              onChange={set('description')}
              rows={3}
              maxLength={200}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              {getText('Descripción', 'Description')} <span className="text-neutral-400">({translationTag(baseLanguage)})</span>
            </label>
            <textarea
              value={form.descriptionEn}
              onChange={set('descriptionEn')}
              rows={3}
              maxLength={200}
              placeholder={baseLanguage === 'en' ? getText('Opcional — lo ven los visitantes con español seleccionado', 'Optional — shown to visitors with Spanish selected') : getText('Opcional — lo ven los visitantes con inglés seleccionado', 'Optional — shown to visitors with English selected')}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">{getText('Categoría', 'Category')}</label>
              <input
                type="text"
                value={form.category}
                onChange={set('category')}
                maxLength={40}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                {isCommunity ? getText('Meta (opcional)', 'Goal (optional)') : getText('Precio ($)', 'Price ($)')}
              </label>
              <input
                type="number"
                value={form.price}
                onChange={set('price')}
                min="0"
                step="0.01"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          {visible !== null && (
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
                <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
                {getText('Mostrar en mi página pública', 'Show on my public page')}
              </label>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {visible
                  ? getText('Sale en tu página y en tus pantallas mientras esté activo.', 'Shown on your page and screens while active.')
                  : getText('Oculto: sigue en tu catálogo, pero tus clientes no lo ven.', 'Hidden: it stays in your catalog, but customers don’t see it.')}
              </p>
            </div>
          )}

          {(isRetail || isRestaurant) && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                {getText('Precio anterior (opcional)', 'Previous price (optional)')}
              </label>
              <input
                type="number"
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                min="0"
                step="0.01"
                placeholder="0.00"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {getText(
                  isRestaurant
                    ? 'Si es mayor que el precio, tu menú lo muestra tachado como oferta. Déjalo vacío para quitar la oferta.'
                    : 'Si es mayor que el precio, tu tienda lo muestra tachado como oferta. Déjalo vacío para quitar la oferta.',
                  isRestaurant
                    ? 'If higher than the price, your menu shows it crossed out as a deal. Leave empty to remove the deal.'
                    : 'If higher than the price, your store shows it crossed out as a deal. Leave empty to remove the deal.',
                )}
              </p>
            </div>
          )}

          {isRetail && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                  <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
                  <Star className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {getText('Destacado (sale primero)', 'Featured (shown first)')}
                </label>
                <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                  <input type="checkbox" checked={popular} onChange={(e) => setPopular(e.target.checked)} />
                  <Flame className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {getText('Popular', 'Popular')}
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
                <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} />
                {getText('Controlar inventario de este producto', 'Track inventory for this product')}
              </label>
              {trackStock && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {getText('Cantidad disponible', 'Quantity available')}
                  </label>
                  <input
                    type="number"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    min="0"
                    step="1"
                    placeholder="0"
                    className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {getText(
                      'Tu tienda mostrará "Agotado" en 0 y no dejará pedir más de lo disponible.',
                      'Your store shows "Sold out" at 0 and will not accept more than is available.',
                    )}
                  </p>
                </div>
              )}
            </div>
          )}

          {isRetail && <RetailAttributesEditor value={retail} onChange={setRetail} getText={getText} shippingEnabled={shippingEnabled} />}
          {isRetail && <ProductDocumentsEditor slug={slug} itemId={item.id} getText={getText} />}

          {isBarberOrService && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">{getText('Duración (minutos)', 'Duration (minutes)')}</label>
              {/* min="5" y no "1": con step="5" el navegador cuenta los valores válidos desde el mínimo,
                  así que min="1" dejaba solo 1, 6, 11 … 26, 31 y rechazaba 30, 45, 60 y 90 — ninguna
                  duración normal se podía guardar. */}
              <input
                type="number"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                min="5"
                step="5"
                placeholder={getText('Ej. 30', 'E.g. 30')}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-neutral-400">
                {getText(
                  'Déjalo vacío y guarda para quitar la duración de la página pública y los canales.',
                  'Leave it empty and save to remove the duration from the public page and channels.',
                )}
              </p>
            </div>
          )}

          {showModality && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">{getText('Modalidad', 'Modality')}</label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as 'InPerson' | 'Virtual' | 'Both')}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              >
                <option value="InPerson">{getText('Presencial', 'In person')}</option>
                <option value="Virtual">{getText('Virtual (videollamada)', 'Virtual (video call)')}</option>
                <option value="Both">{getText('Ambas — el cliente elige', 'Both — client chooses')}</option>
              </select>
              {modality !== 'InPerson' && (
                <p className="mt-2 text-xs text-neutral-400">
                  {getText(
                    'Configura tu link de reuniones en Configuración para que las citas virtuales lo incluyan.',
                    'Set your meeting link in Settings so virtual bookings include it.',
                  )}
                </p>
              )}
            </div>
          )}

          {isRestaurant && (
            <div className="space-y-5 border-t border-neutral-100 dark:border-neutral-800 pt-5">
              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  {getText('Se sirve en', 'Served during')}
                </label>
                <MealPeriodEditor value={periods} onChange={setPeriods} />
                <p className="mt-2 text-xs text-neutral-400">
                  {getText('Deja vacío para que esté disponible todo el día.', 'Leave empty to make it available all day.')}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  {getText('Días disponibles', 'Available days')}
                </label>
                <WeekDayEditor value={weekDays} onChange={setWeekDays} compact />
                <p className="mt-2 text-xs text-neutral-400">
                  {getText('Deja vacío para disponibilidad toda la semana.', 'Leave empty for availability all week.')}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  {getText('Etiquetas', 'Tags')}
                </label>
                <div className="flex flex-wrap gap-4">
                  {FLAG_OPTIONS.map(([key, { es, en, icon: Icon }]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={flags[key]}
                        onChange={(e) => setFlags((f) => ({ ...f, [key]: e.target.checked }))}
                        className="h-4 w-4 rounded border-neutral-300 dark:border-neutral-600"
                      />
                      <span className="inline-flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300"><Icon className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{getText(es, en)}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 dark:border-neutral-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300">{getText('Destacado', 'Featured')}<Star className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={popular}
                    onChange={(e) => setPopular(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 dark:border-neutral-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300">{getText('Popular', 'Popular')}<Flame className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></span>
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  {getText('Receta (Inventario)', 'Recipe (Inventory)')}
                </label>
                <RecipeEditor inventoryOptions={inventoryItems} value={recipe} onChange={setRecipe} />
                <p className="mt-2 text-xs text-neutral-400">
                  {getText(
                    'Ligar ingredientes aquí hace que vender este plato descuente el stock real de Inventario.',
                    'Linking ingredients here makes selling this dish decrement real Inventory stock.',
                  )}
                </p>
                {recipeError && (
                  <p className="mt-2 rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-700 dark:text-red-400">{recipeError}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  {getText('Guarniciones / modificadores', 'Sides / modifiers')}
                </label>
                {availableModifierGroups.length === 0 ? (
                  <p className="text-xs text-neutral-400">
                    {getText(
                      'No tienes grupos todavía — créalos en Guarniciones para poder agregarlos aquí.',
                      "You don't have any groups yet — create them in Modifiers to attach them here.",
                    )}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-4">
                    {availableModifierGroups.map((g) => (
                      <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={modifierGroupIds.includes(g.id)}
                          onChange={() => toggleModifierGroup(g.id)}
                          className="h-4 w-4 rounded border-neutral-300 dark:border-neutral-600"
                        />
                        <span className="text-sm text-neutral-700 dark:text-neutral-300">{g.name}</span>
                      </label>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-xs text-neutral-400">
                  {getText(
                    'El cliente elegirá entre estas opciones al pedir este plato, con su precio real.',
                    "The customer will pick from these options when ordering this dish, at its real price.",
                  )}
                </p>
                {modifierGroupsError && (
                  <p className="mt-2 rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-700 dark:text-red-400">{modifierGroupsError}</p>
                )}
              </div>
            </div>
          )}

          {planLimitReached ? (
            <PlanLimitNotice slug={slug} />
          ) : trialExpired ? (
            <TrialExpiredNotice slug={slug} />
          ) : error ? (
            <p className="rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-700 dark:text-red-400">{error}</p>
          ) : null}

          <button
            type="submit"
            disabled={!form.name.trim() || busy}
            className={buttonClasses('primary', 'md', 'w-full')}
          >
            {pending ? getText('Guardando...', 'Saving...') : getText('Guardar cambios', 'Save changes')}
          </button>
        </form>

        <button
          onClick={deleteItem}
          disabled={busy}
          className={buttonClasses('danger-outline', 'md', 'mt-3 w-full')}
        >
          {getText('Eliminar item', 'Delete item')}
        </button>
      </div>
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
    </main>
  );
}
