'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { sanitizeContactValue } from '@/lib/public-contact';
import { useTranslation } from '@/hooks/useSimpleLanguage';
import { homeDisplay, homeText } from '@/lib/fonts-home';
import { onboardingTypeOf, type SignupType } from '@/lib/platform-site';
import SimpleLanguageToggle from '@/components/ui/SimpleLanguageToggle';
import ThemeToggle from '@/components/ui/ThemeToggle';

// Registro en 3 pasos, los mismos que anuncia la home nueva: tipo → tu marca → contacto.
// Qué tipos se ofrecen lo decide "Abierto al registro" de /ops/sitio (GET /api/public/signup-types); el API
// valida lo mismo al crear. Si el API no responde, se usa RESPALDO (la lista que había antes).
// Los textos se editan en /ops/sitio → Textos y medios → "Registro (/onboarding)".

const TYPE_META: Record<string, { emoji: string; examplesKey?: string }> = {
  restaurant: { emoji: '🍽️', examplesKey: 'onboarding.type.restaurant.examples' },
  barber: { emoji: '💈', examplesKey: 'onboarding.type.barber.examples' },
  service: { emoji: '🛠️', examplesKey: 'onboarding.type.service.examples' },
  retail: { emoji: '🛍️', examplesKey: 'onboarding.type.retail.examples' },
  community: { emoji: '🤝', examplesKey: 'onboarding.type.community.examples' },
  dealer: { emoji: '🚗', examplesKey: 'onboarding.type.dealer.examples' },
  creator: { emoji: '✒️' },
  professional: { emoji: '💼' },
  embarque: { emoji: '📦' },
};

const RESPALDO = ['restaurant', 'barber', 'service', 'retail', 'dealer', 'community', 'creator'];

const PALETTE = [
  { nameKey: 'onboarding.palette.blueMaalca', hex: '#045AFE' },
  { nameKey: 'onboarding.palette.oceanBlue', hex: '#0066CC' },
  { nameKey: 'onboarding.palette.indigo', hex: '#4338CA' },
  { nameKey: 'onboarding.palette.purple', hex: '#7C3AED' },
  { nameKey: 'onboarding.palette.pink', hex: '#EC4899' },
  { nameKey: 'onboarding.palette.orange', hex: '#F97316' },
  { nameKey: 'onboarding.palette.yellow', hex: '#F59E0B' },
  { nameKey: 'onboarding.palette.emeraldGreen', hex: '#10B981' },
  { nameKey: 'onboarding.palette.turquoise', hex: '#06B6D4' },
  { nameKey: 'onboarding.palette.brown', hex: '#92400E' },
  { nameKey: 'onboarding.palette.slateGray', hex: '#475569' },
  { nameKey: 'onboarding.palette.black', hex: '#171717' },
];

type Step = 'type' | 'brand' | 'contact';

const card = 'rounded-2xl border border-border bg-surface p-6 shadow-sm md:p-8';
const label = 'block text-sm font-semibold text-text-primary';
const input =
  'mt-2 w-full rounded-xl border border-border bg-surface-elevated px-3.5 py-3 text-base text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/25';

