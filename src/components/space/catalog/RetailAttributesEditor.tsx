'use client';

// Atributos de tienda de un producto (Retail): marca, variante, peso/medidas para cotizar envíos, material
// peligroso (perfumes → solo envío terrestre), advertencia de asfixia (juguetes) y reglas de cantidad por pedido.
// Lo usan NewItemForm y EditForm. Todo es opcional: un producto sin nada de esto se vende como siempre.
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { ChokingWarning, ProductSpec, RetailAttributes } from '@/lib/commerce';
import { catalogExamples, type CatalogExamples } from '@/lib/catalog-examples';

export interface RetailAttributesForm {
  brand: string;
  variantGroup: string;
  variantLabel: string;
  weightOz: string;
  lengthIn: string;
  widthIn: string;
  heightIn: string;
  hazmat: '' | 'limited_quantity';
  chokingWarning: '' | ChokingWarning;
  minOrderQty: string;
  orderQtyMultiple: string;
  maxPerOrder: string;
  /** Precio por cantidad: filas "desde N unidades → precio c/u". Filas vacías se ignoran al guardar. */
  volumeTiers: { minQty: string; price: string }[];
  /** "Precio bajo consulta": no se vende por carrito, solo se cotiza. */
  priceOnRequest: boolean;
  /** Ficha técnica: filas etiqueta/valor ES/EN. Filas sin etiqueta o valor se ignoran al guardar. */
  specs: { label: string; value: string; labelEn: string; valueEn: string }[];
}

const str = (v: number | string | null | undefined) => (v == null ? '' : String(v));

export function retailFormFrom(r: RetailAttributes | null | undefined): RetailAttributesForm {
  return {
    brand: str(r?.brand),
    variantGroup: str(r?.variantGroup),
    variantLabel: str(r?.variantLabel),
    weightOz: str(r?.weightOz),
    lengthIn: str(r?.lengthIn),
    widthIn: str(r?.widthIn),
    heightIn: str(r?.heightIn),
    hazmat: r?.hazmat ?? '',
    chokingWarning: r?.chokingWarning ?? '',
    minOrderQty: str(r?.minOrderQty),
    orderQtyMultiple: str(r?.orderQtyMultiple),
    maxPerOrder: str(r?.maxPerOrder),
    volumeTiers: (r?.volumeTiers ?? []).map((t) => ({ minQty: str(t.minQty), price: str(t.price) })),
    priceOnRequest: r?.priceOnRequest === true,
    specs: (r?.specs ?? []).map((sp) => ({ label: str(sp.label), value: str(sp.value), labelEn: str(sp.labelEn), valueEn: str(sp.valueEn) })),
  };
}

/** Lo que se manda al API: el objeto completo (el API reemplaza todos los campos), con vacíos como null. */
export function retailPayload(f: RetailAttributesForm): RetailAttributes {
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  const int = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.floor(Number(v))));
  const text = (v: string) => (v.trim() === '' ? null : v.trim());
  return {
    brand: text(f.brand),
    variantGroup: text(f.variantGroup),
    variantLabel: text(f.variantLabel),
    weightOz: num(f.weightOz),
    lengthIn: num(f.lengthIn),
    widthIn: num(f.widthIn),
    heightIn: num(f.heightIn),
    hazmat: f.hazmat === '' ? null : f.hazmat,
    chokingWarning: f.chokingWarning === '' ? null : f.chokingWarning,
    minOrderQty: int(f.minOrderQty),
    orderQtyMultiple: int(f.orderQtyMultiple),
    maxPerOrder: int(f.maxPerOrder),
    volumeTiers: f.volumeTiers
      .filter((t) => t.minQty.trim() !== '' && t.price.trim() !== '')
      .map((t) => ({ minQty: Math.floor(Number(t.minQty)), price: Number(t.price) })),
    priceOnRequest: f.priceOnRequest,
    specs: f.specs
      .filter((sp) => sp.label.trim() !== '' && sp.value.trim() !== '')
      .map((sp): ProductSpec => ({ label: sp.label.trim(), value: sp.value.trim(), labelEn: text(sp.labelEn), valueEn: text(sp.valueEn) })),
  };
}

