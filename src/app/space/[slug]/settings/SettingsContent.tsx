'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { isPaidPlan } from '@/lib/plan-limits';
import { hasAppointments } from '@/lib/appointment-capable';
import { PlanPicker } from '@/components/space/billing/PlanPicker';
import { ExtraScreensControl } from '@/components/space/billing/ExtraScreensControl';
import { planKey, priceOf, publicPlanName, useBillingSummary } from '@/lib/billing';
import { ReceivablesSettingsCard } from './ReceivablesSettingsCard';
import { NotificationSettingsCard } from './NotificationSettingsCard';

interface Props {
  slug: string;
  plan: 'free' | 'entrepreneur' | 'enterprise';
  planStatus: string;
  trialDaysRemaining: number | null;
  currency: 'USD' | 'DOP';
  businessLanguage?: 'es' | 'en';
  /** 'business' = la primera visita a la página pública abre en el idioma del negocio, no en el del navegador. */
  languagePolicy?: 'business' | 'visitor';
  businessType?: string | null;
  zoomLink?: string | null;
  showReceivablesSettings?: boolean;
}

export function SettingsContent({ slug, plan, trialDaysRemaining, currency: initialCurrency, businessLanguage: initialBizLanguage = 'es', languagePolicy: initialLanguagePolicy = 'visitor', businessType, zoomLink: initialZoomLink, showReceivablesSettings = false }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const upgraded = searchParams.get('upgraded') === 'true';
  const canceled = searchParams.get('canceled') === 'true';
  const suggestedExtras = Math.max(0, Number(searchParams.get('extraScreens') ?? 0) || 0);
  const { summary, setSummary } = useBillingSummary(slug);
  const planName = publicPlanName(plan, language);

  const pollCount = useRef(0);

  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  async function handleManageBilling() {
    setPortalLoading(true);
    setPortalError(null);
    try {
      const origin = window.location.origin;
      const res = await fetch(`/api/space/${slug}/billing/portal-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnUrl: `${origin}/space/${slug}/settings` }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        const detail = data?.error?.message as string | undefined;
        throw new Error(
          detail ??
            getText(
              'No pudimos abrir el portal de facturación. Intenta de nuevo.',
              "We couldn't open the billing portal. Please try again.",
            ),
        );
      }
      window.location.href = data.url;
    } catch (e) {
      setPortalError(e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.'));
      setPortalLoading(false);
    }
  }

  // Stripe Connect — cuenta donde el afiliado recibe el dinero de SUS clientes.
  // Distinta de la suscripción de arriba. Solo aplica a plan Growth.
  const [connectStatus, setConnectStatus] = useState<{
    connected: boolean;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
    detailsSubmitted: boolean;
    country: string | null;
    transfersEnabled: boolean;
  } | null>(null);
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  // Solo se usa una vez, antes de la primera conexión — Stripe no permite cambiar el país
  // de una cuenta conectada después de creada, así que no se vuelve a pedir.
  const [countryChoice, setCountryChoice] = useState('US');

  useEffect(() => {
    if (!isPaidPlan(plan) && businessType !== 'Creator' && businessType !== 'Publisher') return;
    let cancelled = false;
    fetch(`/api/space/${slug}/connect/status`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setConnectStatus({
          connected: !!data?.connected,
          chargesEnabled: !!data?.chargesEnabled,
          payoutsEnabled: !!data?.payoutsEnabled,
          detailsSubmitted: !!data?.detailsSubmitted,
          country: data?.country ?? null,
          transfersEnabled: !!data?.transfersEnabled,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [plan, slug]);

  async function handleConnectPayments() {
    setConnectLoading(true);
    setConnectError(null);
    try {
      // Primera vez conectando y todavía sin país guardado: lo fijamos antes de crear la
      // cuenta en Stripe, porque después no se puede cambiar. Si este PATCH falla, no seguimos
      // al onboarding-link — el backend ahora rechaza crear la cuenta sin país (ya no adivina
      // "US"), así que seguir de largo solo produciría un segundo error menos claro.
      if (!connectStatus?.connected && !connectStatus?.country) {
        const countryRes = await fetch(`/api/space/${slug}/settings`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ country: countryChoice }),
        });
        if (!countryRes.ok) {
          throw new Error(
            getText(
              'No pudimos guardar el país del negocio. Intenta de nuevo.',
              "We couldn't save the business country. Please try again.",
            ),
          );
        }
      }
      const origin = window.location.origin;
      const res = await fetch(`/api/space/${slug}/connect/onboarding-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          returnUrl: `${origin}/space/${slug}/settings?connected=true`,
          refreshUrl: `${origin}/space/${slug}/settings`,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        // Muestra el mensaje real de Stripe/backend cuando viene (error.message), en vez de
        // un genérico siempre igual — así se puede diagnosticar sin tener que ir a los logs.
        const detail = data?.error?.message as string | undefined;
        throw new Error(
          detail ??
            getText(
              'No pudimos iniciar la conexión con Stripe. Intenta de nuevo.',
              "We couldn't start the Stripe connection. Please try again.",
            ),
        );
      }
      window.location.href = data.url;
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.'));
      setConnectLoading(false);
    }
  }

  // Stripe's webhook flips the plan async — right after a successful checkout the
  // affiliate is still "free" here for a few seconds. Poll the server component's
  // data (via router.refresh) until the plan updates, capped so it doesn't spin forever
  // if the webhook is misconfigured.
  useEffect(() => {
    if (!upgraded || isPaidPlan(plan)) return;
    if (pollCount.current >= 8) return;

    const timer = setTimeout(() => {
      pollCount.current += 1;
      router.refresh();
    }, 3000);

    return () => clearTimeout(timer);
  }, [upgraded, plan, router]);

  // Autores y sellos conectan Stripe aunque estén en Starter: ahí reciben ventas directas y su parte al momento.
  const literary = businessType === 'Creator' || businessType === 'Publisher';
  const showConnect = isPaidPlan(plan) || literary;
  // Exonerado por MaalCa: el plan no se cobra (ver BillingExemptControl en /ops).
  const exempt = !!summary?.exemptReason;
  const trialExpired = !isPaidPlan(plan) && trialDaysRemaining !== null && trialDaysRemaining <= 0;

  // Link fijo de la sala de reuniones (Zoom, Meet, Teams — el campo acepta cualquier URL).
  // Antes estaba limitado a businessType === 'Service', así que una barbería con agenda no
  // podía ofrecer una consulta virtual aunque el motor ya lo soportaba. Ahora el criterio es
  // "¿este tipo de negocio tiene agenda de citas?", compartido con el catálogo — ver
  // lib/appointment-capable.ts.
  const showMeetingLink = hasAppointments(businessType);
  const [zoomLink, setZoomLink] = useState(initialZoomLink ?? '');
  const [zoomSaving, setZoomSaving] = useState(false);
  const [zoomError, setZoomError] = useState<string | null>(null);

  async function handleSaveZoomLink() {
    setZoomSaving(true);
    setZoomError(null);
    try {
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zoomLink: zoomLink.trim() }),
      });
      if (!res.ok) throw new Error();
      toast.success(getText('Link de reunión guardado.', 'Meeting link saved.'));
    } catch {
      setZoomError(getText('No pudimos guardar el link. Intenta de nuevo.', "We couldn't save the link. Please try again."));
      toast.error(getText('No pudimos guardar el link.', "Couldn't save the link."));
    } finally {
      setZoomSaving(false);
    }
  }

  // Moneda en la que el negocio muestra sus precios — no depende de plan ni de Stripe Connect
  // (ese es Country, que es para dónde llega el dinero). Cualquier dueño la puede cambiar.
  const [currency, setCurrency] = useState<'USD' | 'DOP'>(initialCurrency);
  // Negocio en pesos (RD): el plan se acuerda y factura con MaalCa en pesos, no por la suscripción de Stripe en dólares.
  const billedInPesos = currency === 'DOP';
  const [bizLanguage, setBizLanguage] = useState<'es' | 'en'>(initialBizLanguage);
  const [bizLanguageSaving, setBizLanguageSaving] = useState(false);
  const [languagePolicy, setLanguagePolicy] = useState<'business' | 'visitor'>(initialLanguagePolicy);

  async function handleLanguagePolicyChange(next: 'business' | 'visitor') {
    const prev = languagePolicy;
    setLanguagePolicy(next);
    setBizLanguageSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ languagePolicy: next }),
      });
      if (!res.ok) throw new Error();
      toast.success(getText('Listo. Tu página abre así desde ahora.', 'Done. Your page opens this way from now on.'));
    } catch {
      setLanguagePolicy(prev);
      toast.error(getText('No pudimos guardar el cambio.', "Couldn't save the change."));
    } finally {
      setBizLanguageSaving(false);
    }
  }

  async function handleBizLanguageChange(next: 'es' | 'en') {
    const prev = bizLanguage;
    setBizLanguage(next);
    setBizLanguageSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: next }),
      });
      if (!res.ok) throw new Error();
      toast.success(getText('Idioma del negocio actualizado.', 'Business language updated.'));
    } catch {
      setBizLanguage(prev);
      toast.error(getText('No pudimos guardar el idioma.', "Couldn't save the language."));
    } finally {
      setBizLanguageSaving(false);
    }
  }
  const [currencySaving, setCurrencySaving] = useState(false);
  const [currencyError, setCurrencyError] = useState<string | null>(null);

  async function handleCurrencyChange(next: 'USD' | 'DOP') {
    const prev = currency;
    setCurrency(next);
    setCurrencySaving(true);
    setCurrencyError(null);
    try {
      const res = await fetch(`/api/space/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency: next }),
      });
      if (!res.ok) throw new Error();
      toast.success(getText('Moneda actualizada.', 'Currency updated.'));
    } catch {
      setCurrency(prev);
      setCurrencyError(
        getText('No pudimos guardar la moneda. Intenta de nuevo.', "We couldn't save the currency. Please try again."),
      );
      toast.error(getText('No pudimos guardar la moneda.', "Couldn't save the currency."));
    } finally {
      setCurrencySaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <div className="px-6 py-12">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
          {getText('Tu espacio', 'Your space')}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
          {getText('Facturación y plan', 'Billing and plan')}
        </h1>

        <ModuleIntro
          id="settings"
          className="mt-3 max-w-3xl"
          summary={getText(
            'Aquí manejas tu plan y lo básico de tu espacio: idioma, moneda, avisos y modo prueba.',
            'Here you manage your plan and your space’s basics: language, currency, notifications and test mode.',
          )}
          steps={[
            getText('En Plan actual ves tu plan; cámbialo en Elige tu plan o con Administrar suscripción y facturas.', 'Current plan shows your plan; change it under Choose your plan or with Manage subscription & invoices.'),
            getText('Idioma del negocio y Moneda se guardan apenas eliges una opción.', 'Business language and Currency are saved as soon as you pick an option.'),
            getText('En Avisos, pon tu Correo para avisos del negocio y toca Guardar correo.', 'In Notifications, enter your Business notification email and tap Save email.'),
            getText('Para probar tu flujo, toca Encender modo prueba por 24 horas: los correos a clientes te llegan a ti.', 'To test your flow, tap Turn on test mode for 24 hours: customer emails come to you instead.'),
          ]}
        />

        {upgraded && (
          <div className="mt-6 max-w-3xl rounded-lg border border-green-200 dark:border-green-900/40 bg-green-50 dark:bg-green-900/20 px-4 py-3">
            <p className="text-sm text-green-700 dark:text-green-400">
              {isPaidPlan(plan)
                ? getText(`¡Listo! Ya estás en el plan ${planName}. 🎉`, `You're all set on the ${planName} plan. 🎉`)
                : getText(
                    'Pago recibido — estamos activando tu plan, puede tardar unos segundos.',
                    'Payment received — activating your plan, this can take a few seconds.',
                  )}
            </p>
          </div>
        )}

        {canceled && (
          <div className="mt-6 max-w-3xl rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3">
            <p className="text-sm text-gray-600 dark:text-neutral-400">
              {getText('Pago cancelado — no se te hizo ningún cargo.', 'Checkout canceled — you were not charged.')}
            </p>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {/* Current plan card */}
          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">
                  {getText('Plan actual', 'Current plan')}
                </p>
                <p className="mt-1 text-lg font-bold">
                  {isPaidPlan(plan) ? planName : getText('Starter (30 días gratis)', 'Starter (30-day free trial)')}
                </p>
              </div>
              {isPaidPlan(plan) && !billedInPesos && exempt && (
                <span className="rounded-full bg-brand-primary/10 px-3 py-1 text-xs font-medium text-brand-primary">
                  {getText('Exonerado', 'Exempt')}
                </span>
              )}
              {isPaidPlan(plan) && !billedInPesos && !exempt && (
                <span className="rounded-full bg-brand-primary/10 px-3 py-1 text-xs font-medium text-brand-primary">
                  ${priceOf(summary, planKey(String(plan).toLowerCase() === 'enterprise' ? 'Enterprise' : 'Entrepreneur', summary?.interval ?? 'month'))}/{summary?.interval === 'year' ? getText('año', 'yr') : getText('mes', 'mo')}
                </span>
              )}
            </div>

            {!isPaidPlan(plan) && (
              <p className={`mt-3 text-sm ${trialExpired ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-neutral-400'}`}>
                {trialExpired
                  ? getText('Tu período gratuito de 30 días terminó.', 'Your 30-day free trial has ended.')
                  : trialDaysRemaining !== null
                  ? getText(
                      `Te quedan ${trialDaysRemaining} día${trialDaysRemaining === 1 ? '' : 's'} de tu período gratuito.`,
                      `${trialDaysRemaining} day${trialDaysRemaining === 1 ? '' : 's'} left in your free trial.`,
                    )
                  : null}
              </p>
            )}

            {isPaidPlan(plan) && (
              <>
                {billedInPesos ? (
                  <p className="mt-4 rounded-xl bg-gray-50 p-3 text-sm text-gray-600 dark:bg-neutral-800 dark:text-neutral-300">
                    {getText(
                      'Tu plan se acuerda y se factura en pesos directamente con MaalCa. Para cambiar de plan o módulos, escríbenos.',
                      'Your plan is agreed and billed in pesos directly with MaalCa. To change plan or modules, contact us.',
                    )}
                  </p>
                ) : exempt ? (
                  <>
                  {/* Exonerado por MaalCa (ver BillingExemptControl en /ops): el plan no se cobra. Si contrató
                      pantallas extra sí tiene suscripción de Stripe, y ahí se administran. */}
                  <p className="mt-4 rounded-xl bg-brand-primary/5 p-3 text-sm text-gray-600 dark:text-neutral-300">
                    {summary?.exemptReason === 'Community'
                      ? getText(
                          'Exonerado — MaalCa Comunidad. Tu plan no tiene costo: sin mensualidad ni setup, con 1 pantalla incluida. Las pantallas adicionales se cobran normal.',
                          'Exempt — MaalCa Community. Your plan is free: no monthly fee or setup, with 1 screen included. Additional screens are billed as usual.',
                        )
                      : getText(
                          'Exonerado — cortesía de MaalCa. Tu plan no tiene costo: sin mensualidad ni setup, con 1 pantalla incluida. Las pantallas adicionales se cobran normal.',
                          'Exempt — courtesy of MaalCa. Your plan is free: no monthly fee or setup, with 1 screen included. Additional screens are billed as usual.',
                        )}
                  </p>
                  {summary?.hasSubscription && (
                    <button
                      onClick={handleManageBilling}
                      disabled={portalLoading}
                      className="mt-3 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
                    >
                      {portalLoading
                        ? getText('Redirigiendo a Stripe...', 'Redirecting to Stripe...')
                        : getText('Administrar pantallas y facturas', 'Manage screens & invoices')}
                    </button>
                  )}
                  {portalError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{portalError}</p>}
                  </>
                ) : (
                <>
                <button
                  onClick={handleManageBilling}
                  disabled={portalLoading}
                  className="mt-4 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
                >
                  {portalLoading
                    ? getText('Redirigiendo a Stripe...', 'Redirecting to Stripe...')
                    : getText('Administrar suscripción y facturas', 'Manage subscription & invoices')}
                </button>
                {portalError && (
                  <p className="mt-2 text-xs text-red-600 dark:text-red-400">{portalError}</p>
                )}
                </>
                )}
                {summary && (
                  <div className="mt-4 space-y-3">
                    <p className="text-sm text-gray-600 dark:text-neutral-300">
                      {getText(
                        `Pantallas: usas ${summary.screensUsed} de ${summary.screenAllowance}.`,
                        `Screens: using ${summary.screensUsed} of ${summary.screenAllowance}.`,
                      )}
                    </p>
                    {!billedInPesos && (
                      <ExtraScreensControl slug={slug} summary={summary} onUpdated={setSummary} />
                    )}
                  </div>
                )}
                <p className="mt-2 text-xs text-gray-400 dark:text-neutral-500">
                  {getText('¿Dudas? Escríbenos a hello@maalca.com.', 'Questions? Email us at hello@maalca.com.')}
                </p>
              </>
            )}
          </div>

          {/* Idioma del negocio — idioma inicial de la página pública y de los correos a tus clientes */}
          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
            <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">
              {getText('Idioma del negocio', 'Business language')}
            </p>
            <p className="mt-1 text-sm text-gray-600 dark:text-neutral-300">
              {getText(
                'Idioma principal de tu página pública (los visitantes pueden cambiarlo) y de los correos que reciben tus clientes.',
                'Main language of your public page (visitors can switch it) and of the emails your customers receive.',
              )}
            </p>
            <select
              value={bizLanguage}
              disabled={bizLanguageSaving}
              onChange={(e) => handleBizLanguageChange(e.target.value as 'es' | 'en')}
              className="mt-4 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
            <label className="mt-4 flex items-start gap-2 text-sm text-gray-700 dark:text-neutral-200">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 dark:border-neutral-600"
                checked={languagePolicy === 'business'}
                disabled={bizLanguageSaving}
                onChange={(e) => handleLanguagePolicyChange(e.target.checked ? 'business' : 'visitor')}
              />
              <span>
                {getText(
                  `Abrir siempre en ${bizLanguage === 'en' ? 'inglés' : 'español'}, aunque el teléfono del visitante esté en otro idioma`,
                  `Always open in ${bizLanguage === 'en' ? 'English' : 'Spanish'}, even if the visitor's phone is set to another language`,
                )}
                <span className="mt-0.5 block text-xs text-gray-500 dark:text-neutral-400">
                  {getText(
                    'El visitante puede cambiarlo con ES / EN y su elección se recuerda en tu página. Sin marcar, la página abre en el idioma del teléfono del visitante.',
                    "The visitor can switch with ES / EN and their choice is remembered on your page. Unchecked, the page opens in the visitor's phone language.",
                  )}
                </span>
              </span>
            </label>
          </div>

          {/* Moneda — visible en todos los planes, independiente de Stripe Connect */}
          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
            <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">
              {getText('Moneda', 'Currency')}
            </p>
            <p className="mt-1 text-sm text-gray-600 dark:text-neutral-300">
              {getText(
                'En qué moneda le muestras los precios a tus clientes — catálogo, página pública y canales.',
                'What currency your prices are shown in to customers — catalog, public page, and channels.',
              )}
            </p>
            <select
              value={currency}
              disabled={currencySaving}
              onChange={(e) => handleCurrencyChange(e.target.value as 'USD' | 'DOP')}
              className="mt-4 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm disabled:opacity-50"
            >
              <option value="USD">{getText('Dólares (USD)', 'US Dollars (USD)')}</option>
              <option value="DOP">{getText('Pesos dominicanos (DOP)', 'Dominican Pesos (DOP)')}</option>
            </select>
            {currencyError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{currencyError}</p>}
          </div>

          {/* Link de la sala de reuniones — se adjunta a toda cita marcada como virtual
              (ver Service.Modality y Appointment.IsVirtual). El campo acepta cualquier URL,
              no solo Zoom. */}
          {showMeetingLink && (
          <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
            <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">
              {getText('Reuniones virtuales', 'Virtual meetings')}
            </p>
            <p className="mt-1 text-sm text-gray-600 dark:text-neutral-300">
              {getText(
                'Pega el link de tu sala de reuniones (Zoom, Google Meet, Teams). Se incluye automáticamente en el correo y en la invitación de calendario de cada cita que el cliente reserve como virtual.',
                'Paste your meeting room link (Zoom, Google Meet, Teams). It is automatically included in the email and calendar invite for every appointment the client books as virtual.',
              )}
            </p>
            <input
              type="url"
              value={zoomLink}
              onChange={(e) => setZoomLink(e.target.value)}
              disabled={zoomSaving}
              placeholder="https://meet.google.com/... · https://zoom.us/j/..."
              className="mt-4 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm disabled:opacity-50"
            />
            <button
              onClick={handleSaveZoomLink}
              disabled={zoomSaving}
              className="mt-3 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
            >
              {zoomSaving ? getText('Guardando...', 'Saving...') : getText('Guardar link', 'Save link')}
            </button>
            {zoomError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{zoomError}</p>}
            <p className="mt-3 text-xs text-gray-400 dark:text-neutral-500">
              {getText(
                'Es una sala fija: todas tus citas virtuales usan este mismo link. Deja un margen entre citas para no cruzarte con el cliente anterior.',
                'This is a fixed room: all your virtual appointments use this same link. Leave a gap between appointments so you do not overlap with the previous client.',
              )}
            </p>
          </div>
          )}

          {/* Avisos: correo de avisos del dueño y modo prueba (todo tipo de negocio) */}
          <NotificationSettingsCard slug={slug} />

          {/* Cobros e impuestos de las facturas de reparto/contratos (módulos contracts/routes) */}
          {showReceivablesSettings && <ReceivablesSettingsCard slug={slug} />}

          {/* Stripe Connect — recibir pagos de tus propios clientes */}
          {showConnect && (
            <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
              <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">
                {getText('Recibir pagos', 'Accept payments')}
              </p>
              <p className="mt-1 text-sm text-gray-600 dark:text-neutral-300">
                {getText(
                  'Conecta tu cuenta de Stripe para cobrar a tus clientes con tarjeta, Apple Pay y Google Pay — el dinero va directo a tu cuenta.',
                  'Connect your Stripe account to charge your customers with card, Apple Pay, and Google Pay — the money goes straight to your account.',
                )}
              </p>

              {connectStatus === null ? (
                // Antes de que resuelva el fetch a /connect/status, connectStatus?.connected y
                // connectStatus?.country son ambos undefined → !undefined = true, así que sin
                // este guard el selector de país se renderizaba de una y luego desaparecía en
                // cuanto llegaba el estado real (si ya había país/cuenta guardados) — un
                // parpadeo confuso ("se esconde justo cuando entras"). Un skeleton evita el flash.
                <div className="mt-4 h-16 animate-pulse rounded-lg bg-gray-100 dark:bg-neutral-800" />
              ) : connectStatus.chargesEnabled ? (
                <>
                <p className="mt-4 flex items-center gap-2 text-sm font-medium text-green-600 dark:text-green-400">
                  <span>✓</span>
                  {getText('Cuenta conectada — ya puedes recibir pagos.', 'Account connected — you can accept payments.')}
                </p>
                {literary && (
                  <p className={`mt-2 text-sm ${connectStatus.transfersEnabled ? 'text-green-600 dark:text-green-400' : 'text-gray-600 dark:text-neutral-300'}`}>
                    {connectStatus.transfersEnabled
                      ? getText('✓ Reparto al momento activo: en las ventas directas de un sello, tu parte llega sola a esta cuenta.', '✓ Instant split on: on an imprint’s direct sales, your share lands in this account automatically.')
                      : connectStatus.country && !['US', 'CA', 'GB', 'CH'].includes(connectStatus.country) && connectStatus.country.length === 2 && !['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LI','LT','LU','MT','NL','NO','PL','PT','RO','SK','SI','ES','SE','IS','GI'].includes(connectStatus.country)
                        ? getText('Reparto al momento: Stripe todavía no transfiere a cuentas de tu país. Tu parte de las ventas directas de un sello te la paga el sello por estado de cuenta.', 'Instant split: Stripe does not transfer to accounts in your country yet. The imprint pays your share of direct sales through your statement.')
                        : getText('Reparto al momento: Stripe está revisando la capacidad de recibir transferencias. Si te pide datos, termínalos con el botón de abajo.', 'Instant split: Stripe is reviewing your ability to receive transfers. If it asks for details, finish them with the button below.')}
                  </p>
                )}
                {literary && !connectStatus.transfersEnabled && (
                  <button onClick={handleConnectPayments} disabled={connectLoading}
                    className="mt-3 rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium text-gray-900 dark:text-white transition hover:border-brand-primary hover:text-brand-primary disabled:opacity-50">
                    {connectLoading ? getText('Redirigiendo a Stripe...', 'Redirecting to Stripe...') : getText('Completar datos en Stripe', 'Complete details on Stripe')}
                  </button>
                )}
                </>
              ) : (
                <>
                  {!connectStatus?.connected && !connectStatus?.country && (
                    <div className="mt-4">
                      <label className="text-xs font-medium text-gray-500 dark:text-neutral-400">
                        {getText(
                          'País de tu negocio (no se puede cambiar después)',
                          "Your business's country (can't be changed later)",
                        )}
                      </label>
                      <select
                        value={countryChoice}
                        onChange={(e) => setCountryChoice(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm"
                      >
                        <option value="US">{getText('Estados Unidos', 'United States')}</option>
                        <option value="DO">{getText('República Dominicana', 'Dominican Republic')}</option>
                        <option value="PR">{getText('Puerto Rico', 'Puerto Rico')}</option>
                        <option value="MX">{getText('México', 'Mexico')}</option>
                        <option value="ES">{getText('España', 'Spain')}</option>
                        <option value="CA">{getText('Canadá', 'Canada')}</option>
                      </select>
                    </div>
                  )}
                  {connectError && (
                    <p className="mt-4 text-sm text-red-600 dark:text-red-400">{connectError}</p>
                  )}
                  <button
                    onClick={handleConnectPayments}
                    disabled={connectLoading}
                    className="mt-4 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-3 text-sm font-medium text-gray-900 dark:text-white transition hover:border-brand-primary hover:text-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {connectLoading
                      ? getText('Redirigiendo a Stripe...', 'Redirecting to Stripe...')
                      : connectStatus?.connected
                      ? getText('Terminar configuración en Stripe', 'Finish setup on Stripe')
                      : getText('Conectar cuenta para recibir pagos', 'Connect account to accept payments')}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Elegir plan → Stripe Checkout */}
          {!isPaidPlan(plan) && (
            <div id="plan" className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 lg:col-span-2">
              <p className="text-sm font-semibold">{getText('Elige tu plan', 'Choose your plan')}</p>
              <p className="mt-1 mb-4 text-xs text-gray-500 dark:text-neutral-400">
                {getText('Pagas con tarjeta en Stripe. Cambias o cancelas cuando quieras.', 'Pay by card on Stripe. Change or cancel anytime.')}
              </p>
              <PlanPicker
                slug={slug}
                summary={summary}
                successPath={`/space/${slug}/settings?upgraded=true`}
                cancelPath={`/space/${slug}/settings?canceled=true`}
                defaultExtraScreens={suggestedExtras}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
