'use client';

import { useRef, useState } from 'react';
import { ArrowRight, Camera } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { BUSINESS_TYPE_LABELS, BUSINESS_TYPE_LABELS_EN, type BusinessType } from '@/lib/templates/registry';
import { businessTypeIcon } from '@/lib/module-icons';
import { RichTextEditor } from '@/components/ui/RichTextEditor';
import type { ProfileFormState, CanalDto } from './types';

const PALETTE = [
  { name: 'Azul MaalCa', hex: '#045AFE' },
  { name: 'Rojo', hex: '#C8102E' },
  { name: 'Azul Océano', hex: '#0066CC' },
  { name: 'Verde Esmeralda', hex: '#10B981' },
  { name: 'Morado', hex: '#7C3AED' },
  { name: 'Naranja', hex: '#F97316' },
  { name: 'Rosa', hex: '#EC4899' },
  { name: 'Amarillo', hex: '#F59E0B' },
  { name: 'Turquesa', hex: '#06B6D4' },
  { name: 'Negro', hex: '#171717' },
  { name: 'Gris Pizarra', hex: '#475569' },
  { name: 'Café', hex: '#92400E' },
  { name: 'Índigo', hex: '#4338CA' },
];

// Secundario = superficies oscuras (hero, barras, texto fuerte). Se sugieren tonos profundos.
const SECONDARY_PALETTE = [
  { name: 'Negro', hex: '#111111' },
  { name: 'Carbón', hex: '#1F2937' },
  { name: 'Azul noche', hex: '#0F172A' },
  { name: 'Azul marino', hex: '#1E3A8A' },
  { name: 'Vino', hex: '#4C0519' },
  { name: 'Verde bosque', hex: '#064E3B' },
  { name: 'Café oscuro', hex: '#3B1D0A' },
  { name: 'Morado oscuro', hex: '#3B0764' },
];

// Acento = detalles (franjas, resaltados). Tonos vivos que contrastan con el primario.
const ACCENT_PALETTE = [
  { name: 'Dorado', hex: '#D4A017' },
  { name: 'Blanco', hex: '#FFFFFF' },
  { name: 'Crema', hex: '#F5E6C8' },
  { name: 'Plata', hex: '#C0C0C0' },
  { name: 'Rojo', hex: '#C8102E' },
  { name: 'Azul', hex: '#045AFE' },
  { name: 'Verde', hex: '#10B981' },
  { name: 'Naranja', hex: '#F97316' },
];

interface ColorPickerRowProps {
  label: string;
  hint: string;
  value: string;
  options: { name: string; hex: string }[];
  autoLabel: string;
  customLabel: string;
  onPick: (hex: string) => void;
}

