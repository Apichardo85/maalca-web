'use client';
// Cobro externo (Zeffy primero) -- ver ExternalCheckout.cs en maalca-api.
//
// El dinero nunca pasa por MaalCa: aquí solo se muestra el formulario del proveedor. El src del iframe lo
// arma el API a partir del link ya limpio y validado contra su lista blanca (nunca HTML pegado por el
// dueño). No se carga JavaScript del proveedor en nuestro dominio: solo el iframe, por eso el alto es fijo.
//
// sandbox: el formulario necesita scripts, formularios y su propio origen (cookies de la sesión de pago),
// y abre ventanas para 3-D Secure / Apple Pay / Google Pay (allow-popups*). allow="payment" habilita la
// Payment Request API dentro del iframe.
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';

export type DonationCheckout = {
  provider: string;
  displayMode: 'modal' | 'embedded' | 'link';
  progressSource: 'hidden' | 'maalca';
  embedUrl: string;
  pageUrl: string;
};

const SANDBOX = 'allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox';

type Palette = { ink: string; muted: string; border: string; surface: string; accentText: string };

export function ExternalCheckoutFrame({
  checkout,
  title,
  height,
  palette,
  getText,
}: {
  checkout: DonationCheckout;
  title: string;
  height: number;
  palette: Palette;
  getText: (es: string, en: string) => string;
}) {
  return (
    <div>
      <div
        className="overflow-hidden rounded-xl border"
        style={{ borderColor: palette.border, backgroundColor: '#ffffff', height }}
      >
        <iframe
          title={title}
          src={checkout.embedUrl}
          sandbox={SANDBOX}
          allow="payment"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          className="h-full w-full border-0"
        />
      </div>
      <p className="mt-2 text-center text-xs" style={{ color: palette.muted }}>
        {getText('¿No carga el formulario? ', "Form not loading? ")}
        <a
          href={checkout.pageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
          style={{ color: palette.accentText }}
        >
          {getText('Ábrelo aquí', 'Open it here')}
        </a>
      </p>
    </div>
  );
}

export function ExternalCheckoutModal({
  checkout,
  open,
  onClose,
  businessName,
  palette,
  getText,
}: {
  checkout: DonationCheckout;
  open: boolean;
  onClose: () => void;
  businessName: string;
  palette: Palette;
  getText: (es: string, en: string) => string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // onClose llega como función nueva en cada render del padre: guardarla en un ref evita que el efecto se
  // vuelva a correr (y robe el foco o reinicie el scroll) mientras el modal está abierto.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  const title = getText(`Donar a ${businessName}`, `Donate to ${businessName}`);
  const panelStyle: CSSProperties = { backgroundColor: palette.surface, borderColor: palette.border };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border sm:h-[85vh] sm:max-w-[560px] sm:rounded-2xl"
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: palette.border }}>
          <h2 className="truncate text-sm font-semibold" style={{ color: palette.ink }}>{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={getText('Cerrar', 'Close')}
            className="rounded-full px-2 py-1 text-lg leading-none"
            style={{ color: palette.muted }}
          >
            ×
          </button>
        </div>
        <iframe
          title={title}
          src={checkout.embedUrl}
          sandbox={SANDBOX}
          allow="payment"
          referrerPolicy="strict-origin-when-cross-origin"
          className="w-full flex-1 border-0 bg-white"
        />
        <p className="border-t px-4 py-2 text-center text-xs" style={{ borderColor: palette.border, color: palette.muted }}>
          {getText('¿No carga el formulario? ', 'Form not loading? ')}
          <a href={checkout.pageUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: palette.accentText }}>
            {getText('Ábrelo aquí', 'Open it here')}
          </a>
        </p>
      </div>
    </div>
  );
}
