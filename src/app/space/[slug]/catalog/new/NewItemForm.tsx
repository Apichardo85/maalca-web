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
import type { MealPeriod, WeekDay } from '@/lib/types';
import { parseApiError } from '@/lib/api-errors';
import { hasAppointments } from '@/lib/appointment-capable';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { catalogExamples } from '@/lib/catalog-examples';
import { PendingDocumentsPicker, uploadPendingDocuments, type PendingDocument } from '@/components/space/catalog/ProductDocumentsEditor';
import { normalizeBaseLanguage, translationTag } from '@/lib/catalog-language';

interface Props {
  slug: string;
  /** Gates the Restaurant-only fields (periods/weekDays/flags/featured/popular). */
  businessType: string | null;
  /** Plantilla de tienda (Retail): "boutique" | "marketplace". Elige los ejemplos de los campos. */
  storeLayout?: string | null;
  /** Categorías que el negocio ya usa: se sugieren en el campo Categoría. */
  categories?: string[];
  /** Idioma principal del negocio (Affiliate.Language): define en qué idioma está la traducción. */
  businessLanguage?: string | null;
  /** Where "Volver" should go back to — set via ?from= by the link that got us here. */
  from?: string;
  /** Inventory items available to link as ingredients — only populated for Restaurant. */
  inventoryItems?: RecipeInventoryOption[];
  /** El negocio tiene el módulo Envíos activo: solo entonces se piden peso y medidas. */
  shippingEnabled?: boolean;
}

const FLAG_OPTIONS = [
  ['vegetarian', { es: 'Vegetariano', en: 'Vegetarian', icon: Sprout }],
  ['spicy', { es: 'Picante', en: 'Spicy', icon: Flame }],
  ['glutenFree', { es: 'Sin gluten', en: 'Gluten-free', icon: WheatOff }],
] as const;


export default function NewItemForm({ slug, businessType, businessLanguage, from, inventoryItems = [], shippingEnabled = false, storeLayout = null, categories = [] }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const baseLanguage = normalizeBaseLanguage(businessLanguage);
  const isRestaurant = businessType === 'Restaurant';
  const isBarberOrService = businessType === 'Barber' || businessType === 'Service';
  const isCommunity = businessType === 'Community';
  const isRetail = businessType === 'Retail';
  // Modalidad (Presencial/Virtual/Ambas) aplica a todo tipo con agenda de citas — antes estaba
  // limitada a 'Service', así que una barbería no podía ofrecer una consulta virtual aunque el
  // motor ya lo soportaba. Criterio compartido con Configuración: ver lib/appointment-capable.ts.
  const showModality = hasAppointments(businessType);
  const examples = catalogExamples(businessType, storeLayout);
  const namePlaceholderPair = examples.name;
  const namePlaceholder = getText(namePlaceholderPair.es, namePlaceholderPair.en);
  const backHref = from === 'catalog' ? `/space/${slug}/catalog` : `/space/${slug}`;
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [planLimitReached, setPlanLimitReached] = useState(false);
  const [trialExpired, setTrialExpired] = useState(false);
  const [images, setImages] = useState<string[]>([]);

  const [form, setForm] = useState({ name: '', nameEn: '', description: '', descriptionEn: '', category: '', price: '' });

  const [periods, setPeriods] = useState<MealPeriod[]>([]);
  const [weekDays, setWeekDays] = useState<WeekDay[]>([]);
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [trackStock, setTrackStock] = useState(false);
  const [retail, setRetail] = useState(() => retailFormFrom(null));
  const [stock, setStock] = useState('');
  const [flags, setFlags] = useState({ vegetarian: false, spicy: false, glutenFree: false });
  const [featured, setFeatured] = useState(false);
  const [popular, setPopular] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState('');
  const [modality, setModality] = useState<'InPerson' | 'Virtual' | 'Both'>('InPerson');
  const [recipe, setRecipe] = useState<RecipeLine[]>([]);
  const [pendingDocs, setPendingDocs] = useState<PendingDocument[]>([]);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPlanLimitReached(false);
    setTrialExpired(false);
    startTransition(async () => {
      const body: Record<string, unknown> = {
        ...form,
        price: form.price === '' ? 0 : Number(form.price),
        ...(images.length > 0 ? { images } : {}),
      };
      if ((isRetail || isRestaurant) && compareAtPrice !== '' && Number(compareAtPrice) > 0) body.compareAtPrice = Number(compareAtPrice);
      if (isRetail) {
        body.featured = featured;
        body.popular = popular;
        body.retail = retailPayload(retail);
      }
      if (isRetail && trackStock) {
        body.trackStock = true;
        body.stock = stock === '' ? 0 : Math.max(0, Math.floor(Number(stock)));
      }
      if (isRestaurant) {
        body.periods = periods;
        body.weekDays = weekDays;
        body.flags = Object.entries(flags).filter(([, v]) => v).map(([k]) => k);
        body.featured = featured;
        body.popular = popular;
      }
      if (isBarberOrService && durationMinutes) {
        body.durationMinutes = Number(durationMinutes);
      }
      if (showModality) {
        body.modality = modality;
      }

      const res = await fetch(`/api/space/${slug}/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const created = await res.json().catch(() => null);
        if (isRestaurant && recipe.length > 0 && created?.id) {
          const recipeRes = await fetch(`/api/space/${slug}/catalog/${created.id}/ingredients`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: recipe.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: l.quantity })) }),
          });
          if (!recipeRes.ok) {
            const data = await recipeRes.json().catch(() => ({}));
            const parsed = parseApiError(data, getText('El item se creó, pero no pudimos guardar la receta.', "The item was created, but we couldn't save the recipe."));
            setRecipeError(parsed.message);
            toast.error(parsed.message);
            return;
          }
        }
        if (isRetail && pendingDocs.length > 0 && created?.id) {
          const failed = await uploadPendingDocuments(slug, created.id, pendingDocs);
          if (failed.length > 0) {
            const msg = getText(
              `El producto se creó, pero no se subieron: ${failed.join(', ')}. Agrégalos al editarlo.`,
              `The product was created, but these didn't upload: ${failed.join(', ')}. Add them when you edit it.`,
            );
            setError(msg);
            toast.error(msg);
            router.push(`/space/${slug}/catalog/${created.id}/edit`);
            return;
          }
        }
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
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{getText('Agregar item', 'Add item')}</h1>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 shadow-sm space-y-5">

          <ImageGalleryEditor slug={slug} itemId="new" images={images} onChange={setImages} onError={setError} />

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
              placeholder={getText('Breve descripción del item', 'Brief item description')}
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
                list="catalog-categories"
                autoComplete="off"
                placeholder={getText(examples.category.es, examples.category.en)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
              <datalist id="catalog-categories">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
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
                placeholder="0.00"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
            </div>
          </div>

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

          {isRetail && <RetailAttributesEditor value={retail} onChange={setRetail} getText={getText} shippingEnabled={shippingEnabled} examples={examples} />}
          {isRetail && <PendingDocumentsPicker value={pendingDocs} onChange={setPendingDocs} getText={getText} namePlaceholder={examples.documentName} />}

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
                placeholder="30"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none"
              />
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
            {pending ? getText('Guardando...', 'Saving...') : getText('Agregar item', 'Add item')}
          </button>
        </form>
      </div>
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
    </main>
  );
}
