'use client';

// Detalle de un plato/producto al tocarlo en la página pública: foto grande, nombre, descripción
// completa, etiquetas, disponibilidad y control de cantidad. Hoja inferior en móvil, tarjeta
// centrada en pantallas grandes. Compartido por Restaurant, Retail y Barber (este último sin carrito:
// usa ctaLabel/onCta en vez del control de cantidad).

import { useEffect, useState } from 'react';
import { useItemRoute } from '@/lib/use-deep-linked-item';

interface Props {
  open: boolean;
  onClose: () => void;
  name: string;
  description?: string | null;
  priceLabel?: string | null;
  imageUrl?: string | null;
  /** Galería completa (Images[0] == imageUrl). Con 2+ fotos se muestra un carrusel deslizable con
   *  puntos; con 0–1 se usa imageUrl como siempre. */
  images?: string[] | null;
  /** Precio "antes" ya formateado (oferta): se muestra tachado junto al precio actual. */
  compareAtLabel?: string | null;
  category?: string | null;
  /** Enlace absoluto del item (/{slug}/p/{id}). Con él aparece "Compartir" y, mientras el detalle está abierto,
   *  la dirección del navegador es la suya (Atrás lo cierra). */
  shareUrl?: string;
  /** Etiquetas ya listas para mostrar (⭐ Destacado, 🌱 Vegetariano…). */
  tags?: string[];
  /** Si el item no está disponible hoy: texto ("Solo martes") y se oculta el botón de agregar. */
  unavailableLabel?: string | null;
  /** Horario/periodos en texto (p. ej. "Desayuno · lun–sáb"). */
  availabilityLabel?: string | null;
  /** Contenido extra bajo la descripción (Retail: selector de variantes, reglas de cantidad, advertencias). */
  extra?: React.ReactNode;
  /** Carrito (Restaurant/Retail). Se omiten en plantillas sin carrito, que usan onCta. */
  qty?: number;
  onAdd?: () => void;
  onRemove?: () => void;
  /** Acción única en vez del control de cantidad (p. ej. "Reservar" en Barber). */
  ctaLabel?: string;
  onCta?: () => void;
  accent: string;
  onAccent?: string;
  textColor?: string;
  mutedColor?: string;
  /** Fondo de la hoja. Las plantillas pasan su superficie (p. ej. "var(--rt-surface, #ffffff)"); por
   *  defecto usa --pub-surface, que este componente define en modo oscuro. */
  surfaceColor?: string;
  language: 'es' | 'en';
}