const inputCls =
  'w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none';
const labelCls = 'block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1';
const hintCls = 'mt-1 text-xs text-neutral-500 dark:text-neutral-400';

export function RetailAttributesEditor({
  value,
  onChange,
  getText,
  shippingEnabled = false,
  examples = catalogExamples('Retail', null),
}: {
  value: RetailAttributesForm;
  onChange: (next: RetailAttributesForm) => void;
  getText: (es: string, en: string) => string;
  /** Ejemplos de los campos según el tipo de negocio y la plantilla (lib/catalog-examples). */
  examples?: CatalogExamples;
  /** Peso, medidas y material peligroso solo sirven si el negocio tiene el módulo Envíos activo. */
  shippingEnabled?: boolean;
}) {
  const set = (k: keyof RetailAttributesForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [k]: e.target.value });

  return (
    <details className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-4 group" open={hasAny(value)}>
      <summary className="cursor-pointer text-sm font-semibold text-neutral-800 dark:text-neutral-200 select-none">
        {shippingEnabled ? getText('Detalles de tienda y envío (opcional)', 'Store & shipping details (optional)') : getText('Detalles de tienda (opcional)', 'Store details (optional)')}
      </summary>

      <div className="mt-4 space-y-5">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 dark:border-neutral-700 p-3">
          <input
            type="checkbox"
            checked={value.priceOnRequest}
            onChange={(e) => onChange({ ...value, priceOnRequest: e.target.checked })}
            className="mt-0.5 h-4 w-4 shrink-0 accent-gray-900 dark:accent-white"
          />
          <span>
            <span className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">{getText('Precio bajo consulta', 'Price on request')}</span>
            <span className={hintCls}>
              {getText(
                'No muestra precio ni se compra por carrito: el cliente lo agrega a su solicitud de cotización (activa "Cotizar" o "Ambos" en Diseño).',
                'Shows no price and can\'t be bought by cart: customers add it to a quote request (turn on "Quote" or "Both" in Design).',
              )}
            </span>
          </span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>{getText('Marca', 'Brand')}</label>
            <input className={inputCls} value={value.brand} onChange={set('brand')} maxLength={120} placeholder={getText(examples.brand.es, examples.brand.en)} />
          </div>
          <div>
            <label className={labelCls}>{getText('Producto base (variantes)', 'Base product (variants)')}</label>
            <input className={inputCls} value={value.variantGroup} onChange={set('variantGroup')} maxLength={80} placeholder={getText(examples.variantGroup.es, examples.variantGroup.en)} />
          </div>
          <div>
            <label className={labelCls}>{getText('Esta variante', 'This variant')}</label>
            <input className={inputCls} value={value.variantLabel} onChange={set('variantLabel')} maxLength={60} placeholder={getText(examples.variantLabel.es, examples.variantLabel.en)} />
          </div>
        </div>
        <p className={hintCls + ' -mt-3'}>
          {getText(
            'Productos con el mismo "producto base" se muestran como una sola ficha con selector (ej. talla S / M / L). Cada variante mantiene su precio, stock y código.',
            'Products with the same "base product" show as one card with a selector (e.g. size S / M / L). Each variant keeps its own price, stock and code.',
          )}
        </p>

        {shippingEnabled && (
        <div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>{getText('Peso (oz)', 'Weight (oz)')}</label>
              <input type="number" min="0" step="0.1" className={inputCls} value={value.weightOz} onChange={set('weightOz')} />
            </div>
            <div>
              <label className={labelCls}>{getText('Largo (in)', 'Length (in)')}</label>
              <input type="number" min="0" step="0.1" className={inputCls} value={value.lengthIn} onChange={set('lengthIn')} />
            </div>
            <div>
              <label className={labelCls}>{getText('Ancho (in)', 'Width (in)')}</label>
              <input type="number" min="0" step="0.1" className={inputCls} value={value.widthIn} onChange={set('widthIn')} />
            </div>
            <div>
              <label className={labelCls}>{getText('Alto (in)', 'Height (in)')}</label>
              <input type="number" min="0" step="0.1" className={inputCls} value={value.heightIn} onChange={set('heightIn')} />
            </div>
          </div>
          <p className={hintCls}>
            {getText('Del producto ya empacado. Hacen falta para cotizar envíos con la paquetería.', 'Of the packed product. Needed to quote shipping with carriers.')}
          </p>
        </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {shippingEnabled && (
          <div>
            <label className={labelCls}>{getText('Material peligroso para envío', 'Hazardous for shipping')}</label>
            <select className={inputCls} value={value.hazmat} onChange={set('hazmat')}>
              <option value="">{getText('No', 'No')}</option>
              <option value="limited_quantity">{getText('Sí — inflamable en cantidad limitada (perfume, colonia, esmalte)', 'Yes — flammable, limited quantity (perfume, cologne, nail polish)')}</option>
            </select>
            <p className={hintCls}>
              {getText('Con "Sí", el checkout solo ofrece envíos terrestres.', 'With "Yes", checkout only offers ground shipping.')}
            </p>
          </div>
          )}
          <div>
            <label className={labelCls}>{getText('Advertencia de asfixia (juguetes)', 'Choking hazard warning (toys)')}</label>
            <select className={inputCls} value={value.chokingWarning} onChange={set('chokingWarning')}>
              <option value="">{getText('Ninguna', 'None')}</option>
              <option value="small_parts">{getText('Piezas pequeñas (menores de 3 años)', 'Small parts (under 3)')}</option>
              <option value="small_ball">{getText('Pelota pequeña', 'Small ball')}</option>
              <option value="marble">{getText('Canica', 'Marble')}</option>
              <option value="balloon">{getText('Globo (menores de 8 años)', 'Balloon (under 8)')}</option>
            </select>
            <p className={hintCls}>
              {getText('Se muestra en la ficha del producto, como pide la ley para la venta online.', 'Shown on the product page, as required for online sales.')}
            </p>
          </div>
        </div>

        <div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>{getText('Mínimo por pedido', 'Min. per order')}</label>
              <input type="number" min="0" step="1" className={inputCls} value={value.minOrderQty} onChange={set('minOrderQty')} />
            </div>
            <div>
              <label className={labelCls}>{getText('Se vende en múltiplos de', 'Sold in multiples of')}</label>
              <input type="number" min="0" step="1" className={inputCls} value={value.orderQtyMultiple} onChange={set('orderQtyMultiple')} />
            </div>
            <div>
              <label className={labelCls}>{getText('Máximo por pedido', 'Max. per order')}</label>
              <input type="number" min="0" step="1" className={inputCls} value={value.maxPerOrder} onChange={set('maxPerOrder')} />
            </div>
          </div>
          <p className={hintCls}>
            {getText('Vacío = sin regla. Ej.: cajas de 6 → múltiplos de 6.', 'Empty = no rule. E.g. boxes of 6 → multiples of 6.')}
          </p>
        </div>

        <VolumeTiersEditor value={value.volumeTiers} onChange={(volumeTiers) => onChange({ ...value, volumeTiers })} getText={getText} />

        <SpecsEditor value={value.specs} onChange={(specs) => onChange({ ...value, specs })} getText={getText} examples={examples} />
      </div>
    </details>
  );
}

function hasAny(v: RetailAttributesForm): boolean {
  return Object.values(v).some((x) => (Array.isArray(x) ? x.length > 0 : typeof x === 'boolean' ? x : x !== ''));
}

const MAX_SPECS = 30;

/** Ficha técnica (Presentación, Material, Registro, Esterilidad…): pares etiqueta/valor con traducción opcional. */
function SpecsEditor({
  value,
  onChange,
  getText,
  examples,
}: {
  value: RetailAttributesForm['specs'];
  onChange: (next: RetailAttributesForm['specs']) => void;
  getText: (es: string, en: string) => string;
  examples: CatalogExamples;
}) {
  type Row = RetailAttributesForm['specs'][number];
  const setRow = (i: number, k: keyof Row, v: string) => onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      <p className={labelCls}>{getText('Ficha técnica', 'Specifications')}</p>
      {value.length > 0 && (
        <div className="space-y-3">
          {value.map((row, i) => (
            <div key={i} className="rounded-lg border border-neutral-200 dark:border-neutral-700 p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input className={inputCls} value={row.label} onChange={(e) => setRow(i, 'label', e.target.value)} maxLength={80} aria-label={getText('Característica', 'Attribute')} placeholder={getText(examples.specLabel.es, examples.specLabel.en)} />
                <input className={inputCls} value={row.value} onChange={(e) => setRow(i, 'value', e.target.value)} maxLength={300} aria-label={getText('Valor', 'Value')} placeholder={getText(examples.specValue.es, examples.specValue.en)} />
                <input className={inputCls} value={row.labelEn} onChange={(e) => setRow(i, 'labelEn', e.target.value)} maxLength={80} aria-label={getText('Característica en inglés', 'Attribute in English')} placeholder={getText('En inglés (opcional)', 'In English (optional)')} />
                <input className={inputCls} value={row.valueEn} onChange={(e) => setRow(i, 'valueEn', e.target.value)} maxLength={300} aria-label={getText('Valor en inglés', 'Value in English')} placeholder={getText('En inglés (opcional)', 'In English (optional)')} />
              </div>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={getText('Subir', 'Move up')} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40"><ChevronUp className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={getText('Bajar', 'Move down')} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40"><ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={getText('Quitar fila', 'Remove row')} className="inline-flex items-center justify-center h-11 w-11 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-red-600"><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {value.length < MAX_SPECS && (
        <button
          type="button"
          onClick={() => onChange([...value, { label: '', value: '', labelEn: '', valueEn: '' }])}
          className="mt-2 min-h-11 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 px-4 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:border-neutral-400"
        >
          + {getText('Agregar característica', 'Add attribute')}
        </button>
      )}
      <p className={hintCls}>
        {getText('Se muestra en la ficha pública del producto. Útil para material, presentación, esterilidad, normas.', 'Shown on the public product page. Useful for material, pack size, sterility, standards.')}
      </p>
    </div>
  );
}

const MAX_TIERS = 5;

/** Precio por cantidad (mayoreo por volumen): "desde N unidades, cada una a $X". El API valida y lo aplica al pedido. */
function VolumeTiersEditor({
  value,
  onChange,
  getText,
}: {
  value: { minQty: string; price: string }[];
  onChange: (next: { minQty: string; price: string }[]) => void;
  getText: (es: string, en: string) => string;
}) {
  const setRow = (i: number, k: 'minQty' | 'price', v: string) => onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div>
      <p className={labelCls}>{getText('Precio por cantidad', 'Volume pricing')}</p>
      {value.length > 0 && (
        <div className="space-y-2">
          {value.map((row, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1" htmlFor={`tier-q-${i}`}>
                  {getText('Desde (unidades)', 'From (units)')}
                </label>
                <input id={`tier-q-${i}`} type="number" min="2" step="1" className={inputCls} value={row.minQty} onChange={(e) => setRow(i, 'minQty', e.target.value)} placeholder="6" />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1" htmlFor={`tier-p-${i}`}>
                  {getText('Precio por unidad', 'Price per unit')}
                </label>
                <input id={`tier-p-${i}`} type="number" min="0" step="0.01" className={inputCls} value={row.price} onChange={(e) => setRow(i, 'price', e.target.value)} />
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                aria-label={getText('Quitar escalón', 'Remove tier')}
                className="inline-flex items-center justify-center h-11 w-11 shrink-0 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-red-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      {value.length < MAX_TIERS && (
        <button
          type="button"
          onClick={() => onChange([...value, { minQty: '', price: '' }])}
          className="mt-2 min-h-11 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 px-4 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:border-neutral-400"
        >
          + {getText('Agregar escalón', 'Add tier')}
        </button>
      )}
      <p className={hintCls}>
        {getText(
          'Ej.: desde 6 a $24.99 c/u, desde 12 a $22.50 c/u. Cuenta el total pedido de este producto. Si el cliente tiene una lista de precios más baja, se cobra la más baja.',
          'E.g. from 6 at $24.99 each, from 12 at $22.50 each. Counts the total ordered of this product. If the customer has a lower price list, the lower price wins.',
        )}
      </p>
    </div>
  );
}
