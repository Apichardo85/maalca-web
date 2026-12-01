'use client';

import { useMemo, useState } from 'react';
import localFont from 'next/font/local';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import type { Work, WorkChapter } from '@/lib/creator';

// Fuentes de libro (OFL, locales: Chrome las incrusta en el PDF, como exigen KDP e IngramSpark).
// Estáticas a propósito: Chrome incrusta las fuentes variables como Type 3 y las imprentas (IngramSpark) las
// rechazan; las estáticas salen como TrueType incrustadas.
const garamond = localFont({
  src: [
    { path: '../../../../fonts/eb-garamond-latin-400-normal.woff2', style: 'normal', weight: '400' },
    { path: '../../../../fonts/eb-garamond-latin-400-italic.woff2', style: 'italic', weight: '400' },
    { path: '../../../../fonts/eb-garamond-latin-500-normal.woff2', style: 'normal', weight: '500' },
  ],
  display: 'block',
});
const caslon = localFont({
  src: [
    { path: '../../../../fonts/libre-caslon-text-latin-400-normal.woff2', style: 'normal', weight: '400' },
    { path: '../../../../fonts/libre-caslon-text-latin-400-italic.woff2', style: 'italic', weight: '400' },
  ],
  display: 'block',
});

const TRIMS = [
  { id: '5x8', w: 5, h: 8 },
  { id: '5.25x8', w: 5.25, h: 8 },
  { id: '5.5x8.5', w: 5.5, h: 8.5 },
  { id: '6x9', w: 6, h: 9 },
] as const;
type TrimId = typeof TRIMS[number]['id'];

const FONTS = {
  garamond: { name: 'EB Garamond', family: garamond.style.fontFamily, wpp: 1 },
  caslon: { name: 'Libre Caslon', family: caslon.style.fontFamily, wpp: 0.88 },
} as const;
type FontId = keyof typeof FONTS;

/**
 * Margen interior (lomo) mínimo de KDP según páginas; el exterior va holgado (≥ 0.25" exigido).
 * https://kdp.amazon.com/help/topic/GVBQ3CMEQW3W2VL6 (Trim size, bleed, and margins).
 */
function gutterFor(pages: number): number {
  if (pages <= 150) return 0.375;
  if (pages <= 300) return 0.5;
  if (pages <= 500) return 0.625;
  if (pages <= 700) return 0.75;
  return 0.875;
}