export function ItemDetailSheet({
  open,
  onClose,
  name,
  description,
  priceLabel,
  imageUrl,
  images,
  compareAtLabel,
  category,
  shareUrl,
  tags = [],
  unavailableLabel,
  availabilityLabel,
  extra,
  qty = 0,
  onAdd = () => {},
  onRemove = () => {},
  ctaLabel,
  onCta,
  accent,
  onAccent = '#ffffff',
  textColor = 'var(--pub-ink, #1f1a14)',
  mutedColor = 'var(--pub-muted, #6b6257)',
  surfaceColor = 'var(--pub-surface, #ffffff)',
  language,
}: Props) {
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const gallery = images && images.length > 1 ? images : null;
  const [slide, setSlide] = useState(0);
  const [copied, setCopied] = useState(false);
  const keepPlace = useItemRoute(open, shareUrl, onClose);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  // Menú nativo de compartir (celular, y varios navegadores de escritorio); si no existe, copia el enlace.
  const share = async () => {
    if (!shareUrl) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: name, text: name, url: shareUrl });
        return;
      }
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles: no hay nada más que hacer */
    }
  };

  const btn = (label: string, onClick: () => void, filled: boolean) => (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={filled ? undefined : 'ids-btn-minus'}
      style={{
        width: 40,
        height: 40,
        borderRadius: 10,
        border: 'none',
        fontSize: 20,
        fontWeight: 700,
        cursor: 'pointer',
        backgroundColor: filled ? accent : undefined,
        color: filled ? onAccent : textColor,
      }}
    >
      {label}
    </button>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={name} onClick={onClose} className="ids-overlay">
      <style>{`
        .ids-overlay{position:fixed;inset:0;z-index:150;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
        .ids-sheet{width:100%;max-width:520px;max-height:92vh;max-height:92dvh;overflow-y:auto;overscroll-behavior:contain;border-radius:20px 20px 0 0;position:relative;padding-bottom:max(16px,env(safe-area-inset-bottom))}
        .ids-img{border-radius:20px 20px 0 0}
        .ids-btn-minus{background:rgba(0,0,0,0.07)}
        .ids-close{background:rgba(255,255,255,0.92);box-shadow:0 1px 4px rgba(0,0,0,0.25);color:#1f1a14}
        .ids-tag{background:rgba(0,0,0,0.06)}
        [data-theme="dark"] .ids-sheet{--pub-surface:#1d1b18;--pub-ink:#ece8e0;--pub-muted:#a29b8d}
        [data-theme="dark"] .ids-btn-minus{background:rgba(255,255,255,0.12)}
        [data-theme="dark"] .ids-close{background:rgba(42,39,35,0.92);box-shadow:0 1px 4px rgba(0,0,0,0.5);color:#ece8e0}
        [data-theme="dark"] .ids-tag{background:rgba(255,255,255,0.1)}
        @media (min-width:640px){
          .ids-overlay{align-items:center;padding:24px}
          .ids-sheet{max-width:460px;max-height:86vh;max-height:86dvh;border-radius:20px;padding-bottom:16px}
          .ids-img{border-radius:20px 20px 0 0;max-height:320px !important}
        }
      `}</style>
      <div onClick={(e) => e.stopPropagation()} className="ids-sheet" style={{ background: surfaceColor }}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Cerrar', 'Close')}
          className="ids-close"
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 1,
            width: 36,
            height: 36,
            borderRadius: 9999,
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
          }}
        >
          ✕
        </button>

        {gallery && (
          <div style={{ position: 'relative' }}>
            <div
              onScroll={(e) => {
                const el = e.currentTarget;
                setSlide(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
              }}
              style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}
              aria-label={t('Fotos del producto', 'Product photos')}
            >
              {gallery.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src + i}
                  src={src}
                  alt={`${name} ${i + 1}/${gallery.length}`}
                  className="ids-img"
                  style={{ flex: '0 0 100%', scrollSnapAlign: 'center', width: '100%', maxHeight: '45vh', objectFit: 'cover' }}
                />
              ))}
            </div>
            <div style={{ position: 'absolute', bottom: 8, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6, pointerEvents: 'none' }}>
              {gallery.map((_, i) => (
                <span key={i} style={{ width: 7, height: 7, borderRadius: 9999, background: i === slide ? '#ffffff' : 'rgba(255,255,255,0.5)', boxShadow: '0 0 2px rgba(0,0,0,0.5)' }} />
              ))}
            </div>
          </div>
        )}
        {!gallery && imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={name}
            className="ids-img"
            style={{ display: 'block', width: '100%', maxHeight: '45vh', objectFit: 'cover' }}
          />
        )}

        <div style={{ padding: imageUrl ? '16px 20px 8px' : '28px 20px 8px' }}>
          {category && (
            <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: mutedColor }}>
              {category}
            </p>
          )}
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.25, color: textColor, paddingRight: imageUrl ? 0 : 40 }}>
            {name}
          </h2>
          {tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {tags.map((tag) => (
                <span key={tag} className="ids-tag" style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 9999, color: textColor }}>
                  {tag}
                </span>
              ))}
            </div>
          )}
          {description ? (
            <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.6, color: mutedColor, whiteSpace: 'pre-line' }}>{description}</p>
          ) : null}
          {availabilityLabel && (
            <p style={{ margin: '12px 0 0', fontSize: 12, color: mutedColor }}>🕒 {availabilityLabel}</p>
          )}
          {extra}
          {shareUrl && (
            <button
              type="button"
              onClick={share}
              className="min-h-11"
              style={{ marginTop: 6, marginLeft: -4, padding: '0 4px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: mutedColor, textDecoration: 'underline' }}
            >
              {copied ? `✓ ${t('Enlace copiado', 'Link copied')}` : `🔗 ${t('Compartir', 'Share')}`}
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 20px 4px',
          }}
        >
          <span style={{ fontSize: 20, fontWeight: 800, color: textColor }}>
            {compareAtLabel && (
              <s style={{ fontSize: 14, fontWeight: 500, color: mutedColor, marginRight: 8 }}>{compareAtLabel}</s>
            )}
            {priceLabel ?? ''}
          </span>
          {unavailableLabel ? (
            <span style={{ fontSize: 13, fontWeight: 600, color: mutedColor, textAlign: 'right' }}>{unavailableLabel}</span>
          ) : onCta ? (
            <button
              type="button"
              onClick={() => { keepPlace(); onCta(); }}
              style={{ background: accent, color: onAccent, border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
            >
              {ctaLabel ?? t('Reservar', 'Book')}
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={onAdd}
              style={{ background: accent, color: onAccent, border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
            >
              + {t('Agregar', 'Add')}
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {btn('−', onRemove, false)}
              <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 800, fontSize: 16, color: textColor }}>{qty}</span>
              {btn('+', onAdd, true)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
