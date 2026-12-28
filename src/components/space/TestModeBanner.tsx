'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';

// Franja del panel mientras el modo prueba está activo: ningún correo sale a clientes (llegan al dueño con "[Prueba]").
// Lee el mismo dato que la tarjeta de Avisos y se refresca cuando esa tarjeta lo cambia.
export function TestModeBanner({ slug }: { slug: string }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [until, setUntil] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/space/${slug}/notification-settings`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const s: { testModeActive: boolean; testModeUntil: string | null } = await res.json();
        if (!cancelled) setUntil(s.testModeActive ? s.testModeUntil : null);
      } catch {
        /* sin franja si no carga */
      }
    };
    load();
    window.addEventListener('maalca:test-mode-changed', load);
    return () => {
      cancelled = true;
      window.removeEventListener('maalca:test-mode-changed', load);
    };
  }, [slug]);

  if (!until) return null;
  const when = new Date(until).toLocaleString(language === 'en' ? 'en-US' : 'es', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
      {getText(
        `Modo prueba hasta ${when}: ningún correo sale a clientes, te llegan a ti con "[Prueba]".`,
        `Test mode until ${when}: no email goes to customers, they come to you with "[Prueba]".`,
      )}{' '}
      <a href={`/space/${slug}/settings`} className="font-semibold underline">{getText('Apagar', 'Turn off')}</a>
    </div>
  );
}