/** Fila de colores: "Automático" (vacío) + swatches sugeridos + selector libre. */
function ColorPickerRow({ label, hint, value, options, autoLabel, customLabel, onPick }: ColorPickerRowProps) {
  const isAuto = value === '';
  const isCustom = !isAuto && !options.some((o) => o.hex.toLowerCase() === value.toLowerCase());
  return (
    <div className="mt-5">
      <div className="mb-1 flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700 dark:text-neutral-300">{label}</label>
        {!isAuto && (
          <span className="inline-block h-5 w-5 rounded-full border border-black/10" style={{ backgroundColor: value }} />
        )}
      </div>
      <p className="mb-2 text-xs text-gray-500 dark:text-neutral-400">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onPick('')}
          className={`h-11 rounded-full border-2 px-3 text-xs font-medium transition focus:outline-none ${
            isAuto
              ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
              : 'border-gray-300 text-gray-600 hover:border-gray-400 dark:border-neutral-600 dark:text-neutral-300'
          }`}
        >
          {autoLabel}
        </button>
        {options.map(({ name, hex }) => {
          const selected = value.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              title={name}
              onClick={() => onPick(hex)}
              className="relative h-11 w-11 rounded-full border-2 transition focus:outline-none"
              style={{
                backgroundColor: hex,
                borderColor: selected ? '#ffffff' : 'rgba(0,0,0,0.12)',
                boxShadow: selected ? `0 0 0 2px ${hex}` : undefined,
              }}
            >
              {selected && (
                <svg className="absolute inset-0 m-auto h-5 w-5 drop-shadow" viewBox="0 0 24 24" fill="none" stroke={hex.toLowerCase() === '#ffffff' || hex.toLowerCase() === '#f5e6c8' || hex.toLowerCase() === '#c0c0c0' ? '#111111' : '#ffffff'} strokeWidth="3">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          );
        })}
        <label
          title={customLabel}
          className={`relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed text-lg transition ${
            isCustom ? 'border-gray-900 dark:border-white' : 'border-gray-300 dark:border-neutral-600'
          }`}
          style={isCustom ? { backgroundColor: value } : undefined}
        >
          {!isCustom && <span className="text-gray-500 dark:text-neutral-400">+</span>}
          <input
            type="color"
            value={isAuto ? '#888888' : value}
            onChange={(e) => onPick(e.target.value.toUpperCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={customLabel}
          />
        </label>
      </div>
    </div>
  );
}

interface Props {
  slug: string;
  form: ProfileFormState;
  businessType: BusinessType;
  onChange: (key: keyof ProfileFormState, value: string | null) => void;
  onCommit: (key: keyof ProfileFormState) => void;
  onCommitAll: () => void;
  onGoToContenido?: () => void;
  canales: CanalDto[];
}

async function uploadImage(slug: string, file: File, itemId: string): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('itemId', itemId);
  const res = await fetch(`/api/space/${slug}/catalog/upload-image`, { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Upload failed');
  return data.url as string;
}

export function ConfigTab({ slug, form, businessType, onChange, onCommit, onCommitAll, onGoToContenido, canales }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);

  // Mirrors resolveContactItems' priority rule (src/lib/public-contact.ts) — an
  // active Email canal wins over this field on the public page, so surface that
  // here instead of letting it be a surprise on the live site.
  const hasEmailCanal = canales.some((c) => c.tipo === 'Email' && c.activo);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setUploadError(getText('El logo no puede superar 2MB.', 'Logo cannot exceed 2MB.'));
      return;
    }
    setUploadError(null);
    setLogoUploading(true);
    try {
      const url = await uploadImage(slug, file, 'logo');
      onChange('logoUrl', url); // instant preview — no typing involved, no debounce needed
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : getText('Error al subir imagen', 'Upload error'));
    } finally {
      setLogoUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setUploadError(getText('La imagen no puede superar 5MB.', 'Image cannot exceed 5MB.'));
      return;
    }
    setUploadError(null);
    setCoverUploading(true);
    try {
      const url = await uploadImage(slug, file, 'cover');
      onChange('coverImageUrl', url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : getText('Error al subir imagen', 'Upload error'));
    } finally {
      setCoverUploading(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const textField = (
    key: keyof ProfileFormState,
    label: string,
    opts?: { placeholder?: string; type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; maxLength?: number; textarea?: boolean; note?: string },
  ) => (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">{label}</label>
      {opts?.textarea ? (
        <textarea
          value={(form[key] as string) ?? ''}
          onChange={(e) => onChange(key, e.target.value)}
          onBlur={() => onCommit(key)}
          placeholder={opts?.placeholder}
          rows={3}
          maxLength={opts?.maxLength}
          className="w-full rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-neutral-500 focus:border-gray-400 dark:focus:border-neutral-500 focus:outline-none"
        />
      ) : (
        <input
          type={opts?.type ?? 'text'}
          inputMode={opts?.inputMode}
          value={(form[key] as string) ?? ''}
          onChange={(e) => onChange(key, e.target.value)}
          onBlur={() => onCommit(key)}
          placeholder={opts?.placeholder}
          maxLength={opts?.maxLength}
          className="w-full rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-neutral-500 focus:border-gray-400 dark:focus:border-neutral-500 focus:outline-none"
        />
      )}
      {opts?.note && (
        <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{opts.note}</p>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Tipo de negocio — read-only. Changing it is a bigger decision (template,
          catalog fields, etc. all key off it) than a quick edit from this tab. */}
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
          {getText('Tipo de negocio', 'Business type')}
        </label>
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800/50 px-3 py-2.5 text-sm text-gray-700 dark:text-neutral-300">
          {(() => { const TypeIcon = businessTypeIcon(businessType); return <TypeIcon className="h-4 w-4 flex-shrink-0 text-text-muted" strokeWidth={1.75} aria-hidden="true" />; })()}
          <span>{getText(BUSINESS_TYPE_LABELS[businessType], BUSINESS_TYPE_LABELS_EN[businessType])}</span>
        </div>
        <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
          {getText('Contáctanos para cambiar el tipo de negocio.', 'Contact us to change the business type.')}
        </p>
      </div>

      {/* Plantilla de tienda (solo Retail): mismo catálogo, carrito y precios; cambia cómo se ve la tienda. */}
      {businessType === 'retail' && (
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
            {getText('Estilo de tienda', 'Store style')}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              {
                value: 'boutique',
                title: getText('Boutique', 'Boutique'),
                desc: getText('Foto primero, ideal para pocos productos y una tienda de marca.', 'Photo-first, great for a short catalog and a brand shop.'),
              },
              {
                value: 'marketplace',
                title: getText('Distribuidor', 'Distributor'),
                desc: getText('Buscador, filtros por marca y tamaño, precio por cantidad y "Comprar de nuevo". Para catálogos grandes y mayoreo.', 'Search, brand and size filters, volume pricing and "Buy again". For large catalogs and wholesale.'),
              },
            ] as const).map((opt) => {
              const active = (form.storeLayout === 'marketplace' ? 'marketplace' : 'boutique') === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer gap-3 rounded-lg border-2 p-3 transition ${
                    active
                      ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/15 dark:border-white dark:bg-neutral-800 dark:ring-white/25'
                      : 'border-gray-200 hover:border-gray-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="storeLayout"
                    value={opt.value}
                    checked={active}
                    onChange={() => onChange('storeLayout', opt.value)}
                    className="mt-1 h-4 w-4 shrink-0 accent-gray-900 dark:accent-white"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white">{opt.title}</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-neutral-400">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Modo de venta (solo Retail): comprar por carrito, solicitar cotización o ambos. Pieza del motor de
          comercio, no de una plantilla: aplica igual a Boutique y Distribuidor. */}
      {businessType === 'retail' && (
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
            {getText('Cómo venden tus clientes', 'How customers buy')}
          </legend>
          <p className="mb-2 text-xs text-gray-500 dark:text-neutral-400">
            {getText(
              'Con cotización, el cliente arma su lista y te la envía; tú respondes con precios desde Cotizaciones y, al aceptarla, se vuelve pedido.',
              'With quotes, customers build a list and send it to you; you reply with prices from Quotes and, once accepted, it becomes an order.',
            )}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              { value: 'buy', title: getText('Comprar', 'Buy'), desc: getText('Carrito y pago, como hoy.', 'Cart and checkout, as today.') },
              { value: 'quote', title: getText('Cotizar', 'Quote'), desc: getText('Solo solicitud de cotización. Ideal para empresas e instituciones.', 'Quote requests only. Great for companies and institutions.') },
              { value: 'both', title: getText('Ambos', 'Both'), desc: getText('El cliente elige comprar o cotizar.', 'Customers choose to buy or request a quote.') },
            ] as const).map((opt) => {
              const current = form.storeSaleMode === 'quote' || form.storeSaleMode === 'both' ? form.storeSaleMode : 'buy';
              const active = current === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer gap-3 rounded-lg border-2 p-3 transition ${
                    active
                      ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/15 dark:border-white dark:bg-neutral-800 dark:ring-white/25'
                      : 'border-gray-200 hover:border-gray-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="storeSaleMode"
                    value={opt.value}
                    checked={active}
                    onChange={() => onChange('storeSaleMode', opt.value)}
                    className="mt-1 h-4 w-4 shrink-0 accent-gray-900 dark:accent-white"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white">{opt.title}</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-neutral-400">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {form.storeSaleMode === 'quote' && (
            <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 dark:border-neutral-700">
              <input
                type="checkbox"
                checked={form.storeQuoteShowPrices !== 'false'}
                onChange={(e) => onChange('storeQuoteShowPrices', e.target.checked ? 'true' : 'false')}
                className="mt-0.5 h-4 w-4 shrink-0 accent-gray-900 dark:accent-white"
              />
              <span>
                <span className="block text-sm font-medium text-gray-900 dark:text-white">
                  {getText('Mostrar a miembros aprobados su precio de lista', 'Show approved members their list price')}
                </span>
                <span className="mt-0.5 block text-xs text-gray-500 dark:text-neutral-400">
                  {getText(
                    'En modo Cotizar el público nunca ve precios: ve "Precio bajo consulta". Encendido, un miembro aprobado ve el precio de su lista mientras arma la cotización. Apágalo si cada precio sale de una negociación o licitación.',
                    'In quote mode the public never sees prices: it sees "Price on request". On, an approved member sees their list price while building the quote. Turn it off if every price comes from a negotiation or tender.',
                  )}
                </span>
              </span>
            </label>
          )}
        </fieldset>
      )}

      {/* Logo + color — instant preview. Apilado en mobile: lado a lado no cabía sin
          achicar los swatches por debajo del mínimo táctil de 44px. */}
      <div className="flex flex-col items-start gap-6 sm:flex-row">
        <div className="flex flex-col items-center gap-2">
          <input ref={logoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleLogoChange} />
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            disabled={logoUploading}
            className="relative h-16 w-16 overflow-hidden rounded-full border-2 border-dashed border-gray-300 dark:border-neutral-600 bg-gray-100 dark:bg-neutral-800 transition hover:border-gray-400 disabled:opacity-60"
          >
            {form.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logoUrl} alt="Logo" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-text-muted"><Camera className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" /></span>
            )}
            {logoUploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              </div>
            )}
          </button>
          <p className="text-xs text-gray-400 dark:text-neutral-500">{getText('Logo', 'Logo')}</p>
        </div>

        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <label className="text-sm font-medium text-gray-700 dark:text-neutral-300">
              {getText('Color principal', 'Primary color')}
            </label>
            <span className="inline-block h-5 w-5 rounded-full border border-black/10" style={{ backgroundColor: form.primaryColor }} />
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {PALETTE.map(({ name: colorName, hex }) => (
              <button
                key={hex}
                type="button"
                title={colorName}
                onClick={() => onChange('primaryColor', hex)}
                className="relative h-11 w-11 rounded-full border-2 transition focus:outline-none"
                style={{
                  backgroundColor: hex,
                  borderColor: form.primaryColor === hex ? '#ffffff' : 'transparent',
                  boxShadow: form.primaryColor === hex ? `0 0 0 2px ${hex}` : undefined,
                }}
              >
                {form.primaryColor === hex && (
                  <svg className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
            {getText('Botones y acciones principales (Pedir, Reservar, Agendar).', 'Main buttons and actions (Order, Reserve, Book).')}
          </p>

          <ColorPickerRow
            label={getText('Color secundario', 'Secondary color')}
            hint={getText('Fondos oscuros: portada, barras y texto fuerte. Automático = se calcula del principal.', 'Dark surfaces: hero, bars and strong text. Auto = derived from the primary.')}
            value={form.secondaryColor}
            options={SECONDARY_PALETTE}
            autoLabel={getText('Automático', 'Auto')}
            customLabel={getText('Elegir otro color', 'Pick another color')}
            onPick={(hex) => onChange('secondaryColor', hex)}
          />
          <ColorPickerRow
            label={getText('Color de acento', 'Accent color')}
            hint={getText('Detalles pequeños: resaltados, franjas y etiquetas. Automático = se calcula a partir del color principal.', 'Small details: highlights, stripes and tags. Auto = derived from the primary color.')}
            value={form.accentColor}
            options={ACCENT_PALETTE}
            autoLabel={getText('Automático', 'Auto')}
            customLabel={getText('Elegir otro color', 'Pick another color')}
            onPick={(hex) => onChange('accentColor', hex)}
          />
        </div>
      </div>

      {/* Cover image */}
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
          {getText('Imagen de header', 'Header image')}
        </label>
        <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleCoverChange} />
        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          disabled={coverUploading}
          className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-gray-300 dark:border-neutral-600 bg-gray-100 dark:bg-neutral-800 transition hover:border-gray-400 disabled:opacity-60"
        >
          {form.coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.coverImageUrl} alt="Cover" className="h-full w-full object-contain" />
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-gray-400 dark:text-neutral-500">
              {getText('Subir imagen de header', 'Upload header image')}
              <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
          {coverUploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
            </div>
          )}
        </button>
      </div>

      {/* Cómo se muestra la portada en la página. Sin elección, cada plantilla usa la suya. */}
      {form.coverImageUrl && (
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
            {getText('Cómo se ve la imagen de header', 'How the header image shows')}
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              { value: '', title: getText('Automático', 'Automatic'), desc: getText('Lo que mejor va con tu plantilla.', 'What fits your template best.') },
              { value: 'band', title: getText('Imagen completa', 'Full image'), desc: getText('Se ve entera, sin recortes ni texto encima. Para flyers o arte con letras.', 'Shown whole, no cropping or text on top. For flyers or art with lettering.') },
              { value: 'overlay', title: getText('Foto de fondo', 'Background photo'), desc: getText('Llena el encabezado y tu nombre va encima. Para fotos del local o de tu gente.', 'Fills the header with your name on top. For photos of your place or people.') },
            ] as const).map((opt) => {
              const active = (form.coverDisplay ?? '') === opt.value;
              return (
                <label
                  key={opt.value || 'auto'}
                  className={`flex cursor-pointer gap-3 rounded-lg border-2 p-3 transition ${
                    active
                      ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/15 dark:border-white dark:bg-neutral-800 dark:ring-white/25'
                      : 'border-gray-200 hover:border-gray-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="coverDisplay"
                    value={opt.value}
                    checked={active}
                    onChange={() => onChange('coverDisplay', opt.value)}
                    className="mt-1 h-4 w-4 shrink-0 accent-gray-900 dark:accent-white"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white">{opt.title}</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-neutral-400">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}

      {/* On-demand fields */}
      {textField('name', getText('Nombre del negocio', 'Business name'), { maxLength: 80 })}

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
          {getText('Descripción', 'Description')}
        </label>
        <RichTextEditor
          value={(form.description as string) ?? ''}
          onChange={(html) => onChange('description', html)}
          onBlur={() => onCommit('description')}
          placeholder={getText('Cuéntale a tus clientes de qué se trata tu negocio', 'Tell customers what your business is about')}
          maxLength={500}
          getText={getText}
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-neutral-300">
          {getText('Descripción (EN)', 'Description (EN)')}
        </label>
        <RichTextEditor
          value={(form.descriptionEn as string) ?? ''}
          onChange={(html) => onChange('descriptionEn', html)}
          onBlur={() => onCommit('descriptionEn')}
          placeholder={getText('Opcional — se muestra a visitantes con inglés seleccionado', 'Optional — shown to visitors with English selected')}
          maxLength={500}
          getText={getText}
        />
      </div>
      {/* WhatsApp is edited exclusively in the Canales tab now — kept in ProfileFormState/save payload as the legacy fallback field for public rendering. */}
      {textField('contactEmail', getText('Email de contacto', 'Contact email'), {
        type: 'email',
        placeholder: 'contacto@negocio.com',
        maxLength: 100,
        note: hasEmailCanal
          ? getText(
              'Este campo está siendo reemplazado por un canal de Email activo en Canales.',
              'This field is currently being overridden by an active Email channel in Canales.',
            )
          : undefined,
      })}
      {textField('address', getText('Dirección', 'Address'), { maxLength: 150 })}

      {onGoToContenido && (
        <button
          type="button"
          onClick={onGoToContenido}
          className="flex w-full items-center gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-left text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30"
        >
          {getText(
            'Horario de atención — se configura desde la pestaña Contenido',
            'Business hours — set this from the Content tab',
          )}
          <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        onClick={onCommitAll}
        className={buttonClasses('secondary', 'md', 'w-full')}
      >
        {getText('Ver cambio en la vista previa', 'View change in preview')}
      </button>
    </div>
  );
}
