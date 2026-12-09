// src/components/public/PublicHeroCover.tsx
//
// Portada de la página pública, compartida por todas las plantillas. Dos modos, elegidos por el negocio en
// Diseño > Configuración (Affiliate.Settings.coverDisplay):
//
//  - "band": la imagen completa, sin recortar, en su propia franja y separada del texto. Es lo correcto para
//    una portada que es arte con letras (un flyer, un banner de Canva): recortarla o ponerle texto encima la
//    vuelve ilegible. Los lados que sobran se rellenan con la misma imagen desenfocada y tenue sobre el fondo
//    NEUTRO de la página (claro u oscuro según el tema), nunca sobre el color de marca: una portada PNG con
//    transparencia (un logo grande, como la de NTC) dejaría ver ese color y quedaría naranja sobre naranja.
//  - "overlay": la foto de fondo del hero, recortada a lo ancho, con un velo para que el texto se lea encima.
//    Es lo correcto para una foto del local o de la gente.
//
// Sin elección (null), cada plantilla conserva el comportamiento que ya tenía: resolveCoverMode(value, default).
// Solo se pinta en un cliente ('use client' viene de la plantilla que lo importa, igual que PublicFooter).

export type CoverMode = 'band' | 'overlay';

export function resolveCoverMode(value: string | null | undefined, templateDefault: CoverMode): CoverMode {
  return value === 'band' || value === 'overlay' ? value : templateDefault;
}

interface BandProps {
  src: string;
  /** Alto máximo de la franja. La imagen nunca se recorta: se achica para caber. */
  maxHeight?: string;
  /** Fondo neutro de la página (var del tema de la plantilla). Se ve detrás de las zonas transparentes. */
  background?: string;
}

/** Franja con la portada completa (modo "band"). Va arriba del hero, fuera de su caja de texto. */
export function CoverBand({ src, maxHeight = 'min(56vh, 460px)', background = '#0B1020' }: BandProps) {
  return (
    <div className="relative w-full overflow-hidden" style={{ backgroundColor: background }}>
      {/* Relleno de los lados: la misma imagen, desenfocada y oscurecida. Decorativa. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="relative mx-auto block h-auto w-auto max-w-full object-contain"
        style={{ maxHeight }}
      />
    </div>
  );
}

interface BackdropProps {
  src: string;
  /** Velo sobre la foto: más fuerte = el texto se lee aunque la foto sea clara. */
  veil?: string;
}

/** Foto de fondo con velo (modo "overlay"). Va DENTRO del hero, que debe ser position: relative. */
export function CoverBackdrop({ src, veil = 'linear-gradient(180deg, rgba(0,0,0,0.45), rgba(0,0,0,0.68))' }: BackdropProps) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div aria-hidden className="absolute inset-0" style={{ background: veil }} />
    </>
  );
}
