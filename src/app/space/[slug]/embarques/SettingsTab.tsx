'use client';

// Ajustes de Embarques: cobro en la puerta, datos que se piden, registro de clientes y avisos.
import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import { PAYMENT_LABELS, PAYMENT_METHODS, type EmbarquesSettings, type PickupPaymentMethod, type SignupSettings } from '@/lib/embarques';
import { input, label, mutedChip, panel, primaryBtn, type Notify } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  settings: EmbarquesSettings;
  signup: SignupSettings | null;
  notify: Notify;
  onSaved: (s: EmbarquesSettings) => void;
  onSignupSaved: (s: SignupSettings) => void;
}

export function SettingsTab({ slug, currency, settings, signup, notify, onSaved, onSignupSaved }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [form, setForm] = useState(settings);
  const [surcharge, setSurcharge] = useState(String(settings.payAtDestinationSurcharge));
  const [mode, setMode] = useState(signup?.signupMode ?? null);
  const [saving, setSaving] = useState(false);

  const has = (m: PickupPaymentMethod) => form.paymentMethods.includes(m);
  const patch = (p: Partial<EmbarquesSettings>) => setForm((prev) => ({ ...prev, ...p }));

  async function put<T>(path: string, body: unknown): Promise<T | null> {
    const res = await fetch(`/api/space/${slug}/${path}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) return res.json();
    notify.error(await readApiError(res, getText('No se pudieron guardar los ajustes.', "Couldn't save the settings.")));
    return null;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (form.paymentMethods.length === 0) return notify.error(getText('Deja al menos una forma de cobro.', 'Keep at least one payment method.'));
    if (has('zelle') && !form.zelleContact?.trim()) return notify.error(getText('Escribe el correo o teléfono de tu Zelle.', 'Enter the email or phone for your Zelle.'));
    if (has('cashapp') && !form.cashAppTag?.trim()) return notify.error(getText('Escribe tu $Cashtag.', 'Enter your $Cashtag.'));
    setSaving(true);
    try {
      const saved = await put<EmbarquesSettings>('embarques/settings', {
        payAtDestinationSurcharge: Number(surcharge) || 0,
        recipientIdPolicy: form.recipientIdPolicy,
        paymentMethods: form.paymentMethods,
        zelleContact: form.zelleContact?.trim() ?? '',
        cashAppTag: form.cashAppTag?.trim() ?? '',
        hidePhoneOnClose: form.hidePhoneOnClose,
        autoNotifyNextStop: form.autoNotifyNextStop,
      });
      if (!saved) return;
      setForm(saved);
      setSurcharge(String(saved.payAtDestinationSurcharge));
      onSaved(saved);
      if (signup && mode && mode !== signup.signupMode) {
        // fields: null = no tocar qué pide el registro (se decide en otra pantalla).
        const savedSignup = await put<SignupSettings>('store-settings', { signupMode: mode, defaultPriceListId: signup.defaultPriceListId, signupNote: signup.signupNote, fields: null });
        if (!savedSignup) return;
        onSignupSaved(savedSignup);
      }
      notify.success(getText('Ajustes guardados.', 'Settings saved.'));
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  const check = (title: string, help: string, checked: boolean, onChange: ((v: boolean) => void) | null, badge?: string) => (
    <label className={`flex items-start gap-3 py-2 ${onChange ? 'cursor-pointer' : 'opacity-70'}`}>
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand-primary)]" checked={checked} disabled={!onChange} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="min-w-0">
        <span className="text-sm font-medium">{title} {badge && <span className={mutedChip}>{badge}</span>}</span>
        <span className="block text-xs text-text-muted">{help}</span>
      </span>
    </label>
  );
  const radio = (name: string, title: string, help: string, checked: boolean, onChange: () => void, badge?: string) => (
    <label className="flex cursor-pointer items-start gap-3 py-2">
      <input type="radio" name={name} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand-primary)]" checked={checked} onChange={onChange} />
      <span className="min-w-0">
        <span className="text-sm font-medium">{title} {badge && <span className={mutedChip}>{badge}</span>}</span>
        <span className="block text-xs text-text-muted">{help}</span>
      </span>
    </label>
  );

  const METHOD_HELP: Record<PickupPaymentMethod, string> = {
    cash: getText('Entra al cuadre como cobrado.', 'Counts as collected.'),
    transfer: getText('Entra al cuadre como cobrado.', 'Counts as collected.'),
    zelle: getText('El chofer guarda la referencia o la foto y tú confirmas cuando lo veas en tu banco.', 'The driver saves the reference or a photo and you confirm once you see it in your bank.'),
    cashapp: getText('El chofer muestra el QR de tu $Cashtag y tú confirmas cuando te llegue.', 'The driver shows the QR for your $Cashtag and you confirm once it arrives.'),
    pay_at_destination: getText('Se cobra al entregar. En el cuadre sale aparte.', 'Collected on delivery. Shown separately in the reconciliation.'),
  };

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <section className={panel}>
        <h2 className="text-base font-semibold">{getText('Formas de cobro en la puerta', 'Payment methods at the door')}</h2>
        <div className="mt-2 divide-y divide-border">
          {PAYMENT_METHODS.map((m) => (
            <div key={m}>
              {check(
                getText(PAYMENT_LABELS[m].es, PAYMENT_LABELS[m].en), METHOD_HELP[m], has(m),
                (on) => patch({ paymentMethods: PAYMENT_METHODS.filter((x) => (x === m ? on : has(x))) }),
              )}
              {m === 'zelle' && has('zelle') && (
                <label className="mb-3 ml-8 block max-w-sm">
                  <span className={label}>{getText('Correo o teléfono de tu Zelle', 'Email or phone for your Zelle')}</span>
                  <input className={input} value={form.zelleContact ?? ''} onChange={(e) => patch({ zelleContact: e.target.value })} />
                </label>
              )}
              {m === 'cashapp' && has('cashapp') && (
                <label className="mb-3 ml-8 block max-w-sm">
                  <span className={label}>{getText('Tu $Cashtag', 'Your $Cashtag')}</span>
                  <input className={input} value={form.cashAppTag ?? ''} placeholder="$TuNegocio" onChange={(e) => patch({ cashAppTag: e.target.value })} />
                </label>
              )}
              {m === 'pay_at_destination' && has('pay_at_destination') && (
                <label className="mb-3 ml-8 block max-w-sm">
                  <span className={label}>{getText('Recargo por bulto', 'Surcharge per package')} ({currency})</span>
                  <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={surcharge} onChange={(e) => setSurcharge(e.target.value)} />
                </label>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className={panel}>
        <h2 className="text-base font-semibold">{getText('Cédula de quien recibe', "Recipient's ID")}</h2>
        <div className="mt-2">
          {radio('id-policy', getText('Antes de cargar el contenedor', 'Before loading the container'), getText('La solicitud entra sin ella y la completas después.', 'The request comes in without it and you add it later.'), form.recipientIdPolicy === 'before_container', () => patch({ recipientIdPolicy: 'before_container' }))}
          {radio('id-policy', getText('Al hacer la solicitud', 'With the request'), getText('Sin cédula no se puede enviar el formulario.', "The form can't be sent without it."), form.recipientIdPolicy === 'at_request', () => patch({ recipientIdPolicy: 'at_request' }))}
        </div>
      </section>

      {mode && (
        <section className={panel}>
          <h2 className="text-base font-semibold">{getText('Cuentas de tus clientes', 'Customer accounts')}</h2>
          <p className="mt-1 text-xs text-text-muted">{getText('Al crear su cuenta ven sus solicitudes y el precio de cliente registrado.', 'With an account they see their requests and the registered customer price.')}</p>
          <div className="mt-2">
            {radio('signup-mode', getText('Entran directo', 'They get in right away'), getText('Quien se registra queda activo y su solicitud pasa a su cuenta en el momento.', 'Whoever signs up is active and their request moves to their account immediately.'), mode === 'open', () => setMode('open'), getText('Recomendado', 'Recommended'))}
            {radio('signup-mode', getText('Con tu aprobación', 'With your approval'), getText('Revisas cada cuenta. Hasta que la apruebes, la persona no ve el precio de registrado.', "You review each account. Until you approve it, they don't see the registered price."), mode === 'approval', () => setMode('approval'))}
          </div>
        </section>
      )}

      <section className={panel}>
        <h2 className="text-base font-semibold">{getText('Chofer y avisos', 'Driver and notifications')}</h2>
        <div className="mt-2 divide-y divide-border">
          {check(getText('Ocultar el teléfono al cerrar la parada', 'Hide the phone when the stop is closed'), getText('El chofer lo ve completo solo mientras la parada está abierta.', 'The driver sees it in full only while the stop is open.'), form.hidePhoneOnClose, (v) => patch({ hidePhoneOnClose: v }))}
          {check(getText('Avisar solo a la próxima parada', 'Notify the next stop automatically'), getText('Al cerrar una parada, la siguiente recibe “vamos en camino” sin que el chofer toque nada.', 'When a stop is closed, the next one gets “we’re on our way” without the driver doing anything.'), form.autoNotifyNextStop, (v) => patch({ autoNotifyNextStop: v }))}
          {check('WhatsApp Business', getText('Hoy los avisos salen por notificación y correo.', 'Today notifications go out by push and email.'), form.whatsAppEnabled, null, getText('Próximamente', 'Coming soon'))}
        </div>
      </section>

      <button type="submit" disabled={saving} className={`${primaryBtn} w-full sm:w-auto`}>{saving ? getText('Guardando…', 'Saving…') : getText('Guardar ajustes', 'Save settings')}</button>
    </form>
  );
}