/** Color dominante del logo (ignora transparente, casi blanco, casi negro y grises). null si no hay uno claro. */
async function dominantColor(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (data[i + 3] < 200) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max > 235 && min > 235) continue;
      if (max < 25) continue;
      if (max - min < 18) continue;
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const bk = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      bk.n += 1;
      bk.r += r;
      bk.g += g;
      bk.b += b;
      buckets.set(key, bk);
    }
    let best: { n: number; r: number; g: number; b: number } | null = null;
    for (const bk of buckets.values()) if (!best || bk.n > best.n) best = bk;
    if (!best || best.n < 20) return null;
    const n = best.n;
    const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
    return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`.toUpperCase();
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// initialType: el tipo que eligió el visitante en la home ("Crear un espacio de este tipo"). Si está abierto
// al registro, el paso de tipo se salta (se puede cambiar desde el paso de marca).
export function OnboardingForm({
  invite = null,
  initialType = null,
  signupTypes = null,
}: {
  invite?: string | null;
  initialType?: string | null;
  signupTypes?: { es: SignupType[]; en: SignupType[] } | null;
} = {}) {
  const { t, language } = useTranslation();
  const router = useRouter();

  const options = useMemo(() => {
    const list = signupTypes ? (language === 'en' ? signupTypes.en : signupTypes.es) : null;
    return list
      ? list.map((s) => ({ value: onboardingTypeOf(s.businessType), summary: s.title }))
      : RESPALDO.map((value) => ({ value, summary: null as string | null }));
  }, [signupTypes, language]);

  // Con invitación de un sello el espacio es de autor: el tipo viene elegido.
  const preselected = invite ? 'creator' : (options.find((o) => o.value === initialType)?.value ?? '');

  const [showTypeStep, setShowTypeStep] = useState(!preselected);
  const [stepIndex, setStepIndex] = useState(0);
  const [type, setType] = useState(preselected);
  const [screensOnly, setScreensOnly] = useState(false);
  const [name, setName] = useState('');
  const [primaryColor, setPrimaryColor] = useState(PALETTE[0].hex);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [afterLogoFailure, setAfterLogoFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const flow: Step[] = showTypeStep ? ['type', 'brand', 'contact'] : ['brand', 'contact'];
  const step = flow[Math.min(stepIndex, flow.length - 1)];

  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    };
  }, [logoPreviewUrl]);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError(t('onboarding.error.logoTooLarge'));
      return;
    }
    setError(null);
    setLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
    const color = await dominantColor(file);
    setSuggested(color);
    if (color) setPrimaryColor(color);
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreviewUrl(null);
    setSuggested(null);
  };

  const phoneValid = phone === '' || phone.length === 10;
  const stepValid =
    (step === 'type' && type !== '') || (step === 'brand' && name.trim().length >= 2) || (step === 'contact' && phoneValid);

  const typeLabel = (value: string) => {
    const key = `onboarding.type.${value}.label`;
    const l = t(key);
    return l === key ? value : l;
  };

  const submit = () => {
    if (!name.trim() || !type || !phoneValid) return;
    setError(null);
    // Se guarda con el código de país, como antes: EE. UU. y RD comparten el +1.
    const cleanWhatsapp = phone ? sanitizeContactValue(`1${phone}`) : '';

    startTransition(async () => {
      try {
        const res = await fetch('/api/onboarding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            businessType: type,
            primaryColor,
            ...(cleanWhatsapp ? { whatsapp: cleanWhatsapp } : {}),
            ...(screensOnly ? { screensOnly: true } : {}),
          }),
        });
        if (!res.ok) {
          const body = await res.text().catch(() => res.statusText);
          throw new ApiError(res.status, body);
        }
        const data: { affiliateId: string; slug: string } = await res.json();
        track('onboarding_completed', { business_id: data.affiliateId, business_type: type });

        // El logo se sube después de crear el espacio (la ruta de subida necesita el slug). Si falla, se avisa
        // y se ofrece seguir: el espacio ya existe.
        let logoOk = true;
        if (logoFile) {
          logoOk = false;
          try {
            const fd = new FormData();
            fd.append('file', logoFile);
            fd.append('itemId', 'logo');
            const uploadRes = await fetch(`/api/space/${data.slug}/catalog/upload-image`, { method: 'POST', body: fd });
            const uploadData = await uploadRes.json().catch(() => ({}));
            if (uploadRes.ok && uploadData.url) {
              const saved = await fetch(`/api/space/${data.slug}/settings`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name.trim(), whatsapp: cleanWhatsapp, primaryColor, logoUrl: uploadData.url }),
              });
              logoOk = saved.ok;
            }
          } catch {
            logoOk = false;
          }
        }

        // Solo pantallas: el panel abre directo en Pantalla. Invitación de un sello: de vuelta a la invitación.
        const next = invite
          ? `/editorial/invitacion/${encodeURIComponent(invite)}`
          : screensOnly
            ? `/space/${data.slug}/board?new=1`
            : `/space/${data.slug}?new=1`;
        if (!logoOk) {
          setAfterLogoFailure(next);
          return;
        }
        router.push(next);
      } catch (err) {
        setError(err instanceof ApiError && err.status === 409 ? t('onboarding.error.duplicateBusiness') : t('onboarding.error.generic'));
      }
    });
  };

  const goNext = () => {
    if (!stepValid) return;
    if (stepIndex >= flow.length - 1) submit();
    else setStepIndex((s) => s + 1);
  };
  const goBack = () => setStepIndex((s) => Math.max(0, s - 1));

  const stepTitle: Record<Step, string> = {
    type: t('onboarding.v2.step.type'),
    brand: t('onboarding.v2.step.brand'),
    contact: t('onboarding.v2.step.contact'),
  };
  const progressLabel = t('onboarding.v2.stepOf').replace('{n}', String(stepIndex + 1)).replace('{total}', String(flow.length));

  return (
    <div className={`${homeDisplay.variable} ${homeText.variable} min-h-screen bg-surface-muted font-[family-name:var(--font-home-text)]`}>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-5">
          <Link href="/" aria-label="MaalCa" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/maalca-full-light.png" alt="MaalCa" width={810} height={175} className="h-7 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/maalca-full-dark.png" alt="MaalCa" width={808} height={179} className="hidden h-7 w-auto dark:block" />
          </Link>
          <div className="flex items-center gap-2">
            <SimpleLanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1100px] gap-10 px-5 py-10 md:grid-cols-[minmax(0,1fr)_320px] md:py-14">
        <div>
          <h1 className="font-[family-name:var(--font-home-display)] text-4xl font-semibold leading-tight text-text-primary md:text-5xl">
            {t('onboarding.title')}
          </h1>
          <p className="mt-3 max-w-[560px] text-base text-text-secondary md:text-lg">{t('onboarding.v2.subtitle')}</p>

          <ol className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2" aria-label={progressLabel}>
            {flow.map((s, i) => (
              <li key={s} className="flex items-center gap-2 text-sm" aria-current={i === stepIndex ? 'step' : undefined}>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    i <= stepIndex ? 'bg-brand-primary text-white' : 'border border-border text-text-muted'
                  }`}
                >
                  {i + 1}
                </span>
                <span className={i === stepIndex ? 'font-semibold text-text-primary' : 'text-text-muted'}>{stepTitle[s]}</span>
              </li>
            ))}
          </ol>

          <div className={`${card} mt-6`}>
            {afterLogoFailure ? (
              <div className="flex flex-col gap-5" role="status">
                <p className="text-base text-text-primary">{t('onboarding.v2.logoFailed')}</p>
                <button
                  type="button"
                  onClick={() => router.push(afterLogoFailure)}
                  className="inline-flex min-h-[48px] items-center justify-center self-start rounded-xl bg-brand-primary px-6 font-bold text-white hover:bg-brand-primary-hover"
                >
                  {t('onboarding.v2.goToSpace')}
                </button>
              </div>
            ) : (
              <>
                {step === 'type' && (
                  <fieldset>
                    <legend className="text-xl font-bold text-text-primary">{t('onboarding.v2.type.title')}</legend>
                    <p className="mt-1.5 text-sm text-text-secondary">{t('onboarding.v2.type.hint')}</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {options.map((o) => {
                        const meta = TYPE_META[o.value] ?? { emoji: '✦' };
                        const selected = type === o.value;
                        return (
                          <button
                            key={o.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setType(o.value)}
                            className={`flex min-h-[72px] items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors ${
                              selected ? 'border-brand-primary bg-brand-primary/10' : 'border-border bg-surface-elevated hover:border-text-secondary'
                            }`}
                          >
                            <span aria-hidden="true" className="text-2xl leading-none">
                              {meta.emoji}
                            </span>
                            <span>
                              <span className="block font-semibold text-text-primary">{typeLabel(o.value)}</span>
                              <span className="mt-0.5 block text-sm text-text-secondary">
                                {o.summary ?? (meta.examplesKey ? t(meta.examplesKey) : '')}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-dashed border-border px-4 py-3.5">
                      <input type="checkbox" className="mt-1 h-4 w-4" checked={screensOnly} onChange={(e) => setScreensOnly(e.target.checked)} />
                      <span>
                        <span className="block font-semibold text-text-primary">{t('onboarding.screensOnly.label')}</span>
                        <span className="block text-sm text-text-secondary">{t('onboarding.screensOnly.hint')}</span>
                      </span>
                    </label>
                  </fieldset>
                )}

                {step === 'brand' && (
                  <div className="flex flex-col gap-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-xl font-bold text-text-primary">{t('onboarding.v2.brand.title')}</h2>
                      {!invite && !showTypeStep && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowTypeStep(true);
                            setStepIndex(0);
                          }}
                          className="text-sm font-semibold text-brand-primary hover:underline"
                        >
                          {typeLabel(type)} · {t('onboarding.v2.type.change')}
                        </button>
                      )}
                    </div>

                    <div>
                      <label htmlFor="ob-name" className={label}>
                        {t('onboarding.step.name.label')}
                      </label>
                      <input
                        id="ob-name"
                        type="text"
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('onboarding.step.name.placeholder')}
                        maxLength={50}
                        className={input}
                      />
                    </div>

                    <div>
                      <span className={label}>{t('onboarding.v2.logo.label')}</span>
                      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleLogoChange} tabIndex={-1} />
                      <div className="mt-2 flex items-center gap-4">
                        <div className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface-elevated">
                          {logoPreviewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={logoPreviewUrl} alt="" className="h-full w-full object-contain" />
                          ) : (
                            <span aria-hidden="true" className="text-2xl text-text-muted">
                              +
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="min-h-[40px] rounded-lg border border-border px-4 text-sm font-semibold text-text-primary hover:border-text-secondary"
                          >
                            {logoFile ? t('onboarding.v2.logo.change') : t('onboarding.v2.logo.upload')}
                          </button>
                          {logoFile && (
                            <button type="button" onClick={removeLogo} className="min-h-[40px] rounded-lg px-3 text-sm text-text-secondary hover:text-text-primary">
                              {t('onboarding.v2.logo.remove')}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-text-muted">{t('onboarding.v2.logo.hint')}</p>
                    </div>

                    <fieldset>
                      <legend className={label}>{t('onboarding.v2.color.label')}</legend>
                      <div className="mt-3 flex flex-wrap items-center gap-2.5">
                        {suggested && (
                          <Swatch
                            hex={suggested}
                            title={t('onboarding.v2.color.suggested')}
                            selected={primaryColor === suggested}
                            onPick={setPrimaryColor}
                            text={t('onboarding.v2.color.suggested')}
                          />
                        )}
                        {PALETTE.map((c) => (
                          <Swatch key={c.hex} hex={c.hex} title={t(c.nameKey)} selected={primaryColor === c.hex} onPick={setPrimaryColor} />
                        ))}
                        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border px-3 text-sm text-text-secondary">
                          <input
                            type="color"
                            value={primaryColor}
                            onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                            className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          {t('onboarding.v2.color.custom')}
                        </label>
                      </div>
                    </fieldset>
                  </div>
                )}

                {step === 'contact' && (
                  <div>
                    <h2 className="text-xl font-bold text-text-primary">{t('onboarding.v2.contact.title')}</h2>
                    <label htmlFor="ob-phone" className={`${label} mt-5`}>
                      {t('onboarding.step.whatsapp.label')}
                    </label>
                    <div className="mt-2 flex items-stretch overflow-hidden rounded-xl border border-border bg-surface-elevated focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/25">
                      <span className="flex items-center border-r border-border px-3.5 text-base font-semibold text-text-secondary">+1</span>
                      <input
                        id="ob-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        autoFocus
                        value={phone}
                        // Si pegan el número con el 1 delante (11 dígitos), se quita: el +1 ya está.
                        onChange={(e) => {
                          const d = e.target.value.replace(/\D/g, '');
                          setPhone((d.length === 11 && d.startsWith('1') ? d.slice(1) : d).slice(0, 10));
                        }}
                        placeholder="809 555 1234"
                        aria-invalid={!phoneValid}
                        aria-describedby="ob-phone-hint"
                        className="w-full bg-transparent px-3.5 py-3 text-base text-text-primary placeholder:text-text-muted focus:outline-none"
                      />
                    </div>
                    <p id="ob-phone-hint" className={`mt-2 text-sm ${phoneValid ? 'text-text-secondary' : 'text-red-600'}`}>
                      {phoneValid ? t('onboarding.v2.contact.hint') : t('onboarding.v2.contact.invalid')}
                    </p>
                  </div>
                )}

                {error && (
                  <p role="alert" className="mt-5 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600">
                    {error}
                  </p>
                )}

                <div className="mt-8 flex gap-3">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={goBack}
                      disabled={pending}
                      className="min-h-[48px] rounded-xl border border-border px-5 text-sm font-semibold text-text-secondary hover:border-text-secondary disabled:opacity-50"
                    >
                      {t('onboarding.button.back')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={goNext}
                    disabled={!stepValid || pending}
                    className="min-h-[48px] flex-1 rounded-xl bg-brand-primary text-base font-bold text-white transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {pending ? t('onboarding.button.creating') : stepIndex >= flow.length - 1 ? t('onboarding.button.create') : t('onboarding.button.next')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <Preview name={name.trim() || t('onboarding.v2.preview.name')} typeLabel={type ? typeLabel(type) : ''} color={primaryColor} logo={logoPreviewUrl} t={t} />
      </main>
    </div>
  );
}

function Swatch({
  hex,
  title,
  selected,
  onPick,
  text,
}: {
  hex: string;
  title: string;
  selected: boolean;
  onPick: (hex: string) => void;
  text?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={selected}
      onClick={() => onPick(hex)}
      className={`flex h-9 items-center gap-2 rounded-full ${text ? 'border border-border pl-1 pr-3 text-sm text-text-primary' : 'w-9 justify-center'} ${
        selected ? 'ring-2 ring-brand-primary ring-offset-2 ring-offset-surface' : ''
      }`}
    >
      <span className="h-7 w-7 flex-none rounded-full border border-black/10" style={{ backgroundColor: hex }} />
      {text}
    </button>
  );
}

/** Vista previa en vivo de la página del negocio: nombre, color y logo mientras los elige. */
function Preview({ name, typeLabel, color, logo, t }: { name: string; typeLabel: string; color: string; logo: string | null; t: (k: string) => string }) {
  // Texto oscuro sobre colores claros (amarillo, turquesa) para que se lea.
  const ink = luminance(color) > 0.55 ? '#0B1020' : '#FFFFFF';
  return (
    <aside aria-label={t('onboarding.v2.preview.label')} className="md:sticky md:top-8 md:self-start">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">{t('onboarding.v2.preview.label')}</p>
      <div className="mx-auto w-full max-w-[280px] overflow-hidden rounded-[28px] border-[6px] border-[#27325A] bg-white shadow-xl">
        <div className="flex flex-col items-center gap-2 px-5 pb-5 pt-7 text-center" style={{ backgroundColor: color, color: ink }}>
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white shadow">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-full w-full object-contain p-1" />
            ) : (
              <span className="text-2xl font-bold" style={{ color }}>
                {name.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <p className="max-w-full truncate text-lg font-bold">{name}</p>
          {typeLabel && <p className="text-xs opacity-90">{typeLabel}</p>}
        </div>
        <div className="flex flex-col gap-2.5 p-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl bg-[#F4F6FF] p-2.5">
              <span className="h-10 w-10 flex-none rounded-lg bg-[#DCE3F7]" />
              <span className="flex flex-1 flex-col gap-1.5">
                <span className="h-2.5 w-3/4 rounded bg-[#B9C3E6]" />
                <span className="h-2.5 w-1/3 rounded bg-[#DCE3F7]" />
              </span>
            </div>
          ))}
          <span className="mt-1 flex h-10 items-center justify-center rounded-xl text-sm font-bold" style={{ backgroundColor: color, color: ink }}>
            {t('onboarding.v2.preview.order')}
          </span>
        </div>
      </div>
      <p className="mx-auto mt-3 max-w-[280px] text-center text-xs text-text-muted">{t('onboarding.v2.preview.note')}</p>
    </aside>
  );
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