export function PrintEdition({ work, chapters, byline, backHref }: { work: Work; chapters: WorkChapter[]; byline: string; backHref: string }) {
  const { language } = useSimpleLanguage();
  const es = language !== 'en';
  const t = (a: string, b: string) => (es ? a : b);

  const [trim, setTrim] = useState<TrimId>('5.5x8.5');
  const [font, setFont] = useState<FontId>('garamond');
  const [size, setSize] = useState(11);
  const [heads, setHeads] = useState(true);
  // Si los títulos ya dicen "Capítulo 1", se apaga para no repetirlo.
  const [numbered, setNumbered] = useState(() => !chapters.some((c) => /^\s*(cap[ií]tulo|chapter)\b/i.test(c.title)));

  const words = chapters.reduce((s, c) => s + (c.wordCount || 0), 0);
  const size_ = TRIMS.find((x) => x.id === trim)!;
  // Estimado de páginas (para el margen del lomo): palabras por página según área de texto, cuerpo y fuente.
  const estPages = useMemo(() => {
    const area = (size_.w - 1.25) * (size_.h - 1.5);
    const wpp = area * 13.2 * (11 / size) * (11 / size) * FONTS[font].wpp;
    return Math.max(24, Math.ceil(words / wpp) + 4 + chapters.length);
  }, [size_, size, font, words, chapters.length]);
  const inside = Math.max(gutterFor(estPages) + 0.25, 0.6);
  const outside = 0.55;
  const year = work.year ?? new Date().getFullYear();
  const runningTitle = work.title.replace(/"/g, '\\"');
  const runningAuthor = byline.replace(/"/g, '\\"');

  // Los encabezados van en cursiva en el margen: si esa cara no se cargó todavía, Chrome usa otra fuente.
  async function printPdf() {
    const family = FONTS[font].family;
    try {
      await Promise.all([
        document.fonts.load(`italic ${size}pt ${family}`),
        document.fonts.load(`${size}pt ${family}`),
        document.fonts.load(`500 ${size}pt ${family}`),
      ]);
      await document.fonts.ready;
    } catch { /* imprime igual */ }
    window.print();
  }

  const css = `
@page {
  size: ${size_.w}in ${size_.h}in;
  margin: 0.7in ${outside}in 0.75in ${inside}in;
  @bottom-center { content: counter(page); font-family: ${FONTS[font].family}; font-size: ${size - 2}pt; }
}
@page :left {
  margin-left: ${outside}in; margin-right: ${inside}in;
  ${heads ? `@top-center { content: "${runningAuthor}"; font-family: ${FONTS[font].family}; font-size: ${size - 2.5}pt; font-style: italic; letter-spacing: .04em; }` : ''}
}
@page :right {
  margin-left: ${inside}in; margin-right: ${outside}in;
  ${heads ? `@top-center { content: "${runningTitle}"; font-family: ${FONTS[font].family}; font-size: ${size - 2.5}pt; font-style: italic; letter-spacing: .04em; }` : ''}
}
@page front { @bottom-center { content: none; } @top-center { content: none; } }
@media print {
  html, body { background: #fff !important; }
  .no-print { display: none !important; }
  .book { width: auto !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; }
}
.book { font-family: ${FONTS[font].family}; font-size: ${size}pt; line-height: 1.38; color: #000; }
.book .front { page: front; break-after: page; text-align: center; }
.book .title-page { padding-top: 1.6in; }
.book .title-page h1 { font-size: ${size * 2.3}pt; font-weight: 500; line-height: 1.1; margin: 0 0 .25in; }
.book .title-page .sub { font-style: italic; font-size: ${size * 1.2}pt; margin: 0 0 .6in; }
.book .title-page .by { font-size: ${size * 1.3}pt; letter-spacing: .06em; }
.book .title-page .imprint { margin-top: 2.2in; font-size: ${size - 1}pt; letter-spacing: .12em; text-transform: uppercase; }
.book .copyright { padding-top: 4.2in; text-align: left; font-size: ${size - 2.5}pt; line-height: 1.5; }
.book .copyright p { margin: 0 0 .5em; text-indent: 0; }
.book .chapter { break-before: page; }
.book .chapter h2 { font-size: ${size * 1.55}pt; font-weight: 500; text-align: center; margin: 1.3in 0 .45in; line-height: 1.2; break-after: avoid; }
.book .chapter h2 .num { display: block; font-size: ${size - 1}pt; letter-spacing: .2em; text-transform: uppercase; margin-bottom: .18in; }
.book .chapter .body p { margin: 0; text-indent: 1.4em; text-align: justify; hyphens: auto; orphans: 2; widows: 2; }
.book .chapter .body > p:first-child, .book .chapter .body h3 + p, .book .chapter .body hr + p, .book .chapter .body blockquote + p { text-indent: 0; }
.book .chapter .body h3 { font-size: ${size * 1.1}pt; font-weight: 600; text-align: center; margin: 1.2em 0 .6em; break-after: avoid; }
.book .chapter .body blockquote { margin: .8em 1.6em; font-style: italic; }
.book .chapter .body hr { border: 0; text-align: center; margin: 1em 0; }
.book .chapter .body hr::after { content: "*  *  *"; letter-spacing: .3em; }
.book .chapter .body ul, .book .chapter .body ol { margin: .6em 0 .6em 1.6em; }
.book .chapter .body img { display: none; }
@media screen {
  .book { width: ${size_.w - inside - outside}in; margin: 24px auto 64px; padding: .5in 0; background: #fff; }
  .book .front, .book .chapter { border-bottom: 1px dashed #ddd; padding-bottom: .4in; margin-bottom: .4in; }
}`;

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-900">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      <div className="no-print sticky top-0 z-10 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-stone-800 dark:bg-stone-950/95">
        <div className="mx-auto flex max-w-5xl flex-wrap items-end gap-3 text-sm text-stone-700 dark:text-stone-200">
          <a href={backHref} className="mr-2 text-stone-500 hover:underline">← {t('Volver a obras', 'Back to works')}</a>
          <label className="flex flex-col gap-1">{t('Tamaño del libro', 'Trim size')}
            <select className="rounded-lg border border-stone-300 bg-transparent px-2 py-1.5 dark:border-stone-700" value={trim} onChange={(e) => setTrim(e.target.value as TrimId)}>
              {TRIMS.map((x) => <option key={x.id} value={x.id}>{x.w}″ × {x.h}″</option>)}
            </select></label>
          <label className="flex flex-col gap-1">{t('Letra', 'Typeface')}
            <select className="rounded-lg border border-stone-300 bg-transparent px-2 py-1.5 dark:border-stone-700" value={font} onChange={(e) => setFont(e.target.value as FontId)}>
              {(Object.keys(FONTS) as FontId[]).map((k) => <option key={k} value={k}>{FONTS[k].name}</option>)}
            </select></label>
          <label className="flex flex-col gap-1">{t('Cuerpo', 'Size')}
            <select className="rounded-lg border border-stone-300 bg-transparent px-2 py-1.5 dark:border-stone-700" value={size} onChange={(e) => setSize(Number(e.target.value))}>
              {[10.5, 11, 11.5, 12].map((n) => <option key={n} value={n}>{n} pt</option>)}
            </select></label>
          <label className="flex items-center gap-2 pb-2"><input type="checkbox" checked={heads} onChange={(e) => setHeads(e.target.checked)} />{t('Encabezados', 'Running heads')}</label>
          <label className="flex items-center gap-2 pb-2"><input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />{t('Numerar capítulos', 'Number chapters')}</label>
          <button type="button" onClick={() => void printPdf()} className="ml-auto rounded-full bg-stone-900 px-5 py-2 font-semibold text-white hover:bg-stone-700 dark:bg-amber-600 dark:hover:bg-amber-700">
            {t('Descargar PDF', 'Download PDF')}
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-xs text-stone-500 dark:text-stone-400">
          {t(
            `Unas ${estPages} páginas · margen del lomo ${inside.toFixed(2)}″ (KDP). En Chrome de computadora: Destino "Guardar como PDF", Márgenes "Predeterminado" y quita "Encabezados y pies de página". El PDF sale al tamaño del libro y con las fuentes incrustadas. La portada (con el lomo) se hace aparte con la plantilla de la tienda según el número de páginas del PDF.`,
            `About ${estPages} pages · gutter ${inside.toFixed(2)}″ (KDP). In desktop Chrome: Destination "Save as PDF", Margins "Default" and uncheck "Headers and footers". The PDF comes out at trim size with fonts embedded. The cover (with spine) is made separately with the store's template, using the PDF's page count.`,
          )}
        </p>
      </div>

      <article className="book" lang={es ? 'es' : 'en'}>
        <section className="front title-page">
          <h1>{work.title}</h1>
          {work.subtitle && <p className="sub">{work.subtitle}</p>}
          <p className="by">{byline}</p>
          {work.imprintName && <p className="imprint">{work.imprintName}</p>}
        </section>
        <section className="front copyright">
          <p>© {year} {byline}</p>
          <p>{t('Todos los derechos reservados. Ninguna parte de este libro puede reproducirse sin permiso por escrito del titular, salvo citas breves en reseñas.', 'All rights reserved. No part of this book may be reproduced without written permission from the rights holder, except for brief quotations in reviews.')}</p>
          {work.printIsbn && <p>ISBN {work.printIsbn}</p>}
          {(work.imprintName || work.imprint) && <p>{t('Publicado por', 'Published by')} {work.imprintName || work.imprint}</p>}
          <p>{t('Primera edición impresa', 'First print edition')}, {year}</p>
        </section>
        {chapters.map((c) => (
          <section key={c.id} className="chapter">
            <h2>{numbered && <span className="num">{t('Capítulo', 'Chapter')} {c.number}</span>}{c.title}</h2>
            <div className="body" dangerouslySetInnerHTML={{ __html: c.contentHtml ?? '' }} />
          </section>
        ))}
      </article>
    </div>
  );
}
