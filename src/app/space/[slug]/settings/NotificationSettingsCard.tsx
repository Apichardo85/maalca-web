'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';

interface Settings {
  notificationEmail: string | null;
  contactEmail: string | null;
  testModeUntil: string | null;
  testModeActive: boolean;
}

// Avisos del negocio. El correo de contacto es el que se publica; los avisos (propuesta aceptada, reservas,
// inscripciones) van al correo de avisos. El modo prueba redirige al dueño, por 24 horas, todo correo que iría a un
// cliente: así se recorre el flujo completo sin escribirle a nadie.
export function NotificationSettingsCard({ slug }: { slug: string }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/space/${slug}/notification-settings`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const s: Settings = await res.json();
        setSettings(s);
        setEmail(s.notificationEmail ?? '');
      } catch {
        /* la tarjeta no se muestra si no carga */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (!settings) return null;

  async function put(body: { notificationEmail?: string; testMode?: boolean }, okText: string) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/space/${slug}/notification-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setMessage({ ok: false, text: await readApiError(res, getText('No se pudo guardar.', "Couldn't save.")) });
        return;
      }
      const s: Settings = await res.json();
      setSettings(s);
      setEmail(s.notificationEmail ?? '');
      setMessage({ ok: true, text: okText });
      // La franja de modo prueba del panel lee el mismo dato al recargar.
      if (body.testMode !== undefined) window.dispatchEvent(new Event('maalca:test-mode-changed'));
    } catch {
      setMessage({ ok: false, text: getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.') });
    } finally {
      setSaving(false);
    }
  }

  const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm disabled:opacity-50';
  const until = settings.testModeUntil
    ? new Date(settings.testModeUntil).toLocaleString(language === 'en' ? 'en-US' : 'es', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    : null;

  return (
    <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
      <p className="text-xs uppercase tracking-wider text-gray-400 dark:text-neutral-500">{getText('Avisos', 'Notifications')}</p>

      <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-neutral-300">{getText('Correo para avisos del negocio', 'Business notification email')}</label>
      <input
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={settings.contactEmail ?? getText('tu@correo.com', 'you@email.com')}
        disabled={saving}
        className={`${input} mt-1`}
      />
      <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
        {getText(
          'Aquí te llegan las propuestas aceptadas, reservas e inscripciones. Vacío = se usa el correo de contacto que se publica en tu página.',
          'Accepted proposals, reservations and sign-ups arrive here. Empty = the contact email published on your page is used.',
        )}
      </p>
      <button
        onClick={() => put({ notificationEmail: email.trim() }, getText('Correo de avisos guardado.', 'Notification email saved.'))}
        disabled={saving}
        className="mt-3 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
      >
        {saving ? getText('Guardando...', 'Saving...') : getText('Guardar correo', 'Save email')}
      </button>

      <div className="mt-6 border-t border-gray-200/70 pt-5 dark:border-neutral-800">
        <p className="text-sm font-medium text-gray-700 dark:text-neutral-300">{getText('Modo prueba', 'Test mode')}</p>
        <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
          {getText(
            'Por 24 horas, todo correo que iría a un cliente (propuestas, pedidos, facturas, citas, aprobaciones) te llega a ti con "[Prueba]" en el asunto. Úsalo para recorrer tu flujo con datos de prueba. Se apaga solo.',
            'For 24 hours, every email that would go to a customer (proposals, orders, invoices, appointments, approvals) comes to you with "[Prueba]" in the subject. Use it to walk through your flow with test data. It turns off by itself.',
          )}
        </p>
        {settings.testModeActive ? (
          <>
            <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              {getText(`Activo hasta ${until}. Ningún correo sale a clientes.`, `On until ${until}. No email goes to customers.`)}
            </p>
            <button
              onClick={() => put({ testMode: false }, getText('Modo prueba apagado.', 'Test mode off.'))}
              disabled={saving}
              className="mt-3 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
            >
              {getText('Apagar modo prueba', 'Turn off test mode')}
            </button>
          </>
        ) : (
          <button
            onClick={() => put({ testMode: true }, getText('Modo prueba encendido por 24 horas.', 'Test mode on for 24 hours.'))}
            disabled={saving}
            className="mt-3 w-full rounded-full border border-gray-300 dark:border-neutral-700 py-2.5 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
          >
            {getText('Encender modo prueba por 24 horas', 'Turn on test mode for 24 hours')}
          </button>
        )}
      </div>
      {message && <p className={`mt-2 text-xs ${message.ok ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{message.text}</p>}
    </div>
  );
}
