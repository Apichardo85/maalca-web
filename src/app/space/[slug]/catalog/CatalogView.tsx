'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Camera, ChevronDown, ChevronUp, Flame, Sprout, Star, WheatOff, type LucideIcon } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { getPlanLimits, type Plan } from '@/lib/plan-limits';
import { matchesCatalogQuery } from '@/lib/catalog-search';
import { isPaidPlan } from '@/lib/plan-limits';
import { normalizeBaseLanguage, translationTag, type BaseLanguage } from '@/lib/catalog-language';

const ALL_TAB = '__all__';

interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  isDemo: boolean;
  active: boolean;
  imageUrl?: string | null;
  price?: number | null;
  nameEn?: string | null;
  descriptionEn?: string | null;
  periods?: string[];
  weekDays?: string[];
  flags?: string[];
  featured?: boolean;
  popular?: boolean;
  /** IsPubliclyVisible. null = el API no lo informa: no se muestra el control. */
  visible?: boolean | null;
  priceOnRequest?: boolean;
}

const DAY_ES: Record<string, string> = { monday: 'lun', tuesday: 'mar', wednesday: 'mié', thursday: 'jue', friday: 'vie', saturday: 'sáb', sunday: 'dom' };
const DAY_EN: Record<string, string> = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' };
const PERIOD_ES: Record<string, string> = { breakfast: 'Desayuno', lunch: 'Almuerzo', dinner: 'Cena', late_night: 'Madrugada', all_day: 'Todo el día' };
const PERIOD_EN: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', late_night: 'Late night', all_day: 'All day' };
const FLAG_ES: Record<string, string> = { vegetarian: 'Vegetariano', spicy: 'Picante', glutenFree: 'Sin gluten' };
const FLAG_EN: Record<string, string> = { vegetarian: 'Vegetarian', spicy: 'Spicy', glutenFree: 'Gluten-free' };
const FLAG_ICON: Record<string, LucideIcon> = { vegetarian: Sprout, spicy: Flame, glutenFree: WheatOff };

interface Props {
  slug: string;
  plan: Plan;
  items: CatalogItem[];
  productCount: number;
  /** Idioma principal del negocio: define en qué idioma está la traducción (EN o ES). */
  businessLanguage?: string | null;
  currency?: 'USD' | 'DOP';
}

