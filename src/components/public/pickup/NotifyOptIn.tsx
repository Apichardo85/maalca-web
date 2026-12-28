'use client';

// Avisos de una recogida: notificación de este dispositivo o correo. En iPhone el push solo existe con la página en la
// pantalla de inicio, por eso el correo va siempre a la vista y no como plan B escondido.
import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { urlBase64ToUint8Array } from '@/lib/support/useAdminPush';
import { field, ghostBtn, panel } from './PickupShell';

const pushKey = (token: string) => `maalca_push_${token}`;

export function NotifyOptIn({ token, defaultEmail = '' }: { token: string; defaultEmail?: string }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
  const [push, setPush] = useState<'unsupported' | 'idle' | 'busy' | 'on' | 'denied'>('unsupported');
  const [email, setEmail] = useState(defaultEmail);
  const [mail, setMail] = useState<'idle' | 'busy' | 'on'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!vapidKey || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    if (Notification.permission === 'denied') {
      setPush('denied');
      return;
    }
    let on = false;
    try {
      on = Notification.permission === 'granted' && localStorage.getItem(pushKey(token)) === '1';
    } catch {
      /* sin almacenamiento: se ofrece de nuevo */
    }
    setPush(on ? 'on' : 'idle');
  }, [token, vapidKey]);

  const subscribe = async (body: Record<string, unknown>) => {
    const res = await fetch(`/api/public/tracking/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, lang: language }),
    });
    if (!res.ok) throw new Error(String(res.status));
  };
  const failed = getText('No pudimos activar el aviso. Inténtalo de nuevo.', "We couldn't turn on the alert. Try again.");

  async function enablePush() {
    setPush('busy');
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPush(permission === 'denied' ? 'denied' : 'idle');
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration('/sw.js')) ?? (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) }));
      const json = sub.toJSON();
      await subscribe({ channel: 'webpush', endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth });
      try {
        localStorage.setItem(pushKey(token), '1');
      } catch {
        /* queda activo igual; solo no se recuerda en esta página */
      }
      setPush('on');
    } catch {
      setPush('idle');
      setError(failed);
    }
  }

  async function enableEmail() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(getText('Escribe un correo válido.', 'Enter a valid email.'));
      return;
    }
    setMail('busy');
    setError(null);
    try {
      await subscribe({ channel: 'email', email: email.trim() });
      setMail('on');
    } catch {
      setMail('idle');
      setError(failed);
    }
  }

  return (
    <section className={panel}>
      <h2 className="font-semibold">{getText('Te avisamos', 'Get notified')}</h2>
      <p className="mt-1 text-sm text-text-secondary">
        {getText('Cuando tu recogida tenga fecha, cuando vayamos en camino y cuando esté recogida.', 'When your pickup is scheduled, when we are on our way and when it is picked up.')}
      </p>
      {push === 'on' ? (
        <p role="status" className="mt-3 text-sm font-medium text-green-700 dark:text-green-400">🔔 {getText('Este dispositivo recibirá los avisos.', 'This device will get the alerts.')}</p>
      ) : push === 'denied' ? (
        <p className="mt-3 text-sm text-text-muted">{getText('Las notificaciones están bloqueadas en este navegador. Usa tu correo.', 'Notifications are blocked in this browser. Use your email.')}</p>
      ) : push !== 'unsupported' ? (
        <button type="button" onClick={enablePush} disabled={push === 'busy'} className={`${ghostBtn} mt-3 w-full`}>
          🔔 {getText('Avisarme en este dispositivo', 'Notify me on this device')}
        </button>
      ) : null}
      {mail === 'on' ? (
        <p role="status" className="mt-3 break-words text-sm font-medium text-green-700 dark:text-green-400">✉️ {getText(`Te escribiremos a ${email.trim()}.`, `We'll write to ${email.trim()}.`)}</p>
      ) : (
        <div className="mt-3 flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-medium text-text-secondary">
            {getText('Correo', 'Email')}
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <button type="button" onClick={enableEmail} disabled={mail === 'busy'} className={`${ghostBtn} min-h-12`}>
            {getText('Avisarme', 'Notify me')}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}
