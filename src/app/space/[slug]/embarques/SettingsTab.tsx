'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import { PAYMENT_LABELS, type CargoPaymentMethod, type EmbarquesSettings, type SignupSettings } from '@/lib/embarques';
import { card, hint, input, jsonInit, label, parseAmount, primaryBtn, type Notify } from './ui';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  settings: EmbarquesSettings | null;
  /** Null = no cargó: la sección no se muestra, para no guardar un valor inventado. */
  signup: SignupSettings | null;
  notify: Notify;
  onSaved: (s: EmbarquesSettings) => void;
  onSignupSaved: (s: SignupSettings) => void;
}

const METHODS = Object.keys(PAYMENT_LABELS) as CargoPaymentMethod[];

function Switch({ title, detail, checked, disabled, onChange }: { title: string; detail: string; checked: boolean; disabled?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className={`flex items-start justify-between gap-4 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <span>
        <span className="block text-sm font-medium text-text-primary">{title}</span>
        <span className={`${hint} block`}>{detail}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-primary" />
    </label>
  );
}

export function SettingsTab({ slug, currency, settings, signup, notify, onSaved, onSignupSaved }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [form, setForm] = useState(settings);
  const [surcharge, setSurcharge] = useState(String(settings?.payAtDestinationSurcharge ?? 0));
  const [signupMode, setSignupMode] = useState(signup?.signupMode ?? null);
  const [saving, setSaving] = useState(false);

  if (!form) {
    return <p className="text-sm text-text-muted">{getText('No se pudieron cargar los ajustes. Recarga la página.', "Couldn't load the settings. Reload the page.")}</p>;
  }
  const f = form;
  const set = (patch: Partial<EmbarquesSettings>) => setForm({ ...f, ...patch });
  const has = (m: CargoPaymentMethod) => f.paymentMethods.includes(m);

  async function save() {
    const amount = surcharge.trim() ? parseAmount(surcharge) : 0;
    if (amount === null || amount < 0) {
      notify.error(getText('El recargo debe ser un número.', 'The surcharge must be a number.'));
      return;
    }
    if (f.paymentMethods.length === 0) {
      notify.error(getText('Deja al menos una forma de cobro.', 'Keep at least one payment method.'));
      return;
    }
    if (has('zelle') && !f.zelleContact?.trim()) {
      notify.error(getText('Escribe el teléfono o correo de tu Zelle.', 'Enter your Zelle phone or email.'));
      return;
    }
    if (has('cashapp') && !f.cashAppTag?.trim()) {
      notify.error(getText('Escribe tu $Cashtag.', 'Enter your $Cashtag.'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/space/${slug}/embarques/settings`,
        jsonInit('PUT', {
          payAtDestinationSurcharge: amount,
          recipientIdPolicy: f.recipientIdPolicy,
          paymentMethods: f.paymentMethods,
          zelleContact: f.zelleContact?.trim() ?? '',
          cashAppTag: f.cashAppTag?.trim() ?? '',
          hidePhoneOnClose: f.hidePhoneOnClose,
          autoNotifyNextStop: f.autoNotifyNextStop,
        }),
      );
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudieron guardar los ajustes.', "Couldn't save the settings.")));
        return;
      }
      const saved: EmbarquesSettings = await res.json();
      setForm(saved);
      setSurcharge(String(saved.payAtDestinationSurcharge));
      onSaved(saved);
      if (signup && signupMode && signupMode !== signup.signupMode) {
        // fields: null = no tocar qué datos pide el registro; se decide en otra pantalla.
        const signupRes = await fetch(
          `/api/space/${slug}/store-settings`,
          jsonInit('PUT', { signupMode, defaultPriceListId: signup.defaultPriceListId, signupNote: signup.signupNote, fields: null }),
        );
        if (!signupRes.ok) {
          notify.error(await readApiError(signupRes, getText('Lo demás se guardó, pero no el registro de clientes.', 'The rest was saved, but not the customer sign-up setting.')));
          return;
        }
        onSignupSaved(await signupRes.json());
      }
      notify.success(getText('Ajustes guardados.', 'Settings saved.'));
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={`${card} p-4`}>
        <h2 className="text-sm font-semibold">{getText('Formas de cobro', 'Payment methods')}</h2>
        <p className={hint}>{getText('Las que el chofer puede elegir en la puerta.', 'The ones the driver can choose at the door.')}</p>
        <div className="mt-3 space-y-1">
          {METHODS.map((m) => (
            <div key={m}>
              <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={has(m)}
                  onChange={(e) => set({ paymentMethods: METHODS.filter((x) => (x === m ? e.target.checked : has(x))) })}
                  className="h-5 w-5 accent-brand-primary"
                />
                {PAYMENT_LABELS[m][language]}
              </label>
              {m === 'zelle' && has(m) && (
                <label className={`${label} mb-2 ml-8`}>
                  {getText('Teléfono o correo de tu Zelle', 'Your Zelle phone or email')}
                  <input value={f.zelleContact ?? ''} onChange={(e) => set({ zelleContact: e.target.value })} className={`${input} mt-1`} />
                </label>
              )}
              {m === 'cashapp' && has(m) && (
                <label className={`${label} mb-2 ml-8`}>
                  {getText('Tu $Cashtag', 'Your $Cashtag')}
                  <input value={f.cashAppTag ?? ''} onChange={(e) => set({ cashAppTag: e.target.value })} placeholder="$minegocio" autoCapitalize="none" className={`${input} mt-1`} />
                </label>
              )}
              {m === 'pay_at_destination' && has(m) && (
                <label className={`${label} mb-2 ml-8`}>
                  {getText(`Recargo por bulto cuando paga en RD (${currency})`, `Surcharge per package when paying in DR (${currency})`)}
                  <input inputMode="decimal" value={surcharge} onChange={(e) => setSurcharge(e.target.value)} className={`${input} mt-1`} />
                </label>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className={`${card} p-4`}>
        <h2 className="text-sm font-semibold">{getText('Cédula de quien recibe', 'Recipient’s ID')}</h2>
        <div className="mt-2 space-y-1">
          {(
            [
              ['before_container', getText('Se completa antes de cargar el contenedor', 'Filled in before loading the container')],
              ['at_request', getText('Obligatoria al pedir la recogida', 'Required when requesting the pickup')],
            ] as const
          ).map(([value, text]) => (
            <label key={value} className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
              <input type="radio" name="recipientIdPolicy" checked={f.recipientIdPolicy === value} onChange={() => set({ recipientIdPolicy: value })} className="h-5 w-5 accent-brand-primary" />
              {text}
            </label>
          ))}
        </div>
      </section>

      {signupMode && (
        <section className={`${card} p-4`}>
          <h2 className="text-sm font-semibold">{getText('Cuentas de tus clientes', 'Customer accounts')}</h2>
          <p className={hint}>{getText('Con su cuenta ven sus solicitudes y el precio de cliente registrado.', 'With an account they see their requests and the registered customer price.')}</p>
          <div className="mt-2 space-y-1">
            {(
              [
                ['open', getText('Entran directo (recomendado)', 'They get in right away (recommended)')],
                ['approval', getText('Tú apruebas cada cuenta', 'You approve each account')],
              ] as const
            ).map(([value, text]) => (
              <label key={value} className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
                <input type="radio" name="signupMode" checked={signupMode === value} onChange={() => setSignupMode(value)} className="h-5 w-5 accent-brand-primary" />
                {text}
              </label>
            ))}
          </div>
        </section>
      )}

      <section className={`${card} space-y-4 p-4`}>
        <h2 className="text-sm font-semibold">{getText('Privacidad y avisos', 'Privacy and notifications')}</h2>
        <Switch
          title={getText('Ocultar el teléfono al cerrar la parada', 'Hide the phone when the stop is closed')}
          detail={getText('El chofer deja de ver el número completo del cliente.', 'The driver no longer sees the customer’s full number.')}
          checked={f.hidePhoneOnClose}
          onChange={(v) => set({ hidePhoneOnClose: v })}
        />
        <Switch
          title={getText('Avisar solo a la siguiente parada', 'Notify the next stop automatically')}
          detail={getText('Al cerrar una parada, el próximo cliente recibe “vamos en camino”.', 'When a stop is closed, the next customer gets “on our way”.')}
          checked={f.autoNotifyNextStop}
          onChange={(v) => set({ autoNotifyNextStop: v })}
        />
        <Switch
          title="WhatsApp"
          detail={getText('Todavía no está disponible. Los avisos salen por notificación del navegador y correo.', 'Not available yet. Notifications go out by browser push and email.')}
          checked={f.whatsAppEnabled}
          disabled
        />
      </section>

      <button type="button" onClick={save} disabled={saving} className={primaryBtn}>
        {saving ? getText('Guardando…', 'Saving…') : getText('Guardar ajustes', 'Save settings')}
      </button>
    </div>
  );
}