export function CatalogView({ slug, plan, items: initialItems, productCount, businessLanguage, currency = 'USD' }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => language === 'es' ? es : en;

  const [items, setItems] = useState(initialItems);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function toggleActive(item: CatalogItem) {
    setTogglingId(item.id);
    try {
      const res = await fetch(`/api/space/${slug}/catalog/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: item.active ? 'Inactive' : 'Active' }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, active: !i.active } : i)));
      }
    } finally {
      setTogglingId(null);
    }
  }

  // Visible en la página pública. Es aparte de Activo: un producto importado sin precio entra oculto
  // para no salir a $0, y el dueño lo muestra desde aquí cuando lo revisa (o lo marca "bajo consulta").
  async function toggleVisible(item: CatalogItem) {
    if (item.visible == null) return;
    setTogglingId(item.id);
    try {
      const res = await fetch(`/api/space/${slug}/catalog/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPubliclyVisible: !item.visible }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, visible: !item.visible } : i)));
      }
    } finally {
      setTogglingId(null);
    }
  }

  const limits = getPlanLimits(plan);
  const demoItems = items.filter((i) => i.isDemo);
  const realItems = items.filter((i) => !i.isDemo);

  // No canonical sort_order source today (unlike the public catalog's Category[] with
  // sort_order) — alphabetical keeps the tab order predictable as items are added/removed.
  const categoryNames = Array.from(
    new Set(realItems.map((i) => i.category).filter((c): c is string => !!c)),
  ).sort((a, b) => a.localeCompare(b));

  const [activeTab, setActiveTab] = useState<string>(ALL_TAB);
  const [query, setQuery] = useState('');

  function itemsFor(tab: string): CatalogItem[] {
    const base = tab === ALL_TAB ? realItems : realItems.filter((i) => i.category === tab);
    return base.filter((item) => matchesCatalogQuery(query, [item.name, item.category]));
  }

  const filteredRealItems = itemsFor(activeTab);

  function clearFilters() {
    setActiveTab(ALL_TAB);
    setQuery('');
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <div className="px-6 py-8">
        {/* Header */}
        <div className="mt-4 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {getText('Catálogo', 'Catalog')}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
              {productCount}
              {!isPaidPlan(plan) ? ` / ${limits.itemsPerBusiness}` : ''}{' '}
              {getText('items reales', 'real items')}
            </p>
          </div>
          <Link
            href={`/space/${slug}/catalog/new?from=catalog`}
            className={buttonClasses('primary', 'md', 'flex-shrink-0')}
          >
            {getText('+ Agregar item', '+ Add item')}
          </Link>
        </div>


        <ModuleIntro
          id="catalogo"
          className="mt-4"
          summary={getText('Aquí están los productos o servicios que vendes.', 'Here are the products or services you sell.')}
          steps={[
            getText('Pulsa + Agregar item y completa nombre, precio y foto.', 'Press + Add item and fill in name, price and photo.'),
            getText('Lo que agregas aparece en tu página pública y en el punto de venta.', 'What you add shows on your public page and in the point of sale.'),
            getText('Abre un item para cambiar su precio o su información.', 'Open an item to change its price or details.'),
          ]}
        />

        {/* Empty state */}
        {items.length === 0 && (
          <div className="mt-8 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-10 text-center shadow-sm dark:shadow-none">
            <p className="text-gray-500 dark:text-neutral-400">
              {getText('Tu catálogo está vacío.', 'Your catalog is empty.')}
            </p>
            <p className="mt-1 text-sm text-gray-400 dark:text-neutral-600">
              {getText(
                'Agrega tu primer item para que aparezca en tu página.',
                'Add your first item to have it appear on your page.',
              )}
            </p>
            <Link
              href={`/space/${slug}/catalog/new?from=catalog`}
              className={buttonClasses('primary', 'md', 'mt-5')}
            >
              {getText('+ Agregar primer item', '+ Add first item')}
            </Link>
          </div>
        )}

        {/* Demo items */}
        {demoItems.length > 0 && (
          <section className="mt-8">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-neutral-500">
              {getText('Items demo', 'Demo items')}
            </p>
            <div className="space-y-2">
              {demoItems.map((item) => (
                <ItemRow
                  baseLanguage={normalizeBaseLanguage(businessLanguage)}
                  currency={currency}
                  key={item.id}
                  item={item}
                  slug={slug}
                  getText={getText}
                  onToggleActive={toggleActive}
                  onToggleVisible={toggleVisible}
                  toggling={togglingId === item.id}
                />
              ))}
            </div>
          </section>
        )}

        {/* Real items — the only section with tabs/search; demo items above stay unfiltered. */}
        {realItems.length > 0 && (
          <section className={demoItems.length > 0 ? 'mt-6' : 'mt-8'}>
            {demoItems.length > 0 && (
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-neutral-500">
                {getText('Mis items', 'My items')}
              </p>
            )}

            {categoryNames.length > 0 && (
              <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {[
                  { key: ALL_TAB, label: getText('Todos', 'All') },
                  ...categoryNames.map((name) => ({ key: name, label: name })),
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`flex-shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      activeTab === key
                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                        : 'border-transparent bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={getText('Buscar por nombre o categoría...', 'Search by name or category...')}
              className="mb-3 w-full rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-brand-primary/40"
            />

            {filteredRealItems.length === 0 ? (
              <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 text-center text-sm text-gray-500 dark:text-neutral-400">
                <p>
                  {getText(
                    'No se encontraron items para este filtro.',
                    'No items found for this filter.',
                  )}
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 text-xs font-medium text-brand-primary hover:underline"
                >
                  {getText('Quitar filtros', 'Clear filters')}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredRealItems.map((item) => (
                  <ItemRow
                    baseLanguage={normalizeBaseLanguage(businessLanguage)}
                    currency={currency}
                    key={item.id}
                    item={item}
                    slug={slug}
                    getText={getText}
                    onToggleActive={toggleActive}
                    onToggleVisible={toggleVisible}
                    toggling={togglingId === item.id}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Plan limit bar — free only */}
        {!isPaidPlan(plan) && items.length > 0 && (
          <div className="mt-8 rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm dark:shadow-none">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-gray-500 dark:text-neutral-400">
                {productCount} {getText('de', 'of')} {limits.itemsPerBusiness}{' '}
                {getText('items usados', 'items used')}
              </span>
              {productCount >= limits.itemsPerBusiness && (
                <Link
                  href={`/space/${slug}/settings`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-primary hover:underline"
                >
                  {getText('Mejorar para más', 'Upgrade for more')}
                  <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="h-1.5 rounded-full bg-gray-200 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-brand-primary transition-all"
                style={{ width: `${Math.min(100, (productCount / limits.itemsPerBusiness) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ItemRow({
  item,
  slug,
  getText,
  onToggleActive,
  onToggleVisible,
  toggling,
  baseLanguage,
  currency,
}: {
  item: CatalogItem;
  slug: string;
  baseLanguage: BaseLanguage;
  currency: 'USD' | 'DOP';
  getText: (es: string, en: string) => string;
  onToggleActive: (item: CatalogItem) => void;
  onToggleVisible: (item: CatalogItem) => void;
  toggling: boolean;
}) {
  const [open, setOpen] = useState(false);
  const es = getText('es', 'en') === 'es';
  const days = (item.weekDays ?? []).map((d) => (es ? DAY_ES[d] : DAY_EN[d]) ?? d);
  const periods = (item.periods ?? []).filter((p) => p !== 'all_day').map((p) => (es ? PERIOD_ES[p] : PERIOD_EN[p]) ?? p);
  const flags = (item.flags ?? []).map((f) => ({ key: f, label: (es ? FLAG_ES[f] : FLAG_EN[f]) ?? f, Icon: FLAG_ICON[f] }));
  const price = item.priceOnRequest && !(Number(item.price) > 0)
    ? getText('Bajo consulta', 'On request')
    : item.price != null ? `${currency === 'DOP' ? 'RD$' : '$'}${Number(item.price).toFixed(2)}` : null;
  const hasEn = Boolean(item.nameEn || item.descriptionEn);
  const tag = translationTag(baseLanguage);
  const otherLang = baseLanguage === 'en' ? getText('español', 'Spanish') : getText('inglés', 'English');

  return (
    <div
      className={`rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm dark:shadow-none ${
        item.active ? '' : 'opacity-60'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 pt-3 pb-2 text-left"
      >
        {/* Sin foto: sin recuadro vacío — el nombre usa todo el ancho; el aviso va como etiqueta abajo. */}
        {item.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            className="h-12 w-12 flex-shrink-0 rounded-lg object-cover bg-gray-100 dark:bg-neutral-800"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <span className="break-words text-sm font-semibold text-gray-900 dark:text-white">{item.name}</span>
            {price && <span className="flex-shrink-0 text-sm font-bold text-gray-900 dark:text-white">{price}</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-neutral-400">
            {item.isDemo && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-400">Demo</span>
            )}
            {!item.active && (
              <span className="rounded-full bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 font-medium">{getText('Inactivo', 'Inactive')}</span>
            )}
            {item.visible === false && (
              <span className="rounded-full bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 font-medium">{getText('Oculto en la página', 'Hidden from page')}</span>
            )}
            {item.category && <span>{item.category}</span>}
            {!item.imageUrl && <span className="inline-flex items-center gap-1.5 text-gray-400 dark:text-neutral-500"><Camera className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{getText('Sin foto', 'No photo')}</span>}
            {days.length > 0 && <span className="rounded-full bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 text-blue-700 dark:text-blue-300">{days.join(' · ')}</span>}
            {item.featured && <Star className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />}
            {item.popular && <Flame className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />}
          </div>
          {item.description ? (
            <p className={`mt-1 break-words text-xs text-gray-500 dark:text-neutral-400 ${open ? '' : 'line-clamp-2'}`}>{item.description}</p>
          ) : (
            <p className="mt-1 text-xs italic text-gray-400 dark:text-neutral-600">{getText('Sin descripción', 'No description')}</p>
          )}
        </div>
        <span className="mt-1 flex-shrink-0 text-gray-400 dark:text-neutral-500" aria-hidden>{open ? <ChevronUp className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> : <ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />}</span>
      </button>

      {open && (
        <div className="space-y-2 border-t border-gray-100 dark:border-neutral-800 px-4 py-3 text-xs text-gray-600 dark:text-neutral-300">
          <p>
            <span className="font-semibold">{getText(`Nombre (${tag}): `, `Name (${tag}): `)}</span>
            {item.nameEn || <span className="italic text-gray-400">{getText('sin traducir', 'not translated')}</span>}
          </p>
          <p className="break-words">
            <span className="font-semibold">{getText(`Descripción (${tag}): `, `Description (${tag}): `)}</span>
            {item.descriptionEn || <span className="italic text-gray-400">{getText('sin traducir', 'not translated')}</span>}
          </p>
          {periods.length > 0 && (
            <p><span className="font-semibold">{getText('Horario: ', 'Served: ')}</span>{periods.join(', ')}</p>
          )}
          {days.length > 0 && (
            <p><span className="font-semibold">{getText('Días: ', 'Days: ')}</span>{days.join(', ')}</p>
          )}
          {flags.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {flags.map(({ key, label, Icon }) => (
                <span key={key} className="inline-flex items-center gap-1.5">
                  {Icon && <Icon className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />}
                  {label}
                </span>
              ))}
            </p>
          )}
          {!hasEn && (
            <p className="text-amber-600 dark:text-amber-400">
              {getText(`Sin traducción al ${otherLang}: los visitantes en ${otherLang} verán el nombre y la descripción principales.`, `No ${otherLang} translation: ${otherLang} visitors will see the main name and description.`)}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 dark:border-neutral-800 px-4 py-2">
        {item.visible != null && (
          <button
            type="button"
            onClick={() => onToggleVisible(item)}
            disabled={toggling}
            className={buttonClasses('secondary', 'sm')}
          >
            {item.visible ? getText('Ocultar', 'Hide') : getText('Mostrar en la página', 'Show on page')}
          </button>
        )}
        <button
          type="button"
          onClick={() => onToggleActive(item)}
          disabled={toggling}
          className={buttonClasses(
            'secondary',
            'sm',
            item.active
              ? 'hover:border-red-400 hover:text-red-500'
              : 'border-green-300 text-green-700 hover:bg-green-50 dark:border-green-700 dark:text-green-400 dark:hover:bg-green-900/20',
          )}
        >
          {toggling
            ? getText('...', '...')
            : item.active
              ? getText('Desactivar', 'Deactivate')
              : getText('Activar', 'Activate')}
        </button>
        <Link
          href={`/space/${slug}/catalog/${item.id}/edit?from=catalog`}
          className="flex min-h-11 items-center justify-center gap-1.5 px-2 text-xs font-medium text-gray-500 dark:text-neutral-400 transition hover:text-gray-900 dark:hover:text-white"
        >
          {getText('Editar', 'Edit')}
          <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
