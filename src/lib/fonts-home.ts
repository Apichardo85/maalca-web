import localFont from 'next/font/local';

// Tipografía de la home nueva de maalca.com (maqueta del rebrand, 2026-12-29): Oswald para titulares
// cortos y números, DM Sans para el texto. PROVISIONAL hasta que el dueño elija; cambiarla es cambiar
// solo este archivo. Se aplica dentro de la home nueva, no en el resto del sitio.
export const homeDisplay = localFont({
  src: '../fonts/oswald-latin-wght-normal.woff2',
  weight: '200 700',
  variable: '--font-home-display',
  display: 'swap',
});

export const homeText = localFont({
  src: '../fonts/dm-sans-latin-wght-normal.woff2',
  weight: '100 1000',
  variable: '--font-home-text',
  display: 'swap',
});
